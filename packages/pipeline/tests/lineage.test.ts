import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { compilePrompt } from "../dist/index.js";

describe("compiled prompt lineage", () => {
  it("attaches a compile lineage entry", async () => {
    const result = await compilePrompt("Write a short poem about rain.");
    assert.ok(Array.isArray(result.ir.lineage), "lineage should be array");
    assert.ok(result.ir.lineage!.length >= 1, "at least one entry");
    assert.equal(result.ir.lineage![result.ir.lineage!.length - 1].transform, "compile");
  });
});
