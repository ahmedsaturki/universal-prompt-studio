import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  getAllTargets,
  getTarget,
  listTargetIds,
  registerTarget,
  unregisterTarget,
  isCustomTarget,
  clearCustomTargets,
  isValidTarget,
  MVP_TARGETS,
} from "../dist/index.js";
import type { TargetDefinition } from "../dist/index.js";

describe("target plugin system", () => {
  before(() => clearCustomTargets());
  after(() => clearCustomTargets());

  it("built-ins present", () => {
    assert.ok(getTarget("chat_completion"));
    assert.ok(listTargetIds().includes("chat_completion"));
  });

  it("registerTarget adds a custom target", () => {
    const def: TargetDefinition = {
      id: "custom_one",
      version: "1.0.0",
      name: "Custom One",
      description: "test",
      constraints: {},
      template: "Hello {task}",
      requiredFields: [],
      optionalFields: [],
    };
    const res = registerTarget(def);
    assert.equal(res.ok, true);
    assert.ok(getTarget("custom_one"));
    assert.equal(isCustomTarget("custom_one"), true);
    assert.ok(listTargetIds().includes("custom_one"));
    assert.ok(getAllTargets().custom_one);
  });

  it("rejects duplicate built-in id", () => {
    const def: TargetDefinition = {
      id: "chat_completion",
      version: "1.0.0",
      name: "x",
      description: "x",
      constraints: {},
      template: "t",
      requiredFields: [],
      optionalFields: [],
    };
    const res = registerTarget(def);
    assert.equal(res.ok, false);
  });

  it("rejects missing template", () => {
    const def: any = {
      id: "no_tmpl",
      version: "1.0.0",
      name: "x",
      description: "x",
      constraints: {},
      requiredFields: [],
      optionalFields: [],
    };
    const res = registerTarget(def);
    assert.equal(res.ok, false);
  });

  it("rejects missing id", () => {
    const def: any = { version: "1.0.0", template: "t" };
    const res = registerTarget(def);
    assert.equal(res.ok, false);
  });

  it("unregisterTarget removes", () => {
    assert.equal(unregisterTarget("custom_one"), true);
    assert.equal(getTarget("custom_one"), undefined);
    assert.equal(isCustomTarget("custom_one"), false);
  });

  it("isValidTarget reflects registry", () => {
    registerTarget({
      id: "valid_custom",
      version: "1.0.0",
      name: "v",
      description: "v",
      constraints: {},
      template: "t {task}",
      requiredFields: [],
      optionalFields: [],
    });
    assert.equal(isValidTarget("valid_custom"), true);
    assert.equal(isValidTarget("nope_xyz"), false);
    clearCustomTargets();
  });
});
