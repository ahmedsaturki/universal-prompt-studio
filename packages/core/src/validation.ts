/**
 * PromptIR Validation Utilities
 */

import type { PromptIR } from "./ir.js";

/**
 * Validates a PromptIR document against the schema
 */
export function validatePromptIR(ir: unknown): {
  valid: boolean;
  errors?: string[];
} {
  if (!ir || typeof ir !== "object") {
    return { valid: false, errors: ["IR must be an object"] };
  }

  const iri = ir as Partial<PromptIR>;
  const errors: string[] = [];

  if (iri.schemaVersion === undefined) {
    errors.push("Missing schemaVersion");
  }

  if (iri.id === undefined) {
    errors.push("Missing id");
  }

  if (!iri.sourceHash) {
    errors.push("Missing or empty sourceHash");
  }

  if (!iri.outputLanguage) {
    errors.push("Missing outputLanguage");
  }

  if (!iri.intent) {
    errors.push("Missing intent");
  } else {
    // Allow empty goal/audience for policy violations
    const isPolicyViolation = iri.intent.failureModes?.some(
      (f) =>
        f.includes("Policy violation") || f.includes("cannot be processed"),
    );

    if (!iri.intent.goal && !isPolicyViolation)
      errors.push("Missing intent.goal");
    if (!iri.intent.audience && !isPolicyViolation)
      errors.push("Missing intent.audience");
    // successCriteria can be empty for vague inputs
    if (!Array.isArray(iri.intent.constraints))
      errors.push("Missing or invalid intent.constraints");
  }

  if (!iri.target) {
    errors.push("Missing target");
  } else {
    if (!iri.target.id) errors.push("Missing target.id");
    if (!iri.target.version) errors.push("Missing target.version");
  }

  if (!iri.createdAt) {
    errors.push("Missing createdAt");
  }

  return {
    valid: errors.length === 0,
    errors: errors.length > 0 ? errors : undefined,
  };
}

/**
 * Creates a new PromptIR with current timestamp
 */
export function createPromptIR(
  sourceHash: string,
  outputLanguage: string,
  target: { id: string; version: string },
  options?: Partial<
    Omit<
      PromptIR,
      | "schemaVersion"
      | "id"
      | "sourceHash"
      | "outputLanguage"
      | "target"
      | "createdAt"
      | "updatedAt"
    >
  >,
): PromptIR {
  const now = new Date().toISOString();
  return {
    schemaVersion: "1.0.0",
    id: `ir_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    sourceHash,
    outputLanguage,
    target,
    createdAt: now,
    updatedAt: now,
    intent: {
      goal: "",
      audience: "",
      successCriteria: "",
      constraints: [],
      preferences: [],
      nonGoals: [],
      knownUnknowns: [],
      contradictions: [],
      failureModes: [],
    },
    tags: {},
    ...options,
  };
}
