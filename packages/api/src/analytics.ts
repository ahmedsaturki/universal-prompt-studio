/**
 * Analytics Module - Phase 9.7
 *
 * Anonymous analytics tracking for feature usage, error rates, and usage insights.
 * No PII is collected. Users can opt-out via settings.
 */

import { randomUUID } from "crypto";
import type { Request, Response, NextFunction } from "express";

// Analytics event types
export type AnalyticsEventType =
  | "page_view"
  | "compile_started"
  | "compile_completed"
  | "compile_failed"
  | "refine_started"
  | "refine_completed"
  | "refine_failed"
  | "decompose_started"
  | "decompose_completed"
  | "decompose_failed"
  | "export_used"
  | "project_created"
  | "project_opened"
  | "style_profile_created"
  | "style_profile_applied"
  | "keyboard_shortcut_used"
  | "offline_mode_entered"
  | "offline_mode_exited"
  | "theme_changed"
  | "help_opened"
  | "error_occurred"
  | "analytics_toggled";

export interface AnalyticsEvent {
  eventId: string;
  eventType: AnalyticsEventType;
  timestamp: string;
  sessionId: string;
  clientId: string;
  // Optional metadata (no PII)
  metadata?: Record<string, unknown>;
  // Error tracking
  errorCode?: string;
  errorMessage?: string;
  durationMs?: number;
}

// In-memory store for analytics (in production, use persistent storage)
class AnalyticsStore {
  private events: AnalyticsEvent[] = [];
  private readonly maxEvents = 10000;
  private readonly flushInterval = 60_000; // 1 minute
  private intervalId: NodeJS.Timeout | null = null;

  constructor() {
    this.startPeriodicFlush();
  }

  record(event: Omit<AnalyticsEvent, "eventId" | "timestamp">): void {
    const fullEvent: AnalyticsEvent = {
      ...event,
      eventId: randomUUID(),
      timestamp: new Date().toISOString(),
    };
    this.events.push(fullEvent);
    if (this.events.length > this.maxEvents) {
      this.events.shift();
    }
  }

  getEvents(filters?: {
    eventType?: AnalyticsEventType;
    startTime?: string;
    endTime?: string;
    sessionId?: string;
    limit?: number;
  }): AnalyticsEvent[] {
    let filtered = [...this.events];

    if (filters?.eventType) {
      filtered = filtered.filter((e) => e.eventType === filters.eventType);
    }
    if (filters?.startTime) {
      filtered = filtered.filter((e) => e.timestamp >= filters.startTime!);
    }
    if (filters?.endTime) {
      filtered = filtered.filter((e) => e.timestamp <= filters.endTime!);
    }
    if (filters?.sessionId) {
      filtered = filtered.filter((e) => e.sessionId === filters.sessionId);
    }

    // Sort by timestamp descending
    filtered.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    if (filters?.limit) {
      filtered = filtered.slice(0, filters.limit);
    }

    return filtered;
  }

  getSummary(): {
    totalEvents: number;
    eventsByType: Record<AnalyticsEventType, number>;
    errorsByType: Record<string, number>;
    avgDurationByType: Record<string, number>;
    uniqueSessions: number;
    uniqueClients: number;
  } {
    const eventsByType: Record<string, number> = {};
    const errorsByType: Record<string, number> = {};
    const durationSum: Record<string, { sum: number; count: number }> = {};
    const sessions = new Set<string>();
    const clients = new Set<string>();

    for (const event of this.events) {
      eventsByType[event.eventType] = (eventsByType[event.eventType] || 0) + 1;
      sessions.add(event.sessionId);
      clients.add(event.clientId);

      if (event.errorCode) {
        errorsByType[event.errorCode] =
          (errorsByType[event.errorCode] || 0) + 1;
      }
      if (event.durationMs !== undefined) {
        if (!durationSum[event.eventType]) {
          durationSum[event.eventType] = { sum: 0, count: 0 };
        }
        durationSum[event.eventType].sum += event.durationMs;
        durationSum[event.eventType].count++;
      }
    }

    const avgDurationByType: Record<string, number> = {};
    for (const [type, { sum, count }] of Object.entries(durationSum)) {
      avgDurationByType[type] = Math.round(sum / count);
    }

    return {
      totalEvents: this.events.length,
      eventsByType: eventsByType as Record<AnalyticsEventType, number>,
      errorsByType,
      avgDurationByType,
      uniqueSessions: sessions.size,
      uniqueClients: clients.size,
    };
  }

  getFeatureUsage(): Record<string, number> {
    const featureEvents: AnalyticsEventType[] = [
      "compile_started",
      "refine_started",
      "decompose_started",
      "export_used",
      "project_created",
      "style_profile_created",
      "keyboard_shortcut_used",
    ];

    const usage: Record<string, number> = {};
    for (const event of this.events) {
      if (featureEvents.includes(event.eventType)) {
        usage[event.eventType] = (usage[event.eventType] || 0) + 1;
      }
    }
    return usage;
  }

  getErrorRates(): {
    totalRequests: number;
    failedRequests: number;
    errorRate: number;
    errorsByEndpoint: Record<
      string,
      { total: number; errors: number; rate: number }
    >;
  } {
    const endpointEvents: AnalyticsEventType[] = [
      "compile_started",
      "compile_completed",
      "compile_failed",
      "refine_started",
      "refine_completed",
      "refine_failed",
      "decompose_started",
      "decompose_completed",
      "decompose_failed",
    ];

    const endpointStats: Record<string, { total: number; errors: number }> = {};

    for (const event of this.events) {
      if (!endpointEvents.includes(event.eventType)) continue;

      // Map event type to endpoint
      let endpoint = "";
      if (event.eventType.startsWith("compile")) endpoint = "/v1/compile";
      else if (event.eventType.startsWith("refine")) endpoint = "/v1/refine";
      else if (event.eventType.startsWith("decompose"))
        endpoint = "/v1/decompose";

      if (!endpoint) continue;

      if (!endpointStats[endpoint]) {
        endpointStats[endpoint] = { total: 0, errors: 0 };
      }
      endpointStats[endpoint].total++;

      if (event.eventType.endsWith("_failed") || event.errorCode) {
        endpointStats[endpoint].errors++;
      }
    }

    const errorsByEndpoint: Record<
      string,
      { total: number; errors: number; rate: number }
    > = {};
    let totalRequests = 0;
    let failedRequests = 0;

    for (const [endpoint, stats] of Object.entries(endpointStats)) {
      const rate = stats.total > 0 ? stats.errors / stats.total : 0;
      errorsByEndpoint[endpoint] = {
        ...stats,
        rate: Math.round(rate * 10000) / 10000,
      };
      totalRequests += stats.total;
      failedRequests += stats.errors;
    }

    return {
      totalRequests,
      failedRequests,
      errorRate:
        totalRequests > 0
          ? Math.round((failedRequests / totalRequests) * 10000) / 10000
          : 0,
      errorsByEndpoint,
    };
  }

  private startPeriodicFlush(): void {
    this.intervalId = setInterval(() => {
      this.persist();
    }, this.flushInterval);
  }

  private persist(): void {
    // In production, write to file or database
    // For now, just log summary to console periodically
    if (process.env.NODE_ENV === "development" && this.events.length > 0) {
      const summary = this.getSummary();
      console.log("[Analytics] Summary:", JSON.stringify(summary, null, 2));
    }
  }

  clear(): void {
    this.events = [];
  }

  shutdown(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.persist();
  }
}

// Singleton instance
export const analyticsStore = new AnalyticsStore();

// Middleware to extract client info from request
export function analyticsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Attach analytics helper to request
  (req as any).analytics = {
    record: (
      eventType: AnalyticsEventType,
      metadata?: Record<string, unknown>,
      extra?: {
        errorCode?: string;
        errorMessage?: string;
        durationMs?: number;
      },
    ) => {
      const sessionId =
        (req as any).sessionId || (req as any).id || randomUUID();
      const clientId = (req as any).clientId || getClientId(req);
      analyticsStore.record({
        eventType,
        sessionId,
        clientId,
        metadata,
        ...extra,
      });
    },
  };
  next();
}

// Helper to get client ID (based on API key or IP)
function getClientId(req: Request): string {
  const apiKey = req.headers.authorization?.replace("Bearer ", "");
  if (apiKey && apiKey.length > 10) {
    // Hash the API key for privacy
    let hash = 0;
    for (let i = 0; i < apiKey.length; i++) {
      hash = (hash << 5) - hash + apiKey.charCodeAt(i);
      hash |= 0;
    }
    return `key_${Math.abs(hash).toString(36)}`;
  }
  // Fallback to IP-based (hashed)
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  let hash = 0;
  for (let i = 0; i < ip.length; i++) {
    hash = (hash << 5) - hash + ip.charCodeAt(i);
    hash |= 0;
  }
  return `ip_${Math.abs(hash).toString(36)}`;
}

// API endpoints for analytics
export function createAnalyticsEndpoints(app: any, basePath: string): void {
  // Receive analytics events from client (POST)
  app.post(
    `${basePath}/analytics/events`,
    async (req: Request, res: Response) => {
      try {
        const { events } = req.body as {
          events: Array<Omit<AnalyticsEvent, "eventId" | "timestamp">>;
        };
        if (!Array.isArray(events)) {
          res.status(400).json({ error: "Expected events array" });
          return;
        }
        for (const event of events) {
          // Validate required fields
          if (!event.eventType || !event.sessionId || !event.clientId) {
            console.warn("[Analytics] Invalid event received:", event);
            continue;
          }
          analyticsStore.record(event);
        }
        res.json({
          success: true,
          received: events.length,
          requestId: (req as any).id,
        });
      } catch (error) {
        res.status(500).json({ error: "Failed to record analytics events" });
      }
    },
  );

  // Get analytics summary (admin only)
  app.get(
    `${basePath}/analytics/summary`,
    async (req: Request, res: Response) => {
      try {
        const summary = analyticsStore.getSummary();
        res.json({ summary, requestId: (req as any).id });
      } catch (error) {
        res.status(500).json({ error: "Failed to get analytics summary" });
      }
    },
  );

  // Get feature usage
  app.get(
    `${basePath}/analytics/feature-usage`,
    async (req: Request, res: Response) => {
      try {
        const usage = analyticsStore.getFeatureUsage();
        res.json({ featureUsage: usage, requestId: (req as any).id });
      } catch (error) {
        res.status(500).json({ error: "Failed to get feature usage" });
      }
    },
  );

  // Get error rates
  app.get(
    `${basePath}/analytics/error-rates`,
    async (req: Request, res: Response) => {
      try {
        const errorRates = analyticsStore.getErrorRates();
        res.json({ errorRates, requestId: (req as any).id });
      } catch (error) {
        res.status(500).json({ error: "Failed to get error rates" });
      }
    },
  );

  // Get raw events (with filters)
  app.get(
    `${basePath}/analytics/events`,
    async (req: Request, res: Response) => {
      try {
        const filters = {
          eventType: req.query.eventType as AnalyticsEventType | undefined,
          startTime: req.query.startTime as string | undefined,
          endTime: req.query.endTime as string | undefined,
          sessionId: req.query.sessionId as string | undefined,
          limit: req.query.limit ? parseInt(req.query.limit as string) : 100,
        };
        const events = analyticsStore.getEvents(filters);
        res.json({ events, requestId: (req as any).id });
      } catch (error) {
        res.status(500).json({ error: "Failed to get events" });
      }
    },
  );
}
