/**
 * Saved prompts keep their IR.
 *
 * A saved prompt used to be the rendered text only: it could be read but not
 * reopened in the workspace. These tests cover the IR travelling with the save,
 * being returned by the list, and being rejected when it is not an object.
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";

import { compilePrompt } from "@prompt-studio/pipeline";
import { startTestApp, type TestApp } from "../helpers/test-app.ts";
import { generateApiKey } from "../../dist/keys.js";

describe("Library keeps the compiled IR", () => {
  let testApp: TestApp;
  let apiKey: string;
  let ir: unknown;
  let rendered: string;

  before(async () => {
    testApp = await startTestApp();
    apiKey = generateApiKey(["read", "write"]).rawKey;
    const compiled = await compilePrompt(
      "Write a one-paragraph release note for a prompt compiler.",
    );
    ir = compiled.ir;
    rendered = compiled.rendered;
  });

  after(async () => {
    await testApp?.close();
  });

  const auth = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  });

  it("returns the saved IR with the library item", async () => {
    const saved = await fetch(`${testApp.base}/v1/library`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        content: rendered,
        title: "release note",
        ir,
      }),
    });
    assert.equal(saved.status, 201);
    const { id } = (await saved.json()) as { id: string };
    assert.ok(id);

    const list = await fetch(`${testApp.base}/v1/library`, {
      headers: auth(),
    });
    assert.equal(list.status, 200);
    const payload = (await list.json()) as {
      items: Array<{ id: string; hasIr?: boolean; ir?: { intent?: { goal?: string } } }>;
    };
    const item = payload.items.find((entry) => entry.id === id);
    assert.ok(item, "the saved prompt is listed");
    assert.equal(item.hasIr, true);
    assert.equal(item.ir?.intent?.goal, (ir as { intent: { goal: string } }).intent.goal);
  });

  it("still accepts a save without an IR and reports it as text-only", async () => {
    const saved = await fetch(`${testApp.base}/v1/library`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ content: "text only save", title: "text only" }),
    });
    assert.equal(saved.status, 201);
    const { id } = (await saved.json()) as { id: string };

    const list = await fetch(`${testApp.base}/v1/library`, {
      headers: auth(),
    });
    const payload = (await list.json()) as {
      items: Array<{ id: string; hasIr?: boolean; ir?: unknown }>;
    };
    const item = payload.items.find((entry) => entry.id === id);
    assert.ok(item);
    assert.equal(item.hasIr, false);
    assert.equal(item.ir, undefined);
  });

  it("rejects an IR that is not an object", async () => {
    const res = await fetch(`${testApp.base}/v1/library`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ content: "bad ir", ir: "not-an-object" }),
    });
    assert.equal(res.status, 400);
  });
});
