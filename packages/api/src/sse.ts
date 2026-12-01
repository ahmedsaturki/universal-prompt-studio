/**
 * Server-Sent Events (SSE) Module
 *
 * Provides real-time streaming for pipeline execution, compilation progress, and test runs
 */

import type { Request, Response } from "express";
import { EventEmitter } from "events";

// ============================================================================
// Types
// ============================================================================

export interface SSEEvent {
  id?: string;
  event: string;
  data: string | Record<string, unknown>;
  retryTime?: number;
}

export interface SSEPipelineEvent extends SSEEvent {
  event:
    | "stage_start"
    | "stage_progress"
    | "stage_complete"
    | "compilation"
    | "error"
    | "done";
  data: {
    stage?: string;
    stageIndex?: number;
    totalStages?: number;
    progress?: number;
    message?: string;
    error?: string;
    result?: unknown;
    timestamp?: string;
  };
}

export interface SSETestRunEvent extends SSEEvent {
  event:
    | "test_start"
    | "iteration_progress"
    | "iteration_complete"
    | "result"
    | "test_done";
  data: {
    testRunId?: string;
    iteration?: number;
    totalIterations?: number;
    total_iterations?: number;
    progress?: number;
    input?: string;
    output?: string;
    score?: number;
    passed?: boolean;
    error?: string;
    status?: "completed" | "failed";
    passedIterations?: number;
    message?: string;
    timestamp?: string;
  };
}

export interface SSEConnectionReadyEvent extends SSEEvent {
  event: "ready";
  data: {
    clientId: string;
    timestamp: string;
  };
}

export type SSEClientEvent =
  SSEPipelineEvent | SSETestRunEvent | SSEConnectionReadyEvent;

// ============================================================================
// SSE Client Manager
// ============================================================================

interface ClientConnection {
  res: Response;
  lastActivity: number;
  subscriptions: Set<string>;
}

export class SSEManager extends EventEmitter {
  private clients: Map<string, ClientConnection> = new Map();
  private healthCheckInterval: NodeJS.Timeout;

  constructor() {
    super();
    // Best-effort timer: unref() so health checks do not block process exit
    this.healthCheckInterval = setInterval(() => this.cleanup(), 30_000);
    this.healthCheckInterval.unref?.();
  }

  /**
   * Add a new SSE client
   */
  addClient(res: Response, subscriptions: string[] = []): string {
    const clientId = `client_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    this.clients.set(clientId, {
      res,
      lastActivity: Date.now(),
      subscriptions: new Set(subscriptions),
    });

    // Initialize SSE connection
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-RateLimit-Remaining", "unlimited");

    // Send initial ready event
    this.sendToClient(clientId, {
      event: "ready",
      data: { clientId, timestamp: new Date().toISOString() },
    });

    return clientId;
  }

  /**
   * Remove an SSE client
   */
  removeClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      client.res.end();
      this.clients.delete(clientId);
    }
  }

  /**
   * Send event to a specific client
   */
  sendToClient(clientId: string, event: SSEClientEvent): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    try {
      const data =
        typeof event.data === "string"
          ? event.data
          : JSON.stringify(event.data);

      let message = "";
      if (event.id) message += `id: ${event.id}\n`;
      message += `event: ${event.event}\n`;
      message += `data: ${data}\n`;
      if (event.retryTime) message += `retry: ${event.retryTime}\n`;
      message += "\n";

      client.res.write(message);
      client.lastActivity = Date.now();
    } catch (error) {
      console.error(`Error sending SSE event to ${clientId}:`, error);
      this.removeClient(clientId);
    }
  }

  /**
   * Send event to multiple clients subscribed to a topic
   */
  sendToTopic(topic: string, event: SSEClientEvent): void {
    for (const [clientId, client] of this.clients.entries()) {
      if (client.subscriptions.has(topic)) {
        this.sendToClient(clientId, event);
      }
    }
  }

  /**
   * Send event to all clients
   */
  sendToAll(event: SSEClientEvent): void {
    for (const clientId of this.clients.keys()) {
      this.sendToClient(clientId, event);
    }
  }

  /**
   * Broadcast pipeline progress
   */
  broadcastPipelineProgress(
    traceId: string,
    stageIndex: number,
    totalStages: number,
    stageName: string,
    progress: number,
    message?: string,
  ): void {
    this.sendToTopic(traceId, {
      event: "stage_progress",
      data: {
        stage: stageName,
        stageIndex,
        totalStages,
        progress,
        message,
      },
    });
  }

  /**
   * Broadcast pipeline completion
   */
  broadcastPipelineComplete(traceId: string, result?: unknown): void {
    this.sendToTopic(traceId, {
      event: "done",
      data: {
        result,
        timestamp: new Date().toISOString(),
      },
    });
    // Clean up subscriptions for this trace after completion
    this.removeTopic(traceId);
  }

  /**
   * Clean up inactive clients
   */
  private cleanup(): void {
    const now = Date.now();
    const timeout = 5 * 60 * 1000; // 5 minutes

    for (const [clientId, client] of this.clients.entries()) {
      if (now - client.lastActivity > timeout) {
        this.removeClient(clientId);
      }
    }
  }

  /**
   * Subscribe a client to a topic
   */
  subscribe(clientId: string, topic: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      client.subscriptions.add(topic);
    }
  }

  /**
   * Unsubscribe a client from a topic
   */
  unsubscribe(clientId: string, topic: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      client.subscriptions.delete(topic);
    }
  }

  /**
   * Remove a topic (all subscribers)
   */
  removeTopic(topic: string): void {
    for (const client of this.clients.values()) {
      client.subscriptions.delete(topic);
    }
  }

  /**
   * Get active client count
   */
  get activeClientCount(): number {
    return this.clients.size;
  }

  /**
   * Get active trace count
   */
  getActiveTraces(): string[] {
    const subscriptions = new Set<string>();
    for (const client of this.clients.values()) {
      client.subscriptions.forEach((s) => subscriptions.add(s));
    }
    return Array.from(subscriptions).filter((s) => s !== "all");
  }

  /**
   * Reset all state (clients and topic subscriptions) while keeping the
   * manager and its health-check interval alive. Used by test suites to
   * isolate the module-level singleton between tests.
   */
  reset(): void {
    for (const clientId of Array.from(this.clients.keys())) {
      this.removeClient(clientId);
    }
  }

  /**
   * Destroy the manager
   */
  destroy(): void {
    clearInterval(this.healthCheckInterval);
    for (const clientId of this.clients.keys()) {
      this.removeClient(clientId);
    }
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

export const sseManager = new SSEManager();

// ============================================================================
// Express Route Handler
// ============================================================================

import type { NextFunction } from "express";

/**
 * SSE endpoint handler
 */
export function sseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const topics = (req.query.topics as string)?.split(",") || [];

  const clientId = sseManager.addClient(res, topics);

  // Clean up on client disconnect
  req.on("close", () => {
    sseManager.removeClient(clientId);
  });

  req.on("error", (err) => {
    console.error("SSE client error:", err);
    sseManager.removeClient(clientId);
  });
}

/**
 * Helper to create SSE endpoint
 */
export function createSSEEndpoint(sseMgr: SSEManager = sseManager) {
  return (req: Request, res: Response, next: NextFunction): void => {
    sseHandler(req, res, next);
  };
}
