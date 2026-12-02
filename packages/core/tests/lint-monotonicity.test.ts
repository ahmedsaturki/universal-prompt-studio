/**
 * Property-based monotonicity tests for lintPrompt.
 *
 * Removing a structural section must never raise the score; adding one must
 * never lower it. These encode the calibration insight.
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";

import { lintPrompt } from "../dist/index.js";

const FULL_PROMPT = `You are a senior content strategist.

Task: Write a launch plan for a small coffee shop.

Context: The shop opens in Cairo next month and has no marketing budget.

Constraints:
- Must stay under 600 words.
- Do not recommend paid ads.

Success criteria: The plan is considered successful when it names three channels and a weekly schedule.

Output format: Markdown with the sections Channels and Schedule.

Example: "Week 1 — Instagram: 3 posts".

If a channel is unknown, then say so instead of inventing numbers.`;

const SECTIONS: Array<{ label: string; needle: RegExp }> = [
  { label: "role", needle: /You are a senior content strategist\.\n\n/ },
  { label: "task", needle: /Task: Write a launch plan for a small coffee shop\.\n\n/ },
  { label: "context", needle: /Context: The shop opens in Cairo next month and has no marketing budget\.\n\n/ },
  { label: "constraints", needle: /Constraints:\n- Must stay under 600 words\.\n- Do not recommend paid ads\.\n\n/ },
  { label: "success", needle: /Success criteria: The plan is considered successful when it names three channels and a weekly schedule\.\n\n/ },
  { label: "output_contract", needle: /Output format: Markdown with the sections Channels and Schedule\.\n\n/ },
  { label: "examples", needle: /Example: "Week 1 — Instagram: 3 posts"\.\n\n/ },
  { label: "failure_handling", needle: /If a channel is unknown, then say so instead of inventing numbers\./ },
];

describe("lint monotonicity", () => {
  it("full prompt scores at least as high as any single-section removal", () => {
    const base = lintPrompt(FULL_PROMPT).score;
    for (const s of SECTIONS) {
      const removed = FULL_PROMPT.replace(s.needle, "");
      assert.notEqual(removed, FULL_PROMPT, `section ${s.label} must be removable`);
      const after = lintPrompt(removed).score;
      assert.ok(
        after <= base,
        `removing ${s.label} raised score: ${base} -> ${after}`,
      );
    }
  });

  it("adding the full prompt's sections to a bare request never lowers below base of bare", () => {
    const bare = "make me something good";
    const bareScore = lintPrompt(bare).score;
    // Re-adding nothing keeps score; sanity: full >= bare
    assert.ok(lintPrompt(FULL_PROMPT).score >= bareScore);
  });

  it("score is stable under whitespace-only changes", () => {
    const a = lintPrompt(FULL_PROMPT).score;
    const b = lintPrompt(FULL_PROMPT.replace(/\n/g, "\n\n")).score;
    assert.equal(a, b);
  });
});
