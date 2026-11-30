/**
 * WebSocket/SSE Event Mapping
 *
 * Maps pipeline progress events to SSE events and webhook payloads.
 * Provides type-safe conversion between pipeline events and transport formats.
 */

import type {
  PipelineProgressEvent,
  PipelineProgressEventType,
} from "@prompt-studio/pipeline";
import type {
  SSEPipelineEvent,
  SSETestRunEvent,
  SSEConnectionReadyEvent,
  SSEClientEvent,
} from "./sse.js";
import type { WebhookEventPayload } from "./webhooks/webhook-types.js";

// ============================================================================
// SSE Event Mapping
// ============================================================================

/**
 * Map a pipeline progress event to an SSE pipeline event.
 */
export function mapPipelineEventToSSE(
  event: PipelineProgressEvent,
): SSEPipelineEvent {
  switch (event.type) {
    case "stage_start":
      return {
        id: event.traceId,
        event: "stage_start",
        data: {
          stage: event.stage,
          stageIndex: event.stageIndex,
          totalStages: event.totalStages,
          progress: event.progress,
          message: event.message,
          timestamp: event.timestamp,
        },
      };

    case "stage_progress":
      return {
        id: event.traceId,
        event: "stage_progress",
        data: {
          stage: event.stage,
          stageIndex: event.stageIndex,
          totalStages: event.totalStages,
          progress: event.progress,
          message: event.message,
          timestamp: event.timestamp,
        },
      };

    case "stage_complete":
      return {
        id: event.traceId,
        event: "stage_complete",
        data: {
          stage: event.stage,
          stageIndex: event.stageIndex,
          totalStages: event.totalStages,
          progress: event.progress,
          message: event.message,
          result: event.result,
          timestamp: event.timestamp,
        },
      };

    case "error":
      return {
        id: event.traceId,
        event: "error",
        data: {
          stage: event.stage,
          stageIndex: event.stageIndex,
          totalStages: event.totalStages,
          error: event.error || "Unknown error",
          message: event.message,
          timestamp: event.timestamp,
        },
      };

    case "done":
      return {
        id: event.traceId,
        event: "done",
        data: {
          progress: event.progress,
          message: event.message,
          result: event.result,
          timestamp: event.timestamp,
        },
      };

    case "compilation":
      return {
        id: event.traceId,
        event: "compilation",
        data: {
          stage: event.stage,
          stageIndex: event.stageIndex,
          totalStages: event.totalStages,
          message: event.message,
          timestamp: event.timestamp,
        },
      };

    default:
      // Handle any future event types gracefully
      // Cast to string for unknown events and return a safe fallback
      const unknownType = (event.type as string) || "unknown";
      return {
        id: event.traceId,
        event: "error" as const,
        data: {
          error: `Unhandled pipeline event type: ${unknownType}`,
          message: `Received unknown event type: ${unknownType}`,
          timestamp: event.timestamp,
        },
      };
  }
}

/**
 * Create a SSE ready event for client connection initialization.
 */
export function createSSEReadyEvent(clientId: string): SSEConnectionReadyEvent {
  return {
    event: "ready",
    data: {
      clientId,
      timestamp: new Date().toISOString(),
    },
  };
}

/**
 * Convert SSE event to webhook event type mapping.
 * Maps pipeline stage events to webhook event strings.
 */
export function mapPipelineEventToWebhookEvent(
  event: PipelineProgressEvent,
): string | null {
  switch (event.type) {
    case "stage_complete":
      // Map compile stage completion to pipeline.compiled webhook event
      if (event.stage === "compile") {
        return "pipeline.compiled";
      }
      return null;

    case "error":
      return "pipeline.failed";

    case "done":
      return "pipeline.completed";

    default:
      return null;
  }
}

/**
 * Test run event type strings for mapping functions.
 */
export type TestRunEventMap =
  | "test_start"
  | "iteration_progress"
  | "iteration_complete"
  | "result"
  | "test_done";

/**
 * Map a test run event to an SSE test run event.
 */
export function mapTestRunEventToSSE(
  type: TestRunEventMap,
  testRunId: string,
  data: Record<string, unknown>,
): SSETestRunEvent {
  switch (type) {
    case "test_start": {
      const startData = data as {
        iteration: number;
        totalIterations: number;
        message?: string;
      };
      return {
        id: testRunId,
        event: "test_start",
        data: {
          testRunId,
          iteration: startData.iteration,
          totalIterations: startData.totalIterations,
          message: startData.message,
          timestamp: new Date().toISOString(),
        },
      };
    }

    case "iteration_progress": {
      const progressData = data as {
        iteration: number;
        totalIterations: number;
        progress: number;
        message?: string;
      };
      return {
        id: testRunId,
        event: "iteration_progress",
        data: {
          testRunId,
          iteration: progressData.iteration,
          totalIterations: progressData.totalIterations,
          progress: progressData.progress,
          message: progressData.message,
          timestamp: new Date().toISOString(),
        },
      };
    }

    case "iteration_complete": {
      const completeData = data as {
        iteration: number;
        output?: string;
        score?: number;
      };
      return {
        id: testRunId,
        event: "iteration_complete",
        data: {
          testRunId,
          iteration: completeData.iteration,
          output: completeData.output,
          score: completeData.score,
          timestamp: new Date().toISOString(),
        },
      };
    }

    case "result": {
      const resultData = data as {
        iteration: number;
        input?: string;
        output?: string;
        score?: number;
        passed?: boolean;
      };
      return {
        id: testRunId,
        event: "result",
        data: {
          testRunId,
          iteration: resultData.iteration,
          input: resultData.input,
          output: resultData.output,
          score: resultData.score,
          passed: resultData.passed,
          timestamp: new Date().toISOString(),
        },
      };
    }

    case "test_done": {
      const doneData = data as {
        status: "completed" | "failed";
        totalIterations?: number;
        passedIterations?: number;
        error?: string;
      };
      return {
        id: testRunId,
        event: "test_done",
        data: {
          testRunId,
          status: doneData.status,
          totalIterations: doneData.totalIterations,
          passedIterations: doneData.passedIterations,
          error: doneData.error,
          timestamp: new Date().toISOString(),
        },
      };
    }

    default:
      // Handle unknown event types
      return {
        id: testRunId,
        event: "test_done",
        data: {
          testRunId,
          status: "failed",
          error: `Unknown test run event type: ${type}`,
          timestamp: new Date().toISOString(),
        },
      };
  }
}

/**
 * Get all SSE event types that can be emitted.
 */
export const SSE_EVENT_TYPES: SSEClientEvent["event"][] = [
  "ready",
  "stage_start",
  "stage_progress",
  "stage_complete",
  "compilation",
  "error",
  "done",
  "test_start",
  "iteration_progress",
  "iteration_complete",
  "result",
  "test_done",
];

/**
 * Check if an event type is a pipeline SSE event.
 */
export function isPipelineSSEEvent(
  event: SSEClientEvent,
): event is SSEPipelineEvent {
  return [
    "stage_start",
    "stage_progress",
    "stage_complete",
    "compilation",
    "error",
    "done",
  ].includes(event.event);
}

/**
 * Check if an event type is a test run SSE event.
 */
export function isTestRunSSEEvent(
  event: SSEClientEvent,
): event is SSETestRunEvent {
  return [
    "test_start",
    "iteration_progress",
    "iteration_complete",
    "result",
    "test_done",
  ].includes(event.event);
}

/**
 * Check if an event type is a connection ready event.
 */
export function isConnectionReadyEvent(
  event: SSEClientEvent,
): event is SSEConnectionReadyEvent {
  return event.event === "ready";
}

// ============================================================================
// Type Exports
// ============================================================================

export type {
  SSEPipelineEvent,
  SSETestRunEvent,
  SSEConnectionReadyEvent,
  SSEClientEvent,
};
