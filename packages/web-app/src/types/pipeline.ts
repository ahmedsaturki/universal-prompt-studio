/**
 * Phase 6 Pipeline Types
 * SSE streaming and real-time pipeline execution types
 */

import type { PromptIR, Assumption } from "@prompt-studio/core";

// ============================================================================
// Stage Identifiers (Extended from pipeline package)
// ============================================================================

export const PIPELINE_STAGES = {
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

export type PipelineStageId =
  (typeof PIPELINE_STAGES)[keyof typeof PIPELINE_STAGES];

// Stage display names for UI
export const STAGE_LABELS: Record<PipelineStageId, string> = {
  [PIPELINE_STAGES.INGEST]: "Ingest",
  [PIPELINE_STAGES.NORMALIZE]: "Normalize",
  [PIPELINE_STAGES.UNDERSTAND]: "Understand",
  [PIPELINE_STAGES.PREMISE_AUDIT]: "Premise Audit",
  [PIPELINE_STAGES.GAP_RESOLUTION]: "Gap Resolution",
  [PIPELINE_STAGES.TARGET_PLANNING]: "Target Planning",
  [PIPELINE_STAGES.COMPILE]: "Compile",
  [PIPELINE_STAGES.CRITIQUE]: "Critique",
  [PIPELINE_STAGES.REVISE]: "Revise",
  [PIPELINE_STAGES.PACKAGE]: "Package",
};

// ============================================================================
// Stage Info for UI Display
// ============================================================================

export interface PipelineStageInfo {
  /** Stage ID */
  id: PipelineStageId;
  /** Display name */
  name: string;
  /** Whether stage has started */
  started: boolean;
  /** Whether stage has completed */
  completed: boolean;
  /** Whether stage failed */
  failed?: boolean;
  /** Whether stage used cache */
  fromCache?: boolean;
  /** Duration in milliseconds */
  durationMs?: number;
  /** Progress percentage (0-100) */
  progress?: number;
  /** Warnings from this stage */
  warnings?: string[];
  /** Assumptions made by this stage */
  assumptions?: Assumption[];
  /** Error message if failed */
  error?: string;
  /** Tokens used by this stage */
  tokens?: {
    input: number;
    output: number;
  };
}

// ============================================================================
// Pipeline Progress Events (SSE) - Consistent data structure
// ============================================================================

export type PipelineEvent =
  | PipelineStartEvent
  | StageProgressEvent
  | StageCompleteEvent
  | TokenUpdateEvent
  | PipelineCompleteEvent
  | PipelineErrorEvent
  | WarningEvent;

export interface PipelineStartEvent {
  type: "pipeline_start";
  traceId: string;
  timestamp: string;
  data: {
    mode: "quick" | "guided";
    inputLanguage: string;
    outputLanguage: string;
  };
}

export interface StageProgressEvent {
  type: "stage_progress";
  traceId: string;
  timestamp: string;
  data: {
    stageId: PipelineStageId;
    percent: number;
    message?: string;
    tokensUsed?: { input: number; output: number };
  };
}

export interface StageCompleteEvent {
  type: "stage_complete";
  traceId: string;
  timestamp: string;
  data: {
    stageId: PipelineStageId;
    success: boolean;
    durationMs: number;
    warnings?: string[];
    assumptions?: Assumption[];
    fromCache?: boolean;
  };
}

export interface TokenUpdateEvent {
  type: "token_update";
  traceId: string;
  timestamp: string;
  data: {
    tokens: {
      input: number;
      output: number;
      total: number;
    };
  };
}

export interface PipelineCompleteEvent {
  type: "pipeline_complete";
  traceId: string;
  timestamp: string;
  data: {
    verdict: "pass" | "revise" | "fail";
    ir: PromptIR;
    overallScore?: number;
    totalTokens: number;
    totalDurationMs: number;
    stages?: PipelineStageInfo[];
    tokens?: { input: number; output: number; total: number };
    warnings?: string[];
    assumptions?: Assumption[];
    fromCache?: boolean;
  };
}

export interface PipelineErrorEvent {
  type: "pipeline_error";
  traceId: string;
  timestamp: string;
  data: {
    message: string;
    stageId?: PipelineStageId;
  };
}

export interface WarningEvent {
  type: "warning";
  traceId: string;
  timestamp: string;
  data: {
    stageId: PipelineStageId;
    message: string;
  };
}

// ============================================================================
// Pipeline Progress Event (for internal use)
// ============================================================================

export interface PipelineProgressEvent {
  type: "stage_progress" | "stage_complete" | "token_update";
  traceId: string;
  timestamp: string;
  stageId?: PipelineStageId;
  percent?: number;
  success?: boolean;
  durationMs?: number;
  tokens?: {
    input: number;
    output: number;
  };
}

// ============================================================================
// Pipeline Run State
// ============================================================================

export interface PipelineRunState {
  traceId: string;
  promptId?: string;
  mode: "quick" | "guided";
  inputLanguage: string;
  outputLanguage: string;
  currentStage?: PipelineStageId;
  stages: PipelineStageInfo[];
  tokensUsed: {
    input: number;
    output: number;
    total: number;
  };
  isRunning: boolean;
  isCompleted: boolean;
  error?: string;
  startTime?: string;
  endTime?: string;
  durationMs?: number;
  verdict?: "pass" | "revise" | "fail";
  ir?: PromptIR;
}

// ============================================================================
// API Request/Response Types
// ============================================================================

export interface CompileSSERequest {
  content: string;
  mode?: "quick" | "guided";
  language: string;
  outputLanguage?: string;
  targetId?: string;
  costBudget?: number;
  instructionId?: string;
  context?: Record<string, unknown>;
}

export interface CompileStreamResponse {
  traceId: string;
  stages: PipelineStageInfo[];
  tokensUsed: { input: number; output: number; total: number };
  verdict: "pass" | "revise" | "fail";
  ir: PromptIR;
}

// ============================================================================
// Pipeline Metrics
// ============================================================================

export interface PipelineMetrics {
  totalDurations: Record<PipelineStageId, number>;
  totalTokens: { input: number; output: number; total: number };
  cacheHits: number;
  cacheMisses: number;
  warnings: string[];
  errors: string[];
}

// ============================================================================
// Compile Result Type
// ============================================================================

export interface CompileResult {
  /** Internal representation ID */
  id: string;
  /** Internal representation object */
  ir: Record<string, unknown>;
  /** Original prompt content */
  prompt: string;
  /** Additional description */
  description?: string;
  /** Verdict from compilation */
  verdict?: "pass" | "revise" | "fail";
  /** Scores if evaluated */
  scores?: Record<string, number>;
  /** Assumptions made during compilation */
  assumptions?: Array<{
    type: "default" | "inferred";
    description: string;
    confidence: number;
  }>;
}
