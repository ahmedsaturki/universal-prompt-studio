/**
 * Phase 6 SSE Hook
 * Server-Sent Events connection management for real-time updates
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type {
  PipelineEvent,
  PipelineRunState,
  PipelineStageId,
  PipelineStageInfo,
} from "../types/pipeline.js";

export interface UseSSEReturn {
  /** All received events */
  events: PipelineEvent[];
  /** Is currently streaming */
  isStreaming: boolean;
  /** Connection error if any */
  error: string | null;
  /** Current pipeline state */
  pipelineState?: Partial<PipelineRunState>;
  /** Start the SSE connection */
  startStream: (url: string) => void;
  /** Stop the SSE connection */
  stopStream: () => void;
  /** Clear all events */
  clearEvents: () => void;
  /** Get events by type */
  getEventsByType: (type: PipelineEvent["type"]) => PipelineEvent[];
}

export interface SSEOptions {
  /** Auto-connect on mount */
  autoConnect?: boolean;
  /** Reconnection attempts */
  reconnectionAttempts?: number;
  /** Reconnection delay in ms */
  reconnectionDelay?: number;
  /** Headers to send with the connection */
  headers?: Record<string, string>;
  /** Custom query parameters */
  queryParams?: Record<string, string>;
}

export function useSSE(options: SSEOptions = {}): UseSSEReturn {
  const {
    autoConnect = false,
    reconnectionAttempts = 3,
    reconnectionDelay = 1000,
    headers = {},
    queryParams = {},
  } = options;

  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pipelineState, setPipelineState] = useState<Partial<PipelineRunState>>(
    {},
  );

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const traceIdRef = useRef<string | null>(null);

  /**
   * Build URL with query parameters
   */
  const buildURL = useCallback(
    (baseUrl: string) => {
      const url = new URL(baseUrl);
      Object.entries(queryParams).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
      return url.toString();
    },
    [queryParams],
  );

  /**
   * Process each event type
   */
  const processEvent = useCallback((event: PipelineEvent): void => {
    switch (event.type) {
      case "pipeline_start":
        setPipelineState((prev) => ({
          ...prev,
          traceId: event.traceId,
          mode: event.data.mode,
          inputLanguage: event.data.inputLanguage,
          outputLanguage: event.data.outputLanguage,
          isRunning: true,
          isCompleted: false,
        }));
        break;

      case "stage_progress":
        setPipelineState((prev) => {
          const prevStages = prev.stages || [];
          const newStages = prevStages.map((s: PipelineStageInfo) =>
            s.id === event.data.stageId
              ? { ...s, progress: event.data.percent, started: true }
              : s,
          );

          return {
            ...prev,
            currentStage: event.data.stageId,
            stages: newStages,
            tokensUsed: event.data.tokensUsed
              ? {
                  input:
                    (prev.tokensUsed?.input || 0) +
                    (event.data.tokensUsed.input || 0),
                  output:
                    (prev.tokensUsed?.output || 0) +
                    (event.data.tokensUsed.output || 0),
                  total: 0,
                }
              : prev.tokensUsed,
          };
        });
        break;

      case "stage_complete":
        setPipelineState((prev) => {
          const prevStages = prev.stages || [];
          const newStage: PipelineStageInfo = {
            id: event.data.stageId,
            name: "",
            started: false,
            completed: true,
            failed: !event.data.success,
            progress: 100,
            warnings: event.data.warnings,
            assumptions: event.data.assumptions,
            durationMs: event.data.durationMs,
            fromCache: event.data.fromCache,
          };

          return {
            ...prev,
            stages: [...prevStages, newStage],
            tokensUsed: {
              input: prev.tokensUsed?.input || 0,
              output: prev.tokensUsed?.output || 0,
              total:
                (prev.tokensUsed?.input || 0) + (prev.tokensUsed?.output || 0),
            },
          };
        });
        break;

      case "token_update":
        setPipelineState((prev) => ({
          ...prev,
          tokensUsed: event.data.tokens,
        }));
        break;

      case "pipeline_complete":
        setPipelineState((prev) => ({
          ...prev,
          isRunning: false,
          isCompleted: true,
          verdict: event.data.verdict,
          ir: event.data.ir,
          endTime: event.timestamp,
          durationMs: prev.startTime
            ? new Date(event.timestamp).getTime() -
              new Date(prev.startTime).getTime()
            : undefined,
        }));
        break;

      case "pipeline_error":
        setPipelineState((prev) => ({
          ...prev,
          isRunning: false,
          isCompleted: true,
          error: event.data.message,
        }));
        break;

      case "warning":
        setPipelineState((prev) => {
          const prevStages = prev.stages || [];
          return {
            ...prev,
            stages: prevStages.map((s: PipelineStageInfo) =>
              s.id === event.data.stageId
                ? {
                    ...s,
                    warnings: [...(s.warnings || []), event.data.message],
                  }
                : s,
            ),
          };
        });
        break;
    }
  }, []);

  /**
   * Start SSE connection
   */
  const startStream = useCallback(
    (url: string) => {
      // Close existing connection if any
      stopStream();

      try {
        const fullURL = buildURL(url);
        const eventSource = new EventSource(fullURL);
        eventSourceRef.current = eventSource;
        traceIdRef.current = url.includes("traceId=")
          ? (url.match(/traceId=([^&]+)/)?.[1] ?? null)
          : null;

        setIsStreaming(true);
        setError(null);
        reconnectAttemptsRef.current = 0;

        // Message handler
        eventSource.onmessage = (e: MessageEvent) => {
          try {
            const eventData = JSON.parse(e.data) as PipelineEvent;
            setEvents((prev) => [...prev, eventData]);
            processEvent(eventData);
          } catch (err) {
            console.error("SSE parse error:", err);
          }
        };

        // Event handlers
        eventSource.addEventListener("stage_progress", (e: MessageEvent) => {
          handleTypedEvent("stage_progress", e);
        });

        eventSource.addEventListener("stage_complete", (e: MessageEvent) => {
          handleTypedEvent("stage_complete", e);
        });

        eventSource.addEventListener("token_update", (e: MessageEvent) => {
          handleTypedEvent("token_update", e);
        });

        eventSource.addEventListener("pipeline_complete", (e: MessageEvent) => {
          handleTypedEvent("pipeline_complete", e);
        });

        eventSource.addEventListener("warning", (e: MessageEvent) => {
          handleTypedEvent("warning", e);
        });

        eventSource.addEventListener("pipeline_error", (e: MessageEvent) => {
          handleTypedEvent("pipeline_error", e);
        });

        eventSource.addEventListener("error", (e: MessageEvent) => {
          console.error("SSE Error event:", e.data);
        });

        // Connection open
        eventSource.onopen = () => {
          setIsStreaming(true);
          setError(null);
          reconnectAttemptsRef.current = 0;
        };

        // Connection error
        eventSource.onerror = (e) => {
          console.error("SSE Connection error:", e);
          setError("SSE connection error");

          if (reconnectAttemptsRef.current < reconnectionAttempts) {
            reconnectAttemptsRef.current++;
            reconnectTimeoutRef.current = setTimeout(() => {
              startStream(url);
            }, reconnectionDelay * reconnectAttemptsRef.current);
          }

          setIsStreaming(false);
        };
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to start SSE connection",
        );
        setIsStreaming(false);
      }
    },
    [
      buildURL,
      reconnectionAttempts,
      reconnectionDelay,
      queryParams,
      processEvent,
    ],
  );

  /**
   * Handle typed events
   */
  const handleTypedEvent = useCallback(
    (type: string, e: MessageEvent) => {
      try {
        const eventWithTimestamp = {
          ...JSON.parse(e.data),
          timestamp: new Date().toISOString(),
        } as PipelineEvent;
        setEvents((prev) => [...prev, eventWithTimestamp]);
        processEvent(eventWithTimestamp);
      } catch (err) {
        console.error("Error processing typed event:", err);
      }
    },
    [processEvent],
  );

  /**
   * Stop SSE connection
   */
  const stopStream = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
      traceIdRef.current = null;
    }

    setIsStreaming(false);
  }, []);

  /**
   * Clear all events
   */
  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  /**
   * Get events by type
   */
  const getEventsByType = useCallback(
    (type: PipelineEvent["type"]) => {
      return events.filter((e) => e.type === type);
    },
    [events],
  );

  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  return {
    events,
    isStreaming,
    error,
    pipelineState,
    startStream,
    stopStream,
    clearEvents,
    getEventsByType,
  };
}

/**
 * Interface for PipelineStageInfo (needed for type annotation)
 */
interface StageInfo {
  id: PipelineStageId;
  name: string;
  started: boolean;
  completed: boolean;
  failed?: boolean;
  progress?: number;
  warnings?: string[];
  assumptions?: any[];
  durationMs?: number;
  fromCache?: boolean;
  error?: string;
  tokens?: {
    input: number;
    output: number;
  };
}

/**
 * Hook for managing pipeline stage state
 */
export function usePipelineStage(stageId: PipelineStageId) {
  const [stage, setStage] = useState<StageInfo | undefined>(undefined);

  useEffect(() => {
    // This would typically use the pipelineStore
    // For now, just return the stage if it exists
  }, [stageId]);

  return {
    stage,
    setStage,
  };
}
