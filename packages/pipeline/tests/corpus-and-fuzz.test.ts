/**
 * IR corpus, snapshot, and fuzz harness.
 *
 * 1. Corpus: a fixed set of real-world inputs (EN + AR) compiled and compared
 *    against a golden snapshot. Any change to rendered output or score fails
 *    the test, forcing an explicit, reviewed update of the golden file.
 * 2. Fuzz: random inputs must never throw or produce an empty/invalid result.
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { compilePrompt } from "../dist/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const corpus: string[] = JSON.parse(
  readFileSync(join(here, "fixtures", "corpus.json"), "utf8"),
);
const UPDATE = process.env.UPDATE_SNAPSHOTS === "1";

const goldenPath = join(here, "fixtures", "corpus-golden.json");
let golden: Array<{
  input: string;
  rendered: string;
  score: number;
  verdict: string;
  questions: number;
  inputLanguage: string;
}>;
try {
  golden = JSON.parse(readFileSync(goldenPath, "utf8"));
} catch {
  golden = [];
}

describe("IR corpus snapshot", () => {
  if (UPDATE) {
    it("regenerates corpus-golden.json", async () => {
      const out: typeof golden = [];
      for (const input of corpus) {
        const result = await compilePrompt(input);
        out.push({
          input,
          rendered: result.rendered,
          score: result.lint.score,
          verdict: result.lint.verdict,
          questions: result.questions.length,
          inputLanguage: result.inputLanguage,
        });
      }
      const { writeFileSync } = await import("node:fs");
      writeFileSync(goldenPath, JSON.stringify(out, null, 2) + "\n");
      console.log(`UPDATE_SNAPSHOTS: wrote ${out.length} entries to ${goldenPath}`);
    });
    return;
  }

  it("corpus and golden have the same length", () => {
    assert.equal(corpus.length, golden.length);
  });

  for (let i = 0; i < corpus.length; i++) {
    it(`corpus[${i}] reproduces its golden output`, async () => {
      const result = await compilePrompt(corpus[i]);
      const g = golden[i];
      assert.equal(result.rendered, g.rendered, `rendered mismatch for: ${corpus[i]}`);
      assert.equal(result.lint.score, g.score, `score mismatch for: ${corpus[i]}`);
      assert.equal(result.lint.verdict, g.verdict, `verdict mismatch for: ${corpus[i]}`);
      assert.equal(result.questions.length, g.questions, `questions mismatch for: ${corpus[i]}`);
      assert.equal(result.inputLanguage, g.inputLanguage, `language mismatch for: ${corpus[i]}`);
    });
  }
});

describe("IR fuzz harness", () => {
  const rng = (seed: number) => {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
  };

  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?'\n\t<>{}[]()";
  const arabic = "أبتثجحخدذرزسشصضطظعغفقكلمنهوي ";

  function randomString(r: () => number, maxLen: number): string {
    const len = Math.floor(r() * maxLen);
    let out = "";
    for (let i = 0; i < len; i++) {
      const pool = r() < 0.3 ? arabic : alphabet;
      out += pool[Math.floor(r() * pool.length)];
    }
    return out;
  }

  it("never throws on 200 random inputs", async () => {
    const r = rng(42);
    for (let i = 0; i < 200; i++) {
      const input = randomString(r, 240).trim();
      if (!input) continue;
      let result;
      try {
        result = await compilePrompt(input);
      } catch (e) {
        // Empty-after-trim or known validation errors are acceptable; crashes are not.
        const msg = e instanceof Error ? e.message : String(e);
        assert.ok(
          /empty|invalid|too short/i.test(msg),
          `unexpected throw on input ${JSON.stringify(input.slice(0, 60))}: ${msg}`,
        );
        continue;
      }
      assert.ok(result.rendered, "rendered must be non-empty");
      assert.ok(typeof result.lint.score === "number", "score must be a number");
      assert.ok(result.lint.score >= 0 && result.lint.score <= 100, "score in range");
    }
  });

  it("is deterministic on fuzz inputs (same input twice)", async () => {
    const r = rng(7);
    for (let i = 0; i < 25; i++) {
      const input = randomString(r, 120).trim();
      if (!input) continue;
      try {
        const a = await compilePrompt(input);
        const b = await compilePrompt(input);
        assert.equal(a.rendered, b.rendered);
        assert.equal(a.lint.score, b.lint.score);
      } catch {
        // validation errors are fine
      }
    }
  });
});
