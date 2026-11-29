# Prompt Studio - Implementation Plan: Phase 3 (Web App)

> Continuation of IMPLEMENTATION_PLAN.md

---

## 🌐 PHASE 3: WEB APPLICATION (3 weeks)

### WP-3.1: Frontend Foundation & Architecture
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ui-designer` |
| **Duration** | 4 days |
| **Dependencies** | WP-0.1, WP-0.2, DEC-007, DEC-008, DEC-009, DEC-022, DEC-023 |
| **Deliverables** | |
| | `packages/web/src/app/` - App shell, routing, providers |
| | `packages/web/src/app/layout.tsx` - Root layout with providers |
| | `packages/web/src/app/providers.tsx` - Query, Auth, Theme, I18n providers |
| | `packages/web/src/lib/` - Utilities, hooks, constants |
| | `packages/web/src/lib/api-client.ts` - Typed API client (REST + SSE) |
| | `packages/web/src/lib/mcp-client.ts` - MCP client for local tools |
| | `packages/web/src/components/ui/` - Base UI components (Button, Input, Card, etc.) |
| | `packages/web/src/styles/` - Global styles, Tailwind config, CSS variables |
| | `packages/web/src/i18n/` - i18n config, routing, dictionaries |
| | `packages/web/src/i18n/dict/en.json` - English dictionary |
| | `packages/web/src/i18n/dict/ar.json` - Arabic dictionary |
| | `packages/web/tailwind.config.ts` - Tailwind with RTL support |
| | `packages/web/__tests__/foundation.test.tsx` |
| **Tech Decisions** (resolve DECs) |
| | Framework: Next.js 15 (App Router) / React 19 / TypeScript 5 |
| | Styling: Tailwind CSS v4 + Tailwind CSS RTL plugin |
| | State: TanStack Query v5 (server) + Zustand (client) |
| | i18n: next-intl (App Router compatible) |
| | Arabic font: Noto Sans Arabic (variable, self-hosted) |
| | Forms: React Hook Form + Zod resolvers |
| | SSE: Native EventSource + custom hook |
| **Acceptance Criteria** | |
| | ✅ App builds and runs: `pnpm dev` |
| | ✅ Routing works: `/en/...`, `/ar/...` with locale prefix |
| | ✅ RTL layout flips correctly for Arabic |
| | ✅ Theme switching (light/dark) persists |
| | ✅ API client types match backend contracts |
| | ✅ Base components accessible (WCAG 2.1 AA) |
| | ✅ Storybook/visual regression configured |

---

### WP-3.2: Capture Screen (Quick + Guided Modes)
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ux-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-3.1, WP-2.2 (MCP tools) |
| **Deliverables** | |
| | `packages/web/src/app/(capture)/page.tsx` - Capture screen |
| | `packages/web/src/components/capture/IntentInput.tsx` - Main input area |
| | `packages/web/src/components/capture/ModeSelector.tsx` - Quick/Guided toggle |
| | `packages/web/src/components/capture/ContextUploader.tsx` - File upload |
| | `packages/web/src/components/capture/QuickMode.tsx` - Single-page form |
| | `packages/web/src/components/capture/GuidedMode/` - Multi-step wizard |
| | `packages/web/src/components/capture/GuidedMode/Stepper.tsx` |
| | `packages/web/src/components/capture/GuidedMode/steps/` - 5 step components |
| | `packages/web/src/hooks/useCapture.ts` - Capture logic |
| | `packages/web/src/hooks/useMcpTools.ts` - MCP tool integration |
| | `packages/web/__tests__/capture.test.tsx` |
| **Quick Mode** |
| | Single page: Intent textarea + Target checkboxes + Context files |
| | "Generate" → calls MCP `analyze_intent` → `plan_targets` → `compile_prompts` |
| | Streaming results via SSE |
| | Result: tabs per target, copy/download buttons |
| **Guided Mode** |
| | Stepper: 1. Intent → 2. Premise Review → 3. Gap Resolution → 4. Target Config → 5. Compile |
| | Step 2: Shows PremiseAudit, user confirms/edits assumptions |
| | Step 3: Interactive GapResolution (from MCP `resolve_gaps`) |
| | Step 4: Target selection, rubric weights, model tier per target |
| | Step 5: Streaming compilation + critique |
| | Navigation: Back/Next, progress saved to localStorage |
| **Acceptance Criteria** | |
| | ✅ Quick mode: intent → prompts in < 30s |
| | ✅ Guided mode: all 5 steps functional, state persisted |
| | ✅ Streaming updates: shows stage progress in real-time |
| | ✅ File upload: drag-drop, multiple, progress, validation |
| | ✅ Copy/download: markdown, JSON, copy to clipboard |
| | ✅ Accessible: keyboard nav, screen reader labels, focus management |
| | ✅ RTL: all layouts mirror correctly in Arabic |

---

### WP-3.3: Workspace Screen (Iterative Refinement)
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ux-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-3.2 |
| **Deliverables** | |
| | `packages/web/src/app/(workspace)/[sessionId]/page.tsx` |
| | `packages/web/src/components/workspace/WorkspaceLayout.tsx` |
| | `packages/web/src/components/workspace/PromptEditor.tsx` - Monaco/CodeMirror |
| | `packages/web/src/components/workspace/CritiquePanel.tsx` |
| | `packages/web/src/components/workspace/RefinementControls.tsx` |
| | `packages/web/src/components/workspace/TargetTabs.tsx` |
| | `packages/web/src/components/workspace/ProvenanceTimeline.tsx` |
| | `packages/web/src/hooks/useWorkspace.ts` |
| | `packages/web/src/hooks/useSSE.ts` - SSE connection management |
| | `packages/web/__tests__/workspace.test.tsx` |
| **Features** |
| | **Split view**: Editor (left) + Critique/Controls (right) |
| | **Editor**: Syntax highlighting for prompt templates, variable highlighting |
| | **CritiquePanel**: Dimension scores, pass/fail, evidence, LLM reasoning |
| | **RefinementControls**: "Auto-refine" (1 click), "Manual edit", "Re-run critique" |
| | **TargetTabs**: Switch between compiled prompts per target |
| | **ProvenanceTimeline**: Visual trace of all stages, expandable details |
| | **SSE**: Live updates during refinement cycles |
| | **Versioning**: Each refinement cycle creates version, diff view |
| **Acceptance Criteria** | |
| | ✅ Editor loads prompt, supports editing, shows variables |
| | ✅ Critique panel displays all 10 dimensions with evidence |
| | ✅ Auto-refine triggers MCP `critique_refine`, streams results |
| | ✅ Manual edit: user changes → re-run critique button |
| | ✅ Version history: list, diff, restore |
| | ✅ Provenance timeline: click stage → see input/output/hash/tokens |
| | ✅ Responsive: works on tablet (≥ 768px), desktop |

---

### WP-3.4: Library Screen (History + Search + Restore)
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ui-designer` |
| **Duration** | 3 days |
| **Dependencies** | WP-3.1, WP-0.8 (API) |
| **Deliverables** | |
| | `packages/web/src/app/(library)/page.tsx` |
| | `packages/web/src/components/library/SessionList.tsx` |
| | `packages/web/src/components/library/SessionCard.tsx` |
| | `packages/web/src/components/library/SearchFilter.tsx` |
| | `packages/web/src/components/library/SessionDetail.tsx` |
| | `packages/web/src/hooks/useLibrary.ts` |
| | `packages/web/__tests__/library.test.tsx` |
| **Features** |
| | **List**: Paginated, sortable (date, score, target), filterable |
| | **Search**: Full-text on intent, tags, target, score range |
| | **Filters**: Date range, targets, score range, mode (quick/guided) |
| | **SessionCard**: Intent preview, targets, score, date, actions |
| | **Actions**: View, Restore (opens in Workspace), Duplicate, Delete, Export |
| | **Detail Modal**: Full prompt, critique, provenance, metadata |
| | **Bulk operations**: Select multiple → export, delete |
| **Acceptance Criteria** | |
| | ✅ Loads 100+ sessions without performance issues |
| | ✅ Search returns results in < 200ms (debounced) |
| | ✅ Filters combine correctly (AND logic) |
| | ✅ Restore opens Workspace with full history |
| | ✅ Export: single session or bulk → markdown/JSON/ZIP |
| | ✅ Keyboard navigation throughout |

---

### WP-3.5: Settings Screen (Models, Targets, Rubric, Keys)
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ui-designer` |
| **Duration** | 3 days |
| **Dependencies** | WP-3.1, WP-0.3, WP-0.4 |
| **Deliverables** | |
| | `packages/web/src/app/(settings)/page.tsx` |
| | `packages/web/src/components/settings/ModelConfig.tsx` |
| | `packages/web/src/components/settings/TargetConfig.tsx` |
| | `packages/web/src/components/settings/RubricConfig.tsx` |
| | `packages/web/src/components/settings/APIKeys.tsx` |
| | `packages/web/src/components/settings/Preferences.tsx` |
| | `packages/web/src/hooks/useSettings.ts` |
| | `packages/web/__tests__/settings.test.tsx` |
| **Sections** |
| | **Models**: API keys (encrypted client-side), default tiers, custom endpoints |
| | **Targets**: Enable/disable, customize rubric weights, context budgets |
| | **Rubric**: View dimensions, adjust weights, set pass threshold |
| | **API Keys**: Create/revoke, scopes, rate limits, usage stats |
| | **Preferences**: Language, theme, default mode, auto-save, telemetry |
| **Security** |
| | API keys: never sent to server in plaintext, encrypted with user password |
| | Client-side encryption via Web Crypto API |
| | Server only stores hashed key prefixes for identification |
| **Acceptance Criteria** | |
| | ✅ Model config: add Anthropic/OpenAI keys, test connection |
| | ✅ Target config: weights sum to 1.0 validation |
| | ✅ Rubric config: weights persist, affect new sessions |
| | ✅ API keys: create/list/revoke, scoped permissions |
| | ✅ Preferences: persist across sessions, sync via API |
| | ✅ All forms validated, accessible, RTL-compatible |

---

### WP-3.6: Streaming, RTL, Accessibility Polish
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ux-architect` + `testing-accessibility-auditor` |
| **Duration** | 3 days |
| **Dependencies** | WP-3.2, WP-3.3, WP-3.4, WP-3.5 |
| **Deliverables** | |
| | `packages/web/src/lib/streaming/` - SSE utilities, reconnection |
| | `packages/web/src/components/ui/StreamingText.tsx` |
| | `packages/web/src/components/ui/StreamingProgress.tsx` |
| | `packages/web/src/styles/rtl.css` - RTL-specific fixes |
| | `packages/web/src/styles/accessibility.css` - Focus, skip links, SR-only |
| | `packages/web/__tests__/accessibility.test.tsx` - axe-core tests |
| | `packages/web/__tests__/rtl.test.tsx` - RTL layout tests |
| | `packages/web/__tests__/streaming.test.tsx` |
| **Streaming Enhancements** |
| | Auto-reconnect on disconnect (exponential backoff) |
| | Message buffering during reconnect |
| | Progress stages: understanding → premise → gaps → targets → compile → critique |
| | Cancel button: aborts server-side pipeline |
| **RTL Polish** |
| | Mirror: navigation, sidebar, tooltips, modals, dropdowns |
| | Icons: directional icons flip (chevrons, arrows) |
| | Numbers: Arabic-Indic digits option |
| | Calendar: Hijri date picker option |
| **Accessibility (WCAG 2.1 AA)** |
| | Semantic HTML, heading hierarchy, landmarks |
| | Focus visible, focus trap in modals, skip to main |
| | Color contrast: 4.5:1 normal, 3:1 large |
| | ARIA labels on icon buttons, live regions for streaming |
| | Reduced motion support |
| | Screen reader tested: NVDA, VoiceOver |
| **Acceptance Criteria** | |
| | ✅ Streaming: reconnects automatically, no message loss |
| | ✅ RTL: zero layout breaks in Arabic mode |
| | ✅ axe-core: 0 violations, 0 incomplete |
| | ✅ Keyboard: all features operable without mouse |
| | ✅ Screen reader: all content announced correctly |
| | ✅ Reduced motion: animations disabled when requested |

---

### WP-3.7: English + Arabic Localization
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ui-designer` + `engineering-i18n-engineer` |
| **Duration** | 2 days |
| **Dependencies** | WP-3.1, WP-3.6 |
| **Deliverables** | |
| | `packages/web/src/i18n/dict/en.json` - Complete (all UI strings) |
| | `packages/web/src/i18n/dict/ar.json` - Complete Arabic translation |
| | `packages/web/src/i18n/plurals.ts` - Plural rules for EN/AR |
| | `packages/web/src/components/LanguageSwitcher.tsx` |
| | `packages/web/__tests__/i18n.test.tsx` |
| **Translation Coverage** |
| | All user-facing strings: labels, buttons, messages, errors, help text |
| | Arabic: Formal Modern Standard Arabic (MSA) |
| | Technical terms: keep English in parentheses where standard |
| | Date/number formatting: locale-aware via Intl |
| **Acceptance Criteria** | |
| | ✅ 100% of UI strings translated |
| | ✅ No hardcoded strings in components |
| | ✅ Language switcher: instant switch, no reload |
| | ✅ URL updates: `/en/...` ↔ `/ar/...` |
| | ✅ RTL + Arabic font applied automatically |
| | ✅ Pluralization correct for both languages |

---

## 📦 PHASE 3 SUMMARY

| Work Package | Owner | Days | Dependencies |
|--------------|-------|------|--------------|
| WP-3.1 Frontend Foundation | frontend-dev + ui-designer | 4 | WP-0.1, 0.2, DECs |
| WP-3.2 Capture Screen | frontend-dev + ux-architect | 4 | WP-3.1, WP-2.2 |
| WP-3.3 Workspace Screen | frontend-dev + ux-architect | 4 | WP-3.2 |
| WP-3.4 Library Screen | frontend-dev + ui-designer | 3 | WP-3.1, WP-0.8 |
| WP-3.5 Settings Screen | frontend-dev + ui-designer | 3 | WP-3.1, WP-0.3, 0.4 |
| WP-3.6 Streaming/RTL/A11y | frontend-dev + ux-arch + a11y-auditor | 3 | WP-3.2-3.5 |
| WP-3.7 EN/AR Localization | frontend-dev + ui-designer + i18n-engineer | 2 | WP-3.1, 3.6 |
| **TOTAL** | | **23 days ≈ 4.5 weeks** | |

> **Note**: Roadmap says 3 weeks. With 2 frontend engineers + 1 designer parallelizing (Foundation → Capture/Workspace parallel → Library/Settings parallel → Polish), achievable in ~3 calendar weeks. Critical path: Foundation → Capture → Workspace = 12 days minimum.

---