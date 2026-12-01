/**
 * Prompt Studio API Package
 *
 * Public API exports for the Prompt Studio server.
 */

export { startServer } from "./server.js";
export type {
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
  LibraryItem,
  ErrorResponse,
  APIError,
  StreamMessage,
  StreamComplete,
  TestRunRequest,
  TestRunResponse,
  TestRunListResponse,
  TestRunUpdateRequest,
} from "./types.js";

// Webhook exports
export { WebhookManager } from "./webhooks/webhook-manager.js";
export type {
  WebhookEvent,
  WebhookCreateRequest,
  WebhookUpdateRequest,
  WebhookResponse,
  WebhookDeliveryResponse,
  ProblemDetails,
} from "./webhooks/webhook-types.js";

// SSE/WebSocket event exports
export {
  mapPipelineEventToSSE,
  mapPipelineEventToWebhookEvent,
  mapTestRunEventToSSE,
  createSSEReadyEvent,
  SSE_EVENT_TYPES,
  isPipelineSSEEvent,
  isTestRunSSEEvent,
  isConnectionReadyEvent,
} from "./websocket-events.js";
export type {
  SSEPipelineEvent,
  SSETestRunEvent,
  SSEConnectionReadyEvent,
  SSEClientEvent,
  TestRunEventMap,
} from "./websocket-events.js";

// Import PipelineProgressEvent from pipeline package for consumers
export type { PipelineProgressEvent } from "@prompt-studio/pipeline";
