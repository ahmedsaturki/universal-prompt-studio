/**
 * @prompt-studio/pipeline - Pipeline orchestration
 */

export * from "./types.js";
export * from "./pipeline.js";

// The single compile contract every surface wraps
export type {
  CompilePromptOptions,
  CompilePromptResult,
  UnderstandPromptResult,
  ImprovePromptResult,
  RefineIRResult,
  RefineStageResult,
  AnswerIRResult,
} from "./compile-contract.js";
export {
  compilePrompt,
  understandPrompt,
  improvePrompt,
  refineIR,
  answerIR,
  questionsForIR,
  exportForHarness,
  explainPrompt,
} from "./compile-contract.js";

// Bilingual signal extraction
export type { ArabicSignals, ArabicConstraint } from "./lang/ar.js";
export {
  containsArabic,
  detectInputLanguage,
  extractArabicSignals,
} from "./lang/ar.js";

// Export stage handlers
export { understandStage } from "./stages/understand.js";
export { premiseAuditStage } from "./stages/premise_audit.js";
export { gapResolutionStage } from "./stages/gap_resolution.js";
export { compileStage } from "./stages/compile.js";
export { critiqueStage } from "./stages/critique.js";
export { reviseStage } from "./stages/revise.js";

// Export pass-through stages for testing
export { targetPlanningStage } from "./pipeline.js";

// Re-export core types
export type {
  PromptIR,
  StageInput,
  StageOutput,
  CritiqueResult,
  ModelProviderAdapter,
} from "@prompt-studio/core";
