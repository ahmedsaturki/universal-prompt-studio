/**
 * Webhook Module Index
 *
 * Exports all webhook-related types, classes, and handlers.
 */

export {
  // Types
  type WebhookEvent,
  type WebhookDeliveryStatus,
  type WebhookDeliveryAttempt,
  type WebhookCreateRequest,
  type WebhookUpdateRequest,
  type WebhookResponse,
  type WebhookDeliveryResponse,
  type WebhookListResponse,
  type WebhookPayloadBase,
  type PromptCreatedPayload,
  type PromptUpdatedPayload,
  type PromptDeletedPayload,
  type PromptVersionCreatedPayload,
  type CritiqueCompletedPayload,
  type RefinementCompletedPayload,
  type TestRunCompletedPayload,
  type TestRunFailedPayload,
  type StyleProfileCreatedPayload,
  type StyleProfileUpdatedPayload,
  type ProjectCreatedPayload,
  type ProjectUpdatedPayload,
  type ProjectDeletedPayload,
  type WebhookEventPayload,
  type ProblemDetails,
  WEBHOOK_ERROR_TYPES,
} from "./webhook-types.js";

export {
  // Store
  type WebhookStore,
  WebhookStore as InMemoryWebhookStore,
  getDefaultWebhookStore,
  setDefaultWebhookStore,
} from "./webhook-store.js";

export {
  // Manager and handlers
  WebhookManager,
  createWebhookHandler,
  listWebhooksHandler,
  getWebhookHandler,
  updateWebhookHandler,
  deleteWebhookHandler,
  getWebhookDeliveriesHandler,
} from "./webhook-manager.js";

export type { WebhookEventPayload as DefaultWebhookPayload } from "./webhook-types.js";
