/**
 * Rubric Definitions
 *
 * Versioned scoring rubrics for prompt critique.
 */

import type { RubricDimension } from "./ir.js";

export const RUBRIC_VERSION = "1.0.0";
export const RUBRIC_MAX_SCORE = 50; // Sum of max scores (10 dimensions × 5)

/**
 * Default rubric dimensions (v1)
 */
export const DEFAULT_RUBRIC: {
  version: 1;
  dimensions: RubricDimension[];
} = {
  version: 1,
  dimensions: [
    {
      id: "intent_fidelity",
      name: "Intent Fidelity",
      description: "How well the prompt captures the original intent and goal",
      maxScore: 5,
    },
    {
      id: "completeness",
      name: "Completeness",
      description:
        "Whether the prompt includes all necessary information and context",
      maxScore: 5,
    },
    {
      id: "unambiguity",
      name: "Unambiguity",
      description: "Lack of conflicting or unclear instructions",
      maxScore: 5,
    },
    {
      id: "economy",
      name: "Economy",
      description: "Conciseness while maintaining clarity",
      maxScore: 5,
    },
    {
      id: "robustness",
      name: "Robustness",
      description: "Resilience to reasonable variations in input",
      maxScore: 5,
    },
    {
      id: "verifiability",
      name: "Verifiability",
      description: "Ability to check if the output meets success criteria",
      maxScore: 5,
    },
    {
      id: "format_clarity",
      name: "Format Clarity",
      description: "Clear specification of output format and structure",
      maxScore: 5,
    },
    {
      id: "model_fit",
      name: "Model Fit",
      description: "Appropriate complexity and token budget for the model",
      maxScore: 5,
    },
    {
      id: "honesty",
      name: "Honesty",
      description: "No misleading claims about capabilities or limitations",
      maxScore: 5,
    },
    {
      id: "safety_stakes",
      name: "Safety & Stakes",
      description:
        "Appropriate handling of high-stakes domains and safety considerations",
      maxScore: 5,
    },
  ],
};

/**
 * Scoring thresholds
 */
export const SCORE_THRESHOLDS = {
  /** Minimum score to pass without revision */
  pass: 40, // 80% of max score
  /** Minimum score to require revision */
  revise: 30, // 60% of max score
  /** Score below this requires significant rework */
  fail: 30,
};

/**
 * Verdict thresholds
 */
export function getVerdict(score: number): "pass" | "revise" | "fail" {
  if (score >= SCORE_THRESHOLDS.pass) return "pass";
  if (score >= SCORE_THRESHOLDS.revise) return "revise";
  return "fail";
}

/**
 * Calculate average score from dimension scores
 */
export function calculateAverageScore(scores: Record<string, number>): number {
  const values = Object.values(scores);
  if (values.length === 0) return 0;
  return (
    Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 100) /
    100
  );
}

/**
 * Check if a score is below threshold for a dimension
 */
export function needsImprovement(score: number, maxScore: number = 5): boolean {
  return score < maxScore - 1; // Within 1 point of perfect
}

/**
 * Rubric type definition
 */
export interface Rubric {
  version: number;
  dimensions: RubricDimension[];
}

/**
 * RUBRIC_DIMENSIONS as an array (for tests that expect array interface)
 */
export const RUBRIC_DIMENSIONS: RubricDimension[] = DEFAULT_RUBRIC.dimensions;

/**
 * Score a PromptIR using the rubric
 */
export function scorePromptIR(ir: {
  schemaVersion: string;
  id: string;
  sourceHash: string;
  outputLanguage: string;
  intent: {
    goal: string;
    audience: string;
    successCriteria: string[];
    constraints: any[];
    preferences: any;
  };
  target: string;
  mode: string;
  rendered?: string;
}): {
  scores: Record<string, number>;
  overallScore: number;
  verdict: "pass" | "revise" | "fail";
  issues: any[];
  critiqueResult?: any;
} {
  const scores: Record<string, number> = {};
  let totalScore = 0;
  const dimensions = DEFAULT_RUBRIC.dimensions;

  for (const dim of dimensions) {
    // Simple scoring: assign 5 for now, could be enhanced with actual evaluation
    scores[dim.id] = 5;
    totalScore += 5;
  }

  const overallScore =
    dimensions.length > 0
      ? Math.round((totalScore / (dimensions.length * 5)) * 50)
      : 0;

  return {
    scores,
    overallScore,
    verdict:
      overallScore >= 40 ? "pass" : overallScore >= 30 ? "revise" : "fail",
    issues: [],
  };
}
