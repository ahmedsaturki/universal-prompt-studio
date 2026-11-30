/**
 * Phase 6 Pipeline Store
 * Zustand store for pipeline execution state
 */

import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import type {
  PipelineRunState,
  PipelineStageInfo,
  PipelineStageId,
  PipelineEvent,
} from "../types/pipeline.js";
import type { PromptIR } from "@prompt-studio/core";

interface PipelineState {
  currentRun: PipelineRunState | null;
  activeTraces: Record<string, PipelineRunState>;
  history: PipelineRunState[];
  globalState: GlobalPipelineState;
}

interface GlobalPipelineState {
  isAnyPipelineRunning: boolean;
  totalTokensUsed: number;
  activePipelineCount: number;
}

interface PipelineActions {
  // Initialize a new pipeline run
  startPipeline: (
    traceId: string,
    config: {
      mode: "quick" | "guided";
      inputLanguage: string;
      outputLanguage: string;
      promptId: string;
    },
  ) => void;

  // Update pipeline state
  updatePipeline: (traceId: string, updates: Partial<PipelineRunState>) => void;

  // Process SSE events
  processEvent: (event: PipelineEvent) => void;

  // Complete pipeline
  completePipeline: (
    traceId: string,
    result: {
      ir: PromptIR;
      verdict: "pass" | "revise" | "fail";
      stages: PipelineStageInfo[];
      tokensUsed: { input: number; output: number; total: number };
    },
  ) => void;

  // Cancel pipeline
  cancelPipeline: (traceId: string) => void;

  // Reset specific pipeline
  resetPipeline: (traceId: string) => void;

  // Clear all history
  clearHistory: () => void;

  // Get current active pipeline
  getCurrentPipeline: () => PipelineRunState | null;

  // Get history
  getHistory: (limit?: number) => PipelineRunState[];
}

// Create the store with devtools and persistence
export const usePipelineStore = create<PipelineState & PipelineActions>()(
  devtools(
    persist(
      immer((set, get) => ({
        // Initial state
        currentRun: null,
        activeTraces: {},
        history: [],
        globalState: {
          isAnyPipelineRunning: false,
          totalTokensUsed: 0,
          activePipelineCount: 0,
        },

        /**
         * Start a new pipeline run
         */
        startPipeline: (traceId: string, config) => {
          const newState: PipelineRunState = {
            traceId,
            mode: config.mode,
            inputLanguage: config.inputLanguage,
            outputLanguage: config.outputLanguage,
            stages: [],
            tokensUsed: { input: 0, output: 0, total: 0 },
            isRunning: true,
            isCompleted: false,
            startTime: new Date().toISOString(),
            promptId: config.promptId,
          };

          set((state) => {
            state.activeTraces[traceId] = newState;
            state.currentRun = newState;
            state.history = [...state.history.slice(-49), newState].map(
              (s) => ({ ...s }),
            );
            state.globalState.isAnyPipelineRunning = true;
            state.globalState.activePipelineCount =
              Object.keys(state.activeTraces).length + 1;
          });
        },

        /**
         * Update pipeline state
         */
        updatePipeline: (traceId: string, updates) => {
          set((state) => {
            const run = state.activeTraces[traceId];
            if (run) {
              const updated = { ...run, ...updates };

              // Update global state if tokens changed
              if (updates.tokensUsed) {
                state.globalState.totalTokensUsed =
                  state.globalState.totalTokensUsed -
                  (run.tokensUsed?.total || 0) +
                  (updated.tokensUsed?.total || 0);
              }

              state.activeTraces[traceId] = updated;
              state.currentRun = updated;
            }
          });
        },

        /**
         * Process SSE events
         */
        processEvent: (event: PipelineEvent) => {
          const traceId = event.traceId;
          const currentState = get().activeTraces[traceId];
          if (!currentState) return;

          switch (event.type) {
            case "pipeline_start":
              get().updatePipeline(traceId, {
                mode: event.data.mode,
                inputLanguage: event.data.inputLanguage,
                outputLanguage: event.data.outputLanguage,
              });
              break;

            case "stage_progress":
              get().updatePipeline(traceId, {
                currentStage: event.data.stageId,
                stages: currentState.stages?.map((s: PipelineStageInfo) =>
                  s.id === event.data.stageId
                    ? { ...s, progress: event.data.percent, started: true }
                    : s,
                ),
                tokensUsed: event.data.tokensUsed
                  ? {
                      input:
                        currentState.tokensUsed?.input ||
                        0 + (event.data.tokensUsed.input || 0),
                      output:
                        currentState.tokensUsed?.output ||
                        0 + (event.data.tokensUsed.output || 0),
                      total: 0, // Will be calculated on complete
                    }
                  : currentState.tokensUsed,
              });
              break;

            case "stage_complete":
              const stageItem: PipelineStageInfo = {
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

              // Add stage to array if not present
              get().updatePipeline(traceId, {
                stages: [...(currentState.stages || []), stageItem],
              });
              break;

            case "pipeline_complete":
              get().completePipeline(traceId, {
                ir: event.data.ir,
                verdict: event.data.verdict,
                stages: event.data.stages || currentState.stages || [],
                tokensUsed: event.data.tokens || {
                  input: 0,
                  output: 0,
                  total: 0,
                },
              });
              break;

            case "pipeline_error":
              get().updatePipeline(traceId, {
                isRunning: false,
                isCompleted: true,
                error: event.data.message,
              });
              break;

            case "warning":
              get().updatePipeline(traceId, {
                stages: currentState.stages?.map((s: PipelineStageInfo) =>
                  s.id === event.data.stageId
                    ? {
                        ...s,
                        warnings: [...(s.warnings || []), event.data.message],
                      }
                    : s,
                ),
              });
              break;

            default:
              break;
          }
        },

        /**
         * Complete pipeline run
         */
        completePipeline: (traceId, result) => {
          const finalState: Partial<PipelineRunState> = {
            isRunning: false,
            isCompleted: true,
            verdict: result.verdict,
            ir: result.ir,
            stages: result.stages,
            tokensUsed: result.tokensUsed,
            durationMs: 0, // Calculate from start/end
            endTime: new Date().toISOString(),
          };

          set((state) => {
            const run = state.activeTraces[traceId];
            if (run?.startTime) {
              finalState.durationMs =
                new Date(finalState.endTime!).getTime() -
                new Date(run.startTime).getTime();
            }

            state.activeTraces[traceId] = {
              ...run,
              ...finalState,
            } as PipelineRunState;
            state.currentRun = state.activeTraces[traceId];

            // Update global state
            const remainingTraces = Object.entries(state.activeTraces).filter(
              ([id]) => id !== traceId,
            );
            state.globalState.isAnyPipelineRunning = remainingTraces.length > 0;
            state.globalState.activePipelineCount = remainingTraces.length;
          });
        },

        /**
         * Cancel pipeline
         */
        cancelPipeline: (traceId) => {
          set((state) => {
            const run = state.activeTraces[traceId];
            if (run) {
              run.isRunning = false;
              run.isCompleted = true;
              run.error = "Cancelled by user";
              state.currentRun = run;
            }
            delete state.activeTraces[traceId];

            state.globalState.activePipelineCount = Object.keys(
              state.activeTraces,
            ).length;
            state.globalState.isAnyPipelineRunning =
              state.globalState.activePipelineCount > 0;
          });
        },

        /**
         * Reset specific pipeline
         */
        resetPipeline: (traceId) => {
          set((state) => {
            delete state.activeTraces[traceId];
            state.currentRun = null;
            state.globalState.activePipelineCount = Object.keys(
              state.activeTraces,
            ).length;
            state.globalState.isAnyPipelineRunning =
              state.globalState.activePipelineCount > 0;
          });
        },

        /**
         * Clear history
         */
        clearHistory: () => {
          set((state) => {
            state.history = [];
          });
        },

        /**
         * Get current active pipeline
         */
        getCurrentPipeline: () => {
          return get().currentRun;
        },

        /**
         * Get history
         */
        getHistory: (limit = 100) => {
          const history = get().history;
          return limit ? history.slice(-limit) : history;
        },
      })),
      { name: "pipeline-storage" },
    ),
  ),
);
