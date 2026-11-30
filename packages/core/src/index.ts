/**
 * @prompt-studio/core - IR Schema and Types
 *
 * The canonical document for all Prompt Studio operations.
 */

// Core types from ir.ts
export type {
  PromptIR,
  Intent,
  Constraint,
  Preference,
  Gap,
  Contradiction,
  TargetReference,
  TargetDefinition,
  TargetConstraints,
  ModelRoute,
  ModelTier,
  ProvenanceLink,
  StageInput,
  StageOutput,
  Assumption,
  CritiqueResult,
  Issue,
  DeterministicCheckResult,
  RedactionReport,
  ModelProviderAdapter,
  RubricDimension,
  DeterministicCheck,
} from "./ir.js";

// Schema version and exports from ir.ts
export {
  IR_SCHEMA_VERSION,
  MVP_TARGETS,
  RUBRIC_DIMENSIONS,
  DETERMINISTIC_CHECKS,
} from "./ir.js";

// Validation utilities
export { validatePromptIR, createPromptIR } from "./validation.js";

// Target definitions helper functions
export { getAllTargets, getTarget, listTargetIds } from "./targets/index.js";

// Rubric definition
export {
  DEFAULT_RUBRIC,
  SCORE_THRESHOLDS,
  RUBRIC_MAX_SCORE,
  getVerdict,
  calculateAverageScore,
  needsImprovement,
} from "./rubric.js";

// Deterministic checks
export {
  DEFAULT_DETERMINISTIC_CHECKS,
  runDeterministicChecks,
  hasCriticalError,
  getWarnings,
} from "./checks.js";

// Redaction utilities
export {
  redactSecrets,
  getRedactionSummary,
  type Redaction,
  type RedactionResult,
} from "./redaction.js";

// Phase 6: Decomposition tool
export {
  Decomposition,
  decomposePrompt,
  TWO_STEP_CHAIN_TARGET,
} from "./decomposition.js";

// Export renderers (Phase 4)
export type { ExportFormat, ExportOptions, ExportResult } from "./export.js";
export {
  exportPrompt,
  renderPlain,
  renderMarkdown,
  renderXml,
  renderJson,
  renderProjectInstructions,
} from "./export.js";
