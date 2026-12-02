/**
 * API Types
 *
 * Type definitions for API endpoints and request/response schemas.
 */

import type {
  PromptIR,
  Intent,
  CritiqueResult as CoreCritiqueResult,
  Assumption,
  Issue,
} from "@prompt-studio/core";

// ============================================================================
// Request Types
// ============================================================================

export interface CompileRequest {
  /** The prompt content to compile */
  content: string;
  /** Output language (defaults to 'en') */
  outputLanguage?: string;
  /** Target ID for compilation */
  targetId?: string;
  /** Mode: 'quick' or 'guided' */
  mode?: "quick" | "guided";
  /** Cost budget in cents */
  costBudget?: number;
  /** Custom instructions */
  instructionId?: string;
  /** Context for guided mode questions */
  context?: Record<string, unknown>;
  /** Trace ID for SSE streaming */
  traceId?: string;
}

export interface CritiqueRequest {
  /** Prompt IR to critique */
  ir: PromptIR;
  /** Target ID for critique */
  targetId?: string;
  /** Which dimensions to critique (optional, defaults to all) */
  dimensions?: string[];
  /** Custom instructions */
  instructions?: string;
  /** Cost budget in cents */
  costBudget?: number;
}

export interface RefineRequest {
  /** Prompt IR to refine */
  ir: PromptIR;
  /** Feedback on what to improve */
  feedback: string;
  /** Maximum refinement cycles */
  maxCycles?: number;
  /** Target ID */
  targetId?: string;
}

export interface UnderstandRequest {
  /** Raw input to understand */
  input: string;
  /** Input language */
  inputLanguage?: string;
  /** Output language */
  outputLanguage?: string;
}

export interface DecomposeRequest {
  /** Complex prompt to decompose */
  content: string;
  /** Target ID for decomposition */
  targetId?: string;
}

// ============================================================================
// Response Types
// ============================================================================

export interface CompileResponse {
  /** Compiled IR */
  ir: PromptIR;
  /** Stage results */
  results: Array<{
    stage: string;
    success: boolean;
    durationMs: number;
    fromCache?: boolean;
    warnings?: string[];
    assumptions?: Assumption[];
    error?: string;
  }>;
  /** Questions the compiler needs answered (deterministic, no model) */
  questions?: Array<{
    id: string;
    question: string;
    hasDefault: boolean;
    defaultValue?: string;
  }>;
  /** Trace ID for debugging */
  traceId: string;
  /** Request ID */
  requestId?: string;
  /** Tokens used */
  tokensUsed?: {
    input: number;
    output: number;
    total: number;
  };
}

export interface APICritiqueResult {
  /** Source IR */
  ir: PromptIR;
  /** Scores for each dimension */
  scores: Record<string, number>;
  /** Overall average score */
  overallScore: number;
  /** Issues found */
  issues: Issue[];
  /** Recommendations */
  recommendations: string[];
  /** Verdict: pass/revise/fail */
  verdict: "pass" | "revise" | "fail";
  /** Model used for critique */
  modelUsed?: string;
  /** Token count */
  tokenCount?: number;
  /** Creation timestamp */
  createdAt: string;
}

export interface CritiqueResponse {
  /** Full critique result */
  critique: APICritiqueResult;
  /** Trace ID */
  traceId: string;
  /** Request ID */
  requestId?: string;
}

export interface RefineResponse {
  /** Refined IR */
  ir: PromptIR;
  /** Feedback that was used to refine */
  feedback: string;
  /** Structural score before refinement (0-100) */
  scoreBefore?: number;
  /** Structural score after refinement (0-100) */
  scoreAfter?: number;
  /** Stage results */
  results: Array<{
    stage: string;
    success: boolean;
    durationMs: number;
    error?: string;
  }>;
  /** Trace ID */
  traceId: string;
  /** Request ID */
  requestId?: string;
}

export interface UnderstandResponse {
  /** Extracted intent */
  intent: Intent;
  /** Identified gaps */
  gaps: Array<{
    description: string;
    blocking: boolean;
    defaultValue?: string;
  }>;
  /** Detected contradictions */
  contradictions: Array<{
    statements: string[];
    resolution: string;
    confidence: number;
  }>;
  /** Trace ID */
  traceId: string;
  /** Request ID */
  requestId?: string;
}

export interface DecomposeResponse {
  /** Decomposed steps */
  steps: Array<{
    description: string;
    target: string;
    order: number;
    assumptions: Assumption[];
  }>;
  /** Merged IR */
  ir: PromptIR;
  /** Trace ID */
  traceId: string;
  /** Request ID */
  requestId?: string;
}

// ============================================================================
// Library Query Types
// ============================================================================

export interface LibraryQuery {
  /** Search query */
  query?: string;
  /** Target filter */
  targetId?: string;
  /** Language filter */
  language?: string;
  /** Tags to filter by */
  tags?: string[];
  /** Sort order */
  sortBy?: "created" | "rating" | "popularity";
  /** Limit results */
  limit?: number;
  /** Offset for pagination */
  offset?: number;
}

export interface LibraryItem {
  /** Prompt ID */
  id: string;
  /** Prompt name */
  name: string;
  /** Prompt description */
  description?: string;
  /** Target ID */
  targetId: string;
  /** Tags */
  tags: Record<string, string | string[]>;
  /** Creation date */
  createdAt: string;
    /** Rating (if available) */
  rating?: number;

  /** Usage count */
  usageCount?: number;

  /** True when the saved prompt carries its compiled IR */
  hasIr?: boolean;

  /** The compiled IR, so a saved prompt reopens in the workspace */
  ir?: PromptIR;
}

export interface LibraryResponse {
  /** Items found */
  items: LibraryItem[];
  /** Total count */
  total: number;
  /** Has more results */
  hasNext: boolean;
  /** Request ID */
  requestId?: string;
}

// ============================================================================
// Error Types
// ============================================================================

export interface APIError {
  /** Error message */
  message: string;
  /** Error code */
  code: string;
  /** Details (optional) */
  details?: unknown;
}

export interface ErrorResponse {
  /** Error information */
  error: APIError;
}

// ============================================================================
// Streaming Types
// ============================================================================

export interface StreamMessage {
  /** Stage being processed */
  stage: string;
  /** Message type */
  type: "progress" | "warning" | "complete" | "error";
  /** Message content */
  content: string;
  /** Timestamp */
  timestamp: string;
}

export interface StreamComplete {
  /** Final IR */
  ir: PromptIR;
  /** Final results */
  results: Array<{
    stage: string;
    success: boolean;
    durationMs: number;
    fromCache?: boolean;
    warnings?: string[];
    assumptions?: Assumption[];
  }>;
  /** Trace ID */
  traceId: string;
}

// ============================================================================
// Phase 4: Projects Types
// ============================================================================

export interface ProjectCreateRequest {
  /** Project name */
  name: string;
  /** Project description */
  description?: string;
  /** Tags for categorization */
  tags?: Record<string, string | string[]>;
  /** Custom metadata */
  metadata?: Record<string, string | string[]>;
}

export interface ProjectUpdateRequest {
  /** Project name */
  name?: string;
  /** Project description */
  description?: string;
  /** Tags for categorization */
  tags?: Record<string, string | string[]>;
  /** Custom metadata */
  metadata?: Record<string, string | string[]>;
}

export interface ProjectResponse {
  /** Project ID */
  id: string;
  /** Project name */
  name: string;
  /** Project description */
  description?: string;
  /** Owner ID */
  ownerId: string;
  /** Tags */
  tags: Record<string, string | string[]>;
  /** Custom metadata */
  metadata?: Record<string, string | string[]>;
  /** Creation timestamp */
  createdAt: string;
  /** Last modified timestamp */
  updatedAt: string;
  /** Prompt count */
  promptCount: number;
}

export interface ProjectItemsResponse {
  /** Prompts in this project */
  prompts: LibraryItem[];
  /** Versions for prompts */
  versions: Array<{
    id: string;
    promptId: string;
    version: string;
    description: string;
    createdAt: string;
    tags: string[];
  }>;
  /** Refinements */
  refinements: Array<{
    id: string;
    promptId: string;
    feedback: string;
    cycle: number;
    verdict: "pass" | "revise" | "fail";
    createdAt: string;
  }>;
  /** Critiques */
  critiques: Array<{
    id: string;
    promptId: string;
    verdict: "pass" | "revise" | "fail";
    overallScore?: number;
    issuesCount?: number;
    createdAt: string;
  }>;
}

// ============================================================================
// Phase 4: Export Types
// ============================================================================

export interface ExportRequest {
  /** Prompt ID to export */
  promptId: string;
  /** Target format */
  format: "plain" | "markdown" | "xml" | "json" | "project-instructions";
  /** Output language */
  outputLanguage?: string;
  /** Custom title */
  title?: string;
  /** Custom description */
  description?: string;
  /** Resource ID for export (alternative to promptId) */
  resourceId?: string;
}

export interface ExportResponse {
  /** Exported content */
  content: string;
  /** MIME type */
  mimeType: string;
  /** File extension */
  extension: string;
  /** Format used */
  format: string;
}

// ============================================================================
// Phase 4: Version Restore Types
// ============================================================================

export interface VersionRestoreRequest {
  /** Version ID to restore */
  versionId: string;
  /** Optional title for the restored prompt */
  title?: string;
}

export interface VersionRestoreResponse {
  /** New prompt ID created from restored version */
  newPromptId: string;
  /** Message */
  message: string;
}

// ============================================================================
// Phase 4: Style Profile Types
// ============================================================================

export interface StyleProfileCreateRequest {
  /** Profile name */
  name: string;
  /** Profile description */
  description?: string;
  /** Style parameters */
  style: {
    tone?:
      | "formal"
      | "informal"
      | "professional"
      | "casual"
      | "technical"
      | "creative";
    style?:
      | "narrative"
      | "expository"
      | "descriptive"
      | "persuasive"
      | "instructional";
    sentenceStructure?: "short" | "medium" | "long" | "varied";
    vocabulary?: "simple" | "moderate" | "complex" | "technical";
    pace?: "slow" | "moderate" | "fast";
    examples?: "always" | "sometimes" | "never";
    analogies?: boolean;
    activeVoice?: boolean;
    contractions?: boolean;
    formality?: number;
    creativity?: number;
  };
  /** Tags */
  tags?: string[];
}

export interface StyleProfileUpdateRequest {
  /** Profile name */
  name?: string;
  /** Profile description */
  description?: string;
  /** Style parameters */
  style?: Partial<{
    tone:
      | "formal"
      | "informal"
      | "professional"
      | "casual"
      | "technical"
      | "creative";
    style:
      | "narrative"
      | "expository"
      | "descriptive"
      | "persuasive"
      | "instructional";
    sentenceStructure: "short" | "medium" | "long" | "varied";
    vocabulary: "simple" | "moderate" | "complex" | "technical";
    pace: "slow" | "moderate" | "fast";
    examples: "always" | "sometimes" | "never";
    analogies: boolean;
    activeVoice: boolean;
    contractions: boolean;
    formality: number;
    creativity: number;
  }>;
  /** Tags */
  tags?: string[];
  /** Whether profile is active */
  active?: boolean;
}

export interface StyleProfileResponse {
  /** Profile ID */
  id: string;
  /** Profile name */
  name: string;
  /** Profile description */
  description?: string;
  /** Owner ID */
  ownerId: string;
  /** Style parameters */
  style: {
    tone?:
      | "formal"
      | "informal"
      | "professional"
      | "casual"
      | "technical"
      | "creative";
    style?:
      | "narrative"
      | "expository"
      | "descriptive"
      | "persuasive"
      | "instructional";
    sentenceStructure?: "short" | "medium" | "long" | "varied";
    vocabulary?: "simple" | "moderate" | "complex" | "technical";
    pace?: "slow" | "moderate" | "fast";
    examples?: "always" | "sometimes" | "never";
    analogies?: boolean;
    activeVoice?: boolean;
    contractions?: boolean;
    formality?: number;
    creativity?: number;
  };
  /** Tags */
  tags: string[];
  /** Whether profile is active */
  active: boolean;
  /** Creation timestamp */
  createdAt: string;
  /** Last modified timestamp */
  updatedAt: string;
}

export type StyleProfileListResponse = StyleProfileResponse[];

// ============================================================================
// Phase 4: Version History Types
// ============================================================================

export interface VersionResponse {
  /** Version ID */
  id: string;
  /** Parent version ID (if forked) */
  parentId?: string;
  /** Associated prompt ID */
  promptId: string;
  /** Version description/changes */
  description: string;
  /** Version number */
  version: string;
  /** Commit hash or identifier */
  commitId?: string;
  /** Author of this version */
  authorId?: string;
  /** Tags for this version */
  tags: string[];
  /** Creation timestamp */
  createdAt: string;
  /** IR snapshot */
  irSnapshot?: object;
}

// ============================================================================
// Phase 5: Test Run Types
// ============================================================================

export interface TestRunRequest {
  /** Associated prompt ID (optional) */
  promptId?: string;
  /** Style profile ID to apply */
  styleProfileId?: string;
  /** Input text for the test */
  input: string;
  /** Number of test iterations */
  iterations?: number;
  /** Input language */
  inputLanguage?: string;
  /** Output language (defaults to 'en') */
  outputLanguage?: string;
  /** Target ID for compilation */
  targetId?: string;
  /** Compilation mode */
  mode?: "quick" | "guided";
  /** Trace ID for tracking (auto-generated if not provided) */
  traceId?: string;
}

export interface TestRunResponse {
  /** Test run ID */
  id: string;
  /** Associated prompt ID */
  promptId?: string;
  /** Style profile ID to apply */
  styleProfileId?: string;
  /** Status of the test run */
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  /** Input text */
  input: string;
  /** Number of test iterations */
  iterations?: number;
  /** Current iteration number */
  currentIteration?: number;
  /** Input language */
  inputLanguage?: string;
  /** Output language */
  outputLanguage?: string;
  /** Target ID for compilation */
  targetId?: string;
  /** Compilation mode */
  mode?: "quick" | "guided";
  /** Trace ID for tracking */
  traceId?: string;
  /** Created timestamp */
  createdAt: string;
  /** Started timestamp */
  startedAt?: string;
  /** Completed timestamp */
  completedAt?: string;
  /** Error message if failed */
  errorMessage?: string;
  /** Test results */
  results?: unknown[];
}

export type TestRunListResponse = TestRunResponse[];

export interface TestRunUpdateRequest {
  /** Status to update */
  status: string;
  /** Error message */
  errorMessage?: string;
  /** Test results */
  results?: unknown[];
}

// ============================================================================
// Phase 7: Webhook Types
// ============================================================================

/**
 * Supported webhook event types
 */
export type WebhookEvent =
  | "prompt.created"
  | "prompt.updated"
  | "prompt.deleted"
  | "prompt.version_created"
  | "prompt.critique_completed"
  | "prompt.refinement_completed"
  | "test_run.completed"
  | "test_run.failed"
  | "style_profile.created"
  | "style_profile.updated"
  | "project.created"
  | "project.updated"
  | "project.deleted";

/**
 * Request to create a new webhook
 */
export interface WebhookCreateRequest {
  /** Webhook endpoint URL */
  url: string;
  /** Events to subscribe to */
  events: WebhookEvent[];
  /** Secret for signing webhook payloads (optional, generates one if not provided) */
  secret?: string;
  /** Custom headers to include in webhook delivery */
  headers?: Record<string, string>;
  /** Active status (default: true) */
  active?: boolean;
  /** Description for the webhook */
  description?: string;
  /** Custom timeout in seconds (default: 30) */
  timeout?: number;
}

/**
 * Request to update a webhook
 */
export interface WebhookUpdateRequest {
  /** Webhook endpoint URL */
  url?: string;
  /** Events to subscribe to */
  events?: WebhookEvent[];
  /** Secret for signing webhook payloads */
  secret?: string;
  /** Custom headers to include in webhook delivery */
  headers?: Record<string, string>;
  /** Active status */
  active?: boolean;
  /** Description for the webhook */
  description?: string;
  /** Custom timeout in seconds */
  timeout?: number;
}

/**
 * Webhook response
 */
export interface WebhookResponse {
  /** Unique webhook ID */
  id: string;
  /** Webhook endpoint URL */
  url: string;
  /** Events subscribed to */
  events: WebhookEvent[];
  /** Whether webhook is active */
  active: boolean;
  /** Description */
  description?: string;
  /** Custom timeout in seconds */
  timeout: number;
  /** SHA-256 hash of the secret (for security) */
  secretHash?: string;
  /** Custom headers used for delivery */
  headers?: Record<string, string>;
  /** Creation timestamp */
  createdAt: string;
  /** Last modified timestamp */
  updatedAt: string;
  /** Last successful delivery timestamp */
  lastDeliveredAt?: string;
}

/**
 * Webhook list response (paginated)
 */
export interface WebhookListResponse {
  /** List of webhooks */
  webhooks: WebhookResponse[];
  /** Total count */
  total: number;
  /** Has more results */
  hasNext: boolean;
}

/**
 * Error type URIs for webhooks (RFC 9457)
 */
export const WEBHOOK_ERROR_TYPES = {
  VALIDATION: "https://api.prompt-studio.com/errors/webhook-validation",
  AUTH: "https://api.prompt-studio.com/errors/authentication",
  RATE_LIMITED: "https://api.prompt-studio.com/errors/rate-limited",
  NOT_FOUND: "https://api.prompt-studio.com/errors/not-found",
  CONFLICT: "https://api.prompt-studio.com/errors/conflict",
  INTERNAL: "https://api.prompt-studio.com/errors/internal",
  WEBHOOK_NOT_FOUND: "https://api.prompt-studio.com/errors/webhook-not-found",
  WEBHOOK_INVALID_URL:
    "https://api.prompt-studio.com/errors/webhook-invalid-url",
} as const;

// ============================================================================
// API Key Management Types
// ============================================================================

/**
 * API Key scopes
 */
export type ApiKeyScope = "read" | "write" | "admin";

/**
 * Request to create a new API key
 */
export interface KeyCreateRequest {
  /** Scopes to assign to the key */
  scopes: ApiKeyScope[];
  /** Optional expiration date (ISO 8601) */
  expiresAt?: string;
  /** Optional description for the key */
  description?: string;
}

/**
 * Response when creating a new API key
 * Note: The rawKey is only returned once - store it securely!
 */
export interface KeyCreateResponse {
  /** Unique key identifier */
  id: string;
  /** The raw API key (only returned once!) */
  rawKey: string;
  /** Key metadata */
  key: {
    id: string;
    scopes: ApiKeyScope[];
    isActive: boolean;
    createdAt: string;
    expiresAt?: string;
    description?: string;
  };
}

/**
 * Response for listing API keys
 */
export interface KeyListResponse {
  /** List of API keys (without raw keys) */
  keys: Array<{
    id: string;
    scopes: ApiKeyScope[];
    isActive: boolean;
    createdAt: string;
    expiresAt?: string;
    description?: string;
    lastUsedAt?: string;
  }>;
  /** Total count of active keys */
  total: number;
}

/**
 * Response for deleting/revoking an API key
 */
export interface KeyDeleteResponse {
  /** The revoked key ID */
  id: string;
  /** Whether the key was successfully revoked */
  revoked: boolean;
  /** Timestamp of revocation */
  revokedAt: string;
}

/**
 * Error type URIs for API keys (RFC 9457)
 */
export const KEY_ERROR_TYPES = {
  VALIDATION: "https://api.prompt-studio.com/errors/key-validation",
  AUTH: "https://api.prompt-studio.com/errors/authentication",
  NOT_FOUND: "https://api.prompt-studio.com/errors/key-not-found",
  CONFLICT: "https://api.prompt-studio.com/errors/conflict",
  INTERNAL: "https://api.prompt-studio.com/errors/internal",
} as const;
