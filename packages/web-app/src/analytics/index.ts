/**
 * Analytics Client - Phase 9.7
 * Client-side analytics tracking for feature usage and error rates.
 * No PII is collected. Respects user opt-out preference.
 */

// Use browser's built-in.randomUUID() if available, otherwise generate a UUID
function generateUUID(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback UUID v4 generator
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Analytics event types (matching server-side)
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
  | "analytics_toggled"
  | "help_opened"
  | "error_occurred";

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

export interface AnalyticsOptions {
  enabled?: boolean;
  endpoint?: string;
  batchSize?: number;
  flushIntervalMs?: number;
  sessionId?: string;
  clientId?: string;
}

const DEFAULT_OPTIONS: AnalyticsOptions = {
  enabled: true,
  endpoint: "/v1/analytics/events",
  batchSize: 10,
  flushIntervalMs: 30_000,
};

class AnalyticsClient {
  private enabled: boolean;
  private endpoint: string;
  private batchSize: number;
  private flushIntervalMs: number;
  private sessionId: string;
  private clientId: string;
  private events: AnalyticsEvent[] = [];
  private flushTimeout: ReturnType<typeof setTimeout> | null = null;
  private isFlushing = false;

  constructor(options: AnalyticsOptions = DEFAULT_OPTIONS) {
    this.enabled = (options.enabled ?? DEFAULT_OPTIONS.enabled) as boolean;
    this.endpoint = (options.endpoint ?? DEFAULT_OPTIONS.endpoint) as string;
    this.batchSize = (options.batchSize ?? DEFAULT_OPTIONS.batchSize) as number;
    this.flushIntervalMs = (options.flushIntervalMs ??
      DEFAULT_OPTIONS.flushIntervalMs) as number;
    this.sessionId = options.sessionId || generateUUID();
    this.clientId = options.clientId || this.getClientId();

    // Start periodic flush
    this.startPeriodicFlush();

    // Track page view on init
    this.track("page_view");
  }

  private getClientId(): string {
    // Try to get from localStorage, or generate new one
    const stored = localStorage.getItem("analytics-client-id");
    if (stored) return stored;

    const id = generateUUID();
    localStorage.setItem("analytics-client-id", id);
    return id;
  }

  private isOptedOut(): boolean {
    return localStorage.getItem("analytics-opt-out") === "true";
  }

  async track(
    eventType: AnalyticsEventType,
    metadata?: Record<string, unknown>,
    extra?: {
      errorCode?: string;
      errorMessage?: string;
      durationMs?: number;
    },
  ): Promise<void> {
    if (!this.enabled || this.isOptedOut()) {
      return;
    }

    const event: AnalyticsEvent = {
      eventId: generateUUID(),
      eventType,
      timestamp: new Date().toISOString(),
      sessionId: this.sessionId,
      clientId: this.clientId,
      metadata,
      ...extra,
    };

    this.events.push(event);

    // Flush if batch size reached
    if (this.events.length >= this.batchSize) {
      await this.flush();
    }
  }

  async flush(): Promise<void> {
    if (this.isFlushing || this.events.length === 0) {
      return;
    }

    this.isFlushing = true;
    const eventsToSend = [...this.events];
    this.events = [];

    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ events: eventsToSend }),
      });

      if (!response.ok) {
        // Re-queue events on failure
        this.events = [...eventsToSend, ...this.events];
        console.warn("[Analytics] Failed to flush events:", response.status);
      }
    } catch (error) {
      // Re-queue events on network error
      this.events = [...eventsToSend, ...this.events];
      console.warn("[Analytics] Network error flushing events:", error);
    } finally {
      this.isFlushing = false;
    }
  }

  private startPeriodicFlush(): void {
    this.flushTimeout = setInterval(() => {
      this.flush();
    }, this.flushIntervalMs);
  }

  optOut(): void {
    localStorage.setItem("analytics-opt-out", "true");
    this.enabled = false;
    this.flush();
  }

  optIn(): void {
    localStorage.removeItem("analytics-opt-out");
    this.enabled = true;
    this.track("page_view"); // Track re-enabling
  }

  isEnabled(): boolean {
    return this.enabled && !this.isOptedOut();
  }

  shutdown(): void {
    if (this.flushTimeout) {
      clearInterval(this.flushTimeout);
      this.flushTimeout = null;
    }
    this.flush();
  }
}

// Singleton instance
let analyticsClient: AnalyticsClient | null = null;

export function initAnalytics(
  options: AnalyticsOptions = DEFAULT_OPTIONS,
): AnalyticsClient {
  if (!analyticsClient) {
    analyticsClient = new AnalyticsClient(options);
  }
  return analyticsClient;
}

export function getAnalyticsClient(): AnalyticsClient | null {
  return analyticsClient;
}

// Hook for React integration
export function useAnalytics() {
  const client = getAnalyticsClient();
  if (!client) {
    console.warn("[Analytics] Client not initialized");
    return {
      track: () => {},
      optOut: () => {},
      optIn: () => {},
      isEnabled: () => false,
    };
  }
  return {
    track: client.track.bind(client),
    optOut: client.optOut.bind(client),
    optIn: client.optIn.bind(client),
    isEnabled: client.isEnabled.bind(client),
  };
}

// Export the AnalyticsToggle component for use in UI
export { AnalyticsToggle } from "./AnalyticsToggle";
