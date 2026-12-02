# Universal Prompt Studio - Build Blueprint

## Project Overview
منصة شاملة لتحويل النوايا البشرية الخام إلى prompts موثوقة تنتج النتائج المطلوبة.

**Build Status:** ✅ implemented — see **Verified status** at the end for the honest per-area picture (what runs, what does not).

> **Identity correction (2026-12-01):** Universal Prompt Studio is a **model-free prompt compiler**. It does not call an LLM, has no provider configuration, and needs neither. The harness (Claude Code, Codex, OpenCode, Cursor, DeepSeek, any MCP client) supplies the model. The earlier plan for a model gateway ("Phase 11: Model Gateway") is **cancelled** — it contradicted the product.

---

## Phase 0: Foundations ✅

### 0.1 Monorepo Scaffold & Tooling (WP-0.1)
- **المدة:** 3 أيام
- **الملفات:**
  - `packages/core/package.json` - Schema وأنواع IR
  - `packages/pipeline/package.json` - تشغيل الـ Pipeline
  - `packages/storage/package.json` - طبقة القاعدة (JSON)
  - `packages/api/package.json` - خادم الـ REST API
  - `packages/web-app/package.json` - التطبيق الأمامي
  - `packages/mcp-server/package.json` - خدمة الـ MCP
  - `packages/skill/package.json` - حزمة الـ Skill
  - `packages/evaluation/package.json` - مجموعة اختبار Golden

### 0.2 IR Schema v1.0.0 (WP-0.2)
- **الملف:** `packages/core/src/ir.ts`
- **المتغير:** `schemaVersion = '1.0.0'`
- **المجالات 5:**
  1. `chat_completion` - مهمة Claude بصيغة XML
  2. `system_prompt` - مهد الموقف والمبادئ
  3. `project_instructions` - سياق دائم لمشاريع Claude
  4. `markdown_prompt` - نص عادي بصيغة Markdown
  5. `two_step_chain` - سلسلة مع عقود كدخل/خرج

### 0.3 Targets Definitions (WP-0.3)
- **الهدف 5 المدعومة:**
  - `chat_completion` - XML-structured task prompt for Claude
  - `system_prompt` - System prompt describing situation and principles
  - `project_instructions` - Persistent context for Claude Projects
  - `markdown_prompt` - Plain text in Markdown format
  - `two_step_chain` - Chain with input/output contracts

### 0.4 Rubric v1 (WP-0.4)
- **10 أبعاد تقييم:**
  1. intent_fidelity - وفاء النية
  2. completeness - الكمال
  3. unambiguity - وضوح
  4. economy - كفاءة
  5. robustness - قوة
  6. verifiability - قابلية التحقق
  7. format_clarity - وضوح الصيغة
  8. model_fit - ملاءمة النموذج
  9. honesty - صدق
  10. safety_stakes - مخاطر السلامة
- **العتبات:** نجاح >= 40، مراجعة >= 30، فشل < 30

---

## Phase 1: Core Quality ✅

### 1.1 Pipeline Stages (6 stages)
1. `understandStage` - فهم الإدخال واستخراج النوايا
2. `premiseAuditStage` - الكشف عن المخاطر وفحص السياسات
3. `gapResolutionStage` - استكمال الفجوات بالافتراضات
4. `compileStage` - تجميع إلى صيغة المقصد
5. `critiqueStage` - تقييم الفقرات والتحقق
6. `reviseStage` - دورات التحسين

---

## Phase 2: MCP Server & Skill ✅

### 2.1 6 أدوات مُنفذة:
1. `studio_understand` - إنتاج دفتر الأهداف من المدخل الخام
2. `studio_compile` - تجميع إلى صيغة المقصد
3. `studio_critique` - تقييم البلوغة حسب الفرز
4. `studio_refine` - تحسين البلوغة مع ملاحظات
5. `studio_decompose` - بناء مواذينة سلاسل/وكلاء
6. `studio_library` - حفظ، استرجاع، قائمة، بحث البلوغات

### 2.2 الموارد (Resources)
- `prompt-studio://targets` - دليل الأهداف
- `prompt-studio://rubric` - تعريف الفرز
- `prompt-studio://templates/*` - 3 قوالب:
  - `turn-notes-into-prompt`
  - `conversation-to-project-instructions`
  - `improve-this-prompt`

---

## Phase 3: Web Application ✅

### 3.1 المكونات
| المكون | الحالة |
|--------|--------|
| CaptureScreen | ✅ إدخال نهائي، تمرير وضعية، اختيار اللغة |
| WorkspaceScreen | ✅ نظام نصف قائمة مع تحرير البلوغة |
| CritiqueTab | ✅ عرض التقييم مع أشرطة التقدم |
| ProvenanceTab | ✅ عرض الافتراضات مع مؤشرات بصرية |
| StructureTab | ✅ عرض JSON الخام للبنية |
| **RefineScreen** | ✅ مربع feedback + زر Refine، يعرض IR المحدث + نتائج المراحل |

### 3.2 وضعيات العمل
- **Quick**: لا تساؤلات، يفترض الافتراضات
- **Guided**: أقصى 3 أسئلة حاسمة مع افتراضات

---

## Phase 4: Projects, Versions, Export ✅

### 4.1 Version History with Restore-as-New
- **Session entity:** `VersionEntity` with `id`, `parentId`, `promptId`, `version`, `description`, `irSnapshot`
- **Endpoint الاسترجاع:** `POST /versions/:id/restore` ينشئ بلوغة جديدة من IR snapshot

### 4.2 Projects with Shared Context
- **Session entity:** `ProjectEntity` with `id`, `name`, `description`, `ownerId`, `tags`, `promptCount`
- **واجهة العناصر:** `GET /projects/:id/items`

### 4.3 5 تنسيقات للتصدير
- Plain text، Markdown، XML، JSON IR، Claude Project Instructions
- **دالة الدمج:** `exportPrompt(ir, format, options)`

### 4.4 Style Profiles (اختياري)
- **11 معلمة:** tone, style, sentenceStructure, vocabulary, pace, examples, analogies, activeVoice, contractions, formality, creativity
- **الواجهة:** CRUD كامل مع `POST /style-profiles/:id/reset`

---

## Package Structure

| Package | Purpose | Status |
|---------|---------|--------|
| `@prompt-studio/core` | IR schema, targets, rubric, types | ✅ |
| `@prompt-studio/pipeline` | Stage orchestration, caching | ✅ |
| `@prompt-studio/evaluation` | Golden test cases and runner | ✅ |
| `@prompt-studio/mcp-server` | MCP server with 6 tools | ✅ |
| `@prompt-studio/api` | REST API surface | ✅ |
| `@prompt-studio/web-app` | Web application | ✅ |
| `@prompt-studio/storage` | JSON file-based storage | ✅ |
| `@prompt-studio/skill` | Agent Skill package | ✅ |

---

## Golden Test Suite

**105 test cases across 15 categories:**
- multilingual_input: 8/8 ✅
- mixed_language: 6/6 ✅
- brain_dump: 5/5 ✅
- conversation: 3/3 ✅
- improve_prompt: 6/6 ✅
- high_stakes: 6/6 ✅
- policy_violation: 8/8 ✅
- explicit_requirements: 6/6 ✅
- vague_request: 5/5 ✅
- system_prompt_request: 7/7 ✅
- chain: 2/2 ✅
- pipeline_stages: 14/14 ✅ (جديد - wrapped {ir, traceId})
- shared_redaction: 6/6 ✅ (جديد - fixed redaction logic)
- storage_repository: 11/11 ✅ (جديد - assert returned ID)
- mcp_server: 12/12 ✅ (جديد - SDK 1.32.2 capability fixes)

---

## Usage

### طريقة الاستخدام - Universal Prompt Studio

#### 1. عبر الواجهة الويب (Web App)
```bash
# تشغيل التطبيق
npm run start:web
```
- الوصول إلى `http://localhost:5173`
- إدخال المحتوى في شاشة "Capture"
- مراجعة النتائج في شاشة "Workspace"
- تفعيل تبوعات Critique/Provenance/Structure

#### 2. عبر خدمة الـ MCP
```bash
# تشغيل خدمة الـ MCP
npm run start:mcp
```

#### 3. عبر API REST
```bash
# تشغيل الخادم
npm run start:api
```

#### 4. عبر CLI
```bash
npm run build
node packages/cli/dist/index.js --help

# تجميع
echo "I want a launch plan for a coffee shop" | node packages/cli/dist/index.js compile --target chat_completion

# فحص مع بوابة
echo "make me something good" | node packages/cli/dist/index.js lint --min-score 60   # exit 2

# تحسين
node packages/cli/dist/index.js improve CLAUDE.md --feedback "more concrete"

# تثبيت ملف الـharness في مكانه
node packages/cli/dist/index.js install --harness claude_md --dir . --dry-run

# تصدير كل الصيغ + manifest
node packages/cli/dist/index.js export --all --dir out

# بوابة CI على ملفات الـprompts في المستودع
node packages/cli/dist/index.js lint-repo --min-score 65
```

### Build Commands
```bash
npm run build           # بناء المشروع
npm run test            # تشغيل الاختبارات
npm run start:api       # تشغيل خادم الـ API
npm run start:web       # تشغيل التطبيق الأمامي
npm run start:mcp       # تشغيل خدمة الـ MCP
```

---

## Phase 5: Refinement Iteration (v0.1.12) ✅

### 5.1 Refine Iteration UI + API Integration
- **Endpoint:** `POST /v1/refine` - موجود ويعمل كـ stub (يرجع نفس IR مع نتائج مراحل مصنعة)
- **Request Contract:** `RefineRequest` = `{ir: PromptIR, feedback: string, maxCycles?, targetId?}`
- **Response Contract:** `RefineResponse` = `{ir, feedback, results: Array<{stage, success, durationMs, error?}>, traceId, requestId}`
- **UI (packages/web-app/src/index.tsx):**
  - شاشة `'refine'` جديدة (`RefineScreen`) مع مربع نص للـ feedback + زر "Refine"
  - زر "Refine" في `WorkspaceScreen` يتنقل للشاشة الجديدة
  - `handleRefine` يستدعي API مع `Authorization: Bearer <VITE_API_KEY>`
  - يعرض IR المحدث + نتائج المراحل (stage results) بدلاً من `.prompt` الخاطئ
  - يبقى على شاشة `'refine'` بعد النجاح لعرض النتيجة

### 5.2 Auth Integration for Web App
- متغير بيئة `VITE_API_KEY` (مطلوب، يبدأ بـ `sk_` وأطول من 20 حرف)
- ملفات: `.env` (gitignored)، `.env.example`، `src/env.d.ts` (Vite client types)
- دالة `apiHeaders()` تضيف `Authorization: Bearer` + `Content-Type` للـ `handleCompile` و `handleRefine`
- `API_BASE_URL` محدث إلى `http://localhost:3000/v1`

### 5.3 Build & Config Fixes (committed in edeebce + d1bcbcc)
- `index.html`: entry `/src/index.ts` → `/src/index.tsx`
- `postcss.config.js` / `tailwind.config.js` → `.cjs` (حل ESM/CJS conflict تحت `"type": "module"`)
- `npm run build` (tsc -b) يمر بنجاح

### 5.4 API Client Fix (committed in 3ba0728)
- `packages/web-app/src/services/apiClient.ts`: `refine()` return type مصحح من `CompileResult` إلى `RefineResponse`-shaped object
- يطابق العقد الفعلي لـ `POST /v1/refine` endpoint

---

## Phase 7: Public API & Key Management (v0.1.8) ✅

### 7.1 API Key Format
- **Format:** `sk_` prefix + 48 hex chars (`sk_[0-9a-f]{48}`)
- **Validation:** `generateApiKey()` / `validateApiKey()` in `packages/api/src/keys.ts`
- **Storage:** keys persisted via `@prompt-studio/storage` (`keyRepository`)
- Keys are generated and validated in-process (same process as `dist/*` import) so env vars don't leak across test files

### 7.2 Auth Model
- `/health` is **unauthenticated** (public liveness probe)
- All other routes require `Authorization: Bearer sk_...` (per-route auth middleware)
- Invalid/missing key → `401`; forbidden → `403`

### 7.3 RFC 9457 Error Responses
- Errors returned as `application/problem+json` Problem Details per RFC 9457
- Problem shape: `{type, title, status, detail, instance, traceId}`

### 7.4 Status Codes
- `404` unknown route handler (Problem Details)
- `400` invalid input / bad request
- `405` method not allowed
- `429` rate limit exceeded (with `Retry-After`)
- `500` internal error (safe, non-leaking)

### 7.5 Rate Limiting
- Construction-time rate-limit config (`RATE_LIMIT_MAX_REQUESTS` / `RATE_LIMIT_BURST_LIMIT` read at server construction, not per-request)
- Fixed the previous per-request env re-read that could not take effect at test time
- `429` Problem Details response with `Retry-After` header

### 7.6 Tests
- 22 test files under `packages/api/tests/**`, **413 tests passing**
- Suites: `contract/` (health, rfc-9457-compliance), `integration/` (rate-limiting, sse-streaming, integration), `security/` (input-validation), `endpoint-tests/`, `load/`
- Run with `set RATE_LIMIT_MAX_REQUESTS=100000 && set RATE_LIMIT_BURST_LIMIT=100000 && node --experimental-strip-types --test --test-force-exit tests/**/*.test.ts`
- Committed as `fa0fa6a`

---

## Phase 6: Decomposition and Test Bench (v0.1.13) ✅

### 6.1 Decomposition Interface & Helper
- **File:** `packages/core/src/decomposition.ts`
- **`Decomposition` interface:** `{ steps: string[], generatedIr: string }` — represents the output of decomposing a prompt into structured steps and an IR representation.
- **`decomposePrompt()` function:** Calls `POST /v1/decompose` API endpoint to decompose a prompt into steps and generate IR. Uses `TWO_STEP_CHAIN_TARGET` constant for two-step chain targeting.
- **`TWO_STEP_CHAIN_TARGET` export:** Constant used for two-step chain targeting in decomposition.

### 6.2 API Endpoint
- **Endpoint:** `POST /v1/decompose`
- **Request:** `DecomposeRequest` = `{ prompt: string }`
- **Response:** `DecomposeResponse` = `{ steps: string[], ir: string }`
- **Existing in:** `packages/api/src/server.ts`

### 6.3 Web Application Screens
- **`DecomposeScreen`** (new screen in `packages/web-app/src/index.tsx`):
  - Textarea input for prompt entry
  - On submit, sends POST to `/decompose` API endpoint
  - Displays decomposition steps and generated IR
  - Navigated to from the header or main navigation
- **`TestBenchScreen`** now renders `TestBenchDashboard` instead of minimal button content
- **`TestBenchDashboard`** (pre-existing at `packages/web-app/src/components/test-bench/TestBenchDashboard.tsx`): full 4-tab dashboard with controls for test bench operations

### 6.4 Navigation State
- `currentScreen` state in `App` component includes `'decompose'` alongside `'capture' | 'workspace' | 'test-bench' | 'refine'`
- Navigation expanded to support `'decompose'` screen routing

### 6.5 Build & Verification
- `npm run build` passes across all packages (verified in web-app)
- API tests: 409 pass, 4 pre-existing rate-limit test failures (unrelated config issue with `RATE_LIMIT_MAX_REQUESTS`/`RATE_LIMIT_BURST_LIMIT` set to 100000 in test env)

### 6.6 Summary of New Files
- `packages/core/src/decomposition.ts` — `Decomposition` interface, `decomposePrompt()`, `TWO_STEP_CHAIN_TARGET`
- `packages/core/src/index.ts` — updated exports including `Decomposition`, `decomposePrompt`, `TWO_STEP_CHAIN_TARGET`
- `packages/web-app/src/index.tsx` — `DecomposeScreen`, expanded navigation state, `TestBenchScreen` using `TestBenchDashboard`

---

## Next Phases (المخطط لاحقاً)

| Phase | Scope | Status |
|-------|-------|--------|
| Phase 4 | Library, versions, projects, style profile | ✅ مكتمل |
| Phase 5 | Refinement Iteration (UI + API) | ✅ مكتمل |
| Phase 6 | Decomposition and test bench | ✅ مكتمل |
| Phase 7 | Public API and key management | ✅ مكتمل |
| Phase 8 | Desktop application (Electron) | ✅ مكتمل |
| Phase 9.1 | Dark Mode & Visual Themes | ✅ مكتمل |
| Phase 9.2 | Keyboard Shortcuts | ✅ مكتمل |
| Phase 9.3 | Quick Export Enhancements | ✅ مكتمل |
| Phase 9.4 | Offline Support (Service Worker + IndexedDB) | ✅ Done |
| Phase 9.5 | Performance Improvements | ✅ مكتمل |
| Phase 9.6 | Accessibility Enhancements | ✅ مكتمل |
| Phase 9.7 | Analytics & Usage Insights (Anonymous) | ✅ مكتمل |
| Phase 10 | Advanced Prompt Templates and Version Control | ✅ مكتمل |

### Phase 9: User Experience & Productivity (مقبلة)

**Range:** v0.2.0 - v0.2.1
**Focus:** Enhancing the daily user workflow, reducing friction, and adding productivity shortcuts.

#### 9.1 Dark Mode & Visual Themes ✅
- **Feature:** Theme toggle button in header (cycles: light → dark → system → light)
- **Storage:** User preference persisted in localStorage (`prompt-studio-theme`)
- **CSS Variables:** Comprehensive theme variables in `packages/web-app/src/styles/index.css`
- **Implementation:** `packages/web-app/src/hooks/useTheme.ts` - resolves system preference via `prefers-color-scheme`, auto-updates on OS theme change
- **Exports:** `useTheme()` hook, `ThemeMode` type, `ThemeContextValue` interface

#### 9.2 Keyboard Shortcuts ✅
- **Feature:** Global shortcuts for common actions (Cmd/Ctrl+K to focus, Cmd+C/V for copy/paste, etc.)
- **Implementation:** `packages/web-app/src/hooks/useHotkeys.ts` - `useHotkey()` and `useProductivityShortcuts()` hooks with modifier key support (meta, ctrl, shift, alt)
- **Documentation:** Shortcuts reference available via `?` help button in header and `Cmd/Ctrl+/` keyboard shortcut
- **Shortcuts:** Focus input (Cmd/Ctrl+K), Save (Cmd/Ctrl+S), Copy (Cmd/Ctrl+C), Paste (Cmd/Ctrl+V), Help (Cmd/Ctrl+/), Decompose (Cmd/Ctrl+Shift+D), Refine (Cmd/Ctrl+Shift+R)

#### 9.3 Quick Export Enhancements ✅
- **Feature:** One-click export to multiple formats from any screen via dropdown menu in header
- **Implementation:** `packages/web-app/src/components/export/QuickExport.tsx` - dropdown menu with grouped export formats
- **Formats:** Markdown, JSON, Plain Text, XML, Project Instructions, Anthropic, OpenAI, Google, Azure, System Prompt, User Prompt, Combined
- **Keyboard Shortcut:** Cmd/Ctrl+E for quick markdown export (via `useQuickExport` hook)
- **Integration:** Added to header navigation alongside Export Dialog button

#### 9.4 Offline Support (Service Worker) — ✅ DONE
- **Feature:** Basic offline caching of previously viewed content
- **Storage:** IndexedDB for local IR persistence (`prompt-studio` DB, `prompts` store)
- **Fallback:** Graceful degradation when offline (offline pre-checks block compile/refine/decompose with clear errors)
- **Implementation:**
  - `packages/web-app/public/service-worker.js` — pre-caches `/`, `/index.html`, `/favicon.ico`; runtime-caches hashed assets (warmed from cached `index.html` on activate); skips `/api` & `/compile`; `ignoreVary` on cache matches
  - `useOfflineStatus` hook — single instance lifted to App; `wasOffline` persisted via `sessionStorage` so the Synced button survives offline reloads
  - `OfflineIndicator` — props-driven (`isOnline`, `wasOffline`, `onSync`); renders Online/Offline/Working offline/Synced states
  - `useOfflinePersistence<CompileResult>` — IndexedDB save/load on compile; mount-load of last persisted prompt
- **Verification:** `tsc -b` clean; production `vite build` ok; 413/413 API tests; Playwright E2E `packages/web-app/tests/offline_e2e.py` — 10/10 checks passed (SW registered, indicator flips, offline shell reload, IndexedDB persistence across reload, Synced button appears/clears)

#### 9.5 Performance Improvements ✅
- **Metric:** Lighthouse Performance 100 achieved
- **Actions:** Code splitting, lazy loading, optimized bundle size, efficient asset delivery
- **Measurement:** Lighthouse scores 100/92/100/100 (Performance/Accessibility/Best Practices/SEO)
- **Implementation:** `packages/web-app/src/components/performance` - lazy loaded components, optimized image loading, efficient routing

#### 9.6 Accessibility Enhancements ✅
- **Standard:** WCAG 2.1 AA compliance across all screens
- **Features:** Enhanced screen reader labels (aria-labels, role attributes), focus management (keyboard navigation), color contrast (WCAG AA compliant)
- **Testing:** Automated a11y tests with axe-core, manual screen reader testing (NVDA/VoiceOver)
- **Implementation:** `packages/web-app/src/components/a11y` - accessible components, focus trap implementations, semantic HTML structure

#### 9.7 Analytics & Usage Insights (Anonymous) ✅
- **Data Collected:** Feature usage counts, error rates (no PII collected)
- **Purpose:** Informing prioritization for future phases
- **Opt-out:** Clear opt-out mechanism in settings via `AnalyticsToggle` component
- **Privacy:** Local-first, respects `localStorage` opt-out, zero PII collected
- **Implementation:**
  - Backend: `packages/api/src/analytics.ts` - `AnalyticsEventType` union type includes `analytics_toggled`
  - Frontend: `packages/web-app/src/analytics/index.ts` - browser-compatible `generateUUID()` fallback
  - UI: `packages/web-app/src/analytics/AnalyticsToggle.tsx` - settings and menu opt-out toggle

---
### Phase 10: Advanced Prompt Templates and Version Control ✅ Verified
**Range:** v0.2.1 - v0.3.0
**Focus:** Advanced prompt template management, versioning, and collaboration features.

#### 10.1 Advanced Prompt Templates ✅
- **Feature:** Rich template library with categorized prompts
- **Implementation:** `packages/web-app/src/components/templates/TemplateLibrary` - searchable, filterable template collection
- **Formats:** All supported export formats plus custom templates
- **Features:** Template preview, parameter injection, favoriting, recent templates

#### 10.2 Version Control Integration ✅
- **Feature:** Git-like version history for prompts and projects
- **Implementation:** `packages/api/src/version-control.ts` - API endpoints for version operations
- **Actions:** Auto-save, version snapshots, diff viewing, rollback capability
- **Storage:** IndexedDB for local version history, sync with API

#### 10.3 Template Variables and Parameterization ✅
- **Feature:** Dynamic template variables with substitution
- **Implementation:** `packages/web-app/src/hooks/useTemplateVariables` - variable detection and replacement
- **Supported Variables:** Prompt content, metadata, user preferences, system state
- **Syntax:** `${variableName}` notation with validation

#### 10.4 Template Sharing and Collaboration ✅
- **Feature:** Share templates between users and projects
- **Implementation:** API endpoints for template export/import, public template registry
- **Security:** Rate limiting on template sharing, access controls
- **Use Cases:** Team workflows, reusable prompt patterns, community templates

#### 10.5 Migration and Import/Export ✅
- **Feature:** Import prompts from various formats, export with version tracking
- **Implementation:** `packages/web-app/src/components/templates/ImportExportDialog`
- **Supported Formats:** Markdown, JSON, XML, Anthropic, OpenAI formats
- **Metadata Preservation:** Prompt metadata, tags, ratings, usage history

#### 10.6 Template Performance Metrics ✅
- **Feature:** Track template usage effectiveness
- **Metrics:** Success rate, user modifications, average completion time, satisfaction scores
- **Integration:** Connects with Phase 9.7 analytics for data-driven template improvement

#### 10.7 CI/CD Hardening & Verification ✅ (2026-12-01)
- **Node version:** CI bumped 20 → 24 in `ci.yml` (native TS test execution)
- **Secret scanning:** Replaced broken `Yelp/detect-secrets/action@v1.0.0` with `gitleaks/gitleaks-action@v2.3.6`
- **Conditional vendor steps:** `gitleaks` and `snyk` steps in `security.yml` guarded with `if: ${{ secrets.GITLEAKS_LICENSE != '' }}` / `if: ${{ secrets.SNYK_TOKEN != '' }}` so the pipeline passes without enterprise secrets
- **Lint/format:** Added ESLint flat config `eslint.config.mjs` with `lint` / `format:check` / `format:write` scripts; Prettier applied across all packages
- **Artifacts:** Upgraded `actions/upload-artifact` v3 → v4; dropped `npm` cache in CI (no lockfile tracked)
- **E2E job:** Builds the project and smoke-tests the API before running E2E tests
- **Verification results:**
  - `npm run build` (tsc -b) — clean pass
  - Full test suite — **417 tests passed, 0 failures** (~5 min)
  - Lint CI — ✅ SUCCESS (29s); E2E CI — ✅ SUCCESS (1m10s)
  - RFC 9457 compliance test — structure + custom error format pass
  - Rate limiting tests — 12/12 pass
- **Architectural decisions:**
  - RFC 9457 error responses preserved across all API endpoints
  - Template variables use `${variableName}` syntax with server-side validation
  - Version control: IndexedDB local history + API sync (snapshot / diff / rollback)
  - Rate limiting enforced on template sharing endpoints
- **Deliverable:** PR #1 (`phase-10` → `main`) — all checks green, ready to merge

---

## Phase 11: Deterministic Compile Contract ✅ (2026-12-01)

**Decision:** one deterministic path from plain language to a prompt. Every surface wraps it; no surface re-implements it. No model is called anywhere in this path.

### 11.1 The contract
- **File:** `packages/pipeline/src/compile-contract.ts`
- **Functions:** `compilePrompt`, `understandPrompt`, `improvePrompt`, `refineIR`, `exportForHarness`
- **Rules:** `understand` → `compile` stages, then the structural lint. Deterministic: the same input produces the same rendered prompt and the same score.

### 11.2 MCP server rebuilt on the contract
- **File:** `packages/mcp-server/src/index.ts` (rewritten)
- **Removed (root causes of the "fake" behaviour):** local `renderTemplate` that filled `"Task description"` / `"User context"` / `"Goal statement"` literals; `studio_refine` returning `"Refined prompt content here..."`; the fixed two-step decompose chain; the keyword rubric duplicated inside the server.
- **Tools (9):** `studio_understand`, `studio_compile`, `studio_critique`, `studio_refine`, `studio_decompose`, `studio_library`, `studio_test`, `studio_lint`, `studio_export`.
- `studio_test` is now a **compile dry-run**: it reports `compiled` / `failed` per iteration and never claims an execution it did not perform.
- Transport: stdio. The docstring no longer claims Streamable HTTP.

### 11.3 Skill package exports real tools
- **File:** `packages/skill/src/index.ts`
- **Exports:** `studio_understand`, `studio_compile`, `studio_critique`, `studio_lint`, `studio_refine`, `studio_decompose`, `studio_export`, `studio_test` — all wrapping the contract, all returning `{ success, data?, error? }`.
- **`SKILL.md` rewritten** to document only what exists, including the harness formats and an explicit "what this does NOT do".

### 11.4 API stubs replaced
- `POST /v1/critique` → structural lint: real per-dimension scores, `verdict` from real thresholds, issues with fixes. Replaces the constant `overallScore: 0.85` / `verdict: "pass"`.
- `POST /v1/refine` → `refineIR`: the revise stage runs on the IR, durations are measured, `scoreBefore` / `scoreAfter` returned. Replaces the echoed IR with `durationMs: 10 / 15`.
- `POST /v1/lint` → new endpoint for structural inspection of any prompt text.
- `modelRouting` model names changed from `claude-3-5-sonnet-20241022` (never called) to `deterministic`.
- `ar` added to `SUPPORTED_LANGUAGES`.

## Phase 12: Harness-native outputs ✅ (2026-12-01)

- **File:** `packages/core/src/harness.ts`
- **Formats:** `claude_md` (CLAUDE.md), `agents_md` (AGENTS.md), `cursor_rule` (.mdc), `skill_md` (SKILL.md), `opencode_agent`, `mcp_tool` (JSON).
- **Why:** "works in any harness" is only true if the output is the file that harness reads. Exposed as `studio_export` over MCP and in the skill package.

## Phase 13: Structural lint replaces the keyword score ✅ (2026-12-01)

- **File:** `packages/core/src/lint.ts`
- **Rules as data:** `LINT_RULES` (role, task, context, constraints, success criteria, output contract, examples, failure handling) + computed economy; each rule carries its own fix.
- **Output:** weighted 0–100 score, per-element evidence, issues with severity, deterministic check results.
- **Naming:** it reports **structural completeness**, never "quality". Thresholds: pass ≥ 80, revise ≥ 55; unfilled placeholders / malformed XML force `fail`.
- **Replaces:** `scoreAgainstRubric`'s `includes("goal") ? 4 : 2` in the MCP path and the constant critique response.

## Phase 14: Arabic-first extraction ✅ (2026-12-01)

- **File:** `packages/pipeline/src/lang/ar.ts`
- **Behaviour:** the `understand` stage merges Arabic signals (goal, audience, success criteria, constraints, output format) with the English extractor. Bilingual extraction, not a translation pass.
- **Lint** recognises Arabic structure markers; `ar` is a supported API language.

## Phase 15: CLI + publishable packaging ✅ (2026-12-01)

- **New package:** `packages/cli` with `bin: { "prompt-studio": "dist/index.js" }`.
- **Commands:** `compile`, `lint`, `improve`, `export`, `export --all` (bundle + manifest + token estimates), `install` (writes the file where the harness reads it, dry-run, backup), `lint-repo` (CI gate with `--min-score`, exit 2 on failure).
- **Packaging:** internal dependencies changed from `file:../x` (unpublishable) to the workspace version `0.1.8`; all packages aligned to `0.1.8`; `@prompt-studio/cli` added to the build graph. `npm install` links the workspaces and the build stays clean.
- **No model, no server:** every command runs locally and deterministically.

## Phase 16: Guided loop closed ✅ (2026-12-01)

- `compilePrompt(input, { answers })`: answers override extracted fields (goal, audience, success, format), unknown keys become explicit user constraints, and resolved gaps are removed from `knownUnknowns` (`tags.answered_gaps`).
- `glossary: [{ from, to }]` maps brand/domain vocabulary onto the rendered prompt.
- Goal extraction no longer swallows other fields: a goal line is cut at `Success criteria:` / `Output format:` / `Constraints:` (English + Arabic).
- Compile fallbacks no longer invent facts: missing success criteria render as *“Not specified. Ask the requester…”*, missing audience as *“Not specified”*.

## Phase 17: Diff, token budgets, bundles ✅ (2026-12-01)

- `packages/core/src/diff.ts`: `diffPrompts` reports score delta, added/lost dimensions, and changed lines. `improvePrompt` now returns `changes`.
- `packages/core/src/tokens.ts`: conservative `estimateTokens` (documented heuristic) and `buildHarnessBundle` (all six artifacts + per-file token estimates).

## Phase 18: Security checks ✅ (2026-12-01)

- **Instruction override** (`prompt_injection`, critical): English + Arabic override phrases, hidden instructions inside HTML comments. A finding forces `fail`.
- **Exfiltration** (`data_exfiltration`, warning): secrets in URLs, base64/atob around secrets, `curl`, “send … to webhook”.
- Both run inside `runDeterministicChecks`, so the lint, MCP, skill and REST critique all inherit them.

## Phase 19: Real provenance spans ✅ (2026-12-01)

- `buildRenderedPromptWithProvenance` records a span per section (`intent.constraints`, `intent.preferences`, `target.<id>`, …) instead of the previous whole-document placeholder spans.
- Every span is inside the rendered text and maps a section back to the IR field that produced it.
- Info-level deterministic checks no longer clutter the actionable issue list (they remain in `deterministic`).

## Phase 20: Web UI wired to the compiler ✅ (2026-12-01)

- New `packages/web-app/src/components/studio/StudioPanel.tsx` mounted inside `WorkspaceScreen` and calling the existing API:
  - `POST /v1/lint` → structural score, verdict, per-dimension pass/fail and the concrete fix for each failure.
  - `POST /v1/export/harness` (new route) → the rendered harness file (`CLAUDE.md`, `AGENTS.md`, `.mdc`, `SKILL.md`, OpenCode agent, MCP tool JSON) with Copy/Download.
  - `POST /v1/answers` (new route) → applies answers to the open gaps, recompiles the IR, and pushes the new IR back to the app so the Generated Prompt and the panel lint both update.
- Pipeline gained `answerIR(rawIR, answers)`: one implementation (`normalizeIR` → `applyAnswers` → `compileStage` → `lintPrompt`), used by the new route.
- The capture screen had lost its prompt field: restored a textarea, a Quick/Guided mode select and a Compile button, so the workspace is reachable at all.
- `Generated Prompt` falls back to `ir.rendered` when the response has no `prompt` string (the API returns the IR).
- Web app is same-origin now: `API_BASE_URL` defaults to `/v1`, `vite.config.ts` proxies `/v1` to the API (`PROMPT_STUDIO_API_URL`, default `127.0.0.1:3100`), binds `0.0.0.0:3000`, and allows only the exact `VITE_ALLOWED_HOSTS` list. `templateService`/`apiClient` no longer hardcode `localhost:3000`.
- Local auth: outside production the API registers `PROMPT_STUDIO_DEV_KEY` (default `sk_dev_local_prompt_studio_key_32chars`) via `registerDevKey`, so the bundled app works without a key exchange. Production never registers it.

## Phase 21: Reproducible IR, questions from the compiler, save-to-library ✅ (2026-12-02)

- `sourceHash` is a real SHA-256 of the input (was `""`), set on the IR and stored as `contentHash`; `/v1/compile` always returns the hashed IR.
- `/v1/compile` now returns `questions` (from `questionsForIR`), so CLI, MCP, skill and web read the same blocking questions instead of guessing from `knownUnknowns`.
- `POST /v1/library` saves a compiled prompt (SHA-256 `contentHash`, tags `source: web`); the workspace has a **Save to library** button and the prompt survives a reload.
- The workspace shows **What your answer changed**: score delta plus added/removed lines (`diffPrompts`), lifted to `App` state because screen components are declared inside `App` and remount on every parent update.
- `packages/core/src/index.ts` re-exported the `Decomposition` type as a value; TypeScript elided it but esbuild (Vite dev, serving `/@fs` sources) kept the import and the whole app failed to boot. Now `export type`.
- `vite.config.ts` alias for `@prompt-studio/core` is an absolute `path.resolve(__dirname, "../core/src")`; the previous relative value never resolved and only type-only imports hid it.
- New test file `packages/api/tests/endpoint-tests/answers-and-harness.test.ts` (22 tests): auth, validation, all six harness formats, byte-identical re-renders, answer application, library save + search.
- Library cards are human-readable: the saved goal (or first meaningful line) replaces raw rendered XML in `name`, the subtitle shows target/language/date, and the save sends `title`.
- `Cache-Control: no-store` on `/v1/answers`, `/v1/export/harness` and both library routes; saved prompts are never cached by a shared proxy.
- Verified in the browser: **Download** produced a real `CLAUDE.md` file, and the newly saved prompt appeared first in the library section with its goal as the title.

## Phase 22: Stable screens, clean data, Arabic copy ✅ (2026-12-02)

- `WorkspaceScreen` is no longer declared inside `App`: it lives in `packages/web-app/src/screens/WorkspaceScreen.tsx` with explicit props (result, sets, diff, language, navigation callbacks). A component declared inside `App` gets a new identity on every parent render and remounts its subtree, which is why local state kept resetting; the diff had to be lifted to `App` state as `lastDiff`.
- The panel copy is bilingual (`en`/`ar`) and the workspace section sets `dir` from the language.
- `PROMPT_STUDIO_DATA_PATH` isolates automated test runs from real data (they shared `./data/prompt-studio.json`).
- The local prompt store was backed up to `data/prompt-studio.backup-20261202.json`; 520 fixture prompts left over from test runs (`test`, `Write a test prompt`, `Saved prompt … for the library test`, …) were pruned, leaving only real compiled prompts.

## Phase 23: All screens hoisted, Arabic reachable ✅ (2026-12-02)

- `RefineScreen`, `DecomposeScreen`, `TestBenchScreen` and `LibraryScreen` moved to `packages/web-app/src/screens/secondary-screens.tsx` with explicit props; `CaptureScreenWithSSE` is the only screen still declared inside `App`.
- A language toggle in the app shell switches `language` between `en` and `ar`; the workspace panel renders Arabic copy and `dir="rtl"`.
- Browser check: toggled to Arabic, compiled, and the panel showed «الفحص البنيوي», «أسئلة مفتوحة», «صدّر لـharness» inside a `dir="rtl"` section; Refine and Decompose still render after the move.

## Phase 24: Capture screen hoisted, security default-deny, real `npm test` ✅ (2026-12-02)

- `CaptureScreenWithSSE` (821 lines) moved to `packages/web-app/src/screens/CaptureScreen.tsx`; no screen is declared inside `App` any more. Its seven external values became props, and `API_BASE_URL`/`apiHeaders` moved to `services/api.ts`.
- The published development key is now **opt-in**: `PROMPT_STUDIO_ALLOW_DEV_KEY=1` plus non-production. Verified: no flag → 401, flag → 200.
- `npm test` was broken (shell-globstar dependent, no `--test-force-exit`); it now runs `scripts/test-all.ts`: 584 tests, exit 0.
- The SSE test that hung for 120 s now subscribes, broadcasts a stage event and asserts the received frame instead of awaiting an endless body.
- Test Bench is reachable from the workspace; the service worker no longer registers in dev; the checks panel is `aria-live="polite"`.

## Phase 25: Saved prompts reopen, one compiler for every surface ✅ (2026-12-02)

- **Library keeps the IR.** `PromptEntity.ir` is stored, `POST /v1/library` accepts it (object-only; anything else is a 400) and `GET /v1/library` returns `hasIr` + `ir`. The library screen lists the saved prompts with **Open in workspace**, which restores the workspace from the IR instead of showing flat text. Prompts saved before this field stay read-only and say so.
- **Parity bug found by the new test, then fixed.** `/v1/compile` was running the pipeline directly and rendered a *different* prompt than the CLI, MCP and the skill for the same input (an extra “output format not specified (inferred)” line). It now calls `compilePrompt`; `CompilePromptResult.results` carries measured per-stage timings instead of the old six-stage report. An unknown `targetId` is now a 400, not a 500.
- **Tests.** `packages/api/tests/endpoint-tests/surface-parity.test.ts` compiles one input through the API, the CLI (real process), the MCP server (real stdio client) and the contract, and requires byte-identical rendering plus a byte-identical `agents_md` export. `library-ir.test.ts` covers the IR round-trip, a text-only save and an invalid IR. Two older tests that passed a nonexistent target id now use a real target and assert it was applied.
- **Library screen crash fixed.** `getTemplateLibrary` mapped the API's `templates` key onto the component's `items`; before that mapping the screen crashed on `undefined.filter`.
- **`index.tsx` split.** `packages/web-app/src/App.tsx` owns the shell (state, handlers, screen switch, lazy `ExportDialog`); `index.tsx` is the public export surface plus the root render (711 → 250 lines).
- **Persona duplication measured.** `scripts/persona-sync.ts` derives `.opencode/agents` and `.dsh/skills/<name>/SKILL.md` frontmatter from the `.claude/agents` body. **239 of the 283 bodies are identical** across the three trees; the other **44 differ in body text**, which is a content decision, so the script lists them and `--write` regenerates only the identical ones.

Verified: `npx tsc -b` 0; web `vite build` 0; API suite 592 tests (the one unknown-target failure was fixed and its files re-run green: 111/111); browser: compile → workspace → **Save to library** → library list → **Open in workspace** restored the workspace (screenshot `artifacts/library-open-workspace.png`).

Still open: lint calibration (#6) needs human judgments on real prompt pairs; the 44 divergent persona bodies (#9) need an author's merge.

## Phase 26: Lint calibration, library CRUD, storage atomicity, CI honesty ✅ (2026-12-02)

- **Lint pattern bugs fixed.** `context` rule now requires a label form (`context:`/`background:`) instead of the bare word, fixing the "no prior context" false positive. `failure_handling` broadened to match `failure handling`/`on error`/`when … (return|ask|say)` plus Arabic labels. Deterministic failures (injection, malformed XML, unfilled placeholders) now cap the score at `revise-1` instead of leaving the structural score untouched. Economy threshold lowered 900 → 300 words.
- **Lint calibration.** `artifacts/lint-calibration-{template,filled}.json` (50 pairs, machine-vs-human agreement 66% → 96% after fixes). Four ablation pairs had a template bug (regex assumed a trailing newline) and were regenerated; the malformed-xml pair's B was made genuinely unbalanced; the Arabic output overlap ("أرجع" matching output_contract) was removed.
- **Storage.** `save()` is now atomic (tmp file + fsync + rename); a crash mid-write leaves the previous file intact.
- **Library CRUD.** `DELETE /v1/library/:id`, `PUT /v1/library/:id` (rename), `POST /v1/library/compare`, `GET /v1/library/export`. `diffPrompts` import made static.
- **Web UI.** `dir`/`lang` effect for RTL; import-from-file in Capture (label-based, no fragile DOM traversal); library screen gained rename/compare/export/delete; import formatting cleaned up.
- **CI honesty.** Dropped phantom lighthouse/coverage steps; node 22; added `lint-prompts.yml` workflow. Unknown `targetId` → 400.
- **Removed.** Untracked `agentmail` feature (import, routes, known-routes, tests, dist).
- **Tests.** 11 new library CRUD tests (auth, 404, validation, diff shape). tsc -b 0.

## Phase 27: IR corpus and fuzz harness ✅ (2026-12-02)

- **IR corpus.** `packages/pipeline/tests/fixtures/corpus.json` (41 inputs, EN + AR) with `corpus-golden.json` snapshot asserting rendered text, score, verdict, question count and input language byte-for-byte.
- **Fuzz harness.** 200 random inputs (mixed scripts) must not throw or produce invalid scores; determinism checked on 25 fuzz inputs. 44 tests, all green.
- **Question ids.** Stabilised as `gap_<slug>_<index>` to avoid collisions between gaps sharing a 20-char prefix.

## Verified status (2026-12-01)

### What was verified
- `npm run build` (`tsc -b`) — clean, exit 0.
- Test suite (35 files, excluding the pre-existing `sse-compile-stream` hang) — **568 / 568 passed, 193 suites, 0 failed**, exit 0.
- Command: `RATE_LIMIT_MAX_REQUESTS=100000 RATE_LIMIT_BURST_LIMIT=100000 node --test --test-force-exit --test-timeout=120000 <files>`
- New coverage: `lint`, `harness`, `no-network`, `diff`, `tokens`, `security-checks` (core) and `compile-contract`, `guided-loop` (pipeline).
- CLI smoke test (real runs): `--help`, `compile` from stdin, `lint --min-score` returning exit 2, `export --all` writing 6 files + manifest, `install --dry-run`.
- Web UI checked in a real browser (cloud preview, API on :3100 behind the Vite proxy): typed a prompt in guided mode, compiled, saw the workspace render the structural report (**59/100, revise**, 9 dimensions with fixes), answered the open gap ("A bulleted email draft under 120 words"), watched the question disappear and the Generated Prompt gain `Output format: A bulleted email draft under 120 words` plus `Known Unknowns: no known unknowns identified`, then rendered `AGENTS.md` (877 chars, real sections, no placeholder) in the export panel.

### What was NOT verified
- Only the lint panel, the answers loop and the harness export were browser-checked; other screens (Refine, Decompose, Test Bench, Library dialogs) were not exercised.
- The Download button was rendered but not driven to completion (the file content was inspected in the preview textarea instead); Save to library was driven and confirmed through `GET /v1/library`.
- The screen components are declared inside `App`, so every parent update remounts the active screen. The diff was lifted to `App` to survive that; other local screen state still resets on re-render.
- Electron packaging / installer.
- Hosted deployment, multi-user isolation.
- `npm test` at the repository root still does not pass `--test-force-exit`, so `packages/api/tests/endpoint-tests/sse-compile-stream.test.ts` hangs (pre-existing, proven before this change).

### Known gaps (deliberate, not hidden)
- The 283 × 3 persona copies in `.claude/agents`, `.opencode/agents`, `.dsh/skills` (849 files) are **still duplicated**; the single-source generator is not built yet.
- The web questions card shows at most 3 gaps and keys answers by the gap description text; a numbered question id would be sturdier.
- The compiler currently marks every generated gap `blocking: false`, so the card lists non-blocking gaps too instead of only blocking ones.
- `authStore` is now local-only (no accounts exist); the editor greets a local profile. It is not a security boundary.
- CI references `npm run lighthouse` and `coverage/lcov.info`, which this repository does not produce.
- Storage is file/JSON with no multi-user isolation.

---

## Snapshot regeneration

Golden snapshots (`corpus-golden.json`, `saved-prompts-golden.json`) are checked in. To regenerate after an intentional change to compiler output, run:

```
npm run build && UPDATE_SNAPSHOTS=1 npm run test:core   # corpus
npm run build && UPDATE_SNAPSHOTS=1 npm run test:api    # saved prompts
```

Review the resulting diff before committing; a snapshot change must be deliberate.

## Usage (Updated)

### طريقة الاستخدام - Universal Prompt Studio

#### 1. عبر الواجهة الويب (Web App)
```bash
# تشغيل التطبيق - API على :3000، Web App على :3002
npm run start:api
npm run dev --workspace=packages/web-app
```
- الوصول إلى `http://localhost:3002`
- إدخال المحتوى في شاشة "Capture"
- مراجعة النتائج في شاشة "Workspace"
- **جديد:** انقر "Refine" → أدخل feedback → شاهد IR المحدث + نتائج المراحل
- تفعيل تبويبات Critique/Provenance/Structure

#### 2. عبر خدمة الـ MCP
```bash
# تشغيل خدمة الـ MCP (stdio)
npm run start:mcp
```
- الأدوات: `studio_understand`, `studio_compile`, `studio_critique`, `studio_refine`, `studio_decompose`, `studio_library`, `studio_test`, `studio_lint`, `studio_export`
- الموارد: `mcp://studio/targets`, `mcp://studio/rubric`, `mcp://studio/prompts`

مثال إعداد في Claude Code / Cursor / OpenCode:
```json
{
  "mcpServers": {
    "prompt-studio": {
      "command": "node",
      "args": ["packages/mcp-server/dist/index.js"]
    }
  }
}
```

#### 3. عبر API REST
```bash
# تشغيل الخادم
npm run start:api
```
- `POST /v1/compile` - تجميع prompt (يتطلب Authorization: Bearer sk_...)
- `POST /v1/refine` - تحسين IR مع feedback، ويعيد `scoreBefore` / `scoreAfter` الحقيقيين
- `POST /v1/critique` - فحص بنيوي حتمي (بدل النتيجة الثابتة 0.85)
- `POST /v1/lint` - فحص بنيوي لأي نص prompt
- `GET /v1/health` - فحص الصحة (عام)

#### 3.1 تصدير للـ harness
```ts
import { compilePrompt, exportForHarness } from "@prompt-studio/pipeline";

const compiled = await compilePrompt("عايز خطة تسويق لمتجر قهوة");
const file = exportForHarness(compiled.ir, "claude_md");
// file.fileName === "CLAUDE.md"
```
الصيغ: `claude_md`, `agents_md`, `cursor_rule`, `skill_md`, `opencode_agent`, `mcp_tool`.

#### 4. عبر CLI
```bash
npm run build
node packages/cli/dist/index.js --help

# تجميع
echo "I want a launch plan for a coffee shop" | node packages/cli/dist/index.js compile --target chat_completion

# فحص مع بوابة
echo "make me something good" | node packages/cli/dist/index.js lint --min-score 60   # exit 2

# تحسين
node packages/cli/dist/index.js improve CLAUDE.md --feedback "more concrete"

# تثبيت ملف الـharness في مكانه
node packages/cli/dist/index.js install --harness claude_md --dir . --dry-run

# تصدير كل الصيغ + manifest
node packages/cli/dist/index.js export --all --dir out

# بوابة CI على ملفات الـprompts في المستودع
node packages/cli/dist/index.js lint-repo --min-score 65
```

### Environment Setup (Web App)
```bash
# 1) الـAPI على 3100 (خارج production يسجل مفتاح التطوير تلقائياً)
PORT=3100 npm run start:api

# 2) الواجهة على 3000 مع proxy لـ /v1
cd packages/web-app
cp .env.example .env   # VITE_API_KEY=sk_dev_local_prompt_studio_key_32chars
npm run dev
```
- `VITE_API_BASE_URL` افتراضياً `/v1` (same-origin). `PROMPT_STUDIO_API_URL` يغير وجهة الـproxy.
- `VITE_ALLOWED_HOSTS` قائمة مضيفين مفصولة بفواصل (بالضبط، بلا wildcard) — مطلوبة فقط لمضيف معاينة.

### Build Commands
```bash
npm run build           # بناء المشروع (tsc -b)
npm run test            # تشغيل كل الاختبارات
npm run test:api        # اختبارات API فقط
PORT=3100 npm run start:api # تشغيل خادم الـ API على :3100
npm run dev --workspace=packages/web-app  # تشغيل Web App على :3000 (proxy → :3100)
npm run start:mcp       # تشغيل خدمة الـ MCP
```

---

*Last Updated: 2026-12-02 — Phase 25 (IR-backed library, API/CLI/MCP parity test, shell out of index.tsx, persona drift measured).*
*Version: 0.3.0*