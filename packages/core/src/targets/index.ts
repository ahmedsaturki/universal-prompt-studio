/**
 * Target Definitions
 *
 * Versioned output target definitions for rendering.
 */

import type { TargetDefinition, TargetConstraints } from "../ir.js";
import { MVP_TARGETS } from "../ir.js";

// Re-export the types from ir
export type { TargetDefinition, TargetConstraints } from "../ir.js";

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get all available targets with their definitions
 * This function returns the MVP_TARGETS for now, but can be extended
 * to include custom targets from the database.
 */
export function getAllTargets(): Record<string, TargetDefinition> {
  return MVP_TARGETS;
}

/**
 * Get a specific target by ID
 */
export function getTarget(id: string): TargetDefinition | undefined {
  return MVP_TARGETS[id];
}

/**
 * List all available target IDs
 */
export function listTargetIds(): string[] {
  return Object.keys(MVP_TARGETS);
}
