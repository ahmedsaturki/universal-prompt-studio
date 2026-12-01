/**
 * Compile Contract Tests
 *
 * One deterministic path from plain language to a prompt. These tests assert
 * the properties the product promises: real user content, determinism,
 * Arabic support, and honest scores.
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  compilePrompt,
  understandPrompt,
  improvePrompt,
  refineIR,
  exportForHarness,
} from "../dist/index.js";

describe("compilePrompt", () => {
  it("renders the user's own content, never template placeholders", async () => {
    const result = await compilePrompt(
      "I want a launch plan for a small coffee shop in Cairo.",
    );

    assert.ok(result.rendered.length > 0);
    assert.match(result.rendered.toLowerCase(), /coffee/);
    assert.doesNotMatch(result.rendered, /Task description/);
    assert.doesNotMatch(result.rendered, /User context/);
    assert.doesNotMatch(result.rendered, /Goal statement/);
  });

  it("is deterministic: same input, same output", async () => {
    const input =
      "I need a weekly report template for a support team. Success criteria: it lists five metrics. Output format: markdown table.";
    const first = await compilePrompt(input);
    const second = await compilePrompt(input);
    assert.equal(first.rendered, second.rendered);
    assert.equal(first.lint.score, second.lint.score);
  });

  it("extracts Arabic intent and outputs Arabic content", async () => {
    const result = await compilePrompt(
      "عايز خطة تسويق لمتجر قهوة صغير. معيار النجاح إن الخطة تشمل ميزانية وقنوات. لازم تكون أقل من 600 كلمة.",
    );

    assert.equal(result.inputLanguage, "ar");
    assert.match(result.ir.intent.goal, /خطة تسويق/);
    assert.match(result.rendered, /خطة تسويق/);
    assert.ok(
      result.ir.intent.constraints.some((c) => c.description.includes("600")),
    );
  });

  it("returns a structural lint with a verdict", async () => {
    const result = await compilePrompt("write a blog post about coffee");
    assert.ok(result.lint.score >= 0 && result.lint.score <= 100);
    assert.ok(["pass", "revise", "fail"].includes(result.lint.verdict));
  });

  it("rejects an unknown target with the available list", async () => {
    await assert.rejects(
      () => compilePrompt("hello", { targetId: "does_not_exist" }),
      /Available targets/,
    );
  });

  it("rejects empty input", async () => {
    await assert.rejects(() => compilePrompt("   "), /empty/i);
  });
});

describe("understandPrompt", () => {
  it("returns an intent ledger without rendering", async () => {
    const result = await understandPrompt(
      "I want a case study for a SaaS product. Audience: marketing leads.",
    );
    assert.ok(result.ir.intent.goal.length > 0);
    assert.ok(Array.isArray(result.questions));
    assert.ok(result.recommendedTarget.length > 0);
  });
});

describe("improvePrompt", () => {
  it("returns the real before and after, not the same text twice", async () => {
    const result = await improvePrompt(
      "I want a blog post about coffee brewing.",
      "more concrete",
    );
    assert.ok(result.before.length > 0);
    assert.ok(result.after.length > 0);
    assert.notEqual(result.after, result.before);
    assert.ok(result.scoreBefore >= 0);
    assert.ok(result.scoreAfter >= 0);
  });
});

describe("refineIR", () => {
  it("reports measured stage durations", async () => {
    const compiled = await compilePrompt(
      "I want a checklist for releasing a mobile app.",
    );
    const refined = await refineIR(compiled.ir, "stricter");
    assert.equal(refined.results.length, 2);
    for (const stage of refined.results) {
      assert.equal(stage.success, true);
      assert.ok(stage.durationMs >= 0);
    }
    assert.ok(refined.ir.rendered.length > 0);
  });
});

describe("exportForHarness", () => {
  it("emits the harness file from a compiled IR", async () => {
    const compiled = await compilePrompt("I want release notes for v2.");
    const artifact = exportForHarness(compiled.ir, "agents_md");
    assert.equal(artifact.fileName, "AGENTS.md");
    assert.match(artifact.content, /release notes/i);
  });
});
