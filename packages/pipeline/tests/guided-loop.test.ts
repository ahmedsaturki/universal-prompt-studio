/**
 * Guided loop, glossary, provenance and goal-extraction tests.
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { compilePrompt } from "../dist/index.js";

describe("guided loop", () => {
  it("merges answers into the compiled prompt", async () => {
    const result = await compilePrompt("I want a launch plan.", {
      answers: {
        success: "it names three channels and a weekly schedule",
        audience: "the coffee shop owner",
      },
    });

    assert.equal(
      result.ir.intent.successCriteria,
      "it names three channels and a weekly schedule",
    );
    assert.equal(result.ir.intent.audience, "the coffee shop owner");
    assert.match(result.rendered, /three channels and a weekly schedule/);
  });

  it("records how many gaps were answered", async () => {
    const result = await compilePrompt("I want a launch plan.", {
      answers: { success: "three channels" },
    });
    assert.equal(result.ir.tags.answered_gaps, "1");
  });

  it("keeps unknown answers as explicit constraints", async () => {
    const result = await compilePrompt("I want a launch plan.", {
      answers: { budget: "under 500 EGP" },
    });
    assert.ok(
      result.ir.intent.constraints.some((c) =>
        c.description.includes("under 500 EGP"),
      ),
    );
  });
});

describe("glossary", () => {
  it("applies the caller's vocabulary to the rendered prompt", async () => {
    const result = await compilePrompt("I want a plan for Acme store.", {
      glossary: [{ from: "Acme", to: "شركة أكمي" }],
    });
    assert.match(result.rendered, /شركة أكمي/);
    assert.doesNotMatch(result.rendered, /Acme store/);
  });
});

describe("goal extraction", () => {
  it("does not swallow success criteria into the goal", async () => {
    const result = await compilePrompt(
      "I want a launch plan for a coffee shop. Success criteria: it names three channels.",
    );
    assert.doesNotMatch(result.ir.intent.goal, /Success criteria/i);
    assert.match(result.ir.intent.goal, /launch plan/);
  });
});

describe("provenance", () => {
  it("records a real span per section", async () => {
    const result = await compilePrompt(
      "I want a launch plan for a coffee shop. Must stay under 600 words.",
    );
    const rendered = result.rendered;

    assert.ok(result.ir.provenance.length >= 5);

    for (const link of result.ir.provenance) {
      const [start, end] = link.span;
      assert.ok(start >= 0, "span start is not negative");
      assert.ok(end <= rendered.length, "span ends inside the rendered prompt");
      assert.ok(start <= end, "span is ordered");
    }

    const constraints = result.ir.provenance.find(
      (link) => link.sourceRef === "intent.constraints",
    );
    assert.ok(constraints, "constraints section has provenance");
    assert.match(rendered.slice(...constraints.span), /Hard Constraints/);
  });
});
