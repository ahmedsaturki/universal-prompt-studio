# Storage Layer Review: JSON Adapter Implementation

## Executive Summary

The JSON file-based storage implementation in `packages/storage/src/json-adapter.ts` provides a functional MVP storage layer with a well-defined entity schema and basic indexing. However, several critical limitations exist that will impact scalability, data integrity, and production readiness. This review covers the current implementation, identifies performance bottlenecks, and provides a migration roadmap to SQLite/PostgreSQL.

---

## 1. Current Storage Schema & Entity Definitions

### 1.1 Entity Coverage vs. IR Schema Alignment

| Storage Entity        | IR Schema Coverage | Notes                                                                                               |
| --------------------- | ------------------ | --------------------------------------------------------------------------------------------------- |
| `PromptEntity`        | ✅ Good            | Maps to IR input + metadata. Missing `provenance`, `compileRoute`                                   |
| `UnderstandingEntity` | ⚠️ Partial         | Stores JSON strings for `intentJson`, `gapsJson`, etc. — should be normalized                       |
| `CritiqueEntity`      | ✅ Good            | Caches `overallScore`, `issuesCount` for fast filtering. Stores full JSON in `critiqueJson`         |
| `VersionEntity`       | ⚠️ Partial         | `irSnapshot` stores entire PromptIR as JSON string — denormalized but enables point-in-time restore |
| `RefinementEntity`    | ✅ Complete        | Links parent/child prompts for refinement chains                                                    |
| `ProjectEntity`       | ✅ Complete        | Basic project grouping                                                                              |
| `StyleProfile`        | ✅ Complete        | Phase 4 feature, well-structured                                                                    |
| `TestRunEntity`       | ✅ Complete        | Phase 5 feature, stores `resultsJson` + `output` as JSON                                            |

### 1.2 Schema Gaps vs. PromptIR

**Missing fields from PromptIR not captured in PromptEntity:**

- `provenance` (ProvenanceLink[]) — critical for audit trails
- `compileRoute` (ModelRoute) — needed for model routing decisions
- `critiqueResult` (CritiqueResult) — stored separately in CritiqueEntity, but not linked back
- `intent` sub-fields (constraints, preferences, nonGoals, knownUnknowns, contradictions, failureModes)

**JSON String Storage Anti-Patterns:**

- `UnderstandingEntity`: `intentJson`, `gapsJson`, `contradictionsJson`, `assumptionsJson` — all stored as strings
- `CritiqueEntity`: `critiqueJson`, `scoresJson`, `issuesJson` — denormalized
- `VersionEntity`: `irSnapshot` — entire PromptIR as string
- `TestRunEntity`: `resultsJson`, `output` — opaque JSON blobs

**Impact:** These prevent efficient querying, indexing, and schema evolution. Every filter on nested data requires full JSON parse in application memory.

---

## 2. Performance Implications of JSON Storage

### 2.1 Current Bottlenecks

| Operation                                          | Current Complexity                | Problem                                                                         |
| -------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| `listPrompts` with filters                         | O(n) full scan + in-memory filter | No indexes for `targetId`, `outputLanguage`, `projectId`, `status`, date ranges |
| `listPrompts` with `hasCritique`                   | O(n × m) nested scan              | Iterates all critiques for each prompt                                          |
| `listPrompts` with `hasRendered`                   | O(n × m × JSON.parse)             | Parses IR snapshot for every version of every prompt                            |
| `listPrompts` with `verdict`/`minScore`/`maxScore` | O(n × JSON.parse)                 | Parses critique JSON for every prompt                                           |
| `getUnderstandingByInputHash`                      | O(n) full scan                    | No index on `inputHash`                                                         |
| `getCritiqueByPromptId`                            | O(n) full scan                    | No index on `promptId` in critiques                                             |
| `getVersionsByPromptId`                            | O(n) full scan                    | No index on `promptId` in versions                                              |

### 2.2 File I/O Patterns

```typescript
// Current: Synchronous, blocking, full-file rewrite on EVERY write
private save(): void {
  fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8')
}
```

**Issues:**

- **No write batching**: Every `create`, `update`, `delete` triggers full file rewrite
- **No async I/O**: Blocks event loop during serialization
- **No atomic writes**: Power loss mid-write = corrupted file
- **No file locking**: Concurrent processes will corrupt data
- **Full serialization**: Even small updates rewrite entire dataset
- **Memory pressure**: Entire dataset loaded into memory on init

### 2.3 Caching

- **In-memory only**: `this.data` object holds everything
- **No LRU/TTL**: Memory grows unbounded
- **No query result caching**: Repeated queries re-scan
- **No write-behind**: All writes synchronous

---

## 3. Query Optimization Analysis

### 3.1 Current Indexes (In-Memory Only)

```typescript
indexes: {
  byHash: Record<string, string>; // contentHash -> promptId ✓
  byProject: Record<string, string[]>; // projectId -> promptIds ✓
}
```

**Missing Critical Indexes:**

| Query Pattern                               | Required Index                              |
| ------------------------------------------- | ------------------------------------------- |
| `listPrompts(targetId, outputLanguage)`     | Composite: `(targetId, outputLanguage)`     |
| `listPrompts(projectId, status, createdAt)` | Composite: `(projectId, status, createdAt)` |
| `listPrompts(verdict, minScore)`            | `(verdict, overallScore)` on critiques      |
| `getUnderstandingByInputHash(inputHash)`    | `inputHash` on understandings               |
| `getCritiqueByPromptId(promptId)`           | `promptId` on critiques                     |
| `getVersionsByPromptId(promptId)`           | `promptId` on versions                      |
| `listTestRuns(promptId, status, createdAt)` | Composite: `(promptId, status, createdAt)`  |

### 3.2 Sorting & Pagination

```typescript
// Current: In-memory sort AFTER full scan + filter
items.sort((a, b) => (aVal < bVal ? -dir : aVal > bVal ? dir : 0));
items.slice(offset, offset + limit);
```

**Problems:**

- Sort executes on full filtered set (not just page)
- Offset pagination degrades with deep pages
- No cursor-based pagination support

---

## 4. Test Run Storage Operations Efficiency

### 4.1 TestRunEntity Issues

```typescript
export interface TestRunEntity {
  resultsJson?: string; // Array of test results - no indexing
  output?: unknown; // Opaque blob - completely unqueryable
}
```

**Performance Risks:**

- Test runs accumulate rapidly (one per pipeline execution)
- `resultsJson` parsed fully for any filter
- No retention/archival policy
- `output` field stores arbitrary data — can balloon storage

### 4.2 Recommended Test Run Schema (Normalized)

```sql
-- Test run metadata
CREATE TABLE test_runs (
  id UUID PRIMARY KEY,
  prompt_id UUID REFERENCES prompts(id),
  style_profile_id UUID REFERENCES style_profiles(id),
  status VARCHAR(20) NOT NULL,
  trace_id VARCHAR(64),
  input_text TEXT,
  iterations INT DEFAULT 1,
  current_iteration INT DEFAULT 0,
  input_language VARCHAR(10),
  output_language VARCHAR(10),
  target_id VARCHAR(64),
  mode VARCHAR(10),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  error_message TEXT
);

-- Test run iterations (one row per iteration)
CREATE TABLE test_run_iterations (
  id UUID PRIMARY KEY,
  test_run_id UUID REFERENCES test_runs(id) ON DELETE CASCADE,
  iteration_number INT NOT NULL,
  status VARCHAR(20) NOT NULL,
  input_payload JSONB,
  output_result JSONB,
  metrics JSONB,  -- tokens, latency, cost
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_test_runs_prompt_status_created ON test_runs(prompt_id, status, created_at DESC);
CREATE INDEX idx_test_run_iterations_run_iter ON test_run_iterations(test_run_id, iteration_number);
```

---

## 5. Data Integrity & Validation

### 5.1 Current Gaps

| Issue                        | Location                                          | Risk                                        |
| ---------------------------- | ------------------------------------------------- | ------------------------------------------- |
| No foreign key enforcement   | All entity relations                              | Orphaned versions, critiques, refinements   |
| No unique constraints        | `PromptEntity.contentHash` (only in-memory index) | Duplicate prompts on restart                |
| No schema validation on load | `initialize()`                                    | Corrupted JSON = data loss or silent errors |
| No transaction support       | All operations                                    | Partial updates on crash                    |
| No optimistic locking        | `updatePrompt`, `updateVersion`                   | Lost updates under concurrency              |
| No referential integrity     | `deletePrompt` doesn't cascade                    | Orphaned critiques, versions, refinements   |
| No soft delete               | All deletes                                       | No audit trail, accidental loss             |

### 5.2 Validation Missing

```typescript
// No validation on create/update
async createPrompt(prompt: PromptEntity): Promise<string> {
  this.data.prompts[prompt.id] = prompt  // Trusts input completely
  this.save()
}
```

---

## 6. Migration Strategy: JSON → SQLite → PostgreSQL

### 6.1 Phase 1: SQLite (Single-Node Production)

**Why SQLite First:**

- Zero-config, file-based like current JSON
- ACID transactions, foreign keys, indexes
- Easy upgrade path to PostgreSQL
- Handles 100K+ entities comfortably
- WAL mode for concurrent reads

**Schema Design (SQLite):**

```sql
-- Enable WAL mode for better concurrency
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;

-- Core tables
CREATE TABLE prompts (
  id TEXT PRIMARY KEY,
  content_hash TEXT UNIQUE NOT NULL,
  content TEXT NOT NULL,
  target_id TEXT NOT NULL,
  output_language TEXT NOT NULL,
  title TEXT,
  description TEXT,
  tags_json TEXT NOT NULL DEFAULT '{}',
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft','in_progress','completed','archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  version INTEGER NOT NULL DEFAULT 1,
  parent_id TEXT REFERENCES prompts(id),
  project_id TEXT REFERENCES projects(id),
  provenance_json TEXT,  -- JSON array of ProvenanceLink
  compile_route_json TEXT -- JSON ModelRoute
);

CREATE INDEX idx_prompts_hash ON prompts(content_hash);
CREATE INDEX idx_prompts_project_status_created ON prompts(project_id, status, created_at DESC);
CREATE INDEX idx_prompts_target_lang ON prompts(target_id, output_language);
CREATE INDEX idx_prompts_parent ON prompts(parent_id);

-- Understandings (normalized)
CREATE TABLE understandings (
  id TEXT PRIMARY KEY,
  prompt_id TEXT REFERENCES prompts(id),
  input_hash TEXT NOT NULL,
  input_text TEXT NOT NULL,
  intent_json TEXT NOT NULL,
  gaps_json TEXT NOT NULL,
  contradictions_json TEXT NOT NULL,
  assumptions_json TEXT NOT NULL,
  source_language TEXT NOT NULL,
  output_language TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  error_message TEXT
);

CREATE INDEX idx_understandings_input_hash ON understandings(input_hash);
CREATE INDEX idx_understandings_prompt ON understandings(prompt_id);

-- Critiques (denormalized scores for querying, full JSON for detail)
CREATE TABLE critiques (
  id TEXT PRIMARY KEY,
  prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  critique_json TEXT NOT NULL,
  scores_json TEXT NOT NULL,
  issues_json TEXT NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('pass','revise','fail')),
  overall_score REAL,
  issues_count INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  model_used TEXT,
  token_count INTEGER
);

CREATE INDEX idx_critiques_prompt ON critiques(prompt_id);
CREATE INDEX idx_critiques_verdict_score ON critiques(verdict, overall_score);

-- Versions
CREATE TABLE versions (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES versions(id),
  prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  version_semver TEXT NOT NULL,
  commit_id TEXT,
  author_id TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ir_snapshot_json TEXT  -- Full PromptIR snapshot
);

CREATE INDEX idx_versions_prompt_created ON versions(prompt_id, created_at DESC);

-- Projects
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  owner_id TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  prompt_count INTEGER NOT NULL DEFAULT 0
);

-- Style Profiles
CREATE TABLE style_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  owner_id TEXT NOT NULL,
  style_json TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  active BOOLEAN NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_style_profiles_owner_active ON style_profiles(owner_id, active);

-- Test Runs
CREATE TABLE test_runs (
  id TEXT PRIMARY KEY,
  prompt_id TEXT REFERENCES prompts(id),
  style_profile_id TEXT REFERENCES style_profiles(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','completed','failed','cancelled')),
  trace_id TEXT,
  input_text TEXT NOT NULL,
  iterations INTEGER DEFAULT 1,
  current_iteration INTEGER DEFAULT 0,
  input_language TEXT,
  output_language TEXT,
  target_id TEXT,
  mode TEXT CHECK (mode IN ('quick','guided')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  started_at TEXT,
  completed_at TEXT,
  error_message TEXT,
  results_json TEXT,
  output_json TEXT
);

CREATE INDEX idx_test_runs_prompt_status_created ON test_runs(prompt_id, status, created_at DESC);

-- Refinements
CREATE TABLE refinements (
  id TEXT PRIMARY KEY,
  prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  parent_version_id TEXT REFERENCES versions(id),
  child_prompt_id TEXT NOT NULL REFERENCES prompts(id),
  child_version_id TEXT REFERENCES versions(id),
  feedback TEXT NOT NULL,
  cycle INTEGER NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('pass','revise','fail')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_refinements_prompt ON refinements(prompt_id);
```

### 6.2 Phase 2: PostgreSQL (Multi-Node / Scale)

**Key Changes for PostgreSQL:**

- Use `UUID` type with `gen_random_uuid()`
- `TIMESTAMPTZ` for timestamps
- `JSONB` for structured JSON columns (indexable with GIN)
- Connection pooling with PgBouncer
- Partitioning for `test_runs` and `versions` by date
- Read replicas for query scaling

**PostgreSQL-Optimized Schema Additions:**

```sql
-- Use UUIDs
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- JSONB columns with GIN indexes for querying inside JSON
ALTER TABLE prompts ADD COLUMN provenance JSONB;
ALTER TABLE prompts ADD COLUMN compile_route JSONB;
CREATE INDEX idx_prompts_provenance ON prompts USING GIN (provenance);

-- Critique scores as JSONB for dimension queries
ALTER TABLE critiques ADD COLUMN scores JSONB;
CREATE INDEX idx_critiques_scores ON critiques USING GIN (scores);

-- Partition test_runs by month for retention
CREATE TABLE test_runs (
  -- ... columns ...
) PARTITION BY RANGE (created_at);

CREATE TABLE test_runs_2026_01 PARTITION OF test_runs
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
-- ... etc ...

-- Materialized view for dashboard stats
CREATE MATERIALIZED VIEW prompt_stats AS
SELECT
  p.project_id,
  COUNT(*) as total_prompts,
  COUNT(*) FILTER (WHERE p.status = 'completed') as completed,
  AVG(c.overall_score) as avg_score
FROM prompts p
LEFT JOIN critiques c ON c.prompt_id = p.id
GROUP BY p.project_id;

-- Refresh periodically
CREATE OR REPLACE FUNCTION refresh_prompt_stats()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY prompt_stats;
  RETURN NULL;
END $$;
```

---

## 7. Concurrency Handling

### 7.1 Current State: **No Concurrency Control**

```typescript
// Race condition example:
async updatePrompt(id: string, updates: Partial<PromptEntity>): Promise<void> {
  if (this.data.prompts[id]) {
    this.data.prompts[id] = { ...this.data.prompts[id], ...updates }
    this.save()  // Process B reads, Process A writes, Process B writes = A's changes lost
  }
}
```

### 7.2 Required Concurrency Strategies

| Layer                   | SQLite                                 | PostgreSQL                        |
| ----------------------- | -------------------------------------- | --------------------------------- |
| **Write Serialization** | WAL mode + `BEGIN IMMEDIATE`           | Advisory locks or row-level locks |
| **Optimistic Locking**  | `version` column + `WHERE version = ?` | Same + `xmin` system column       |
| **Read Isolation**      | SERIALIZABLE pragma                    | REPEATABLE READ / SERIALIZABLE    |
| **Connection Pooling**  | N/A (single file)                      | PgBouncer (transaction mode)      |

**Optimistic Locking Implementation:**

```typescript
// Add to all entities
interface BaseEntity {
  version: number  // increment on every update
}

// Update with version check
async updatePrompt(id: string, updates: Partial<PromptEntity>, expectedVersion: number): Promise<void> {
  const result = await db.run(`
    UPDATE prompts SET
      content = COALESCE(?, content),
      title = COALESCE(?, title),
      updated_at = datetime('now'),
      version = version + 1
    WHERE id = ? AND version = ?
  `, updates.content, updates.title, id, expectedVersion)

  if (result.changes === 0) {
    throw new OptimisticLockError('Prompt was modified by another process')
  }
}
```

---

## 8. Backup & Recovery

### 8.1 Current State: **No Backup Strategy**

### 8.2 Recommended Strategy

| Tier           | Frequency   | Method                                          | Retention              |
| -------------- | ----------- | ----------------------------------------------- | ---------------------- |
| **Continuous** | Every write | WAL (SQLite) / WAL + replication (PostgreSQL)   | Point-in-time recovery |
| **Hourly**     | 1h          | SQLite: `.backup` command / PG: `pg_basebackup` | 24h                    |
| **Daily**      | 24h         | Compressed dump + verify                        | 30 days                |
| **Weekly**     | 7d          | Full export (JSON/CSV) + off-site               | 1 year                 |

**SQLite Backup Command:**

```bash
# Online backup without locking
sqlite3 data.db ".backup 'backups/data-$(date +%s).db'"
```

**PostgreSQL Backup:**

```bash
# Logical backup (schema + data)
pg_dump --format=custom --compress=9 --file=backup.dump

# Physical backup (faster for large DBs)
pg_basebackup -D /backup/pg -Ft -z -P
```

**Recovery Testing:**

- Automated weekly restore test to staging
- Verify row counts, foreign keys, critical queries
- RTO < 15 min, RPO < 1 hour

---

## 9. Migration Implementation Plan

### 9.1 Step 1: Repository Abstraction (Week 1)

```typescript
// storage/src/index.ts - Factory pattern
export interface StorageConfig {
  type: "json" | "sqlite" | "postgresql";
  // ... config per type
}

export async function createRepository(
  config: StorageConfig,
): Promise<StorageRepository> {
  switch (config.type) {
    case "json":
      return new JSONStorageRepository(config);
    case "sqlite":
      return new SQLiteStorageRepository(config);
    case "postgresql":
      return new PostgresStorageRepository(config);
  }
}
```

### 9.2 Step 2: SQLite Adapter (Week 2)

- Implement `SQLiteStorageRepository` using `better-sqlite3` (sync) or `sqlite3` (async)
- Use same `StorageRepository` interface
- Add migration runner (`migrations/001_init.sql`, `002_add_indexes.sql`, etc.)
- Write integration tests against SQLite

### 9.3 Step 3: Data Migration Tool (Week 2-3)

```typescript
// tools/migrate-json-to-sqlite.ts
async function migrate(jsonPath: string, sqlitePath: string) {
  const jsonRepo = new JSONStorageRepository({ type: 'json', path: jsonPath })
  const sqliteRepo = new SQLiteStorageRepository({ type: 'sqlite', path: sqlitePath })

  await jsonRepo.initialize()
  await sqliteRepo.initialize()

  // Migrate in dependency order
  for (const project of await jsonRepo.listProjects(...)) {
    await sqliteRepo.createProject(project)
  }
  for (const prompt of await jsonRepo.listPrompts()) {
    await sqliteRepo.createPrompt(prompt)
  }
  // ... versions, critiques, refinements, styleProfiles, testRuns

  // Verify counts match
  const jsonStats = await jsonRepo.getStats()
  const sqliteStats = await sqliteRepo.getStats()
  assert(jsonStats.totalPrompts === sqliteStats.totalPrompts)
  // ...
}
```

### 9.4 Step 4: PostgreSQL Adapter (Week 4)

- Use `pg` or `postgres.js` with connection pooling
- Implement advisory locks for distributed coordination
- Add read-replica support for scaling queries

### 9.5 Step 5: Production Hardening (Week 5)

- Connection pool tuning
- Query plan analysis (`EXPLAIN ANALYZE`)
- Index optimization based on query patterns
- Monitoring (pg_stat_statements, slow query log)
- Backup/restore automation
- Load testing

---

## 10. Immediate Optimizations for Current JSON Adapter

### 10.1 Quick Wins (Do Now)

```typescript
// 1. Async write with batching (debounce saves)
private saveQueue: Promise<void> = Promise.resolve()
private dirty = false

private scheduleSave(): void {
  this.dirty = true
  this.saveQueue = this.saveQueue.then(() => {
    if (this.dirty) {
      this.dirty = false
      return this.doSave()
    }
  })
}

private async doSave(): Promise<void> {
  const dir = path.dirname(this.filePath)
  await fs.promises.mkdir(dir, { recursive: true })
  // Atomic write: write to temp, then rename
  const tmpPath = this.filePath + '.tmp'
  await fs.promises.writeFile(tmpPath, JSON.stringify(this.data, null, 2))
  await fs.promises.rename(tmpPath, this.filePath)  // Atomic on POSIX
}

// 2. Add missing in-memory indexes
private indexes = {
  byHash: {},
  byProject: {},
  byTargetId: {},        // NEW: targetId -> promptIds[]
  byOutputLanguage: {},  // NEW
  byStatus: {},          // NEW
  understandingsByInputHash: {},  // NEW
  critiquesByPromptId: {},        // NEW
  versionsByPromptId: {},         // NEW
  testRunsByPromptId: {},         // NEW
}

// 3. Lazy initialization with file watcher for external changes
private async ensureInitialized(): Promise<void> {
  if (!this.initialized) {
    await this.initialize()
    // Watch for external modifications
    fs.watch(this.filePath, () => { this.initialized = false })
  }
}

// 4. Optimistic locking on updates
async updatePrompt(id: string, updates: Partial<PromptEntity>): Promise<void> {
  await this.ensureInitialized()
  const existing = this.data.prompts[id]
  if (!existing) throw new NotFoundError()

  const expectedVersion = existing.version
  const newVersion = expectedVersion + 1

  // Verify version hasn't changed (if loaded externally)
  if (updates.version !== undefined && updates.version !== expectedVersion) {
    throw new OptimisticLockError()
  }

  this.data.prompts[id] = { ...existing, ...updates, version: newVersion }
  this.scheduleSave()
}
```

### 10.2 Query Optimization (Do Soon)

```typescript
// Use indexes for common filters
async listPrompts(filters?: PromptFilters, options?: QueryOptions): Promise<PromptEntity[]> {
  await this.ensureInitialized()

  // Start with smallest candidate set using indexes
  let candidateIds: Set<string> | null = null

  if (filters?.targetId && filters?.outputLanguage) {
    // Composite index lookup
    const key = `${filters.targetId}:${filters.outputLanguage}`
    candidateIds = new Set(this.indexes.byTargetLang[key] || [])
  } else if (filters?.projectId) {
    candidateIds = new Set(this.indexes.byProject[filters.projectId] || [])
  } else if (filters?.status) {
    candidateIds = new Set(this.indexes.byStatus[filters.status] || [])
  }

  // Convert to items
  let items = candidateIds
    ? Array.from(candidateIds).map(id => this.data.prompts[id]).filter(Boolean)
    : Object.values(this.data.prompts)

  // ... remaining filters ...
}
```

---

## 11. Recommendations Summary

| Priority        | Area           | Action                                                                    |
| --------------- | -------------- | ------------------------------------------------------------------------- |
| 🔴 **Critical** | Data Integrity | Add foreign key enforcement, optimistic locking, atomic writes            |
| 🔴 **Critical** | Concurrency    | Implement file locking or migrate to SQLite immediately for multi-process |
| 🟠 **High**     | Performance    | Add missing indexes, batch writes, async I/O                              |
| 🟠 **High**     | Schema         | Normalize JSON blobs (understandings, critiques, versions)                |
| 🟡 **Medium**   | Migration      | Build SQLite adapter + migration tool                                     |
| 🟡 **Medium**   | Test Runs      | Normalize test run iterations, add retention policy                       |
| 🟢 **Low**      | Observability  | Add query timing, slow query detection                                    |
| 🟢 **Low**      | Backup         | Automated backup + restore verification                                   |

---

## 12. Code Quality Issues Found

| File              | Line           | Issue                                                            |
| ----------------- | -------------- | ---------------------------------------------------------------- |
| `json-adapter.ts` | 744            | `require('crypto')` inside function - should be top-level import |
| `json-adapter.ts` | 169-180        | `sourceHash` filter parses every version's IR snapshot - O(n×m)  |
| `json-adapter.ts` | 213-221        | `hasRendered` filter parses every version - O(n×m)               |
| `json-adapter.ts` | 223-240        | `verdict`/`minScore`/`maxScore` parses critique JSON per prompt  |
| `json-adapter.ts` | 680-740        | `restoreVersionAsNew` duplicates logic from `createPrompt`       |
| `json-adapter.ts` | 92-98          | `save()` is synchronous, blocks event loop                       |
| `types.ts`        | 286-340        | `TestRunEntity.output: unknown` - type unsafe                    |
| `types.ts`        | 71, 74, 77, 80 | Understanding JSON string fields should be normalized types      |

---

## 13. Next Steps

1. **Immediate**: Apply quick wins from Section 10.1
2. **Week 1**: Implement SQLite adapter with full schema
3. **Week 2**: Build and test migration tool
4. **Week 3**: Switch default storage to SQLite in development
5. **Week 4**: PostgreSQL adapter for production deployment
6. **Ongoing**: Monitor query performance, add indexes as needed

---

_Review completed by Database Optimizer agent. For questions on PostgreSQL tuning, indexing strategies, or migration execution, consult the engineering-database-optimizer specialist._
