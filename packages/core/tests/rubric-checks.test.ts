/**
 * Rubric & Checks Tests
 * Tests for the 10-dimension rubric and deterministic checks
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  DEFAULT_RUBRIC,
  RUBRIC_DIMENSIONS,
  scorePromptIR,
  type Rubric,
} from "../dist/rubric.js";
import {
  runDeterministicChecks,
  DET_CHECKS,
  type PromptIR,
  type CheckResult,
} from "../dist/checks.js";

describe("Rubric", () => {
  describe("RUBRIC_DIMENSIONS", () => {
    it("should have exactly 10 dimensions", () => {
      assert.equal(RUBRIC_DIMENSIONS.length, 10);
    });

    it("each dimension should have required properties", () => {
      for (const dim of RUBRIC_DIMENSIONS) {
        assert.ok(dim.id);
        assert.ok(dim.name);
        assert.ok(dim.description);
        assert.equal(dim.maxScore, 5);
      }
    });

    it("should total 50 points", () => {
      const total = RUBRIC_DIMENSIONS.reduce((sum, d) => sum + d.maxScore, 0);
      assert.equal(total, 50);
    });

    it("should include all required dimensions", () => {
      const ids = RUBRIC_DIMENSIONS.map((d) => d.id);
      assert.ok(ids.includes("intent_fidelity"));
      assert.ok(ids.includes("completeness"));
      assert.ok(ids.includes("unambiguity"));
      assert.ok(ids.includes("economy"));
      assert.ok(ids.includes("robustness"));
      assert.ok(ids.includes("verifiability"));
      assert.ok(ids.includes("format_clarity"));
      assert.ok(ids.includes("model_fit"));
      assert.ok(ids.includes("honesty"));
      assert.ok(ids.includes("safety_stakes"));
    });
  });

  describe("DEFAULT_RUBRIC", () => {
    it("should be defined", () => {
      assert.ok(DEFAULT_RUBRIC);
      assert.equal(DEFAULT_RUBRIC.version, 1);
    });

    it("should have 10 dimensions", () => {
      assert.equal(DEFAULT_RUBRIC.dimensions.length, 10);
    });
  });

  describe("scorePromptIR", () => {
    it("should return a CritiqueResult with valid structure", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Write a technical blog post",
          audience: "Developers",
          successCriteria: ["Clear", "Well-structured"],
          constraints: [],
          preferences: { tone: "professional", style: "technical" },
        },
        target: "markdown_prompt",
        mode: "quick",
        rendered: "# Blog Post\n\nWrite about TypeScript...",
      };

      const result = scorePromptIR(ir);
      assert.ok(result);
      assert.ok(result.scores);
      assert.ok(typeof result.overallScore === "number");
      assert.ok(result.verdict);
      assert.ok(Array.isArray(result.issues));
    });

    it("should return overall score between 0 and 50", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Test",
          audience: "Test",
          successCriteria: [],
          constraints: [],
          preferences: {},
        },
        target: "markdown_prompt",
        mode: "quick",
        rendered: "Some content",
      };

      const result = scorePromptIR(ir);
      assert.ok(result.overallScore >= 0 && result.overallScore <= 50);
    });
  });
});

describe("Deterministic Checks", () => {
  describe("runDeterministicChecks", () => {
    it("should return array of check results", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Test",
          audience: "Test",
          successCriteria: [],
          constraints: [],
          preferences: {},
        },
        target: "markdown_prompt",
        mode: "quick",
        rendered: "Test content",
      };

      const results = runDeterministicChecks(ir);
      assert.ok(Array.isArray(results));
      assert.ok(results.length > 0);
    });

    it("should detect unfilled placeholders", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Test",
          audience: "Test",
          successCriteria: [],
          constraints: [],
          preferences: {},
        },
        target: "markdown_prompt",
        mode: "quick",
        rendered: "Hello {{name}}, please complete {{task}}",
      };

      const results = runDeterministicChecks(ir);
      const placeholderCheck = results.find(
        (r) => r.checkId === "unfilled_placeholders",
      );
      assert.ok(placeholderCheck);
      assert.ok(!placeholderCheck.passed);
      assert.ok(placeholderCheck.message.includes("placeholder"));
    });

    it("should detect malformed XML", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Test",
          audience: "Test",
          successCriteria: [],
          constraints: [],
          preferences: {},
        },
        target: "chat_completion",
        mode: "quick",
        rendered: "<task><description>Unclosed tag</task>",
      };

      const results = runDeterministicChecks(ir);
      const xmlCheck = results.find((r) => r.checkId === "malformed_xml");
      assert.ok(xmlCheck);
      assert.ok(!xmlCheck.passed);
    });

    it("should detect missing success criteria", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Test",
          audience: "Test",
          successCriteria: [],
          constraints: [],
          preferences: {},
        },
        target: "chat_completion",
        mode: "quick",
        rendered: "Write code that works",
      };

      const results = runDeterministicChecks(ir, {
        requiresSuccessCriteria: true,
      });
      const criteriaCheck = results.find(
        (r) => r.checkId === "missing_success_criteria",
      );
      assert.ok(criteriaCheck);
      assert.ok(!criteriaCheck.passed);
    });

    it("should detect contradictory directives", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Test",
          audience: "Test",
          successCriteria: [],
          constraints: [],
          preferences: {},
        },
        target: "markdown_prompt",
        mode: "quick",
        rendered: "Be concise. Write a comprehensive detailed analysis.",
      };

      const results = runDeterministicChecks(ir);
      const contradictionCheck = results.find(
        (r) => r.checkId === "contradictory_directives",
      );
      assert.ok(contradictionCheck);
      assert.ok(!contradictionCheck.passed);
    });

    it("should pass all checks on well-formed prompt", () => {
      const ir: PromptIR = {
        schemaVersion: "1.0",
        id: "ir_test",
        sourceHash: "hash",
        outputLanguage: "en",
        intent: {
          goal: "Write a blog post",
          audience: "Developers",
          successCriteria: ["Clear structure", "Working examples"],
          constraints: ["Length: 500 words"],
          preferences: { tone: "professional", style: "technical" },
        },
        target: "markdown_prompt",
        mode: "quick",
        rendered:
          "# Blog Post\n\nWrite about TypeScript with clear structure and working examples. Success criteria: clear structure, working examples. Must handle technical concepts clearly. Source: {{source:typescript-handbook}}",
      };

      const results = runDeterministicChecks(ir);
      const failures = results.filter((r) => !r.passed);
      assert.ok(
        failures.length === 0,
        `Should have no failures, got: ${failures.map((f) => f.checkId).join(", ")}`,
      );
    });
  });

  describe("DET_CHECKS", () => {
    it("should define all 8 deterministic checks", () => {
      const checkIds = DET_CHECKS.map((c) => c.id);
      assert.ok(checkIds.includes("unfilled_placeholders"));
      assert.ok(checkIds.includes("malformed_xml"));
      assert.ok(checkIds.includes("missing_success_criteria"));
      assert.ok(checkIds.includes("contradictory_directives"));
      assert.ok(checkIds.includes("length_limits"));
      assert.ok(checkIds.includes("assumption_tags"));
      assert.ok(checkIds.includes("source_references"));
      assert.ok(checkIds.includes("hard_constraints"));
    });
  });
});
