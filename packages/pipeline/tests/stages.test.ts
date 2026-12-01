/**
 * Pipeline Stage Tests
 * Tests for understand, compile, critique, and other pipeline stages
 */

import { describe, it, beforeEach } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  createPipelineContext,
  understandStage,
  compileStage,
  critiqueStage,
  premiseAuditStage,
  gapResolutionStage,
  targetPlanningStage,
  reviseStage,
  packageStage,
  type PipelineContext,
} from "../dist/index.js";

// Stages accept a StageInput wrapper ({ ir, traceId, input?, context? }) and
// return a StageOutput wrapper ({ ir, assumptions, ... }). These helpers wrap
// the test IR and unwrap the returned IR for assertions.

function toInput(ir: unknown, traceId = "test-trace") {
  return { ir, traceId };
}

function runStage(stage: any, ir: unknown, context: PipelineContext) {
  return stage.run(toInput(ir), context);
}

const NOW = new Date().toISOString();

function baseIR(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: "1.0.0",
    id: "ir_test",
    sourceHash: "hash",
    outputLanguage: "en",
    target: { id: "chat_completion", version: "1.0.0" },
    tags: {},
    createdAt: NOW,
    updatedAt: NOW,
    intent: {
      goal: "Write a blog post about TypeScript",
      audience: "Developers",
      successCriteria: "Clear examples and working code",
      constraints: [
        { description: "Length: 500 words", source: "user", confidence: 1.0 },
      ],
      preferences: [
        { description: "Professional tone", source: "user", weight: 8 },
        { description: "Technical style", source: "user", weight: 7 },
      ],
      nonGoals: [],
      knownUnknowns: [],
      contradictions: [],
      failureModes: [],
    },
    ...overrides,
  };
}

describe("Pipeline Stages", () => {
  let context: PipelineContext;

  beforeEach(() => {
    context = createPipelineContext({
      mode: "quick",
      outputLanguage: "en",
    });
  });

  describe("understandStage", () => {
    it("should extract intent from simple input", async () => {
      const input = "Write a summary of this article about climate change.";
      const result = await understandStage.run(
        toInput({
          ...baseIR({ sourceHash: input, intent: {} as any }),
        }),
        context,
      );

      assert.ok(result.ir);
      assert.ok(result.ir.intent);
      assert.ok(result.ir.intent.goal);
      assert.ok(Array.isArray(result.assumptions));
    });

    it("should detect English input", async () => {
      const result = await understandStage.run(
        toInput({
          ...baseIR({ sourceHash: "Write a blog post", intent: {} as any }),
        }),
        context,
      );
      assert.ok(result.ir);
      assert.ok(result.ir.intent);
      assert.equal(result.ir.outputLanguage, "en");
    });

    it("should identify gaps in vague input", async () => {
      const result = await understandStage.run(
        toInput({
          ...baseIR({ sourceHash: "Help me", intent: {} as any }),
        }),
        context,
      );
      assert.ok(result.assumptions.length > 0);
    });

    it("should handle guided mode with blocking questions", async () => {
      const guidedContext = createPipelineContext({
        mode: "guided",
        outputLanguage: "en",
      });
      const result = await understandStage.run(
        toInput({
          ...baseIR({ sourceHash: "Something vague", intent: {} as any }),
        }),
        guidedContext,
      );
      assert.ok(result.ir);
      assert.ok(Array.isArray(result.ir.intent.knownUnknowns));
    });

    it("should extract success criteria from explicit requirements", async () => {
      const input =
        "Write a README. Success criteria: clear installation instructions, usage examples, and API docs.";
      const result = await understandStage.run(
        toInput({
          ...baseIR({ sourceHash: input, intent: {} as any }),
        }),
        context,
      );
      assert.ok(result.ir);
      assert.ok(result.ir.intent);
    });
  });

  describe("premiseAuditStage", () => {
    it("should flag problematic approaches", async () => {
      const ir = baseIR({
        intent: {
          goal: "Build a quantum encryption system from scratch",
          audience: "Engineers",
          successCriteria: "A working prototype",
          constraints: [],
          preferences: [],
          nonGoals: [],
          knownUnknowns: [],
          contradictions: [],
          failureModes: [],
        },
      });

      const result = await premiseAuditStage.run(toInput(ir), context);
      assert.ok(result);
      assert.ok(result.ir);
    });
  });

  describe("gapResolutionStage", () => {
    it("should fill gaps with defaults in quick mode", async () => {
      const ir = baseIR({
        target: { id: "markdown_prompt", version: "1.0.0" },
        intent: {
          goal: "Test goal that is sufficiently long here",
          audience: "",
          successCriteria: "",
          constraints: [],
          preferences: [],
          nonGoals: [],
          knownUnknowns: [
            {
              description: "Audience not specified",
              blocking: false,
              defaultValue: "General audience",
              confidence: 0.8,
            },
          ],
          contradictions: [],
          failureModes: [],
        },
      });

      const result = await gapResolutionStage.run(toInput(ir), context);
      assert.ok(result.ir);
      // The audience gap should be resolved by being added to constraints/preferences
      const resolved = result.ir.resolvedGaps ?? [];
      assert.ok(resolved.length > 0);
      const applied =
        (result.ir.intent.constraints?.length ?? 0) +
        (result.ir.intent.preferences?.length ?? 0);
      assert.ok(applied >= 1);
    });
  });

  describe("targetPlanningStage", () => {
    it("should select appropriate target for system prompt request", async () => {
      const ir = baseIR({
        intent: {
          goal: "Create a system prompt for a helpful assistant",
          audience: "AI system",
          successCriteria: "A reusable system prompt",
          constraints: [],
          preferences: [],
          nonGoals: [],
          knownUnknowns: [],
          contradictions: [],
          failureModes: [],
        },
      });

      const result = await targetPlanningStage.run(toInput(ir), context);
      assert.ok(result.ir);
      assert.ok(result.ir.target);
    });
  });

  describe("compileStage", () => {
    it("should produce rendered output", async () => {
      const ir = baseIR({
        target: { id: "markdown_prompt", version: "1.0.0" },
        intent: {
          goal: "Write a blog post about TypeScript",
          audience: "Developers",
          successCriteria: "Clear examples and working code",
          constraints: [
            {
              description: "Length: 500 words",
              source: "user",
              confidence: 1.0,
            },
          ],
          preferences: [
            { description: "Professional tone", source: "user", weight: 8 },
            { description: "Technical style", source: "user", weight: 7 },
          ],
          nonGoals: [],
          knownUnknowns: [],
          contradictions: [],
          failureModes: [],
        },
      });

      const result = await compileStage.run(toInput(ir), context);
      assert.ok(result.ir.rendered);
      assert.ok(result.ir.rendered.length > 0);
    });

    it("should produce different output for different targets", async () => {
      const mdIR = baseIR({
        target: { id: "markdown_prompt", version: "1.0.0" },
      });
      const xmlIR = baseIR({
        target: { id: "chat_completion", version: "1.0.0" },
      });

      const mdResult = await compileStage.run(toInput(mdIR), context);
      const xmlResult = await compileStage.run(toInput(xmlIR), context);

      assert.notEqual(mdResult.ir.rendered, xmlResult.ir.rendered);
    });
  });

  describe("critiqueStage", () => {
    it("should score the prompt", async () => {
      const ir = baseIR({
        target: { id: "markdown_prompt", version: "1.0.0" },
        rendered:
          "# Blog Post\n\nWrite about TypeScript with clear examples and working code.",
      });

      const result = await critiqueStage.run(toInput(ir), context);
      assert.ok(result.ir.critiqueResult);
      assert.ok(typeof result.ir.critiqueResult.overallScore === "number");
      assert.ok(result.ir.critiqueResult.verdict);
    });
  });

  describe("reviseStage", () => {
    it("should improve prompt based on critique", async () => {
      const ir = baseIR({
        target: { id: "markdown_prompt", version: "1.0.0" },
        rendered: "Write about TypeScript.",
        critiqueResult: {
          rubricVersion: "1.0.0",
          scores: {
            intent_fidelity: 3,
            completeness: 2,
            unambiguity: 4,
            economy: 4,
            robustness: 3,
            verifiability: 3,
            format_clarity: 4,
            model_fit: 4,
            honesty: 5,
            safety_stakes: 5,
          },
          overallScore: 37,
          verdict: "revise",
          issues: [
            {
              dimension: "completeness",
              severity: "error",
              description: "Missing success criteria details",
              fix: "Add more specific criteria",
              autoFixable: true,
            },
          ],
          deterministic: [],
          createdAt: NOW,
        },
      });

      const result = await reviseStage.run(toInput(ir), context);
      assert.ok(result.ir);
      assert.ok(result.ir.rendered);
    });
  });
});

describe("Pipeline Context", () => {
  it("should create context with defaults", () => {
    const ctx = createPipelineContext({ mode: "quick", outputLanguage: "en" });
    assert.ok(ctx);
    assert.equal(ctx.mode, "quick");
    assert.equal(ctx.outputLanguage, "en");
  });

  it("should create guided mode context", () => {
    const ctx = createPipelineContext({ mode: "guided", outputLanguage: "en" });
    assert.ok(ctx);
    assert.equal(ctx.mode, "guided");
    assert.equal(ctx.outputLanguage, "en");
  });
});
