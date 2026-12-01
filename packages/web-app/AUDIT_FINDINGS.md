# Universal Prompt Studio - Web Frontend Audit Findings

**Audit Date:** 2026-11-27  
**Scope:** `packages/web-app` (React + Vite + Zustand + Tailwind)  
**Stack:** React 18, Vite, Zustand (3 stores), Tailwind CSS, SSE streaming

---

## App Structure Overview

### Routes / Screens (3 main)

| Screen         | File                                                                       | Status                                           |
| -------------- | -------------------------------------------------------------------------- | ------------------------------------------------ |
| **Capture**    | Inline in `index.tsx` (`CaptureScreenWithSSE`)                             | Functional - SSE integrated                      |
| **Workspace**  | Inline in `index.tsx` (`WorkspaceScreen`)                                  | Placeholder only                                 |
| **Test Bench** | Inline in `index.tsx` (`TestBenchScreen`) + `TestBenchDashboard` component | Partial - dashboard built, screen is placeholder |

### State Architecture (3 Zustand Stores)

| Store           | File                      | Responsibility                                    |
| --------------- | ------------------------- | ------------------------------------------------- |
| `appStore`      | `stores/appStore.ts`      | Theme, locale, sidebar, modals, notifications     |
| `authStore`     | `stores/authStore.ts`     | Auth state, rate limiting, token tracking         |
| `pipelineStore` | `stores/pipelineStore.ts` | Pipeline execution, SSE event processing, history |

### Key Services

| Service     | File                    | Purpose                                        |
| ----------- | ----------------------- | ---------------------------------------------- |
| `apiClient` | `services/apiClient.ts` | HTTP + SSE streaming, compile/export/test APIs |
| `sseClient` | `services/sseClient.ts` | Dedicated SSE client + `PipelineSSEManager`    |
| `useSSE`    | `hooks/useSSE.ts`       | React hook for SSE connection management       |

### Component Library (`components/`)

```
common/     → Button, Card, Modal, Badge, Progress (6 components)
auth/       → UsageIndicator, RateLimitBanner (2 components)
pipeline/   → PipelineTimeline (1 component)
export/     → ExportDialog (1 component)
test-bench/ → TestBenchDashboard (1 component)
```

---

## Findings (Ordered by User-Facing Impact)

### 🔴 CRITICAL - User-Facing Breakage

#### 1. CaptureScreenWithSSE Defined Inline in App.tsx

**File:** `src/index.tsx:228-376`  
**Problem:** 150-line component defined inside `App` component - prevents reuse, testing, and causes re-creation on every parent render.  
**Fix:** Extract to `src/components/capture/CaptureScreen.tsx`, import in App.

#### 2. WorkspaceScreen is a Non-Functional Placeholder

**File:** `src/index.tsx:378-392`  
**Problem:** Shows only "Workspace" title and error - no IR display, no editing, no export integration. Users compile then see empty screen.  
**Fix:** Build proper workspace showing compiled prompt, IR tree, scores, verdict, with edit/refine/export actions.

#### 3. TestBenchScreen is a Non-Functional Placeholder

**File:** `src/index.tsx:394-406`  
**Problem:** Only shows "Test Bench" title and "Run Tests" button that logs to console. Meanwhile `TestBenchDashboard` component (fully built) is rendered but disconnected at bottom of App.  
**Fix:** Replace placeholder with `TestBenchDashboard` wired to pipeline store; remove duplicate render at line 443-448.

#### 4. Dual State Management Conflict (localState + Zustand)

**File:** `src/index.tsx:135-148` + all 3 stores  
**Problem:** App uses `useState` for `result`, `rateLimit`, `loading`, `error`, `showExportDialog` while stores exist for same data. Creates sync bugs - e.g., `rateLimit` in local state never updates from `authStore`.  
**Fix:** Migrate all App-level state to stores. Use `useAuthStore()` for rate limit, `usePipelineStore()` for result/loading/error, `useAppStore()` for export dialog.

#### 5. SSE Connection Race Condition in CaptureScreen

**File:** `src/index.tsx:240-280`  
**Problem:** `startStream()` called THEN `fetch()` to `/compile` - but SSE connects to `/compile/stream?traceId=X` while POST goes to `/compile` (no traceId). Server likely treats as separate requests.  
**Fix:** Single request pattern - POST to `/compile/stream` with traceId in body, or use `apiClient.compile({stream:true})` which handles both.

#### 6. Theme System Exists But Not Wired to UI

**File:** `stores/appStore.ts` (theme state) vs `styles/index.css` + components  
**Problem:** `appStore` has `theme: 'light' | 'dark' | 'system'` with `setTheme()` and `applyTheme()`, but no component reads it. `styles/index.css` has no `[data-theme]` selectors. Tailwind `dark:` classes won't activate.  
**Fix:** Add `useEffect` in App root that applies `data-theme` to `<html>`, update CSS with `[data-theme="dark"]` overrides, wire Tailwind `darkMode: 'class'`.

---

### 🟠 HIGH - Significant UX/Architecture Issues

#### 7. PipelineTimeline Receives Malformed Stage Data

**File:** `src/index.tsx:343-346` → `components/pipeline/PipelineTimeline.tsx`  
**Problem:** `pipelineState?.pipelineState?.stages` - double nesting from `useSSE` returning `{pipelineState: {...}}`. Timeline expects `stages[]` but gets `pipelineState.stages[]`.  
**Fix:** In `CaptureScreen`, pass `pipelineState?.stages || []` directly; fix `useSSE` to return flat state or document nesting.

#### 8. ProgressBar Value Calculation Bug

**File:** `src/index.tsx:350-353`  
**Problem:** `value: ((pipelineState as any)?.progress || 0) * 100` - if progress is already 0-100, this multiplies to 0-10000. ProgressBar clamps at 100 but shows wrong intermediate values.  
**Fix:** Remove `* 100` or ensure progress is 0-1 fraction consistently.

#### 9. ExportDialog Disconnected from Result Data

**File:** `src/index.tsx:433-442`  
**Problem:** `promptId: result?.ir?.id ?? 'unknown'` - but `CompileResult` type has `id?: string` at root, not `ir.id`. IR type from core may not have `id`. Export will fail or use wrong ID.  
**Fix:** Use `result?.id` or generate ID from prompt content hash.

#### 10. RateLimitBanner Component Unused

**File:** `src/components/auth/RateLimitBanner.tsx` - fully built, never imported in App  
**Problem:** Rate limit fetched in `handleSetRateLimit` but only stored in local state. No UI shows remaining calls, reset countdown, or warning banner.  
**Fix:** Add `<RateLimitBanner status={rateLimit} />` in header or capture screen; wire to `authStore` rate limit state.

#### 11. useSSE Hook Returns pipelineState as Partial<PipelineRunState>

**File:** `src/hooks/useSSE.ts:17,53,335`  
**Problem:** Type is `Partial<PipelineRunState>` but consumers treat as full object (e.g., `pipelineState.pipelineState.stages`). `processEvent` builds state incrementally - early renders have missing fields.  
**Fix:** Define `PipelineUIState` interface with all expected fields, initialize with defaults, use that as return type.

#### 12. apiClient Singleton Pattern Breaks Multi-Environment

**File:** `src/services/apiClient.ts:435-442`  
**Problem:** `getAPIClient(config?)` returns cached singleton; passing new config creates new instance but old callers keep reference. No way to reset for tests or SSR.  
**Fix:** Export class only, let consumers manage instance; or add `resetAPIClient()` function.

---

### 🟡 MEDIUM - Code Quality & Maintainability

#### 13. PipelineStage Tokens Accumulation Bug in pipelineStore

**File:** `src/stores/pipelineStore.ts:152-158`  
**Problem:** `input: currentState.tokensUsed?.input || 0 + (event.data.tokensUsed.input || 0)` - operator precedence means `0 + event.data.tokensUsed.input` only, ignores `currentState.tokensUsed?.input`.  
**Fix:** Wrap in parens: `(currentState.tokensUsed?.input || 0) + (event.data.tokensUsed.input || 0)`

#### 14. PipelineStore processEvent Adds Duplicate Stages on stage_complete

**File:** `src/stores/pipelineStore.ts:177-179`  
**Problem:** `stages: [...(currentState.stages || []), stageItem]` always appends new object. If `stage_progress` already added stage to array, complete creates duplicate.  
**Fix:** Check if stage exists by ID first; update existing or append.

#### 15. sseClient.ts Duplicates useSSE Logic (300+ lines)

**File:** `src/services/sseClient.ts` vs `src/hooks/useSSE.ts`  
**Problem:** Two independent SSE implementations - `SSEClient` class, `PipelineSSEManager`, and `useSSE` hook all handle reconnection, event parsing, typed events. Bug fixes must be applied in 3 places.  
**Fix:** Consolidate to single `SSEClient` class; `useSSE` wraps it; remove `PipelineSSEManager` or make it use `SSEClient`.

#### 16. authStore Rate Limit Extraction from HEAD /health

**File:** `src/services/apiClient.ts:356-365` + `authStore.ts`  
**Problem:** `getRateLimit()` calls HEAD `/health` - non-standard endpoint for rate limits. Most APIs return rate limit headers on actual API calls (POST `/compile`). Also assumes `x-ratelimit-*` headers exist.  
**Fix:** Extract rate limit from actual compile response headers; add fallback to dedicated `/rate-limit` endpoint if API provides one.

#### 17. PipelineTimeline Hardcoded Stage Labels

**File:** `src/components/pipeline/PipelineTimeline.tsx:11` + `types/pipeline.ts`  
**Problem:** Imports `STAGE_LABELS` from types but component doesn't use it for display - shows `stage.name` which comes from SSE as empty string.  
**Fix:** Map `stage.id` to `STAGE_LABELS[stage.id]` for display name.

#### 18. TokenMeter Component Exported but Unused

**File:** `src/components/auth/UsageIndicator.tsx:115-159` (TokenMeter)  
**Problem:** `TokenMeter` is a progress-ring style component exported from `UsageIndicator` file, never used anywhere. Dead code.  
**Fix:** Remove or integrate into `UsageIndicator` as `variant="ring"` option.

#### 19. Mock Test Bench Data Hardcoded in App

**File:** `src/index.tsx:150-167`  
**Problem:** `mockTestBench` object with fake variants/results - should come from API or test bench store. Pollutes App component.  
**Fix:** Move to `testBenchStore` or fetch from `apiClient.getTestBench()`; remove from App.

#### 20. No Error Boundary for SSE/Streaming Failures

**File:** Entire app  
**Problem:** SSE errors only set local `error` state. If streaming fails mid-pipeline, user sees generic error with no recovery UI (retry, fallback to non-streaming).  
**Fix:** Add React Error Boundary around capture screen; show retry button with fallback to standard compile.

---

### 🟢 LOW - Polish & Technical Debt

#### 21. Inconsistent Component Export Patterns

**File:** `src/index.tsx:105-117`  
**Problem:** Some exports use `export { Button, type ButtonProps }`, others `export { Card }` without types, some re-export from barrel files, some direct.  
**Fix:** Standardize: `export { Component, type ComponentProps } from './path'` for all.

#### 22. RTL Support Partial - Only Text Alignment

**File:** `src/styles/index.css:18-24`  
**Problem:** `[dir='rtl']` only sets `text-align: right` and `direction: rtl`. No logical properties (`margin-inline`, `padding-inline`), flex/grid don't auto-reverse, icons don't flip.  
**Fix:** Use Tailwind `rtl:` modifiers; add logical CSS properties; test with Arabic content.

#### 23. Hardcoded API_BASE_URL

**File:** `src/index.tsx:129`  
**Problem:** `const API_BASE_URL = 'http://localhost:3000'` - not configurable, breaks in prod/SSR.  
**Fix:** Use `import.meta.env.VITE_API_BASE_URL` with fallback; inject via `getAPIClient()`.

#### 24. PipelineTimeline Accessibility Issues

**File:** `src/components/pipeline/PipelineTimeline.tsx`  
**Problem:** No ARIA roles for progress regions, stage items not keyboard navigable, color-only status (green/red) fails WCAG.  
**Fix:** Add `role="progressbar"`, `aria-valuenow`, keyboard focus on stages, icon+text status.

#### 25. ExportDialog No Validation on Required Fields

**File:** `src/components/export/ExportDialog.tsx`  
**Problem:** `exportTitle`/`exportDescription` can be empty; no validation before export; no error feedback.  
**Fix:** Disable export button until required fields filled; show inline validation.

#### 26. TestBenchDashboard Missing Empty States

**File:** `src/components/test-bench/TestBenchDashboard.tsx:36`  
**Problem:** `if (!testBench) return <Card>No test bench selected</Card>` - only handles null. No empty variants, no empty results, no loading skeleton.  
**Fix:** Add `isLoading` prop; render skeletons; show actionable empty states with "Create test bench" CTA.

#### 27. useSSE Cleanup Race Condition

**File:** `src/hooks/useSSE.ts:293-306, 325-329`  
**Problem:** `stopStream()` called in `useEffect` cleanup AND manually; `eventSourceRef.current.close()` idempotent but `reconnectTimeoutRef` may fire after cleanup.  
**Fix:** Add `isMounted` ref; check before `setState` in reconnection callback.

#### 28. TypeScript `any` Usage in CaptureScreen

**File:** `src/index.tsx:234, 295, 344, 351`  
**Problem:** `pipelineState: any`, casts to `(pipelineState as any)` - defeats type safety for most critical data flow.  
**Fix:** Define `PipelineUIState` interface; type `useSSE` return properly.

#### 29. No Virtualization for Large Event Lists

**File:** `src/hooks/useSSE.ts:50` - `events: PipelineEvent[]` grows unbounded  
**Problem:** Long-running pipelines accumulate hundreds of events in memory; `getEventsByType` filters linearly.  
**Fix:** Cap events array (e.g., last 100); or use virtualized list in debug view.

#### 30. Missing Unit/Integration Tests

**File:** Entire `web-app` package  
**Problem:** No test files found. Critical logic (SSE parsing, store reducers, rate limit calc) untested.  
**Fix:** Add Vitest + React Testing Library; test `useSSE` event processing, `pipelineStore` reducers, `authStore` rate limit logic.

---

## Summary by Category

| Category                 | Critical | High  | Medium | Low    | Total  |
| ------------------------ | -------- | ----- | ------ | ------ | ------ |
| **User-Facing Breakage** | 6        | -     | -      | -      | 6      |
| **UX/Architecture**      | -        | 6     | -      | -      | 6      |
| **Code Quality**         | -        | -     | 7      | -      | 7      |
| **Polish/Tech Debt**     | -        | -     | -      | 11     | 11     |
| **Total**                | **6**    | **6** | **7**  | **11** | **30** |

---

## Recommended Fix Priority

1. **Week 1 (Critical):** #1, #2, #3, #4, #5, #6 - Make app functionally complete
2. **Week 2 (High):** #7-#12 - Fix data flow, wiring, SSE reliability
3. **Week 3 (Medium):** #13-#19 - Consolidate SSE, fix store bugs, remove dead code
4. **Week 4 (Low):** #20-#30 - Accessibility, config, tests, polish

---

## Architecture Diagram (Current vs Target)

### Current (Problematic)

```
App.tsx (monolithic)
├── localState: result, rateLimit, loading, error, showExportDialog
├── CaptureScreenWithSSE (inline, 150 lines)
├── WorkspaceScreen (placeholder)
├── TestBenchScreen (placeholder)
├── ExportDialog (disconnected)
├── TestBenchDashboard (duplicate render, disconnected)
├── useSSE hook (own pipelineState)
├── pipelineStore (separate pipelineState)
├── authStore (separate rateLimit)
└── appStore (theme - unused)
```

### Target (Clean Separation)

```
App.tsx (thin router)
├── CaptureScreen → uses useCaptureController (custom hook)
├── WorkspaceScreen → uses useWorkspace (reads pipelineStore.currentRun)
├── TestBenchScreen → uses useTestBench (reads testBenchStore)
├── Header → shows RateLimitBanner (reads authStore), ThemeToggle (reads appStore)
├── ExportDialog → reads pipelineStore.currentRun
└── Global Providers: AppProvider (theme, locale), ErrorBoundary

Stores (single source of truth):
├── pipelineStore: currentRun, history, globalState
├── authStore: user, rateLimit, tokens
├── appStore: theme, locale, ui state (modals, sidebar)
└── testBenchStore: benches, currentBench, results

Services:
├── apiClient (class, DI-friendly)
├── sseClient (single SSEClient class)
└── hooks: useSSE (wraps sseClient), usePipeline (wraps pipelineStore)
```
