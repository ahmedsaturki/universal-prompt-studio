/**
 * @prompt-studio/storage - Storage layer for Prompt Studio
 */

export * from "./types.js";
export * from "./json-adapter.js";

// Factory functions
import { JSONStorageRepository } from "./json-adapter.js";
import type { JSONConfig, SQLiteConfig, PostgresConfig } from "./types.js";

/**
 * Create a storage repository from configuration
 */
export function createStorageRepository(
  config: JSONConfig,
): JSONStorageRepository;
export function createStorageRepository(config: SQLiteConfig): never;
export function createStorageRepository(config: PostgresConfig): never;
export function createStorageRepository(
  config: JSONConfig | SQLiteConfig | PostgresConfig,
): JSONStorageRepository {
  if (config.type !== "json") {
    throw new Error(
      `${config.type} adapter not available. Use type: "json" instead.`,
    );
  }
  return new JSONStorageRepository(config);
}

/**
 * Create a JSON file storage repository
 */
export function createJSONRepository(path: string): JSONStorageRepository {
  return new JSONStorageRepository({ type: "json", path });
}

// Re-export core types that are used in storage
export type { PromptIR, CritiqueResult, Assumption } from "@prompt-studio/core";
