/**
 * Runs every *.test.ts under packages/ with the flags the suite needs.
 *
 * `npm test` used to rely on shell globstar and omit --test-force-exit, so it
 * never actually ran the suite. It also needs high rate limits, because most
 * endpoint tests fire many requests in a row.
 *
 * This file is .ts on purpose: .gitignore excludes every *.js and *.mjs script
 * in this repo, and Node 24 runs TypeScript directly.
 */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const files: string[] = [];
const walk = (dir: string): void => {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry.startsWith(".")) {
      continue;
    }
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      walk(path);
    } else if (path.endsWith(".test.ts")) {
      files.push(path);
    }
  }
};
walk("packages");
files.sort();

if (files.length === 0) {
  console.error("no test files found under packages/");
  process.exit(1);
}

console.log(`running ${files.length} test files`);
const result = spawnSync(
  process.execPath,
  ["--test", "--test-force-exit", "--test-timeout=120000", ...files],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      RATE_LIMIT_MAX_REQUESTS: process.env.RATE_LIMIT_MAX_REQUESTS ?? "100000",
      RATE_LIMIT_BURST_LIMIT: process.env.RATE_LIMIT_BURST_LIMIT ?? "100000",
    },
  },
);
process.exit(result.status ?? 1);
