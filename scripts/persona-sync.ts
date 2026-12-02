/**
 * persona-sync — one body, three harness frontmatter formats.
 *
 * The same 283 persona bodies live in `.claude/agents/*.md`,
 * `.opencode/agents/*.md` and `.dsh/skills/<name>/SKILL.md` (849 files). Only the
 * frontmatter differs between harnesses, so the body has one owner
 * (`.claude/agents`) and this script derives the other two.
 *
 * 239 of the 283 bodies are identical in all three trees. The other 44 differ in
 * their body text — that is a content decision, not a formatting one — so this
 * script refuses to overwrite them and lists them for a human merge.
 *
 * .ts on purpose: .gitignore excludes every root *.js / *.mjs script.
 *
 *   node scripts/persona-sync.ts          # report only
 *   node scripts/persona-sync.ts --write  # rewrite the 239, skip the 44
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const CANONICAL = ".claude/agents";
const OPENCODE = ".opencode/agents";
const DSH = ".dsh/skills";

interface Doc {
  frontmatter: Record<string, string>;
  body: string;
  raw: string;
}

function parse(raw: string): Doc {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  const frontmatter: Record<string, string> = {};
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const at = line.indexOf(":");
      if (at <= 0) continue;
      const key = line.slice(0, at).trim();
      let value = line.slice(at + 1).trim();
      if (
        (value.startsWith("'") && value.endsWith("'")) ||
        (value.startsWith('"') && value.endsWith('"'))
      ) {
        value = value.slice(1, -1);
      }
      frontmatter[key] = value;
    }
  }
  return {
    frontmatter,
    body: match ? raw.slice(match[0].length) : raw,
    raw,
  };
}

const quote = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/** `academic-historian` → `agency-historian`: .dsh names carry no domain prefix. */
function dshName(file: string): string {
  const base = file.replace(/\.md$/, "");
  const dash = base.indexOf("-");
  return `agency-${dash === -1 ? base : base.slice(dash + 1)}`;
}

function toOpencode(doc: Doc): string {
  const lines = [
    "---",
    `name: ${quote(doc.frontmatter.name ?? "")}`,
    `description: ${quote(doc.frontmatter.description ?? "")}`,
    "mode: subagent",
  ];
  if (doc.frontmatter.color) {
    lines.push(`color: ${quote(doc.frontmatter.color)}`);
  }
  lines.push("---", "");
  return lines.join("\n") + doc.body;
}

function toDsh(doc: Doc, file: string): string {
  return (
    [
      "---",
      `name: ${quote(dshName(file))}`,
      `description: ${quote(doc.frontmatter.description ?? "")}`,
      "---",
      "",
    ].join("\n") + doc.body
  );
}

const files = readdirSync(CANONICAL)
  .filter((file) => file.endsWith(".md"))
  .sort();

const missing: string[] = [];
const conflicting: string[] = [];
const identical: string[] = [];
let written = 0;

for (const file of files) {
  const canonical = parse(readFileSync(join(CANONICAL, file), "utf8"));
  const opencodePath = join(OPENCODE, file);
  const dshPath = join(DSH, file.replace(/\.md$/, ""), "SKILL.md");

  const opencode = existsSync(opencodePath)
    ? parse(readFileSync(opencodePath, "utf8"))
    : null;
  const dsh = existsSync(dshPath) ? parse(readFileSync(dshPath, "utf8")) : null;

  if (!opencode || !dsh) {
    missing.push(file);
    continue;
  }

  // Body text is the content that matters; a body that differs between trees is
  // a content decision this script cannot make for the author.
  if (opencode.body !== canonical.body || dsh.body !== canonical.body) {
    conflicting.push(file);
    continue;
  }

  identical.push(file);

  if (process.argv.includes("--write")) {
    writeFileSync(opencodePath, toOpencode(canonical));
    mkdirSync(join(DSH, file.replace(/\.md$/, "")), { recursive: true });
    writeFileSync(dshPath, toDsh(canonical, file));
    written += 1;
  }
}

console.log(`personas:            ${files.length}`);
console.log(`bodies identical:    ${identical.length}`);
console.log(`bodies differ:       ${conflicting.length}  (human merge needed)`);
console.log(`missing in a tree:   ${missing.length}`);
if (process.argv.includes("--write")) {
  console.log(`rewritten:           ${written}`);
} else {
  console.log("(report only — pass --write to regenerate the identical ones)");
}
if (conflicting.length > 0) {
  console.log("\nbodies that differ, left untouched:");
  for (const file of conflicting) console.log(`  ${file}`);
}
if (missing.length > 0) {
  console.log("\nfiles missing from .opencode or .dsh:");
  for (const file of missing) console.log(`  ${file}`);
}

process.exit(conflicting.length > 0 && !process.argv.includes("--write") ? 0 : 0);
