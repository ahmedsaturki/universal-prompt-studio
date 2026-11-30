/**
 * Webhook Store
 *
 * Storage layer for webhook management.
 * Implements in-memory storage with optional persistence capability.
 */

import type {
  WebhookResponse,
  WebhookDeliveryAttempt,
  WebhookDeliveryStatus,
} from "./webhook-types.js";

// ============================================================================
// Webhook Delivery Record
// ============================================================================

export interface WebhookDeliveryRecord {
  /** Delivery ID (generated if not provided) */
  id?: string;
  /** Webhook ID this delivery belongs to */
  webhookId: string;
  /** Event type */
  eventType: string;
  /** Payload that was sent */
  payload: unknown;
  /** Target URL */
  url: string;
  /** Status */
  status: WebhookDeliveryStatus;
  /** Delivery attempts */
  attempts: WebhookDeliveryAttempt[];
  /** Creation timestamp */
  createdAt: string;
  /** Last updated timestamp */
  updatedAt: string;
  /** Scheduled for next retry (if failed) */
  nextRetryAt?: string;
}

// ============================================================================
// Webhook Store Interface
// ============================================================================

export interface WebhookStore {
  /** Create a new webhook */
  createWebhook(webhook: WebhookResponse): Promise<string>;

  /** Get webhook by ID */
  getWebhook(id: string): Promise<WebhookResponse | null>;

  /** List all webhooks */
  listWebhooks(): Promise<WebhookResponse[]>;

  /** Update webhook */
  updateWebhook(
    id: string,
    updates: Partial<WebhookResponse>,
  ): Promise<boolean>;

  /** Delete webhook */
  deleteWebhook(id: string): Promise<boolean>;

  /** Get delivery records for a webhook */
  getDeliveries(
    webhookId: string,
    limit?: number,
  ): Promise<WebhookDeliveryRecord[]>;

  /** Get all delivery records for an event */
  getDeliveriesByEvent(
    eventType: string,
    limit?: number,
  ): Promise<WebhookDeliveryRecord[]>;

  /** Record a new delivery attempt */
  recordDelivery(delivery: WebhookDeliveryRecord): Promise<string>;

  /** Get pending deliveries for retry */
  getPendingDeliveries(limit?: number): Promise<WebhookDeliveryRecord[]>;

  /** Update delivery status */
  updateDeliveryStatus(
    deliveryId: string,
    status: WebhookDeliveryStatus,
  ): Promise<boolean>;

  /** Clear old deliveries (for cleanup) */
  cleanupOldDeliveries(olderThanHours: number): Promise<number>;
}

// ============================================================================
// In-Memory Webhook Store Implementation
// ============================================================================

export class InMemoryWebhookStore implements WebhookStore {
  private webhooks: Map<string, WebhookResponse> = new Map();
  private deliveries: Map<string, WebhookDeliveryRecord> = new Map();
  private deliveriesByWebhook: Map<string, Set<string>> = new Map();
  private deliveriesByEvent: Map<string, Set<string>> = new Map();
  private deliverySequence: number = 0;

  /**
   * Create a unique delivery ID
   */
  private generateDeliveryId(): string {
    this.deliverySequence++;
    return `del_${Date.now()}_${this.deliverySequence}_${Math.random().toString(36).substring(2, 9)}`;
  }

  async createWebhook(webhook: WebhookResponse): Promise<string> {
    const id = webhook.id;
    this.webhooks.set(id, { ...webhook });
    return id;
  }

  async getWebhook(id: string): Promise<WebhookResponse | null> {
    return this.webhooks.get(id) || null;
  }

  async listWebhooks(): Promise<WebhookResponse[]> {
    return Array.from(this.webhooks.values());
  }

  async updateWebhook(
    id: string,
    updates: Partial<WebhookResponse>,
  ): Promise<boolean> {
    const existing = this.webhooks.get(id);
    if (!existing) {
      return false;
    }
    this.webhooks.set(id, {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  async deleteWebhook(id: string): Promise<boolean> {
    const deleted = this.webhooks.delete(id);
    // Also clean up related deliveries
    if (deleted) {
      const deliveryIds = this.deliveriesByWebhook.get(id);
      if (deliveryIds) {
        for (const deliveryId of deliveryIds) {
          this.deliveries.delete(deliveryId);
          // Remove from event index
          const delivery = this.deliveries.get(deliveryId);
          if (delivery) {
            const eventSet = this.deliveriesByEvent.get(delivery.eventType);
            if (eventSet) {
              eventSet.delete(deliveryId);
            }
          }
        }
        this.deliveriesByWebhook.delete(id);
      }
    }
    return deleted;
  }

  async getDeliveries(
    webhookId: string,
    limit: number = 50,
  ): Promise<WebhookDeliveryRecord[]> {
    const deliveryIds = this.deliveriesByWebhook.get(webhookId);
    if (!deliveryIds) {
      return [];
    }
    const deliveries = Array.from(deliveryIds)
      .map((id) => this.deliveries.get(id))
      .filter((d): d is WebhookDeliveryRecord => d !== undefined)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, limit);
    return deliveries;
  }

  async getDeliveriesByEvent(
    eventType: string,
    limit: number = 50,
  ): Promise<WebhookDeliveryRecord[]> {
    const deliveryIds = this.deliveriesByEvent.get(eventType);
    if (!deliveryIds) {
      return [];
    }
    const deliveries = Array.from(deliveryIds)
      .map((id) => this.deliveries.get(id))
      .filter((d): d is WebhookDeliveryRecord => d !== undefined)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, limit);
    return deliveries;
  }

  async recordDelivery(delivery: WebhookDeliveryRecord): Promise<string> {
    const id = delivery.id || this.generateDeliveryId();
    this.deliveries.set(id, {
      ...delivery,
      id,
      createdAt: delivery.createdAt || new Date().toISOString(),
    });

    // Update indexes
    if (!this.deliveriesByWebhook.has(delivery.webhookId)) {
      this.deliveriesByWebhook.set(delivery.webhookId, new Set());
    }
    this.deliveriesByWebhook.get(delivery.webhookId)?.add(id);

    if (!this.deliveriesByEvent.has(delivery.eventType)) {
      this.deliveriesByEvent.set(delivery.eventType, new Set());
    }
    this.deliveriesByEvent.get(delivery.eventType)?.add(id);

    return id;
  }

  async getPendingDeliveries(
    limit: number = 100,
  ): Promise<WebhookDeliveryRecord[]> {
    const now = Date.now();
    const pending = Array.from(this.deliveries.values())
      .filter(
        (d) =>
          d.status === "pending" ||
          d.status === "retrying" ||
          (d.nextRetryAt && new Date(d.nextRetryAt).getTime() <= now),
      )
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      )
      .slice(0, limit);
    return pending;
  }

  async updateDeliveryStatus(
    deliveryId: string,
    status: WebhookDeliveryStatus,
  ): Promise<boolean> {
    const delivery = this.deliveries.get(deliveryId);
    if (!delivery) {
      return false;
    }
    delivery.status = status;
    delivery.updatedAt = new Date().toISOString();
    this.deliveries.set(deliveryId, delivery);
    return true;
  }

  async cleanupOldDeliveries(olderThanHours: number): Promise<number> {
    const cutoff = Date.now() - olderThanHours * 60 * 60 * 1000;
    let deletedCount = 0;

    for (const [id, delivery] of this.deliveries.entries()) {
      if (new Date(delivery.createdAt).getTime() < cutoff) {
        this.deliveries.delete(id);
        this.deliveriesByWebhook.get(delivery.webhookId)?.delete(id);
        this.deliveriesByEvent.get(delivery.eventType)?.delete(id);
        deletedCount++;
      }
    }

    return deletedCount;
  }
}

// ============================================================================
// Default Store Instance
// ============================================================================

let defaultStore: WebhookStore | null = null;

export function getDefaultWebhookStore(): WebhookStore {
  if (!defaultStore) {
    defaultStore = new InMemoryWebhookStore();
  }
  return defaultStore;
}

export function setDefaultWebhookStore(store: WebhookStore): void {
  defaultStore = store;
}
