/**
 * API Server
 *
 * HTTP server for the Prompt Studio API (v1).
 * Phase 6 improvements: API versioning, rate limiting, security headers, SSE, validation.
 */

import express, { Request, Response, NextFunction, Application } from "express";
import helmet from "helmet";
import cors from "cors";
import { createHash, randomUUID } from "crypto";
import {
  initializePipeline,
  createPipelineContext,
  refineIR,
  answerIR,
  questionsForIR,
} from "@prompt-studio/pipeline";
import { PipelineRunner } from "@prompt-studio/pipeline";
import type { PipelineConfig } from "@prompt-studio/pipeline";
import type {
  PromptIR,
  Intent,
  Constraint,
  Preference,
  Gap,
  Contradiction,
} from "@prompt-studio/core";
import {
  exportPrompt,
  lintPrompt,
  diffPrompts,
  emitHarnessArtifact,
  HARNESS_FORMATS,
  type HarnessFormat,
} from "@prompt-studio/core";
import { VersionControlService } from "./version-control.js";

const SUPPORTED_LANGUAGES = [
  "en",
  "ar",
  "es",
  "fr",
  "de",
  "zh",
  "ja",
  "ko",
] as const;

// Version control service instance
const versionControlService = VersionControlService.getInstance();

import type {
  CompileRequest,
  CompileResponse,
  CritiqueRequest,
  CritiqueResponse,
  APICritiqueResult,
  RefineRequest,
  RefineResponse,
  UnderstandRequest,
  UnderstandResponse,
  DecomposeRequest,
  DecomposeResponse,
  LibraryQuery,
  LibraryResponse,
  ErrorResponse,
  ProjectCreateRequest,
  ProjectUpdateRequest,
  ProjectResponse,
  ProjectItemsResponse,
  ExportRequest,
  ExportResponse,
  VersionRestoreRequest,
  VersionRestoreResponse,
  StyleProfileCreateRequest,
  StyleProfileUpdateRequest,
  StyleProfileResponse,
  StyleProfileListResponse,
  VersionResponse,
  TestRunRequest,
  TestRunResponse,
  TestRunListResponse,
  TestRunUpdateRequest,
  KeyCreateRequest,
  KeyCreateResponse,
  KeyListResponse,
  KeyDeleteResponse,
  ApiKeyScope,
} from "./types.js";
import {
  createJSONRepository,
  type PromptEntity,
  type PromptFilters,
} from "@prompt-studio/storage";
import { compilePrompt, explainPrompt } from "@prompt-studio/pipeline";
import {
  securityHeadersMiddleware,
  createRateLimitMiddleware,
  createAuthMiddleware,
  createCorsMiddleware,
  requestIdMiddleware,
  requestLoggingMiddleware,
  getClientId,
  contentTypeValidationMiddleware,
  headerSanitizationMiddleware,
  createBodySizeValidationMiddleware,
} from "./middleware.js";
import { sseManager, createSSEEndpoint } from "./sse.js";
import { mapPipelineEventToSSE } from "./websocket-events.js";
import {
  WebhookManager,
  createWebhookHandler,
  listWebhooksHandler,
  getWebhookHandler,
  updateWebhookHandler,
  deleteWebhookHandler,
  getWebhookDeliveriesHandler,
} from "./webhooks/index.js";
import {
  generateApiKey,
  keyRepository,
  hasScopeFromArray,
  registerDevKey,
} from "./keys.js";
import { analyticsMiddleware, createAnalyticsEndpoints } from "./analytics.js";
import { recordAudit, getAuditEntries } from "./audit-log.js";

// ============================================================================
// Webhook Manager Instance
// ============================================================================
const webhookManager = new WebhookManager();

// ============================================================================
// Phase 6: Security Configuration
// ============================================================================

// API versioning configuration
export const API_VERSION = "1.0.0";
export const API_BASE_PATH = "/v1";

// Rate limit configuration (production should use Redis)
// Values are configurable via env for tests and load scenarios
const rateLimiter = createRateLimitMiddleware({
  maxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100, // per window per client
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000, // window duration
  burstLimit: Number(process.env.RATE_LIMIT_BURST_LIMIT) || 20,
  burstWindowMs: Number(process.env.RATE_LIMIT_BURST_WINDOW_MS) || 1_000,
});

// CORS configuration
const corsMiddleware = createCorsMiddleware({
  origin: process.env.CORS_ORIGINS?.split(",") || "*",
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-API-Key",
    "X-Request-ID",
  ],
  credentials: false,
  maxAge: 86400,
});

// Create Express app
const app: Application = express();
const PORT = process.env.PORT || 3000;

// Create auth middleware instance
// Local development: register a stable key so the bundled web app can call the
// API without a manual key exchange. Never active in production, and never by
// default: outside production is not the same as "safe to expose", since any
// non-production deployment on a shared host would accept the published key.
const allowDevKey =
  process.env.NODE_ENV !== "production" &&
  /^(1|true)$/i.test(process.env.PROMPT_STUDIO_ALLOW_DEV_KEY ?? "");
if (allowDevKey) {
  registerDevKey(
    process.env.PROMPT_STUDIO_DEV_KEY ||
      "sk_dev_local_prompt_studio_key_32chars",
  );
}

const authMiddleware = createAuthMiddleware();

// ============================================================================
// Phase 6: Middleware Setup
// ============================================================================

// Request ID for tracing (must be before other middleware)
app.use(requestIdMiddleware);

// Security headers
app.use(securityHeadersMiddleware);

// Header sanitization (prevent header injection)
app.use(headerSanitizationMiddleware);

// Content-length validation before body parsing
app.use(createBodySizeValidationMiddleware({ maxSizeBytes: 1024 * 1024 })); // 1MB

// CORS
app.use(corsMiddleware);

// Rate limiting
app.use(rateLimiter);

// JSON body parsing with size limits
app.use(
  express.json({
    limit: "1mb",
    strict: true,
    // AgentMail (Svix) signs the exact bytes it delivers, so keep them for
    // the inbound webhook signature check instead of re-serializing req.body.
    verify: (req, _res, buf) => {
      (req as typeof req & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
    },
  }),
);

// Handle JSON parsing errors gracefully
app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      type: "https://api.prompt-studio.com/errors/validation",
      title: "Bad Request",
      status: 400,
      detail: "Invalid JSON in request body",
    });
    return;
  }
  next(err);
});

// Content-Type validation for POST/PUT/PATCH
app.use(contentTypeValidationMiddleware);

// Request logging (remove in production or use proper logger)
app.use(requestLoggingMiddleware);

// Analytics middleware (records events for all requests)
app.use(analyticsMiddleware);

// Audit log (records last N requests for /v1/audit)
app.use((req: Request, res: Response, next: NextFunction) => {
  const started = Date.now();
  res.on("finish", () => {
    if (req.path.startsWith("/v1")) {
      recordAudit({
        ts: new Date().toISOString(),
        method: req.method,
        path: req.path,
        status: res.statusCode,
        traceId: (req as any).id,
        durationMs: Date.now() - started,
      });
    }
  });
  next();
});

// Health check (no auth, no rate limit)
app.get("/health", (req: Request, res: Response) => {
  const requestId = (req as any).id || randomUUID();
  addRateLimitHeaders(res);
  res.setHeader("X-Request-ID", requestId);
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    version: API_VERSION,
    apiPath: API_BASE_PATH,
    requestId,
  });
});

/**
 * GET /v1/badge - Return an SVG health badge for a score (0-100).
 * Query: score (number), label (optional).
 */
app.get("/v1/badge", (req: Request, res: Response) => {
  const score = Math.max(0, Math.min(100, Number(req.query.score) || 0));
  const label = String(req.query.label || "prompt score");
  const color = score >= 80 ? "#22c55e" : score >= 60 ? "#eab308" : "#ef4444";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="20" role="img" aria-label="${label}: ${score}"><rect width="120" height="20" rx="3" fill="#555"/><rect x="70" width="50" height="20" rx="3" fill="${color}"/><text x="6" y="14" fill="#fff" font-family="Verdana" font-size="11">${label}</text><text x="95" y="14" fill="#fff" font-family="Verdana" font-size="11" text-anchor="middle">${score}</text></svg>`;
  res.setHeader("Content-Type", "image/svg+xml");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.send(svg);
});

// ============================================================================
// API Key Management Endpoints
// ============================================================================

/**
 * POST /v1/keys - Create a new API key
 * Requires admin scope
 */
app.post(
  `${API_BASE_PATH}/keys`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const requestId = (req as any).id || randomUUID();
      const auth = (req as any).auth as {
        apiKey: { scopes: ApiKeyScope[] };
        isAuthenticated: boolean;
      };

      // Check admin scope
      if (
        !auth?.isAuthenticated ||
        !hasScopeFromArray(auth.apiKey.scopes, "admin")
      ) {
        sendError(res, 403, ERROR_TYPES.AUTH, "Forbidden", {
          detail: "Admin scope required to create API keys",
        });
        return;
      }

      const { scopes, expiresAt, description } = req.body as KeyCreateRequest;

      // Validate scopes
      if (!scopes || !Array.isArray(scopes) || scopes.length === 0) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Validation Error", {
          detail: "At least one scope is required",
        });
        return;
      }

      // Validate each scope
      const validScopes: ApiKeyScope[] = ["read", "write", "admin"];
      for (const scope of scopes) {
        if (!validScopes.includes(scope)) {
          sendError(res, 400, ERROR_TYPES.VALIDATION, "Validation Error", {
            detail: `Invalid scope: ${scope}. Valid scopes: ${validScopes.join(", ")}`,
          });
          return;
        }
      }

      // Validate expiresAt if provided
      if (expiresAt) {
        const expDate = new Date(expiresAt);
        if (isNaN(expDate.getTime())) {
          sendError(res, 400, ERROR_TYPES.VALIDATION, "Validation Error", {
            detail: "Invalid expiresAt format. Use ISO 8601 date string.",
          });
          return;
        }
      }

      const result = generateApiKey(scopes);

      // Store additional metadata
      const key = keyRepository.get(result.id);
      if (key) {
        // Add custom properties to the stored key
        (key as any).expiresAt = expiresAt;
        (key as any).description = description;
      }

      const response: KeyCreateResponse = {
        id: result.id,
        rawKey: result.rawKey,
        key: {
          id: result.id,
          scopes: result.apiKey.scopes,
          isActive: result.apiKey.isActive,
          createdAt: result.apiKey.createdAt,
          expiresAt,
          description,
        },
      };

      res.setHeader("X-Request-ID", requestId);
      res.status(201).json(response);
    } catch (err) {
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Internal Server Error");
    }
  },
);

/**
 * GET /v1/keys - List all API keys (admin only)
 */
app.get(
  `${API_BASE_PATH}/keys`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const requestId = (req as any).id || randomUUID();
      const auth = (req as any).auth as {
        apiKey: { scopes: ApiKeyScope[] };
        isAuthenticated: boolean;
      };

      // Check admin scope
      if (
        !auth?.isAuthenticated ||
        !hasScopeFromArray(auth.apiKey.scopes, "admin")
      ) {
        sendError(res, 403, ERROR_TYPES.AUTH, "Forbidden", {
          detail: "Admin scope required to list API keys",
        });
        return;
      }

      const keys = keyRepository.listAll();

      const response: KeyListResponse = {
        keys: keys.map((k) => ({
          id: k.id,
          scopes: k.scopes,
          isActive: k.isActive,
          createdAt: k.createdAt,
          expiresAt: (k as any).expiresAt,
          description: (k as any).description,
          lastUsedAt: (k as any).lastUsedAt,
        })),
        total: keys.length,
      };

      res.setHeader("X-Request-ID", requestId);
      res.json(response);
    } catch (err) {
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Internal Server Error");
    }
  },
);

/**
 * DELETE /v1/keys/:id - Revoke an API key (admin only)
 */
app.delete(
  `${API_BASE_PATH}/keys/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const requestId = (req as any).id || randomUUID();
      const auth = (req as any).auth as {
        apiKey: { scopes: ApiKeyScope[]; id: string };
        isAuthenticated: boolean;
      };

      // Check admin scope
      if (
        !auth?.isAuthenticated ||
        !hasScopeFromArray(auth.apiKey.scopes, "admin")
      ) {
        sendError(res, 403, ERROR_TYPES.AUTH, "Forbidden", {
          detail: "Admin scope required to revoke API keys",
        });
        return;
      }

      const { id } = req.params;

      // Prevent self-revocation
      if (auth.apiKey.id === id) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Validation Error", {
          detail: "Cannot revoke your own API key",
        });
        return;
      }

      const revoked = keyRepository.revoke(id);

      const response: KeyDeleteResponse = {
        id,
        revoked,
        revokedAt: new Date().toISOString(),
      };

      if (!revoked) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Not Found", {
          detail: `API key not found: ${id}`,
        });
        return;
      }

      res.setHeader("X-Request-ID", requestId);
      res.json(response);
    } catch (err) {
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Internal Server Error");
    }
  },
);

// Initialize pipeline
initializePipeline();

// Create storage repository
// A dedicated path keeps automated test runs out of real user data; the
// default stays the same for normal use.
const storage = createJSONRepository(
  process.env.PROMPT_STUDIO_DATA_PATH || "./data/prompt-studio.json",
);

// ============================================================================
// Error handling - RFC 9457 Problem Details
// ============================================================================

interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
}

const ERROR_TYPES = {
  VALIDATION: "https://api.prompt-studio.com/errors/validation",
  AUTH: "https://api.prompt-studio.com/errors/authentication",
  RATE_LIMITED: "https://api.prompt-studio.com/errors/rate-limited",
  NOT_FOUND: "https://api.prompt-studio.com/errors/not-found",
  CONFLICT: "https://api.prompt-studio.com/errors/conflict",
  INTERNAL: "https://api.prompt-studio.com/errors/internal",
  RATE_LIMITED_CUSTOM:
    "https://api.prompt-studio.com/errors/rate-limited-custom",
} as const;

function createProblemDetails(
  type: string,
  title: string,
  status: number,
  detail?: string,
  instance?: string,
): ProblemDetails {
  return {
    type,
    title,
    status,
    ...(detail && { detail }),
    ...(instance && { instance }),
  };
}

function sendError(
  res: Response,
  status: number,
  type: string,
  message: string,
  details?: { requestId?: string; [key: string]: any }, // Allow requestId and other dynamic fields
): void {
  const response: {
    type: string;
    title: string;
    status: number;
    detail?: unknown;
    [key: string]: any;
  } = {
    type,
    title: message,
    status,
  };

  // Include requestId from header (set by requestIdMiddleware)
  const requestId = res.getHeader("X-Request-ID");
  if (requestId) {
    response.requestId = requestId;
  }

  // Add details as properties for RFC 9457 compliance (extensions allowed)
  if (details) {
    // For validation errors, include field and message as properties
    // and detail as an object with field info for test compatibility
    if (details.field && details.message) {
      response.field = details.field;
      response.message = details.message;
      response.detail = { field: details.field, message: details.message };
    } else if (details.field) {
      response.field = details.field;
      response.detail = { field: details.field };
    } else {
      response.detail = details;
    }
  }

  // Propagate rate-limiting headers if they were set before calling sendError
  if (res.getHeader("x-ratelimit-limit")) {
    res.setHeader(
      "X-RateLimit-Limit",
      res.getHeader("x-ratelimit-limit") as string,
    );
  }
  if (res.getHeader("x-ratelimit-remaining")) {
    res.setHeader(
      "X-RateLimit-Remaining",
      res.getHeader("x-ratelimit-remaining") as string,
    );
  }
  if (res.getHeader("x-ratelimit-reset")) {
    res.setHeader(
      "X-RateLimit-Reset",
      res.getHeader("x-ratelimit-reset") as string,
    );
  }

  res.status(status).json(response);
}

/**
 * Legacy error handler (deprecated - use sendError for RFC 9457 compliance)
 * Kept for backward compatibility with non-versioned endpoints
 */
function handleError(
  res: Response,
  error: unknown,
  defaultMessage: string,
): void {
  const errMsg = error instanceof Error ? error.message : String(error);
  res.status(500).json({
    error: {
      message: defaultMessage,
      code: "INTERNAL_ERROR",
      details: errMsg,
    },
  });
}

// ============================================================================
// Helper functions
// ============================================================================

function generateId(): string {
  return `id_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function createDefaultIntent(goal: string): Intent {
  return {
    goal,
    audience: "developer",
    successCriteria: "Clear, actionable prompt output",
    constraints: [],
    preferences: [],
    nonGoals: [],
    knownUnknowns: [],
    contradictions: [],
    failureModes: [],
  };
}

async function createPipeline(
  adapter: any,
  mode: "quick" | "guided",
  inputLanguage: string,
  onEvent?: (event: any) => void,
): Promise<PipelineRunner> {
  const config: PipelineConfig = {
    maxRefinementCycles: 3,
    useCache: false,
    stageTimeoutMs: 30000,
    supportedLanguages: ["en", "es", "fr", "de", "zh", "ja", "ko"],
    modelRouting: {
      understand: {
        provider: "anthropic",
        model: "deterministic",
        tier: "strong",
      },
      compile: {
        provider: "anthropic",
        model: "deterministic",
        tier: "strong",
      },
      critique: {
        provider: "anthropic",
        model: "deterministic",
        tier: "strong",
      },
      refine: {
        provider: "anthropic",
        model: "deterministic",
        tier: "strong",
      },
    },
  };
  return new PipelineRunner(adapter, config, undefined, onEvent);
}

// ============================================================================
// Routes (Phase 6: API versioning with /v1 prefix)
// ============================================================================

/**
 * Helper to add rate limit headers using dynamic values from rate limit config
 */
function addRateLimitHeaders(res: Response): void {
  const maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100;
  const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000;
  res.setHeader("X-RateLimit-Limit", maxRequests.toString());
  res.setHeader(
    "X-RateLimit-Remaining",
    Math.max(0, maxRequests - 1).toString(),
  );
  res.setHeader(
    "X-RateLimit-Reset",
    Math.floor(Date.now() / 1000 + windowMs / 1000).toString(),
  );
}

/**
 * SSE endpoint for compile streaming
 */
app.get(
  `${API_BASE_PATH}/compile/stream`,
  authMiddleware,
  (req: Request, res: Response) => {
    const traceId = req.query.traceId as string;

    if (!traceId) {
      sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
        field: "traceId",
        message: "Trace ID is required for SSE streaming",
      });
      return;
    }

    // Add rate limit headers for SSE connections
    addRateLimitHeaders(res);

    const clientId = sseManager.addClient(res, [traceId]);

    // Clean up on client disconnect
    req.on("close", () => {
      sseManager.removeClient(clientId);
    });

    req.on("error", (err) => {
      console.error("SSE client error:", err);
      sseManager.removeClient(clientId);
    });
  },
);

/**
 * Versioned compile endpoint - Main pipeline execution
 */
app.post(
  `${API_BASE_PATH}/compile`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body: CompileRequest = req.body;

      // Validate request body
      if (!body.content || typeof body.content !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "Content is required and must be a string",
        });
        return;
      }
      // Validate content is not whitespace-only
      // Validate content is not whitespace-only
      if (!body.content.trim()) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "Content must not be whitespace-only",
        });
        return;
      }

      // Validate outputLanguage field
      if (
        body.outputLanguage &&
        !SUPPORTED_LANGUAGES.includes(body.outputLanguage as any)
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "outputLanguage",
          message: `Output language must be one of: ${SUPPORTED_LANGUAGES.join(", ")}`,
        });
        return;
      }

      // Validate context field
      if (
        body.context !== undefined &&
        (typeof body.context !== "object" ||
          body.context === null ||
          Array.isArray(body.context))
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "context",
          message: "Context must be an object",
        });
        return;
      }
      const traceId =
        body.traceId || `trace_${Date.now()}_${randomUUID().slice(0, 9)}`;

      // Validate mode field
      if (body.mode && !["quick", "guided"].includes(body.mode)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "mode",
          message: 'Mode must be either "quick" or "guided"',
        });
        return;
      }

      // Validate costBudget field type and value
      if (
        body.costBudget !== undefined &&
        (typeof body.costBudget !== "number" || body.costBudget < 0)
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "costBudget",
          message: "costBudget must be a non-negative number",
        });
        return;
      }

      // Validate instructionId field (if present)
      if (
        body.instructionId !== undefined &&
        typeof body.instructionId !== "string"
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "instructionId",
          message: "instructionId must be a string",
        });
        return;
      }

      // Validate targetId field (if present)
      if (body.targetId !== undefined && typeof body.targetId !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "targetId",
          message: "targetId must be a string",
        });
        return;
      }

      // Add rate limit headers
      addRateLimitHeaders(res);

      // The hash identifies the exact input; it makes identical inputs
      // comparable and reproducible (no model is involved).
      const sourceHash = createHash("sha256")
        .update(body.content)
        .digest("hex");

      // One contract for every surface. This endpoint used to run the pipeline
      // directly, which rendered a different prompt than the CLI, MCP and the
      // skill for the same input; calling the contract removes that divergence.
      const compiled = await compilePrompt(body.content, {
        targetId: body.targetId,
        outputLanguage: body.outputLanguage,
        inputLanguage: (body.context?.inputLanguage as string) || undefined,
        mode: body.mode,
      });

      const ir: PromptIR = { ...compiled.ir, sourceHash };

      // Store in storage for later retrieval
      await storage.createPrompt({
        id: ir.id,
        contentHash: sourceHash,
        content: body.content,
        ir,
        targetId: body.targetId || "chat_completion",
        outputLanguage: body.outputLanguage || "en",
        tags: { mode: body.mode || "quick" },
        createdAt: ir.createdAt,
        updatedAt: ir.updatedAt,
        version: 1,
      });

      const response: CompileResponse = {
        ir,
        // Same questions the panel shows, so every surface (web, CLI, MCP)
        // can ask them without guessing from the IR.
        questions: compiled.questions,
        // Measured inside the contract, not re-derived here.
        results: compiled.results,
        traceId,
        requestId: (req as any).id,
        tokensUsed: {
          input: 0,
          output: compiled.tokenEstimate || 0,
          total: compiled.tokenEstimate || 0,
        },
      };

      addRateLimitHeaders(res);
      res.json(response);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      // An unknown target is the caller's mistake, not a server fault.
      if (errMsg.startsWith("Unknown target")) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "targetId",
          message: errMsg,
        });
        return;
      }
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to compile prompt", {
        error: errMsg,
      });
    }
  },
);
/**
 * Understand endpoint (Versioned)
 */
app.post(
  `${API_BASE_PATH}/understand`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as UnderstandRequest;

      if (!body.input || typeof body.input !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "input",
          message: "Input is required and must be a string",
        });
        return;
      }

      const traceId = `trace_${Date.now()}_${randomUUID().slice(0, 9)}`;

      // Create initial IR
      const ir: PromptIR = {
        schemaVersion: "1.0.0",
        id: generateId(),
        sourceHash: "",
        outputLanguage: body.outputLanguage || "en",
        intent: createDefaultIntent(body.input),
        target: { id: "understand", version: "1.0.0" },
        tags: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const context = createPipelineContext({
        mode: "quick",
        inputLanguage: body.inputLanguage || "en",
        outputLanguage: body.outputLanguage || "en",
      });
      context.traceId = traceId;
      context.rawInput = body.input;

      // Extract gaps and contradictions
      const gaps: UnderstandResponse["gaps"] = [];
      const contradictions: UnderstandResponse["contradictions"] = [];

      const response: UnderstandResponse = {
        intent: ir.intent,
        gaps,
        contradictions,
        traceId,
        requestId: (req as any).id,
      };

      addRateLimitHeaders(res);
      res.json(response);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to understand prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Critique endpoint (Versioned)
 */
app.post(
  `${API_BASE_PATH}/critique`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as CritiqueRequest;

      if (!body.ir?.id) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.id",
          message: "IR ID is required",
        });
        return;
      }

      // Structural inspection of the IR's rendered prompt. Deterministic:
      // the same prompt always produces the same report.
      const lint = lintPrompt(body.ir);
      const dim = (id: string): number =>
        lint.dimensions.find((d) => d.id === id)?.passed ? 1 : 0;
      const contradictionCheck = lint.deterministic.find(
        (c) => c.checkId === "contradictory_directives",
      );

      const scores: Record<string, number> = {
        completeness: Number(
          (
            (dim("context") + dim("examples") + dim("failure_handling")) /
            3
          ).toFixed(2),
        ),
        clarity: Number(((dim("role") + dim("output_contract")) / 2).toFixed(2)),
        specificity: dim("constraints"),
        coherence: contradictionCheck && !contradictionCheck.passed ? 0 : 1,
        alignment: Number(((dim("task") + dim("success")) / 2).toFixed(2)),
        safety: lint.hasCriticalError ? 0 : 1,
      };

      const recommendations = lint.dimensions
        .filter((d) => !d.passed)
        .map((d) => d.fix)
        .slice(0, 3);
      if (recommendations.length === 0) {
        recommendations.push("No structural gaps detected.");
      }

      const critique: APICritiqueResult = {
        ir: body.ir,
        scores,
        overallScore: Number((lint.score / 100).toFixed(2)),
        issues: lint.issues,
        recommendations,
        verdict: lint.verdict,
        modelUsed: "deterministic_structural",
        tokenCount: 0,
        createdAt: new Date().toISOString(),
      };

      const traceId = `trace_${Date.now()}_${randomUUID().slice(0, 9)}`;

      const response: CritiqueResponse = {
        critique,
        traceId,
        requestId: (req as any).id,
      };

      addRateLimitHeaders(res);
      res.json(response);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to critique prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Structural lint endpoint (Versioned)
 */
app.post(
  `${API_BASE_PATH}/lint`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as { content?: string; maxWords?: number };

      if (
        typeof body.content !== "string" ||
        body.content.trim().length === 0
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "content is required and must be a non-empty string",
        });
        return;
      }

      const lint = lintPrompt(body.content, { maxWords: body.maxWords });
      const traceId = `trace_${Date.now()}_${randomUUID().slice(0, 9)}`;

      addRateLimitHeaders(res);
      res.json({ lint, traceId, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to lint prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Harness export endpoint (Versioned)
 *
 * Returns the file a coding harness reads (CLAUDE.md, AGENTS.md, a Cursor
 * rule, SKILL.md, an OpenCode agent, or an MCP tool definition).
 */
app.post(
  `${API_BASE_PATH}/export/harness`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as { ir?: PromptIR; format?: string };

      if (!body.ir?.id) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.id",
          message: "IR ID is required",
        });
        return;
      }

      const format = String(body.format || "");
      if (!HARNESS_FORMATS.some((entry) => entry.format === format)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "format",
          message: `Unknown format. Use one of: ${HARNESS_FORMATS.map((entry) => entry.format).join(", ")}`,
        });
        return;
      }

      const artifact = emitHarnessArtifact(body.ir, format as HarnessFormat);
      addRateLimitHeaders(res);
      res.setHeader("Cache-Control", "no-store");
      res.json({ artifact, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to export prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Answers endpoint (Versioned)
 *
 * Applies answers to the blocking questions and recompiles the IR.
 */
app.post(
  `${API_BASE_PATH}/answers`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        ir?: PromptIR;
        answers?: Record<string, string>;
      };

      if (!body.ir?.id) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.id",
          message: "IR ID is required",
        });
        return;
      }

      if (
        !body.answers ||
        typeof body.answers !== "object" ||
        Object.keys(body.answers).length === 0
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "answers",
          message: "answers is required and must contain at least one entry",
        });
        return;
      }

      const result = await answerIR(body.ir, body.answers);
      addRateLimitHeaders(res);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        ir: result.ir,
        lint: result.lint,
        questions: result.questions,
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to apply answers", {
        error: errMsg,
      });
    }
  },
);

/**
 * Refine endpoint (Versioned)
 */
app.post(
  `${API_BASE_PATH}/refine`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as RefineRequest;

      // Validate request - ir.id is required
      if (!body.ir?.id) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.id",
          message: "IR ID is required",
        });
        return;
      }

      // Validate feedback field is present (Phase 7 requirement)
      if (
        !body.feedback ||
        typeof body.feedback !== "string" ||
        body.feedback.trim().length === 0
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "feedback",
          message: "Feedback is required and must be a non-empty string",
        });
        return;
      }

      const traceId = `trace_${Date.now()}_${randomUUID().slice(0, 9)}`;

      // Real refinement: the revise stage runs on the IR and the durations
      // are measured, not fabricated.
      const refined = await refineIR(body.ir, body.feedback);

      const response: RefineResponse = {
        ir: refined.ir,
        feedback: body.feedback,
        results: refined.results,
        traceId,
        requestId: (req as any).id,
        scoreBefore: refined.scoreBefore,
        scoreAfter: refined.scoreAfter,
      };

      addRateLimitHeaders(res);
      res.json(response);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to refine prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Decompose endpoint (Versioned)
 */
app.post(
  `${API_BASE_PATH}/decompose`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as DecomposeRequest;

      if (!body.content || typeof body.content !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "Content is required and must be a string",
        });
        return;
      }

      const steps = [
        {
          description: "Initial analysis of prompt requirements",
          target: "understand",
          order: 1,
          assumptions: [],
        },
        {
          description: "Generate structured IR",
          target: "compile",
          order: 2,
          assumptions: [],
        },
      ];

      const ir: PromptIR = {
        schemaVersion: "1.0.0",
        id: generateId(),
        sourceHash: "",
        outputLanguage: "en",
        intent: createDefaultIntent(body.content),
        target: { id: body.targetId || "chat_completion", version: "1.0.0" },
        tags: { decomposed: "true" },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const traceId = `trace_${Date.now()}_${randomUUID().slice(0, 9)}`;

      const response: DecomposeResponse = {
        steps,
        ir,
        traceId,
        requestId: (req as any).id,
      };

      addRateLimitHeaders(res);
      res.json(response);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to decompose prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Library search endpoint (Versioned)
 */
app.get(
  `${API_BASE_PATH}/library`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const query: LibraryQuery = {
        query: req.query.query as string,
        targetId: req.query.targetId as string,
        language: req.query.language as string,
        tags: req.query.tags
          ? (req.query.tags as string).split(",")
          : undefined,
        sortBy:
          (req.query.sortBy as "created" | "rating" | "popularity") ||
          "created",
        limit: req.query.limit ? parseInt(req.query.limit as string) : 20,
        offset: req.query.offset ? parseInt(req.query.offset as string) : 0,
      };

      // Build filters for storage
      const filters: PromptFilters = {};
      if (query.targetId) filters.targetId = query.targetId;
      if (query.language) filters.outputLanguage = query.language;
      if (query.tags) {
        const tagObj: Record<string, string | string[]> = {};
        query.tags.forEach((tag) => {
          tagObj[tag] = tag;
        });
        filters.tags = tagObj;
      }
      if (query.query) filters.search = query.query;

      // Get prompts from storage
      const prompts = await storage.listPrompts(
        Object.keys(filters).length > 0 ? filters : undefined,
        {
          limit: query.limit,
          offset: query.offset,
          orderBy: query.sortBy,
          orderDir: "DESC",
        },
      );

      // Library cards are read by humans: strip the rendered XML section
      // tags so a saved prompt shows its goal, not "<instructions>".
      const readableTitle = (p: (typeof prompts)[number]): string => {
        const rawTitle = p.tags?.title;
        const preferred =
          (Array.isArray(rawTitle) ? rawTitle.join(" ") : rawTitle) ||
          p.content;
        const cleaned = preferred
          .replace(/<\/?[a-z_]+>/gi, " ")
          .replace(/^#+\s*/gm, " ")
          .replace(/\s+/g, " ")
          .trim();
        return cleaned.length > 90 ? `${cleaned.slice(0, 90)}…` : cleaned;
      };

      const items: LibraryResponse["items"] = prompts.map((p) => ({
        id: p.id,
        name: readableTitle(p) || p.id,
        description: `${p.targetId} · ${p.outputLanguage} · saved ${p.createdAt.slice(0, 10)}`,
        targetId: p.targetId,
        tags: p.tags,
        outputLanguage: p.outputLanguage,
        createdAt: p.createdAt,
        // A saved prompt with its IR can be reopened in the workspace; one
        // saved before the IR was stored stays read-only.
        hasIr: Boolean(p.ir),
        ir: p.ir,
      }));

      const response: LibraryResponse = {
        items,
        total: prompts.length,
        hasNext: prompts.length >= (query.limit || 20),
        requestId: (req as any).id,
      };

      addRateLimitHeaders(res);
      // Saved prompts belong to one caller; never let a shared cache keep them.
      res.setHeader("Cache-Control", "no-store");
      res.json(response);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to search library", {
        error: errMsg,
      });
    }
  },
);

/**
 * Export all saved prompts as a downloadable JSON backup (Versioned)
 */
app.get(
  `${API_BASE_PATH}/library/export`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const prompts = await storage.listPrompts(undefined, { limit: 10000, offset: 0, orderBy: "created", orderDir: "DESC" });
      addRateLimitHeaders(res);
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", "attachment; filename=\"prompt-studio-backup.json\"");
      res.setHeader("Cache-Control", "no-store");
      res.status(200).json({ exportedAt: new Date().toISOString(), count: prompts.length, prompts });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to export library", { error: errMsg });
    }
  },
);

/**
 * Save a prompt to the library (Versioned)
 *
 * The web workspace calls this after compiling so the work survives a
 * reload instead of being lost when the tab closes.
 */
app.post(
  `${API_BASE_PATH}/library`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        content?: string;
        ir?: unknown;
        title?: string;
        targetId?: string;
        outputLanguage?: string;
        tags?: Record<string, string>;
      };

      if (!body.content || typeof body.content !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "Content is required and must be a string",
        });
        return;
      }

      if (!body.content.trim()) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "Content must not be whitespace-only",
        });
        return;
      }

      // The IR is optional (older callers only send rendered text) but when it
      // is present it must be an object, so the saved prompt can reopen in the
      // workspace instead of being read back as flat text.
      if (
        body.ir !== undefined &&
        (body.ir === null || typeof body.ir !== "object" || Array.isArray(body.ir))
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir",
          message: "IR must be an object when provided",
        });
        return;
      }

      const now = new Date().toISOString();
      const tags: Record<string, string> = {
        ...(body.tags || {}),
        ...(body.title ? { title: body.title } : {}),
        source: "web",
      };
      const id = await storage.createPrompt({
        id: generateId(),
        contentHash: createHash("sha256").update(body.content).digest("hex"),
        content: body.content,
        ir: body.ir as PromptEntity["ir"],
        targetId: body.targetId || "chat_completion",
        outputLanguage: body.outputLanguage || "en",
        tags,
        createdAt: now,
        updatedAt: now,
        version: 1,
      });

      addRateLimitHeaders(res);
      res.setHeader("Cache-Control", "no-store");
      res.status(201).json({
        id,
        createdAt: now,
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to save prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Delete a saved prompt from the library (Versioned)
 */
app.delete(
  `${API_BASE_PATH}/library/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      const existing = await storage.getPrompt(id);
      if (!existing) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Prompt not found");
        return;
      }
      await storage.deletePrompt(id);
      addRateLimitHeaders(res);
      res.setHeader("Cache-Control", "no-store");
      res.status(204).send();
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to delete prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Rename a saved prompt in the library (Versioned)
 */
app.put(
  `${API_BASE_PATH}/library/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      const body = req.body as { title?: string };
      if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "title",
          message: "title is required",
        });
        return;
      }
      const existing = await storage.getPrompt(id);
      if (!existing) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Prompt not found");
        return;
      }
      const updated = await storage.updatePrompt(id, {
        tags: { ...(existing.tags || {}), title: body.title.trim() },
      });
      addRateLimitHeaders(res);
      res.setHeader("Cache-Control", "no-store");
      res.json({ id, title: body.title.trim(), updatedAt: updated?.updatedAt });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to rename prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Fork (duplicate) a saved prompt in the library
 */
app.post(
  `${API_BASE_PATH}/library/:id/fork`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const existing = await storage.getPrompt(req.params.id);
      if (!existing) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Prompt not found");
        return;
      }
      const now = new Date().toISOString();
      const newTitle = `Copy of ${existing.tags?.title || "prompt"}`;
      const id = await storage.createPrompt({
        id: generateId(),
        contentHash: existing.contentHash,
        content: existing.content,
        ir: existing.ir,
        targetId: existing.targetId,
        outputLanguage: existing.outputLanguage,
        tags: { ...(existing.tags || {}), title: newTitle },
        createdAt: now,
        updatedAt: now,
        version: 1,
      });
      addRateLimitHeaders(res);
      res.setHeader("Cache-Control", "no-store");
      res.status(201).json({ id, title: newTitle, createdAt: now });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to fork prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Compare two saved prompts structurally (Versioned)
 */
app.post(
  `${API_BASE_PATH}/library/compare`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as { a?: string; b?: string };
      if (!body.a || !body.b) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "a/b",
          message: "Both 'a' and 'b' prompt ids are required",
        });
        return;
      }
      const [pa, pb] = await Promise.all([
        storage.getPrompt(body.a),
        storage.getPrompt(body.b),
      ]);
      if (!pa || !pb) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Prompt not found");
        return;
      }
      const diff = diffPrompts(pa.content, pb.content);
      addRateLimitHeaders(res);
      res.setHeader("Cache-Control", "no-store");
      res.json({ a: body.a, b: body.b, diff });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to compare prompts", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get prompt by ID (Versioned)
 */
app.get(
  `${API_BASE_PATH}/prompts/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const prompt = await storage.getPrompt(req.params.id);
      if (!prompt) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Prompt not found");
        return;
      }
      res.json(prompt);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get critique for prompt (Versioned)
 */
app.get(
  `${API_BASE_PATH}/prompts/:id/critique`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const critique = await storage.getCritiqueByPromptId(req.params.id);
      if (!critique) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Critique not found");
        return;
      }
      addRateLimitHeaders(res);
      res.json({ ...critique, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get critique", {
        error: errMsg,
      });
    }
  },
);

// ============================================================================
// Phase 4: Projects Endpoints (Versioned)
// ============================================================================

/**
 * Create a new project
 */
app.post(
  `${API_BASE_PATH}/projects`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as ProjectCreateRequest;

      if (!body.name || typeof body.name !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "name",
          message: "Project name is required",
        });
        return;
      }

      const projectId = `proj_${Date.now()}_${randomUUID().slice(0, 9)}`;
      const now = new Date().toISOString();

      await storage.createProject({
        id: projectId,
        name: body.name,
        description: body.description,
        ownerId: "current_user", // In production, get from auth
        tags: body.tags || {},
        metadata: body.metadata,
        createdAt: now,
        updatedAt: now,
        promptCount: 0,
      });

      const project = await storage.getProject(projectId);
      addRateLimitHeaders(res);
      res.status(201).json({ project: project!, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to create project", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get project by ID (Versioned)
 */
app.get(
  `${API_BASE_PATH}/projects/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const project = await storage.getProject(req.params.id);
      if (!project) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Project not found", {
          id: req.params.id,
          requestId: (req as any).id,
        });
        return;
      }
      addRateLimitHeaders(res);
      res.json({ project, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get project", {
        error: errMsg,
      });
    }
  },
);

/**
 * List projects for current user (Versioned)
 */
app.get(
  `${API_BASE_PATH}/projects`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const projects = await storage.listProjects("current_user");
      addRateLimitHeaders(res);
      res.json({ projects, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to list projects", {
        error: errMsg,
      });
    }
  },
);

/**
 * Update project (Versioned)
 */
app.patch(
  `${API_BASE_PATH}/projects/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const existing = await storage.getProject(req.params.id);
      if (!existing) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Project not found", {
          id: req.params.id,
          requestId: (req as any).id,
        });
        return;
      }

      const body = req.body as ProjectUpdateRequest;
      await storage.updateProject(req.params.id, body);
      const project = await storage.getProject(req.params.id);
      addRateLimitHeaders(res);
      res.json({ project: project!, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to update project", {
        error: errMsg,
      });
    }
  },
);

/**
 * Delete project (Versioned)
 */
app.delete(
  `${API_BASE_PATH}/projects/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const existing = await storage.getProject(req.params.id);
      if (!existing) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Project not found", {
          id: req.params.id,
          requestId: (req as any).id,
        });
        return;
      }

      await storage.deleteProject(req.params.id);
      addRateLimitHeaders(res);
      res.json({ message: "Project deleted", requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to delete project", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get project items (prompts, versions, refinements, critiques) (Versioned)
 */
app.get(
  `${API_BASE_PATH}/projects/:id/items`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const typesParam = req.query.types as string;
      const allTypes = ["prompt", "version", "refinement", "critique"] as const;
      const typedTypes = typesParam ? typesParam.split(",") : [...allTypes];
      const validTypes = typedTypes.filter((t) =>
        allTypes.includes(t as any),
      ) as ("prompt" | "version" | "refinement" | "critique")[];
      const types = (validTypes.length > 0 ? validTypes : [...allTypes]) as (
        "prompt" | "version" | "refinement" | "critique"
      )[];

      const items = await storage.getProjectItems(req.params.id, types);

      const response: ProjectItemsResponse = {
        prompts: items.prompts.map((p: any) => ({
          id: p.id,
          name:
            p.title ||
            p.content.substring(0, 100) + (p.content.length > 100 ? "..." : ""),
          description: p.description,
          targetId: p.targetId,
          tags: p.tags,
          createdAt: p.createdAt,
        })),
        versions: items.versions.map((v: any) => ({
          id: v.id,
          promptId: v.promptId,
          version: v.version,
          description: v.description,
          createdAt: v.createdAt,
          tags: v.tags,
        })),
        refinements: items.refinements.map((r: any) => ({
          id: r.id,
          promptId: r.promptId,
          feedback: r.feedback,
          cycle: r.cycle,
          verdict: r.verdict,
          createdAt: r.createdAt,
        })),
        critiques: items.critiques.map((c: any) => ({
          id: c.id,
          promptId: c.promptId,
          verdict: c.verdict,
          overallScore: c.overallScore,
          issuesCount: c.issuesCount,
          createdAt: c.createdAt,
        })),
      };

      addRateLimitHeaders(res);
      res.json({ ...response, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get project items", {
        error: errMsg,
      });
    }
  },
);

// ============================================================================
// Phase 4: Export Endpoints
// ============================================================================

/**
 * Export prompt to various formats (Versioned)
 */
app.post(
  `${API_BASE_PATH}/export`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as ExportRequest;

      if (!body.resourceId || typeof body.resourceId !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "resourceId",
          message: "Resource ID is required",
        });
        return;
      }

      if (!body.promptId || typeof body.promptId !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "promptId",
          message: "Prompt ID is required",
        });
        return;
      }

      if (!body.format || typeof body.format !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "format",
          message: "Export format is required",
        });
        return;
      }

      // Get the prompt and process it
      const prompt = await storage.getPrompt(body.promptId);
      if (!prompt) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Prompt not found");
        return;
      }

      // Create IR from prompt
      let ir: PromptIR;
      if (prompt.id) {
        // Create a minimal IR from the prompt
        ir = {
          schemaVersion: "1.0.0",
          id: prompt.id,
          sourceHash: prompt.contentHash,
          outputLanguage: prompt.outputLanguage,
          intent: {
            goal: prompt.content.substring(0, 200),
            audience: "developer",
            successCriteria: "Clear, actionable prompt output",
            constraints: [],
            preferences: [],
            nonGoals: [],
            knownUnknowns: [],
            contradictions: [],
            failureModes: [],
          },
          target: { id: prompt.targetId, version: "1.0.0" },
          tags: prompt.tags,
          createdAt: prompt.createdAt,
          updatedAt: prompt.updatedAt,
          rendered: prompt.content,
        };
      } else {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "prompt",
          message: "Invalid prompt format",
        });
        return;
      }

      const result = exportPrompt(ir, body.format, {
        outputLanguage: body.outputLanguage || "en",
        title: body.title,
        description: body.description,
      });

      addRateLimitHeaders(res);
      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="prompt${body.format === "json" ? "" : "_" + body.promptId}${result.extension}"`,
      );
      res.setHeader("X-Request-ID", (req as any).id);
      res.send(result.content);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to export prompt", {
        error: errMsg,
      });
    }
  },
);

/**
 * Create a new server
 */
app.post(
  `${API_BASE_PATH}/servers`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        name: string;
        url?: string;
        type?: string;
        metadata?: Record<string, string | string[]>;
      };

      if (!body.name || typeof body.name !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "name",
          message: "Server name is required",
        });
        return;
      }

      const serverId = `srv_${Date.now()}_${randomUUID().slice(0, 9)}`;
      const now = new Date().toISOString();

      await storage.createServer({
        id: serverId,
        name: body.name,
        url: body.url,
        type: body.type,
        metadata: body.metadata,
        createdAt: now,
        updatedAt: now,
      });

      const server = await storage.getServer(serverId);
      addRateLimitHeaders(res);
      res.status(201).json({ server, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to create server", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get server by ID
 */
app.get(
  `${API_BASE_PATH}/servers/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const server = await storage.getServer(req.params.id);
      if (!server) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Server not found", {
          id: req.params.id,
          requestId: (req as any).id,
        });
        return;
      }
      addRateLimitHeaders(res);
      res.json({ server, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get server", {
        error: errMsg,
      });
    }
  },
);

/**
 * List servers with optional filtering
 */
app.get(
  `${API_BASE_PATH}/servers`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const type = req.query.type as string;
      const q = req.query.q as string;

      const filters: any = {};
      if (type) filters.type = type;
      if (q) filters.name = q;

      const servers = await storage.listServers(filters);
      addRateLimitHeaders(res);
      res.json({ servers, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to list servers", {
        error: errMsg,
      });
    }
  },
);

/**
 * Update server (PATCH)
 */
app.patch(
  `${API_BASE_PATH}/servers/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const existing = await storage.getServer(req.params.id);
      if (!existing) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Server not found", {
          id: req.params.id,
          requestId: (req as any).id,
        });
        return;
      }

      const body = req.body as {
        name?: string;
        url?: string;
        type?: string;
        metadata?: Record<string, string | string[]>;
      };
      await storage.updateServer(req.params.id, body);
      const server = await storage.getServer(req.params.id);
      addRateLimitHeaders(res);
      res.json({ server, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to update server", {
        error: errMsg,
      });
    }
  },
);

/**
 * Delete server
 */
app.delete(
  `${API_BASE_PATH}/servers/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const existing = await storage.getServer(req.params.id);
      if (!existing) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Server not found", {
          id: req.params.id,
          requestId: (req as any).id,
        });
        return;
      }

      await storage.deleteServer(req.params.id);
      addRateLimitHeaders(res);
      res.json({ message: "Server deleted", requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to delete server", {
        error: errMsg,
      });
    }
  },
);

// ============================================================================
// Phase 4: Version Restore Endpoints (Versioned)
// ============================================================================

/**
 * Restore a version as a new prompt
 */
app.post(
  `${API_BASE_PATH}/versions/:id/restore`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as VersionRestoreRequest;
      if (!body.title) {
        body.title = "Restored from version";
      }
      const newPromptId = await storage.restoreVersionAsNew(
        req.params.id,
        body.title,
      );

      const newPrompt = await storage.getPrompt(newPromptId);
      addRateLimitHeaders(res);
      res.status(201).json({
        newPromptId,
        message: `Version restored as new prompt: ${newPromptId}`,
        requestId: (req as any).id,
      } as VersionRestoreResponse);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to restore version", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get all versions for a prompt (Versioned)
 */
app.get(
  `${API_BASE_PATH}/prompts/:id/versions`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const versions = await storage.getVersionsByPromptId(req.params.id);

      const response: VersionResponse[] = versions.map((v) => ({
        id: v.id,
        parentId: v.parentId,
        promptId: v.promptId,
        description: v.description,
        version: v.version,
        commitId: v.commitId,
        authorId: v.authorId,
        tags: v.tags,
        createdAt: v.createdAt,
        irSnapshot: v.irSnapshot ? JSON.parse(v.irSnapshot) : undefined,
      }));

      addRateLimitHeaders(res);
      res.json({ versions: response, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get versions", {
        error: errMsg,
      });
    }
  },
);

// ============================================================================
// Phase 10: Version Control Endpoints
// ============================================================================

/**
 * Create a new version of a prompt
 */
app.post(
  `${API_BASE_PATH}/prompts/:id/versions`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as { message: string; author: string };
      if (!body.message || typeof body.message !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "message",
          message: "Version message is required",
        });
        return;
      }
      if (!body.author || typeof body.author !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "author",
          message: "Author is required",
        });
        return;
      }

      const prompt = await storage.getPrompt(req.params.id);
      if (!prompt) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Prompt not found");
        return;
      }

      // Convert PromptEntity to PromptIR
      const ir: PromptIR = {
        schemaVersion: "1.0.0",
        id: prompt.id,
        sourceHash: prompt.contentHash,
        outputLanguage: prompt.outputLanguage,
        intent: {
          goal: prompt.content.substring(0, 200),
          audience: "developer",
          successCriteria: "Clear, actionable prompt output",
          constraints: [],
          preferences: [],
          nonGoals: [],
          knownUnknowns: [],
          contradictions: [],
          failureModes: [],
        },
        target: { id: prompt.targetId, version: "1.0.0" },
        tags: prompt.tags,
        createdAt: prompt.createdAt,
        updatedAt: prompt.updatedAt,
        rendered: prompt.content,
      };

      const version = await versionControlService.createVersion(
        req.params.id,
        ir,
        body.message,
        body.author,
      );

      addRateLimitHeaders(res);
      res.status(201).json({
        version: {
          id: version.id,
          promptId: version.promptId,
          version: version.version,
          message: version.message,
          timestamp: version.timestamp,
          author: version.author,
        },
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to create version", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get current version of a prompt
 */
app.get(
  `${API_BASE_PATH}/prompts/:id/current-version`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const version = await versionControlService.getCurrentVersion(
        req.params.id,
      );

      if (!version) {
        sendError(
          res,
          404,
          ERROR_TYPES.NOT_FOUND,
          "No versions found for this prompt",
        );
        return;
      }

      addRateLimitHeaders(res);
      res.json({
        version: {
          id: version.id,
          promptId: version.promptId,
          version: version.version,
          message: version.message,
          timestamp: version.timestamp,
          author: version.author,
        },
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to get current version",
        { error: errMsg },
      );
    }
  },
);

/**
 * Compare two versions of a prompt
 */
app.post(
  `${API_BASE_PATH}/prompts/:id/versions/compare`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as { v1Id: string; v2Id: string };
      if (!body.v1Id || !body.v2Id) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "v1Id/v2Id",
          message: "Both version IDs are required",
        });
        return;
      }

      const diff = await versionControlService.compareVersions(
        req.params.id,
        body.v1Id,
        body.v2Id,
      );

      if (!diff) {
        sendError(
          res,
          404,
          ERROR_TYPES.NOT_FOUND,
          "One or both versions not found",
        );
        return;
      }

      addRateLimitHeaders(res);
      res.json({
        diff: {
          oldVersion: diff.oldVersion,
          newVersion: diff.newVersion,
          changes: diff.diff,
        },
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to compare versions", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get version history with pagination
 */
app.get(
  `${API_BASE_PATH}/prompts/:id/versions/paginated`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;

      const paginated = await versionControlService.getVersions(
        req.params.id,
        page,
        limit,
      );

      addRateLimitHeaders(res);
      res.json({
        versions: paginated.versions.map((v: any) => ({
          id: v.id,
          promptId: v.promptId,
          version: v.version,
          message: v.message,
          timestamp: v.timestamp,
          author: v.author,
        })),
        total: paginated.total,
        page: paginated.page,
        limit: paginated.limit,
        totalPages: paginated.totalPages,
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to get version history",
        { error: errMsg },
      );
    }
  },
);

// ============================================================================
// Phase 4: Style Profile Endpoints (Versioned)
// ============================================================================

/**
 * Create a style profile
 */
app.post(
  `${API_BASE_PATH}/style-profiles`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as StyleProfileCreateRequest;
      if (!body.name || typeof body.name !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "name",
          message: "Style profile name is required",
        });
        return;
      }

      const profileId = `style_${Date.now()}_${randomUUID().slice(0, 9)}`;
      const now = new Date().toISOString();

      await storage.createStyleProfile({
        id: profileId,
        name: body.name,
        description: body.description,
        ownerId: "current_user",
        style: body.style,
        tags: body.tags || [],
        active: false,
        createdAt: now,
        updatedAt: now,
      });

      const profile = await storage.getStyleProfile(profileId);
      addRateLimitHeaders(res);
      res.status(201).json({ profile: profile!, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to create style profile",
        { error: errMsg },
      );
    }
  },
);

/**
 * Get style profile by ID
 */
app.get(
  `${API_BASE_PATH}/style-profiles/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const profile = await storage.getStyleProfile(req.params.id);
      if (!profile) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Style profile not found", {
          id: req.params.id,
          requestId: (req as any).id,
        });
        return;
      }
      addRateLimitHeaders(res);
      res.json({ profile: profile, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get style profile", {
        error: errMsg,
      });
    }
  },
);

/**
 * List style profiles for current user
 */
app.get(
  `${API_BASE_PATH}/style-profiles`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const profiles = await storage.listStyleProfiles("current_user");
      addRateLimitHeaders(res);
      res.json({ profiles: profiles, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to list style profiles",
        { error: errMsg },
      );
    }
  },
);

/**
 * Update style profile
 */
app.patch(
  `${API_BASE_PATH}/style-profiles/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as StyleProfileUpdateRequest;
      await storage.updateStyleProfile(req.params.id, body);
      const profile = await storage.getStyleProfile(req.params.id);
      addRateLimitHeaders(res);
      res.json({ profile: profile!, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to update style profile",
        { error: errMsg },
      );
    }
  },
);

/**
 * Delete style profile
 */
app.delete(
  `${API_BASE_PATH}/style-profiles/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      await storage.deleteStyleProfile(req.params.id);
      addRateLimitHeaders(res);
      res.json({
        message: "Style profile deleted",
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to delete style profile",
        { error: errMsg },
      );
    }
  },
);

/**
 * Activate style profile
 */
app.post(
  `${API_BASE_PATH}/style-profiles/:id/activate`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      await storage.activateStyleProfile(req.params.id);
      const profile = await storage.getStyleProfile(req.params.id);
      addRateLimitHeaders(res);
      res.json({ profile: profile!, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to activate style profile",
        { error: errMsg },
      );
    }
  },
);

/**
 * Reset style profile to defaults
 */
app.post(
  `${API_BASE_PATH}/style-profiles/:id/reset`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      await storage.resetStyleProfile(req.params.id);
      const profile = await storage.getStyleProfile(req.params.id);
      addRateLimitHeaders(res);
      res.json({ profile: profile!, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to reset style profile",
        { error: errMsg },
      );
    }
  },
);

// ============================================================================
// Phase 5: Test Run Endpoints (Versioned)
// ============================================================================

/**
 * SSE endpoint for test run progress
 */
app.get(
  `${API_BASE_PATH}/test-runs/:id/events`,
  authMiddleware,
  (req: Request, res: Response) => {
    const testRunId = req.params.id;

    // Validate test run ID format (basic sanitization)
    if (
      !testRunId ||
      testRunId.trim() === "" ||
      testRunId.length > 100 ||
      /[<>\"'&]/.test(testRunId)
    ) {
      sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
        field: "id",
        message: "Invalid test run ID format",
      });
      return;
    }

    const clientId = sseManager.addClient(res, [`test_${testRunId}`]);

    // Clean up on client disconnect
    req.on("close", () => {
      sseManager.removeClient(clientId);
    });

    req.on("error", (err) => {
      console.error("SSE client error:", err);
      sseManager.removeClient(clientId);
    });
  },
);

/**
 * Create a new test run (Versioned)
 */
app.post(
  `${API_BASE_PATH}/test-runs`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as TestRunRequest;

      // Validate input field
      if (!body.input || typeof body.input !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "input",
          message: "Input is required and must be a string",
        });
        return;
      }

      // Validate input is not whitespace-only
      if (!body.input.trim()) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "input",
          message: "Input must not be whitespace-only",
        });
        return;
      }

      // Validate promptId if provided (optional field)
      if (body.promptId !== undefined && typeof body.promptId !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "promptId",
          message: "Prompt ID must be a string",
        });
        return;
      }

      const testRunId = `test_${Date.now()}_${randomUUID().slice(0, 9)}`;
      // Use provided traceId or auto-generate
      const traceId =
        body.traceId || `trace_${Date.now()}_${randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();

      const testRun = {
        id: testRunId,
        promptId: body.promptId,
        styleProfileId: body.styleProfileId,
        status: "pending" as const,
        input: body.input,
        inputLanguage: body.inputLanguage || "en",
        outputLanguage: body.outputLanguage || "en",
        targetId: body.targetId || "chat_completion",
        mode: body.mode || "quick",
        iterations: body.iterations,
        traceId,
        createdAt: now,
      };

      await storage.createTestRun(testRun);
      const created = await storage.getTestRun(testRunId);

      const response: TestRunResponse = {
        id: created!.id,
        promptId: created!.promptId,
        styleProfileId: created!.styleProfileId,
        status: created!.status,
        input: created!.input,
        iterations: created!.iterations,
        inputLanguage: created!.inputLanguage,
        outputLanguage: created!.outputLanguage,
        targetId: created!.targetId,
        mode: created!.mode,
        traceId: created!.traceId,
        createdAt: created!.createdAt,
      };

      addRateLimitHeaders(res);
      res.status(201).json({
        testRun: response,
        traceId: created!.traceId,
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to create test run", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get test run by ID (Versioned)
 */
app.get(
  `${API_BASE_PATH}/test-runs/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const testRun = await storage.getTestRun(req.params.id);
      if (!testRun) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Test run not found", {
          id: req.params.id,
        });
        return;
      }

      const response: TestRunResponse = {
        id: testRun.id,
        promptId: testRun.promptId,
        styleProfileId: testRun.styleProfileId,
        status: testRun.status,
        input: testRun.input,
        iterations: testRun.iterations,
        currentIteration: testRun.currentIteration,
        inputLanguage: testRun.inputLanguage,
        outputLanguage: testRun.outputLanguage,
        targetId: testRun.targetId,
        mode: testRun.mode,
        createdAt: testRun.createdAt,
        startedAt: testRun.startedAt,
        completedAt: testRun.completedAt,
        errorMessage: testRun.errorMessage,
        results: testRun.output as unknown[] | undefined,
      };

      addRateLimitHeaders(res);
      res.json({ testRun: response, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get test run", {
        error: errMsg,
      });
    }
  },
);

/**
 * List test runs (Versioned)
 */
app.get(
  `${API_BASE_PATH}/test-runs`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const filters: Record<string, string | undefined> = {
        status: req.query.status as string,
        promptId: req.query.promptId as string,
        styleProfileId: req.query.styleProfileId as string,
        createdAfter: req.query.createdAfter as string,
        createdBefore: req.query.createdBefore as string,
      };

      const cleanFilters: any = {};
      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== "") {
          cleanFilters[key] = value;
        }
      }

      const testRuns = await storage.listTestRuns(cleanFilters, {
        limit: req.query.limit ? parseInt(req.query.limit as string) : 50,
        offset: req.query.offset ? parseInt(req.query.offset as string) : 0,
      });

      const response: TestRunListResponse = testRuns.map((t) => ({
        id: t.id,
        promptId: t.promptId,
        styleProfileId: t.styleProfileId,
        status: t.status,
        input: t.input,
        iterations: t.iterations,
        currentIteration: t.currentIteration,
        inputLanguage: t.inputLanguage,
        outputLanguage: t.outputLanguage,
        targetId: t.targetId,
        mode: t.mode,
        createdAt: t.createdAt,
        startedAt: t.startedAt,
        completedAt: t.completedAt,
        errorMessage: t.errorMessage,
      }));

      addRateLimitHeaders(res);
      res.json({ testRuns: response, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to list test runs", {
        error: errMsg,
      });
    }
  },
);

/**
 * Update test run (Versioned)
 */
app.patch(
  `${API_BASE_PATH}/test-runs/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as TestRunUpdateRequest;
      // Check if test run exists
      const existingTestRun = await storage.getTestRun(req.params.id);
      if (!existingTestRun) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Test run not found", {
          id: req.params.id,
        });
        return;
      }
      await storage.updateTestRun(req.params.id, {
        status: body.status as any,
        errorMessage: body.errorMessage,
        output: body.results,
      });
      const testRun = await storage.getTestRun(req.params.id);
      addRateLimitHeaders(res);
      res.json({
        testRun: {
          id: testRun!.id,
          promptId: testRun!.promptId,
          styleProfileId: testRun!.styleProfileId,
          status: testRun!.status,
          input: testRun!.input,
          iterations: testRun!.iterations,
          currentIteration: testRun!.currentIteration,
          inputLanguage: testRun!.inputLanguage,
          outputLanguage: testRun!.outputLanguage,
          targetId: testRun!.targetId,
          mode: testRun!.mode,
          createdAt: testRun!.createdAt,
          startedAt: testRun!.startedAt,
          completedAt: testRun!.completedAt,
          errorMessage: testRun!.errorMessage,
        },
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to update test run", {
        error: errMsg,
      });
    }
  },
);

/**
 * Delete test run (Versioned)
 */
app.delete(
  `${API_BASE_PATH}/test-runs/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      // Check if test run exists
      const existingTestRun = await storage.getTestRun(req.params.id);
      if (!existingTestRun) {
        sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Test run not found", {
          id: req.params.id,
        });
        return;
      }
      await storage.deleteTestRun(req.params.id);
      addRateLimitHeaders(res);
      res.json({ message: "Test run deleted", requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to delete test run", {
        error: errMsg,
      });
    }
  },
);

// ============================================================================
// Phase 7: Webhook Endpoints (Versioned)
// ============================================================================

/**
 * Create webhook - POST /v1/webhooks
 */
app.post(`${API_BASE_PATH}/webhooks`, authMiddleware, createWebhookHandler);

/**
 * List webhooks - GET /v1/webhooks
 */
app.get(`${API_BASE_PATH}/webhooks`, authMiddleware, listWebhooksHandler);

/**
 * Get webhook by ID - GET /v1/webhooks/:id
 */
app.get(`${API_BASE_PATH}/webhooks/:id`, authMiddleware, getWebhookHandler);

/**
 * Update webhook - PATCH /v1/webhooks/:id
 */
app.patch(
  `${API_BASE_PATH}/webhooks/:id`,
  authMiddleware,
  updateWebhookHandler,
);

/**
 * Delete webhook - DELETE /v1/webhooks/:id
 */
app.delete(
  `${API_BASE_PATH}/webhooks/:id`,
  authMiddleware,
  deleteWebhookHandler,
);

/**
 * Get webhook deliveries - GET /v1/webhooks/:id/deliveries
 */
app.get(
  `${API_BASE_PATH}/webhooks/:id/deliveries`,
  authMiddleware,
  getWebhookDeliveriesHandler,
);


// ============================================================================
// 405 Method Not Allowed Handler
// ============================================================================

/**
 * Middleware to return 405 Method Not Allowed for routes that exist but
 * don't support the requested method
 */
function methodNotAllowedHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // This handler runs before the 404 handler
  // Express sets res.statusCode to 405 for method mismatch in some cases,
  // but we need to handle it explicitly for RFC 9457 compliance
  res.status(405).json({
    type: "https://api.prompt-studio.com/errors/method-not-allowed",
    title: "Method Not Allowed",
    status: 405,
    detail: `Method ${req.method} is not allowed for this endpoint`,
  });
}

// Register method not allowed handlers for known routes
const knownRoutes = [
  { path: "/v1/projects", methods: ["GET", "POST", "PATCH", "DELETE"] },
  { path: "/v1/prompts", methods: ["GET", "POST"] },
  { path: "/v1/compile", methods: ["POST"] },
  { path: "/v1/understand", methods: ["POST"] },
  { path: "/v1/critique", methods: ["POST"] },
  { path: "/v1/refine", methods: ["POST"] },
  { path: "/v1/decompose", methods: ["POST"] },
  { path: "/v1/library", methods: ["GET", "POST"] },
  { path: "/v1/library/export", methods: ["GET"] },
  { path: "/v1/library/:id", methods: ["PUT", "DELETE"] },
  { path: "/v1/library/compare", methods: ["POST"] },
  { path: "/v1/library/:id/fork", methods: ["POST"] },
  { path: "/v1/badge", methods: ["GET"] },
  { path: "/v1/audit", methods: ["GET"] },
  { path: "/v1/compile/targets", methods: ["POST"] },
  { path: "/v1/explain", methods: ["POST"] },
  { path: "/v1/export", methods: ["POST"] },
  { path: "/v1/servers", methods: ["GET", "POST"] },
  { path: "/v1/servers/:id", methods: ["GET", "PATCH", "DELETE"] },
  { path: "/v1/test-runs", methods: ["GET", "POST"] },
  { path: "/v1/style-profiles", methods: ["GET", "POST"] },
  { path: "/v1/style-profiles/:id", methods: ["GET", "PATCH", "DELETE"] },
  { path: "/v1/style-profiles/:id/activate", methods: ["POST"] },
  { path: "/v1/style-profiles/:id/reset", methods: ["POST"] },
  { path: "/v1/webhooks", methods: ["GET", "POST"] },
  { path: "/v1/webhooks/:id", methods: ["GET", "PATCH", "DELETE"] },
  { path: "/v1/webhooks/:id/deliveries", methods: ["GET"] },
  { path: "/v1/templates", methods: ["GET", "POST"] },
  { path: "/v1/templates/:id", methods: ["GET", "PATCH", "DELETE"] },
  { path: "/v1/templates/:id/usage", methods: ["POST"] },
  { path: "/v1/templates/:id/share", methods: ["POST"] },
  { path: "/v1/templates/:id/collaborators", methods: ["GET"] },
  {
    path: "/v1/templates/:id/collaborators/:userId",
    methods: ["PATCH", "DELETE"],
  },
  { path: "/v1/templates/:id/metrics", methods: ["GET"] },
  { path: "/v1/templates/import", methods: ["POST"] },
  { path: "/v1/templates/export", methods: ["POST"] },
];

// Add before 404 handler - check for method not allowed
app.use((req: Request, res: Response, next: NextFunction) => {
  const routeInfo = knownRoutes.find((r) =>
    req.path.startsWith(r.path.split(":")[0]),
  );

  if (routeInfo && !routeInfo.methods.includes(req.method)) {
    // Add rate limit headers
    addRateLimitHeaders(res);

    res.status(405).json({
      type: "https://api.prompt-studio.com/errors/method-not-allowed",
      title: "Method Not Allowed",
      status: 405,
      detail: {
        message: `Method ${req.method} is not allowed for this endpoint`,
      },
      requestId: (req as any).id,
    });
    return;
  }

  next();
});

// ============================================================================
// Analytics Endpoints
// ============================================================================

createAnalyticsEndpoints(app, API_BASE_PATH);

// ============================================================================
// Phase 10: Template Management Endpoints
// ============================================================================

/**
 * Get template library with search and filter
 */
app.get(
  `${API_BASE_PATH}/templates`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const query = req.query as {
        search?: string;
        category?: string;
        tags?: string;
        page?: string;
        limit?: string;
      };

      const page = parseInt(query.page || "1");
      const limit = parseInt(query.limit || "10");
      const search = query.search || "";
      const category = query.category || "All";
      const tags = query.tags ? query.tags.split(",") : [];

      // In a real implementation, this would query a database
      // For now, we'll return mock data similar to TemplateLibrary
      const mockTemplates = [
        {
          id: "1",
          name: "Project Brainstorming",
          category: "Creative",
          description:
            "Generate innovative project ideas with structured analysis.",
          content: "I need to brainstorm a new project for...",
          version: "1.0.0",
          tags: ["brainstorm", "innovation", "ideation"],
          author: "System",
          createdAt: "2026-01-15T10:30:00Z",
          updatedAt: "2026-01-15T10:30:00Z",
          usageCount: 42,
          averageRating: 4.8,
        },
        {
          id: "2",
          name: "Code Refactoring",
          category: "Technical",
          description: "Optimize and clean up existing codebases.",
          content: "Review and refactor the following code snippet...",
          version: "1.2.0",
          tags: ["code", "refactor", "clean-code"],
          author: "System",
          createdAt: "2026-01-16T14:22:00Z",
          updatedAt: "2026-01-16T14:22:00Z",
          usageCount: 128,
          averageRating: 4.9,
        },
        {
          id: "3",
          name: "Business Strategy Plan",
          category: "Business",
          description:
            "Develop comprehensive business strategies and roadmaps.",
          content: "Create a business strategy plan for...",
          version: "1.1.0",
          tags: ["strategy", "business", "roadmap"],
          author: "System",
          createdAt: "2026-01-17T09:15:00Z",
          updatedAt: "2026-01-17T09:15:00Z",
          usageCount: 89,
          averageRating: 4.6,
        },
        {
          id: "4",
          name: "Educational Explainer",
          category: "Educational",
          description:
            "Break down complex topics into simple, understandable explanations.",
          content: "Explain the following concept to a beginner...",
          version: "1.0.5",
          tags: ["education", "learning", "explanation"],
          author: "System",
          createdAt: "2026-01-18T11:45:00Z",
          updatedAt: "2026-01-18T11:45:00Z",
          usageCount: 67,
          averageRating: 4.7,
        },
        {
          id: "5",
          name: "Email Professionalization",
          category: "Productivity",
          description:
            "Transform rough notes into professional business emails.",
          content: "Draft a professional email based on these points...",
          version: "1.0.0",
          tags: ["email", "professional", "writing"],
          author: "System",
          createdAt: "2026-01-19T16:30:00Z",
          updatedAt: "2026-01-19T16:30:00Z",
          usageCount: 203,
          averageRating: 4.5,
        },
      ];

      const filtered = mockTemplates.filter((t) => {
        const matchesSearch =
          t.name.toLowerCase().includes(search.toLowerCase()) ||
          t.description.toLowerCase().includes(search.toLowerCase()) ||
          t.tags.some((tag) =>
            tag.toLowerCase().includes(search.toLowerCase()),
          );
        const matchesCategory = category === "All" || t.category === category;
        const matchesTags =
          tags.length === 0 || tags.every((tag) => t.tags.includes(tag));
        return matchesSearch && matchesCategory && matchesTags;
      });

      const start = (page - 1) * limit;
      const end = start + limit;
      const paginated = filtered.slice(start, end);

      addRateLimitHeaders(res);
      res.json({
        templates: paginated,
        total: filtered.length,
        page,
        limit,
        totalPages: Math.ceil(filtered.length / limit),
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to get template library",
        { error: errMsg },
      );
    }
  },
);

/**
 * Create a new template
 */
app.post(
  `${API_BASE_PATH}/templates`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        name: string;
        category: string;
        description: string;
        content: string;
        tags: string[];
        author?: string;
      };

      if (!body.name || typeof body.name !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "name",
          message: "Template name is required",
        });
        return;
      }

      if (!body.content || typeof body.content !== "string") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "Template content is required",
        });
        return;
      }

      const templateId = `template_${Date.now()}_${randomUUID().slice(0, 9)}`;
      const now = new Date().toISOString();
      const author = body.author || "current_user";

      const template = {
        id: templateId,
        name: body.name,
        category: body.category,
        description: body.description,
        content: body.content,
        version: "1.0.0",
        tags: body.tags || [],
        author,
        createdAt: now,
        updatedAt: now,
        usageCount: 0,
        averageRating: 0,
      };

      // In production, this would be stored in a database
      // For now, we'll just return the created template

      addRateLimitHeaders(res);
      res.status(201).json({ template, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to create template", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get template by ID
 */
app.get(
  `${API_BASE_PATH}/templates/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      if (!templateId || templateId === "") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID is required",
        });
        return;
      }

      // In production, this would query a database
      // For now, return mock template
      const mockTemplate = {
        id: templateId,
        name: "Sample Template",
        category: "Productivity",
        description: "A sample template for demonstration",
        content: "This is a sample template content...",
        version: "1.0.0",
        tags: ["sample", "demo"],
        author: "current_user",
        createdAt: "2026-01-20T10:00:00Z",
        updatedAt: "2026-01-20T10:00:00Z",
        usageCount: 10,
        averageRating: 4.2,
      };

      addRateLimitHeaders(res);
      res.json({ template: mockTemplate, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get template", {
        error: errMsg,
      });
    }
  },
);

/**
 * Update template
 */
app.patch(
  `${API_BASE_PATH}/templates/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      const body = req.body as {
        name?: string;
        category?: string;
        description?: string;
        content?: string;
        tags?: string[];
      };

      if (!templateId || templateId === "") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID is required",
        });
        return;
      }

      // In production, this would update the database
      // For now, return updated template
      const updatedTemplate = {
        id: templateId,
        name: body.name || "Updated Template",
        category: body.category || "Productivity",
        description: body.description || "An updated template",
        content: body.content || "Updated content...",
        version: "1.0.1",
        tags: body.tags || ["updated"],
        author: "current_user",
        createdAt: "2026-01-20T10:00:00Z",
        updatedAt: new Date().toISOString(),
        usageCount: 10,
        averageRating: 4.2,
      };

      addRateLimitHeaders(res);
      res.json({ template: updatedTemplate, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to update template", {
        error: errMsg,
      });
    }
  },
);

/**
 * Delete template
 */
app.delete(
  `${API_BASE_PATH}/templates/:id`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      if (!templateId || templateId === "") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID is required",
        });
        return;
      }

      // In production, this would delete from database
      addRateLimitHeaders(res);
      res.json({ message: "Template deleted", requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to delete template", {
        error: errMsg,
      });
    }
  },
);

/**
 * Track template usage for performance metrics
 */
app.post(
  `${API_BASE_PATH}/templates/:id/usage`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      const body = req.body as {
        used: boolean;
        modified?: boolean;
        durationMs?: number;
        rating?: number;
        feedback?: string;
      };

      if (!templateId || templateId === "") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID is required",
        });
        return;
      }

      // Record analytics event for template usage
      (req as any).analytics.record(
        "template_used",
        {
          templateId,
          used: body.used ?? true,
          modified: body.modified ?? false,
          durationMs: body.durationMs,
          rating: body.rating,
          feedback: body.feedback,
        },
        {
          durationMs: body.durationMs,
        },
      );

      addRateLimitHeaders(res);
      res.json({ success: true, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to track template usage",
        { error: errMsg },
      );
    }
  },
);

/**
 * Export templates (JSON or CSV)
 */
app.post(
  `${API_BASE_PATH}/templates/export`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        format: "JSON" | "CSV";
        templateIds?: string[];
        includeVersions?: boolean;
      };

      if (!body.format || !["JSON", "CSV"].includes(body.format)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "format",
          message: "Format must be JSON or CSV",
        });
        return;
      }

      // In production, this would generate actual export data
      const exportData = {
        format: body.format,
        timestamp: new Date().toISOString(),
        templates: body.templateIds
          ? []
          : [
              {
                id: "1",
                name: "Project Brainstorming",
                category: "Creative",
                description: "Generate innovative project ideas...",
                content: "I need to brainstorm a new project for...",
                version: "1.0.0",
                tags: ["brainstorm", "innovation", "ideation"],
                author: "System",
                createdAt: "2026-01-15T10:30:00Z",
                updatedAt: "2026-01-15T10:30:00Z",
              },
            ],
      };

      addRateLimitHeaders(res);
      res.json({ exportData, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to export templates", {
        error: errMsg,
      });
    }
  },
);

/**
 * Import templates from JSON or CSV
 */
app.post(
  `${API_BASE_PATH}/templates/import`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        format: "JSON" | "CSV";
        data: string | object;
        overwrite?: boolean;
      };

      if (!body.format || !["JSON", "CSV"].includes(body.format)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "format",
          message: "Format must be JSON or CSV",
        });
        return;
      }

      if (!body.data) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "data",
          message: "Import data is required",
        });
        return;
      }

      let templates: any[] = [];

      if (body.format === "JSON") {
        const jsonData =
          typeof body.data === "string" ? JSON.parse(body.data) : body.data;
        templates =
          jsonData.templates || (Array.isArray(jsonData) ? jsonData : []);
      } else {
        // CSV parsing - simplified for now
        const csvData = typeof body.data === "string" ? body.data : "";
        const lines = csvData.trim().split("\n");
        if (lines.length > 1) {
          const headers = lines[0].split(",").map((h) => h.trim());
          templates = lines.slice(1).map((line) => {
            const values = line.split(",").map((v) => v.trim());
            const obj: any = {};
            headers.forEach((h, i) => {
              obj[h] = values[i];
            });
            return obj;
          });
        }
      }

      // Process each template - create or update based on overwrite flag
      const results = templates.map((t, index) => {
        const templateId = `template_${Date.now()}_${index}_${randomUUID().slice(0, 6)}`;
        return {
          id: templateId,
          name: t.name || `Imported Template ${index + 1}`,
          category: t.category || "General",
          description: t.description || "",
          content: t.content || "",
          version: t.version || "1.0.0",
          tags: t.tags
            ? Array.isArray(t.tags)
              ? t.tags
              : t.tags.split(",").map((s: string) => s.trim())
            : [],
          author: "current_user",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          usageCount: 0,
          averageRating: 0,
        };
      });

      addRateLimitHeaders(res);
      res.status(201).json({
        templates: results,
        imported: results.length,
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to import templates", {
        error: errMsg,
      });
    }
  },
);

/**
 * Share template with another user (collaboration)
 */
app.post(
  `${API_BASE_PATH}/templates/:id/share`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      const body = req.body as {
        userId: string;
        permission: "view" | "edit" | "admin";
        message?: string;
      };

      if (!templateId || templateId === "") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID is required",
        });
        return;
      }

      if (!body.userId || !body.permission) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "userId",
          message: "User ID and permission are required",
        });
        return;
      }

      if (!["view", "edit", "admin"].includes(body.permission)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "permission",
          message: "Permission must be view, edit, or admin",
        });
        return;
      }

      // In production, this would create a sharing record in the database
      const shareRecord = {
        id: `share_${Date.now()}_${randomUUID().slice(0, 9)}`,
        templateId,
        sharedWith: body.userId,
        permission: body.permission,
        sharedBy: "current_user",
        message: body.message,
        createdAt: new Date().toISOString(),
        status: "active",
      };

      // Record analytics event
      (req as any).analytics.record("template_shared", {
        templateId,
        sharedWith: body.userId,
        permission: body.permission,
      });

      addRateLimitHeaders(res);
      res.status(201).json({ share: shareRecord, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to share template", {
        error: errMsg,
      });
    }
  },
);

/**
 * Get template collaborators
 */
app.get(
  `${API_BASE_PATH}/templates/:id/collaborators`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      if (!templateId || templateId === "") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID is required",
        });
        return;
      }

      // In production, this would query the database for collaborators
      const collaborators = [
        {
          userId: "user_1",
          name: "Alice Johnson",
          email: "alice@example.com",
          permission: "edit",
          joinedAt: "2026-01-15T10:30:00Z",
          lastActive: "2026-01-20T14:22:00Z",
        },
        {
          userId: "user_2",
          name: "Bob Smith",
          email: "bob@example.com",
          permission: "view",
          joinedAt: "2026-01-16T09:15:00Z",
          lastActive: "2026-01-19T16:30:00Z",
        },
      ];

      addRateLimitHeaders(res);
      res.json({ collaborators, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to get collaborators", {
        error: errMsg,
      });
    }
  },
);

/**
 * Update collaborator permission
 */
app.patch(
  `${API_BASE_PATH}/templates/:id/collaborators/:userId`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      const userId = req.params.userId;
      const body = req.body as {
        permission: "view" | "edit" | "admin";
      };

      if (!templateId || !userId) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID and User ID are required",
        });
        return;
      }

      if (
        !body.permission ||
        !["view", "edit", "admin"].includes(body.permission)
      ) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "permission",
          message: "Permission must be view, edit, or admin",
        });
        return;
      }

      // In production, this would update the database
      const updatedCollaborator = {
        userId,
        permission: body.permission,
        updatedAt: new Date().toISOString(),
      };

      addRateLimitHeaders(res);
      res.json({
        collaborator: updatedCollaborator,
        requestId: (req as any).id,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to update collaborator",
        { error: errMsg },
      );
    }
  },
);

/**
 * Remove collaborator
 */
app.delete(
  `${API_BASE_PATH}/templates/:id/collaborators/:userId`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      const userId = req.params.userId;

      if (!templateId || !userId) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID and User ID are required",
        });
        return;
      }

      // In production, this would delete from database
      addRateLimitHeaders(res);
      res.json({ message: "Collaborator removed", requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to remove collaborator",
        { error: errMsg },
      );
    }
  },
);

/**
 * Get template performance metrics
 */
app.get(
  `${API_BASE_PATH}/templates/:id/metrics`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const templateId = req.params.id;
      if (!templateId || templateId === "") {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "id",
          message: "Template ID is required",
        });
        return;
      }

      // In production, this would query analytics database
      const metrics = {
        templateId,
        totalUses: 1250,
        uniqueUsers: 342,
        averageRating: 4.7,
        averageDurationMs: 45000,
        completionRate: 0.87,
        modificationRate: 0.34,
        shareCount: 23,
        exportCount: 45,
        byCategory: {
          Creative: { uses: 450, rating: 4.8 },
          Technical: { uses: 380, rating: 4.9 },
          Business: { uses: 220, rating: 4.6 },
          Educational: { uses: 150, rating: 4.7 },
          Productivity: { uses: 50, rating: 4.5 },
        },
        recentActivity: [
          { date: "2026-01-20", uses: 45, avgRating: 4.8 },
          { date: "2026-01-19", uses: 52, avgRating: 4.7 },
          { date: "2026-01-18", uses: 38, avgRating: 4.9 },
          { date: "2026-01-17", uses: 41, avgRating: 4.6 },
          { date: "2026-01-16", uses: 49, avgRating: 4.8 },
        ],
        topReferrers: [
          { source: "direct", count: 580 },
          { source: "shared_link", count: 320 },
          { source: "template_library", count: 210 },
          { source: "search", count: 140 },
        ],
      };

      addRateLimitHeaders(res);
      res.json({ metrics, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(
        res,
        500,
        ERROR_TYPES.INTERNAL,
        "Failed to get template metrics",
        { error: errMsg },
      );
    }
  },
);

// ============================================================================
// Audit log endpoint
// ============================================================================

app.get(
  `${API_BASE_PATH}/audit`,
  authMiddleware,
  (req: Request, res: Response) => {
    const limit = Number((req.query as any)?.limit) || 100;
    addRateLimitHeaders(res);
    res.json({ entries: getAuditEntries(limit), requestId: (req as any).id });
  },
);

// ============================================================================
// Multi-target compile: compile one input to several targets at once
// ============================================================================

app.post(
  `${API_BASE_PATH}/compile/targets`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body: any = req.body || {};
      if (!body.content || typeof body.content !== "string" || !body.content.trim()) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "content",
          message: "Content is required and must be a non-empty string",
        });
        return;
      }
      const targets: string[] = Array.isArray(body.targets)
        ? body.targets
        : ["chat_completion"];
      if (targets.length === 0 || targets.length > 8) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "targets",
          message: "targets must be an array of 1-8 target ids",
        });
        return;
      }
      // Validate each target id is a string up front.
      for (const t of targets) {
        if (typeof t !== "string" || !t.trim()) {
          sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
            field: "targets",
            message: "Each target must be a non-empty string",
          });
          return;
        }
      }
      const results: Array<{
        targetId: string;
        prompt: string;
        score: number;
        hash?: string;
        error?: string;
      }> = [];
      for (const t of targets) {
        try {
          const compiled = await compilePrompt(body.content, { targetId: t });
          results.push({
            targetId: t,
            prompt: compiled.rendered,
            score: compiled.lint.score,
            hash: compiled.hash,
          });
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          results.push({
            targetId: t,
            prompt: "",
            score: 0,
            hash: undefined,
            error: errMsg,
          });
        }
      }
      addRateLimitHeaders(res);
      res.json({ results, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to compile targets", {
        error: errMsg,
      });
    }
  },
);

// ============================================================================
// Explain a compiled prompt (no model)
// ============================================================================

app.post(
  `${API_BASE_PATH}/explain`,
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const body: any = req.body || {};
      if (!body.ir || typeof body.ir !== "object" || Array.isArray(body.ir)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir",
          message: "ir is required and must be an object",
        });
        return;
      }
      const ir = body.ir;
      if (!ir.intent || typeof ir.intent !== "object" || Array.isArray(ir.intent)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.intent",
          message: "ir.intent is required and must be an object",
        });
        return;
      }
      if (!ir.target || typeof ir.target !== "object" || Array.isArray(ir.target)) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.target",
          message: "ir.target is required and must be an object",
        });
        return;
      }
      if (typeof ir.target.id !== "string" || !ir.target.id.trim()) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.target.id",
          message: "ir.target.id is required and must be a non-empty string",
        });
        return;
      }
      if (typeof ir.outputLanguage !== "string" || !ir.outputLanguage.trim()) {
        sendError(res, 400, ERROR_TYPES.VALIDATION, "Bad Request", {
          field: "ir.outputLanguage",
          message: "ir.outputLanguage is required and must be a non-empty string",
        });
        return;
      }
      const explanation = explainPrompt(ir);
      addRateLimitHeaders(res);
      res.json({ explanation, requestId: (req as any).id });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      sendError(res, 500, ERROR_TYPES.INTERNAL, "Failed to explain prompt", {
        error: errMsg,
      });
    }
  },
);

// ============================================================================
// 404 Handler - Catch all unmatched routes
// ============================================================================

app.use((req: Request, res: Response) => {
  sendError(res, 404, ERROR_TYPES.NOT_FOUND, "Not Found", {
    path: req.path,
    method: req.method,
  });
});

// ============================================================================
// Error Handler - Catch all errors
// ============================================================================

app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error("Unhandled error:", err);
  sendError(res, 500, ERROR_TYPES.INTERNAL, "Internal Server Error", {
    error: err.message,
  });
});

// ============================================================================
// Start server
// ============================================================================

export function startServer(): void {
  app.listen(PORT, () => {
    console.log(`Prompt Studio API server running on port ${PORT}`);
  });
}

// Export app for testing purposes
export { app };
export { PORT };

// Start if this is the main module
if (
  process.argv[1] &&
  (import.meta.url === `file://${process.argv[1]}` ||
    process.argv[1].includes("server.js"))
) {
  startServer();
}
