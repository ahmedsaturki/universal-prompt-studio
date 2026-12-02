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
export {
  getAllTargets,
  getTarget,
  listTargetIds,
  registerTarget,
  unregisterTarget,
  isCustomTarget,
  clearCustomTargets,
  isValidTarget,
} from "./targets/index.js";
export type { RegisterTargetResult } from "./targets/index.js";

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
export type { Decomposition } from "./decomposition.js";
export { decomposePrompt, TWO_STEP_CHAIN_TARGET } from "./decomposition.js";

// Structural lint (deterministic, no model)
export type {
  LintRule,
  LintDimensionResult,
  LintVerdict,
  PromptLintResult,
  LintOptions,
} from "./lint.js";
export {
  LINT_RULES,
  LINT_ECONOMY_WEIGHT,
  LINT_ECONOMY_MAX_WORDS,
  LINT_VERDICT_THRESHOLDS,
  lintPrompt,
} from "./lint.js";

// Pure-JS SHA-256 (browser-safe)
export { sha256Hex } from "./hash.js";

// Lineage tracking
export {
  appendLineage,
  getLineage,
  lineageDepth,
  rootParent,
  hasTransform,
} from "./lineage.js";
export type { LineageOptions } from "./lineage.js";

// External prompt importers (LangChain / LlamaIndex)
export {
  parseExternalPrompt,
  parseLangChainPrompt,
  parseLlamaIndexPrompt,
  extractExternalVariables,
} from "./importers.js";
export type { ExternalFormat, ImportedPrompt } from "./importers.js";

// Token-budget optimizer
export { optimizeForBudget, estimateTokensSimple } from "./budget.js";

// Harness-native emitters
export type {
  HarnessFormat,
  HarnessArtifact,
  HarnessFormatInfo,
} from "./harness.js";
export {
  HARNESS_FORMATS,
  emitHarnessArtifact,
  emitAllHarnessArtifacts,
  listHarnessFormats,
  slugify,
} from "./harness.js";

// Project instructions builder
export type {
  ProjectFile,
  ProjectInstructionsInput,
  ProjectInstructionsResult,
} from "./project-instructions.js";
export { buildProjectInstructions } from "./project-instructions.js";

// Deterministic prompt diff
export type { DimensionChange, PromptDiff } from "./diff.js";
export { diffPrompts } from "./diff.js";

// Token estimation and multi-harness bundles
export type {
  TokenEstimate,
  HarnessBundle,
  HarnessBundleEntry,
} from "./tokens.js";
export {
  DEFAULT_TOKEN_BUDGET,
  estimateTokens,
  buildHarnessBundle,
} from "./tokens.js";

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
