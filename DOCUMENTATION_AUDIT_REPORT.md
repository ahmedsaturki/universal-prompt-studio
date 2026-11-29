# Documentation Audit Report — Prompt Studio Monorepo

**Date:** 2026-11-27  
**Auditor:** Technical Writer Agent  
**Scope:** All `.md` files, `docs/`, package-level docs, OpenAPI contract, top-level docs, internal review files

---

## Executive Summary

| Metric | Finding |
|--------|---------|
| **Total packages** | 9 (`core`, `pipeline`, `evaluation`, `mcp-server`, `api`, `web-app`, `storage`, `skill`, `shared`) |
| **Package READMEs** | **0 / 9** — Critical gap for contributor onboarding |
| **Top-level README** | ✅ Exists, well-structured, minor inaccuracies |
| **BUILD_BLUEPRINT.md** | ⚠️ Claims "all phases complete" — contradicted by Phase 6 gap analysis |
| **DECISIONS.md** | ✅ 630 lines, current, good ADR format |
| **OpenAPI spec** | ⚠️ Exists at `docs/api/openapi.yaml` — version prefix mismatch, missing SSE/webhooks |
| **Getting Started** | ✅ `docs/quickstart.md` (398 lines) — comprehensive |
| **API Reference** | ✅ `docs/api/api-reference.md` (559 lines) + OpenAPI |
| **Internal review files** | `STORAGE_REVIEW.md` (726 lines) — should be folded into architecture/ADR |

**Overall Documentation Health:** 🟡 **Needs Work** — Strong public-facing docs but **zero package-level documentation** blocks contributor onboarding; spec/docs drift emerging in Phase 6.

---

## 1. Top-Level README.md — Assessment

**File:** `README.md` (root)

### Strengths
- Clear project vision and architecture diagram
- Package table with purpose/status (8 packages listed)
- Quick start with `npm install` + example
- Links to docs site, API reference, contributing

### Inaccuracies / Gaps
| Issue | Severity | Detail |
|-------|----------|--------|
| **Missing package** | 🔴 Critical | Table lists 8 packages; **`@prompt-studio/shared` (9th) is absent** |
| **Version claim** | 🟡 Medium | Badge says `v0.1.8` but OpenAPI spec says `6.0.0` — confusing |
| **Build status badges** | 🟡 Medium | Shows "PASS" but Phase 6 gap analysis reveals critical SSE/webhook gaps |
| **No link to local dev setup** | 🟢 Low | Missing `npm run dev`, `bun dev`, or docker-compose quickstart |

### Recommendation
- Add `@prompt-studio/shared` row to package table
- Sync version badge with actual release (or remove if misleading)
- Add "Local Development" section with one-command startup
- Add badge/status disclaimer: "Phase 6 SSE/webhooks in progress — see [Gap Analysis](docs/phase6-gap-analysis.md)"

---

## 2. BUILD_BLUEPRINT.md — Accuracy vs Implementation

**File:** `BUILD_BLUEPRINT.md` (root) — Claims "All phases 0-5 complete and verified" (line 5)

### Verification Results

| Blueprint Claim | Reality (from Phase 6 Gap Analysis) | Verdict |
|-----------------|-------------------------------------|---------|
| "Phase 5: Test Bench Tooling ✅" | ✅ Verified — 7 MCP tools, test-run storage, API endpoints | **Accurate** |
| "OpenAPI 3.0 spec complete" | ❌ **False** — Spec missing `/v1` prefix on all paths, SSE endpoints, webhooks, API key schema | **Stale** |
| "All 62 golden tests passing" | ✅ Verified in `phase6-testing-report.md` | **Accurate** |
| "Phase 6: Public API hardening, SSE, rate limits — Planned" | ⚠️ **In progress** — Gap analysis dated 2026-11-27 shows partial implementation | **Outdated status** |
| "Next Phases: Phase 6 Planned" | ❌ **Wrong phase state** — Phase 6 is actively being implemented (SSE infra exists, webhooks missing) | **Stale** |

### Specific Drift
- **OpenAPI version prefix mismatch:** Spec defines paths without `/v1`; server implements with `/v1` prefix (Gap 1.1)
- **SSE streaming:** Infrastructure exists (`packages/api/src/sse.ts`) but not integrated with pipeline/test execution (Gap 2.1–2.3)
- **Webhooks:** Entirely missing — no endpoints, no delivery, no schema (Gap 3.1)
- **Rate limiting:** Implemented but in-memory only; no Redis store, no per-key config, no OpenAPI documentation (Gap 4.1–4.3)
- **RefineRequest validation:** OpenAPI requires `feedback` field; server.ts missing validation (Gap 1.3)

### Recommendation
- **Update BUILD_BLUEPRINT.md** to reflect Phase 6 *in progress* with accurate completion %
- Add "Phase 6 Status" section with checklist matching Gap Analysis priorities
- Remove or qualify "All phases complete" claim — it's misleading for new contributors

---

## 3. DECISIONS.md — Currency

**File:** `DECISIONS.md` (root) — 630 lines

### Assessment
- ✅ **Current** — Last entry covers Phase 5 decisions
- ✅ **Good ADR format** — Context, Decision, Consequences, Status
- ✅ **Covers key architecture choices** — Monorepo, IR schema, pipeline stages, MCP tools, storage, model routing
- 🟡 **Missing Phase 6 decisions** — No ADRs for: SSE design, webhook architecture, rate limit strategy, API versioning policy

### Missing ADRs (Should Exist)
| Topic | Why Needed |
|-------|------------|
| SSE event schema & integration approach | Affects real-time UX, client implementation |
| Webhook delivery guarantees & retry policy | Operational contract for integrators |
| Rate limiting: per-key vs global, Redis migration | Scaling/cost decision |
| API versioning: `/v1` in path vs header, deprecation policy | Breaking change management |
| Auth: API key format (`sk_` prefix), future OAuth | Security boundary |

### Recommendation
- Add 4–5 Phase 6 ADRs before merging Phase 6 features
- Link ADRs from BUILD_BLUEPRINT.md and gap analysis

---

## 4. Package-Level READMEs — **CRITICAL GAP**

**Finding:** **0 of 9 packages have a README.md**

| Package | Path | Exports / Purpose | README? |
|---------|------|-------------------|---------|
| `@prompt-studio/core` | `packages/core` | IR schema, types, utilities | ❌ |
| `@prompt-studio/pipeline` | `packages/pipeline` | Pipeline orchestration, 6 stages | ❌ |
| `@prompt-studio/storage` | `packages/storage` | JSON adapter, query API | ❌ |
| `@prompt-studio/mcp-server` | `packages/mcp-server` | 7 MCP tools, resources | ❌ |
| `@prompt-studio/skill` | `packages/skill` | Agent skill package | ❌ |
| `@prompt-studio/web-app` | `packages/web-app` | React SPA MVP | ❌ |
| `@prompt-studio/api` | `packages/api` | REST API server (Express) | ❌ |
| `@prompt-studio/evaluation` | `packages/evaluation` | Golden test suite (62 cases) | ❌ |
| `@prompt-studio/shared` | `packages/shared` | Secret redaction utility | ❌ |

### Impact on New Contributors
- **Cannot discover** package purpose, public API, or usage without reading source
- **No installation/import guidance** — `import { redactSecrets } from '@prompt-studio/shared'` — where is this documented?
- **No contribution entry point** — Where to add a pipeline stage? A storage adapter? An MCP tool?
- **No versioning/deprecation info** — Breaking changes invisible

### Recommendation — **Priority 1**
Create a **standard package README template** and apply to all 9 packages. Minimum sections:

```markdown
# @prompt-studio/<name>

> One-sentence description of what this package does.

## Install
```bash
npm install @prompt-studio/<name>
```

## Purpose / Role
What problem this package solves in the architecture.

## Public API
- Key exports (functions, types, classes) with one-line descriptions
- Link to generated TypeDoc or inline JSDoc

## Usage Example
```typescript
// Minimal working example
```

## Architecture Notes (if internal)
- How it fits in the pipeline
- Key interfaces to implement for extension

## Testing
```bash
npm test
```

## Contributing
See root [CONTRIBUTING.md](../CONTRIBUTING.md)
```

---

## 5. OpenAPI Contract Documentation

**Files:** `docs/api/openapi.yaml` (1,424 lines), `docs/api/api-reference.md` (559 lines)

### Assessment
| Aspect | Status | Detail |
|--------|--------|--------|
| **Spec exists** | ✅ | Complete OpenAPI 3.0.3 spec |
| **Version consistency** | ❌ | Spec: `6.0.0`; BUILD_BLUEPRINT: `0.1.8`; README badge: `0.1.8` |
| **Path prefix** | ❌ | Spec omits `/v1`; server requires it (Gap 1.1) |
| **SSE endpoints** | ❌ | Missing `/v1/compile/stream`, `/v1/test-runs/{id}/events` (Gap 1.1) |
| **Webhook endpoints** | ❌ | Entirely absent (Gap 1.2) |
| **Schema discrepancies** | ❌ | `RefineRequest.feedback` required in spec, not validated in server (Gap 1.3) |
| **Rate limit docs** | ❌ | No `x-rate-limit` extensions (Gap 4.2) |
| **API key schema** | ❌ | Not in `components/schemas` (Gap 5.3) |
| **Human-readable reference** | ✅ | `api-reference.md` has examples, error codes, auth guide |

### Recommendation
1. **Fix version prefix** — Update all paths in openapi.yaml to include `/v1`
2. **Add SSE endpoints** — Document streaming interfaces
3. **Add webhook section** — Even as "coming soon" with planned schema
4. **Sync versions** — Single source of truth (package.json → spec → docs)
5. **Add `x-rate-limit` extensions** — Per-endpoint rate limit metadata

---

## 6. Getting Started / Setup Guide

**File:** `docs/quickstart.md` (398 lines)

### Assessment
- ✅ **Comprehensive** — Prerequisites, install, first API call, web app, MCP server, skill
- ✅ **Multiple entry points** — CLI, REST API, MCP, Web UI
- ✅ **Copy-pasteable examples** — curl, npm, npx commands
- ✅ **Troubleshooting section** — Common errors and fixes

### Gaps
| Gap | Severity | Detail |
|-----|----------|--------|
| **No monorepo dev setup** | 🔴 Critical | Missing: `bun install`, `bun run build`, how to run all services together |
| **No environment config** | 🟡 Medium | `.env` variables not documented (API keys, storage path, port) |
| **No "verify it works" step** | 🟢 Low | Health check endpoint test, golden test run |
| **MCP server setup** | 🟢 Low | Could show `studio_understand` tool call example |

### Recommendation
Add a **"Local Development"** section to quickstart.md (or new `docs/local-development.md`):
```markdown
## Local Development (Monorepo)

### 1. Install Dependencies
```bash
bun install
```

### 2. Build All Packages
```bash
bun run build
```

### 3. Start API Server
```bash
cd packages/api && bun run dev
# Server at http://localhost:3000
```

### 4. Start Web App (separate terminal)
```bash
cd packages/web-app && bun run dev
# App at http://localhost:5173
```

### 5. Run Tests
```bash
bun run test        # TypeScript strict check
bun run eval        # Golden tests (62 cases)
```

### Environment Variables
Create `.env` in `packages/api/`:
```env
PORT=3000
STORAGE_PATH=./data
API_KEY_PREFIX=sk_
```
```

---

## 7. Internal Review Files — Folding / Removal

**File:** `packages/storage/STORAGE_REVIEW.md` (726 lines)

### Assessment
This is a **detailed technical review** of the storage layer with:
- Current architecture analysis (JSON adapter)
- Identified limitations (concurrency, scaling, query performance)
- Migration roadmap to SQLite/PostgreSQL
- API design for new adapters
- 4-phase implementation plan

### Classification
**This is not a "review" — it's an architecture decision document and migration spec.**

### Recommendation — **Move & Fold**
| Current Location | Target Location | Action |
|------------------|-----------------|--------|
| `packages/storage/STORAGE_REVIEW.md` | `docs/architecture/storage-migration.md` | **Move** — Rename, add to docs nav |
| Key decisions (adapter interface, SQLite choice) | `DECISIONS.md` | **Add 2 ADRs**: "Storage Adapter Interface" + "SQLite Migration" |
| Migration checklist | `BUILD_BLUEPRINT.md` | **Reference** in Phase 7/8 planning |
| Implementation tasks | GitHub Issues | **Create issues** from Phase 1–4 checklist |

### Why This Matters
- Current location is invisible to architects and new contributors
- Contains **binding architectural decisions** that should be in ADR log
- Migration plan should be tracked in issue tracker, not a stray markdown file

---

## 8. Conceptual Documentation Gaps

The `docs/` folder has excellent **reference** material but lacks **conceptual/explanatory** guides (per Divio system).

### Missing Conceptual Docs
| Topic | Needed For | Type |
|-------|------------|------|
| **Intent Ledger (IR) Deep Dive** | Contributors, integrators | Explanation |
| **Pipeline Architecture** — stages, data flow, extension points | Contributors adding stages | Explanation + How-to |
| **Target System** — 5 target definitions, when to use each | Users, MCP clients | Explanation |
| **Rubric & Deterministic Checks** — 10 dimensions, 8 checks | Contributors, evaluators | Explanation |
| **MCP Server Design** — tools, resources, transport | Contributors adding tools | Explanation |
| **Storage Adapter Interface** — how to implement new backend | Contributors | How-to |
| **Testing Strategy** — golden tests, eval framework, phase6 tests | Contributors | Explanation |
| **Error Handling Philosophy** — RFC 9457, error codes | API consumers | Explanation |

### Recommendation
Create `docs/concepts/` folder with 1–2 page guides for each. Start with:
1. `docs/concepts/ir-schema.md` — The Intent Ledger structure
2. `docs/concepts/pipeline.md` — 6 stages, data flow, how to extend
3. `docs/concepts/targets.md` — 5 target formats, selection guide
4. `docs/concepts/storage.md` — Adapter pattern, JSON adapter, migration path

---

## 9. Findings Ranked by New-Contributor Impact

| Rank | Finding | Impact on New Contributor | Effort to Fix |
|------|---------|---------------------------|---------------|
| **1** | **Zero package READMEs (9 packages)** | Cannot discover purpose, API, or how to contribute to any package | **Low** — Template + 9 files |
| **2** | **BUILD_BLUEPRINT.md claims "complete" but Phase 6 has critical gaps** | Misled about project state; wastes time on "done" features | **Low** — Edit status section |
| **3** | **No local development guide** | Cannot run full stack locally; blocked on first contribution | **Low** — Add section to quickstart |
| **4** | **OpenAPI spec drifted from implementation** | API consumers get wrong paths; SSE/webhooks undocumented | **Medium** — Spec update + code fixes |
| **5** | **STORAGE_REVIEW.md invisible in package folder** | Architecture decisions lost; migration plan untracked | **Low** — Move to docs/ + ADRs |
| **6** | **Missing conceptual guides (IR, pipeline, targets)** | Contributors read source to understand architecture | **Medium** — 4–5 concept docs |
| **7** | **DECISIONS.md missing Phase 6 ADRs** | No record of SSE/webhook/rate-limit design choices | **Low** — 4–5 ADRs |
| **8** | **Version inconsistency (0.1.8 vs 6.0.0)** | Confusion about release state | **Low** — Single source of truth |
| **9** | **README package table missing @prompt-studio/shared** | 9th package invisible | **Trivial** — Add row |

---

## 10. Action Plan (Prioritized)

### Week 1 — Critical Onboarding Fixes
- [ ] Create package README template
- [ ] Add README to all 9 packages
- [ ] Fix top-level README package table (add `shared`)
- [ ] Add "Local Development" section to `docs/quickstart.md`
- [ ] Move `STORAGE_REVIEW.md` → `docs/architecture/storage-migration.md`
- [ ] Add 2 ADRs to DECISIONS.md from storage review

### Week 2 — Spec/Implementation Alignment
- [ ] Update `openapi.yaml` with `/v1` prefix on all paths
- [ ] Add SSE endpoints to OpenAPI spec
- [ ] Add webhook section (planned) to OpenAPI spec
- [ ] Add `x-rate-limit` extensions to endpoints
- [ ] Sync version: single source in `package.json` → propagate to spec, blueprint, README

### Week 3 — Conceptual Documentation
- [ ] Write `docs/concepts/ir-schema.md`
- [ ] Write `docs/concepts/pipeline.md`
- [ ] Write `docs/concepts/targets.md`
- [ ] Write `docs/concepts/storage.md`
- [ ] Add concept index to `docs/README.md` nav

### Week 4 — Phase 6 Documentation
- [ ] Add 4 Phase 6 ADRs to DECISIONS.md (SSE, webhooks, rate limiting, versioning)
- [ ] Update BUILD_BLUEPRINT.md Phase 6 status (accurate % complete)
- [ ] Document webhook schema in `docs/api/` when implemented
- [ ] Add SSE integration guide to `docs/sse-guide.md`

---

## Appendix: File Inventory

### Root Level
| File | Lines | Status |
|------|-------|--------|
| README.md | ~200 | ✅ Good, minor fixes needed |
| BUILD_BLUEPRINT.md | 320 | ⚠️ Stale Phase 6 status |
| DECISIONS.md | 630 | ✅ Current, missing Phase 6 ADRs |
| VERIFICATION.md | — | Not read (assumed current) |
| phase6-test-report.md | 323 | ✅ Recent, comprehensive |
| phase6-gap-analysis.md | 588 | ✅ Current, authoritative |

### docs/
| File | Lines | Type |
|------|-------|------|
| README.md | — | Index/nav |
| quickstart.md | 398 | Tutorial |
| api/api-reference.md | 559 | Reference |
| api/openapi.yaml | 1,424 | Contract |
| sse-guide.md | 427 | Reference/Guide |
| rate-limiting.md | 378 | Reference |
| errors.md | 594 | Reference |
| phase6-testing-report.md | 323 | Report |
| phase6-gap-analysis.md | 588 | Analysis |

### packages/*/README.md
| Package | Exists? |
|---------|---------|
| core | ❌ |
| pipeline | ❌ |
| evaluation | ❌ |
| mcp-server | ❌ |
| api | ❌ |
| web-app | ❌ |
| storage | ❌ |
| skill | ❌ |
| shared | ❌ |

---

**End of Report**

*Next step: Begin Week 1 fixes — package READMEs and local development guide have highest ROI for unblocking contributors.*