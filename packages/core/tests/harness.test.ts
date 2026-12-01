/**
 * Harness Emitter Tests
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  createPromptIR,
  emitAllHarnessArtifacts,
  emitHarnessArtifact,
  HARNESS_FORMATS,
  slugify,
  type PromptIR,
} from "../dist/index.js";

function sampleIR(): PromptIR {
  const ir = createPromptIR("notes", "en", {
    id: "chat_completion",
    version: "1.0.0",
  });
  ir.intent.goal = "Write a launch plan for a coffee shop";
  ir.intent.audience = "the shop owner";
  ir.intent.successCriteria = "names three channels";
  ir.intent.constraints = [
    { description: "under 600 words", source: "user", confidence: 0.9 },
  ];
  ir.rendered = "# Launch plan\n\nDeliver three channels.";
  return ir;
}

describe("emitHarnessArtifact", () => {
  it("emits every declared format", () => {
    const artifacts = emitAllHarnessArtifacts(sampleIR());
    assert.equal(artifacts.length, HARNESS_FORMATS.length);
    for (const artifact of artifacts) {
      assert.ok(artifact.fileName.length > 0);
      assert.ok(artifact.content.length > 0);
    }
  });

  it("emits AGENTS.md with the compiled body and no placeholder text", () => {
    const artifact = emitHarnessArtifact(sampleIR(), "agents_md");
    assert.equal(artifact.fileName, "AGENTS.md");
    assert.match(artifact.content, /Launch plan/);
    assert.doesNotMatch(artifact.content, /Task description/);
  });

  it("emits CLAUDE.md as markdown", () => {
    const artifact = emitHarnessArtifact(sampleIR(), "claude_md");
    assert.equal(artifact.fileName, "CLAUDE.md");
    assert.equal(artifact.mediaType, "text/markdown");
  });

  it("emits a Cursor rule with valid frontmatter", () => {
    const artifact = emitHarnessArtifact(sampleIR(), "cursor_rule");
    assert.ok(artifact.fileName.endsWith(".mdc"));
    assert.match(artifact.content, /^---\ndescription: ".*"\nglobs:/);
  });

  it("emits a SKILL.md with name and description frontmatter", () => {
    const artifact = emitHarnessArtifact(sampleIR(), "skill_md");
    assert.equal(artifact.fileName, "SKILL.md");
    assert.match(artifact.content, /^---\nname: "/);
  });

  it("emits a JSON MCP tool definition", () => {
    const artifact = emitHarnessArtifact(sampleIR(), "mcp_tool");
    assert.equal(artifact.mediaType, "application/json");
    const parsed = JSON.parse(artifact.content);
    assert.ok(parsed.name);
    assert.ok(parsed.inputSchema.required.includes("input"));
    assert.equal(typeof parsed.promptTemplate, "string");
  });

  it("rejects unknown formats", () => {
    assert.throws(
      () => emitHarnessArtifact(sampleIR(), "unknown" as never),
      /Unknown harness format/,
    );
  });

  it("slugifies Arabic goals to a non-empty slug", () => {
    assert.ok(slugify("خطة تسويق لمتجر قهوة").length > 0);
    assert.equal(slugify(""), "prompt");
  });
});
