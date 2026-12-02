import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";

import { EvaluationRunner } from "../dist/run-eval.js";

describe("Golden evaluation suite", () => {
  it("passes every case", async () => {
    const runner = new EvaluationRunner();
    const report = await runner.run();
    assert.equal(report.failed, 0, `failed cases: ${report.failedCases.map((c) => c.caseId).join(", ")}`);
    assert.equal(report.passRate, 100);
  });
});
