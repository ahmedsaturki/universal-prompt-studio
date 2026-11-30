/**
 * Phase 6 SSE Client
 * Dedicated Server-Sent Events client for pipeline streaming
 */

import type {
  PipelineEvent,
  PipelineRunState,
  PipelineStageId,
  PipelineStageInfo,
  PipelineCompleteEvent,
} from "../types/pipeline.js";

export interface SSEClientEvents {
  onConnect: () => void;
  onDisconnect: () => void;
  onEvent: (event: PipelineEvent) => void;
  onError: (error: Error) => void;
  onPipelineStart: (data: any) => void;
  onStageProgress: (data: any) => void;
  onStageComplete: (data: any) => void;
  onTokenUpdate: (data: any) => void;
  onPipelineComplete: (data: any) => void;
}

export interface SSEClientConfig {
  url: string;
  autoConnect?: boolean;
  reconnectAttempts?: number;
  reconnectDelay?: number;
  headers?: Record<string, string>;
  queryParams?: Record<string, string>;
  events?: SSEClientEvents;
}

class SSEClient {
  private eventSource: EventSource | null = null;
  private config: SSEClientConfig;
  private reconnectAttempts: number = 0;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private isPaused: boolean = false;

  constructor(config: SSEClientConfig) {
    this.config = {
      autoConnect: false,
      reconnectAttempts: 3,
      reconnectDelay: 1000,
      ...config,
    };
  }

  /**
   * Build URL with query parameters
   */
  private buildURL(): string {
    const url = new URL(this.config.url);
    if (this.config.queryParams) {
      Object.entries(this.config.queryParams).forEach(([key, value]) => {
        url.searchParams.set(key, value);
      });
    }
    return url.toString();
  }

  /**
   * Connect to SSE stream
   */
  connect(): void {
    if (this.eventSource) {
      this.eventSource.close();
    }

    try {
      const url = this.buildURL();
      this.eventSource = new EventSource(url);

      this.eventSource.onopen = () => {
        this.reconnectAttempts = 0;
        this.isPaused = false;
        this.config.events?.onConnect?.();
      };

      this.eventSource.onmessage = (e: MessageEvent) => {
        this.handleMessage(e.data);
      };

      this.eventSource.onerror = (e: Event) => {
        this.handleError(e);
      };

      // Set up event listeners for specific event types
      if (this.eventSource) {
        this.eventSource.addEventListener(
          "stage_progress",
          this.createHandler("stage_progress"),
        );
        this.eventSource.addEventListener(
          "stage_complete",
          this.createHandler("stage_complete"),
        );
        this.eventSource.addEventListener(
          "token_update",
          this.createHandler("token_update"),
        );
        this.eventSource.addEventListener(
          "pipeline_complete",
          this.createHandler("pipeline_complete"),
        );
        this.eventSource.addEventListener(
          "warning",
          this.createHandler("warning"),
        );
        this.eventSource.addEventListener(
          "pipeline_error",
          this.createHandler("pipeline_error"),
        );
      }
    } catch (err) {
      this.config.events?.onError?.(
        err instanceof Error ? err : new Error("Failed to connect SSE"),
      );
    }
  }

  /**
   * Disconnect from SSE stream
   */
  disconnect(): void {
    this.isPaused = true;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.config.events?.onDisconnect?.();
  }

  /**
   * Pause/resume streaming
   */
  pause(): void {
    this.isPaused = true;
  }

  resume(): void {
    if (this.isPaused) {
      this.isPaused = false;
      this.connect();
    }
  }

  /**
   * Send ping to keep connection alive
   */
  ping(): void {
    // SSE doesn't support sending data to server
    // This is for documentation purposes - server should implement heartbeat
  }

  /**
   * Handle message
   */
  private handleMessage(data: string): void {
    try {
      const event: PipelineEvent = JSON.parse(data);
      this.config.events?.onEvent?.(event);
    } catch (err) {
      console.error("SSE parse error:", err);
    }
  }

  /**
   * Handle error
   */
  private handleError(event: Event): void {
    if (this.eventSource?.readyState === EventSource.CLOSED) {
      if (this.reconnectAttempts < this.config.reconnectAttempts!) {
        this.reconnectAttempts++;
        this.reconnectTimeout = setTimeout(() => {
          this.connect();
        }, this.config.reconnectDelay! * this.reconnectAttempts);
      } else {
        this.config.events?.onError?.(
          new Error("Max reconnection attempts reached"),
        );
      }
    } else {
      this.config.events?.onError?.(new Error("SSE connection error"));
    }
  }

  /**
   * Create typed event handler
   */
  private createHandler(type: string): (e: MessageEvent) => void {
    return (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        const event: PipelineEvent = {
          type: type as any,
          traceId: data.traceId || data.data?.traceId || "",
          timestamp: new Date().toISOString(),
          data: data.data || data,
        } as PipelineEvent;
        this.config.events?.onEvent?.(event);
      } catch (err) {
        console.error(`SSE ${type} error:`, err);
      }
    };
  }

  /**
   * Get ready state
   */
  get readyState(): number {
    return this.eventSource?.readyState ?? EventSource.CLOSED;
  }

  /**
   * Check if connected
   */
  get isConnected(): boolean {
    return this.eventSource?.readyState === EventSource.OPEN;
  }
}

/**
 * Pipeline SSE Manager
 * Manages SSE connections for pipeline streaming
 */
class PipelineSSEManager {
  private clients: Map<string, SSEClient> = new Map();
  private runs: Map<string, PipelineRunState> = new Map();

  /**
   * Subscribe to pipeline events
   */
  subscribe(
    traceId: string,
    callbacks: {
      onConnect: () => void;
      onStageProgress: (stageId: PipelineStageId, percent: number) => void;
      onStageComplete: (stageId: PipelineStageId, success: boolean) => void;
      onTokenUpdate: (tokens: { input: number; output: number }) => void;
      onPipelineComplete: (result: PipelineRunState) => void;
      onError: (error: Error) => void;
    },
  ): () => void {
    const client = new SSEClient({
      url: `/api/pipeline/${traceId}/stream`,
      events: {
        onConnect: callbacks.onConnect,
        onEvent: (event) => this.handleEvent(event, callbacks),
      },
    } as SSEClientConfig);

    this.clients.set(traceId, client);
    client.connect();

    // Return unsubscribe function
    return () => {
      client.disconnect();
      this.clients.delete(traceId);
    };
  }

  /**
   * Handle incoming events
   */
  private handleEvent(event: PipelineEvent, callbacks: any): void {
    switch (event.type) {
      case "pipeline_start":
        callbacks.onConnect?.();
        break;

      case "stage_progress":
        callbacks.onStageProgress?.(event.data.stageId, event.data.percent);
        break;

      case "stage_complete":
        callbacks.onStageComplete?.(event.data.stageId, event.data.success);
        break;

      case "token_update":
        callbacks.onTokenUpdate?.(event.data.tokens);
        break;

      case "pipeline_complete":
        const completeEvent = event as PipelineCompleteEvent;
        const state: PipelineRunState = {
          traceId: completeEvent.traceId,
          currentStage: undefined,
          stages: completeEvent.data.stages || [],
          tokensUsed: completeEvent.data.tokens || {
            input: 0,
            output: 0,
            total: 0,
          },
          isRunning: false,
          isCompleted: true,
          verdict: completeEvent.data.verdict,
          ir: completeEvent.data.ir,
          mode: "quick",
          inputLanguage: "en",
          outputLanguage: "en",
          startTime: new Date().toISOString(),
          endTime: new Date().toISOString(),
        };
        callbacks.onPipelineComplete?.(state);
        break;

      case "pipeline_error":
        callbacks.onError?.(new Error(event.data.message));
        break;

      case "warning":
        // Handle warning events
        break;

      default:
        break;
    }
  }

  /**
   * Unsubscribe from pipeline events
   */
  unsubscribe(traceId: string): void {
    const client = this.clients.get(traceId);
    if (client) {
      client.disconnect();
      this.clients.delete(traceId);
    }
  }

  /**
   * Disconnect all clients
   */
  disconnectAll(): void {
    this.clients.forEach((client) => client.disconnect());
    this.clients.clear();
  }

  /**
   * Clean up all clients and runs
   */
  cleanup(): void {
    this.disconnectAll();
    this.runs.clear();
  }
}

// Export singleton
export const pipelineSSEManager = new PipelineSSEManager();

export { SSEClient, PipelineSSEManager };
