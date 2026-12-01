/**
 * Prompt Diff Tests
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { diffPrompts } from "../dist/index.js";

const BARE = "make me something good";

const STRUCTURED = `You are a strategist.
Task: Write a launch plan.
Context: Small coffee shop in Cairo.
Must stay under 600 words.
Success criteria: it names three channels.
Output format: markdown table.`;

describe("diffPrompts", () => {
  it("reports the structural score delta", () => {
    const diff = diffPrompts(BARE, STRUCTURED);
    assert.ok(diff.scoreAfter > diff.scoreBefore);
    assert.equal(diff.scoreDelta, diff.scoreAfter - diff.scoreBefore);
    assert.match(diff.summary, /structural score/);
  });

  it("lists the dimensions that were added", () => {
    const diff = diffPrompts(BARE, STRUCTURED);
    assert.ok(diff.addedDimensions.includes("task"));
    assert.ok(diff.addedDimensions.includes("success"));
    assert.ok(diff.addedDimensions.includes("output_contract"));
    assert.deepEqual(diff.removedDimensions, []);
  });

  it("lists removed lines when content is dropped", () => {
    const diff = diffPrompts(STRUCTURED, "make me something good");
    assert.ok(diff.removedLines.length > 0);
    assert.ok(diff.addedDimensions.length === 0);
  });

  it("is deterministic", () => {
    assert.deepEqual(diffPrompts(BARE, STRUCTURED), diffPrompts(BARE, STRUCTURED));
  });
});
