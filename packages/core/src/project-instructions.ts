/**
 * Project Instructions Builder
 *
 * Pure function: takes what a scanner already discovered about a repository and
 * produces AGENTS.md / CLAUDE.md content. No filesystem access lives here, so
 * the browser bundle stays clean.
 */

export interface ProjectFile {
  /** Repository-relative path */
  path: string;

  /** Optional one-line purpose */
  purpose?: string;
}

export interface ProjectInstructionsInput {
  /** Project name */
  name: string;

  /** One-paragraph description */
  summary?: string;

  /** Languages, frameworks, package managers */
  stack?: string[];

  /** Notable files, ordered by importance */
  files?: ProjectFile[];

  /** Run/build/test commands */
  commands?: string[];

  /** Coding conventions the agent must follow */
  conventions?: string[];

  /** Current state, blockers, next steps */
  session?: string[];

  /** Hard constraints (never do X) */
  constraints?: string[];
}

export interface ProjectInstructionsResult {
  fileName: "AGENTS.md";
  content: string;
}

function bullets(items: string[]): string[] {
  return items.map((item) => `- ${item}`);
}

/**
 * Build project instructions for a coding harness.
 */
export function buildProjectInstructions(
  input: ProjectInstructionsInput,
): ProjectInstructionsResult {
  const lines: string[] = [];

  lines.push(`# ${input.name}`, "");

  if (input.summary) {
    lines.push("## Context", "", input.summary.trim(), "");
  }

  if (input.stack?.length) {
    lines.push("## Stack", "", ...bullets(input.stack), "");
  }

  if (input.commands?.length) {
    lines.push("## Commands", "", ...bullets(input.commands), "");
  }

  if (input.files?.length) {
    lines.push("## Structure", "");
    for (const file of input.files) {
      lines.push(file.purpose ? `- \`${file.path}\` — ${file.purpose}` : `- \`${file.path}\``);
    }
    lines.push("");
  }

  if (input.conventions?.length) {
    lines.push("## Conventions", "", ...bullets(input.conventions), "");
  }

  if (input.constraints?.length) {
    lines.push("## Hard constraints", "", ...bullets(input.constraints), "");
  }

  if (input.session?.length) {
    lines.push("## Session state", "", ...bullets(input.session), "");
  }

  lines.push(
    "## Working agreement",
    "",
    "- Read the files above before editing; never guess their contents.",
    "- Keep changes scoped to the task; do not refactor unrelated code.",
    "- Report what was verified and what was not.",
    "",
  );

  return {
    fileName: "AGENTS.md",
    content: lines.join("\n"),
  };
}
