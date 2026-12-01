/**
 * Token estimation and bundle export.
 *
 * The estimate is a documented heuristic, not a tokenizer: it is used to warn
 * a user before they paste a prompt into a context window. It is deliberately
 * conservative and identical for every caller (deterministic).
 */

import type { PromptIR } from "./ir.js";
import {
  emitAllHarnessArtifacts,
  type HarnessArtifact,
} from "./harness.js";

export interface TokenEstimate {
  characters: number;
  words: number;
  /** Estimated tokens, conservative */
  estimatedTokens: number;
  /** Budget the caller asked about */
  budget: number;
  /** True when the estimate exceeds the budget */
  exceedsBudget: boolean;
}

export const DEFAULT_TOKEN_BUDGET = 4000;

/**
 * Conservative estimate: the larger of (characters / 4) and (words × 1.4).
 */
export function estimateTokens(
  text: string,
  budget: number = DEFAULT_TOKEN_BUDGET,
): TokenEstimate {
  const characters = text.length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const estimatedTokens = Math.ceil(Math.max(characters / 4, words * 1.4));

  return {
    characters,
    words,
    estimatedTokens,
    budget,
    exceedsBudget: estimatedTokens > budget,
  };
}

export interface HarnessBundleEntry {
  artifact: HarnessArtifact;
  tokens: TokenEstimate;
}

export interface HarnessBundle {
  goal: string;
  target: string;
  files: HarnessBundleEntry[];
  totalFiles: number;
  /** Total estimated tokens across every artifact */
  totalTokens: number;
}

/**
 * Emit every harness artifact for one IR, with a token estimate per file.
 */
export function buildHarnessBundle(
  ir: PromptIR,
  budget: number = DEFAULT_TOKEN_BUDGET,
): HarnessBundle {
  const artifacts = emitAllHarnessArtifacts(ir);
  const files = artifacts.map((artifact) => ({
    artifact,
    tokens: estimateTokens(artifact.content, budget),
  }));

  return {
    goal: ir.intent.goal,
    target: ir.target.id,
    files,
    totalFiles: files.length,
    totalTokens: files.reduce(
      (sum, entry) => sum + entry.tokens.estimatedTokens,
      0,
    ),
  };
}
