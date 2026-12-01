/**
 * Privacy Invariant Test
 *
 * The product is model-free. This test fails if the compiler packages start
 * calling a model provider, which would turn the published "no data leaves
 * your machine" claim into a lie.
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(process.cwd());
const GUARDED_PACKAGES = ["core", "pipeline", "mcp-server", "skill"];

const FORBIDDEN = [
  "api.openai.com",
  "api.anthropic.com",
  "generativelanguage.googleapis.com",
  "api.mistral.ai",
  "openrouter.ai",
  "from \"openai\"",
  "from 'openai'",
  "from \"@anthropic-ai/sdk\"",
  "from '@anthropic-ai/sdk'",
];

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      if (entry === "node_modules" || entry === "dist") continue;
      files.push(...collectSourceFiles(full));
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      files.push(full);
    }
  }
  return files;
}

describe("privacy invariant", () => {
  it("compiler packages contain no model provider calls", () => {
    const offenders: string[] = [];

    for (const pkg of GUARDED_PACKAGES) {
      for (const file of collectSourceFiles(
        join(REPO_ROOT, "packages", pkg, "src"),
      )) {
        const content = readFileSync(file, "utf8");
        for (const needle of FORBIDDEN) {
          if (content.includes(needle)) {
            offenders.push(`${file}: contains ${needle}`);
          }
        }
      }
    }

    assert.deepEqual(
      offenders,
      [],
      `Model provider calls found:\n${offenders.join("\n")}`,
    );
  });
});
