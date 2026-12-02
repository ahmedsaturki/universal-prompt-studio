/**
 * Compile Contract
 *
 * ONE deterministic path from plain language to a prompt. Every surface (web,
 * desktop, MCP, skill, REST) calls this module; none of them re-implements it.
 *
 * No model is called here by design: the harness supplies the model.
 */

import {
  createPromptIR,
  getTarget,
  listTargetIds,
  lintPrompt,
  diffPrompts,
  emitHarnessArtifact,
  estimateTokens,
  type HarnessArtifact,
  type HarnessFormat,
  type PromptDiff,
  type PromptIR,
  type PromptLintResult,
} from "@prompt-studio/core";
import { understandStage } from "./stages/understand.js";
import { compileStage } from "./stages/compile.js";
import { reviseStage } from "./stages/revise.js";
import { createPipelineContext, generateTraceId } from "./pipeline.js";
import { detectInputLanguage } from "./lang/ar.js";
import type { BlockingQuestion, PipelineContext } from "./types.js";
import { createHash } from "node:crypto";

// ============================================================================
// Types
// ============================================================================

export interface CompilePromptOptions {
  /** Output target id (default: chat_completion) */
  targetId?: string;

  /** Output language (default: detected input language) */
  outputLanguage?: string;

  /** Input language override */
  inputLanguage?: string;

  /** quick infers defaults; guided surfaces blocking questions */
  mode?: "quick" | "guided";

  /** Override the lint economy limit */
  maxWords?: number;

  /**
   * Answers to the blocking questions (guided mode). Keys may be semantic
   * (goal, audience, success, format, constraint) or the question id.
   */
  answers?: Record<string, string>;

  /** Term mapping applied to the rendered prompt (brand/domain vocabulary) */
  glossary?: Array<{ from: string; to: string }>;
}

export interface CompilePromptResult {
  ir: PromptIR;
  rendered: string;
  target: { id: string; version: string };
  lint: PromptLintResult;
  questions: BlockingQuestion[];
  inputLanguage: string;
  traceId: string;
  durationMs: number;
  /** Reproducibility hash: sha256 of input + compiler version. */
  hash?: string;
  /** Template variables ({{name}}) found in the input. */
  variables?: string[];
  /** Conservative token estimate for the rendered prompt. */
  tokenEstimate?: number;
  /** Rough cost estimate (USD) at a default per-token rate. */
  costEstimate?: { tokens: number; usd: number };
  /** Measured per-stage timings, not estimates. */
  results: RefineStageResult[];
}

export interface UnderstandPromptResult {
  ir: PromptIR;
  questions: BlockingQuestion[];
  assumptions: string[];
  recommendedTarget: string;
  inputLanguage: string;
  traceId: string;
  durationMs: number;
}

export interface ImprovePromptResult extends CompilePromptResult {
  /** Structural difference between the two versions */
  changes: PromptDiff;

  /** Rendered prompt before the feedback was applied */
  before: string;

  /** Rendered prompt after the feedback was applied */
  after: string;

  feedback: string;

  /** Structural score before / after */
  scoreBefore: number;
  scoreAfter: number;
}

export interface RefineStageResult {
  stage: string;
  success: boolean;
  durationMs: number;
}

export interface AnswerIRResult {
  ir: PromptIR;
  lint: PromptLintResult;
  questions: BlockingQuestion[];
}

export interface RefineIRResult {
  ir: PromptIR;
  results: RefineStageResult[];
  scoreBefore: number;
  scoreAfter: number;
}

// ============================================================================
// Helpers
// ============================================================================

function resolveTarget(targetId: string): { id: string; version: string } {
  const target = getTarget(targetId);
  if (!target) {
    throw new Error(
      `Unknown target "${targetId}". Available targets: ${listTargetIds().join(", ")}`,
    );
  }
  return { id: target.id, version: target.version };
}

export function questionsForIR(ir: PromptIR): BlockingQuestion[] {
  return questionsFromIR(ir);
}

function questionsFromIR(ir: PromptIR): BlockingQuestion[] {
  return ir.intent.knownUnknowns
    .filter((gap) => gap.blocking)
    .slice(0, 3)
    .map((gap, index) => {
      const slug = gap.description
        .substring(0, 20)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
      return {
        id: `gap_${slug || "q"}_${index}`,
        question: gap.description,
        hasDefault: gap.defaultValue !== undefined && gap.defaultValue !== "",
        defaultValue: gap.defaultValue,
      };
    });
}

/**
 * Apply answers to the blocking questions. Answers are authoritative: they
 * override an extracted field, and the resolved gap is removed so the caller
 * sees only what is still open.
 */
function applyAnswers(
  ir: PromptIR,
  answers: Record<string, string> | undefined,
): PromptIR {
  if (!answers) return ir;
  const entries = Object.entries(answers).filter(([, value]) =>
    Boolean(value && value.trim()),
  );
  if (entries.length === 0) return ir;

  const intent = { ...ir.intent, constraints: [...ir.intent.constraints] };
  const resolvedKeys: string[] = [];

  for (const [rawKey, rawValue] of entries) {
    const value = rawValue.trim();
    const key = rawKey.toLowerCase();
    resolvedKeys.push(key);

    if (/goal|هدف|objective/.test(key)) {
      intent.goal = value;
    } else if (/audience|جمهور|reader/.test(key)) {
      intent.audience = value;
    } else if (/success|نجاح|criteria|done/.test(key)) {
      intent.successCriteria = value;
    } else if (/format|صيغة|output/.test(key)) {
      intent.constraints.push({
        description: `Output format: ${value}`,
        source: "user",
        confidence: 1,
      });
    } else if (/constraint|قيود|restrict|limit/.test(key)) {
      intent.constraints.push({
        description: value,
        source: "user",
        confidence: 1,
      });
    } else {
      intent.constraints.push({
        description: `Clarification (${rawKey}): ${value}`,
        source: "user",
        confidence: 1,
      });
    }
  }

  intent.knownUnknowns = ir.intent.knownUnknowns.filter((gap) => {
    const description = gap.description.toLowerCase();
    return !resolvedKeys.some((key) => description.includes(key));
  });

  return {
    ...ir,
    intent,
    tags: { ...ir.tags, answered_gaps: String(entries.length) },
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Apply the caller's glossary to the rendered prompt. */
function applyGlossary(
  text: string,
  glossary: Array<{ from: string; to: string }> | undefined,
): string {
  if (!glossary || glossary.length === 0) return text;
  let result = text;
  for (const term of glossary) {
    if (!term.from) continue;
    result = result.replace(
      new RegExp(escapeRegExp(term.from), "gi"),
      term.to,
    );
  }
  return result;
}

function makeContext(
  input: string,
  inputLanguage: string,
  outputLanguage: string,
  mode: "quick" | "guided",
): PipelineContext {
  const context = createPipelineContext({
    mode,
    inputLanguage,
    outputLanguage,
  });
  context.rawInput = input;
  return context;
}

// ============================================================================
// Public contract
// ============================================================================

/**
 * Compile plain language into a prompt. Deterministic and model-free.
 */
// Module-level cache for deterministic compile results (keyed by input + options).
const COMPILE_CACHE = new Map<string, CompilePromptResult>();

export function clearCompileCache(): void {
  COMPILE_CACHE.clear();
}

function compileCacheKey(input: string, options: CompilePromptOptions): string {
  return input + "\u0000" + JSON.stringify(options ?? {});
}

export async function compilePrompt(
  input: string,
  options: CompilePromptOptions = {},
): Promise<CompilePromptResult> {
  const key = compileCacheKey(input, options);
  const cached = COMPILE_CACHE.get(key);
  if (cached) {
    // Never leak a stale traceId/durationMs from the original call.
    return {
      ...cached,
      traceId: generateTraceId(),
      durationMs: 0,
    };
  }

  const startedAt = Date.now();
  const trimmed = input.trim();

  if (!trimmed) {
    throw new Error("Input is empty: nothing to compile.");
  }

  const inputLanguage =
    options.inputLanguage || detectInputLanguage(trimmed);
  const outputLanguage = options.outputLanguage || inputLanguage;
  const target = resolveTarget(options.targetId || "chat_completion");

  const context = makeContext(
    trimmed,
    inputLanguage,
    outputLanguage,
    options.mode ?? "quick",
  );

  const baseIR = createPromptIR(trimmed, outputLanguage, target);

  const understandStarted = Date.now();
  const understood = await understandStage.run(
    { ir: baseIR, traceId: context.traceId, input: trimmed },
    context,
  );
  const understandMs = Date.now() - understandStarted;

  // Guided loop: answers are merged before rendering, so the compiled prompt
  // reflects the clarification instead of merely listing the gap.
  const withAnswers = applyAnswers(understood.ir, options.answers);

  const compileStarted = Date.now();
  const compiled = await compileStage.run(
    { ir: withAnswers, traceId: context.traceId, input: trimmed },
    context,
  );
  const compileMs = Date.now() - compileStarted;

  const rendered = applyGlossary(
    compiled.ir.rendered || "",
    options.glossary,
  );
  const lint = lintPrompt(rendered, { maxWords: options.maxWords });

  const hash = createHash("sha256")
    .update(trimmed + "\u00000.1.8")
    .digest("hex")
    .slice(0, 16);
  const variables = Array.from(
    new Set(
      Array.from(trimmed.matchAll(/\{\{\s*([a-zA-Z_][\w]*)\s*\}\}/g)).map(
        (m) => m[1],
      ),
    ),
  );
  const tokenEstimate = estimateTokens(rendered).estimatedTokens;
  const costEstimate = {
    tokens: tokenEstimate,
    // Rough blended rate: ~$0.003 per 1k tokens.
    usd: (tokenEstimate / 1000) * 0.003,
  };
  const result: CompilePromptResult = {
    ir: compiled.ir,
    rendered,
    target,
    lint,
    questions: questionsFromIR(compiled.ir),
    inputLanguage,
    traceId: context.traceId,
    hash,
    variables,
    tokenEstimate,
    costEstimate,
    durationMs: Date.now() - startedAt,
    results: [
      { stage: "understand", success: true, durationMs: understandMs },
      { stage: "compile", success: true, durationMs: compileMs },
    ],
  };
  COMPILE_CACHE.set(key, result);
  return result;
}

/**
 * Run only the understand stage: extract the Intent Ledger and the blocking
 * questions, without rendering anything.
 */
export async function understandPrompt(
  input: string,
  options: Omit<CompilePromptOptions, "targetId"> = {},
): Promise<UnderstandPromptResult> {
  const startedAt = Date.now();
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Input is empty: nothing to understand.");
  }

  const inputLanguage = options.inputLanguage || detectInputLanguage(trimmed);
  const outputLanguage = options.outputLanguage || inputLanguage;
  const context = makeContext(
    trimmed,
    inputLanguage,
    outputLanguage,
    options.mode ?? "quick",
  );

  const baseIR = createPromptIR(trimmed, outputLanguage, {
    id: "chat_completion",
    version: getTarget("chat_completion")?.version || "1.0.0",
  });

  const understood = await understandStage.run(
    { ir: baseIR, traceId: context.traceId, input: trimmed },
    context,
  );

  return {
    ir: understood.ir,
    questions: questionsFromIR(understood.ir),
    assumptions: (understood.assumptions || []).map((a) => a.description),
    recommendedTarget:
      (understood.ir.tags?.target_recommendation as string) ||
      "chat_completion",
    inputLanguage,
    traceId: context.traceId,
    durationMs: Date.now() - startedAt,
  };
}

/**
 * Improve an existing prompt: compile it, apply feedback with the revise
 * stage, then recompile. The "before" and "after" are both real outputs.
 */
export async function improvePrompt(
  input: string,
  feedback: string,
  options: CompilePromptOptions = {},
): Promise<ImprovePromptResult> {
  const first = await compilePrompt(input, options);
  const before = first.rendered;
  const scoreBefore = first.lint.score;

  const context = makeContext(
    input.trim(),
    first.inputLanguage,
    options.outputLanguage || first.inputLanguage,
    options.mode ?? "quick",
  );
  context.overrides = {
    isRefinement: true,
    feedback,
    refineCycle: 1,
  };

  const revised = await reviseStage.run(
    { ir: first.ir, traceId: context.traceId, input: input.trim() },
    context,
  );

  const after = revised.ir.rendered || before;
  const lintAfter = lintPrompt(after, { maxWords: options.maxWords });

  return {
    ...first,
    ir: revised.ir,
    rendered: after,
    lint: lintAfter,
    changes: diffPrompts(before, after),
    before,
    after,
    feedback,
    scoreBefore,
    scoreAfter: lintAfter.score,
  };
}

/**
 * Refine an IR that a client already holds (used by POST /v1/refine).
 * Runs the real compile + revise stages and reports real durations.
 */
function normalizeIR(ir: PromptIR): PromptIR {
  const target =
    ir.target && ir.target.id
      ? ir.target
      : { id: "chat_completion", version: "1.0.0" };
  const base = createPromptIR(
    ir.sourceHash || ir.id || "input",
    ir.outputLanguage || "en",
    target,
  );
  const intent = ir.intent || base.intent;
  return {
    ...base,
    ...ir,
    target,
    intent: {
      ...base.intent,
      ...intent,
      constraints: intent.constraints || [],
      preferences: intent.preferences || [],
      nonGoals: intent.nonGoals || [],
      knownUnknowns: intent.knownUnknowns || [],
      contradictions: intent.contradictions || [],
      failureModes: intent.failureModes || [],
    },
  };
}

export async function refineIR(
  rawIR: PromptIR,
  feedback: string,
): Promise<RefineIRResult> {
  // Clients may hold an older or partial IR; normalise it instead of
  // failing the request. The compile stage then fills whatever is missing.
  const ir = normalizeIR(rawIR);
  const traceId = generateTraceId();
  const scoreBefore = lintPrompt(ir).score;

  const compileStarted = Date.now();
  const context = createPipelineContext({
    mode: "quick",
    inputLanguage: ir.outputLanguage || "en",
    outputLanguage: ir.outputLanguage || "en",
  });
  context.traceId = traceId;
  context.rawInput = ir.sourceHash;
  context.overrides = { isRefinement: true, feedback, refineCycle: 1 };

  const compiled = await compileStage.run(
    { ir, traceId, input: ir.sourceHash },
    context,
  );
  const compileMs = Date.now() - compileStarted;

  const reviseStarted = Date.now();
  const revised = await reviseStage.run(
    { ir: compiled.ir, traceId, input: ir.sourceHash },
    context,
  );
  const reviseMs = Date.now() - reviseStarted;

  return {
    ir: revised.ir,
    results: [
      { stage: "compile", success: true, durationMs: compileMs },
      { stage: "revise", success: true, durationMs: reviseMs },
    ],
    scoreBefore,
    scoreAfter: lintPrompt(revised.ir).score,
  };
}

/**
 * Apply answers to an IR that a client already holds and recompile it
 * (used by POST /v1/answers).
 */
export async function answerIR(
  rawIR: PromptIR,
  answers: Record<string, string>,
): Promise<AnswerIRResult> {
  const ir = normalizeIR(rawIR);
  const answered = applyAnswers(ir, answers);
  const context = makeContext(
    answered.sourceHash || "input",
    answered.outputLanguage || "en",
    answered.outputLanguage || "en",
    "guided",
  );
  const compiled = await compileStage.run(
    { ir: answered, traceId: context.traceId, input: answered.sourceHash },
    context,
  );
  const rendered = compiled.ir.rendered || "";

  return {
    ir: compiled.ir,
    lint: lintPrompt(rendered),
    questions: questionsFromIR(compiled.ir),
  };
}

/** Emit a compiled prompt in a harness-native format. */
export function exportForHarness(
  ir: PromptIR,
  format: HarnessFormat,
): HarnessArtifact {
  return emitHarnessArtifact(ir, format);
}

/** Plain-language explanation of a compiled prompt's structure (no model). */
export function explainPrompt(ir: PromptIR): string {
  const lines: string[] = [];
  lines.push(`Goal: ${ir.intent?.goal ?? "(unspecified)"}`);
  if (ir.intent?.audience) lines.push(`Audience: ${ir.intent.audience}`);
  const constraints = ir.intent?.constraints ?? [];
  if (constraints.length) {
    lines.push("Constraints:");
    for (const c of constraints) lines.push(`  - ${c}`);
  }
  const criteria = ir.intent?.successCriteria ?? [];
  if (criteria.length) {
    lines.push("Success criteria:");
    for (const c of criteria) lines.push(`  - ${c}`);
  }
  lines.push(`Target: ${ir.target?.id ?? "chat_completion"}`);
  lines.push(`Output language: ${ir.outputLanguage}`);
  return lines.join("\n");
}
