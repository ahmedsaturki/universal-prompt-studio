import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";

import { compilePrompt } from "@prompt-studio/pipeline";
import { startTestApp, type TestApp } from "../helpers/test-app.ts";
import { generateApiKey } from "../../dist/keys.js";

describe("New endpoints: compile/targets, explain, audit", () => {
  let testApp: TestApp;
  let apiKey: string;

  const auth = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  });

  before(async () => {
    testApp = await startTestApp();
    apiKey = generateApiKey(["read", "write"]).rawKey;
  });

  after(async () => {
    await testApp?.close();
  });

  it("POST /v1/compile/targets compiles multiple targets", async () => {
    const res = await fetch(`${testApp.base}/v1/compile/targets`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        content: "Write a launch plan for a coffee shop",
        targets: ["chat_completion", "system_prompt"],
      }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { results: any[] };
    assert.equal(body.results.length, 2);
    for (const r of body.results) {
      assert.ok(typeof r.prompt === "string" && r.prompt.length > 0);
      assert.ok(typeof r.score === "number");
      assert.equal(r.error, undefined);
    }
  });

  it("POST /v1/compile/targets reports invalid target id per result", async () => {
    const res = await fetch(`${testApp.base}/v1/compile/targets`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        content: "Write a launch plan for a coffee shop",
        targets: ["chat_completion", "no_such_target_xyz"],
      }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { results: any[] };
    assert.equal(body.results.length, 2);
    const bad = body.results.find((r) => r.targetId === "no_such_target_xyz");
    assert.ok(bad, "invalid target result present");
    assert.ok(typeof bad.error === "string" && bad.error.length > 0);
    assert.equal(bad.prompt, "");
  });

  it("POST /v1/compile/targets rejects non-string targets", async () => {
    const res = await fetch(`${testApp.base}/v1/compile/targets`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        content: "Write a launch plan for a coffee shop",
        targets: ["chat_completion", 42],
      }),
    });
    assert.equal(res.status, 400);
  });

  it("POST /v1/explain returns an explanation for an IR", async () => {
    const compiled = await compilePrompt("Write a launch plan for a coffee shop");
    const res = await fetch(`${testApp.base}/v1/explain`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ ir: compiled.ir }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { explanation: string };
    assert.ok(typeof body.explanation === "string");
    assert.ok(body.explanation.length > 0);
  });

  it("POST /v1/explain rejects missing ir", async () => {
    const res = await fetch(`${testApp.base}/v1/explain`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });

  it("POST /v1/explain rejects ir without intent", async () => {
    const res = await fetch(`${testApp.base}/v1/explain`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ ir: { target: { id: "chat_completion" }, outputLanguage: "en" } }),
    });
    assert.equal(res.status, 400);
  });

  it("POST /v1/explain rejects ir without target.id", async () => {
    const res = await fetch(`${testApp.base}/v1/explain`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        ir: { intent: {}, target: {}, outputLanguage: "en" },
      }),
    });
    assert.equal(res.status, 400);
  });

  it("POST /v1/explain rejects ir without outputLanguage", async () => {
    const res = await fetch(`${testApp.base}/v1/explain`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        ir: { intent: {}, target: { id: "chat_completion" } },
      }),
    });
    assert.equal(res.status, 400);
  });

  it("POST /v1/explain rejects non-object ir", async () => {
    const res = await fetch(`${testApp.base}/v1/explain`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ ir: "not-an-object" }),
    });
    assert.equal(res.status, 400);
  });

  it("GET /v1/audit returns recorded entries", async () => {
    const res = await fetch(`${testApp.base}/v1/audit?limit=5`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { entries: any[] };
    assert.ok(Array.isArray(body.entries));
  });

  it("GET /v1/audit requires auth", async () => {
    const res = await fetch(`${testApp.base}/v1/audit?limit=5`);
    assert.equal(res.status, 401);
  });
});
