/**
 * API Middleware
 *
 * Rate limiting, authentication, security headers, and validation
 */

import type { Request, Response, NextFunction } from "express";

// ============================================================================
// Rate Limiting
// ============================================================================

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
  burstLimit?: number;
  burstWindowMs?: number;
}

export interface RateLimitStore {
  get(clientId: string): number;
  increment(clientId: string): number;
  reset(clientId: string): void;
  cleanup(): void;
}

/**
 * In-memory rate limit store (use Redis in production)
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private store: Map<string, { count: number; windowStart: number }> =
    new Map();
  private cleanupInterval: NodeJS.Timeout;

  constructor(private config: RateLimitConfig) {
    // Periodic cleanup of expired entries. Best-effort timer: unref() so it
    // does not keep the event loop alive and block clean process exit.
    this.cleanupInterval = setInterval(
      () => this.cleanup(),
      this.config.windowMs * 2,
    );
    this.cleanupInterval.unref?.();
  }

  get(clientId: string): number {
    const entry = this.store.get(clientId);
    const now = Date.now();

    if (!entry || now - entry.windowStart > this.config.windowMs) {
      return 0;
    }

    return entry.count;
  }

  increment(clientId: string): number {
    const now = Date.now();
    const entry = this.store.get(clientId);

    if (!entry || now - entry.windowStart > this.config.windowMs) {
      this.store.set(clientId, { count: 1, windowStart: now });
      return 1;
    }

    entry.count++;
    return entry.count;
  }

  reset(clientId: string): void {
    this.store.delete(clientId);
  }

  cleanup(): void {
    const now = Date.now();
    for (const [clientId, entry] of this.store.entries()) {
      if (now - entry.windowStart > this.config.windowMs) {
        this.store.delete(clientId);
      }
    }
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }
}

/**
 * Default rate limit configuration
 */
export const DEFAULT_RATE_LIMIT_CONFIG: RateLimitConfig = {
  maxRequests: 100, // 100 requests per window
  windowMs: 60_000, // 1 minute window
  burstLimit: 20, // Burst: 20 requests instantly allowed
  burstWindowMs: 1_000, // 1 second burst window
};

/**
 * Burst rate limit store with atomic operations to prevent race conditions
 * Handles concurrent burst requests safely by using compare-and-swap pattern
 */
export class BurstRateLimitStore {
  private store: Map<string, { count: number; windowStart: number }> =
    new Map();

  constructor(
    private burstLimit: number,
    private burstWindowMs: number,
  ) {}

  /**
   * Atomic increment for burst tracking.
   * Returns { count, exceeded } where exceeded is true if burst limit was reached.
   * This operation is atomic within a single event loop tick, preventing TOCTOU race conditions.
   */
  increment(clientId: string): { count: number; exceeded: boolean } {
    const now = Date.now();
    const existing = this.store.get(clientId);

    // Check if we need a new burst window (expired or first request)
    if (!existing || now - existing.windowStart > this.burstWindowMs) {
      // Start new burst window with count = 1 (this is the first request)
      const entry = { count: 1, windowStart: now };
      this.store.set(clientId, entry);
      return { count: 1, exceeded: false };
    }

    // Check if already exceeded burst limit
    if (existing.count >= this.burstLimit) {
      return { count: existing.count, exceeded: true };
    }

    // Increment and check limit atomically
    existing.count++;
    // Note: count can equal burstLimit (e.g., burstLimit=20 means 20 requests allowed)
    const exceeded = existing.count > this.burstLimit;
    return { count: existing.count, exceeded };
  }

  reset(clientId: string): void {
    this.store.delete(clientId);
  }

  cleanup(): void {
    const now = Date.now();
    for (const [clientId, entry] of this.store.entries()) {
      if (now - entry.windowStart > this.burstWindowMs) {
        this.store.delete(clientId);
      }
    }
  }

  destroy(): void {}
}

/**
 * Factory function to create a rate limit store
 */
export function createRateLimitStore(
  config: RateLimitConfig = DEFAULT_RATE_LIMIT_CONFIG,
): MemoryRateLimitStore {
  return new MemoryRateLimitStore(config);
}

/**
 * Factory function to create a burst rate limit store
 */
export function createBurstRateLimitStore(
  config: RateLimitConfig = DEFAULT_RATE_LIMIT_CONFIG,
): BurstRateLimitStore {
  return new BurstRateLimitStore(
    config.burstLimit ?? 20,
    config.burstWindowMs ?? 1_000,
  );
}

/**
 * Client ID extractor from request
 * Uses API key as primary identifier for rate limiting (not IP directly)
 */
export function getClientId(req: Request): string {
  // Try API key from Authorization header first (Bearer token)
  const authHeader = req.headers["authorization"];
  let apiKey: string | undefined;

  if (authHeader) {
    if (typeof authHeader === "string") {
      apiKey = authHeader.replace(/^Bearer\s+/i, "");
    } else {
      const headerArray = authHeader as string[];
      const firstHeader = headerArray[0];
      if (firstHeader) {
        apiKey = firstHeader.replace(/^Bearer\s+/i, "");
      }
    }
  }

  // Fall back to X-API-Key header
  if (!apiKey) {
    const apiKeyHeader = req.headers["x-api-key"];
    if (apiKeyHeader) {
      if (typeof apiKeyHeader === "string") {
        apiKey = apiKeyHeader;
      } else {
        const headerArray = apiKeyHeader as string[];
        apiKey = headerArray[0];
      }
    }
  }

  // Use API key as primary rate limit identifier (more secure than IP)
  if (apiKey && apiKey.startsWith("sk_")) {
    return `apikey_${apiKey.substring(0, 32)}`;
  }

  const userId = req.headers["x-user-id"] as string;
  if (userId) {
    return `user_${userId}`;
  }

  // Fall back to IP for anonymous requests
  const ip = req.ip || req.socket?.remoteAddress || "anonymous";
  return `ip_${ip}`;
}

/**
 * Rate limiting middleware
 * Reads config from env at runtime to allow test configuration to override
 */
export function createRateLimitMiddleware(
  config: RateLimitConfig = DEFAULT_RATE_LIMIT_CONFIG,
) {
  const store = new MemoryRateLimitStore(config);
  // Use BurstRateLimitStore for atomic burst tracking to prevent TOCTOU race conditions
  const burstStore = createBurstRateLimitStore(config);

  return (req: Request, res: Response, next: NextFunction): void => {
    // Read config from env at runtime to allow test overrides
    const runtimeConfig: RateLimitConfig = {
      maxRequests:
        Number(process.env.RATE_LIMIT_MAX_REQUESTS) || config.maxRequests,
      windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || config.windowMs,
      burstLimit:
        Number(process.env.RATE_LIMIT_BURST_LIMIT) || config.burstLimit,
      burstWindowMs:
        Number(process.env.RATE_LIMIT_BURST_WINDOW_MS) || config.burstWindowMs,
    };

    const clientId = getClientId(req);
    const now = Date.now();

    // Burst handling using atomic increment from BurstRateLimitStore
    // This prevents TOCTOU race conditions where concurrent requests could
    // both see a missing/expired entry and overwrite each other
    const { count: burstCount, exceeded: burstExceeded } =
      burstStore.increment(clientId);

    if (burstExceeded) {
      // Burst exhausted - return 429 with burst-specific headers
      // Note: We need to estimate the retry-after based on the burst window
      const burstWindowMs = runtimeConfig.burstWindowMs ?? 1_000;
      const retryAfter = Math.ceil(burstWindowMs / 1000);
      res.setHeader("X-RateLimit-Remaining", "0");
      res.setHeader(
        "X-RateLimit-Reset",
        Math.floor((now + burstWindowMs) / 1000).toString(),
      );
      res.setHeader("Retry-After", Math.max(1, retryAfter).toString());
      res.status(429).json({
        type: "https://api.prompt-studio.com/errors/rate-limited",
        title: "Rate Limit Exceeded",
        status: 429,
        detail: `Burst rate limit exceeded. Retry after ${Math.max(1, retryAfter)}s`,
        retryAfter: Math.max(1, retryAfter),
      });
      return;
    }

    // Burst not exhausted - proceed with regular rate limiting
    const count = store.increment(clientId);

    res.setHeader(
      "X-RateLimit-Remaining",
      Math.max(0, runtimeConfig.maxRequests - count).toString(),
    );
    res.setHeader("X-RateLimit-Limit", runtimeConfig.maxRequests.toString());
    res.setHeader(
      "X-RateLimit-Reset",
      Math.floor((now + runtimeConfig.windowMs) / 1000).toString(),
    );

    if (count > runtimeConfig.maxRequests) {
      const retryAfter = Math.ceil(runtimeConfig.windowMs / 1000);
      res.setHeader("Retry-After", retryAfter.toString());
      res.status(429).json({
        type: "https://api.prompt-studio.com/errors/rate-limited",
        title: "Rate Limit Exceeded",
        status: 429,
        detail: `Rate limit of ${runtimeConfig.maxRequests} requests per ${runtimeConfig.windowMs / 1000}s exceeded. Retry after ${retryAfter}s`,
        retryAfter,
      });
      return;
    }

    next();
  };
}

// ============================================================================
// Authentication Middleware
// ============================================================================

import { type ApiKey } from "./keys.js";

export interface AuthRequest {
  apiKey?: ApiKey;
  isAuthenticated: boolean;
}

export interface AuthResponse extends Response {
  auth: AuthRequest;
}

/**
 * API key validation - delegates to keys.ts implementation
 */
import { validateApiKey as validateApiKeyImpl } from "./keys.js";

export async function validateApiKey(key: string): Promise<ApiKey | null> {
  return validateApiKeyImpl(key);
}

/**
 * Authentication middleware - async handler for Express 4
 * Properly handles async API key validation and enforces authentication
 */
export function createAuthMiddleware() {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    // Headers can be string | string[] | undefined
    const authHeader = req.headers["authorization"];
    const apiKeyHeader = req.headers["x-api-key"];

    const apiKey =
      (Array.isArray(authHeader) ? authHeader[0] : authHeader || "")
        ?.toString()
        .replace(/^Bearer\s+/i, "") ||
      (Array.isArray(apiKeyHeader)
        ? apiKeyHeader[0]
        : apiKeyHeader
      )?.toString();

    // Sync check for no API key
    if (!apiKey) {
      // Allow unauthenticated access for health check
      if (req.path === "/health") {
        next();
        return;
      }

      res.status(401).json({
        type: "https://api.prompt-studio.com/errors/authentication",
        title: "Unauthorized",
        status: 401,
        detail:
          "Authentication required. Provide API key via Authorization header or X-API-Key header.",
      });
      return;
    }

    // Async validation
    try {
      const key = await validateApiKey(apiKey);
      if (!key) {
        res.status(401).json({
          type: "https://api.prompt-studio.com/errors/authentication",
          title: "Unauthorized",
          status: 401,
          detail: "Invalid API key",
        });
        return;
      }
      (req as any).auth = { apiKey: key, isAuthenticated: true };
      next();
    } catch (err) {
      next(err);
    }
  };
}

// ============================================================================
// Security Headers Middleware
// ============================================================================

export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Prevent clickjacking
  res.setHeader("X-Frame-Options", "DENY");

  // Prevent MIME type sniffing
  res.setHeader("X-Content-Type-Options", "nosniff");

  // XSS protection
  res.setHeader("X-XSS-Protection", "1; mode=block");

  // Referrer policy
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // Content Security Policy
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'",
  );

  // Permissions Policy
  res.setHeader(
    "Permissions-Policy",
    "geolocation=(), microphone=(), camera=()",
  );

  next();
}

// ============================================================================
// CORS Middleware
// ============================================================================

export interface CorsConfig {
  origin: string | string[] | "*";
  methods: string[];
  allowedHeaders: string[];
  credentials?: boolean;
  maxAge?: number;
}

export const DEFAULT_CORS_CONFIG: CorsConfig = {
  origin: "*",
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-API-Key",
    "X-Request-ID",
  ],
  credentials: false,
  maxAge: 86400,
};

export function createCorsMiddleware(config: CorsConfig = DEFAULT_CORS_CONFIG) {
  const origins = Array.isArray(config.origin)
    ? config.origin
    : [config.origin];

  return (req: Request, res: Response, next: NextFunction): void => {
    const requestOrigin = req.headers.origin;

    // Allow requests without origin (like mobile apps, curl, etc.)
    if (!requestOrigin) {
      next();
      return;
    }

    // Check if origin is allowed
    const isAllowed = config.origin === "*" || origins.includes(requestOrigin);

    if (isAllowed) {
      res.setHeader("Access-Control-Allow-Origin", requestOrigin);
      res.setHeader("Access-Control-Allow-Methods", config.methods.join(", "));
      res.setHeader(
        "Access-Control-Allow-Headers",
        config.allowedHeaders.join(", "),
      );

      if (config.credentials) {
        res.setHeader("Access-Control-Allow-Credentials", "true");
      }

      if (config.maxAge) {
        res.setHeader("Access-Control-Max-Age", config.maxAge.toString());
      }
    }

    // Handle preflight requests
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  };
}

// Export a default cors middleware instance for convenience
export const corsMiddleware = createCorsMiddleware();

// ============================================================================
// Request ID Middleware
// ============================================================================

import { randomUUID } from "crypto";

// Extend Express Request interface to include our custom properties
declare module "express" {
  export interface Request {
    id?: string;
    startTime?: number;
    auth?: AuthRequest;
  }
}

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  req.id = req.headers["x-request-id"]?.toString() || randomUUID();
  req.startTime = Date.now();

  res.setHeader("X-Request-ID", req.id);
  next();
}

/**
 * RFC 9457 Problem Details Headers Middleware
 * Adds required headers for proper error responses
 */
export function rfc9457HeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Ensure Request-ID header is set
  if (!res.hasHeader("X-Request-ID")) {
    res.setHeader("X-Request-ID", req.id || randomUUID());
  }

  // Add content-type for JSON responses
  res.setHeader("Content-Type", "application/problem+json");

  next();
}

// ============================================================================
// Request Logging Middleware
// ============================================================================

export function requestLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const startTime = Date.now();

  // Log after response is sent to get correct status code
  res.on("finish", () => {
    const duration = Date.now() - startTime;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms) - ${req.id}`,
    );
  });

  next();
}

// ============================================================================
// Content-Type Validation Middleware
// ============================================================================

export function contentTypeValidationMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Only validate Content-Type for methods that typically have a body
  if (["POST", "PUT", "PATCH"].includes(req.method)) {
    const contentType = req.headers["content-type"];

    // If Content-Type is present, it must be application/json
    if (contentType && !contentType.includes("application/json")) {
      if (!res.headersSent) {
        res.status(415).json({
          type: "https://api.prompt-studio.com/errors/validation",
          title: "Unsupported Media Type",
          status: 415,
          detail: "Content-Type must be application/json",
        });
      }
      return;
    }
  }
  next();
}

// ============================================================================
// Header Sanitization Middleware
// ============================================================================

export function headerSanitizationMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Sanitize header values to prevent header injection attacks
  const dangerousPatterns = /\r\n/g;

  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string" && dangerousPatterns.test(value)) {
      // Remove the header or sanitize it
      req.headers[key] = value.replace(dangerousPatterns, "") as any;
    }
  }

  next();
}

// ============================================================================
// Body Size Validation Middleware (for large payloads)
// ============================================================================

export interface BodySizeConfig {
  maxSizeBytes: number;
}

export const DEFAULT_BODY_SIZE_CONFIG: BodySizeConfig = {
  maxSizeBytes: 1024 * 1024, // 1MB default
};

export function createBodySizeValidationMiddleware(
  config: BodySizeConfig = DEFAULT_BODY_SIZE_CONFIG,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Express body parser will reject large bodies, but we can add extra validation
    // This middleware runs before body parser to check Content-Length header
    const contentLength = parseInt(
      (req.headers["content-length"] as string) || "0",
      10,
    );

    if (contentLength > 0 && contentLength > config.maxSizeBytes) {
      res.status(413).json({
        type: "https://api.prompt-studio.com/errors/validation",
        title: "Payload Too Large",
        status: 413,
        detail: `Request body exceeds maximum size of ${config.maxSizeBytes} bytes`,
      });
      return;
    }

    next();
  };
}
