import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { optimizeForBudget, estimateTokensSimple } from "../dist/index.js";

describe("optimizeForBudget", () => {
  it("returns text unchanged when within budget", () => {
    const t = "Short prompt.";
    assert.equal(optimizeForBudget(t, 1000), t);
  });

  it("trims long text to fit budget", () => {
    const t = "word ".repeat(500).trim() + ".";
    const out = optimizeForBudget(t, 50);
    assert.ok(estimateTokensSimple(out) <= 60, `got ${estimateTokensSimple(out)}`);
    assert.ok(out.length < t.length);
  });

  it("cuts at a sentence boundary when possible", () => {
    const t = "First sentence. " + "x ".repeat(200);
    const out = optimizeForBudget(t, 20);
    assert.ok(out.startsWith("First sentence."));
  });

  it("handles zero/negative budget by returning original", () => {
    const t = "abc";
    assert.equal(optimizeForBudget(t, 0), t);
  });
});
