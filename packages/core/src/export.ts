/**
 * Export Renderers for Prompt IR
 *
 * Provides multiple export format renderers for the same IR document.
 * Supports: plain text, Markdown, XML, JSON IR, Claude Project instructions
 */

import type { PromptIR, Intent, Constraint, Preference } from "./ir.js";

// ============================================================================
// Export Types
// ============================================================================

export type ExportFormat =
  "plain" | "markdown" | "xml" | "json" | "project-instructions";

export interface ExportOptions {
  /** Language for output */
  outputLanguage?: string;
  /** Include provenance information */
  includeProvenance?: boolean;
  /** Include critique results */
  includeCritique?: boolean;
  /** Include assumptions */
  includeAssumptions?: boolean;
  /** Custom title for the exported prompt */
  title?: string;
  /** Custom description */
  description?: string;
}

export interface ExportResult {
  /** Exported content */
  content: string;
  /** MIME type for the content */
  mimeType: string;
  /** File extension */
  extension: string;
  /** Format used */
  format: ExportFormat;
}

// ============================================================================
// Export Renderers
// ============================================================================

/**
 * Render Prompt IR to Plain Text format
 */
export function renderPlain(
  ir: PromptIR,
  options?: Partial<ExportOptions>,
): ExportResult {
  const content = [
    `Title: ${options?.title ?? ir.intent.goal}`,
    ``,
    `Description: ${options?.description ?? "Prompt generated from Intent Ledger"}`,
    ``,
    `Goal: ${ir.intent.goal}`,
    ``,
    `Audience: ${ir.intent.audience}`,
    ``,
    `Success Criteria: ${ir.intent.successCriteria}`,
    ``,
    renderConstraints(ir.intent.constraints),
    renderPreferences(ir.intent.preferences),
    renderNonGoals(ir.intent.nonGoals),
    renderKnownUnknowns(ir.intent.knownUnknowns),
    renderTarget(ir.target),
    renderTags(ir.tags),
  ]
    .filter(Boolean)
    .join("\n");

  return {
    content,
    mimeType: "text/plain",
    extension: ".txt",
    format: "plain",
  };
}

/**
 * Render Prompt IR to Markdown format
 */
export function renderMarkdown(
  ir: PromptIR,
  options?: Partial<ExportOptions>,
): ExportResult {
  const content = [
    `# ${options?.title ?? ir.intent.goal}`,
    ``,
    options?.description ? `> ${options.description}` : "",
    ``,
    `## Goal`,
    ir.intent.goal,
    ``,
    `## Audience`,
    ir.intent.audience,
    ``,
    `## Success Criteria`,
    ir.intent.successCriteria,
    ``,
    renderConstraintsMd(ir.intent.constraints),
    renderPreferencesMd(ir.intent.preferences),
    renderNonGoalsMd(ir.intent.nonGoals),
    renderKnownUnknownsMd(ir.intent.knownUnknowns),
    renderTargetMd(ir.target),
    renderTagsMd(ir.tags),
  ]
    .filter(Boolean)
    .join("\n");

  return {
    content,
    mimeType: "text/markdown",
    extension: ".md",
    format: "markdown",
  };
}

/**
 * Render Prompt IR to XML format (Claude Task Prompt)
 */
export function renderXml(
  ir: PromptIR,
  options?: Partial<ExportOptions>,
): ExportResult {
  const content = [
    `<instructions>`,
    `  <context>`,
    `    ${ir.intent.goal}`,
    `  </context>`,
    ``,
    `  <task>`,
    renderConstraintsXml(ir.intent.constraints),
    renderPreferencesXml(ir.intent.preferences),
    `  </task>`,
    ``,
    `  <success_criteria>`,
    ir.intent.successCriteria,
    `  </success_criteria>`,
    ``,
    `  <output_format>`,
    `    Plain text or Markdown format`,
    `  </output_format>`,
    `</instructions>`,
  ].join("\n");

  return {
    content,
    mimeType: "application/xml",
    extension: ".xml",
    format: "xml",
  };
}

/**
 * Render Prompt IR to JSON format (raw IR)
 */
export function renderJson(
  ir: PromptIR,
  options?: Partial<ExportOptions>,
): ExportResult {
  const content = JSON.stringify(ir, null, 2);

  return {
    content,
    mimeType: "application/json",
    extension: ".json",
    format: "json",
  };
}

/**
 * Render Prompt IR to Claude Project Instructions format
 */
export function renderProjectInstructions(
  ir: PromptIR,
  options?: Partial<ExportOptions>,
): ExportResult {
  const content = [
    `# Project: ${options?.title ?? ir.intent.goal}`,
    ``,
    `## Context`,
    ir.intent.goal,
    ``,
    `## Conventions`,
    renderProjectConventions(ir),
    ``,
    `## Session Conventions`,
    `Use these prompts for consistent outputs.`,
    ``,
    `## Available Targets`,
    renderAvailableTargets(ir.target),
    ``,
    `## Rubric`,
    renderRubricSummary(),
    ``.trim(),
  ].join("\n");

  return {
    content,
    mimeType: "text/markdown",
    extension: ".md",
    format: "project-instructions",
  };
}

// ============================================================================
// Universal Renderer Dispatcher
// ============================================================================

/**
 * Render Prompt IR to the specified format
 */
export function exportPrompt(
  ir: PromptIR,
  format: ExportFormat,
  options?: ExportOptions,
): ExportResult {
  const mergedOptions = { format, ...options };

  switch (format) {
    case "plain":
      return renderPlain(ir, mergedOptions);
    case "markdown":
      return renderMarkdown(ir, mergedOptions);
    case "xml":
      return renderXml(ir, mergedOptions);
    case "json":
      return renderJson(ir, mergedOptions);
    case "project-instructions":
      return renderProjectInstructions(ir, mergedOptions);
    default: {
      const _exhaustiveCheck: never = format;
      throw new Error(`Unknown export format: ${_exhaustiveCheck}`);
    }
  }
}

// ============================================================================
// Helper Functions
// ============================================================================

function renderConstraints(constraints: Constraint[]): string {
  if (!constraints || constraints.length === 0) return "";
  return `Constraints:\n${constraints.map((c) => `  - ${c.description} (source: ${c.source})`).join("\n")}`;
}

function renderConstraintsMd(constraints: Constraint[]): string {
  if (!constraints || constraints.length === 0) return "";
  return `## Constraints\n\n${constraints.map((c) => `- **${c.source}**: ${c.description}`).join("\n")}\n`;
}

function renderConstraintsXml(constraints: Constraint[]): string {
  if (!constraints || constraints.length === 0) return "";
  return `<constraints>\n${constraints.map((c) => `    <constraint>${c.description}</constraint>`).join("\n")}\n  </constraints>`;
}

function renderPreferences(preferences: Preference[]): string {
  if (!preferences || preferences.length === 0) return "";
  return `Preferences:\n${preferences.map((p) => `  - ${p.description} (weight: ${p.weight})`).join("\n")}`;
}

function renderPreferencesMd(preferences: Preference[]): string {
  if (!preferences || preferences.length === 0) return "";
  return `## Preferences\n\n${preferences.map((p) => `- ${p.description} (weight: ${p.weight})`).join("\n")}\n`;
}

function renderPreferencesXml(preferences: Preference[]): string {
  if (!preferences || preferences.length === 0) return "";
  return `<preferences>\n${preferences.map((p) => `    <preference weight="${p.weight}">${p.description}</preference>`).join("\n")}\n  </preferences>`;
}

function renderNonGoals(nonGoals: string[]): string {
  if (!nonGoals || nonGoals.length === 0) return "";
  return `Non-Goals:\n${nonGoals.map((ng) => `  - ${ng}`).join("\n")}`;
}

function renderNonGoalsMd(nonGoals: string[]): string {
  if (!nonGoals || nonGoals.length === 0) return "";
  return `## Non-Goals\n\n${nonGoals.map((ng) => `- ${ng}`).join("\n")}\n`;
}

function renderKnownUnknowns(
  knownUnknowns: { description: string; blocking: boolean }[],
): string {
  if (!knownUnknowns || knownUnknowns.length === 0) return "";
  return `Known Unknowns:\n${knownUnknowns.map((ku) => `  - ${ku.description} (blocking: ${ku.blocking})`).join("\n")}`;
}

function renderKnownUnknownsMd(
  knownUnknowns: { description: string; blocking: boolean }[],
): string {
  if (!knownUnknowns || knownUnknowns.length === 0) return "";
  return `## Known Unknowns\n\n${knownUnknowns.map((ku) => `- ${ku.description} (blocking: ${ku.blocking})`).join("\n")}\n`;
}

function renderTarget(target: { id: string; version: string }): string {
  return `Target: ${target.id} (v${target.version})`;
}

function renderTargetMd(target: { id: string; version: string }): string {
  return `## Target\n\n${target.id} (v${target.version})\n`;
}

function renderTags(tags: Record<string, string | string[]>): string {
  if (!tags || Object.keys(tags).length === 0) return "";
  const tagLines = Object.entries(tags).map(
    ([k, v]) => `  - ${k}: ${Array.isArray(v) ? v.join(", ") : v}`,
  );
  return `Tags:\n${tagLines.join("\n")}`;
}

function renderTagsMd(tags: Record<string, string | string[]>): string {
  if (!tags || Object.keys(tags).length === 0) return "";
  return `## Tags\n\n${Object.entries(tags)
    .map(([k, v]) => `**${k}**: ${Array.isArray(v) ? v.join(", ") : v}`)
    .join("\n")}\n`;
}

function renderProjectConventions(ir: PromptIR): string {
  const lines: string[] = [];

  if (ir.critiqueResult?.issues && ir.critiqueResult.issues.length > 0) {
    lines.push("### Quality Guidelines");
    ir.critiqueResult.issues.forEach((issue) => {
      lines.push(`- ${issue.description}`);
    });
    lines.push("");
  }

  const constraints = ir.intent.constraints.filter((c) => c.source === "user");
  if (constraints.length > 0) {
    lines.push("### User Constraints");
    constraints.forEach((c) => {
      lines.push(`- ${c.description}`);
    });
    lines.push("");
  }

  if (lines.length === 0) {
    lines.push("No specific conventions defined.");
  }

  return lines.join("\n");
}

function renderAvailableTargets(target: {
  id: string;
  version: string;
}): string {
  const targets = [
    "chat_completion",
    "system_prompt",
    "project_instructions",
    "markdown_prompt",
    "two_step_chain",
  ];
  return targets.map((t) => `- \`${t}\``).join("\n");
}

function renderRubricSummary(): string {
  const dimensions = [
    "Intent Fidelity",
    "Completeness",
    "Unambiguity",
    "Economy",
    "Robustness",
    "Verifiability",
    "Format Clarity",
    "Model Fit",
    "Honesty",
    "Safety Stakes",
  ];
  return dimensions.map((d) => `- ${d} (max: 5)`).join("\n");
}
