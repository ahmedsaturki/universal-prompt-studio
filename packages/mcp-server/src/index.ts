/**
 * Prompt Studio MCP Server
 *
 * Every tool delegates to the single deterministic compile contract in
 * @prompt-studio/pipeline. No tool re-implements the compiler, and no tool
 * returns placeholder text.
 *
 * Transports: stdio (local). The server is model-free by design: the MCP
 * client already provides the model.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  getAllTargets,
  getTarget,
  listTargetIds,
  decomposePrompt,
  lintPrompt,
  RUBRIC_DIMENSIONS,
  RUBRIC_MAX_SCORE,
  LINT_RULES,
  LINT_VERDICT_THRESHOLDS,
  HARNESS_FORMATS,
  parseExternalPrompt,
  extractExternalVariables,
  optimizeForBudget,
  estimateTokensSimple,
  estimateTokens,
  DEFAULT_TOKEN_BUDGET,
  appendLineage,
  getLineage,
  lineageDepth,
  rootParent,
  hasTransform,
  registerTarget,
  unregisterTarget,
  isCustomTarget,
  clearCustomTargets,
  sha256Hex,
  validatePromptIR,
  type HarnessFormat,
  type PromptIR,
  type TargetDefinition,
} from "@prompt-studio/core";
import {
  compilePrompt,
  understandPrompt,
  improvePrompt,
  exportForHarness,
  explainPrompt,
} from "@prompt-studio/pipeline";
import { storage } from "./storage.js";

// ============================================================================
// Types
// ============================================================================

export interface StudioTextContent {
  type: "text";
  text: string;
}

export interface StudioToolResponse {
  content: StudioTextContent[];
  isError?: boolean;
}

export interface StudioTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<StudioToolResponse>;
}

export interface StudioResource {
  uri: string;
  name: string;
  description: string;
  getMimetype: () => string;
  getContent: () => Promise<string>;
}

export interface StudioPromptTemplate {
  name: string;
  description: string;
  arguments: Array<{ name: string; description: string; required: boolean }>;
  getPrompt: (args: Record<string, string>) => string;
}

// ============================================================================
// Helpers
// ============================================================================

function jsonResponse(value: unknown): StudioToolResponse {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  };
}

function errorResponse(error: unknown): StudioToolResponse {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(
          { error: error instanceof Error ? error.message : String(error) },
          null,
          2,
        ),
      },
    ],
    isError: true,
  };
}

function requireString(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Missing required argument: ${key}`);
  }
  return value;
}

function optionalString(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = args[key];
  return typeof value === "string" && value.trim() ? value : undefined;
}

function validateIR(value: unknown): PromptIR {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("ir is required and must be an object");
  }
  const ir = value as Record<string, unknown>;
  if (!ir.intent || typeof ir.intent !== "object" || Array.isArray(ir.intent)) {
    throw new Error("ir.intent is required and must be an object");
  }
  if (!ir.target || typeof ir.target !== "object" || Array.isArray(ir.target)) {
    throw new Error("ir.target is required and must be an object");
  }
  const target = ir.target as Record<string, unknown>;
  if (typeof target.id !== "string" || !target.id.trim()) {
    throw new Error("ir.target.id is required and must be a non-empty string");
  }
  if (typeof ir.outputLanguage !== "string" || !ir.outputLanguage.trim()) {
    throw new Error("ir.outputLanguage is required and must be a non-empty string");
  }
  return ir as unknown as PromptIR;
}

function resolveFormat(value: unknown): HarnessFormat {
  const format = String(value || "agents_md") as HarnessFormat;
  if (!HARNESS_FORMATS.some((f) => f.format === format)) {
    throw new Error(
      `Unknown harness format "${format}". Use one of: ${HARNESS_FORMATS.map((f) => f.format).join(", ")}`,
    );
  }
  return format;
}

// ============================================================================
// Tools
// ============================================================================

export const STUDIO_TOOLS: StudioTool[] = [
  {
    name: "studio_understand",
    description:
      "Extract an Intent Ledger from rough notes: goal, audience, success criteria, constraints, gaps, and blocking questions. Deterministic, no model call. Use before compiling when the request is vague.",
    inputSchema: {
      type: "object",
      properties: {
        input: { type: "string", description: "Raw notes or task description" },
        mode: {
          type: "string",
          enum: ["quick", "guided"],
          default: "quick",
          description: "Guided surfaces blocking questions",
        },
        languageHint: {
          type: "string",
          description: "Input language hint (auto-detected when omitted)",
        },
        outputLanguage: {
          type: "string",
          default: "en",
          description: "Language of the ledger fields",
        },
      },
      required: ["input"],
    },
    execute: async (args) => {
      const result = await understandPrompt(requireString(args, "input"), {
        mode: (optionalString(args, "mode") as "quick" | "guided") || "quick",
        inputLanguage: optionalString(args, "languageHint"),
        outputLanguage: optionalString(args, "outputLanguage"),
      });
      return jsonResponse({
        understandingId: result.ir.id,
        goal: result.ir.intent.goal,
        audience: result.ir.intent.audience,
        successCriteria: result.ir.intent.successCriteria,
        constraints: result.ir.intent.constraints.map((c) => c.description),
        gaps: result.ir.intent.knownUnknowns.map((g) => ({
          description: g.description,
          blocking: g.blocking,
          defaultValue: g.defaultValue,
        })),
        assumptions: result.assumptions,
        recommendedTarget: result.recommendedTarget,
        questions: result.questions,
        inputLanguage: result.inputLanguage,
        durationMs: result.durationMs,
      });
    },
  },
  {
    name: "studio_compile",
    description:
      "Compile plain language into a finished prompt for a target. The output contains the user's own content, never template placeholders. Deterministic, no model call.",
    inputSchema: {
      type: "object",
      properties: {
        input: { type: "string", description: "Raw notes or task description" },
        target: {
          type: "object",
          description: "Target reference ({ id, version })",
          properties: {
            id: { type: "string" },
            version: { type: "string" },
          },
        },
        targetId: {
          type: "string",
          description: `Target id. One of: ${listTargetIds().join(", ")}`,
        },
        mode: {
          type: "string",
          enum: ["quick", "guided"],
          default: "quick",
        },
        maxCycles: {
          type: "integer",
          minimum: 1,
          maximum: 5,
          default: 2,
          description: "Maximum refinement cycles",
        },
        outputLanguage: { type: "string" },
      },
      required: ["targetId"],
    },
    execute: async (args) => {
      const input = requireString(args, "input");
      const target = args.target as { id?: string } | undefined;
      const targetId =
        optionalString(args, "targetId") || target?.id || "chat_completion";
      const result = await compilePrompt(input, {
        targetId,
        mode: (optionalString(args, "mode") as "quick" | "guided") || "quick",
        outputLanguage: optionalString(args, "outputLanguage"),
      });
      return jsonResponse({
        promptId: result.ir.id,
        target: result.target,
        rendered: result.rendered,
        intent: {
          goal: result.ir.intent.goal,
          audience: result.ir.intent.audience,
          successCriteria: result.ir.intent.successCriteria,
          constraints: result.ir.intent.constraints.map((c) => c.description),
        },
        lint: {
          score: result.lint.score,
          verdict: result.lint.verdict,
          summary: result.lint.summary,
        },
        questions: result.questions,
        durationMs: result.durationMs,
      });
    },
  },
  {
    name: "studio_critique",
    description:
      "Inspect a prompt's structure: which elements are present or missing, with a fix for each. This is a deterministic structural report, not a model-graded quality score.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "Prompt text to inspect" },
        versionId: { type: "string", description: "Optional prompt version id" },
        maxWords: { type: "integer", description: "Economy word limit" },
      },
      required: ["content"],
    },
    execute: async (args) => {
      const content = requireString(args, "content");
      const lint = lintPrompt(content, {
        maxWords:
          typeof args.maxWords === "number" ? args.maxWords : undefined,
      });
      return jsonResponse({
        versionId: optionalString(args, "versionId"),
        mode: "deterministic_structural",
        score: lint.score,
        verdict: lint.verdict,
        hasCriticalError: lint.hasCriticalError,
        dimensions: lint.dimensions,
        issues: lint.issues,
        deterministic: lint.deterministic,
        wordCount: lint.wordCount,
        summary: lint.summary,
      });
    },
  },
  {
    name: "studio_refine",
    description:
      "Revise a prompt with natural-language feedback or a quick action (shorter, stricter, more concrete). Returns the rewritten prompt plus the structural score before and after.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "Current prompt text" },
        feedback: { type: "string", description: "Feedback or quick action" },
        versionId: { type: "string", description: "Optional version id" },
        targetId: { type: "string", description: "Target to recompile to" },
      },
      required: ["content", "feedback"],
    },
    execute: async (args) => {
      const content = requireString(args, "content");
      const feedback = requireString(args, "feedback");
      const result = await improvePrompt(content, feedback, {
        targetId: optionalString(args, "targetId"),
      });
      return jsonResponse({
        versionId: optionalString(args, "versionId"),
        newVersionId: result.ir.id,
        feedback,
        changed: result.before !== result.after,
        rendered: result.after,
        before: result.before,
        scoreBefore: result.scoreBefore,
        scoreAfter: result.scoreAfter,
        lint: {
          score: result.lint.score,
          verdict: result.lint.verdict,
          summary: result.lint.summary,
        },
      });
    },
  },
  {
    name: "studio_decompose",
    description:
      "Split a prompt into ordered steps with input/output contracts and quality gates. Deterministic extraction from the prompt's own structure.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "Compiled prompt text" },
        kind: {
          type: "string",
          enum: ["chain", "agent"],
          default: "chain",
          description: "Decomposition kind",
        },
      },
      required: ["content"],
    },
    execute: async (args) => {
      const content = requireString(args, "content");
      const decomposition = decomposePrompt(content);
      return jsonResponse({
        kind: optionalString(args, "kind") || "chain",
        ...decomposition,
      });
    },
  },
  {
    name: "studio_library",
    description:
      "Save, get, list, or search prompts in the local library. Stored on the user's machine.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "get", "save", "search"],
        },
        id: { type: "string" },
        title: { type: "string" },
        content: { type: "string", description: "Prompt text to save" },
        targetId: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        query: { type: "string" },
      },
      required: ["action"],
    },
    execute: async (args) => {
      const action = requireString(args, "action");
      const tagRecord = (raw: unknown): Record<string, string | string[]> => {
        if (!Array.isArray(raw)) return {};
        const acc: Record<string, string | string[]> = {};
        raw.forEach((tag, index) => {
          acc[`tag_${index}`] = String(tag);
        });
        return acc;
      };

      if (action === "list" || action === "search") {
        const prompts = await storage.listPrompts();
        const query = optionalString(args, "query")?.toLowerCase();
        const filtered = query
          ? prompts.filter((p) =>
              JSON.stringify(p).toLowerCase().includes(query),
            )
          : prompts;
        return jsonResponse({
          prompts: filtered.map((p) => ({
            id: p.id,
            target: p.targetId,
            tags: Object.values(p.tags || {}),
            createdAt: p.createdAt,
          })),
        });
      }

      if (action === "get") {
        const id = requireString(args, "id");
        const prompt = await storage.getPrompt(id);
        if (!prompt) {
          return jsonResponse({ error: "Prompt not found", id });
        }
        return jsonResponse(prompt);
      }

      if (action === "save") {
        const content = requireString(args, "content");
        const id = `prompt_${Date.now()}`;
        const now = new Date().toISOString();
        await storage.createPrompt({
          id,
          content,
          contentHash: "",
          targetId: optionalString(args, "targetId") || "chat_completion",
          outputLanguage: "en",
          tags: {
            ...tagRecord(args.tags),
            title: optionalString(args, "title") || "Untitled",
          },
          createdAt: now,
          updatedAt: now,
          version: 1,
        });
        return jsonResponse({ message: "Prompt saved", id });
      }

      throw new Error(`Unknown library action: ${action}`);
    },
  },
  {
    name: "studio_test",
    description:
      "Dry-run compilation check: compiles the input N times and reports whether it compiled and its structural score. It does not execute a model, and it never reports a success it did not observe.",
    inputSchema: {
      type: "object",
      properties: {
        input: { type: "string", description: "Input text to compile" },
        content: { type: "string", description: "Existing prompt to inspect" },
        promptId: { type: "string" },
        targetId: { type: "string" },
        iterations: {
          type: "integer",
          minimum: 1,
          maximum: 10,
          default: 1,
        },
        mode: { type: "string", enum: ["quick", "guided"], default: "quick" },
        inputLanguage: { type: "string" },
        outputLanguage: { type: "string" },
      },
      required: ["input"],
    },
    execute: async (args) => {
      const input = requireString(args, "input");
      const iterations = Math.min(
        Math.max(Number(args.iterations) || 1, 1),
        10,
      );
      const created = new Date().toISOString();
      const testRunId = `test_run_${Date.now()}`;
      const results: Array<Record<string, unknown>> = [];
      let failures = 0;
      let lastScore = 0;

      for (let i = 0; i < iterations; i += 1) {
        try {
          const compiled = await compilePrompt(input, {
            targetId: optionalString(args, "targetId"),
            inputLanguage: optionalString(args, "inputLanguage"),
            outputLanguage: optionalString(args, "outputLanguage"),
            mode:
              (optionalString(args, "mode") as "quick" | "guided") || "quick",
          });
          lastScore = compiled.lint.score;
          results.push({
            iteration: i + 1,
            status: "compiled",
            promptId: compiled.ir.id,
            targetId: compiled.target.id,
            lintScore: compiled.lint.score,
            durationMs: compiled.durationMs,
          });
        } catch (error) {
          failures += 1;
          results.push({
            iteration: i + 1,
            status: "failed",
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      return jsonResponse({
        testRunId,
        promptId: optionalString(args, "promptId") || testRunId,
        iterations,
        completedIterations: iterations - failures,
        status: failures === 0 ? "completed" : "failed",
        mode: "compile_dry_run",
        lintScore: lastScore,
        results,
        createdAt: created,
        completedAt: new Date().toISOString(),
      });
    },
  },
  {
    name: "studio_lint",
    description:
      "Fast structural lint for any prompt text: weighted score, missing elements, and a fix for each. Use it as a pre-flight check before sending a prompt.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "Prompt text to lint" },
        maxWords: { type: "integer" },
      },
      required: ["content"],
    },
    execute: async (args) => {
      const lint = lintPrompt(requireString(args, "content"), {
        maxWords:
          typeof args.maxWords === "number" ? args.maxWords : undefined,
      });
      return jsonResponse(lint);
    },
  },
  {
    name: "studio_export",
    description:
      "Compile plain language and emit the file the harness actually reads: CLAUDE.md, AGENTS.md, a Cursor rule, SKILL.md, an OpenCode agent, or an MCP tool definition.",
    inputSchema: {
      type: "object",
      properties: {
        input: { type: "string", description: "Raw notes or task description" },
        format: {
          type: "string",
          enum: HARNESS_FORMATS.map((f) => f.format),
          default: "agents_md",
        },
        targetId: { type: "string" },
        outputLanguage: { type: "string" },
      },
      required: ["input"],
    },
    execute: async (args) => {
      const compiled = await compilePrompt(requireString(args, "input"), {
        targetId: optionalString(args, "targetId"),
        outputLanguage: optionalString(args, "outputLanguage"),
      });
      const artifact = exportForHarness(compiled.ir, resolveFormat(args.format));
      return jsonResponse({
        ...artifact,
        lintScore: compiled.lint.score,
        target: compiled.target,
      });
    },
  },
  {
    name: "studio_import",
    description:
      "Import an external prompt template (LangChain or LlamaIndex, raw or JSON) into a PromptIR. Deterministic, no model call. Returns the detected format, variables, template, and IR id.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "External prompt template (raw or JSON)" },
        format: {
          type: "string",
          enum: ["langchain", "llamaindex", "auto"],
          default: "auto",
          description: "Source format hint",
        },
      },
      required: ["content"],
    },
    execute: async (args) => {
      const content = requireString(args, "content");
      const format =
        (optionalString(args, "format") as "langchain" | "llamaindex" | "auto") ||
        "auto";
      if (!["langchain", "llamaindex", "auto"].includes(format)) {
        throw new Error(
          `Unknown format "${format}". Use one of: langchain, llamaindex, auto`,
        );
      }
      const ir = parseExternalPrompt(content, format);
      const variables = extractExternalVariables(content);
      return jsonResponse({
        format: ir.tags?.source ?? format,
        variables,
        template: (ir.intent?.goal ?? "").slice(0, 4000),
        irId: ir.id,
        sourceHash: ir.sourceHash,
        outputLanguage: ir.outputLanguage,
      });
    },
  },
  {
    name: "studio_optimize_budget",
    description:
      "Trim a prompt to fit within a token budget, cutting at the last sentence/word boundary before the limit. Deterministic, no model call.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Prompt text to trim" },
        maxTokens: {
          type: "integer",
          minimum: 1,
          description: "Maximum tokens to allow",
        },
      },
      required: ["text", "maxTokens"],
    },
    execute: async (args) => {
      const text = requireString(args, "text");
      const maxTokens = Number(args.maxTokens);
      if (!Number.isFinite(maxTokens) || maxTokens < 1) {
        throw new Error("maxTokens must be a positive integer");
      }
      const optimized = optimizeForBudget(text, Math.floor(maxTokens));
      return jsonResponse({
        originalTokens: estimateTokensSimple(text),
        optimizedTokens: estimateTokensSimple(optimized),
        maxTokens: Math.floor(maxTokens),
        optimized,
        changed: optimized !== text,
      });
    },
  },
  {
    name: "studio_estimate_tokens",
    description:
      "Conservative token estimate for a prompt (characters/4 vs words*1.4). Deterministic, no model call.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Text to estimate" },
        budget: {
          type: "integer",
          minimum: 1,
          default: 4000,
          description: "Budget to compare against",
        },
      },
      required: ["text"],
    },
    execute: async (args) => {
      const text = requireString(args, "text");
      const budget =
        typeof args.budget === "number" && args.budget > 0
          ? Math.floor(args.budget)
          : DEFAULT_TOKEN_BUDGET;
      const estimate = estimateTokens(text, budget);
      return jsonResponse(estimate);
    },
  },
  {
    name: "studio_explain",
    description:
      "Plain-language explanation of a compiled prompt's structure (goal, audience, constraints, success criteria, target, output language). No model call.",
    inputSchema: {
      type: "object",
      properties: {
        ir: { type: "object", description: "PromptIR to explain" },
      },
      required: ["ir"],
    },
    execute: async (args) => {
      const ir = validateIR(args.ir);
      return jsonResponse({ explanation: explainPrompt(ir) });
    },
  },
  {
    name: "studio_lineage",
    description:
      "Inspect or extend the provenance lineage of a PromptIR. action=get returns the chain; action=append adds a transform entry.",
    inputSchema: {
      type: "object",
      properties: {
        ir: { type: "object", description: "PromptIR" },
        action: {
          type: "string",
          enum: ["get", "append"],
          default: "get",
        },
        parentId: { type: "string", description: "Parent IR id (for append)" },
        transform: { type: "string", description: "Transform name (for append)" },
        version: { type: "integer", description: "Optional version (for append)" },
      },
      required: ["ir"],
    },
    execute: async (args) => {
      const ir = validateIR(args.ir);
      const action = optionalString(args, "action") || "get";
      if (action === "get") {
        const chain = getLineage(ir);
        return jsonResponse({
          depth: lineageDepth(ir),
          rootParent: rootParent(ir),
          hasCompile: hasTransform(ir, "compile"),
          entries: chain,
        });
      }
      if (action === "append") {
        const parentId = requireString(args, "parentId");
        const transform = requireString(args, "transform");
        const updated = appendLineage(ir, {
          parentId,
          transform,
          version:
            typeof args.version === "number" ? args.version : undefined,
        });
        return jsonResponse({
          irId: updated.id,
          depth: lineageDepth(updated),
          entries: getLineage(updated),
        });
      }
      throw new Error(`Unknown lineage action: ${action}`);
    },
  },
  {
    name: "studio_register_target",
    description:
      "Register a custom output target in the in-process target plugin registry. Built-in targets cannot be overridden.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "object",
          description: "TargetDefinition to register",
          properties: {
            id: { type: "string" },
            version: { type: "string" },
            name: { type: "string" },
            description: { type: "string" },
            template: { type: "string" },
            requiredFields: { type: "array", items: { type: "string" } },
            optionalFields: { type: "array", items: { type: "string" } },
            constraints: { type: "object" },
          },
          required: ["id", "version", "name", "description", "template"],
        },
      },
      required: ["target"],
    },
    execute: async (args) => {
      const raw = args.target;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new Error("target is required and must be an object");
      }
      const t = raw as Record<string, unknown>;
      const def: TargetDefinition = {
        id: String(t.id ?? "").trim(),
        version: String(t.version ?? "").trim(),
        name: String(t.name ?? "").trim(),
        description: String(t.description ?? "").trim(),
        template: String(t.template ?? ""),
        requiredFields: Array.isArray(t.requiredFields)
          ? t.requiredFields.map(String)
          : [],
        optionalFields: Array.isArray(t.optionalFields)
          ? t.optionalFields.map(String)
          : [],
        constraints:
          t.constraints && typeof t.constraints === "object" && !Array.isArray(t.constraints)
            ? (t.constraints as TargetDefinition["constraints"])
            : {},
      };
      const result = registerTarget(def);
      if (!result.ok) {
        throw new Error(result.reason || "registration failed");
      }
      return jsonResponse({
        registered: true,
        id: def.id,
        isCustom: isCustomTarget(def.id),
        totalTargets: listTargetIds().length,
      });
    },
  },
  {
    name: "studio_unregister_target",
    description: "Unregister a previously registered custom target by id.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Target id to unregister" },
      },
      required: ["id"],
    },
    execute: async (args) => {
      const id = requireString(args, "id");
      const removed = unregisterTarget(id);
      if (!removed) {
        throw new Error(`Target "${id}" is not a registered custom target`);
      }
      return jsonResponse({ unregistered: true, id });
    },
  },
  {
    name: "studio_hash",
    description:
      "Compute a deterministic SHA-256 hex digest of a string. Browser-safe pure JS.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Text to hash" },
      },
      required: ["text"],
    },
    execute: async (args) => {
      const text = requireString(args, "text");
      return jsonResponse({ sha256: sha256Hex(text) });
    },
  },
  {
    name: "studio_validate_ir",
    description:
      "Validate a PromptIR object against the schema. Returns ok=true when valid.",
    inputSchema: {
      type: "object",
      properties: {
        ir: { type: "object", description: "PromptIR to validate" },
      },
      required: ["ir"],
    },
    execute: async (args) => {
      const result = validatePromptIR(args.ir as PromptIR);
      return jsonResponse({ ok: result.valid, ...result });
    },
  },
];

// ============================================================================
// Resources
// ============================================================================

export const STUDIO_RESOURCES: StudioResource[] = [
  {
    uri: "mcp://studio/targets",
    name: "Target Catalog",
    description: "Available output targets with their constraints",
    getMimetype: () => "application/json",
    getContent: async () => JSON.stringify(getAllTargets(), null, 2),
  },
  {
    uri: "mcp://studio/rubric",
    name: "Structural Rubric",
    description: "Structural dimensions, lint rules, and verdict thresholds",
    getMimetype: () => "application/json",
    getContent: async () =>
      JSON.stringify(
        {
          rubricVersion: "1.0.0",
          dimensions: RUBRIC_DIMENSIONS,
          maxScore: RUBRIC_MAX_SCORE,
          lintRules: LINT_RULES.map((rule) => ({
            id: rule.id,
            label: rule.label,
            weight: rule.weight,
            severity: rule.severity,
            fix: rule.fix,
          })),
          lintThresholds: LINT_VERDICT_THRESHOLDS,
          mode: "deterministic_structural",
        },
        null,
        2,
      ),
  },
  {
    uri: "mcp://studio/prompts",
    name: "Prompt Library",
    description: "Prompts saved in the local library",
    getMimetype: () => "application/json",
    getContent: async () => {
      const prompts = await storage.listPrompts();
      return JSON.stringify({ prompts }, null, 2);
    },
  },
];

// ============================================================================
// Prompt templates
// ============================================================================

export const STUDIO_PROMPTS: StudioPromptTemplate[] = [
  {
    name: "turn-notes-into-prompt",
    description: "Turn rough notes into a structured prompt",
    arguments: [
      { name: "notes", description: "Raw notes", required: true },
      { name: "target", description: "Target id", required: false },
    ],
    getPrompt: (args) =>
      [
        "Use studio_compile on the notes below.",
        `Target: ${args.target || "chat_completion"}`,
        "",
        "Notes:",
        args.notes || "",
        "",
        "Return the rendered prompt and the lint summary. Do not summarise the notes.",
      ].join("\n"),
  },
  {
    name: "conversation-to-project-instructions",
    description: "Turn a team conversation into project instructions",
    arguments: [
      { name: "conversation", description: "Conversation text", required: true },
    ],
    getPrompt: (args) =>
      [
        "Extract persistent project context from the conversation below.",
        "Sections: Context, Stack, Conventions, Session state.",
        "",
        args.conversation || "",
      ].join("\n"),
  },
  {
    name: "improve-this-prompt",
    description: "Inspect an existing prompt and improve it",
    arguments: [
      { name: "prompt", description: "Existing prompt", required: true },
      { name: "feedback", description: "Feedback", required: false },
    ],
    getPrompt: (args) =>
      [
        "1. Call studio_lint on the prompt below.",
        "2. Call studio_refine with the feedback.",
        "3. Report the score before and after.",
        "",
        "Prompt:",
        args.prompt || "",
        "",
        `Feedback: ${args.feedback || "make it more specific"}`,
      ].join("\n"),
  },
];

// ============================================================================
// Server
// ============================================================================

const server = new Server(
  { name: "prompt-studio", version: "0.2.0" },
  { capabilities: { tools: {}, resources: {}, prompts: {} } },
);

server.setRequestHandler(ListToolsRequestSchema as never, (async () => ({
  tools: STUDIO_TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  })),
})) as never);

server.setRequestHandler(CallToolRequestSchema as never, (async (request: {
  params: { name: string; arguments?: Record<string, unknown> };
}) => {
  const tool = STUDIO_TOOLS.find((t) => t.name === request.params.name);
  if (!tool) {
    return errorResponse(new Error(`Unknown tool: ${request.params.name}`));
  }
  try {
    return await tool.execute(request.params.arguments || {});
  } catch (error) {
    return errorResponse(error);
  }
}) as never);

server.setRequestHandler(ListResourcesRequestSchema as never, (async () => ({
  resources: STUDIO_RESOURCES.map((resource) => ({
    uri: resource.uri,
    name: resource.name,
    description: resource.description,
    mimeType: resource.getMimetype(),
  })),
})) as never);

server.setRequestHandler(ReadResourceRequestSchema as never, (async (request: {
  params: { uri: string };
}) => {
  const resource = STUDIO_RESOURCES.find(
    (r) => r.uri === request.params.uri,
  );
  if (!resource) {
    throw new Error(`Resource not found: ${request.params.uri}`);
  }
  return {
    contents: [
      {
        uri: resource.uri,
        mimeType: resource.getMimetype(),
        text: await resource.getContent(),
      },
    ],
  };
}) as never);

server.setRequestHandler(ListPromptsRequestSchema as never, (async () => ({
  prompts: STUDIO_PROMPTS.map((prompt) => ({
    name: prompt.name,
    description: prompt.description,
    arguments: prompt.arguments,
  })),
})) as never);

server.setRequestHandler(GetPromptRequestSchema as never, (async (request: {
  params: { name: string; arguments?: Record<string, string> };
}) => {
  const prompt = STUDIO_PROMPTS.find((p) => p.name === request.params.name);
  if (!prompt) {
    throw new Error(`Prompt not found: ${request.params.name}`);
  }
  return {
    description: prompt.description,
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: prompt.getPrompt(request.params.arguments || {}),
        },
      },
    ],
  };
}) as never);

// ============================================================================
// Entry point
// ============================================================================

const entry = process.argv[1] || "";
const isMainEntry = entry.endsWith("index.js") || entry.endsWith("index.ts");

if (isMainEntry) {
  const transport = new StdioServerTransport();
  server.connect(transport).catch((error) => {
    process.stderr.write(`prompt-studio MCP failed to start: ${String(error)}\n`);
    process.exitCode = 1;
  });
}

/** Execute a tool by name (used by the skill package and by tests). */
export async function executeStudioTool(
  name: string,
  args: Record<string, unknown> = {},
): Promise<StudioToolResponse> {
  const tool = STUDIO_TOOLS.find((t) => t.name === name);
  if (!tool) {
    return errorResponse(new Error(`Unknown tool: ${name}`));
  }
  try {
    return await tool.execute(args);
  } catch (error) {
    return errorResponse(error);
  }
}

export { server };
