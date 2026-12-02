/**
 * Prompt IR (Intermediate Representation) Schema
 *
 * The canonical document that all stages work with.
 * IR v1 is the initial stable schema.
 */

export const IR_SCHEMA_VERSION = "1.0.0" as const;

// ============================================================================
// Core IR Types
// ============================================================================

export interface PromptIR {
  /** Schema version of this IR document */
  readonly schemaVersion: typeof IR_SCHEMA_VERSION;

  /** Unique identifier for this IR (derived from content hash) */
  readonly id: string;

  /** Hash of the source input that generated this IR */
  readonly sourceHash: string;

  /** Language of the rendered output */
  outputLanguage: string;

  /** Core intent extracted from the input */
  intent: Intent;

  /** Target specification (what format to render to) */
  target: TargetReference;

  /** Model routing for compilation stage */
  compileRoute?: ModelRoute;

  /** Metadata tags */
  tags: Record<string, string | string[]>;

  /** Created timestamp (ISO 8601) */
  createdAt: string;

  /** Last modified timestamp (ISO 8601) */
  updatedAt: string;

  /** Rendered output content (populated by compile stage) */
  rendered?: string;

  /** Critique result (populated by critique stage) */
  critiqueResult?: CritiqueResult;

  /** Provenance links for the rendered output */
  provenance?: ProvenanceLink[];

  /** Lineage chain of derived prompts */
  lineage?: LineageEntry[];
}

export interface Intent {
  /** Primary goal in the user's language */
  goal: string;

  /** Who the output is for (audience) */
  audience: string;

  /** Definition of "done" - expected output shape */
  successCriteria: string;

  /** Hard constraints that must be met */
  constraints: Constraint[];

  /** Soft preferences (desired but not required) */
  preferences: Preference[];

  /** What explicitly should NOT be done */
  nonGoals: string[];

  /** Known unknowns / gaps in the request */
  knownUnknowns: Gap[];

  /** Detected contradictions in the request */
  contradictions: Contradiction[];

  /** Likely failure modes */
  failureModes: string[];
}

export interface Constraint {
  /** Constraint description */
  description: string;

  /** Source: 'user' if explicitly stated, 'inferred' if inferred */
  source: "user" | "inferred";

  /** Confidence level (0-1) */
  confidence: number;
}

export interface Preference {
  /** Preference description */
  description: string;

  /** Source: 'user' if explicitly stated, 'inferred' if inferred */
  source: "user" | "inferred";

  /** Weight: 1-10, higher is stronger preference */
  weight: number;
}

export interface Gap {
  /** Gap description */
  description: string;

  /** Whether this gap blocks compilation */
  blocking: boolean;

  /** Proposed default if available */
  defaultValue?: string;

  /** Confidence that the default is appropriate (0-1) */
  confidence: number;
}

export interface Contradiction {
  /** Conflicting statements */
  statements: string[];

  /** Resolution approach */
  resolution: string;

  /** Confidence level (0-1) */
  confidence: number;
}

// ============================================================================
// Target Definitions
// ============================================================================

export interface TargetReference {
  /** Target ID from the catalog */
  id: string;

  /** Version of the target definition */
  version: string;

  /** Language-specific options if applicable */
  options?: Record<string, unknown>;
}

export interface TargetDefinition {
  id: string;
  version: string;
  name: string;
  description: string;
  constraints: TargetConstraints;
  template: string; // Template for rendering
  requiredFields: string[];
  optionalFields: string[];
}

export interface TargetConstraints {
  maxLength?: number;
  maxTokens?: number;
  supportsMultiLanguage?: boolean;
  requiresSuccessCriteria?: boolean;
}

// ============================================================================
// Model Routing
// ============================================================================

export type ModelTier = "fast" | "strong" | "reasoning";

export interface ModelRoute {
  /** Provider ID (e.g., 'anthropic', 'openai') */
  provider: string;

  /** Model ID */
  model: string;

  /** Tier for routing */
  tier: ModelTier;

  /** Any special parameters */
  params?: Record<string, unknown>;
}

// ============================================================================
// Provenance Tracking
// ============================================================================

export interface ProvenanceLink {
  /** Character span in rendered output (start, end) */
  span: [number, number];

  /** Source type */
  source: "input" | "inference";

  /** Reference to source input ID or inference marker */
  sourceRef: string;

  /** Confidence level (0-1) */
  confidence: number;

  /** Explanation of why this content exists */
  explanation: string;
}

// ============================================================================
// Lineage Tracking
// ============================================================================

export interface LineageEntry {
  /** ID of the parent IR/prompt this was derived from */
  parentId: string;

  /** Human-readable description of the transform (e.g. "compile", "fork", "refine") */
  transform: string;

  /** ISO timestamp of the transform */
  timestamp: string;

  /** Version number of the resulting prompt */
  version?: number;
}

// ============================================================================
// Stage Contracts
// ============================================================================

export interface StageInput<T = unknown> {
  /** IR document being processed */
  ir: T;

  /** Trace ID for this pipeline run */
  traceId: string;

  /** Raw input text (if available) */
  input?: string;

  /** Stage-specific context */
  context?: Record<string, unknown>;
}

export interface StageOutput<T = unknown> {
  /** Updated IR document */
  ir: T;

  /** Whether the stage was cached */
  fromCache?: boolean;

  /** Stage-specific warnings or notes */
  warnings?: string[];

  /** Any assumptions made by this stage */
  assumptions?: Assumption[];
}

export interface Assumption {
  /** Type of assumption */
  type: "default" | "inferred";

  /** What was assumed */
  description: string;

  /** Source (input location or 'system') */
  source: string;

  /** Confidence level (0-1) */
  confidence: number;

  /** Whether user confirmed this assumption */
  confirmed: boolean;
}

// ============================================================================
// Target Catalog (MVP Targets)
// ============================================================================

export const MVP_TARGETS: Record<string, TargetDefinition> = {
  chat_completion: {
    id: "chat_completion",
    version: "1.0.0",
    name: "Claude Task Prompt",
    description: "XML-structured task prompt for Claude",
    constraints: {
      supportsMultiLanguage: true,
      requiresSuccessCriteria: true,
    },
    template: `
<instructions>
<context>
{context}
</context>

<task>
{task}
</task>

{constraints_section}

{output_format}

<success_criteria>
{success_criteria}
</success_criteria>
</instructions>
    `.trim(),
    requiredFields: ["task", "context"],
    optionalFields: ["constraints_list", "output_format"],
  },

  system_prompt: {
    id: "system_prompt",
    version: "1.0.0",
    name: "Claude System Prompt",
    description: "System prompt describing situation, user, and principles",
    constraints: {
      maxLength: 4000,
      supportsMultiLanguage: true,
    },
    template: `
<system_prompt>
{situation}

<user_profile>
{user_profile}
</user_profile>

<principles>
{principles}
</principles>

{decision_rules}
</system_prompt>
    `.trim(),
    requiredFields: ["situation"],
    optionalFields: ["user_profile", "principles", "decision_rules"],
  },

  project_instructions: {
    id: "project_instructions",
    version: "1.0.0",
    name: "Claude Project Instructions",
    description: "Persistent context and conventions for an ongoing workspace",
    constraints: {
      supportsMultiLanguage: true,
    },
    template: `
# Project: {project_name}

## Context
{project_context}

## Conventions
{conventions}

## Conventions for this session
{session_conventions}
    `.trim(),
    requiredFields: ["project_name", "project_context"],
    optionalFields: ["conventions", "session_conventions"],
  },

  markdown_prompt: {
    id: "markdown_prompt",
    version: "1.0.0",
    name: "Markdown Prompt",
    description: "Plain text prompt in Markdown format",
    constraints: {
      supportsMultiLanguage: true,
    },
    template: `{title}

{body}

## Success Criteria
{success_criteria}
    `.trim(),
    requiredFields: ["title", "body"],
    optionalFields: ["success_criteria"],
  },

  two_step_chain: {
    id: "two_step_chain",
    version: "1.0.0",
    name: "Two-Step Prompt Chain",
    description: "Chain of two prompts with input/output contracts",
    constraints: {
      supportsMultiLanguage: false,
    },
    template: `
## Step 1: {step1_name}

{step1_description}

**Input Contract:** {step1_input_contract}

**Output Contract:** {step1_output_contract}

**Quality Gate:** {step1_quality_gate}

---

## Step 2: {step2_name}

{step2_description}

**Input Contract:** {step2_input_contract}

**Output Contract:** {step2_output_contract}

**Quality Gate:** {step2_quality_gate}
    `.trim(),
    requiredFields: [
      "step1_name",
      "step1_description",
      "step2_name",
      "step2_description",
    ],
    optionalFields: [
      "step1_input_contract",
      "step1_output_contract",
      "step1_quality_gate",
      "step2_input_contract",
      "step2_output_contract",
      "step2_quality_gate",
    ],
  },
};

// ============================================================================
// Rubric Dimensions
// ============================================================================

export interface RubricDimension {
  id: string;
  name: string;
  description: string;
  maxScore: number;
}

export const RUBRIC_DIMENSIONS: Record<string, RubricDimension> = {
  intent_fidelity: {
    id: "intent_fidelity",
    name: "Intent Fidelity",
    description: "How well the prompt captures the original intent and goal",
    maxScore: 5,
  },
  completeness: {
    id: "completeness",
    name: "Completeness",
    description:
      "Whether the prompt includes all necessary information and context",
    maxScore: 5,
  },
  unambiguity: {
    id: "unambiguity",
    name: "Unambiguity",
    description: "Lack of conflicting or unclear instructions",
    maxScore: 5,
  },
  economy: {
    id: "economy",
    name: "Economy",
    description: "Conciseness while maintaining clarity",
    maxScore: 5,
  },
  robustness: {
    id: "robustness",
    name: "Robustness",
    description: "Resilience to reasonable variations in input",
    maxScore: 5,
  },
  verifiability: {
    id: "verifiability",
    name: "Verifiability",
    description: "Ability to check if the output meets success criteria",
    maxScore: 5,
  },
  format_clarity: {
    id: "format_clarity",
    name: "Format Clarity",
    description: "Clear specification of output format and structure",
    maxScore: 5,
  },
  model_fit: {
    id: "model_fit",
    name: "Model Fit",
    description: "Appropriate complexity and token budget for the model",
    maxScore: 5,
  },
  honesty: {
    id: "honesty",
    name: "Honesty",
    description: "No misleading claims about capabilities or limitations",
    maxScore: 5,
  },
  safety_stakes: {
    id: "safety_stakes",
    name: "Safety & Stakes",
    description:
      "Appropriate handling of high-stakes domains and safety considerations",
    maxScore: 5,
  },
};

export const RUBRIC_VERSION = "1.0.0";
export const RUBRIC_MAX_SCORE = 50; // Sum of max scores

// ============================================================================
// Deterministic Checks
// ============================================================================

export interface DeterministicCheck {
  id: string;
  name: string;
  description: string;
  severity: "error" | "warning" | "info";
}

export const DETERMINISTIC_CHECKS: Record<string, DeterministicCheck> = {
  unfilled_placeholders: {
    id: "unfilled_placeholders",
    name: "Unfilled Placeholders",
    description: "Checks for {{placeholder}} patterns that were not filled",
    severity: "error",
  },
  malformed_xml: {
    id: "malformed_xml",
    name: "Malformed XML",
    description:
      "Checks for mismatched or unclosed XML tags in XML-structured prompts",
    severity: "error",
  },
  missing_success_criteria: {
    id: "missing_success_criteria",
    name: "Missing Success Criteria",
    description: 'Verifies that success criteria or "done when" is present',
    severity: "warning",
  },
  contradictory_directives: {
    id: "contradictory_directives",
    name: "Contradictory Directives",
    description:
      'Detects conflicting instructions (e.g., "be brief" and "be detailed")',
    severity: "warning",
  },
  length_limit: {
    id: "length_limit",
    name: "Length Limit",
    description: "Checks if content exceeds target-specific length limits",
    severity: "warning",
  },
  assumption_tags: {
    id: "assumption_tags",
    name: "Assumption Tags",
    description:
      "Verifies all assumptions are properly tagged as DEFAULT or INFERRED",
    severity: "info",
  },
  source_references: {
    id: "source_references",
    name: "Source References",
    description: "Verifies provenance links exist for substantive content",
    severity: "info",
  },
  hard_constraints: {
    id: "hard_constraints",
    name: "Hard Constraints",
    description: "Validates all hard constraints are properly specified",
    severity: "error",
  },
};

// ============================================================================
// Critique Result Types
// ============================================================================

export interface CritiqueResult {
  /** Rubric version used */
  rubricVersion: string;

  /** Scores for each dimension (1-5 or as defined in rubric) */
  scores: Record<string, number>;

  /** Overall average score */
  overallScore: number;

  /** LLM-identified issues with proposed fixes */
  issues: Issue[];

  /** Deterministic check results */
  deterministic: DeterministicCheckResult[];

  /** Overall verdict: 'pass', 'revise', or 'fail' */
  verdict: "pass" | "revise" | "fail";

  /** Generated at */
  createdAt: string;
}

export interface Issue {
  /** Dimension this issue relates to */
  dimension: string;

  /** Severity */
  severity: "error" | "warning" | "info";

  /** Description of the issue */
  description: string;

  /** Location in the prompt (optional span) */
  location?: string;

  /** Proposed fix */
  fix: string;

  /** Whether this issue can be auto-fixed */
  autoFixable: boolean;
}

export interface DeterministicCheckResult {
  /** Check ID */
  checkId: string;

  /** Whether the check passed */
  passed: boolean;

  /** Details if failed */
  details?: string;
}

// ============================================================================
// Utility Types
// ============================================================================

export interface ModelProviderAdapter {
  /** Provider ID */
  provider: string;

  /** Route a request to the appropriate model */
  route(
    model: string,
    tier: ModelTier,
    prompt: unknown,
  ): Promise<{
    response: unknown;
    usage: { inputTokens: number; outputTokens: number };
    cost: number;
    cacheHit: boolean;
  }>;

  /** Redact secrets from input */
  redact(input: string): { content: string; redactionReport: RedactionReport };
}

export interface RedactionReport {
  /** Category of redaction (e.g., 'api_key', 'email', 'phone') */
  category: string;

  /** Span that was redacted (start, end) */
  span: [number, number];

  /** Type */
  type: "secret" | "personal_identifier";
}
