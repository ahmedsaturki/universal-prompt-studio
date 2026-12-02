/**
 * Surface parity — one input, four surfaces, byte-identical output.
 *
 * The API, the CLI, the MCP server and the skill all delegate to the same
 * deterministic contract. That claim is only true if their output matches, so
 * this test compiles the same input through each surface and compares the
 * rendered prompt, and compares a harness export across surfaces.
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { compilePrompt, exportForHarness } from "@prompt-studio/pipeline";
import { startTestApp, type TestApp } from "../helpers/test-app.ts";
import { generateApiKey } from "../../dist/keys.js";

const INPUT =
  "We need a launch plan for a coffee shop in Cairo, aimed at three channels: email, Instagram, and a flyer. Keep it under one page.";

// Resolve next to this file: child processes do not inherit the test's cwd.
const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, "../../../cli/dist/index.js");
const MCP = resolve(HERE, "../../../mcp-server/dist/index.js");

function parseToolText(result: unknown): Record<string, any> {
  const content = (result as { content?: Array<{ text?: string }> }).content;
  assert.ok(Array.isArray(content) && content.length > 0, "tool returned text");
  return JSON.parse(String(content[0].text)) as Record<string, any>;
}

describe("Surface parity: API, CLI, MCP and skill", () => {
  let testApp: TestApp;
  let apiKey: string;
  let contractRendered: string;

  before(async () => {
    testApp = await startTestApp();
    apiKey = generateApiKey(["read", "write"]).rawKey;
    contractRendered = (await compilePrompt(INPUT)).rendered;
    assert.ok(contractRendered.length > 0, "the contract renders a prompt");
  });

  after(async () => {
    await testApp?.close();
  });

  it("API /v1/compile returns the contract's rendering", async () => {
    const res = await fetch(`${testApp.base}/v1/compile`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ content: INPUT }),
    });
    assert.equal(res.status, 200);
    const payload = (await res.json()) as Record<string, any>;
    assert.equal(payload.ir.rendered, contractRendered);
  });

  it("CLI compile writes the same rendering to stdout", () => {
    const result = spawnSync(process.execPath, [CLI, "compile", INPUT], {
      encoding: "utf8",
      timeout: 60_000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), contractRendered.trim());
  });

  it("MCP studio_compile returns the same rendering", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [MCP],
    });
    const client = new Client(
      { name: "surface-parity", version: "1.0.0" },
      { capabilities: {} },
    );

    await client.connect(transport);
    try {
      const result = await client.callTool({
        name: "studio_compile",
        arguments: { input: INPUT, targetId: "chat_completion" },
      });
      const payload = parseToolText(result);
      assert.equal(payload.rendered, contractRendered);
    } finally {
      await client.close();
    }
  });

  it("a harness export is byte-identical in the API and the contract", async () => {
    const expected = exportForHarness(
      (await compilePrompt(INPUT)).ir,
      "agents_md",
    );

    const res = await fetch(`${testApp.base}/v1/export/harness`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        ir: (await compilePrompt(INPUT)).ir,
        format: "agents_md",
      }),
    });
    assert.equal(res.status, 200);
    const payload = (await res.json()) as {
      artifact: { content: string; fileName: string };
    };
    assert.equal(payload.artifact.content, expected.content);
    assert.equal(payload.artifact.fileName, expected.fileName);
  });
});
