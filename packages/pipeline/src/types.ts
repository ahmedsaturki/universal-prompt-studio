/**
 * Pipeline Types
 *
 * Stage contracts and pipeline orchestration types.
 */

import type {
  PromptIR,
  StageInput,
  StageOutput,
  Assumption,
  ModelProviderAdapter,
} from "@prompt-studio/core";
import type { ModelRoute } from "@prompt-studio/core";

// ============================================================================
// Stage Identifiers
// ============================================================================

export const STAGES = {
  INGEST: "ingest",
  NORMALIZE: "normalize",
  UNDERSTAND: "understand",
  PREMISE_AUDIT: "premise_audit",
  GAP_RESOLUTION: "gap_resolution",
  TARGET_PLANNING: "target_planning",
  COMPILE: "compile",
  CRITIQUE: "critique",
  REVISE: "revise",
  PACKAGE: "package",
} as const;

export type StageId = (typeof STAGES)[keyof typeof STAGES];

// ============================================================================
// Stage Result
// ============================================================================

export interface StageResult {
  /** Stage ID */
  stage: StageId;

  /** Whether stage succeeded */
  success: boolean;

  /** Error message if failed */
  error?: string;

  /** Warnings from this stage */
  warnings?: string[];

  /** Assumptions made by this stage */
  assumptions?: Assumption[];

  /** Processing time in ms */
  durationMs: number;

  /** Whether result came from cache */
  fromCache?: boolean;
}

// ============================================================================
// Pipeline Context
// ============================================================================

export interface PipelineContext {
  /** Unique trace ID for this pipeline run */
  traceId: string;

  /** Input language detected */
  inputLanguage: string;

  /** Output language (may differ from input) */
  outputLanguage: string;

  /** Mode: 'quick' or 'guided' */
  mode: "quick" | "guided";

  /** Blocking questions asked in guided mode */
  blockingQuestions: BlockingQuestion[];

  /** User-provided overrides */
  overrides: Record<string, unknown>;

  /** Cost budget in cents */
  costBudget?: number;

  /** Total tokens used so far */
  tokensUsed?: {
    input: number;
    output: number;
  };

  /** Raw input text (for evaluation/testing) */
  rawInput?: string;

  /** Model provider adapter for LLM-backed stages */
  adapter?: ModelProviderAdapter;

  /** Model routing configuration for LLM-backed stages */
  modelRouting?: ModelRoutingConfig;
}

export interface BlockingQuestion {
  /** Question ID */
  id: string;

  /** Question text */
  question: string;

  /** Is there a default value? */
  hasDefault: boolean;

  /** Default value if available */
  defaultValue?: string;

  /** User's response (if provided) */
  response?: string;
}

// ============================================================================
// Stage Handler Type
// ============================================================================

export interface StageHandler<
  Input extends PromptIR = PromptIR,
  Output extends PromptIR = PromptIR,
> {
  /** Stage ID */
  id: StageId;

  /** Run this stage */
  run(
    input: StageInput<Input>,
    context: PipelineContext,
  ): Promise<StageOutput<Output>>;

  /** Cache key for this stage */
  cacheKey(ir: PromptIR): string;

  /** Whether this stage can be cached */
  cacheable: boolean;

  /** Maximum timeout in ms */
  timeoutMs?: number;
}

// ============================================================================
// Pipeline Configuration
// ============================================================================

export interface PipelineConfig {
  /** Maximum auto-refinement cycles */
  maxRefinementCycles: number;

  /** Cost budget per compile in cents */
  costBudgetCents?: number;

  /** Whether to use cache */
  useCache: boolean;

  /** Timeout per stage in ms */
  stageTimeoutMs: number;

  /** Languages to detect */
  supportedLanguages: string[];

  /** Model routing configuration */
  modelRouting?: ModelRoutingConfig;
}

export interface ModelRoutingConfig {
  /** Which model for understanding stage */
  understand: ModelRoute;

  /** Which model for compilation stage */
  compile: ModelRoute;

  /** Which model for critique stage */
  critique: ModelRoute;

  /** Which model for refinement stage */
  refine: ModelRoute;
}

// ============================================================================
// Critiqueable Content
// ============================================================================

export interface CritiquableContent {
  /** The content to critique */
  content: string;

  /** Target the content is for */
  targetId: string;

  /** Intent ledger for context */
  intent: Record<string, unknown>;

  /** Language of content */
  language: string;
}

// ============================================================================
// Pipeline Progress Events (SSE bridge)
// ============================================================================

/**
 * Emitted by the pipeline runner as stages execute.
 *
 * The pipeline package intentionally does NOT depend on the API package, so
 * this is a framework-agnostic event contract. The API layer (or any consumer)
 * wires these up to its SSE/webhook transport by providing an `onEvent` callback.
 */
export type PipelineProgressEventType =
  | "stage_start"
  | "stage_progress"
  | "stage_complete"
  | "compilation"
  | "error"
  | "done";

/**
 * Payload describing a single pipeline progress event.
 */
export interface PipelineProgressEvent {
  /** Event type */
  type: PipelineProgressEventType;
  /** Trace ID for the run */
  traceId: string;
  /** Stage being processed */
  stage?: StageId;
  /** Zero-based index of the stage */
  stageIndex?: number;
  /** Total number of stages in the run */
  totalStages?: number;
  /** Progress 0-100 */
  progress?: number;
  /** Human-readable progress message */
  message?: string;
  /** Error message (for 'error' events) */
  error?: string;
  /** Optional payload carried by the event */
  result?: unknown;
  /** ISO-8601 timestamp */
  timestamp: string;
}

/**
 * Optional callback invoked by the pipeline runner as stages progress.
 */
export type PipelineProgressListener = (event: PipelineProgressEvent) => void;

// ============================================================================
// Cache Utilities
// ============================================================================

/**
 * Creates a cache key for a stage execution
 */
export function createCacheKey(
  stageId: StageId,
  ir: PromptIR,
  language: string,
): string {
  const contentHash = ir.sourceHash;
  const targetHash = ir.target.id;
  return `${stageId}:${contentHash}:${targetHash}:${language}`;
}
