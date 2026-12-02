import test from "node:test";
import assert from "node:assert/strict";
import { compilePrompt } from "../dist/index.js";
import { clearCompileCache } from "../dist/compile-contract.js";

test("metamorphic: determinism (same input -> same rendered)", async () => {
  clearCompileCache();
  const a = await compilePrompt("Write a launch plan for a coffee shop");
  clearCompileCache();
  const b = await compilePrompt("Write a launch plan for a coffee shop");
  assert.equal(a.rendered, b.rendered);
  assert.equal(a.lint.score, b.lint.score);
});

test("metamorphic: adding a constraint keeps score in range", async () => {
  clearCompileCache();
  const base = await compilePrompt("Write a launch plan for a coffee shop");
  clearCompileCache();
  const withC = await compilePrompt(
    "Write a launch plan for a coffee shop. Constraints: under 200 words.",
  );
  assert.ok(base.lint.score >= 0 && base.lint.score <= 100);
  assert.ok(withC.lint.score >= 0 && withC.lint.score <= 100);
});

test("metamorphic: empty-ish / arabic input does not throw", async () => {
  clearCompileCache();
  const r = await compilePrompt("عايز خطة تسويق لمتجر قهوة");
  assert.ok(typeof r.rendered === "string");
  assert.ok(r.rendered.length > 0);
});

test("metamorphic: tokenEstimate and costEstimate present", async () => {
  clearCompileCache();
  const r = await compilePrompt("Write a launch plan for a coffee shop");
  assert.ok(typeof r.tokenEstimate === "number" && r.tokenEstimate > 0);
  assert.ok(r.costEstimate && typeof r.costEstimate.usd === "number");
});
