/**
 * Target Definitions
 *
 * Versioned output target definitions for rendering. Built-in targets live in
 * MVP_TARGETS; custom targets can be registered at runtime via the plugin API.
 */

import type { TargetDefinition, TargetConstraints } from "../ir.js";
import { MVP_TARGETS } from "../ir.js";

// Re-export the types from ir
export type { TargetDefinition, TargetConstraints } from "../ir.js";

// ============================================================================
// Plugin registry (in-memory, per-process)
// ============================================================================

const customTargets = new Map<string, TargetDefinition>();

export interface RegisterTargetResult {
  ok: boolean;
  reason?: string;
}

export function registerTarget(def: TargetDefinition): RegisterTargetResult {
  if (!def || typeof def.id !== "string" || !def.id.trim()) {
    return { ok: false, reason: "target id is required" };
  }
  if (MVP_TARGETS[def.id]) {
    return { ok: false, reason: `target '${def.id}' is a built-in and cannot be overridden` };
  }
  if (!def.template || typeof def.template !== "string") {
    return { ok: false, reason: "target template is required" };
  }
  if (!def.version || typeof def.version !== "string") {
    return { ok: false, reason: "target version is required" };
  }
  customTargets.set(def.id, { ...def });
  return { ok: true };
}

export function unregisterTarget(id: string): boolean {
  return customTargets.delete(id);
}

export function isCustomTarget(id: string): boolean {
  return customTargets.has(id);
}

export function clearCustomTargets(): void {
  customTargets.clear();
}

// ============================================================================
// Helper Functions
// ============================================================================

/** Get all available targets (built-in + registered). */
export function getAllTargets(): Record<string, TargetDefinition> {
  const out: Record<string, TargetDefinition> = { ...MVP_TARGETS };
  for (const [id, def] of customTargets) out[id] = def;
  return out;
}

/** Get a specific target by ID (built-in or registered). */
export function getTarget(id: string): TargetDefinition | undefined {
  return MVP_TARGETS[id] ?? customTargets.get(id);
}

/** List all available target IDs (built-in + registered). */
export function listTargetIds(): string[] {
  return [...Object.keys(MVP_TARGETS), ...customTargets.keys()];
}

/** Validate a target id against the registry. */
export function isValidTarget(id: string): boolean {
  return getTarget(id) !== undefined;
}
