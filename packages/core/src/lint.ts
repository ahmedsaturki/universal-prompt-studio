/**
 * Prompt Lint — deterministic structural inspection.
 *
 * This is NOT a model-graded quality score. It reports which structural
 * elements a prompt contains or lacks, and gives a concrete fix for each
 * missing element. Same input, same result, always.
 */

import type { Issue, DeterministicCheckResult, PromptIR } from "./ir.js";
import {
  DEFAULT_DETERMINISTIC_CHECKS,
  runDeterministicChecks,
} from "./checks.js";

// ============================================================================
// Rules (data, not code branches)
// ============================================================================

export interface LintRule {
  /** Stable rule id */
  id: string;

  /** Human label */
  label: string;

  /** Contribution to the structural score */
  weight: number;

  /** Any match means the element is present */
  patterns: RegExp[];

  /** Concrete fix when the element is missing */
  fix: string;

  /** Severity of the issue raised when missing */
  severity: "error" | "warning" | "info";
}

/**
 * Structural rules v1. Bilingual on purpose: the extractor and the audience
 * are not English-only.
 */
export const LINT_RULES: readonly LintRule[] = [
  {
    id: "role",
    label: "Role / persona",
    weight: 10,
    severity: "warning",
    patterns: [
      /\b(you are|act as|you're an?|your role is)\b/i,
      /(أنت\s|تصرّف كـ?|اعمل كـ?|دورك\s)/,
    ],
    fix: "Add a role line: who the model is acting as.",
  },
  {
    id: "task",
    label: "Task statement",
    weight: 15,
    severity: "error",
    patterns: [
      /\b(?:your task|your job is|objective is)\b/i,
      /\b(?:task|objective|goal)\s*:/i,
      /(المهمة|مهمتك|الهدف|هدفك|المطلوب منك|مطلوب منك)/,
    ],
    fix: "State the task in one imperative sentence.",
  },
  {
    id: "context",
    label: "Context / background",
    weight: 10,
    severity: "warning",
    patterns: [
      // Label form (or a stated situation) avoids matching the word "context"
      // when it appears incidentally, e.g. "no prior context".
      /\b(context|background)\s*:/i,
      /\b(situation|currently)\b/i,
      /(السياق|الخلفية|الوضع الحالي|المعلومات المتاحة)/,
    ],
    fix: "Add the context the model needs but does not have.",
  },
  {
    id: "constraints",
    label: "Hard constraints",
    weight: 12,
    severity: "warning",
    patterns: [
      /\b(must|must not|do not|never|required|only|at most|no more than)\b/i,
      /(لازم|يجب|ممنوع|لا تفعل|بشرط|بدون|على الأكثر|لا يزيد|لا يقل)/,
    ],
    fix: "List the hard constraints (must / must not).",
  },
  {
    id: "success",
    label: "Success criteria",
    weight: 15,
    severity: "error",
    patterns: [
      /\b(success criteria|done when|acceptance|considered successful|passes when)\b/i,
      /(معيار النجاح|يعتبر ناجح|تعتبر ناجحة|يعتبر مكتمل|مكتمل عندما|انتهى عندما)/,
    ],
    fix: "Define what 'done' means, measurably.",
  },
  {
    id: "output_contract",
    label: "Output contract",
    weight: 14,
    severity: "error",
    patterns: [
      /\boutput format\b/i,
      /\breturn (?:a |an |the )?(?:json|markdown|list|table)\b/i,
      /\brespond with\b/i,
      /\bformat\s*:/i,
      /(صيغة المخرج|شكل المخرج|على شكل|في شكل|بصيغة|جدول|قائمة)/,
    ],
    fix: "Specify the exact output shape (format, fields, length).",
  },
  {
    id: "examples",
    label: "Examples",
    weight: 8,
    severity: "info",
    patterns: [/\b(example|for instance|e\.g\.)\b/i, /(مثال|أمثلة|على سبيل المثال)/],
    fix: "Add one short input→output example.",
  },
  {
    id: "failure_handling",
    label: "Failure handling",
    weight: 6,
    severity: "info",
    patterns: [
      /\b(if .{0,40}then|otherwise|if not)\b/i,
      /\b(failure handl(?:ing|e)|on error|when .{0,40}(?:return|ask|say))\b/i,
      /(إذا|في حالة|وإلا|عند غياب|معالجة الأخطاء)/,
    ],
    fix: "Say what to do when information is missing or ambiguous.",
  },
];

/** Weight of the computed economy rule (kept separate from matched rules). */
export const LINT_ECONOMY_WEIGHT = 5;

/** Word count above which a prompt is flagged as bloated. */
export const LINT_ECONOMY_MAX_WORDS = 300;

/** Thresholds for the structural verdict. */
export const LINT_VERDICT_THRESHOLDS = {
  pass: 80,
  revise: 55,
} as const;

// ============================================================================
// Result types
// ============================================================================

export interface LintDimensionResult {
  id: string;
  label: string;
  weight: number;
  passed: boolean;
  evidence?: string;
  fix: string;
}

export type LintVerdict = "pass" | "revise" | "fail";

export interface PromptLintResult {
  /** Weighted structural score, 0–100 */
  score: number;

  /** Structural verdict (not a model judgement) */
  verdict: LintVerdict;

  /** One entry per structural element */
  dimensions: LintDimensionResult[];

  /** Actionable issues, each with a fix */
  issues: Issue[];

  /** Results from the deterministic checks */
  deterministic: DeterministicCheckResult[];

  /** True when a blocking deterministic check failed */
  hasCriticalError: boolean;

  /** Word count of the inspected text */
  wordCount: number;

  /**
   * Optional reading-level estimate (Flesch-Kincaid grade level).
   * Only computed for English text; undefined otherwise.
   */
  readingLevel?: { grade: number; label: string };

  /** One-line summary suitable for a UI or a tool response */
  summary: string;
}

export interface LintOptions {
  /** Override the economy word limit */
  maxWords?: number;
  /** Optional token budget; estimated tokens must not exceed it */
  maxTokens?: number;
}

// ============================================================================
// Implementation
// ============================================================================

const CRITICAL_CHECK_IDS = new Set([
  "unfilled_placeholders",
  "malformed_xml",
  "prompt_injection",
]);

function textOf(content: string | PromptIR): string {
  return typeof content === "string" ? content : content.rendered || "";
}

function firstEvidence(patterns: RegExp[], text: string): string | undefined {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      return match[0].trim().slice(0, 60);
    }
  }
  return undefined;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  let count = (w.match(/[aeiouy]+/g) || []).length;
  if (w.endsWith("e") && count > 1) count -= 1;
  return Math.max(1, count);
}

function computeReadingLevel(text: string): { grade: number; label: string } | undefined {
  const asciiRatio =
    text.length === 0
      ? 0
      : (text.match(/[a-zA-Z]/g)?.length ?? 0) / text.length;
  if (asciiRatio < 0.8) return undefined;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 5) return undefined;
  const sentences = Math.max(1, (text.match(/[.!?]+/g) || []).length);
  const syllables = words.reduce((s, w) => s + countSyllables(w), 0);
  const grade = 0.39 * (words.length / sentences) + 11.8 * (syllables / words.length) - 15.59;
  const rounded = Math.round(grade * 10) / 10;
  let label = "easy";
  if (rounded >= 13) label = "college";
  else if (rounded >= 9) label = "high-school";
  else if (rounded >= 6) label = "middle-school";
  return { grade: rounded, label };
}

/**
 * Lint a prompt for structural completeness.
 *
 * The word "quality" is deliberately avoided: this measures *presence of
 * structure*, which is verifiable without a model.
 */
export function lintPrompt(
  content: string | PromptIR,
  options: LintOptions = {},
): PromptLintResult {
  const text = textOf(content);
  const maxWords = options.maxWords ?? LINT_ECONOMY_MAX_WORDS;
  const maxTokens = options.maxTokens;
  const wordCount = countWords(text);
  const estTokens = Math.ceil(text.length / 4);

  const dimensions: LintDimensionResult[] = [];
  const issues: Issue[] = [];

  for (const rule of LINT_RULES) {
    const evidence = firstEvidence(rule.patterns, text);
    const passed = evidence !== undefined;

    dimensions.push({
      id: rule.id,
      label: rule.label,
      weight: rule.weight,
      passed,
      evidence,
      fix: rule.fix,
    });

    if (!passed) {
      issues.push({
        dimension: rule.id,
        severity: rule.severity,
        description: `Missing structural element: ${rule.label}`,
        location: "prompt",
        fix: rule.fix,
        autoFixable: false,
      });
    }
  }

  // Economy is computed rather than matched.
  const economyPassed = wordCount > 0 && wordCount <= maxWords;
  dimensions.push({
    id: "economy",
    label: "Economy of words",
    weight: LINT_ECONOMY_WEIGHT,
    passed: economyPassed,
    evidence: `${wordCount} words`,
    fix: `Trim the prompt to ${maxWords} words or fewer, keeping the hard constraints.`,
  });
  if (!economyPassed && wordCount > maxWords) {
    issues.push({
      dimension: "economy",
      severity: "warning",
      description: `Prompt is ${wordCount} words (limit ${maxWords})`,
      location: "prompt",
      fix: `Trim the prompt to ${maxWords} words or fewer.`,
      autoFixable: true,
    });
  }

  // Optional token budget (opt-in, deterministic estimate: ~4 chars/token).
  if (maxTokens !== undefined) {
    const tokenPassed = estTokens <= maxTokens;
    dimensions.push({
      id: "token_budget",
      label: "Token budget",
      weight: 3,
      passed: tokenPassed,
      evidence: `~${estTokens} tokens`,
      fix: `Trim the prompt to ~${maxTokens} tokens or fewer.`,
    });
    if (!tokenPassed) {
      issues.push({
        dimension: "token_budget",
        severity: "warning",
        description: `Prompt is ~${estTokens} tokens (budget ${maxTokens})`,
        location: "prompt",
        fix: `Trim the prompt to ~${maxTokens} tokens or fewer.`,
        autoFixable: true,
      });
    }
  }

  const deterministic = runDeterministicChecks(text) as DeterministicCheckResult[];
  const failedChecks = deterministic.filter((check) => !check.passed);

  for (const check of failedChecks) {
    // Informational checks stay visible in `deterministic` but do not clutter
    // the actionable issue list.
    if (DEFAULT_DETERMINISTIC_CHECKS[check.checkId]?.severity === "info") {
      continue;
    }
    issues.push({
      dimension: "hygiene",
      severity: CRITICAL_CHECK_IDS.has(check.checkId) ? "error" : "warning",
      description: check.details || `Deterministic check failed: ${check.checkId}`,
      location: check.checkId,
      fix:
        check.checkId === "unfilled_placeholders"
          ? "Replace or remove unfilled {{placeholders}}."
          : "Resolve the flagged issue before using the prompt.",
      autoFixable: false,
    });
  }

  const totalWeight = dimensions.reduce((sum, d) => sum + d.weight, 0);
  const earnedWeight = dimensions.reduce(
    (sum, d) => sum + (d.passed ? d.weight : 0),
    0,
  );
  const hasCriticalError = failedChecks.some((check) =>
    CRITICAL_CHECK_IDS.has(check.checkId),
  );
  let score = totalWeight === 0 ? 0 : Math.round((earnedWeight / totalWeight) * 100);
  // A blocking deterministic failure (injection, malformed XML, unfilled
  // placeholder) is not a cosmetic issue: cap the score so the verdict
  // reflects it, instead of leaving the structural score untouched.
  if (hasCriticalError) {
    score = Math.min(score, LINT_VERDICT_THRESHOLDS.revise - 1);
  }

  let verdict: LintVerdict;
  if (hasCriticalError || score < LINT_VERDICT_THRESHOLDS.revise) {
    verdict = "fail";
  } else if (score < LINT_VERDICT_THRESHOLDS.pass) {
    verdict = "revise";
  } else {
    verdict = "pass";
  }

  const missing = dimensions.filter((d) => !d.passed).map((d) => d.id);
  const summary =
    missing.length === 0
      ? `Structural score ${score}/100 — all ${dimensions.length} structural elements present.`
      : `Structural score ${score}/100 — missing: ${missing.join(", ")}.`;

  return {
    score,
    verdict,
    dimensions,
    issues,
    deterministic,
    hasCriticalError,
    wordCount,
    readingLevel: computeReadingLevel(text),
    summary,
  };
}
