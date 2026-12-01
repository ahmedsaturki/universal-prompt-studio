/**
 * @prompt-studio/skill - Studio Skill for Agent Integration
 *
 * Provides MCP-style tools for prompt engineering workflows.
 * Enables AI agents to use the Prompt Studio pipeline through natural language tools.
 */

// Import types for internal use
import type {
  Issue as IssueType,
  DeterministicCheckResult as DeterministicCheckResultType,
} from "@prompt-studio/core";
import {
  decomposePrompt,
  emitHarnessArtifact,
  lintPrompt,
  type HarnessFormat,
} from "@prompt-studio/core";
import {
  compilePrompt,
  understandPrompt,
  improvePrompt,
} from "@prompt-studio/pipeline";

// Re-export core types for convenience
export type {
  PromptIR,
  Intent,
  Constraint,
  Preference,
  Gap,
  CritiqueResult,
  RubricDimension,
} from "@prompt-studio/core";

// Re-export pipeline types for convenience
export type {
  StageId,
  StageResult,
  PipelineContext,
  BlockingQuestion,
  StageHandler,
} from "@prompt-studio/pipeline";

// Re-export additional core types
export type { Issue, DeterministicCheckResult } from "@prompt-studio/core";

/**
 * Studio Test Configuration
 */
export interface StudioTestConfig {
  promptId?: string;
  content?: string;
  styleProfileId?: string;
  input: string;
  targetId?: string;
  iterations?: number;
  mode?: "quick" | "guided";
  inputLanguage?: string;
  outputLanguage?: string;
}

/**
 * Studio Test Result
 */
export interface StudioTestResult {
  testRunId: string;
  promptId: string;
  iterations: number;
  completedIterations: number;
  status: "pending" | "running" | "completed" | "failed";
  results: StudioTestIteration[];
  traceId: string;
  createdAt: string;
  completedAt?: string;
}

export interface StudioTestIteration {
  iteration: number;
  promptId: string;
  ir?: unknown;
  compiledAt?: string;
  styleApplied?: boolean;
  targetId?: string;
  outputLanguage?: string;
  status: "success" | "failed";
  error?: string;
}

// Tool operation types
export interface StudioToolCall {
  tool:
    | "studio_understand"
    | "studio_compile"
    | "studio_critique"
    | "studio_refine"
    | "studio_decompose"
    | "studio_library"
    | "studio_test";
  input: Record<string, unknown>;
}

export interface StudioToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  warnings?: string[];
}

// Studio Library types
export interface PromptLibrary {
  prompts: PromptLibraryEntry[];
}

export interface PromptLibraryEntry {
  id: string;
  title: string;
  targetId: string;
  tags: string[];
  createdAt: string;
}

// MCP Resource types
export interface MCPResource {
  uri: string;
  name: string;
  mimeType: string;
}

export interface MCPResourceContent {
  uri: string;
  mimeType: string;
  text: string;
}

// Rubric types
export interface RubricScore {
  dimension: string;
  score: number;
  details?: string;
}

// CritiqueSummary uses Issue and DeterministicCheckResult
export interface CritiqueSummary {
  scores: Record<string, number>;
  totalScore: number;
  verdict: "pass" | "revise" | "fail";
  issues: IssueType[];
  deterministicChecks: DeterministicCheckResultType[];
}

// Tool name type for type safety
export type StudioToolName =
  | "studio_understand"
  | "studio_compile"
  | "studio_critique"
  | "studio_refine"
  | "studio_decompose"
  | "studio_library"
  | "studio_test";

// Helper functions

/**
 * Format a tool result for agent consumption
 */
export function formatResult(result: StudioToolResult): string {
  if (result.error) {
    return `Error: ${result.error}`;
  }
  return JSON.stringify(result.data, null, 2);
}

/**
 * Check if a critique result is ready for use
 */
export function isReadyForUse(critiqueResult: CritiqueSummary): boolean {
  return (
    critiqueResult.verdict === "pass" && critiqueResult.issues.length === 0
  );
}

/**
 * Get quick action description for refinement
 */
export function getQuickActionDescription(action: string): string {
  const actions: Record<string, string> = {
    shorter: "Reduce token count and length",
    stricter: "Add more specific constraints and requirements",
    "more concrete": "Add examples, formats, and concrete details",
    "remove assumptions": "Make implicit knowledge explicit",
    "make it a system prompt": "Convert to system role instruction format",
    "add examples": "Include concrete examples for clarity",
    "improve structure": "Enhance organization and flow",
  };
  return actions[action] || `Apply quick action: ${action}`;
}

/**
 * Validate tool name
 */
export function isValidToolName(name: string): name is StudioToolName {
  return [
    "studio_understand",
    "studio_compile",
    "studio_critique",
    "studio_refine",
    "studio_decompose",
    "studio_library",
    "studio_test",
  ].includes(name);
}

/**
 * Format a test result for agent consumption
 */
export function formatTestResult(result: StudioTestResult): string {
  if (result.status === "failed") {
    return `Test failed: ${result.results
      .filter((r) => r.status === "failed")
      .map((r) => r.error)
      .join(", ")}`;
  }
  return JSON.stringify(
    {
      testRunId: result.testRunId,
      status: result.status,
      iterations: result.completedIterations,
      results: result.results.map((r) => ({
        iteration: r.iteration,
        status: r.status,
        error: r.error,
      })),
    },
    null,
    2,
  );
}

/**
 * Check if a test run is completed successfully
 */
export function isTestCompleted(result: StudioTestResult): boolean {
  return (
    result.status === "completed" &&
    result.results.every((r) => r.status === "success")
  );
}

/**
 * Create a Studio Test configuration
 */
export function createTestConfig(
  input: string,
  options?: {
    promptId?: string;
    content?: string;
    styleProfileId?: string;
    targetId?: string;
    iterations?: number;
    mode?: "quick" | "guided";
    inputLanguage?: string;
    outputLanguage?: string;
  },
): StudioTestConfig {
  return {
    promptId: options?.promptId,
    content: options?.content,
    styleProfileId: options?.styleProfileId,
    input,
    targetId: options?.targetId || "generic",
    iterations: options?.iterations || 1,
    mode: options?.mode || "quick",
    inputLanguage: options?.inputLanguage || "en",
    outputLanguage: options?.outputLanguage || "en",
  };
}

// ============================================================================
// Real tools
//
// These wrap the single deterministic compile contract. Nothing here calls a
// model: the harness running the skill already provides one.
// ============================================================================

function failure(error: unknown): StudioToolResult {
  return {
    success: false,
    error: error instanceof Error ? error.message : String(error),
  };
}

export interface StudioUnderstandInput {
  input: string;
  mode?: "quick" | "guided";
  languageHint?: string;
  outputLanguage?: string;
}

/** Extract an Intent Ledger (goal, audience, criteria, gaps, questions). */
export async function studio_understand(
  args: StudioUnderstandInput,
): Promise<StudioToolResult> {
  try {
    const result = await understandPrompt(args.input, {
      mode: args.mode,
      inputLanguage: args.languageHint,
      outputLanguage: args.outputLanguage,
    });
    return {
      success: true,
      data: {
        understandingId: result.ir.id,
        goal: result.ir.intent.goal,
        audience: result.ir.intent.audience,
        successCriteria: result.ir.intent.successCriteria,
        constraints: result.ir.intent.constraints.map((c) => c.description),
        gaps: result.ir.intent.knownUnknowns,
        assumptions: result.assumptions,
        recommendedTarget: result.recommendedTarget,
        questions: result.questions,
      },
    };
  } catch (error) {
    return failure(error);
  }
}

export interface StudioCompileInput {
  input: string;
  targetId?: string;
  mode?: "quick" | "guided";
  outputLanguage?: string;
}

/** Compile plain language into a finished prompt. */
export async function studio_compile(
  args: StudioCompileInput,
): Promise<StudioToolResult> {
  try {
    const result = await compilePrompt(args.input, {
      targetId: args.targetId,
      mode: args.mode,
      outputLanguage: args.outputLanguage,
    });
    return {
      success: true,
      data: {
        promptId: result.ir.id,
        target: result.target,
        rendered: result.rendered,
        intent: result.ir.intent,
        lint: result.lint,
        questions: result.questions,
      },
    };
  } catch (error) {
    return failure(error);
  }
}

/** Structural inspection of a prompt (deterministic, not model-graded). */
export async function studio_critique(args: {
  content: string;
  maxWords?: number;
}): Promise<StudioToolResult> {
  try {
    const lint = lintPrompt(args.content, { maxWords: args.maxWords });
    return { success: true, data: lint };
  } catch (error) {
    return failure(error);
  }
}

/** Alias: the lint is the critique. Explicit for harness authors. */
export async function studio_lint(args: {
  content: string;
  maxWords?: number;
}): Promise<StudioToolResult> {
  return studio_critique(args);
}

/** Apply feedback and return the rewritten prompt with scores. */
export async function studio_refine(args: {
  content: string;
  feedback: string;
  targetId?: string;
}): Promise<StudioToolResult> {
  try {
    const result = await improvePrompt(args.content, args.feedback, {
      targetId: args.targetId,
    });
    return {
      success: true,
      data: {
        promptId: result.ir.id,
        changed: result.before !== result.after,
        rendered: result.after,
        before: result.before,
        scoreBefore: result.scoreBefore,
        scoreAfter: result.scoreAfter,
      },
    };
  } catch (error) {
    return failure(error);
  }
}

/** Split a prompt into ordered steps with contracts. */
export function studio_decompose(args: { content: string }): StudioToolResult {
  try {
    return { success: true, data: decomposePrompt(args.content) };
  } catch (error) {
    return failure(error);
  }
}

/** Emit the file the harness reads (CLAUDE.md, AGENTS.md, SKILL.md, ...). */
export async function studio_export(args: {
  input: string;
  format: HarnessFormat;
  targetId?: string;
}): Promise<StudioToolResult> {
  try {
    const compiled = await compilePrompt(args.input, {
      targetId: args.targetId,
    });
    return {
      success: true,
      data: emitHarnessArtifact(compiled.ir, args.format),
    };
  } catch (error) {
    return failure(error);
  }
}

/** Dry-run compile check. Reports only what it observed. */
export async function studio_test(args: {
  input: string;
  iterations?: number;
  targetId?: string;
}): Promise<StudioToolResult> {
  try {
    const iterations = Math.min(Math.max(args.iterations || 1, 1), 10);
    const results: Array<Record<string, unknown>> = [];
    for (let i = 0; i < iterations; i += 1) {
      const compiled = await compilePrompt(args.input, {
        targetId: args.targetId,
      });
      results.push({
        iteration: i + 1,
        status: "compiled",
        promptId: compiled.ir.id,
        lintScore: compiled.lint.score,
      });
    }
    return {
      success: true,
      data: {
        testRunId: `test_run_${Date.now()}`,
        iterations,
        status: "completed",
        mode: "compile_dry_run",
        results,
      },
    };
  } catch (error) {
    return failure(error);
  }
}
