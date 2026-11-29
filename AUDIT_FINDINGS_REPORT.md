# Prompt Studio Monorepo — Test Coverage & CI Quality Audit

**Audit Date:** 2026-11-27  
**Scope:** Read-only audit of `D:\ahmedclaude\universal-prompt-studio`  
**Method:** Static analysis of test files, source modules, package.json scripts, and CI configuration  
**Status:** **FAILED** — Critical gaps in all 5 audit areas; default to "NEEDS WORK"

---

## Executive Summary

| Audit Area | Rating | Regression-Escape Risk |
|------------|--------|------------------------|
| 1. Coverage Gaps | **F** | **CRITICAL** — 8 of 9 packages have ZERO tests; webhooks/SSE/auth untested |
| 2. Test Quality | **D** | **HIGH** — Weak assertions, conditional/vacuous tests, no response-body validation |
| 3. CI Readiness | **F** | **CRITICAL** — No GitHub Actions workflows; `npm test` runs zero tests |
| 4. Flaky/Order-Dependent/Port Coupling | **D** | **HIGH** — 15 distinct hardcoded ports, shared mutable state, no isolation |
| 5. Eval Harness Determinism/Speed | **D** | **MEDIUM** — Single-threaded sequential runner, leftover debug files, no caching |

**Overall Verdict:** This monorepo is **not production-ready**. It requires 2–3 revision cycles before any production certification.

---

## 1. COVERAGE GAPS — CRITICAL

### 1.1 Eight of Nine Packages Have Zero Tests
| Package | Source Files | Test Files | Coverage |
|---------|-------------|------------|----------|
| `api` | 10 | 19 | Partial (~60%) |
| `core` | 12 | 0 | **0%** |
| `pipeline` | 10 | 0 | **0%** |
| `evaluation` | 6 (+4 debug) | 0 | **0%** |
| `mcp-server` | 4 | 0 | **0%** |
| `storage` | 3 | 0 | **0%** |
| `skill` | 1 | 0 | **0%** |
| `shared` | 2 | 0 | **0%** |
| `web-app` | 12 | 0 | **0%** |

**Specific untested modules in `api` (despite having test infrastructure):**
- `packages/api/src/webhooks/webhook-manager.ts` — 500 lines, full CRUD + HMAC signing + retry logic — **ZERO tests**
- `packages/api/src/webhooks/webhook-store.ts` — 245 lines, InMemoryWebhookStore with delivery tracking — **ZERO tests**
- `packages/api/src/sse.ts` — 315 lines, SSEManager with topic subscriptions, health checks — **PARTIAL** (only `sse-streaming.test.ts` hits the HTTP endpoint; class methods untested)
- `packages/api/src/websocket-events.ts` — 345 lines, event mapping for pipeline/test-run SSE — **ZERO tests**
- `packages/api/src/middleware.ts` — 512 lines, rate limiting, auth, CORS, security headers, body validation — **PARTIAL** (only `rate-limiting.test.ts` and `integration.test.ts` exercise subsets)

### 1.2 Webhook Endpoints Are Stubs Returning 404/500
**File:** `packages/api/src/server.ts` (lines 1397–1568)  
All 6 webhook endpoints (`POST/GET/PATCH/DELETE /v1/webhooks`, `GET /v1/webhooks/:id`, `GET /v1/webhooks/:id/deliveries`) contain:
```typescript
// Return 404 - webhook storage not yet implemented
sendError(res, 404, ERROR_TYPES.NOT_FOUND, 'Webhook not found', { webhookId: req.params.id })
```
Yet `webhook-manager.ts` has a complete implementation. **This discrepancy means the API surface is untested and broken.**

### 1.3 Core Domain Logic Completely Untested
`packages/core/src/` contains the Prompt IR, validation, redaction, export, rubric, checks, and target definitions — **zero tests**. These are pure functions ideal for unit testing.

### 1.4 Pipeline Stages Completely Untested
`packages/pipeline/src/stages/` — understand, compile, critique, premise_audit, gap_resolution, revise — **zero tests**. These contain the core business logic.

### 1.5 Web App Stores Completely Untested
`packages/web-app/src/stores/` — `appStore`, `authStore`, `pipelineStore`, `rateLimit`, `testBench` — **zero tests**. These are Zustand stores with complex state logic.

---

## 2. TEST QUALITY — HIGH RISK

### 2.1 Weak Assertions: "Should Not Crash" Instead of Validating Contracts
**Files:** All endpoint test files  
**Pattern:** `assert.ok(res.status !== 500, 'Should not crash')`  
**Examples:**
- `compile-endpoint.test.ts`: `assert.ok(compileRes.status !== 500, 'Compile should not return 500')`
- `projects-endpoint.test.ts`: `assert.ok(createRes.status !== 500, 'Should not crash')`
- `library-endpoint.test.ts`: `assert.ok(res.status !== 500, 'Should not return 500')`
- `api-comprehensive.test.ts`: 12 occurrences of `assert.notEqual(response.status, 500)`

**Fix:** Assert exact status codes (200, 201, 400, 401, 404, 429) AND validate response body shapes against TypeScript types.

### 2.2 Conditional/Vacuous Assertions That Pass When Conditions Aren't Met
**File:** `packages/api/tests/contract/rfc-9457-compliance.test.ts`
```typescript
// Line 86: Only asserts if rate limiting actually triggered
if (rateLimited.length > 0) {
  assert.equal(rateLimited[0].status, 429)
}

// Line 128: Only asserts if 401 returned
if (res.status === 401) {
  assert.ok(body.type.includes('unauthorized'))
}
```
If the condition is false, **the test passes vacuously**. This masks regressions.

**File:** `packages/api/tests/api-comprehensive.test.ts` — multiple `if (createRes.status === 201)` guards that skip entire assertion blocks.

### 2.3 No Response Body Schema Validation
**Files:** All endpoint tests  
Tests check status codes but **never validate** response bodies against the exported TypeScript interfaces (`CompileResponse`, `ProjectResponse`, `LibraryResponse`, `ErrorResponse`, etc.). A breaking change to response shape would not be caught.

### 2.4 Missing Critical Test Scenarios
| Scenario | Status |
|----------|--------|
| Webhook CRUD + delivery | **Missing** (endpoints are stubs) |
| SSE event payload shapes | **Missing** (only connection tested) |
| Auth middleware (API key validation, 401/403 shapes) | **Partial** (only 401 presence checked) |
| Rate limit RFC 9457 error shape (retry-after, limit, remaining) | **Missing** |
| CORS preflight (OPTIONS) | **Missing** |
| Request ID propagation in error responses | **Partial** (only happy path) |
| Body size limit enforcement (413) | **Missing** |
| Header sanitization | **Missing** |

### 2.5 Load Test Uses Fake Express App, Not Real API
**File:** `packages/api/tests/load/load-testing.test.ts` (lines 10–50)  
Builds its own `express()` app with imported middleware — **does not test the actual `server.ts` implementation**. Results are meaningless for regression detection.

### 2.6 Concurrency Test Masks Bugs With Generous Thresholds
**File:** `packages/api/tests/integration/concurrency.test.ts`
```typescript
// Line 67: Only 95% success required
assert.ok(successful >= requests * 0.95, `Expected ≥95% success`)
// Line 112: Only 70% success for SSE
assert.ok(sseSuccess >= sseConnections * 0.7, `Expected ≥70% SSE success`)
```
A 30% SSE failure rate **passes**. Real concurrency bugs (race conditions, connection leaks) go undetected.

---

## 3. CI READINESS — CRITICAL

### 3.1 Zero GitHub Actions Workflows
**Directory:** `.github/workflows/` — **does not exist**  
No automated testing, linting, type-checking, or build verification on PR/merge.

### 3.2 Root `npm test` Runs Zero Tests
**File:** `package.json` (root)
```json
"scripts": {
  "test": "tsc --noEmit"    // Only type-checks; runs NO test files
}
```
CI running `npm test` would report success while executing **zero assertions**.

### 3.3 Test Scripts Require Manual Build Step
**File:** `packages/api/package.json`
```json
"test": "set RATE_LIMIT_MAX_REQUESTS=100000&& set RATE_LIMIT_BURST_LIMIT=100000&& node --experimental-strip-types --test --test-force-exit packages/api/tests/**/*.test.ts"
```
Tests import from `../../dist/server.js` — **require `npm run build` first**. No `pretest` script; not self-contained.

### 3.4 Phase 6 Gate Runs Only 6 of 19 Test Files
**File:** `package.json` (root)
```json
"test:phase6": "node --test packages/api/tests/endpoint-tests/compile-endpoint.test.ts packages/api/tests/endpoint-tests/projects-endpoint.test.ts packages/api/tests/integration/rate-limiting.test.ts packages/api/tests/integration/sse-streaming.test.ts packages/api/tests/contract/rfc-9457-compliance.test.ts packages/api/tests/contract/health.test.ts"
```
13 test files excluded from the "phase6" gate — including security, load, and comprehensive tests.

### 3.5 No Coverage Reporting, No Quality Gates
No `c8`, `nyc`, or `--experimental-test-coverage` configured. No thresholds for statements/branches/functions/lines.

---

## 4. FLAKY / ORDER-DEPENDENT / SHARED-PORT COUPLING — HIGH RISK

### 4.1 Fifteen Hardcoded Ports Across Tests — Collision Guaranteed in Parallel CI
| Test File | Port | Server Source |
|-----------|------|---------------|
| `health.test.ts` | 3001 | `startServer()` from dist |
| `rfc-9457-compliance.test.ts` | 3002 | `app` from dist |
| `rate-limiting.test.ts` | 3003 | Custom express + middleware |
| `sse-streaming.test.ts` | 3004 | `app` from dist |
| `integration.test.ts` | 3001 | Custom express + MemoryRateLimitStore |
| `concurrency.test.ts` | 3005 | `app` from dist |
| `request-id-propagation.test.ts` | 3020 | `app` from dist |
| `refine-request-feedback.test.ts` | 3021 | `app` from dist |
| `test-runs-endpoints.test.ts` | 3023 | `app` from dist |
| `compile-endpoint.test.ts` | 3024 | `app` from dist |
| `projects-endpoint.test.ts` | 3025 | `app` from dist |
| `library-endpoint.test.ts` | 3026 | `app` from dist |
| `style-profiles-endpoint.test.ts` | 3027 | `app` from dist |
| `servers-endpoint.test.ts` | 3028 | `app` from dist |
| `exports-endpoint.test.ts` | 3029 | `app` from dist |
| `input-validation.test.ts` | 3031 | `app` from dist |
| `load-testing.test.ts` | 3040–3051 | Custom express (12 ports!) |

**Risk:** Any parallel execution (CI, `node --test --concurrency`) **will** collide. No `PORT=0` ephemeral port allocation.

### 4.2 Shared Mutable State: `sseManager` Singleton
**File:** `packages/api/src/sse.ts` (line 281)  
```typescript
export const sseManager = new SSEManager()
```
Single global instance shared across ALL tests. `sse-streaming.test.ts` adds clients; `concurrency.test.ts` adds 50 SSE connections; `api-comprehensive.test.ts` hits SSE endpoints. **No teardown between test files** — clients accumulate, memory leaks, cross-test pollution.

### 4.3 Shared Mutable State: `webhookManager` Singleton
**File:** `packages/api/src/server.ts` (line 77)  
```typescript
const webhookManager = new WebhookManager()
```
Created once at module load. All webhook endpoints use this instance. No reset between tests.

### 4.4 Shared Mutable State: `MemoryRateLimitStore` in Integration Test
**File:** `packages/api/tests/integration/integration.test.ts` (lines 10–11)
```typescript
import { MemoryRateLimitStore, DEFAULT_RATE_LIMIT_CONFIG } from '../../dist/middleware.js'
const rateLimitStore = new MemoryRateLimitStore(DEFAULT_RATE_LIMIT_CONFIG)
```
Single store instance used across all tests in the file. Rate limit counters **persist across test cases** — order-dependent results.

### 4.5 Environment-Dependent Rate Limit Behavior
**File:** `packages/api/package.json` — test scripts set:
```
RATE_LIMIT_MAX_REQUESTS=100000 RATE_LIMIT_BURST_LIMIT=100000
```
This **disables rate limiting** for all test suites EXCEPT `rate-limiting.test.ts` which builds its own app with strict config. Tests don't exercise real rate limiting behavior.

### 4.6 No Test Isolation: No `beforeEach`/`afterEach` Server Teardown
Most test files use `before`/`after` only — server starts once, runs all tests, stops once. If a test leaves connections open or mutates state, subsequent tests inherit that state.

---

## 5. EVAL HARNESS DETERMINISM / SPEED — MEDIUM RISK

### 5.1 Single-Threaded Sequential Runner
**File:** `packages/evaluation/src/run-eval.ts` (lines 31–34)
```typescript
for (const testCase of this.cases) {
  const result = await this.runCase(testCase)
  results.push(result)
}
```
1359-line `cases.ts` with 100+ golden cases — **executed sequentially**. No parallelization, no worker threads, no sharding.

### 5.2 No Caching / No Incremental Runs
Every run re-executes all 100+ cases through the pipeline. No `--changed` or `--filter` support. No result caching (e.g., by input hash).

### 5.3 Leftover Debug Files Indicate Ad-Hoc Development
**Files:** `packages/evaluation/src/debug.ts`, `debug2.ts`, `debug3.ts`, `debug4.ts`  
Four debug artifacts committed to source — smell for **immature harness**, lack of proper debugging workflow.

### 5.4 Non-Deterministic Pipeline Execution
`runCase()` calls `understandStage.run()` which may involve LLM calls or non-deterministic logic. No seed control, no mock mode for CI. Results may vary between runs.

### 5.5 No CI Integration
No script to run eval in CI, no JUnit/XML output, no artifact upload for failed cases. `eval` script runs `node packages/evaluation/dist/run-eval.js` — requires build first.

---

## PRIORITIZED FIX PLAN (Ranked by Regression-Escape Risk)

| # | Area | Fix | Effort | Risk if Unfixed |
|---|------|-----|--------|-----------------|
| 1 | CI | Create `.github/workflows/ci.yml` running typecheck + all tests + coverage gate | 2h | **CRITICAL** — No automation |
| 2 | CI | Fix root `npm test` to run actual tests (not just `tsc`) | 0.5h | **CRITICAL** — False green |
| 3 | Coverage | Add unit tests for `core` (IR, validation, redaction, export, rubric) | 8h | **CRITICAL** — Core logic untested |
| 4 | Coverage | Add unit tests for `pipeline` stages (understand, compile, critique, etc.) | 12h | **CRITICAL** — Business logic untested |
| 5 | Coverage | Implement webhook endpoints in `server.ts` using `WebhookManager` + add webhook tests | 6h | **CRITICAL** — API surface broken |
| 6 | Coverage | Add tests for `SSEManager` class methods (not just HTTP endpoint) | 4h | HIGH — Real-time logic untested |
| 7 | Coverage | Add tests for `WebhookManager`, `InMemoryWebhookStore` | 4h | HIGH — Webhook logic untested |
| 8 | Coverage | Add tests for `web-app` stores (Zustand state logic) | 6h | HIGH — Frontend logic untested |
| 9 | Quality | Replace all `assert.ok(status !== 500)` with exact status + body schema validation | 4h | HIGH — Regressions missed |
| 10 | Quality | Remove conditional/vacuous assertions in RFC 9457 & comprehensive tests | 2h | HIGH — False passes |
| 11 | Quality | Fix load test to use real `server.ts` app, not fake express | 2h | MEDIUM — Load data meaningless |
| 12 | Quality | Tighten concurrency thresholds (95%→99%, 70%→95%) | 0.5h | MEDIUM — Bugs masked |
| 13 | Flaky | Replace all hardcoded ports with `PORT=0` ephemeral allocation | 3h | HIGH — CI collisions |
| 14 | Flaky | Add `sseManager.destroy()` and `webhookManager` reset in `afterEach` hooks | 2h | HIGH — Cross-test pollution |
| 15 | Flaky | Make rate limit tests use real config (not env-disabled) | 1h | MEDIUM — Unexercised code paths |
| 16 | Eval | Parallelize evaluation runner with worker threads or `--test-concurrency` | 4h | MEDIUM — Slow CI |
| 17 | Eval | Remove debug.ts/debug2.ts/debug3.ts/debug4.ts | 0.5h | LOW — Code hygiene |
| 18 | Eval | Add `--filter`/incremental mode + JUnit output for CI | 3h | MEDIUM — CI integration missing |
| 19 | Coverage | Add tests for `mcp-server`, `storage`, `skill`, `shared` | 8h | MEDIUM — Supporting libs untested |

---

## EVIDENCE INDEX (for verification)

| Claim | File:Line |
|-------|-----------|
| Root `test` script only runs `tsc` | `package.json:13` |
| 8 packages with 0 test files | `glob packages/*/tests/**/*.test.ts` |
| Webhook endpoints return 404 stubs | `packages/api/src/server.ts:1397-1568` |
| Webhook manager fully implemented | `packages/api/src/webhooks/webhook-manager.ts:1-500` |
| 15 hardcoded ports | `grep -r "const PORT = \\|listen(30" packages/api/tests/` |
| `sseManager` singleton | `packages/api/src/sse.ts:281` |
| `webhookManager` singleton | `packages/api/src/server.ts:77` |
| Conditional RFC 9457 assertions | `packages/api/tests/contract/rfc-9457-compliance.test.ts:86,128` |
| Weak `!== 500` assertions | `grep -r "!== 500\\|notEqual.*500" packages/api/tests/` |
| Load test uses fake express | `packages/api/tests/load/load-testing.test.ts:10-50` |
| Concurrency generous thresholds | `packages/api/tests/integration/concurrency.test.ts:67,112` |
| No GitHub workflows | `.github/workflows/` (empty) |
| Eval sequential runner | `packages/evaluation/src/run-eval.ts:31-34` |
| Debug files in evaluation | `glob packages/evaluation/src/debug*.ts` |
| Tests import from `dist/` | `grep -r "from '../../dist/" packages/api/tests/` |

---

## CERTIFICATION STATUS

**Production Readiness: FAILED**  
**Default Status: NEEDS WORK** (per integration agent mandate — requires overwhelming evidence)

**Re-assessment Required After:** Fixes #1–10 complete + CI green for 2 consecutive runs.

---

*Report generated by Integration Agent — Reality-Based Assessment Protocol v1.0*