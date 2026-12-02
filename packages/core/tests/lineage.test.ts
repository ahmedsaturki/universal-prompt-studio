import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  appendLineage,
  getLineage,
  lineageDepth,
  rootParent,
  hasTransform,
} from "../dist/index.js";
import type { PromptIR } from "../dist/index.js";

function makeIr(): PromptIR {
  return {
    schemaVersion: "1.0.0",
    id: "id_1",
    sourceHash: "hash1",
    outputLanguage: "en",
    intent: {
      goal: "g",
      audience: "a",
      successCriteria: "s",
      constraints: [],
      preferences: [],
      nonGoals: [],
      knownUnknowns: [],
      contradictions: [],
      failureModes: [],
    },
    target: { id: "chat_completion", version: "1.0.0" },
    tags: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("lineage", () => {
  it("getLineage returns [] when absent", () => {
    assert.deepEqual(getLineage(makeIr()), []);
  });

  it("appendLineage adds an entry", () => {
    const ir = appendLineage(makeIr(), { parentId: "p1", transform: "compile" });
    assert.equal(getLineage(ir).length, 1);
    assert.equal(getLineage(ir)[0].parentId, "p1");
    assert.equal(getLineage(ir)[0].transform, "compile");
  });

  it("appendLineage preserves prior entries (immutable)", () => {
    const base = makeIr();
    const a = appendLineage(base, { parentId: "p1", transform: "compile" });
    const b = appendLineage(a, { parentId: "p2", transform: "fork" });
    assert.equal(getLineage(a).length, 1);
    assert.equal(getLineage(b).length, 2);
    assert.equal(getLineage(b)[1].transform, "fork");
  });

  it("lineageDepth reflects count", () => {
    const ir = appendLineage(makeIr(), { parentId: "p1", transform: "compile" });
    assert.equal(lineageDepth(ir), 1);
    assert.equal(lineageDepth(makeIr()), 0);
  });

  it("rootParent returns first parent", () => {
    let ir = makeIr();
    ir = appendLineage(ir, { parentId: "root", transform: "compile" });
    ir = appendLineage(ir, { parentId: "child", transform: "fork" });
    assert.equal(rootParent(ir), "root");
    assert.equal(rootParent(makeIr()), null);
  });

  it("hasTransform detects transform", () => {
    const ir = appendLineage(makeIr(), { parentId: "p1", transform: "refine" });
    assert.equal(hasTransform(ir, "refine"), true);
    assert.equal(hasTransform(ir, "compile"), false);
  });

  it("uses provided timestamp/version", () => {
    const ir = appendLineage(makeIr(), {
      parentId: "p1",
      transform: "compile",
      timestamp: "2026-02-02T00:00:00.000Z",
      version: 3,
    });
    assert.equal(getLineage(ir)[0].timestamp, "2026-02-02T00:00:00.000Z");
    assert.equal(getLineage(ir)[0].version, 3);
  });
});
