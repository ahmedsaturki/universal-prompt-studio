/**
 * Prompt Diff
 *
 * Deterministic comparison of two prompt versions: structural dimensions and
 * changed lines. Used by refine results, by the CLI, and by review workflows.
 */

import { lintPrompt, type PromptLintResult } from "./lint.js";

export interface DimensionChange {
  id: string;
  label: string;
  before: boolean;
  after: boolean;
  beforeEvidence?: string;
  afterEvidence?: string;
}

export interface PromptDiff {
  scoreBefore: number;
  scoreAfter: number;
  scoreDelta: number;
  verdictBefore: PromptLintResult["verdict"];
  verdictAfter: PromptLintResult["verdict"];
  dimensions: DimensionChange[];
  addedDimensions: string[];
  removedDimensions: string[];
  addedLines: string[];
  removedLines: string[];
  summary: string;
}

const MAX_LINES = 20;

function normalizedLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        line !== "---" &&
        !/^<\/?[a-z_]+>$/.test(line),
    );
}

function diffLines(before: string, after: string): {
  added: string[];
  removed: string[];
} {
  const beforeLines = normalizedLines(before);
  const afterLines = normalizedLines(after);
  const beforeSet = new Set(beforeLines);
  const afterSet = new Set(afterLines);

  return {
    added: afterLines.filter((line) => !beforeSet.has(line)).slice(0, MAX_LINES),
    removed: beforeLines
      .filter((line) => !afterSet.has(line))
      .slice(0, MAX_LINES),
  };
}

/**
 * Compare two prompt versions structurally.
 */
export function diffPrompts(before: string, after: string): PromptDiff {
  const beforeLint = lintPrompt(before);
  const afterLint = lintPrompt(after);

  const dimensions: DimensionChange[] = beforeLint.dimensions.map(
    (dimensionBefore) => {
      const dimensionAfter = afterLint.dimensions.find(
        (d) => d.id === dimensionBefore.id,
      );
      return {
        id: dimensionBefore.id,
        label: dimensionBefore.label,
        before: dimensionBefore.passed,
        after: dimensionAfter?.passed ?? false,
        beforeEvidence: dimensionBefore.evidence,
        afterEvidence: dimensionAfter?.evidence,
      };
    },
  );

  const addedDimensions = dimensions
    .filter((d) => !d.before && d.after)
    .map((d) => d.id);
  const removedDimensions = dimensions
    .filter((d) => d.before && !d.after)
    .map((d) => d.id);

  const { added, removed } = diffLines(before, after);
  const scoreDelta = afterLint.score - beforeLint.score;

  const parts: string[] = [
    `structural score ${beforeLint.score} → ${afterLint.score} (${scoreDelta >= 0 ? "+" : ""}${scoreDelta})`,
  ];
  if (addedDimensions.length > 0) {
    parts.push(`added: ${addedDimensions.join(", ")}`);
  }
  if (removedDimensions.length > 0) {
    parts.push(`lost: ${removedDimensions.join(", ")}`);
  }
  if (addedDimensions.length === 0 && removedDimensions.length === 0) {
    parts.push("no structural change");
  }

  return {
    scoreBefore: beforeLint.score,
    scoreAfter: afterLint.score,
    scoreDelta,
    verdictBefore: beforeLint.verdict,
    verdictAfter: afterLint.verdict,
    dimensions,
    addedDimensions,
    removedDimensions,
    addedLines: added,
    removedLines: removed,
    summary: parts.join("; "),
  };
}
