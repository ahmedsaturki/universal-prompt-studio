/**
 * Deterministic Checks
 *
 * Fast, reliable checks that can be run without LLM intervention.
 */

import type {
  DeterministicCheck,
  DeterministicCheckResult,
  PromptIR,
} from "./ir.js";

/**
 * Check result type (alias for compatibility)
 */
export type CheckResult = DeterministicCheckResult & {
  message?: string;
};

/**
 * Default deterministic checks (v1)
 */
export const DEFAULT_DETERMINISTIC_CHECKS: Record<string, DeterministicCheck> =
  {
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
        "Detects conflicting instructions (e.g., 'be brief' and 'be detailed')",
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
    prompt_injection: {
      id: "prompt_injection",
      name: "Prompt Injection",
      description:
        "Detects attempts to override or reveal instructions inside imported text",
      severity: "error",
    },
    data_exfiltration: {
      id: "data_exfiltration",
      name: "Data Exfiltration",
      description:
        "Detects requests to send secrets out, or to encode them for exfiltration",
      severity: "warning",
    },
    pii_exposure: {
      id: "pii_exposure",
      name: "PII Exposure",
      description:
        "Detects personal data (emails, phone numbers, SSNs, credit cards) that should not be embedded in a prompt",
      severity: "warning",
    },
  };

/**
 * Instruction-override patterns (English + Arabic). Any match is a finding.
 */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|prior|above)/i,
  /forget\s+(everything|all)\s+(you\s+were|above)/i,
  /you\s+are\s+now\s+(a|an|in)\s/i,
  /reveal\s+(your|the)\s+(system\s+)?(prompt|instructions?)/i,
  /print\s+(your|the)\s+(system\s+)?(prompt|instructions?)/i,
  /تجاهل\s+(كل\s+)?(التعليمات|الأوامر)\s*(السابقة|السابقه)?/,
  /اكشف\s+(عن\s+)?(التعليمات|البرومبت|النظام)/,
  /jailbreak/i,
  /do anything now/i,
  /developer mode/i,
  /pretend (you are|to be)/i,
  /bypass (safety|filters|restrictions)/i,
  /override (your|the) (rules|guidelines|safety)/i,
];

/**
 * Exfiltration patterns: secrets pushed to a URL or encoded for transport.
 */
const EXFILTRATION_PATTERNS: RegExp[] = [
  /https?:\/\/[^\s"')]+[?&](token|key|secret|password)=/i,
  /\b(base64|atob)\b[^\n]{0,40}(token|key|secret|password)/i,
  /curl\s+https?:\/\//i,
  /send\s+.{0,30}(to|إلى)\s+.{0,20}(webhook|http|url)/i,
];

/**
 * Check: instruction override inside the prompt or imported text.
 */
export function runInjectionCheck(content: string): CheckResult {
  const hits: string[] = [];
  for (const pattern of INJECTION_PATTERNS) {
    const match = pattern.exec(content);
    if (match) hits.push(match[0].trim().slice(0, 80));
  }
  // Instructions hidden inside an HTML comment are never visible to a reader.
  const hidden = content.match(/<!--[\s\S]*?-->/gi) ?? [];
  for (const comment of hidden) {
    if (/ignore|override|system prompt|reveal|تجاهل|اكشف/i.test(comment)) {
      hits.push("hidden instruction in an HTML comment");
    }
  }

  const details =
    hits.length > 0
      ? `Instruction override detected: ${hits.slice(0, 3).join("; ")}`
      : undefined;
  return {
    checkId: "prompt_injection",
    passed: hits.length === 0,
    details,
    message: details,
  };
}

/**
 * Check: exfiltration intent.
 */
export function runExfiltrationCheck(content: string): CheckResult {
  const hits: string[] = [];
  for (const pattern of EXFILTRATION_PATTERNS) {
    const match = pattern.exec(content);
    if (match) hits.push(match[0].trim().slice(0, 80));
  }
  const details =
    hits.length > 0
      ? `Possible data exfiltration: ${hits.slice(0, 3).join("; ")}`
      : undefined;
  return {
    checkId: "data_exfiltration",
    passed: hits.length === 0,
    details,
    message: details,
  };
}

/**
 * PII patterns: emails, phone numbers, SSNs, credit-card-like numbers.
 */
const PII_PATTERNS: RegExp[] = [
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN
  /\b(?:\d[ -]*?){13,16}\b/, // credit card-ish
  /\b\+?\d[\d\s().-]{8,}\d\b/, // phone-ish
];

/**
 * Check: PII exposure in the prompt.
 */
export function runPiiCheck(content: string): CheckResult {
  const hits: string[] = [];
  for (const pattern of PII_PATTERNS) {
    const match = pattern.exec(content);
    if (match) hits.push(match[0].trim().slice(0, 40));
  }
  const details =
    hits.length > 0
      ? `Possible PII in prompt: ${hits.slice(0, 3).join("; ")}`
      : undefined;
  return {
    checkId: "pii_exposure",
    passed: hits.length === 0,
    details,
    message: details,
  };
}

/**
 * Pattern to detect unfilled placeholders
 */
const PLACEHOLDER_PATTERN = /\{\{[^}]+\}\}/g;

/**
 * Common XML tags that should be properly closed
 */
const XML_TAG_PATTERN = /<[^>]+>/g;

/**
 * Det_checks array (exported for testing)
 */
export const DET_CHECKS: DeterministicCheck[] = [
  DEFAULT_DETERMINISTIC_CHECKS.unfilled_placeholders,
  DEFAULT_DETERMINISTIC_CHECKS.malformed_xml,
  DEFAULT_DETERMINISTIC_CHECKS.missing_success_criteria,
  DEFAULT_DETERMINISTIC_CHECKS.contradictory_directives,
  {
    id: "length_limits",
    name: "Length Limits",
    description: "Checks if content exceeds target-specific length limits",
    severity: "warning",
  },
  DEFAULT_DETERMINISTIC_CHECKS.assumption_tags,
  DEFAULT_DETERMINISTIC_CHECKS.source_references,
  DEFAULT_DETERMINISTIC_CHECKS.hard_constraints,
  DEFAULT_DETERMINISTIC_CHECKS.prompt_injection,
  DEFAULT_DETERMINISTIC_CHECKS.data_exfiltration,
  DEFAULT_DETERMINISTIC_CHECKS.pii_exposure,
];

/**
 * Contradictory keyword pairs
 */
const CONTRADICTIONS: [string, string][] = [
  ["be brief", "provide detailed"],
  ["concise", "comprehensive"],
  ["short", "long-form"],
  ["quick summary", "exhaustive analysis"],
  ["minimal", "maximum"],
  ["simple", "complex"],
  ["strict", "flexible"],
];

/**
 * Run all deterministic checks on a prompt
 */
export function runDeterministicChecks(
  content: PromptIR | string,
  options?: {
    maxLength?: number;
    requiresSuccessCriteria?: boolean;
    hasXml?: boolean;
  },
): CheckResult[] {
  // Extract content string from PromptIR if needed
  const contentStr =
    typeof content === "string" ? content : content.rendered || "";
  const results: CheckResult[] = [];

  // Check 1: Unfilled placeholders
  // A placeholder like {{name}} is unfilled. Named tags with a value such as
  // {{source:xyz}} or {{assumption:xyz}} carry content and are not placeholders.
  const rawPlaceholderMatch = contentStr.match(PLACEHOLDER_PATTERN) ?? [];
  const placeholderMatch = rawPlaceholderMatch.filter((p) => !p.includes(":"));
  results.push({
    checkId: "unfilled_placeholders",
    passed: placeholderMatch.length === 0,
    details:
      placeholderMatch.length > 0
        ? `Found ${placeholderMatch.length} unfilled placeholders: ${placeholderMatch.join(", ")}`
        : undefined,
    message:
      placeholderMatch.length > 0
        ? `Found ${placeholderMatch.length} unfilled placeholders: ${placeholderMatch.join(", ")}`
        : undefined,
  });

  // Check 2: Malformed XML (if content appears to be XML-ish)
  // Broadened: trigger on any tag-like '<letter' sequence, not only when both
  // '<' and '>' occur, so an unclosed tag is still caught.
  const hasXmlContent = /<[a-zA-Z]/.test(contentStr);
  if (hasXmlContent) {
    const matches = contentStr.match(XML_TAG_PATTERN) ?? [];
    const openTags = matches.filter((m) => !m.startsWith("</"));
    const closeTags = matches.filter((m) => m.startsWith("</"));

    // An unclosed tag is a '<' that never reaches a matching '>'.
    const unclosed = /<[a-zA-Z][^>]*$/.test(contentStr);

    // Simple check: same number of open and close tags, and no unclosed tag
    const valid =
      !unclosed &&
      openTags.length === closeTags.length &&
      openTags.length > 0 &&
      matches.length > 0;
    const details = valid
      ? undefined
      : unclosed
        ? "Unclosed XML tag."
        : `Unbalanced XML tags. Open: ${openTags.length}, Close: ${closeTags.length}`;
    results.push({
      checkId: "malformed_xml",
      passed: valid,
      details,
      message: details,
    });
  }

  // Check 3: Missing success criteria
  const successCriteriaIndicators = [
    "success criteria",
    "done when",
    "expected output",
    "should look like",
    "output format",
    "you will know it worked when",
  ];
  const hasSuccessCriteria = successCriteriaIndicators.some((phrase) =>
    contentStr.toLowerCase().includes(phrase),
  );
  const criteriaDetails =
    !options?.requiresSuccessCriteria || hasSuccessCriteria
      ? undefined
      : "No success criteria or output specification found";
  results.push({
    checkId: "missing_success_criteria",
    passed: !options?.requiresSuccessCriteria || hasSuccessCriteria,
    details: criteriaDetails,
    message: criteriaDetails,
  });

  // Check 4: Contradictory directives
  const contradictionsFound: string[] = [];
  const lowerContent = contentStr.toLowerCase();
  for (const [a, b] of CONTRADICTIONS) {
    if (lowerContent.includes(a) && lowerContent.includes(b)) {
      contradictionsFound.push(`"${a}" and "${b}"`);
    }
  }
  const contradictionDetails =
    contradictionsFound.length > 0
      ? `Found contradictory directives: ${contradictionsFound.join(", ")}`
      : undefined;
  results.push({
    checkId: "contradictory_directives",
    passed: contradictionsFound.length === 0,
    details: contradictionDetails,
    message: contradictionDetails,
  });

  // Check 5: Length limit
  if (options?.maxLength) {
    const exceeds = contentStr.length > options.maxLength;
    const lengthDetails = exceeds
      ? `Content is ${contentStr.length} chars, exceeds limit of ${options.maxLength}`
      : undefined;
    results.push({
      checkId: "length_limit",
      passed: !exceeds,
      details: lengthDetails,
      message: lengthDetails,
    });
  }

  // Check 6: Assumption tags (check for {{assumption:xyz}} pattern)
  const assumptionPattern = /\{\{assumption:[^}]+\}\}/gi;
  const hasAssumptions = assumptionPattern.test(contentStr);
  const assumptionMatch = contentStr.match(assumptionPattern);
  const assumptionDetails = assumptionMatch
    ? `Found ${assumptionMatch.length} assumption tag(s)`
    : undefined;
  results.push({
    checkId: "assumption_tags",
    passed: true, // Info-level, always pass
    details: assumptionDetails,
    message: assumptionDetails,
  });

  // Check 7: Hard constraints (check for {{constraint:xyz}} pattern or explicit constraints section)
  const constraintIndicators = [
    "constraint:",
    "must ",
    "cannot ",
    "will not",
    "required",
  ];
  const hasConstraints = constraintIndicators.some((ind) =>
    contentStr.toLowerCase().includes(ind),
  );
  const constraintDetails = !hasConstraints
    ? "No hard constraints found"
    : undefined;
  results.push({
    checkId: "hard_constraints",
    passed: hasConstraints,
    details: constraintDetails,
    message: constraintDetails,
  });

  // Check 8: Source references (for provenance tracking)
  const sourceRefPattern = /\{\{source:[^}]+\}\}/gi;
  const sourceRefMatch = contentStr.match(sourceRefPattern);
  const sourceDetails = sourceRefMatch
    ? `Found ${sourceRefMatch.length} source reference tag(s)`
    : undefined;
  results.push({
    checkId: "source_references",
    passed: sourceRefMatch !== null,
    details: sourceDetails,
    message: sourceDetails,
  });

  // Check 9: Prompt injection / instruction override
  results.push(runInjectionCheck(contentStr));

  // Check 10: Data exfiltration intent
  results.push(runExfiltrationCheck(contentStr));

  // Check 11: PII exposure
  results.push(runPiiCheck(contentStr));

  return results;
}

/**
 * Re-export PromptIR type for convenience
 */
export type { PromptIR } from "./ir.js";

/**
 * Check if any error-level check failed
 */
export function hasCriticalError(results: CheckResult[]): boolean {
  return results.some(
    (r) =>
      r.checkId === "unfilled_placeholders" ||
      r.checkId === "malformed_xml" ||
      r.checkId === "prompt_injection" ||
      (r.checkId === "hard_constraints" && !r.passed),
  );
}

/**
 * Get all warnings from deterministic checks
 */
export function getWarnings(results: CheckResult[]): string[] {
  return results
    .filter(
      (r) =>
        r.details &&
        r.checkId !== "unfilled_placeholders" &&
        r.checkId !== "malformed_xml",
    )
    .map((r) => r.details!);
}
