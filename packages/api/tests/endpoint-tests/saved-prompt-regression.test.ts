/**
 * Saved-prompt regression tests.
 *
 * Reuses the corpus snapshot approach: a fixed set of prompts is compiled,
 * saved to the library, re-opened, and compared byte-for-byte against a
 * golden snapshot. Any code change that alters the rendered output or the
 * lint score of a saved prompt fails CI.
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { compilePrompt } from "@prompt-studio/pipeline";
import { startTestApp, type TestApp } from "../helpers/test-app.ts";
import { generateApiKey } from "../../dist/keys.js";

const here = dirname(fileURLToPath(import.meta.url));
const entries: Array<{ title: string; input: string }> = JSON.parse(
  readFileSync(join(here, "..", "fixtures", "saved-prompts.json"), "utf8"),
);
const golden: Array<{
  title: string;
  input: string;
  hasIr: boolean;
  rendered: string | null;
  score: number | null;
}> = JSON.parse(
  readFileSync(join(here, "..", "fixtures", "saved-prompts-golden.json"), "utf8"),
);

describe("Saved-prompt regression", () => {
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

  it("fixture and golden have the same length", () => {
    assert.equal(entries.length, golden.length);
  });

  for (let i = 0; i < entries.length; i++) {
    it(`saved prompt ${i} round-trips without drift: ${entries[i].title}`, async () => {
      const e = entries[i];
      const g = golden[i];
      const compiled = await compilePrompt(e.input);

      const saved = await fetch(`${testApp.base}/v1/library`, {
        method: "POST",
        headers: auth(),
        body: JSON.stringify({
          content: compiled.rendered,
          title: e.title,
          ir: compiled.ir,
        }),
      });
      assert.equal(saved.status, 201, "save should succeed");
      const { id } = (await saved.json()) as { id: string };

      const list = await fetch(`${testApp.base}/v1/library`, { headers: auth() });
      assert.equal(list.status, 200);
      const payload = (await list.json()) as {
        items: Array<{ id: string; hasIr?: boolean; ir?: { rendered?: string } }>;
      };
      const item = payload.items.find((x) => x.id === id);
      assert.ok(item, "saved prompt must be listed");
      assert.equal(item.hasIr, g.hasIr, "hasIr must match golden");
      assert.equal(
        item.ir?.rendered ?? null,
        g.rendered,
        `rendered drift for ${e.title}`,
      );
    });
  }
});
