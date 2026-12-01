/**
 * API Key Management
 *
 * Handles API key generation, storage, validation, and revocation.
 * Uses in-memory storage (swap to Redis for production).
 */
import { randomBytes } from "crypto";

// -- Key Storage (in-memory) --

export interface ApiKey {
  id: string;
  keyHash: string;
  scopes: ("read" | "write" | "admin")[];
  isActive: boolean;
  createdAt: string;
}

/**
 * In-memory key repository.
 * Replace with Redis / database in production.
 */
class KeyRepository {
  private store: Map<string, ApiKey> = new Map();

  get(keyId: string): ApiKey | undefined {
    return this.store.get(keyId);
  }

  create(keyData: {
    scopes: ("read" | "write" | "admin")[];
    expiresAt?: string;
  }): ApiKey {
    const id = randomBytes(16).toString("hex");
    const rawKey = `sk_${id}${randomBytes(8).toString("hex")}`;
    const keyHash = randomBytes(32).toString("hex");
    const now = new Date().toISOString();

    const key: ApiKey = {
      id,
      keyHash,
      scopes: keyData.scopes,
      isActive: true,
      createdAt: now,
    };

    this.store.set(id, key);
    return key;
  }

  updateActive(keyId: string, active: boolean): boolean {
    const key = this.store.get(keyId);
    if (key) {
      key.isActive = active;
    }
    return !!this.store.get(keyId)?.isActive;
  }

  revoke(keyId: string): boolean {
    const key = this.store.get(keyId);
    if (key) {
      key.isActive = false;
    }
    return this.store.delete(keyId);
  }

  listAll(): ApiKey[] {
    return Array.from(this.store.values()).filter((k) => k.isActive);
  }
}

export const keyRepository = new KeyRepository();

// -- Key Generation --

/**
 * Generate a new API key with the specified scopes.
 * The raw key is returned only once — store the id and hash, never the raw key.
 */
export function generateApiKey(
  scopes: ("read" | "write" | "admin")[] = ["read"],
): {
  id: string;
  rawKey: string; // Only use this to initialize; never log or store long-term
  apiKey: ApiKey;
} {
  const result = keyRepository.create({ scopes });
  // rawKey format: sk_<32-char-id><16-char-suffix> = 48 hex chars total
  // The ID is embedded at the start for validation purposes
  const rawKey = `sk_${result.id}${randomBytes(8).toString("hex")}`;
  return {
    id: result.id,
    rawKey,
    apiKey: result,
  };
}

// -- Local development key --

/**
 * A literal key accepted only when the server registered one. The API
 * bootstrap registers it outside production so the bundled web app works
 * locally without a manual key exchange. Production never sets it.
 */
let devKeyLiteral: string | null = null;

export function registerDevKey(rawKey: string): void {
  if (rawKey && rawKey.startsWith("sk_")) {
    devKeyLiteral = rawKey;
  }
}

// -- Key Validation --

/**
 * Validate an API key against the repository.
 * Returns the key metadata if valid, null if invalid/expired.
 *
 * Key format: sk_<32-char-id><16-char-secret><16-char-suffix>
 * The ID is the first 32 hex chars after sk_ prefix
 */
export async function validateApiKey(key: string): Promise<ApiKey | null> {
  if (devKeyLiteral && key === devKeyLiteral) {
    return {
      id: "local_dev",
      keyHash: "",
      scopes: ["read", "write", "admin"],
      isActive: true,
      createdAt: new Date(0).toISOString(),
    };
  }

  // Strip prefix if present, default to 48 hex chars total
  const cleanKey = key.startsWith("sk_") ? key.slice(3) : key;

  // Must have at least 32 chars (the ID portion)
  if (cleanKey.length < 32) {
    return null;
  }

  // Extract the ID (first 32 chars) from the key
  const keyId = cleanKey.substring(0, 32);

  // Validate that the ID is a valid hex string
  if (!/^[0-9a-f]{32}$/i.test(keyId)) {
    return null;
  }

  const keyData = keyRepository.get(keyId);
  if (!keyData) {
    return null;
  }

  // Check if key is active
  if (!keyData.isActive) {
    return null;
  }

  return keyData;
}

// -- Scope Checking --

/**
 * Check if an API key has the required scope.
 */
export function hasScope(
  key: ApiKey,
  requiredScope: "read" | "write" | "admin",
): boolean {
  return key.scopes.includes(requiredScope);
}

/**
 * Check if an API key has the required scope from scopes array.
 */
export function hasScopeFromArray(
  scopes: ("read" | "write" | "admin")[],
  requiredScope: "read" | "write" | "admin",
): boolean {
  return scopes.includes(requiredScope);
}

/**
 * Check if an API key has all required scopes.
 */
export function hasAllScopes(
  key: ApiKey,
  requiredScopes: ("read" | "write" | "admin")[],
): boolean {
  return requiredScopes.every((s) => key.scopes.includes(s));
}

/**
 * Check if an API key has any of the required scopes.
 */
export function hasAnyScope(
  key: ApiKey,
  requiredScopes: ("read" | "write" | "admin")[],
): boolean {
  return requiredScopes.some((s) => key.scopes.includes(s));
}

export { KeyRepository };
