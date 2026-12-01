/**
 * Core IR Tests
 * Tests for Prompt IR schema validation, creation, and serialization
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  validatePromptIR,
  createPromptIR,
  MVP_TARGETS,
} from "../dist/index.js";

describe("Prompt IR", () => {
  describe("validatePromptIR", () => {
    it("should validate a minimal valid IR", () => {
      const ir = createPromptIR(
        "test-hash",
        "en",
        { id: "markdown_prompt", version: "1.0.0" },
        {
          intent: {
            goal: "Write a summary",
            audience: "General audience",
            successCriteria: "Concise and accurate",
            constraints: [],
            preferences: [],
            nonGoals: [],
            knownUnknowns: [],
            contradictions: [],
            failureModes: [],
          },
        },
      );

      const result = validatePromptIR(ir);
      assert.ok(
        result.valid,
        `IR should be valid: ${result.errors?.join(", ")}`,
      );
      assert.ok(!result.errors || result.errors.length === 0);
    });

    it("should reject IR with missing required fields", () => {
      const invalidIR = {
        schemaVersion: "1.0.0",
        // missing sourceHash, outputLanguage, intent, target, createdAt
      } as any;

      const result = validatePromptIR(invalidIR);
      assert.ok(!result.valid);
      assert.ok(result.errors!.length > 0);
    });

    it("should reject IR with invalid target", () => {
      // Create IR with target missing required id
      const invalidIR = {
        schemaVersion: "1.0.0",
        id: "ir_test",
        sourceHash: "test-hash",
        outputLanguage: "en",
        createdAt: new Date().toISOString(),
        target: { version: "1.0.0" }, // missing id
        intent: {
          goal: "Test",
          audience: "Test",
          successCriteria: "Test",
          constraints: [],
          preferences: [],
          nonGoals: [],
          knownUnknowns: [],
          contradictions: [],
          failureModes: [],
        },
      } as any;

      const result = validatePromptIR(invalidIR);
      assert.ok(!result.valid);
      assert.ok(result.errors!.some((e) => e.includes("target.id")));
    });

    it("should reject IR with missing goal", () => {
      const ir = createPromptIR(
        "test-hash",
        "en",
        { id: "markdown_prompt", version: "1.0.0" },
        {
          intent: {
            goal: "",
            audience: "Test",
            successCriteria: "Works",
            constraints: [],
            preferences: [],
            nonGoals: [],
            knownUnknowns: [],
            contradictions: [],
            failureModes: [],
          },
        },
      );

      const result = validatePromptIR(ir);
      assert.ok(!result.valid);
      assert.ok(result.errors!.some((e) => e.includes("goal")));
    });
  });

  describe("createPromptIR", () => {
    it("should create IR with defaults", () => {
      const ir = createPromptIR("abc123", "en", {
        id: "chat_completion",
        version: "1.0.0",
      });

      assert.equal(ir.schemaVersion, "1.0.0");
      assert.equal(ir.sourceHash, "abc123");
      assert.equal(ir.outputLanguage, "en");
      assert.deepEqual(ir.target, { id: "chat_completion", version: "1.0.0" });
      assert.ok(ir.id.startsWith("ir_"));
      assert.ok(ir.createdAt);

      // Check default intent values
      assert.equal(ir.intent.goal, "");
      assert.equal(ir.intent.audience, "");
      assert.equal(ir.intent.successCriteria, "");
      assert.deepEqual(ir.intent.constraints, []);
      assert.deepEqual(ir.intent.preferences, []);
      assert.deepEqual(ir.intent.nonGoals, []);
      assert.deepEqual(ir.intent.knownUnknowns, []);
      assert.deepEqual(ir.intent.contradictions, []);
      assert.deepEqual(ir.intent.failureModes, []);
    });

    it("should accept full options", () => {
      const ir = createPromptIR(
        "abc123",
        "en",
        { id: "markdown_prompt", version: "1.0.0" },
        {
          intent: {
            goal: "Test goal",
            audience: "Developers",
            successCriteria: "Works",
            constraints: [],
            preferences: [],
            nonGoals: [],
            knownUnknowns: [],
            contradictions: [],
            failureModes: [],
          },
        },
      );

      assert.equal(ir.schemaVersion, "1.0.0");
      assert.equal(ir.sourceHash, "abc123");
      assert.equal(ir.outputLanguage, "en");
      assert.deepEqual(ir.target, { id: "markdown_prompt", version: "1.0.0" });
      assert.equal(ir.intent.goal, "Test goal");
      assert.equal(ir.intent.audience, "Developers");
      assert.equal(ir.id.startsWith("ir_"), true);
      assert.ok(ir.createdAt);
    });
  });

  describe("MVP_TARGETS", () => {
    it("should have exactly 5 MVP targets", () => {
      const targetCount = Object.keys(MVP_TARGETS).length;
      assert.equal(targetCount, 5);
    });

    it("should include all required target types", () => {
      const targetIds = Object.keys(MVP_TARGETS);
      assert.ok(targetIds.includes("chat_completion"));
      assert.ok(targetIds.includes("system_prompt"));
      assert.ok(targetIds.includes("project_instructions"));
      assert.ok(targetIds.includes("markdown_prompt"));
      assert.ok(targetIds.includes("two_step_chain"));
    });

    it("each target should have required properties", () => {
      for (const [id, target] of Object.entries(MVP_TARGETS)) {
        assert.ok(target.id, `Target ${id} should have id`);
        assert.ok(target.name, `Target ${id} should have name`);
        assert.ok(target.description, `Target ${id} should have description`);
        assert.ok(target.template, `Target ${id} should have template`);
        assert.ok(
          Array.isArray(target.requiredFields),
          `Target ${id} should have requiredFields array`,
        );
      }
    });
  });
});
