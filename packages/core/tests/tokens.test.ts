/**
 * Token estimation and bundle tests
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  buildHarnessBundle,
  createPromptIR,
  estimateTokens,
  HARNESS_FORMATS,
  type PromptIR,
} from "../dist/index.js";

function sampleIR(): PromptIR {
  const ir = createPromptIR("notes", "en", {
    id: "chat_completion",
    version: "1.0.0",
  });
  ir.intent.goal = "Write release notes";
  ir.rendered = "# Release notes\n\nList the changes.";
  return ir;
}

describe("estimateTokens", () => {
  it("returns zero for empty text", () => {
    const estimate = estimateTokens("");
    assert.equal(estimate.estimatedTokens, 0);
    assert.equal(estimate.words, 0);
  });

  it("estimates conservatively", () => {
    const text = "word ".repeat(100).trim(); // 100 words, 499 chars
    const estimate = estimateTokens(text);
    assert.equal(estimate.words, 100);
    assert.ok(estimate.estimatedTokens >= 125);
  });

  it("flags a budget overrun", () => {
    const estimate = estimateTokens("word ".repeat(100), 50);
    assert.equal(estimate.exceedsBudget, true);
  });
});

describe("buildHarnessBundle", () => {
  it("produces one file per harness format with token estimates", () => {
    const bundle = buildHarnessBundle(sampleIR());
    assert.equal(bundle.totalFiles, HARNESS_FORMATS.length);
    assert.equal(bundle.files.length, HARNESS_FORMATS.length);
    for (const entry of bundle.files) {
      assert.ok(entry.tokens.estimatedTokens > 0);
      assert.ok(entry.artifact.content.length > 0);
    }
    assert.ok(bundle.totalTokens > 0);
  });
});
