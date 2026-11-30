/**
 * Phase 6 - Type Exports
 * Centralized type exports for all Phase 6 features
 */

// Re-export core types from @prompt-studio/core for web-app use
export type { PromptIR, Assumption } from "@prompt-studio/core";

// ============================================================================
// Pipeline types (types and values)
// ============================================================================

export type {
  PipelineStageId,
  PipelineStageInfo,
  PipelineEvent,
  PipelineProgressEvent,
  PipelineStartEvent,
  StageProgressEvent,
  StageCompleteEvent,
  TokenUpdateEvent,
  PipelineCompleteEvent,
  PipelineErrorEvent,
  WarningEvent,
  PipelineRunState,
  CompileSSERequest,
  CompileStreamResponse,
} from "./pipeline";

export { PIPELINE_STAGES, STAGE_LABELS } from "./pipeline";

// ============================================================================
// Rate limit types
// ============================================================================

export type {
  RateLimitStatus,
  RateLimitInfo,
  RateLimitEntry,
  RateLimitWarning,
  RateLimitLevel,
  RateLimitQuota,
  QuotaUsage,
  RateLimitHeaders,
} from "./rateLimit";

// ============================================================================
// Test bench types - all types that exist in testBench.ts
// ============================================================================

export type {
  TestVariant,
  TestVariantCreate,
  TestVariantUpdate,
  TestResult,
  CritiqueResultDetails,
  Issue,
  TestBench,
  TestBenchConfig,
  TestBenchCreate,
  TestBenchUpdate,
  TestRunRequest,
  TestRunResponse,
  TestRunProgress,
  BatchTestOptions,
  BatchTestResult,
  VersionComparison,
  TestComparisonDiff,
  TestBenchMetrics,
  LibraryTestCase,
  TestBenchmarkSession,
} from "./testBench";

// ============================================================================
// Export format types (types and values)
// ============================================================================

export type {
  ExportFormat,
  ExportFormatInfo,
  ExportRequest,
  ExportSection,
  ExportResponse,
  ExportVariables,
  TemplateVariableName,
  CustomTemplate,
  TemplateRenderResult,
  ExportHistory,
  ExportDialogState,
  CaptureInput,
} from "./export";

export { EXPORT_FORMATS } from "./export";
