---
name: prompt-studio
description: Turn plain language into a professional, structured prompt — with no model call. Compiles intent into prompts for any harness (Claude Code, Codex, OpenCode, Cursor, DeepSeek), lints prompts for missing structure, and exports the file your harness reads.
---

# Prompt Studio Skill

Turns a rough request into a prompt with a role, task, context, hard
constraints, success criteria, and an output contract — deterministically.

**No model is called.** The harness running this skill already provides the
model. Prompt Studio is the compiler: same input, same output, offline, free,
and auditable.

## Install

```bash
npm install @prompt-studio/skill
```

The package depends on `@prompt-studio/core` and `@prompt-studio/pipeline`
(local file dependencies until the packages are published).

## Tools

Every function returns `{ success, data?, error? }`.

| Function | What it does |
| --- | --- |
| `studio_understand({ input })` | Intent Ledger: goal, audience, success criteria, constraints, gaps, blocking questions |
| `studio_compile({ input, targetId? })` | Compile plain language into a finished prompt; includes the structural lint |
| `studio_critique({ content })` | Structural report: which elements are present or missing, with a fix for each |
| `studio_lint({ content })` | Alias of `studio_critique` |
| `studio_refine({ content, feedback })` | Rewrite the prompt with feedback; returns score before and after |
| `studio_decompose({ content })` | Split a prompt into ordered steps with contracts |
| `studio_export({ input, format })` | Emit `CLAUDE.md`, `AGENTS.md`, a Cursor rule, `SKILL.md`, an OpenCode agent, or an MCP tool definition |
| `studio_test({ input, iterations? })` | Dry-run compile check; reports only what it observed |

### Harness formats

`claude_md`, `agents_md`, `cursor_rule`, `skill_md`, `opencode_agent`,
`mcp_tool`.

## Usage

```ts
import { studio_compile, studio_export, studio_refine } from "@prompt-studio/skill";

const compiled = await studio_compile({
  input: "عايز خطة تسويق لمتجر قهوة صغير، معيار النجاح إن الخطة تشمل ميزانية وقنوات",
  targetId: "chat_completion",
});

if (!compiled.success) throw new Error(compiled.error);

// The rendered prompt contains the user's own content.
console.log(compiled.data.rendered);

// The file Claude Code reads.
const claudeMd = await studio_export({
  input: "اكتب لي دليل مراجعة كود للفريق",
  format: "claude_md",
});

// Rewrite with feedback; both scores are real.
const refined = await studio_refine({
  content: String(compiled.data.rendered),
  feedback: "shorter",
});
```

## The MCP server

The same tools are exposed over MCP (stdio) by `prompt-studio-mcp`:

```bash
node packages/mcp-server/dist/index.js
```

Tools: `studio_understand`, `studio_compile`, `studio_critique`,
`studio_refine`, `studio_decompose`, `studio_library`, `studio_test`,
`studio_lint`, `studio_export`.

Resources: `mcp://studio/targets`, `mcp://studio/rubric`,
`mcp://studio/prompts`.

## What this does NOT do

- It does not call an LLM, and it has no provider configuration.
- It does not grade "quality" with a model. The score is a weighted measure of
  structural completeness, and it says so.
- It does not claim a test passed unless the compile actually succeeded.
