/**
 * Lightweight in-memory audit log for API requests.
 *
 * Records the last N requests (method, path, status, trace id, duration).
 * Intended for local inspection via GET /v1/audit; not a durable store.
 */

export interface AuditEntry {
  ts: string;
  method: string;
  path: string;
  status: number;
  traceId?: string;
  durationMs?: number;
}

const MAX_ENTRIES = 200;
const entries: AuditEntry[] = [];

export function recordAudit(entry: AuditEntry): void {
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries.shift();
}

export function getAuditEntries(limit: number = MAX_ENTRIES): AuditEntry[] {
  const n = Math.max(1, Math.min(limit, MAX_ENTRIES));
  return entries.slice(-n);
}

export function clearAuditLog(): void {
  entries.length = 0;
}
