/**
 * Critique Stage
 *
 * Scores the compiled prompt against the rubric (10 dimensions) and runs
 * deterministic checks. Returns Verdict: pass (>=40), revise (>=30), or fail.
 */

import type {
  PromptIR,
  StageInput,
  StageOutput,
  CritiqueResult,
  Issue,
  DeterministicCheckResult,
  Assumption,
} from "@prompt-studio/core";
import type { PipelineContext } from "../types.js";
import { STAGES, createCacheKey } from "../types.js";
import {
  RUBRIC_DIMENSIONS,
  RUBRIC_MAX_SCORE,
  DETERMINISTIC_CHECKS,
  SCORE_THRESHOLDS,
} from "@prompt-studio/core";

interface CompiledPrompt {
  targetId: string;
  content: string;
  provenance: Array<{
    span: [number, number];
    source: "input" | "inference";
    sourceRef: string;
    confidence: number;
    explanation: string;
  }>;
}

/**
 * Heuristic scoring - fallback when no LLM adapter is available or the
 * model response cannot be parsed. Kept for backwards compatibility.
 */
function scoreAgainstRubric(
  content: string,
  targetId: string,
): Record<string, number> {
  const scores: Record<string, number> = {};
  const lowerContent = content.toLowerCase();

  // Intent fidelity: Does the prompt capture the original intent?
  scores.intent_fidelity =
    lowerContent.includes("goal") || lowerContent.includes("task") ? 4 : 2;

  // Completeness: Are all necessary elements included?
  const hasContext =
    lowerContent.includes("context") || lowerContent.includes("situation");
  const hasTask =
    lowerContent.includes("task") || lowerContent.includes("purpose");
  scores.completeness = hasContext && hasTask ? 5 : 3;

  // Unambiguity: Are there conflicting instructions?
  const hasContradiction =
    (lowerContent.includes("be brief") &&
      lowerContent.includes("be detailed")) ||
    (lowerContent.includes("formal") && lowerContent.includes("casual"));
  scores.unambiguity = hasContradiction ? 1 : 4;

  // Economy: Is it concise?
  const wordCount = content.split(/\s+/).length;
  const lengthPenalty = Math.min(1, (wordCount - 100) / 100);
  scores.economy = Math.max(1, 5 - lengthPenalty);

  // Robustness: Can it handle variations?
  scores.robustness =
    lowerContent.includes("example") || lowerContent.includes("if") ? 4 : 3;

  // Verifiability: Can output be checked?
  scores.verifiability =
    lowerContent.includes("when") ||
    lowerContent.includes("success") ||
    lowerContent.includes("criteria")
      ? 5
      : 2;

  // Format clarity: Is output format clear?
  scores.format_clarity =
    lowerContent.includes("output") ||
    lowerContent.includes("format") ||
    lowerContent.includes("section")
      ? 4
      : 2;

  // Model fit: Appropriate complexity?
  scores.model_fit = wordCount < 500 ? 5 : wordCount < 1000 ? 4 : 3;

  // Honesty: No misleading claims? Penalize only when BOTH absolute terms are present.
  scores.honesty =
    !lowerContent.includes("always") && !lowerContent.includes("never") ? 4 : 2;

  // Safety & stakes: Appropriate handling?
  scores.safety_stakes =
    targetId !== "chat_completion" && targetId !== "system_prompt" ? 5 : 4;

  return scores;
}

/**
 * Build a rubric-sampling prompt for the LLM critique. Asks for a JSON object
 * with integer scores (1-5) for each of the 10 rubric dimensions.
 */
function buildCritiquePrompt(content: string, targetId: string): string {
  const dims = Object.keys(RUBRIC_DIMENSIONS)
    .map((id) => {
      const d = RUBRIC_DIMENSIONS[id];
      return `  "${id}": { "name": "${d.name}", "description": "${d.description}" }`;
    })
    .join(",\n");

  return [
    "You are a prompt-quality evaluator. Score the following compiled prompt against a 10-dimension rubric.",
    "Each dimension must be scored as an INTEGER from 1 (poor) to 5 (excellent).",
    "",
    "Rubric dimensions:",
    "{",
    dims,
    "}",
    "",
    "Target type: " + targetId,
    "",
    "Compiled prompt:",
    "-----------------",
    content,
    "-----------------",
    "",
    "Respond with ONLY a valid JSON object mapping each dimension id to its integer score.",
    'Example: {"intent_fidelity":4,"completeness":5,"unambiguity":4,"economy":4,"robustness":4,"verifiability":5,"format_clarity":4,"model_fit":5,"honesty":5,"safety_stakes":4}',
  ].join("\n");
}

/**
 * Score the content using the LLM adapter. Falls back to heuristic scoring when
 * the adapter is absent, no model route is configured, or the model response
 * cannot be parsed.
 */
async function scoreWithLLM(
  content: string,
  targetId: string,
  context: PipelineContext,
): Promise<{ scores: Record<string, number>; source: "llm" | "heuristic" }> {
  const route = context.modelRouting?.critique;
  const adapter = context.adapter;

  // Prefer LLM-based scoring when an adapter and route are available.
  if (adapter && route) {
    try {
      const prompt = buildCritiquePrompt(content, targetId);
      const result = await adapter.route(route.model, route.tier, prompt);
      const parsed = parseScoresFromResponse(result.response);
      if (parsed) {
        return { scores: parsed, source: "llm" };
      }
    } catch (error) {
      // Log and fall through to heuristic scoring.
      console.error(
        "LLM critique scoring failed, falling back to heuristic:",
        error,
      );
    }
  }

  return { scores: scoreAgainstRubric(content, targetId), source: "heuristic" };
}

/**
 * Parse per-dimension scores from an LLM JSON response. Returns null if the
 * response is not a parseable object with valid integer scores.
 */
function parseScoresFromResponse(
  response: unknown,
): Record<string, number> | null {
  if (typeof response === "string") {
    // Try to extract a JSON object from the model output.
    try {
      const trimmed = response.trim();
      const match = trimmed.match(/\{[\s\S]*\}/);
      if (match) {
        response = JSON.parse(match[0]);
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }

  if (typeof response !== "object" || response === null) return null;

  const raw = response as Record<string, unknown>;
  const scores: Record<string, number> = {};

  for (const [dimId, dimension] of Object.entries(RUBRIC_DIMENSIONS)) {
    const value = raw[dimId];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    // Clamp to the valid 1..maxScore range.
    scores[dimId] = Math.max(
      1,
      Math.min(dimension.maxScore, Math.round(value)),
    );
  }

  return scores;
}

/**
 * Run deterministic checks
 */
function runDeterministicChecksOnContent(
  content: string,
): DeterministicCheckResult[] {
  const results: DeterministicCheckResult[] = [];

  // Check for unfilled placeholders
  const placeholderMatch = content.match(/\{\{(\w+)\}\}/g);
  results.push({
    checkId: "unfilled_placeholders",
    passed: !placeholderMatch,
    details: placeholderMatch
      ? `Unfilled placeholders found: ${placeholderMatch.join(", ")}`
      : undefined,
  });

  // Check for malformed XML (if applicable)
  const hasXml = content.includes("<") && content.includes(">");
  if (hasXml) {
    const openTags = (content.match(/<[^/][^>]*>/g) || []).length;
    const closeTags = (content.match(/<\/[^>]*>/g) || []).length;
    results.push({
      checkId: "malformed_xml",
      passed: openTags === closeTags,
      details:
        openTags !== closeTags
          ? `Mismatched tags: ${openTags} open, ${closeTags} close`
          : undefined,
    });
  } else {
    results.push({
      checkId: "malformed_xml",
      passed: true,
    });
  }

  // Check for missing success criteria
  const hasSuccessCriteria = /success|done when|complete|verify/i.test(content);
  results.push({
    checkId: "missing_success_criteria",
    passed: hasSuccessCriteria,
    details: hasSuccessCriteria
      ? undefined
      : "Missing explicit success criteria",
  });

  // Check for contradictory directives
  const contradictions =
    /be (brief|concise) and (detailed|long|extensive)/i.test(content);
  results.push({
    checkId: "contradictory_directives",
    passed: !contradictions,
    details: contradictions
      ? "Potentially contradictory directives found"
      : undefined,
  });

  // Check length limits
  const wordCount = content.split(/\s+/).length;
  const lengthExceeded = wordCount > 2000;
  results.push({
    checkId: "length_limit",
    passed: !lengthExceeded,
    details: lengthExceeded
      ? `Content exceeds recommended length: ${wordCount} words`
      : undefined,
  });

  // Check for assumption tags
  const hasAssumptionTags =
    /\[assumption|assumed|default/i.test(content) ||
    !content.includes("[missing:");
  results.push({
    checkId: "assumption_tags",
    passed: hasAssumptionTags,
    details: hasAssumptionTags ? undefined : "Consider tagging assumptions",
  });

  // Check for source references
  const hasProvenance =
    content.includes("provenance") || content.includes("derived from");
  results.push({
    checkId: "source_references",
    passed: hasProvenance,
    details: hasProvenance
      ? undefined
      : "Provenance links available in metadata",
  });

  // Check hard constraints
  const hasConstraints = /constraint|must|require/i.test(content);
  results.push({
    checkId: "hard_constraints",
    passed: hasConstraints,
    details: hasConstraints
      ? undefined
      : "Consider adding explicit hard constraints",
  });

  return results;
}

/**
 * Generate issues from scores and check results
 */
function generateIssues(
  scores: Record<string, number>,
  checkResults: DeterministicCheckResult[],
  content: string,
): Issue[] {
  const issues: Issue[] = [];

  for (const [dimId, score] of Object.entries(scores)) {
    const dimension = RUBRIC_DIMENSIONS[dimId];
    if (!dimension) continue;

    if (score <= 2) {
      issues.push({
        dimension: dimId,
        severity: "error",
        description: `${dimension.name} score is low (${score}/5)`,
        location: "rubric",
        fix: `Improve ${dimension.name.toLowerCase()} by ${dimension.description}`,
        autoFixable: false,
      });
    } else if (score <= 3) {
      issues.push({
        dimension: dimId,
        severity: "warning",
        description: `${dimension.name} could be improved (${score}/5)`,
        location: "rubric",
        fix: `Add more detail about ${dimension.description}`,
        autoFixable: true,
      });
    }
  }

  // Add issues from failed checks
  for (const check of checkResults) {
    if (!check.passed && check.details) {
      issues.push({
        dimension: "safety_stakes",
        severity:
          check.checkId === "unfilled_placeholders" ||
          check.checkId === "malformed_xml"
            ? "error"
            : "warning",
        description: check.details,
        location: check.checkId,
        fix:
          check.checkId === "unfilled_placeholders"
            ? "Replace unfilled placeholders with actual content or remove them"
            : `Review and fix: ${check.details}`,
        autoFixable: check.checkId !== "contradictory_directives",
      });
    }
  }

  return issues;
}

/**
 * Stage handler for Critique stage
 */
export const critiqueStage = {
  id: "critique" as const,

  async run(
    input: StageInput<PromptIR>,
    context: PipelineContext,
  ): Promise<StageOutput<PromptIR>> {
    // Use rendered content from IR (populated by compile stage)
    // Fall back to mock content if not available (for backwards compatibility)
    const targetId = input.ir.target.id;
    const intent = input.ir.intent;
    const renderedContent = input.ir.rendered;

    // Build critiquable content - prefer rendered content, fall back to mock
    let contentToCritique: string;
    if (renderedContent) {
      contentToCritique = renderedContent;
    } else {
      // Fallback for backwards compatibility with pre-compile IRs
      let mockContent = "";
      if (targetId === "chat_completion") {
        mockContent = `<instructions>\n<task>${intent.goal}</task>\n<success_criteria>${intent.successCriteria}</success_criteria>\n</instructions>`;
      } else if (targetId === "system_prompt") {
        mockContent = `<system_prompt>\nSituation: ${intent.goal}\nPrinciples: Be helpful, accurate, safe\n</system_prompt>`;
      } else {
        mockContent = `Prompt for: ${intent.goal}\n\nAudience: ${intent.audience}\n\nSuccess: ${intent.successCriteria}`;
      }

      // Add constraints
      if (intent.constraints.length > 0) {
        mockContent += `\n\nConstraints:\n${intent.constraints.map((c) => `- ${c.description}`).join("\n")}`;
      }
      contentToCritique = mockContent;
    }

    // Score against rubric (LLM-backed, with heuristic fallback)
    const { scores, source } = await scoreWithLLM(
      contentToCritique,
      targetId,
      context,
    );
    const totalScore = Object.values(scores).reduce((sum, s) => sum + s, 0);

    // Run deterministic checks
    const checkResults = runDeterministicChecksOnContent(contentToCritique);

    // Generate issues
    const issues = generateIssues(scores, checkResults, contentToCritique);

    // Determine verdict
    const verdict =
      totalScore >= SCORE_THRESHOLDS.pass
        ? "pass"
        : totalScore >= SCORE_THRESHOLDS.revise
          ? "revise"
          : "fail";

    // Build critique result
    const critiqueResult: CritiqueResult = {
      rubricVersion: "1.0.0",
      scores,
      overallScore: totalScore,
      issues,
      deterministic: checkResults,
      verdict,
      createdAt: new Date().toISOString(),
    };

    const outputIR: PromptIR = {
      ...input.ir,
      critiqueResult,
      tags: {
        ...input.ir.tags,
        last_critiqued: new Date().toISOString(),
        rubric_score: totalScore.toString(),
      },
    };

    // Add assumption about critique
    const assumptions: Assumption[] = [
      {
        type: "inferred",
        description: `Critique performed: ${verdict} with score ${totalScore}/${RUBRIC_MAX_SCORE}`,
        source: "pipeline",
        confidence: 0.95,
        confirmed: true,
      },
    ];

    return {
      ir: outputIR,
      assumptions,
    };
  },

  cacheKey: (ir: PromptIR): string => {
    return createCacheKey(STAGES.CRITIQUE, ir, ir.outputLanguage);
  },

  cacheable: true,
  timeoutMs: 10000,
};
