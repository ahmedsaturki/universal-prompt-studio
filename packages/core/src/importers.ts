/**
 * Importers for external prompt-template formats (LangChain, LlamaIndex).
 *
 * Converts their prompt templates into a Universal Prompt Studio PromptIR
 * deterministically (no model). Supports raw template strings and JSON
 * serialized templates.
 */

import { createHash } from "crypto";
import type { PromptIR, Intent } from "./ir.js";

export type ExternalFormat = "langchain" | "llamaindex" | "auto";

export interface ImportedPrompt {
  format: "langchain" | "llamaindex";
  variables: string[];
  template: string;
  messages?: { role: string; content: string }[];
}

const VAR_RE = /\{\{\s*([a-zA-Z_][\w]*)\s*\}\}|\{([a-zA-Z_][\w]*)\}/g;

function extractVars(text: string): string[] {
  const set = new Set<string>();
  let m: RegExpExecArray | null;
  const re = new RegExp(VAR_RE.source, "g");
  while ((m = re.exec(text)) !== null) {
    const name = m[1] || m[2];
    if (name) set.add(name);
  }
  return Array.from(set);
}

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

function defaultIntent(goal: string): Intent {
  return {
    goal,
    audience: "developer",
    successCriteria: "Clear, actionable prompt output",
    constraints: [],
    preferences: [],
    nonGoals: [],
    knownUnknowns: [],
    contradictions: [],
    failureModes: [],
  };
}

function buildIR(template: string, variables: string[], format: string): PromptIR {
  const now = new Date().toISOString();
  const hash = sha256(template);
  const goal = template.length > 4000 ? template.slice(0, 4000) + "…" : template;
  return {
    schemaVersion: "1.0.0",
    id: `import_${hash.slice(0, 12)}`,
    sourceHash: hash,
    outputLanguage: "en",
    intent: defaultIntent(goal),
    target: { id: "chat_completion", version: "1.0.0" },
    tags: {
      source: format,
      variables,
    },
    createdAt: now,
    updatedAt: now,
  };
}

function extractTemplateFromJson(obj: any): { template: string; variables: string[]; messages?: { role: string; content: string }[]; format: "langchain" | "llamaindex" } {
  const formatHint = JSON.stringify(obj).toLowerCase();
  const isLlama = formatHint.includes("llama");
  const format: "langchain" | "llamaindex" = isLlama ? "llamaindex" : "langchain";

  let messages: { role: string; content: string }[] | undefined;
  if (Array.isArray(obj.messages)) {
    messages = obj.messages.map((m: any) => ({
      role: String(m.role ?? m.type ?? "user"),
      content: String(m.content ?? m.template ?? m.text ?? ""),
    }));
  }

  let template = "";
  if (messages) {
    template = messages.map((m) => `${m.role}: ${m.content}`).join("\n\n");
  } else {
    template = String(
      obj.template ?? obj.template_str ?? obj.prompt ?? obj.text ?? obj.content ?? "",
    );
  }

  const variables: string[] = Array.isArray(obj.input_variables)
    ? obj.input_variables.map(String)
    : Array.isArray(obj.variables)
    ? obj.variables.map(String)
    : extractVars(template);

  return { template, variables, messages, format };
}

function detectFormatFromText(input: string): "langchain" | "llamaindex" {
  const low = input.toLowerCase();
  if (low.includes("llama") || low.includes("llama_index") || low.includes("llamaindex")) return "llamaindex";
  return "langchain";
}

export function parseExternalPrompt(input: string, format: ExternalFormat = "auto"): PromptIR {
  const trimmed = input.trim();
  let template = "";
  let variables: string[] = [];
  let detected: "langchain" | "llamaindex" = format === "llamaindex" ? "llamaindex" : "langchain";

  // Try JSON first
  try {
    const obj = JSON.parse(trimmed);
    const extracted = extractTemplateFromJson(obj);
    template = extracted.template;
    variables = extracted.variables;
    if (format === "auto") detected = extracted.format;
  } catch {
    // Raw template string
    template = trimmed;
    variables = extractVars(template);
    if (format === "auto") detected = detectFormatFromText(trimmed);
  }

  if (!variables.length) variables = extractVars(template);

  return buildIR(template, variables, detected);
}

export function parseLangChainPrompt(input: string): PromptIR {
  return parseExternalPrompt(input, "langchain");
}

export function parseLlamaIndexPrompt(input: string): PromptIR {
  return parseExternalPrompt(input, "llamaindex");
}

export function extractExternalVariables(input: string): string[] {
  try {
    const obj = JSON.parse(input.trim());
    const extracted = extractTemplateFromJson(obj);
    return extracted.variables.length ? extracted.variables : extractVars(extracted.template);
  } catch {
    return extractVars(input);
  }
}
