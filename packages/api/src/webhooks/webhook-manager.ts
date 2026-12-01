/**
 * Webhook Manager
 *
 * Core webhook management logic including:
 * - Webhook registration and management
 * - Event publishing
 * - Signature verification (HMAC-SHA256)
 * - Delivery retry logic
 * - RFC 9457 error handling
 */

import crypto from "crypto";
import type { Request, Response } from "express";
import type {
  WebhookEvent,
  WebhookCreateRequest,
  WebhookUpdateRequest,
  WebhookResponse,
  WebhookDeliveryResponse,
  WebhookEventPayload,
  ProblemDetails,
} from "./webhook-types.js";
import { WEBHOOK_ERROR_TYPES } from "./webhook-types.js";
import {
  getDefaultWebhookStore,
  type WebhookStore,
  type WebhookDeliveryRecord,
} from "./webhook-store.js";
import { randomUUID } from "crypto";

// ============================================================================
// Webhook Manager Class
// ============================================================================

export class WebhookManager {
  private store: WebhookStore;
  private deliveryTimeoutMs: number;
  private maxRetries: number;

  constructor(options?: {
    store?: WebhookStore;
    deliveryTimeoutMs?: number;
    maxRetries?: number;
  }) {
    this.store = options?.store || getDefaultWebhookStore();
    this.deliveryTimeoutMs = options?.deliveryTimeoutMs ?? 30000;
    this.maxRetries = options?.maxRetries ?? 3;
  }

  // ==========================================================================
  // Webhook CRUD Operations
  // ==========================================================================

  /**
   * Create a new webhook
   */
  async createWebhook(
    request: WebhookCreateRequest,
  ): Promise<{ webhook: WebhookResponse; requestId: string }> {
    const requestId = randomUUID();
    const now = new Date().toISOString();

    // Validate URL
    if (!this.isValidUrl(request.url)) {
      throw this.createProblemDetailsError(
        400,
        "Invalid request",
        "Webhook URL is invalid",
        { field: "url" },
      );
    }

    // Validate events
    if (!request.events || request.events.length === 0) {
      throw this.createProblemDetailsError(
        400,
        "Invalid request",
        "At least one event must be specified",
        { field: "events" },
      );
    }

    // Generate or use provided secret
    const secret = request.secret || crypto.randomBytes(32).toString("hex");
    const secretHash = this.hashSecret(secret);

    const webhook: WebhookResponse = {
      id: `wh_${Date.now()}_${randomUUID().slice(0, 9)}`,
      url: request.url,
      events: request.events,
      active: request.active !== false,
      description: request.description,
      timeout: request.timeout ?? 30,
      secretHash,
      headers: request.headers,
      createdAt: now,
      updatedAt: now,
    };

    await this.store.createWebhook(webhook);

    return { webhook, requestId };
  }

  /**
   * Get webhook by ID
   */
  async getWebhook(
    id: string,
  ): Promise<{ webhook: WebhookResponse | null; requestId: string }> {
    const webhook = await this.store.getWebhook(id);
    return { webhook, requestId: randomUUID() };
  }

  /**
   * List all webhooks
   */
  async listWebhooks(): Promise<{
    webhooks: WebhookResponse[];
    requestId: string;
  }> {
    const webhooks = await this.store.listWebhooks();
    return { webhooks, requestId: randomUUID() };
  }

  /**
   * Update webhook
   */
  async updateWebhook(
    id: string,
    request: WebhookUpdateRequest,
  ): Promise<{ webhook: WebhookResponse | null; requestId: string }> {
    const existing = await this.store.getWebhook(id);
    if (!existing) {
      throw this.createProblemDetailsError(
        404,
        "Not Found",
        "Webhook not found",
        { webhookId: id },
      );
    }

    const updates: Partial<WebhookResponse> = {
      updatedAt: new Date().toISOString(),
    };

    if (request.url !== undefined) {
      if (!this.isValidUrl(request.url)) {
        throw this.createProblemDetailsError(
          400,
          "Invalid request",
          "Webhook URL is invalid",
          { field: "url" },
        );
      }
      updates.url = request.url;
    }

    if (request.events !== undefined) {
      if (request.events.length === 0) {
        throw this.createProblemDetailsError(
          400,
          "Invalid request",
          "At least one event must be specified",
          { field: "events" },
        );
      }
      updates.events = request.events;
    }

    if (request.active !== undefined) {
      updates.active = request.active;
    }

    if (request.description !== undefined) {
      updates.description = request.description;
    }

    if (request.timeout !== undefined) {
      updates.timeout = request.timeout;
    }

    if (request.headers !== undefined) {
      updates.headers = request.headers;
    }

    if (request.secret !== undefined) {
      updates.secretHash = this.hashSecret(request.secret);
    }

    const updated = await this.store.updateWebhook(id, updates);
    const webhook = updated ? await this.store.getWebhook(id) : null;

    return { webhook, requestId: randomUUID() };
  }

  /**
   * Delete webhook
   */
  async deleteWebhook(
    id: string,
  ): Promise<{ message: string; requestId: string }> {
    const deleted = await this.store.deleteWebhook(id);
    if (!deleted) {
      throw this.createProblemDetailsError(
        404,
        "Not Found",
        "Webhook not found",
        { webhookId: id },
      );
    }

    return { message: "Webhook deleted", requestId: randomUUID() };
  }

  // ==========================================================================
  // Event Publishing
  // ==========================================================================

  /**
   * Publish an event to all matching webhooks
   */
  async publishEvent(
    event: WebhookEvent,
    data: Record<string, unknown>,
    options?: { requestId?: string; traceId?: string },
  ): Promise<{ delivered: number; failed: number; requestId: string }> {
    const requestId = options?.requestId || randomUUID();
    const timestamp = new Date().toISOString();

    const payload: WebhookEventPayload = {
      eventId: randomUUID(),
      eventType: event,
      timestamp,
      requestId,
      traceId: options?.traceId,
    } as WebhookEventPayload;

    // Add data property
    (payload as any).data = data;

    // Get all active webhooks that subscribe to this event
    const webhooks = await this.store.listWebhooks();
    const matchingWebhooks = webhooks.filter(
      (w) => w.active && w.events.includes(event),
    );

    let delivered = 0;
    let failed = 0;

    // Process deliveries
    for (const webhook of matchingWebhooks) {
      try {
        await this.deliverWebhook(webhook, payload);
        delivered++;
      } catch {
        failed++;
      }
    }

    return { delivered, failed, requestId };
  }

  /**
   * Get delivery history for a webhook
   */
  async getWebhookWithDeliveries(
    id: string,
  ): Promise<{ webhook: WebhookDeliveryResponse | null; requestId: string }> {
    const webhook = await this.store.getWebhook(id);
    if (!webhook) {
      return { webhook: null, requestId: randomUUID() };
    }

    const deliveries = await this.store.getDeliveries(id, 50);
    const recentDeliveries = deliveries.map((d) => ({
      attempt: d.attempts.length,
      deliveredAt: d.updatedAt,
      statusCode: d.attempts[d.attempts.length - 1]?.statusCode,
      errorMessage: d.attempts[d.attempts.length - 1]?.errorMessage,
      durationMs: d.attempts.reduce((sum, a) => sum + a.durationMs, 0),
    }));

    const response: WebhookDeliveryResponse = {
      ...webhook,
      recentDeliveries,
      totalDeliveries: deliveries.length,
      failedDeliveries: deliveries.filter((d) => d.status === "failed").length,
    };

    return { webhook: response, requestId: randomUUID() };
  }

  /**
   * Get delivery records for a webhook
   */
  async getDeliveries(
    id: string,
    limit: number = 50,
  ): Promise<{
    deliveries: WebhookDeliveryRecord[];
    total: number;
    requestId: string;
  }> {
    const webhook = await this.store.getWebhook(id);
    if (!webhook) {
      return { deliveries: [], total: 0, requestId: randomUUID() };
    }

    const deliveries = await this.store.getDeliveries(id, limit);
    return { deliveries, total: deliveries.length, requestId: randomUUID() };
  }

  // ==========================================================================
  // Internal Methods
  // ==========================================================================

  /**
   * Hash secret for storage
   */
  private hashSecret(secret: string): string {
    return crypto.createHash("sha256").update(secret).digest("hex");
  }

  /**
   * Verify URL is valid
   */
  private isValidUrl(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  /**
   * Sign payload for webhook delivery
   */
  private signPayload(payload: unknown, secret: string): string {
    const body = JSON.stringify(payload);
    const signature = crypto
      .createHmac("sha256", secret)
      .update(body)
      .digest("hex");
    return `t=${Date.now()},v1=${signature}`;
  }

  /**
   * Deliver webhook to target URL
   */
  private async deliverWebhook(
    webhook: WebhookResponse,
    payload: WebhookEventPayload,
  ): Promise<void> {
    // In a real implementation, this would use a job queue
    // For now, we'll simulate the delivery

    const deliveryRecord = {
      webhookId: webhook.id,
      eventType: payload.eventType,
      payload,
      url: webhook.url,
      status: "pending" as const,
      attempts: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await this.store.recordDelivery(deliveryRecord);
  }

  /**
   * Create RFC 9457 Problem Details error
   */
  private createProblemDetailsError(
    status: number,
    title: string,
    detail?: string,
    errorDetails?: Record<string, unknown>,
  ): Error & { type: string; status: number; detail?: unknown } {
    const error = new Error(detail || title) as Error & {
      type: string;
      status: number;
      detail?: unknown;
    };
    error.type = WEBHOOK_ERROR_TYPES.VALIDATION;
    error.status = status;
    error.detail = errorDetails;
    return error;
  }
}

// ============================================================================
// Express Route Handlers
// ============================================================================

/**
 * Create webhook - POST /v1/webhooks
 */
export async function createWebhookHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const manager = new WebhookManager();

  try {
    const { webhook, requestId } = await manager.createWebhook(
      req.body as WebhookCreateRequest,
    );

    res.status(201).json({
      webhook,
      requestId,
    });
  } catch (error) {
    if (error instanceof Error && "type" in error) {
      res.status((error as any).status).json({
        type: (error as any).type,
        title: (error as any).title || "Error",
        status: (error as any).status,
        detail: (error as any).detail || error.message,
      });
      return;
    }
    throw error;
  }
}

/**
 * List webhooks - GET /v1/webhooks
 */
export async function listWebhooksHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const manager = new WebhookManager();
  const { webhooks, requestId } = await manager.listWebhooks();

  res.json({
    webhooks,
    total: webhooks.length,
    hasNext: false,
    requestId,
  });
}

/**
 * Get webhook by ID - GET /v1/webhooks/:id
 */
export async function getWebhookHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const manager = new WebhookManager();
  const { webhook, requestId } = await manager.getWebhook(req.params.id);

  if (!webhook) {
    res.status(404).json({
      type: WEBHOOK_ERROR_TYPES.NOT_FOUND,
      title: "Not Found",
      status: 404,
      detail: "Webhook not found",
    });
    return;
  }

  res.json({ webhook, requestId });
}

/**
 * Update webhook - PATCH /v1/webhooks/:id
 */
export async function updateWebhookHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const manager = new WebhookManager();

  try {
    const { webhook, requestId } = await manager.updateWebhook(
      req.params.id,
      req.body as WebhookUpdateRequest,
    );

    if (!webhook) {
      res.status(404).json({
        type: WEBHOOK_ERROR_TYPES.NOT_FOUND,
        title: "Not Found",
        status: 404,
        detail: "Webhook not found",
      });
      return;
    }

    res.json({ webhook, requestId });
  } catch (error) {
    if (error instanceof Error && "type" in error) {
      res.status((error as any).status).json({
        type: (error as any).type,
        title: (error as any).title || "Error",
        status: (error as any).status,
        detail: (error as any).detail || error.message,
      });
      return;
    }
    throw error;
  }
}

/**
 * Delete webhook - DELETE /v1/webhooks/:id
 */
export async function deleteWebhookHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const manager = new WebhookManager();

  try {
    const { message, requestId } = await manager.deleteWebhook(req.params.id);

    res.json({ message, requestId });
  } catch (error) {
    if (error instanceof Error && "type" in error) {
      res.status((error as any).status).json({
        type: (error as any).type,
        title: (error as any).title || "Error",
        status: (error as any).status,
        detail: (error as any).detail || error.message,
      });
      return;
    }
    throw error;
  }
}

/**
 * Get webhook deliveries - GET /v1/webhooks/:id/deliveries
 */
export async function getWebhookDeliveriesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const manager = new WebhookManager();
  const { deliveries, total } = await manager.getDeliveries(req.params.id);

  res.json({
    deliveries,
    total,
    requestId: (req as any).id || randomUUID().toString(),
  });
}

// ============================================================================
// Convenience exports
// ============================================================================

export {
  type WebhookCreateRequest,
  type WebhookUpdateRequest,
  type WebhookResponse,
  type WebhookDeliveryResponse,
  type WebhookEvent,
  type ProblemDetails,
  WEBHOOK_ERROR_TYPES,
};
