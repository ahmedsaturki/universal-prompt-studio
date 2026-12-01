/**
 * Webhook Types
 *
 * Type definitions for webhook registration, delivery, and management.
 * Implements RFC 9457 Problem Details for error responses.
 */

// ============================================================================
// Webhook Event Types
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
 * Array of all supported webhook events
 */
export const WEBHOOK_EVENTS = [
  "prompt.created",
  "prompt.updated",
  "prompt.deleted",
  "prompt.version_created",
  "prompt.critique_completed",
  "prompt.refinement_completed",
  "test_run.completed",
  "test_run.failed",
  "style_profile.created",
  "style_profile.updated",
  "project.created",
  "project.updated",
  "project.deleted",
] as const;

/**
 * Webhook delivery status
 */
export type WebhookDeliveryStatus =
  "pending" | "delivering" | "delivered" | "failed" | "retrying";

/**
 * Webhook delivery attempt record
 */
export interface WebhookDeliveryAttempt {
  /** Attempt number (1-indexed) */
  attempt: number;
  /** Timestamp of this attempt */
  deliveredAt: string;
  /** HTTP status code received (if delivered) */
  statusCode?: number;
  /** Error message if failed */
  errorMessage?: string;
  /** Response body (truncated if too large) */
  responseBody?: string;
  /** Duration in milliseconds */
  durationMs: number;
}

// ============================================================================
// Webhook Request/Response Types
// ============================================================================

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
 * Response for a webhook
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
  /** Next scheduled delivery (for testing) */
  nextDeliveryAt?: string;
}

/**
 * Webhook delivery response with details
 */
export interface WebhookDeliveryResponse extends WebhookResponse {
  /** Latest delivery attempts */
  recentDeliveries: WebhookDeliveryAttempt[];
  /** Total number of delivery attempts */
  totalDeliveries: number;
  /** Total failed deliveries */
  failedDeliveries: number;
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

// ============================================================================
// Webhook Payload Types (Event Data)
// ============================================================================

/**
 * Base webhook payload structure
 */
export interface WebhookPayloadBase {
  /** Unique event ID */
  eventId: string;
  /** Event type */
  eventType: WebhookEvent;
  /** Timestamp of the event */
  timestamp: string;
  /** Request ID from the original API request */
  requestId?: string;
  /** Request ID for tracing */
  traceId?: string;
}

/**
 * Prompt created payload
 */
export interface PromptCreatedPayload extends WebhookPayloadBase {
  eventType: "prompt.created";
  data: {
    id: string;
    content: string;
    targetId: string;
    outputLanguage: string;
    tags: Record<string, string | string[]>;
    createdAt: string;
  };
}

/**
 * Prompt updated payload
 */
export interface PromptUpdatedPayload extends WebhookPayloadBase {
  eventType: "prompt.updated";
  data: {
    id: string;
    changes: string[];
    updatedAt: string;
  };
}

/**
 * Prompt deleted payload
 */
export interface PromptDeletedPayload extends WebhookPayloadBase {
  eventType: "prompt.deleted";
  data: {
    id: string;
    reason?: string;
  };
}

/**
 * Prompt version created payload
 */
export interface PromptVersionCreatedPayload extends WebhookPayloadBase {
  eventType: "prompt.version_created";
  data: {
    id: string;
    promptId: string;
    version: string;
    description: string;
    createdAt: string;
  };
}

/**
 * Critique completed payload
 */
export interface CritiqueCompletedPayload extends WebhookPayloadBase {
  eventType: "prompt.critique_completed";
  data: {
    id: string;
    promptId: string;
    verdict: "pass" | "revise" | "fail";
    overallScore?: number;
    issuesCount?: number;
    createdAt: string;
  };
}

/**
 * Refinement completed payload
 */
export interface RefinementCompletedPayload extends WebhookPayloadBase {
  eventType: "prompt.refinement_completed";
  data: {
    id: string;
    promptId: string;
    feedback: string;
    cycle: number;
    verdict: "pass" | "revise" | "fail";
    createdAt: string;
  };
}

/**
 * Test run completed payload
 */
export interface TestRunCompletedPayload extends WebhookPayloadBase {
  eventType: "test_run.completed";
  data: {
    id: string;
    promptId?: string;
    status: "completed";
    inputLanguage: string;
    outputLanguage: string;
    createdAt: string;
    completedAt: string;
  };
}

/**
 * Test run failed payload
 */
export interface TestRunFailedPayload extends WebhookPayloadBase {
  eventType: "test_run.failed";
  data: {
    id: string;
    promptId?: string;
    status: "failed";
    errorMessage: string;
    createdAt: string;
    completedAt: string;
  };
}

/**
 * Style profile created payload
 */
export interface StyleProfileCreatedPayload extends WebhookPayloadBase {
  eventType: "style_profile.created";
  data: {
    id: string;
    name: string;
    ownerId: string;
    createdAt: string;
  };
}

/**
 * Style profile updated payload
 */
export interface StyleProfileUpdatedPayload extends WebhookPayloadBase {
  eventType: "style_profile.updated";
  data: {
    id: string;
    name: string;
    changes: string[];
    updatedAt: string;
  };
}

/**
 * Project created payload
 */
export interface ProjectCreatedPayload extends WebhookPayloadBase {
  eventType: "project.created";
  data: {
    id: string;
    name: string;
    description?: string;
    ownerId: string;
    createdAt: string;
  };
}

/**
 * Project updated payload
 */
export interface ProjectUpdatedPayload extends WebhookPayloadBase {
  eventType: "project.updated";
  data: {
    id: string;
    changes: string[];
    updatedAt: string;
  };
}

/**
 * Project deleted payload
 */
export interface ProjectDeletedPayload extends WebhookPayloadBase {
  eventType: "project.deleted";
  data: {
    id: string;
    reason?: string;
  };
}

/**
 * Union type for all webhook payloads
 */
export type WebhookEventPayload =
  | PromptCreatedPayload
  | PromptUpdatedPayload
  | PromptDeletedPayload
  | PromptVersionCreatedPayload
  | CritiqueCompletedPayload
  | RefinementCompletedPayload
  | TestRunCompletedPayload
  | TestRunFailedPayload
  | StyleProfileCreatedPayload
  | StyleProfileUpdatedPayload
  | ProjectCreatedPayload
  | ProjectUpdatedPayload
  | ProjectDeletedPayload;

// ============================================================================
// RFC 9457 Problem Details
// ============================================================================

/**
 * RFC 9457 Problem Details for error responses
 */
export interface ProblemDetails {
  /** A URI reference that identifies the problem type */
  type: string;
  /** A short, human-readable summary of the problem type */
  title: string;
  /** The HTTP status code */
  status: number;
  /** A human-readable explanation specific to this occurrence */
  detail?: string;
  /** A URI reference that identifies the specific occurrence */
  instance?: string;
  /** Additional error context */
  errorDetails?: Record<string, unknown>;
}

/**
 * Error type URIs for webhooks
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
  WEBHOOK_DELIVERY_FAILED:
    "https://api.prompt-studio.com/errors/webhook-delivery-failed",
} as const;
