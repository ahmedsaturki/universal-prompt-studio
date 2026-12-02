/**
 * Answers, Harness Export and Library Save endpoint tests
 *
 * The web UI, CLI and MCP all depend on these routes; they are the only
 * surfaces that turn a compiled IR into an answer loop and a real file.
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { createServer } from "http";

import { app } from "../../dist/server.js";
import { startTestApp } from "../helpers/test-app.ts";
import { generateApiKey } from "../../dist/keys.js";

let TEST_PORT = 0;
let VALID_API_KEY: string;

async function authenticatedRequest(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${VALID_API_KEY}`);
  headers.set("Content-Type", "application/json");
  return fetch(`http://127.0.0.1:${TEST_PORT}${path}`, {
    ...options,
    headers,
  });
}

async function unauthenticatedRequest(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");
  return fetch(`http://127.0.0.1:${TEST_PORT}${path}`, {
    ...options,
    headers,
  });
}

const HARNESS_FORMATS = [
  "claude_md",
  "agents_md",
  "cursor_rule",
  "skill_md",
  "opencode_agent",
  "mcp_tool",
];

describe("Answers, Harness Export and Library", () => {
  let server: ReturnType<typeof createServer>;
  let compiledIR: Record<string, any>;

  before(async () => {
    const testApp = await startTestApp();
    server = testApp.server;
    TEST_PORT = Number(testApp.base.split(":").pop());

    VALID_API_KEY = generateApiKey(["read", "write"]).rawKey;

    const compile = await authenticatedRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({
        content:
          "You are a support agent. Task: answer customer support emails faster.",
        mode: "guided",
      }),
    });
    assert.equal(compile.status, 200, "compile must succeed for fixtures");
    const payload = (await compile.json()) as Record<string, any>;
    compiledIR = payload.ir;

    assert.equal(payload.ir.sourceHash.length, 64, "IR carries a SHA-256");
    assert.ok(Array.isArray(payload.questions), "compile returns questions");
  });

  after(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe("Authentication", () => {
    it("requires authentication for answers", async () => {
      const res = await unauthenticatedRequest("/v1/answers", {
        method: "POST",
        body: JSON.stringify({ ir: compiledIR, answers: { goal: "x" } }),
      });
      assert.equal(res.status, 401);
    });

    it("requires authentication for harness export", async () => {
      const res = await unauthenticatedRequest("/v1/export/harness", {
        method: "POST",
        body: JSON.stringify({ ir: compiledIR, format: "claude_md" }),
      });
      assert.equal(res.status, 401);
    });

    it("requires authentication for library save", async () => {
      const res = await unauthenticatedRequest("/v1/library", {
        method: "POST",
        body: JSON.stringify({ content: "save me" }),
      });
      assert.equal(res.status, 401);
    });
  });

  describe("Harness export", () => {
    it("rejects a missing IR", async () => {
      const res = await authenticatedRequest("/v1/export/harness", {
        method: "POST",
        body: JSON.stringify({ format: "claude_md" }),
      });
      assert.equal(res.status, 400);
    });

    it("rejects an unknown format", async () => {
      const res = await authenticatedRequest("/v1/export/harness", {
        method: "POST",
        body: JSON.stringify({ ir: compiledIR, format: "not_a_format" }),
      });
      assert.equal(res.status, 400);
    });

    const EXPECTED_MARKERS: Record<string, string> = {
      claude_md: "# Project instructions",
      agents_md: "no model was called",
      cursor_rule: "alwaysApply:",
      skill_md: "#",
      opencode_agent: "#",
      mcp_tool: '"name"',
    };

    for (const format of HARNESS_FORMATS) {
      it(`renders ${format} as the file its tool reads`, async () => {
        const res = await authenticatedRequest("/v1/export/harness", {
          method: "POST",
          body: JSON.stringify({ ir: compiledIR, format }),
        });
        assert.equal(res.status, 200);
        const payload = (await res.json()) as Record<string, any>;
        assert.equal(payload.artifact.format, format);
        assert.ok(payload.artifact.fileName.length > 0, "file name is set");
        assert.ok(payload.artifact.mediaType.length > 0, "media type is set");
        assert.ok(
          payload.artifact.content.length > 40,
          "artifact has rendered content",
        );
        assert.ok(
          payload.artifact.content.includes(EXPECTED_MARKERS[format]),
          `${format} keeps its own shape`,
        );
      });

      it(`is byte-identical across ${format} renders`, async () => {
        const first = await authenticatedRequest("/v1/export/harness", {
          method: "POST",
          body: JSON.stringify({ ir: compiledIR, format }),
        });
        const second = await authenticatedRequest("/v1/export/harness", {
          method: "POST",
          body: JSON.stringify({ ir: compiledIR, format }),
        });
        const a = (await first.json()) as Record<string, any>;
        const b = (await second.json()) as Record<string, any>;
        assert.equal(a.artifact.content, b.artifact.content);
      });
    }
  });

  describe("Answers", () => {
    it("rejects a missing IR", async () => {
      const res = await authenticatedRequest("/v1/answers", {
        method: "POST",
        body: JSON.stringify({ answers: { goal: "x" } }),
      });
      assert.equal(res.status, 400);
    });

    it("rejects empty answers", async () => {
      const res = await authenticatedRequest("/v1/answers", {
        method: "POST",
        body: JSON.stringify({ ir: compiledIR, answers: {} }),
      });
      assert.equal(res.status, 400);
    });

    it("applies an answer, recompiles, and returns lint and questions", async () => {
      const res = await authenticatedRequest("/v1/answers", {
        method: "POST",
        body: JSON.stringify({
          ir: compiledIR,
          answers: { format: "A bulleted email under 120 words" },
        }),
      });
      assert.equal(res.status, 200);
      const payload = (await res.json()) as Record<string, any>;

      assert.equal(typeof payload.lint.score, "number");
      assert.ok(Array.isArray(payload.lint.dimensions));
      assert.ok(Array.isArray(payload.questions));
      assert.ok(
        payload.ir.rendered.includes(
          "Output format: A bulleted email under 120 words",
        ),
        "the answer reaches the rendered prompt",
      );
      assert.ok(
        !payload.ir.intent.knownUnknowns.some((gap: any) =>
          gap.description.toLowerCase().includes("format"),
        ),
        "the answered gap is gone",
      );
    });
  });

  describe("Library save", () => {
    it("rejects a missing prompt body", async () => {
      const res = await authenticatedRequest("/v1/library", {
        method: "POST",
        body: JSON.stringify({ title: "no content" }),
      });
      assert.equal(res.status, 400);
    });

    it("saves a prompt and returns it from the library", async () => {
      const content = `Saved prompt ${Date.now()} for the library test`;
      const res = await authenticatedRequest("/v1/library", {
        method: "POST",
        body: JSON.stringify({
          content,
          targetId: "chat_completion",
          outputLanguage: "en",
          tags: { source: "test" },
        }),
      });
      assert.equal(res.status, 201);
      const saved = (await res.json()) as Record<string, any>;
      assert.ok(saved.id, "saved prompt has an id");

      const search = await authenticatedRequest(
        `/v1/library?query=${encodeURIComponent("Saved prompt")}&limit=50`,
      );
      assert.equal(search.status, 200);
      const payload = (await search.json()) as Record<string, any>;
      assert.ok(
        payload.items.some((item: any) => item.id === saved.id),
        "saved prompt is searchable",
      );
    });
  });
});
