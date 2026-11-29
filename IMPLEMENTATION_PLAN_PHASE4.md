# Prompt Studio - Implementation Plan: Phase 4-6 (Library+Projects, Decomposition, Public API)

> Continuation of IMPLEMENTATION_PLAN.md

---

## 📚 PHASE 4: LIBRARY + PROJECTS (2 weeks)

### WP-4.1: Version History & Restore
| Field | Value |
|-------|-------|
| **Owner** | `backend-architect` + `frontend-developer` |
| **Duration** | 3 days |
| **Dependencies** | WP-0.8 (API), WP-3.4 (Library UI) |
| **Deliverables** | |
| | `packages/api/src/routes/sessions/[id]/versions.ts` |
| | `packages/storage/src/repositories/version-repository.ts` |
| | `packages/core/src/types/version.ts` - Version types |
| | `packages/web/src/components/library/VersionHistory.tsx` |
| | `packages/web/src/components/library/VersionDiff.tsx` |
| | `packages/web/src/hooks/useVersions.ts` |
| | `packages/api/src/__tests__/versions.test.ts` |
| **Backend** |
| | `GET /v1/sessions/:id/versions` - List versions |
| | `GET /v1/sessions/:id/versions/:versionId` - Get version |
| | `POST /v1/sessions/:id/versions/:versionId/restore` - Restore |
| | `GET /v1/sessions/:id/versions/:v1/:v2/diff` - Diff |
| | Storage: each refinement cycle + manual save = version |
| | Diff: unified diff for prompts, JSON diff for IR |
| **Frontend** |
| | VersionHistory: sidebar in SessionDetail, chronologic |
| | VersionDiff: split view, inline changes, restore button |
| | Auto-save creates "checkpoint" versions |
| **Acceptance Criteria** | |
| | ✅ Every pipeline run + manual save creates version |
| | ✅ List shows: version number, timestamp, score, author |
| | ✅ Diff highlights: added/removed/modified |
| | ✅ Restore creates new session with full history |
| | ✅ Performance: 50 versions load in < 500ms |

---

### WP-4.2: Projects (Grouping + Multi-Session)
| Field | Value |
|-------|-------|
| **Owner** | `backend-architect` + `frontend-developer` + `design-ux-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-4.1, WP-0.8 (DB schema) |
| **Deliverables** | |
| | `packages/api/src/routes/projects.ts` |
| | `packages/storage/src/repositories/project-repository.ts` |
| | `packages/core/src/types/project.ts` - Project types |
| | `packages/web/src/app/(library)/projects/page.tsx` |
| | `packages/web/src/components/projects/ProjectList.tsx` |
| | `packages/web/src/components/projects/ProjectDetail.tsx` |
| | `packages/web/src/components/projects/ProjectSettings.tsx` |
| | `packages/web/src/hooks/useProjects.ts` |
| | `packages/api/src/__tests__/projects.test.ts` |
| **Backend** |
| | `POST /v1/projects` - Create project |
| | `GET /v1/projects` - List (paginated, filterable) |
| | `GET /v1/projects/:id` - Detail with sessions |
| | `PATCH /v1/projects/:id` - Update metadata |
| | `POST /v1/projects/:id/sessions` - Add session to project |
| | `DELETE /v1/projects/:id/sessions/:sessionId` - Remove |
| | Project: name, description, tags, defaultTargets, defaultRubric, styleProfile |
| **Frontend** |
| | Projects list: grid/view, create modal, search/filter |
| | Project detail: sessions tab, settings tab, analytics tab |
| | Drag-drop sessions between projects |
| | Project-level default targets/rubric override global |
| **Acceptance Criteria** | |
| | ✅ CRUD projects works via API and UI |
| | ✅ Sessions assignable to multiple projects |
| | ✅ Project defaults apply to new sessions in project |
| | ✅ Analytics: session count, avg score, target coverage |
| | ✅ Bulk operations: export project, duplicate, archive |

---

### WP-4.3: Export (Markdown, JSON, OpenTimelineIO, Portable Bundle)
| Field | Value |
|-------|-------|
| **Owner** | `backend-architect` + `engineering-technical-writer` |
| **Duration** | 3 days |
| **Dependencies** | WP-4.1, WP-0.2 (IR serializers) |
| **Deliverables** | |
| | `packages/api/src/routes/export.ts` |
| | `packages/core/src/export/export-engine.ts` |
| | `packages/core/src/export/formats/` - Formatters |
| | `packages/core/src/export/formats/markdown.formatter.ts` |
| | `packages/core/src/export/formats/json.formatter.ts` |
| | `packages/core/src/export/formats/otio.formatter.ts` |
| | `packages/core/src/export/formats/bundle.formatter.ts` |
| | `packages/web/src/components/library/ExportModal.tsx` |
| | `packages/api/src/__tests__/export.test.ts` |
| **Formats** |
| | **Markdown**: Human-readable, per-target prompts, critique summary |
| | **JSON**: Full IR + prompts + critique + provenance |
| | **OpenTimelineIO**: For video prompt workflows (editable timeline) |
| | **Portable Bundle**: ZIP with JSON + markdown + assets + manifest.json |
| **API** |
| | `POST /v1/export` - Body: { sessionIds[], format, options } |
| | Returns: file download or presigned URL |
| | Options: includeProvenance, includeCritique, includeIR |
| **Acceptance Criteria** | |
| | ✅ All 4 formats generate valid output |
| | ✅ Markdown: renders correctly in GitHub/VS Code |
| | ✅ JSON: round-trips through IR validation |
| | ✅ OTIO: opens in OpenTimelineIO tools |
| | ✅ Bundle: self-contained, includes manifest with metadata |
| | ✅ Bulk export: multiple sessions → single ZIP |

---

### WP-4.4: Style Profile Learning (From User Edits)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-ai-engineer` + `backend-architect` |
| **Duration** | 3 days |
| **Dependencies** | WP-4.2, WP-1.8 (provenance) |
| **Deliverables** | |
| | `packages/core/src/style/style-profile.ts` - Profile types |
| | `packages/core/src/style/style-learner.ts` - Learning engine |
| | `packages/core/src/style/style-applier.ts` - Application |
| | `packages/storage/src/repositories/style-profile-repository.ts` |
| | `packages/api/src/routes/style-profile.ts` |
| | `packages/web/src/components/settings/StyleProfile.tsx` |
| | `packages/api/src/__tests__/style-profile.test.ts` |
| **Learning Signals** (from provenance + manual edits) |
| | Preferred: sentence length, vocabulary level, formality |
| | Structure: section ordering, heading style, list vs paragraph |
| | Examples: quantity, diversity, format (code vs pseudocode) |
| | Constraints: explicit vs implicit, negative vs positive |
| | Tone: authoritative, collaborative, instructional, conversational |
| **Profile Structure** |
| | `userId`, `projectId?`, `weights`, `patterns`, `examples`, `updatedAt` |
| | Weights per rubric dimension (learned from accepted refinements) |
| | Patterns: regex/style rules extracted from edits |
| | Examples: few-shot templates user consistently uses |
| **Application** |
| | During Compilation: inject learned patterns into templates |
| | During Critique: adjust dimension weights per profile |
| | During Refinement: prefer user's accepted edit patterns |
| **Acceptance Criteria** | |
| | ✅ Profile builds from ≥ 10 sessions |
| | ✅ Applied prompts score higher on user's custom rubric |
| | ✅ User can view, edit, reset profile |
| | ✅ Project-level profiles override global |
| | ✅ Privacy: profile data never leaves user's workspace |

---

## 🧩 PHASE 5: DECOMPOSITION + TEST BENCH (3 weeks)

### WP-5.1: Chain/Agent Specs with Contracts
| Field | Value |
|-------|-------|
| **Owner** | `engineering-multi-agent-systems-architect` + `engineering-prompt-engineer` |
| **Duration** | 5 days |
| **Dependencies** | WP-0.2 (IR), WP-1.1-1.7 (pipeline) |
| **Deliverables** | |
| | `packages/core/src/decomposition/chain-spec.ts` - Chain types |
| | `packages/core/src/decomposition/agent-spec.ts` - Agent types |
| | `packages/core/src/decomposition/contract-registry.ts` |
| | `packages/core/src/decomposition/decomposer.ts` - Decomposition engine |
| | `packages/core/src/decomposition/prompts/decompose.prompt.ts` |
| | `packages/core/src/decomposition/__tests__/decomposition.test.ts` |
| | `docs/spec/chains-agents.md` - Specification |
| **Chain Spec** |
| | `id`, `name`, `description`, `steps[]` |
| | `steps`: {id, agentRef, inputMap, outputMap, conditions} |
| | `inputMap`/`outputMap`: IR field mappings |
| | `conditions`: when to skip/route |
| **Agent Spec** |
| | `id`, `name`, `role`, `modelTier`, `systemPrompt`, `tools[]` |
| | `inputSchema`, `outputSchema` (Zod) |
| | `config`: temperature, maxTokens, retryPolicy |
| | `contract`: preconditions, postconditions, invariants |
| **Decomposition** |
| | Input: Complex intent + TargetPlan |
| | Output: ChainSpec + AgentSpecs |
| | LLM-driven: "Break this into specialized agents..." |
| | Validation: contracts compose, no cycles, all inputs satisfied |
| **Acceptance Criteria** | |
| | ✅ Decomposes golden set complex cases into valid chains |
| | ✅ Contracts: all pre/post conditions checkable |
| | ✅ Generated agents have valid specs (Zod validates) |
| | ✅ Chain executes: output of step N = input of step N+1 |
| | ✅ Human eval: decomposition makes sense ≥ 4/5 |

---

### WP-5.2: Test Bench Infrastructure (Consent + Harness)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-ai-engineer` + `backend-architect` + `security-secrets-credential-engineer` |
| **Duration** | 5 days |
| **Dependencies** | WP-5.1, DEC-024 |
| **Deliverables** | |
| | `packages/eval/src/testbench/test-bench.ts` - Main harness |
| | `packages/eval/src/testbench/consent-manager.ts` |
| | `packages/eval/src/testbench/execution-engine.ts` |
| | `packages/eval/src/testbench/result-collector.ts` |
| | `packages/eval/src/testbench/safety/sandbox.ts` |
| | `packages/eval/src/testbench/safety/policy.ts` |
| | `packages/api/src/routes/testbench.ts` |
| | `packages/web/src/app/(testbench)/page.tsx` |
| | `packages/eval/src/__tests__/testbench.test.ts` |
| **Consent Flow** (DEC-024) |
| | 1. User creates test case: prompt + expected behavior |
| | 2. System generates consent request: what will be tested, data access |
| | 3. User approves: signed consent token (JWT, 24h expiry) |
| | 4. Test runs with token, scoped permissions |
| | 5. Results stored, user can revoke anytime |
| **Execution Engine** |
| | Runs chain/agent specs against target models |
| | Sandboxed: no network, no filesystem, resource limits |
| | Metrics: latency, tokens, cost, correctness, safety |
| | Parallel execution with configurable concurrency |
| **Safety Policy** |
| | No external API calls without explicit consent |
| | No code execution (unless WASM sandbox) |
| | PII detection on inputs/outputs |
| | Cost limits per test run |
| **Acceptance Criteria** | |
| | ✅ Consent flow: request → approve → token → execute |
| | ✅ Token expires, cannot be reused after revoke |
| | ✅ Sandbox blocks unauthorized operations |
| | ✅ Executes 10+ agents in parallel safely |
| | ✅ Results: structured, queryable, exportable |
| | ✅ UI: create test, grant consent, view results |

---

### WP-5.3: Test Bench UI + Integration
| Field | Value |
|-------|-------|
| **Owner** | `frontend-developer` + `design-ux-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-5.2, WP-3.1 |
| **Deliverables** | |
| | `packages/web/src/app/(testbench)/page.tsx` |
| | `packages/web/src/components/testbench/TestCaseBuilder.tsx` |
| | `packages/web/src/components/testbench/ConsentDialog.tsx` |
| | `packages/web/src/components/testbench/ExecutionView.tsx` |
| | `packages/web/src/components/testbench/ResultsDashboard.tsx` |
| | `packages/web/src/hooks/useTestBench.ts` |
| | `packages/web/__tests__/testbench.test.tsx` |
| **UI Features** |
| | **TestCaseBuilder**: Visual chain editor, agent config, assertions |
| | **ConsentDialog**: Clear scope, data usage, expiry, approve/deny |
| | **ExecutionView**: Live progress, per-agent logs, streaming metrics |
| | **ResultsDashboard**: Pass/fail, latency distribution, cost, diffs |
| | **History**: Past runs, compare runs, regression detection |
| **Acceptance Criteria** | |
| | ✅ Builder: create valid chain/agent specs visually |
| | ✅ Consent: clear, granular, revocable |
| | ✅ Execution: real-time updates, cancel supported |
| | ✅ Results: actionable insights, exportable |
| | ✅ Integrated in main nav, accessible |

---

### WP-5.4: Evaluation Automation (CI + Regression)
| Field | Value |
|-------|-------|
| **Owner** | `devops-automator` + `engineering-ai-engineer` |
| **Duration** | 3 days |
| **Dependencies** | WP-5.2, WP-0.8 |
| **Deliverables** | |
| | `.github/workflows/testbench.yml` |
| | `packages/eval/src/ci/testbench-runner.ts` |
| | `packages/eval/src/ci/regression-detector.ts` |
| | `packages/eval/src/ci/notification.ts` |
| **Automation** |
| | Nightly: run golden set through test bench |
| | PR: run affected test cases (changed specs) |
| | Regression: compare metrics vs baseline (latency, cost, score) |
| | Alert: Slack/GitHub Issue on regression > 10% |
| **Acceptance Criteria** | |
| | ✅ Nightly runs complete in < 60 min |
| | ✅ PR runs complete in < 10 min |
| | ✅ Regression detection: 0 false positives on stable |
| | ✅ Notifications actionable with links to results |

---

## 🌍 PHASE 6: PUBLIC API (2 weeks)

### WP-6.1: API Core (REST + SSE + Auth + Rate Limits)
| Field | Value |
|-------|-------|
| **Owner** | `api-platform-engineer` + `backend-architect` + `engineering-identity-access-engineer` |
| **Duration** | 5 days |
| **Dependencies** | WP-0.1, WP-0.5, WP-0.6, WP-0.8, DEC-005, DEC-006, DEC-010, DEC-011, DEC-025 |
| **Deliverables** | |
| | `packages/api/src/app.ts` - App factory |
| | `packages/api/src/middleware/` - Auth, rate-limit, logging, error |
| | `packages/api/src/middleware/auth.ts` - JWT validation, API key |
| | `packages/api/src/middleware/rate-limit.ts` - Token bucket (DEC-025) |
| | `packages/api/src/middleware/sse.ts` - SSE connection handling |
| | `packages/api/src/routes/` - All route modules |
| | `packages/api/src/routes/v1/` - Versioned routes |
| | `packages/api/src/routes/v1/sessions.ts` |
| | `packages/api/src/routes/v1/projects.ts` |
| | `packages/api/src/routes/v1/export.ts` |
| | `packages/api/src/routes/v1/testbench.ts` |
| | `packages/api/src/routes/v1/style-profile.ts` |
| | `packages/api/src/__tests__/api.test.ts` |
| **Auth** |
| | JWT (Clerk/Auth.js) for users |
| | API Keys (hashed) for server-to-server |
| | Scopes: `sessions:read`, `sessions:write`, `projects:read`, `testbench:run` |
| **Rate Limiting** (DEC-025) |
| | Token bucket: 100 req/min default, configurable per tier |
| | Headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` |
| | SSE connections counted separately |
| **SSE** |
| | `GET /v1/sessions/:id/stream` - Pipeline progress |
| | `GET /v1/testbench/:id/stream` - Test execution |
| | Heartbeat every 15s, auto-reconnect client-side |
| **Acceptance Criteria** | |
| | ✅ All routes return correct status codes, schemas |
| | ✅ Auth: JWT and API key both work |
| | ✅ Rate limit: enforced, headers correct, 429 with Retry-After |
| | ✅ SSE: streams events, reconnects, heartbeats |
| | ✅ OpenAPI spec generated and valid |

---

### WP-6.2: API Documentation + SDK
| Field | Value |
|-------|-------|
| **Owner** | `engineering-technical-writer` + `engineering-developer-tooling-engineer` |
| **Duration** | 3 days |
| **Dependencies** | WP-6.1 |
| **Deliverables** | |
| | `packages/api/docs/openapi.yaml` - Generated from code |
| | `packages/api/docs/scalar/` - Scalar/Redocly reference docs |
| | `packages/api/docs/guides/` - Getting started, auth, streaming |
| | `packages/api/sdk/typescript/` - TypeScript SDK |
| | `packages/api/sdk/python/` - Python SDK |
| | `packages/api/sdk/__tests__/sdk.test.ts` |
| | `docs/api/README.md` |
| **SDK Features** |
| | Type-safe: generated from OpenAPI |
| | Methods: `createSession`, `getSession`, `streamSession`, `runTestBench` |
| | Retry logic, error types, pagination helpers |
| | Tree-shakeable, zero dependencies (fetch) |
| **Acceptance Criteria** | |
| | ✅ OpenAPI spec: complete, valid, examples |
| | ✅ Reference docs: interactive, searchable |
| | ✅ TypeScript SDK: compiles, types match API |
| | ✅ Python SDK: installs, works in example script |
| | ✅ Guides: copy-paste runnable examples |

---

### WP-6.3: API Gateway + Deployment Config
| Field | Value |
|-------|-------|
| **Owner** | `devops-automator` + `api-platform-engineer` |
| **Duration** | 2 days |
| **Dependencies** | WP-6.1, DEC-012, DEC-013, DEC-015 |
| **Deliverables** | |
| | `packages/api/Dockerfile` |
| | `packages/api/docker-compose.yml` |
| | `packages/api/.github/workflows/deploy.yml` |
| | `infrastructure/` - Terraform/CloudFormation |
| | `infrastructure/api-gateway.tf` |
| | `infrastructure/monitoring.tf` |
| | `infrastructure/secrets.tf` |
| **Deployment** |
| | Container: Node.js 22 Alpine, non-root user |
| | Health check: `/health` (DB, Redis, Model Gateway) |
| | Env: `DATABASE_URL`, `REDIS_URL`, `ANTHROPIC_API_KEY`, `JWT_SECRET` |
| | Scaling: HPA based on CPU + custom queue depth |
| **Observability** (DEC-012) |
| | OpenTelemetry: traces, metrics, logs |
| | Dashboards: latency, error rate, queue depth, token usage |
| | Alerts: p99 > 30s, error rate > 1%, queue > 100 |
| **Acceptance Criteria** | |
| | ✅ Docker image builds, runs locally |
| | ✅ Deploy script provisions infrastructure |
| | ✅ Health check passes |
| | ✅ Scaling works under load |
| | ✅ Dashboards show real data |
| | ✅ Alerts fire on injected failures |

---

## 📦 PHASE 4-6 SUMMARY

| Phase | Work Package | Owner | Days |
|-------|--------------|-------|------|
| **4** | WP-4.1 Version History | backend-arch + frontend-dev | 3 |
| **4** | WP-4.2 Projects | backend-arch + frontend-dev + ux-arch | 4 |
| **4** | WP-4.3 Export | backend-arch + tech-writer | 3 |
| **4** | WP-4.4 Style Profile | ai-engineer + backend-arch | 3 |
| **5** | WP-5.1 Chain/Agent Specs | multi-agent-arch + prompt-engineer | 5 |
| **5** | WP-5.2 Test Bench Core | ai-engineer + backend-arch + security | 5 |
| **5** | WP-5.3 Test Bench UI | frontend-dev + ux-arch | 4 |
| **5** | WP-5.4 Eval Automation | devops-automator + ai-engineer | 3 |
| **6** | WP-6.1 API Core | api-platform-eng + backend-arch + identity-eng | 5 |
| **6** | WP-6.2 API Docs + SDK | tech-writer + dev-tooling-eng | 3 |
| **6** | WP-6.3 Gateway + Deploy | devops-automator + api-platform-eng | 2 |
| **TOTAL** | | | **43 days ≈ 8.5 weeks** |

> **Roadmap Alignment**: Phase 4 (2 weeks), Phase 5 (3 weeks), Phase 6 (2 weeks) = 7 weeks roadmap.
> Detailed breakdown shows ~8.5 weeks. With team of 6-8, parallelizing within phases, achievable in ~7 calendar weeks.

---

## 🎯 OVERALL TIMELINE

| Phase | Weeks (Roadmap) | Weeks (Detailed) | Critical Path |
|-------|-----------------|------------------|---------------|
| 0: Foundations | 2 | 2-3* | Monorepo → IR → Gateway → Pipeline |
| 1: Core Quality | 3 | 3-4 | Understanding → Premise → Gap → Target → Compile → Critique → Refine |
| 2: MCP + Skill | 2 | 2-3 | Server → Tools → Skill → Dogfood |
| 3: Web App | 3 | 3-4 | Foundation → Capture → Workspace → Polish |
| 4: Library + Projects | 2 | 2-3 | Versions → Projects → Export → Style |
| 5: Decomposition + Test Bench | 3 | 3-4 | Specs → Bench → UI → Automation |
| 6: Public API | 2 | 2-3 | Core → Docs → Deploy |
| **TOTAL** | **17** | **17-21** | |

*With parallelization and 8-10 engineers

---

## 👥 TEAM COMPOSITION RECOMMENDATION

| Role | Count | Phases |
|------|-------|--------|
| `devops-automator` | 1 | 0, 3, 4, 5, 6 |
| `backend-architect` | 2 | 0, 1, 2, 4, 5, 6 |
| `engineering-prompt-engineer` | 2 | 0, 1, 2, 5 |
| `engineering-ai-engineer` | 1 | 0, 1, 4, 5 |
| `mcp-builder` | 1 | 2 |
| `skill-creator` | 1 | 2 |
| `frontend-developer` | 2 | 3, 4, 5 |
| `design-ui-designer` | 1 | 3, 4 |
| `design-ux-architect` | 1 | 3, 4, 5 |
| `api-platform-engineer` | 1 | 6 |
| `engineering-technical-writer` | 1 | 4, 6 |
| `engineering-identity-access-engineer` | 1 | 6 |
| `testing-accessibility-auditor` | 0.5 | 3 |
| `engineering-i18n-engineer` | 0.5 | 3 |
| `security-secrets-credential-engineer` | 0.5 | 5 |
| **Total** | **~15** | |

> **Note**: Many roles are part-time per phase. Core team of 8-10 can cover with multi-skilled engineers.