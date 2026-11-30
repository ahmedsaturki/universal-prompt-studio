/**
 * Export Format Tests
 * Tests for all 5 export format renderers
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  renderPlain,
  renderMarkdown,
  renderXml,
  renderJson,
  renderProjectInstructions,
  exportPrompt,
} from "../dist/export.js";

const mockIR = {
  schemaVersion: "1.0.0",
  id: "ir_test123",
  sourceHash: "hash123",
  outputLanguage: "en",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  intent: {
    goal: "Write a technical blog post about TypeScript",
    audience: "Intermediate developers",
    successCriteria: "Clear examples, Accurate information, Well-structured",
    constraints: [
      { description: "Length: 1000 words", source: "user", confidence: 1 },
    ],
    preferences: [
      { description: "professional tone", source: "user", weight: 8 },
    ],
    nonGoals: [],
    knownUnknowns: [],
    contradictions: [],
    failureModes: [],
  },
  target: { id: "markdown_prompt", version: "1.0.0" },
  tags: {},
  rendered: "# TypeScript Blog Post\n\nWrite about TypeScript...",
  provenance: [],
};

describe("Export Formats", () => {
  describe("renderPlain", () => {
    it("should render plain text with all sections", () => {
      const result = renderPlain(mockIR, {
        title: "Blog Post",
        description: "A blog post",
      });
      const output = result.content;
      assert.ok(typeof output === "string");
      assert.ok(output.length > 0);
      assert.ok(output.includes("Blog Post"));
      assert.ok(output.includes("technical blog post"));
      assert.ok(output.includes("Intermediate developers"));
    });
  });

  describe("renderMarkdown", () => {
    it("should render markdown with headings", () => {
      const result = renderMarkdown(mockIR, {
        title: "Blog Post",
        description: "A blog post",
      });
      const output = result.content;
      assert.ok(typeof output === "string");
      assert.ok(output.includes("#"));
      assert.ok(output.includes("Blog Post"));
    });

    it("should include goal, audience, and success criteria", () => {
      const result = renderMarkdown(mockIR);
      const output = result.content;
      assert.ok(output.includes("Goal"));
      assert.ok(output.includes("Audience"));
      assert.ok(output.includes("Success Criteria"));
    });
  });

  describe("renderXml", () => {
    it("should render Claude Task Prompt XML with all required tags", () => {
      const result = renderXml(mockIR, {
        title: "Blog Post",
        description: "A blog post",
      });
      const output = result.content;
      assert.ok(output.includes("<context>"));
      assert.ok(output.includes("<task>"));
      assert.ok(output.includes("<success_criteria>"));
      assert.ok(output.includes("<output_format>"));
    });

    it("should include goal in context", () => {
      const result = renderXml(mockIR);
      const output = result.content;
      assert.ok(output.includes("technical blog post about TypeScript"));
    });

    it("should include success criteria", () => {
      const result = renderXml(mockIR);
      const output = result.content;
      assert.ok(output.includes("Clear examples"));
      assert.ok(output.includes("Accurate information"));
    });

    it("should not include unfilled placeholders", () => {
      const result = renderXml(mockIR);
      const output = result.content;
      assert.ok(!output.includes("{{"));
    });
  });

  describe("renderJson", () => {
    it("should render valid JSON", () => {
      const result = renderJson(mockIR);
      const output = result.content;
      const parsed = JSON.parse(output);
      assert.ok(parsed);
      assert.ok(parsed.schemaVersion === "1.0.0");
      assert.ok(parsed.id);
    });

    it("should include rendered output", () => {
      const result = renderJson(mockIR);
      const output = result.content;
      const parsed = JSON.parse(output);
      assert.ok(parsed.rendered);
    });
  });

  describe("renderProjectInstructions", () => {
    it("should render markdown with context, conventions, targets, rubric", () => {
      const result = renderProjectInstructions(mockIR, {
        title: "Project",
        description: "Test project",
      });
      const output = result.content;
      assert.ok(typeof output === "string");
      assert.ok(output.includes("Context") || output.includes("context"));
      assert.ok(
        output.includes("Conventions") || output.includes("conventions"),
      );
      assert.ok(output.includes("Targets") || output.includes("targets"));
    });
  });

  describe("exportPrompt dispatcher", () => {
    it("should dispatch to correct format", () => {
      const plain = exportPrompt(mockIR, "plain", {
        title: "Test",
        description: "Test",
      });
      const markdown = exportPrompt(mockIR, "markdown", {
        title: "Test",
        description: "Test",
      });
      const xml = exportPrompt(mockIR, "xml", {
        title: "Test",
        description: "Test",
      });
      const json = exportPrompt(mockIR, "json", {
        title: "Test",
        description: "Test",
      });
      const projectInstructions = exportPrompt(mockIR, "project-instructions", {
        title: "Test",
        description: "Test",
      });

      assert.ok(typeof plain.content === "string");
      assert.ok(typeof markdown.content === "string");
      assert.ok(typeof xml.content === "string");
      assert.ok(typeof json.content === "string");
      assert.ok(typeof projectInstructions.content === "string");
    });

    it("should throw on invalid format", () => {
      assert.throws(() => exportPrompt(mockIR as any, "invalid_format" as any));
    });
  });
});
