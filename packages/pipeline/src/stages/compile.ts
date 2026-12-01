/**
 * Compile Stage
 *
 * Compiles the enriched Prompt IR into a target-specific prompt by rendering
 * the target template and incorporating ALL IR fields: intent (goal, audience,
 * successCriteria), constraints, preferences, nonGoals, knownUnknowns,
 * contradictions, failureModes, compileRoute, and provenance.
 *
 * The rendered output is stored on `ir.rendered` and consumed by the critique
 * and revise stages.
 */

import type {
  PromptIR,
  StageInput,
  StageOutput,
  TargetDefinition,
  TargetConstraints,
  ModelRoute,
  Assumption,
  Gap,
  Contradiction,
  Constraint,
  Preference,
  ProvenanceLink,
} from "@prompt-studio/core";
import type { PipelineContext } from "../types.js";
import { STAGES, createCacheKey } from "../types.js";
import { MVP_TARGETS } from "@prompt-studio/core";

/**
 * Render a template by substituting {variable} placeholders with the provided
 * values. Unknown placeholders are left intact (so they can be detected by
 * the critique stage's deterministic checks).
 */
function renderTemplate(
  template: string,
  variables: Record<string, string>,
): string {
  let result = template;
  for (const [key, value] of Object.entries(variables)) {
    const pattern = new RegExp(`\\{${key}\\}`, "g");
    result = result.replace(pattern, value);
  }
  return result.trim();
}

/**
 * Format a list of strings as bullet lines, or a fallback message when empty.
 */
function formatList(items: string[], fallback: string): string {
  if (!items || items.length === 0) return fallback;
  return items.map((item) => `- ${item}`).join("\n");
}

/**
 * Format hard constraints from the IR intent.
 */
function formatConstraints(constraints: Constraint[]): string {
  if (!constraints || constraints.length === 0) {
    return "- No hard constraints specified";
  }
  return constraints
    .map(
      (c) =>
        `- ${c.description}${c.source === "inferred" ? " (inferred)" : ""}`,
    )
    .join("\n");
}

/**
 * Format preferences from the IR intent.
 */
function formatPreferences(preferences: Preference[]): string {
  if (!preferences || preferences.length === 0) {
    return "- No preferences specified";
  }
  return preferences
    .map(
      (p) =>
        `- ${p.description}${p.source === "inferred" ? " (inferred)" : ""}`,
    )
    .join("\n");
}

/**
 * Format known unknowns / gaps from the IR intent.
 */
function formatKnownUnknowns(gaps: Gap[]): string {
  if (!gaps || gaps.length === 0) {
    return "- No known unknowns identified";
  }
  return gaps
    .map((g) => {
      const resolution = g.defaultValue
        ? ` Default if unaddressed: ${g.defaultValue}`
        : "";
      return `- ${g.description}${resolution}`;
    })
    .join("\n");
}

/**
 * Format contradictions from the IR intent.
 */
function formatContradictions(contradictions: Contradiction[]): string {
  if (!contradictions || contradictions.length === 0) {
    return "- No contradictions detected";
  }
  return contradictions
    .map((c) => `- ${c.statements.join(" vs. ")} (resolution: ${c.resolution})`)
    .join("\n");
}

/**
 * Format failure modes from the IR intent.
 */
function formatFailureModes(failureModes: string[]): string {
  if (!failureModes || failureModes.length === 0) {
    return "- No anticipated failure modes";
  }
  return failureModes.map((fm) => `- ${fm}`).join("\n");
}

/**
 * Format target-specific constraints for prompt inclusion.
 */
function formatTargetConstraints(
  constraints: TargetConstraints | undefined,
): string {
  if (!constraints) return "- No target-specific constraints";
  const parts: string[] = [];
  if (constraints.maxLength)
    parts.push(`- Max length: ${constraints.maxLength}`);
  if (constraints.maxTokens)
    parts.push(`- Max tokens: ${constraints.maxTokens}`);
  if (constraints.requiresSuccessCriteria)
    parts.push("- Success criteria required");
  return parts.length > 0
    ? parts.join("\n")
    : "- No target-specific constraints";
}

/**
 * Format model route information.
 */
function formatModelRoute(route: ModelRoute | undefined): string {
  if (!route) return "  (auto-select)";
  const parts: string[] = [];
  parts.push(`- Provider: ${route.provider}`);
  parts.push(`- Model: ${route.model}`);
  if (route.tier) parts.push(`- Tier: ${route.tier}`);
  return parts.join("\n");
}

/**
 * Format provenance links for prompt inclusion.
 */
function formatProvenance(links: ProvenanceLink[] | undefined): string {
  if (!links || links.length === 0) return "  (no provenance tracked)";
  return links
    .map(
      (l) =>
        `- source: ${l.source} (ref: ${l.sourceRef}, confidence: ${l.confidence})`,
    )
    .join("\n");
}

/**
 * Build the fully-rendered prompt for a target using ALL IR fields.
 */
function buildRenderedPrompt(ir: PromptIR, target: TargetDefinition): string {
  const intent = ir.intent;

  // Core variables for the target template.
  const variables: Record<string, string> = {
    context: intent.audience ? `Audience: ${intent.audience}` : "User context",
    task: intent.goal || "Task description",
    goal: intent.goal || "Goal statement",
    audience: intent.audience || "Target audience",
    success_criteria: intent.successCriteria || "Success criteria",
    output_format: "Follow the requested output format",
    constraints_section: "",
    situation: intent.goal || "Situation description",
    user_profile: intent.audience ? `User: ${intent.audience}` : "",
    principles: "Be helpful, accurate, and safe",
    decision_rules: "",
    project_name: "Project",
    project_context: intent.goal || "Project context",
    conventions: "",
    session_conventions: "",
    title: intent.goal ? intent.goal.substring(0, 80) : "Prompt",
    body: intent.successCriteria || "Body",
    step1_name: "Analyze Requirements",
    step1_description: "Understand the goal and constraints",
    step1_input_contract: "",
    step1_output_contract: "",
    step1_quality_gate: "Requirements are complete and unambiguous",
    step2_name: "Generate Output",
    step2_description: "Produce the requested output",
    step2_input_contract: "The agreed requirements",
    step2_output_contract: "",
    step2_quality_gate: "Output satisfies all success criteria",
  };

  const renderedTemplate = renderTemplate(target.template, variables);

  // === ENRICHMENT SECTIONS (all IR fields) ===
  const sections: string[] = [];

  sections.push("## Hard Constraints");
  sections.push(formatConstraints(intent.constraints));

  sections.push("\n## Preferences");
  sections.push(formatPreferences(intent.preferences));

  sections.push("\n## Non-Goals (Explicitly Out of Scope)");
  if (intent.nonGoals && intent.nonGoals.length > 0) {
    sections.push(formatList(intent.nonGoals, "- No non-goals specified"));
  } else {
    sections.push("- No non-goals specified");
  }

  sections.push("\n## Known Unknowns");
  sections.push(formatKnownUnknowns(intent.knownUnknowns));

  sections.push("\n## Contradictions");
  sections.push(formatContradictions(intent.contradictions));

  sections.push("\n## Anticipated Failure Modes");
  sections.push(formatFailureModes(intent.failureModes));

  sections.push("\n## Target-Specific Constraints");
  sections.push(formatTargetConstraints(target.constraints));

  sections.push("\n## Model Routing");
  sections.push(formatModelRoute(ir.compileRoute));

  sections.push("\n## Provenance Tracking");
  sections.push(formatProvenance(ir.provenance));

  const enrichment = sections.join("\n");

  return [renderedTemplate, enrichment].join("\n\n").trim();
}

/**
 * Compile Stage Handler
 */
export const compileStage = {
  id: STAGES.COMPILE,

  async run(
    input: StageInput<PromptIR>,
    context: PipelineContext,
  ): Promise<StageOutput<PromptIR>> {
    const ir = input.ir;

    // Resolve the target definition. Prefer the IR target, fall back to chat.
    const target = MVP_TARGETS[ir.target?.id] || MVP_TARGETS.chat_completion;

    // Render the target-specific prompt using ALL IR fields.
    const rendered = buildRenderedPrompt(ir, target);

    // Build provenance for the rendered output.
    const provenance: ProvenanceLink[] = [
      {
        span: [0, rendered.length],
        source: "input",
        sourceRef: ir.sourceHash || "input",
        confidence: 1.0,
        explanation: "Rendered from the compiled target template",
      },
      {
        span: [0, rendered.length],
        source: "inference",
        sourceRef: "compile_stage",
        confidence: 0.9,
        explanation: "Enriched with IR intent, constraints, and metadata",
      },
    ];

    const updatedAt = new Date().toISOString();

    const outputIR: PromptIR = {
      ...ir,
      rendered,
      provenance,
      updatedAt,
      tags: {
        ...ir.tags,
        compiled_target: target.id,
        compiledAt: updatedAt,
        compile_model: ir.compileRoute?.model || "auto",
      },
    };

    // Assumption recorded by the compile stage.
    const assumptions: Assumption[] = [
      {
        type: "inferred",
        description: `Compiled for target '${target.id}' using all IR fields`,
        source: "pipeline",
        confidence: 1.0,
        confirmed: true,
      },
    ];

    return {
      ir: outputIR,
      assumptions,
    };
  },

  cacheKey: (ir: PromptIR): string => {
    return createCacheKey(STAGES.COMPILE, ir, ir.outputLanguage);
  },

  cacheable: true,
  timeoutMs: 10000,
};
