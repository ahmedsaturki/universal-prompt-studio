#!/usr/bin/env node
/**
 * prompt-studio CLI
 *
 * The whole product from a terminal, with no model and no server:
 *   compile, lint, improve, export, bundle, install, lint-repo
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  HARNESS_FORMATS,
  buildHarnessBundle,
  lintPrompt,
  slugify,
  type HarnessFormat,
} from "@prompt-studio/core";
import {
  compilePrompt,
  exportForHarness,
  improvePrompt,
} from "@prompt-studio/pipeline";

const VERSION = "0.1.8";

// ============================================================================
// Arguments
// ============================================================================

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: "string", short: "f" },
    input: { type: "string" },
    target: { type: "string", short: "t" },
    harness: { type: "string" },
    out: { type: "string", short: "o" },
    dir: { type: "string", short: "d" },
    feedback: { type: "string" },
    answers: { type: "string" },
    glossary: { type: "string" },
    lang: { type: "string" },
    "max-words": { type: "string" },
    "min-score": { type: "string" },
    json: { type: "boolean" },
    all: { type: "boolean" },
    "dry-run": { type: "boolean" },
    force: { type: "boolean" },
    help: { type: "boolean", short: "h" },
    version: { type: "boolean", short: "v" },
  },
});

const command = positionals[0] || "help";

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function num(value: unknown): number | undefined {
  const raw = str(value);
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function readStdin(): string {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

/** Text from --input, --file, positional words, or stdin. */
function readInput(): string {
  const explicit = str(values.input);
  if (explicit) return explicit;

  const file = str(values.file);
  if (file) return readFileSync(resolve(file), "utf8");

  const words = positionals.slice(1).join(" ").trim();
  if (words) return words;

  if (!process.stdin.isTTY) {
    const piped = readStdin().trim();
    if (piped) return piped;
  }

  throw new Error(
    "No input. Pass text, use --input, --file, or pipe text on stdin.",
  );
}

function parsePairs(value: unknown): Record<string, string> {
  const raw = str(value);
  if (!raw) return {};
  if (raw.trim().startsWith("{")) {
    return JSON.parse(raw) as Record<string, string>;
  }
  const result: Record<string, string> = {};
  for (const part of raw.split(",")) {
    const [key, ...rest] = part.split("=");
    if (key && rest.length > 0) result[key.trim()] = rest.join("=").trim();
  }
  return result;
}

function parseGlossary(
  value: unknown,
): Array<{ from: string; to: string }> {
  const pairs = parsePairs(value);
  return Object.entries(pairs).map(([from, to]) => ({ from, to }));
}

function resolveHarness(value: unknown): HarnessFormat {
  const raw = str(value);
  if (!raw) {
    throw new Error(
      `Missing --harness. One of: ${HARNESS_FORMATS.map((f) => f.format).join(", ")}`,
    );
  }
  if (!HARNESS_FORMATS.some((f) => f.format === raw)) {
    throw new Error(
      `Unknown harness "${raw}". One of: ${HARNESS_FORMATS.map((f) => f.format).join(", ")}`,
    );
  }
  return raw as HarnessFormat;
}

function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function writeOut(path: string, content: string): void {
  const absolute = resolve(path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content, "utf8");
  process.stderr.write(`wrote ${absolute}\n`);
}

// ============================================================================
// Harness install targets
// ============================================================================

function harnessPath(format: HarnessFormat, slug: string): string {
  switch (format) {
    case "claude_md":
      return "CLAUDE.md";
    case "agents_md":
      return "AGENTS.md";
    case "cursor_rule":
      return join(".cursor", "rules", `${slug}.mdc`);
    case "skill_md":
      return join(".claude", "skills", slug, "SKILL.md");
    case "opencode_agent":
      return join(".opencode", "agents", `${slug}.md`);
    case "mcp_tool":
      return join("tools", `${slug}.tool.json`);
  }
}

// ============================================================================
// Commands
// ============================================================================

async function cmdCompile(): Promise<number> {
  const input = readInput();
  const compiled = await compilePrompt(input, {
    targetId: str(values.target),
    outputLanguage: str(values.lang),
    answers: parsePairs(values.answers),
    glossary: parseGlossary(values.glossary),
    maxWords: num(values["max-words"]),
  });

  const harness = str(values.harness);

  if (values.json) {
    printJson({
      rendered: compiled.rendered,
      target: compiled.target,
      lint: compiled.lint,
      questions: compiled.questions,
      ir: compiled.ir,
    });
  } else if (harness) {
    const artifact = exportForHarness(compiled.ir, resolveHarness(harness));
    process.stdout.write(artifact.content);
  } else {
    process.stdout.write(`${compiled.rendered}\n`);
    process.stderr.write(
      `\nlint: ${compiled.lint.score}/100 — ${compiled.lint.verdict}\n`,
    );
    if (compiled.questions.length > 0) {
      process.stderr.write("open questions:\n");
      for (const question of compiled.questions) {
        process.stderr.write(`  - ${question.question}\n`);
      }
    }
  }

  const out = str(values.out);
  if (out) {
    const artifact = harness
      ? exportForHarness(compiled.ir, resolveHarness(harness))
      : undefined;
    writeOut(out, artifact ? artifact.content : compiled.rendered);
  }

  return 0;
}

async function cmdLint(): Promise<number> {
  const input = readInput();
  const lint = lintPrompt(input, { maxWords: num(values["max-words"]) });

  if (values.json) {
    printJson(lint);
  } else {
    process.stdout.write(`${lint.score}/100 — ${lint.verdict}\n`);
    for (const dimension of lint.dimensions) {
      process.stdout.write(
        `  ${dimension.passed ? "✓" : "✗"} ${dimension.id}${
          dimension.evidence ? ` (${dimension.evidence})` : ""
        }\n`,
      );
    }
    for (const issue of lint.issues) {
      process.stdout.write(`  ! ${issue.description} → ${issue.fix}\n`);
    }
  }

  const minScore = num(values["min-score"]);
  if (minScore !== undefined && lint.score < minScore) {
    process.stderr.write(
      `lint score ${lint.score} is below the required ${minScore}\n`,
    );
    return 2;
  }
  return 0;
}

async function cmdImprove(): Promise<number> {
  const input = readInput();
  const feedback = str(values.feedback);
  if (!feedback) {
    throw new Error("Missing --feedback (e.g. --feedback \"shorter\").");
  }

  const result = await improvePrompt(input, feedback, {
    targetId: str(values.target),
  });

  if (values.json) {
    printJson(result);
  } else {
    process.stdout.write(`${result.after}\n`);
    process.stderr.write(
      `\n${result.changes.summary}\n`,
    );
  }

  const out = str(values.out);
  if (out) writeOut(out, result.after);
  return 0;
}

async function cmdExport(): Promise<number> {
  const input = readInput();
  const compiled = await compilePrompt(input, {
    targetId: str(values.target),
  });

  if (values.all) {
    const bundle = buildHarnessBundle(compiled.ir);
    const dir = resolve(str(values.dir) || "prompt-studio-export");
    mkdirSync(dir, { recursive: true });

    for (const entry of bundle.files) {
      const target = join(dir, entry.artifact.fileName);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, entry.artifact.content, "utf8");
    }
    writeFileSync(
      join(dir, "manifest.json"),
      `${JSON.stringify(
        {
          goal: bundle.goal,
          target: bundle.target,
          totalFiles: bundle.totalFiles,
          totalTokens: bundle.totalTokens,
          files: bundle.files.map((entry) => ({
            fileName: entry.artifact.fileName,
            format: entry.artifact.format,
            tokens: entry.tokens.estimatedTokens,
          })),
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    process.stderr.write(`wrote ${bundle.totalFiles} files to ${dir}\n`);
    return 0;
  }

  const artifact = exportForHarness(compiled.ir, resolveHarness(values.harness));
  const out = str(values.out);
  if (out) {
    writeOut(out, artifact.content);
  } else {
    process.stdout.write(artifact.content);
  }
  return 0;
}

async function cmdInstall(): Promise<number> {
  const input = readInput();
  const format = resolveHarness(values.harness);
  const compiled = await compilePrompt(input, {
    targetId: str(values.target),
  });
  const artifact = exportForHarness(compiled.ir, format);
  const slug = slugify(compiled.ir.intent.goal);
  const root = resolve(str(values.dir) || ".");
  const destination = join(root, harnessPath(format, slug));

  if (values["dry-run"]) {
    process.stdout.write(
      `would write ${destination}\n\n${artifact.content.slice(0, 400)}\n`,
    );
    return 0;
  }

  mkdirSync(dirname(destination), { recursive: true });
  if (existsSync(destination) && !values.force) {
    copyFileSync(destination, `${destination}.bak`);
    process.stderr.write(`backed up ${destination} → ${destination}.bak\n`);
  }
  writeFileSync(destination, artifact.content, "utf8");
  process.stdout.write(`installed ${format} → ${destination}\n`);
  return 0;
}

function collectPromptFiles(dir: string, found: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return found;
  }
  for (const entry of entries) {
    if (["node_modules", ".git", "dist", ".next", "build", "coverage"].includes(entry)) {
      continue;
    }
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      collectPromptFiles(full, found);
      continue;
    }
    const name = basename(full);
    if (
      name === "CLAUDE.md" ||
      name === "AGENTS.md" ||
      name === "SKILL.md" ||
      name.endsWith(".mdc")
    ) {
      found.push(full);
    }
  }
  return found;
}

async function cmdLintRepo(): Promise<number> {
  const root = resolve(str(values.dir) || ".");
  const minScore = num(values["min-score"]) ?? 60;
  const files = collectPromptFiles(root);

  if (files.length === 0) {
    process.stderr.write(`no prompt files found under ${root}\n`);
    return 0;
  }

  const results = files.map((file) => {
    const lint = lintPrompt(readFileSync(file, "utf8"));
    return {
      file: file.replace(`${root}/`, ""),
      score: lint.score,
      verdict: lint.verdict,
      missing: lint.dimensions.filter((d) => !d.passed).map((d) => d.id),
    };
  });

  if (values.json) {
    printJson({ minScore, results });
  } else {
    for (const result of results) {
      process.stdout.write(
        `${result.score.toString().padStart(3)}  ${result.verdict.padEnd(6)}  ${result.file}${
          result.missing.length > 0 ? `  (missing: ${result.missing.join(", ")})` : ""
        }\n`,
      );
    }
  }

  const failing = results.filter((result) => result.score < minScore);
  if (failing.length > 0) {
    process.stderr.write(
      `${failing.length} file(s) below the minimum score of ${minScore}\n`,
    );
    return 2;
  }
  return 0;
}

function printHelp(): void {
  process.stdout.write(`prompt-studio ${VERSION} — deterministic prompt compiler (no model)

Usage:
  prompt-studio compile "<text>" [--target chat_completion] [--harness agents_md] [--out file]
  prompt-studio lint [file] [--json] [--min-score 60] [--max-words 900]
  prompt-studio improve [file] --feedback "more concrete" [--out file]
  prompt-studio export --harness agents_md [--out file]
  prompt-studio export --all [--dir prompt-studio-export]
  prompt-studio install --harness claude_md [--dir .] [--dry-run] [--force]
  prompt-studio lint-repo [--dir .] [--min-score 60] [--json]

Input can be a positional string, --input, --file, or stdin.

Harness formats: ${HARNESS_FORMATS.map((f) => f.format).join(", ")}

Examples:
  echo "I want a launch plan for a coffee shop" | prompt-studio compile --target chat_completion
  prompt-studio lint CLAUDE.md --min-score 70
  prompt-studio install --harness claude_md --dir . --dry-run
  prompt-studio export --all --dir out
  prompt-studio lint-repo --min-score 65
`);
}

// ============================================================================
// Main
// ============================================================================

async function main(): Promise<number> {
  if (values.version) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (values.help || command === "help") {
    printHelp();
    return 0;
  }

  switch (command) {
    case "compile":
      return cmdCompile();
    case "lint":
      return cmdLint();
    case "improve":
      return cmdImprove();
    case "export":
      return cmdExport();
    case "install":
      return cmdInstall();
    case "lint-repo":
      return cmdLintRepo();
    default:
      process.stderr.write(`Unknown command: ${command}\n\n`);
      printHelp();
      return 1;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    process.stderr.write(
      `error: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
