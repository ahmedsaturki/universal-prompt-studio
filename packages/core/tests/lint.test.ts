/**
 * Structural Lint Tests
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  lintPrompt,
  LINT_RULES,
  LINT_VERDICT_THRESHOLDS,
} from "../dist/index.js";

const STRUCTURED_PROMPT = `You are a senior content strategist.

Task: Write a launch plan for a small coffee shop.
Context: The shop opens in Cairo next month and has no marketing budget.

Constraints:
- Must stay under 600 words.
- Do not recommend paid ads.

Success criteria: The plan is considered successful when it names three
channels and a weekly schedule.

Output format: Markdown with the sections Channels and Schedule.

Example: "Week 1 — Instagram: 3 posts".

If a channel is unknown, then say so instead of inventing numbers.`;

describe("lintPrompt", () => {
  it("scores a structurally complete prompt as pass", () => {
    const lint = lintPrompt(STRUCTURED_PROMPT);
    assert.equal(lint.verdict, "pass");
    assert.ok(lint.score >= LINT_VERDICT_THRESHOLDS.pass);
    assert.ok(
      lint.dimensions.every((dimension) => dimension.passed),
      "every structural element should be present",
    );
    assert.ok(
      lint.issues.every((issue) => issue.severity !== "error"),
      "a passing prompt has no error-severity issues",
    );
  });

  it("flags a bare request and returns a fix for each missing element", () => {
    const lint = lintPrompt("make me something good");
    assert.equal(lint.verdict, "fail");
    assert.ok(lint.score < LINT_VERDICT_THRESHOLDS.pass);
    assert.ok(lint.issues.length > 0);
    for (const issue of lint.issues) {
      assert.ok(issue.fix.length > 0, "every issue carries a fix");
    }
  });

  it("treats unfilled placeholders as critical", () => {
    const lint = lintPrompt(
      "You are a writer. Task: fill {{topic}} into the template. Output format: markdown.",
    );
    assert.equal(lint.hasCriticalError, true);
    assert.equal(lint.verdict, "fail");
  });

  it("is deterministic", () => {
    const a = lintPrompt(STRUCTURED_PROMPT);
    const b = lintPrompt(STRUCTURED_PROMPT);
    assert.deepEqual(a, b);
  });

  it("reports one dimension per rule plus economy", () => {
    const lint = lintPrompt("hello");
    assert.equal(lint.dimensions.length, LINT_RULES.length + 1);
    assert.ok(lint.dimensions.some((d) => d.id === "economy"));
  });

  it("recognises Arabic structure", () => {
    const lint = lintPrompt(
      "أنت مستشار تسويق. المهمة: خطة لمتجر قهوة. السياق: ميزانية محدودة. لازم تكون الخطة أقل من 600 كلمة. معيار النجاح: الخطة تشمل ثلاث قنوات. صيغة المخرج: جدول.",
    );
    assert.ok(lint.score >= 50);
    assert.equal(lint.dimensions.find((d) => d.id === "task")?.passed, true);
  });
});
