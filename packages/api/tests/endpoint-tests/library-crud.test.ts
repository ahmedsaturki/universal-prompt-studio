/**
 * Library CRUD endpoint tests
 *
 * Covers the recently added library operations:
 *   - DELETE /v1/library/:id
 *   - PUT    /v1/library/:id   (rename)
 *   - POST   /v1/library/compare
 *   - GET    /v1/library/export
 *
 * @author API Tester Agent
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";

import { compilePrompt } from "@prompt-studio/pipeline";
import { startTestApp, type TestApp } from "../helpers/test-app.ts";
import { generateApiKey } from "../../dist/keys.js";

describe("Library CRUD", () => {
  let testApp: TestApp;
  let apiKey: string;
  let renderedA: string;
  let renderedB: string;

  const auth = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  });

  before(async () => {
    testApp = await startTestApp();
    apiKey = generateApiKey(["read", "write"]).rawKey;
    const a = await compilePrompt("Write a one-paragraph release note.");
    const b = await compilePrompt("Summarise a meeting transcript in 3 bullets.");
    renderedA = a.rendered;
    renderedB = b.rendered;
  });

  after(async () => {
    await testApp?.close();
  });

  async function savePrompt(content: string, title: string): Promise<string> {
    const res = await fetch(`${testApp.base}/v1/library`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ content, title }),
    });
    assert.equal(res.status, 201, "save should succeed");
    const body = (await res.json()) as { id: string };
    assert.ok(body.id, "save returns an id");
    return body.id;
  }

  it("PUT /v1/library/:id renames a saved prompt", async () => {
    const id = await savePrompt(renderedA, "original title");

    const res = await fetch(`${testApp.base}/v1/library/${id}`, {
      method: "PUT",
      headers: auth(),
      body: JSON.stringify({ title: "renamed title" }),
    });
    assert.equal(res.status, 200, "rename should succeed");
    const body = (await res.json()) as { id: string; title: string };
    assert.equal(body.id, id);
    assert.equal(body.title, "renamed title");
  });

  it("PUT /v1/library/:id rejects an empty title", async () => {
    const id = await savePrompt(renderedA, "t");
    const res = await fetch(`${testApp.base}/v1/library/${id}`, {
      method: "PUT",
      headers: auth(),
      body: JSON.stringify({ title: "   " }),
    });
    assert.equal(res.status, 400, "empty title should be rejected");
  });

  it("PUT /v1/library/:id returns 404 for unknown id", async () => {
    const res = await fetch(`${testApp.base}/v1/library/does-not-exist`, {
      method: "PUT",
      headers: auth(),
      body: JSON.stringify({ title: "x" }),
    });
    assert.equal(res.status, 404);
  });

  it("DELETE /v1/library/:id removes a saved prompt", async () => {
    const id = await savePrompt(renderedA, "to delete");

    const del = await fetch(`${testApp.base}/v1/library/${id}`, {
      method: "DELETE",
      headers: auth(),
    });
    assert.equal(del.status, 204, "delete should return 204");

    const get = await fetch(`${testApp.base}/v1/library/${id}`, {
      headers: auth(),
    });
    assert.equal(get.status, 404, "deleted prompt should be gone");
  });

  it("DELETE /v1/library/:id returns 404 for unknown id", async () => {
    const res = await fetch(`${testApp.base}/v1/library/does-not-exist`, {
      method: "DELETE",
      headers: auth(),
    });
    assert.equal(res.status, 404);
  });

  it("DELETE requires authentication", async () => {
    const res = await fetch(`${testApp.base}/v1/library/anything`, {
      method: "DELETE",
    });
    assert.equal(res.status, 401);
  });

  it("POST /v1/library/compare returns a diff between two saved prompts", async () => {
    const idA = await savePrompt(renderedA, "A");
    const idB = await savePrompt(renderedB, "B");

    const res = await fetch(`${testApp.base}/v1/library/compare`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ a: idA, b: idB }),
    });
    assert.equal(res.status, 200, "compare should succeed");
    const body = (await res.json()) as {
      a: string;
      b: string;
      diff: {
        scoreBefore: number;
        scoreAfter: number;
        scoreDelta: number;
        addedLines: string[];
        removedLines: string[];
      };
    };
    assert.equal(body.a, idA);
    assert.equal(body.b, idB);
    assert.ok(typeof body.diff.scoreBefore === "number");
    assert.ok(typeof body.diff.scoreAfter === "number");
    assert.equal(
      body.diff.scoreDelta,
      body.diff.scoreAfter - body.diff.scoreBefore,
    );
    assert.ok(Array.isArray(body.diff.addedLines));
    assert.ok(Array.isArray(body.diff.removedLines));
  });

  it("POST /v1/library/compare rejects missing ids", async () => {
    const res = await fetch(`${testApp.base}/v1/library/compare`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ a: "only-a" }),
    });
    assert.equal(res.status, 400);
  });

  it("POST /v1/library/compare returns 404 for unknown prompt", async () => {
    const idA = await savePrompt(renderedA, "A");
    const res = await fetch(`${testApp.base}/v1/library/compare`, {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ a: idA, b: "does-not-exist" }),
    });
    assert.equal(res.status, 404);
  });

  it("GET /v1/library/export returns a JSON backup", async () => {
    await savePrompt(renderedA, "export-me");

    const res = await fetch(`${testApp.base}/v1/library/export`, {
      headers: auth(),
    });
    assert.equal(res.status, 200);
    assert.match(
      res.headers.get("content-type") || "",
      /application\/json/,
    );
    const cd = res.headers.get("content-disposition") || "";
    assert.match(cd, /attachment/);
    assert.match(cd, /prompt-studio-backup\.json/);
    const body = (await res.json()) as {
      exportedAt: string;
      count: number;
      prompts: unknown[];
    };
    assert.ok(body.exportedAt);
    assert.ok(typeof body.count === "number");
    assert.ok(Array.isArray(body.prompts));
    assert.ok(body.count >= 1);
    assert.equal(body.prompts.length, body.count);
  });

  it("GET /v1/library/export requires authentication", async () => {
    const res = await fetch(`${testApp.base}/v1/library/export`);
    assert.equal(res.status, 401);
  });
});
