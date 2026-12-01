/**
 * Storage Tests
 * Tests for the JSON storage adapter
 */

import { strict as assert } from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  createJSONRepository,
  type PromptStudioRepository,
} from "../dist/index.js";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("JSON Storage Repository", () => {
  let repo: PromptStudioRepository;
  let tempPath: string;

  beforeEach(() => {
    // Use a temp file path instead of :memory:
    tempPath = join(tmpdir(), `test-storage-${Date.now()}.json`);
    repo = createJSONRepository(tempPath);
  });

  describe("Prompts", () => {
    it("should create and retrieve a prompt", async () => {
      const promptId = await repo.createPrompt({
        id: "prompt-1",
        title: "Test Prompt",
        content: "Some prompt content",
        targetId: "markdown_prompt",
        status: "completed",
        tags: ["test", "unit"],
      });

      assert.equal(promptId, "prompt-1");

      const retrieved = await repo.getPrompt("prompt-1");
      assert.ok(retrieved);
      assert.equal(retrieved.title, "Test Prompt");
    });

    it("should list prompts with filters", async () => {
      await repo.createPrompt({
        id: "prompt-1",
        title: "TypeScript Prompt",
        content: "TS content",
        targetId: "chat_completion",
        status: "completed",
        tags: ["typescript"],
      });

      await repo.createPrompt({
        id: "prompt-2",
        title: "Python Prompt",
        content: "Python content",
        targetId: "markdown_prompt",
        status: "draft",
        tags: ["python"],
      });

      const tsPrompts = await repo.listPrompts({ targetId: "chat_completion" });
      assert.equal(tsPrompts.length, 1);
      assert.equal(tsPrompts[0].id, "prompt-1");

      const all = await repo.listPrompts();
      assert.equal(all.length, 2);
    });

    it("should delete a prompt", async () => {
      await repo.createPrompt({
        id: "prompt-delete",
        title: "Delete Me",
        content: "To be deleted",
        targetId: "markdown_prompt",
        status: "draft",
        tags: [],
      });

      await repo.deletePrompt("prompt-delete");
      const result = await repo.getPrompt("prompt-delete");
      assert.equal(result, null);
    });

    it("should update a prompt", async () => {
      await repo.createPrompt({
        id: "prompt-update",
        title: "Original",
        content: "Original content",
        targetId: "markdown_prompt",
        status: "draft",
        tags: [],
      });

      const updated = await repo.updatePrompt("prompt-update", {
        title: "Updated",
        status: "completed",
      });
      assert.equal(updated.title, "Updated");
      assert.equal(updated.status, "completed");
    });
  });

  describe("Understandings", () => {
    it("should create and retrieve an understanding", async () => {
      const understandingId = await repo.createUnderstanding({
        id: "understand-1",
        promptId: "prompt-1",
        intent: {
          goal: "Test goal",
          audience: "Test audience",
          successCriteria: ["Test criterion"],
          constraints: [],
          preferences: {},
        },
        assumptions: [],
        blockingQuestions: [],
        metadata: {},
      });

      assert.equal(understandingId, "understand-1");

      const retrieved = await repo.getUnderstanding("understand-1");
      assert.ok(retrieved);
      assert.equal(retrieved.intent.goal, "Test goal");
    });
  });

  describe("Versions", () => {
    it("should create a version history", async () => {
      const v1Id = await repo.createVersion({
        id: "version-1",
        promptId: "prompt-1",
        version: 1,
        description: "Initial version",
        irSnapshot: { schemaVersion: "1.0", sourceHash: "hash1" },
      });

      assert.equal(v1Id, "version-1");

      const versions = await repo.listVersions("prompt-1");
      assert.equal(versions.length, 1);
      assert.equal(versions[0].version, 1);
    });

    it("should support restore-as-new with parentId chain", async () => {
      const v1Id = await repo.createVersion({
        id: "version-1",
        promptId: "prompt-1",
        version: 1,
        description: "Original",
        irSnapshot: { schemaVersion: "1.0" },
      });

      const v2Id = await repo.createVersion({
        id: "version-2",
        promptId: "prompt-1",
        version: 2,
        parentId: "version-1",
        description: "Restored from v1",
        irSnapshot: { schemaVersion: "1.0", sourceHash: "modified" },
        forkedFrom: "version-1",
      });

      assert.equal(v1Id, "version-1");
      assert.equal(v2Id, "version-2");

      const v2 = await repo.getVersion("version-2");
      assert.ok(v2);
      assert.equal(v2.parentId, "version-1");
      assert.equal(v2.forkedFrom, "version-1");
    });
  });

  describe("Critiques", () => {
    it("should create and retrieve a critique", async () => {
      const critique = await repo.createCritique({
        id: "critique-1",
        promptId: "prompt-1",
        scores: {
          intent_fidelity: 4,
          completeness: 3,
          unambiguity: 4,
          economy: 4,
          robustness: 3,
          verifiability: 4,
          format_clarity: 4,
          model_fit: 4,
          honesty: 5,
          safety: 5,
        },
        overallScore: 40,
        verdict: "pass",
        issues: [],
      });

      assert.ok(critique);

      const retrieved = await repo.getCritique("critique-1");
      assert.ok(retrieved);
      assert.equal(retrieved.overallScore, 40);
      assert.equal(retrieved.verdict, "pass");
    });
  });

  describe("Projects", () => {
    it("should create and list projects", async () => {
      await repo.createProject({
        id: "project-1",
        name: "My Project",
        description: "A test project",
        tags: ["test"],
      });

      const projects = await repo.listProjects();
      assert.ok(projects.length > 0);
      assert.equal(projects[0].name, "My Project");
    });
  });

  describe("Test Runs", () => {
    it("should create a test run lifecycle", async () => {
      const testRunId = await repo.createTestRun({
        id: "testrun-1",
        promptId: "prompt-1",
        status: "pending",
        iterations: 5,
      });

      assert.equal(testRunId, "testrun-1");

      const created = await repo.getTestRun("testrun-1");
      assert.ok(created);
      assert.equal(created.status, "pending");

      const updated = await repo.updateTestRun("testrun-1", {
        status: "completed",
        results: [{ iteration: 1, output: "result" }],
      });
      assert.equal(updated.status, "completed");
    });
  });

  describe("Stats", () => {
    it("should return stats", async () => {
      const stats = await repo.getStats();
      assert.ok(stats);
      assert.ok(typeof stats.totalPrompts === "number");
      assert.ok(typeof stats.totalTestRuns === "number");
    });
  });
});
