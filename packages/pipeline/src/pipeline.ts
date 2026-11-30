/**
 * Pipeline Runner
 *
 * Orchestrates the execution of stages over a Prompt IR.
 */

import type {
  PromptIR,
  StageInput,
  StageOutput,
  CritiqueResult,
  ModelProviderAdapter,
} from "@prompt-studio/core";
import type {
  StageId,
  StageResult,
  PipelineContext,
  PipelineConfig,
  BlockingQuestion,
  PipelineProgressListener,
  PipelineProgressEvent,
} from "./types.js";
import { STAGES } from "./types.js";
import { understandStage } from "./stages/understand.js";
import { premiseAuditStage } from "./stages/premise_audit.js";
import { gapResolutionStage } from "./stages/gap_resolution.js";
import { compileStage } from "./stages/compile.js";
import { critiqueStage } from "./stages/critique.js";
import { reviseStage } from "./stages/revise.js";

// ============================================================================
// Missing Stage Handlers (Pass-through)
// ============================================================================

/**
 * Ingest Stage - Pass-through, normalizes raw input into IR
 */
const ingestStage: StageRegistryItem["handler"] = {
  id: STAGES.INGEST,
  run: async (input: StageInput<PromptIR>): Promise<StageOutput<PromptIR>> => ({
    ir: input.ir,
    warnings: [],
    assumptions: [],
  }),
  cacheKey: (ir: PromptIR) => `ingest_${ir.id}`,
  cacheable: true,
};

/**
 * Normalize Stage - Pass-through, normalizes IR fields
 */
const normalizeStage: StageRegistryItem["handler"] = {
  id: STAGES.NORMALIZE,
  run: async (input: StageInput<PromptIR>): Promise<StageOutput<PromptIR>> => ({
    ir: input.ir,
    warnings: [],
    assumptions: [],
  }),
  cacheKey: (ir: PromptIR) => `normalize_${ir.id}`,
  cacheable: true,
};

/**
 * Target Planning Stage - Pass-through, selects optimal target
 */
export const targetPlanningStage: StageRegistryItem["handler"] = {
  id: STAGES.TARGET_PLANNING,
  run: async (input: StageInput<PromptIR>): Promise<StageOutput<PromptIR>> => ({
    ir: input.ir,
    warnings: [],
    assumptions: [],
  }),
  cacheKey: (ir: PromptIR) => `target_planning_${ir.id}`,
  cacheable: true,
};

/**
 * Package Stage - Pass-through, final packaging
 */
export const packageStage: StageRegistryItem["handler"] = {
  id: STAGES.PACKAGE,
  run: async (input: StageInput<PromptIR>): Promise<StageOutput<PromptIR>> => ({
    ir: input.ir,
    warnings: [],
    assumptions: [],
  }),
  cacheKey: (ir: PromptIR) => `package_${ir.id}`,
  cacheable: true,
};

// ============================================================================
// Stage Registry
// ============================================================================

interface StageRegistryItem {
  handler: {
    id: StageId;
    run: (
      input: StageInput<PromptIR>,
      context: PipelineContext,
    ) => Promise<StageOutput<PromptIR>>;
    cacheKey: (ir: PromptIR) => string;
    cacheable: boolean;
    timeoutMs?: number;
  };
  enabled: boolean;
}

const stageRegistry = new Map<StageId, StageRegistryItem>();

/**
 * Register a stage handler
 */
export function registerStage(
  id: StageId,
  handler: StageRegistryItem["handler"],
  enabled = true,
): void {
  stageRegistry.set(id, { handler, enabled });
}

/**
 * Get all registered stages in order
 */
export function getPipelineStages(): StageId[] {
  return Object.values(STAGES);
}

/**
 * Get a specific stage
 */
export function getStage(id: StageId): StageRegistryItem | undefined {
  return stageRegistry.get(id);
}

// ============================================================================
// Pipeline Runner
// ============================================================================

export class PipelineRunner {
  private adapter: ModelProviderAdapter;
  private cache?: Map<string, StageOutput<PromptIR>>;
  private config: PipelineConfig;
  private onEvent?: PipelineProgressListener;

  constructor(
    adapter: ModelProviderAdapter,
    config: PipelineConfig,
    cache?: Map<string, StageOutput<PromptIR>>,
    onEvent?: PipelineProgressListener,
  ) {
    this.adapter = adapter;
    this.config = config;
    this.cache = cache;
    this.onEvent = onEvent;
  }

  /**
   * Emit a progress event to the configured listener (SSE bridge).
   */
  private emit(event: Omit<PipelineProgressEvent, "timestamp">): void {
    if (!this.onEvent) return;
    try {
      this.onEvent({
        ...event,
        timestamp: new Date().toISOString(),
      } as PipelineProgressEvent);
    } catch (err) {
      console.error("Pipeline progress listener threw:", err);
    }
  }

  /**
   * Run the full pipeline
   */
  async run(
    ir: PromptIR,
    context: PipelineContext,
  ): Promise<{
    ir: PromptIR;
    results: StageResult[];
    critique?: CritiqueResult;
    traceId: string;
  }> {
    const results: StageResult[] = [];
    let currentIR = { ...ir };

    const stages = getPipelineStages();
    const totalStages = stages.length;

    for (let stageIndex = 0; stageIndex < stages.length; stageIndex++) {
      const stageId = stages[stageIndex];

      // Emit stage start event
      this.emit({
        type: "stage_start",
        traceId: context.traceId,
        stage: stageId,
        stageIndex,
        totalStages,
        progress: Math.round((stageIndex / totalStages) * 100),
        message: `Starting stage: ${stageId}`,
      });

      const stageItem = getStage(stageId);
      if (!stageItem || !stageItem.enabled) {
        results.push({
          stage: stageId,
          success: false,
          error: `Stage ${stageId} not registered or disabled`,
          durationMs: 0,
        });
        this.emit({
          type: "error",
          traceId: context.traceId,
          stage: stageId,
          stageIndex,
          totalStages,
          error: `Stage ${stageId} not registered or disabled`,
          message: `Stage ${stageId} not registered or disabled`,
        });
        continue;
      }

      const startTime = Date.now();

      try {
        // Check cache
        const cacheKey = stageItem.handler.cacheKey(currentIR);
        let stageOutput: StageOutput<PromptIR>;

        if (
          this.config.useCache &&
          stageItem.handler.cacheable &&
          this.cache?.has(cacheKey)
        ) {
          stageOutput = this.cache.get(cacheKey)!;
          results.push({
            stage: stageId,
            success: true,
            durationMs: Date.now() - startTime,
            fromCache: true,
          });
        } else {
          const input: StageInput<PromptIR> = {
            ir: currentIR,
            traceId: context.traceId,
          };

          stageOutput = await this.withTimeout(
            stageItem.handler.run(input, {
              ...context,
              adapter: this.adapter,
              modelRouting: this.config.modelRouting,
            }),
            stageItem.handler.timeoutMs ?? this.config.stageTimeoutMs,
          );

          // Cache result
          if (this.config.useCache && stageItem.handler.cacheable) {
            this.cache?.set(cacheKey, stageOutput);
          }

          results.push({
            stage: stageId,
            success: true,
            durationMs: Date.now() - startTime,
            fromCache: false,
            warnings: stageOutput.warnings,
            assumptions: stageOutput.assumptions,
          });
        }

        currentIR = stageOutput.ir;

        // Emit stage complete event
        this.emit({
          type: "stage_complete",
          traceId: context.traceId,
          stage: stageId,
          stageIndex,
          totalStages,
          progress: Math.round(((stageIndex + 1) / totalStages) * 100),
          message: `Completed stage: ${stageId}`,
          result: {
            success: true,
            durationMs: Date.now() - startTime,
          },
        });

        // Early exit on critical failures
        if (stageId === STAGES.CRITIQUE) {
          const critique = stageOutput as unknown as CritiqueResult;
          if (critique?.verdict === "fail") {
            break;
          }
        }
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        results.push({
          stage: stageId,
          success: false,
          error: errMsg,
          durationMs: Date.now() - startTime,
        });

        this.emit({
          type: "error",
          traceId: context.traceId,
          stage: stageId,
          stageIndex,
          totalStages,
          error: errMsg,
          message: `Stage failed: ${stageId}`,
        });

        // Return partial result on failure
        break;
      }
    }

    // Emit completion event with result
    this.emit({
      type: "done",
      traceId: context.traceId,
      progress: 100,
      message: "Pipeline complete",
      result: {
        ir: currentIR,
        results,
        traceId: context.traceId,
      },
    });

    return {
      ir: currentIR,
      results,
      traceId: context.traceId,
    };
  }

  /**
   * Run with timeout
   */
  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
  ): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`Operation timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeout]);
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    }
  }

  /**
   * Run refinement cycle
   */
  async refine(
    ir: PromptIR,
    feedback: string,
    context: PipelineContext,
  ): Promise<{ ir: PromptIR; results: StageResult[] }> {
    // Mark this as a refinement
    const refinementContext = {
      ...context,
      overrides: {
        ...context.overrides,
        isRefinement: true,
        feedback,
        refineCycle: (context.overrides?.refineCycle as number | undefined)
          ? ((context.overrides as Record<string, unknown>)
              .refineCycle as number) + 1
          : 1,
      },
    };

    return this.run(ir, refinementContext);
  }
}

// ============================================================================
// Stage Registration
// ============================================================================

/**
 * Register all default stage handlers
 */
export function registerDefaultStages(): void {
  registerStage(STAGES.INGEST, ingestStage, true);
  registerStage(STAGES.NORMALIZE, normalizeStage, true);
  registerStage("understand", understandStage, true);
  registerStage("premise_audit", premiseAuditStage, true);
  registerStage("gap_resolution", gapResolutionStage, true);
  registerStage(STAGES.TARGET_PLANNING, targetPlanningStage, true);
  registerStage("compile", compileStage, true);
  registerStage("critique", critiqueStage, true);
  registerStage("revise", reviseStage, true);
  registerStage(STAGES.PACKAGE, packageStage, true);
}

/**
 * Initialize the pipeline with default stages
 */
export function initializePipeline(): void {
  registerDefaultStages();
}

// Auto-register stages when this module is imported
initializePipeline();

// ============================================================================
// Stage Utilities
// ============================================================================

/**
 * Generate tracing ID
 */
export function generateTraceId(): string {
  return `trace_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Create initial pipeline context
 */
export function createPipelineContext(options: {
  mode?: "quick" | "guided";
  inputLanguage: string;
  outputLanguage?: string;
  costBudget?: number;
  adapter?: ModelProviderAdapter;
}): PipelineContext {
  return {
    traceId: generateTraceId(),
    inputLanguage: options.inputLanguage,
    outputLanguage: options.outputLanguage ?? options.inputLanguage,
    mode: options.mode ?? "quick",
    blockingQuestions: [],
    overrides: {},
    costBudget: options.costBudget,
    tokensUsed: { input: 0, output: 0 },
    adapter: options.adapter,
  };
}
