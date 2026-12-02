/**
 * Lineage / provenance tracking for compiled prompts.
 *
 * A lineage entry records that one prompt IR was derived from another via a
 * named transform (compile, fork, refine, ...). The chain lets callers answer
 * "where did this prompt come from?".
 */

import type { PromptIR, LineageEntry } from "./ir.js";

export interface LineageOptions {
  parentId: string;
  transform: string;
  timestamp?: string;
  version?: number;
}

export function appendLineage(ir: PromptIR, opts: LineageOptions): PromptIR {
  const entry: LineageEntry = {
    parentId: opts.parentId,
    transform: opts.transform,
    timestamp: opts.timestamp ?? new Date().toISOString(),
    version: opts.version,
  };
  const existing = Array.isArray(ir.lineage) ? ir.lineage : [];
  return { ...ir, lineage: [...existing, entry] };
}

export function getLineage(ir: PromptIR): LineageEntry[] {
  return Array.isArray(ir.lineage) ? ir.lineage : [];
}

export function lineageDepth(ir: PromptIR): number {
  return getLineage(ir).length;
}

export function rootParent(ir: PromptIR): string | null {
  const chain = getLineage(ir);
  return chain.length > 0 ? chain[0].parentId : null;
}

export function hasTransform(ir: PromptIR, transform: string): boolean {
  return getLineage(ir).some((e) => e.transform === transform);
}
