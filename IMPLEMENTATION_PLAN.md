# Prompt Studio - Detailed Implementation Plan

> **Source**: 12-section Blueprint (Vision, PRD, Architecture, MCP, Skills, API, UX/UI, Database, Roadmap, MVP, Future, Master Prompt)
> **Total Duration**: ~17 weeks | **Team**: 8-10 specialist agents
> **Monorepo**: `packages/{core,gateway,storage,api,web,mcp,skill,cli,eval}`

---

## 📋 DECISIONS TEMPLATE (Track All Unspecified Choices)

| ID | Decision | Options | Owner | Status | Rationale / Notes |
|----|----------|---------|-------|--------|-------------------|
| DEC-001 | Monorepo tooling | Turborepo / Nx / pnpm workspaces | devops-automator | ⬜ Pending | |
| DEC-002 | Database (local dev) | SQLite / PostgreSQL / Supabase local | database-optimizer | ⬜ Pending | |
| DEC-003 | Database (production) | PostgreSQL / PlanetScale / Neon / Supabase | database-optimizer | ⬜ Pending | |
| DEC-004 | ORM | Prisma / Drizzle / Kysely / raw SQL | database-optimizer | ⬜ Pending | |
| DEC-005 | API framework | Hono / Fastify / Express / tRPC | api-platform-engineer | ⬜ Pending | |
| DEC-006 | Auth provider | Clerk / Auth.js / Supabase Auth / custom JWT | backend-architect | ⬜ Pending | |
| DEC-007 | Frontend framework | React + Vite / Next.js / Remix / Astro | frontend-developer | ⬜ Pending | |
| DEC-008 | Styling | Tailwind CSS / CSS Modules / Styled Components / UnoCSS | frontend-developer | ⬜ Pending | |
| DEC-009 | State management | TanStack Query + Zustand / Redux Toolkit / Jotai | frontend-developer | ⬜ Pending | |
| DEC-010 | Real-time / SSE | Native SSE / Socket.io / PartyKit / Ably | backend-architect | ⬜ Pending | |
| DEC-011 | Message queue | BullMQ / Redis Streams / Inngest / temporal.io | backend-architect | ⬜ Pending | |
| DEC-012 | Observability | OpenTelemetry + Grafana / Datadog / Honeycomb | devops-automator | ⬜ Pending | |
| DEC-013 | Secret management | 1Password CLI / Doppler / Infisical / Vault | devops-automator | ⬜ Pending | |
| DEC-014 | CI/CD | GitHub Actions / GitLab CI / CircleCI | devops-automator | ⬜ Pending | |
| DEC-015 | Deployment target | Railway / Render / Fly.io / AWS ECS / Cloudflare Workers | devops-automator | ⬜ Pending | |
| DEC-016 | Model Gateway: Tier routing rules | Cost-based / Latency-based / Quality-based / Hybrid | backend-architect | ⬜ Pending | |
| DEC-017 | Redaction patterns (PII) | Regex / Presidio / Microsoft Presidio / custom | security-secrets-credential-engineer | ⬜ Pending | |
| DEC-018 | Golden set format | JSONL / YAML / SQLite / Parquet | eval-agent | ⬜ Pending | |
| DEC-019 | Rubric scoring: deterministic vs LLM split | 60/40 / 70/30 / 50/50 per dimension | engineering-ai-engineer | ⬜ Pending | |
| DEC-020 | MCP transport priority | stdio first / HTTP first / both equal | mcp-builder | ⬜ Pending | |
| DEC-021 | Skill packaging format | npm package / Git submodule / local folder / custom registry | skill-creator | ⬜ Pending | |
| DEC-022 | i18n library | next-intl / i18next / lingui / custom | frontend-developer | ⬜ Pending | |
| DEC-023 | Arabic RTL font | Noto Sans Arabic / IBM Plex Sans Arabic / custom | design-ui-designer | ⬜ Pending | |
| DEC-024 | Test bench consent flow | OAuth / API key / Signed URL / Email magic link | backend-architect | ⬜ Pending | |
| DEC-025 | Rate limiting algorithm | Token bucket / Sliding window / Fixed window | api-platform-engineer | ⬜ Pending | |

> **Process**: Each DEC-* must be resolved before dependent work package starts. Update status to ✅ Resolved with chosen option and date.

---

## 🏗️ PHASE 0: FOUNDATIONS (2 weeks)

### WP-0.1: Monorepo Scaffold & Tooling
| Field | Value |
|-------|-------|
| **Owner** | `devops-automator` |
| **Duration** | 3 days |
| **Dependencies** | DEC-001, DEC-014 |
| **Deliverables** | |
| | `packages/core/package.json` - Shared types, IR schemas, utilities |
| | `packages/gateway/package.json` - Model Gateway service |
| | `packages/storage/package.json` - Database layer, repositories |
| | `packages/api/package.json` - REST + SSE API server |
| | `packages/web/package.json` - Frontend application |
| | `packages/mcp/package.json` - MCP server |
| | `packages/skill/package.json` - Skill package template + tooling |
| | `packages/cli/package.json` - CLI entry point |
| | `packages/eval/package.json` - Evaluation harness |
| | `turbo.json` / `nx.json` - Build pipeline config |
| | `pnpm-workspace.yaml` - Workspace config |
| | `.github/workflows/ci.yml` - CI pipeline skeleton |
| | `docs/architecture/monorepo.md` - Architecture decision record |
| **Acceptance Criteria** | |
| | ✅ `pnpm install` works cleanly |
| | ✅ `pnpm build` builds all packages in correct order |
| | ✅ `pnpm test` runs unit tests across packages |
| | ✅ `pnpm lint` passes with zero warnings |
| | ✅ TypeScript project references configured correctly |
| | ✅ CI runs on PR: typecheck, lint, test, build |

---

### WP-0.2: IR Schema v1 (TypeScript + Zod)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-software-architect` + `backend-architect` |
| **Duration** | 3 days |
| **Dependencies** | WP-0.1 |
| **Deliverables** | |
| | `packages/core/src/ir/ir-schema.ts` - Complete IR TypeScript interfaces |
| | `packages/core/src/ir/ir-schema.zod.ts` - Zod validation schemas |
| | `packages/core/src/ir/ir-types.ts` - Branded types, enums, constants |
| | `packages/core/src/ir/ir-factories.ts` - Factory functions for test data |
| | `packages/core/src/ir/ir-serializers.ts` - JSON/YAML/Markdown serializers |
| | `packages/core/src/ir/__tests__/ir-schema.test.ts` - Schema validation tests |
| | `packages/core/src/ir/__tests__/ir-roundtrip.test.ts` - Serialize/deserialize tests |
| | `docs/spec/ir-schema-v1.md` - Human-readable schema documentation |
| **IR Structure** (per blueprint §3 Pipeline Stages) |
| | `IntentLedger` - canonical intent, constraints, success criteria, provenance |
| | `PremiseAudit` - assumptions, risks, evidence, confidence scores |
| | `GapPlan` - gaps[], each: {id, question, type: blocking\|defaultable, resolution} |
| | `TargetPlan` - targets[], each: {id, spec, rubricWeights, modelTier, contextBudget} |
| | `CompiledPrompts` - targets[], each: {system, user, metadata, tokensEstimated} |
| | `CritiqueReport` - dimensions[], overallScore, passThreshold, evidence |
| | `RefinementCycle` - cycleNumber, changes, newScore, converged |
| | `ProvenanceRecord` - stage, inputHash, outputHash, modelUsed, tokens, latency, timestamp |
| **Acceptance Criteria** | |
| | ✅ All 8 IR types compile without errors |
| | ✅ Zod schemas validate valid IR and reject invalid |
| | ✅ Round-trip serialization preserves all data |
| | ✅ Factory functions generate valid test fixtures |
| | ✅ Documentation matches code exactly |

---

### WP-0.3: Target Definitions (5 MVP Targets as Versioned Data)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `backend-architect` |
| **Duration** | 2 days |
| **Dependencies** | WP-0.2 |
| **Deliverables** | |
| | `packages/core/src/targets/target-definitions.ts` - Target registry |
| | `packages/core/src/targets/v1/` - Versioned target specs |
| | `packages/core/src/targets/v1/claude-code.target.json` |
| | `packages/core/src/targets/v1/cursor.target.json` |
| | `packages/core/src/targets/v1/github-copilot.target.json` |
| | `packages/core/src/targets/v1/generic-llm.target.json` |
| | `packages/core/src/targets/v1/structured-output.target.json` |
| | `packages/core/src/targets/target-loader.ts` - Dynamic loader with versioning |
| | `packages/core/src/targets/__tests__/targets.test.ts` - Validation tests |
| **Target Spec Schema** |
| | `id`, `name`, `version`, `description` |
| | `systemPromptTemplate` - Handlebars/Mustache template |
| | `userPromptTemplate` - Handlebars/Mustache template |
| | `rubricWeights` - 10 dimensions, sum = 1.0 |
| | `modelTier` - `premium` \| `standard` \| `fast` |
| | `contextBudgetTokens` - Max tokens for compiled prompt |
| | `outputFormat` - `markdown` \| `json` \| `xml` \| `yaml` |
| | `specialInstructions` - Target-specific guidance |
| **Acceptance Criteria** | |
| | ✅ All 5 targets load and validate against schema |
| | ✅ Versioning works: `target-loader.get('claude-code', 'v1')` |
| | ✅ Rubric weights sum to 1.0 for each target |
| | ✅ Templates render without errors with sample IR |
| | ✅ Context budgets align with target platform limits |

---

### WP-0.4: Rubric v1 (10 Dimensions as Versioned Data)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `engineering-ai-engineer` |
| **Duration** | 2 days |
| **Dependencies** | WP-0.2 |
| **Deliverables** | |
| | `packages/core/src/rubric/rubric-definition.ts` - Rubric registry |
| | `packages/core/src/rubric/v1/rubric.json` - 10 dimensions |
| | `packages/core/src/rubric/rubric-engine.ts` - Scoring engine |
| | `packages/core/src/rubric/deterministic-checks.ts` - Automated checks |
| | `packages/core/src/rubric/llm-judge-prompts.ts` - LLM judge prompts per dimension |
| | `packages/core/src/rubric/__tests__/rubric.test.ts` - Scoring tests |
| **10 Dimensions** (per blueprint §3 Critique Stage) |
| | 1. `instruction_clarity` - Deterministic: readability, imperative mood |
| | 2. `constraint_coverage` - Deterministic: all MUST/SHALL covered |
| | 3. `context_completeness` - LLM: sufficient context for task |
| | 4. `example_quality` - LLM: examples are relevant, diverse, correct |
| | 5. `structure_adherence` - Deterministic: follows target template |
| | 6. `tone_consistency` - LLM: consistent voice, audience-appropriate |
| | 7. `edge_case_handling` - LLM: addresses failure modes |
| | 8. `token_efficiency` - Deterministic: within budget, no waste |
| | 9. `security_safety` - LLM: no injection, PII, harmful patterns |
| | 10. `maintainability` - LLM: modular, documented, versionable |
| **Acceptance Criteria** | |
| | ✅ All 10 dimensions defined with weight, type (deterministic/LLM), threshold |
| | ✅ Deterministic checks return pass/fail with evidence |
| | ✅ LLM judge prompts produce consistent scores (test with 3 runs) |
| | ✅ Aggregate scoring: weighted sum, pass/fail at configurable threshold |
| | ✅ Versioned: `rubric-engine.score(ir, 'v1')` |

---

### WP-0.5: Model Gateway (Anthropic Adapter + Tier Routing)
| Field | Value |
|-------|-------|
| **Owner** | `backend-architect` + `engineering-ai-engineer` |
| **Duration** | 4 days |
| **Dependencies** | WP-0.1, DEC-005, DEC-013, DEC-016, DEC-017 |
| **Deliverables** | |
| | `packages/gateway/src/adapters/anthropic.adapter.ts` - Anthropic SDK wrapper |
| | `packages/gateway/src/adapters/adapter.interface.ts` - Provider interface |
| | `packages/gateway/src/routing/tier-router.ts` - Tier selection logic |
| | `packages/gateway/src/routing/routing-rules.ts` - Configurable rules |
| | `packages/gateway/src/retry/retry-policy.ts` - Exponential backoff, jitter |
| | `packages/gateway/src/accounting/token-accountant.ts` - Usage tracking |
| | `packages/gateway/src/redaction/pii-redactor.ts` - PII redaction (DEC-017) |
| | `packages/gateway/src/gateway.ts` - Main Gateway class |
| | `packages/gateway/src/__tests__/gateway.test.ts` - Integration tests |
| | `packages/gateway/src/__tests__/redaction.test.ts` - Redaction tests |
| **Adapter Interface** |
| | `complete(request: CompletionRequest): Promise<CompletionResponse>` |
| | `stream(request: CompletionRequest): AsyncIterable<Chunk>` |
| | `countTokens(text: string): Promise<number>` |
| | `listModels(): Promise<ModelInfo[]>` |
| **Tier Routing** (DEC-016) |
| | `premium` → claude-opus-4, gpt-4o |
| | `standard` → claude-sonnet-4, gpt-4o-mini |
| | `fast` → claude-haiku-3.5, gpt-4o-nano |
| **Redaction** (DEC-017) |
| | Email, phone, SSN, credit card, API keys, JWTs, addresses |
| | Configurable patterns + Presidio integration option |
| **Acceptance Criteria** | |
| | ✅ Anthropic adapter works: completion, streaming, token counting |
| | ✅ Tier routing selects correct model based on rules |
| | ✅ Retries: max 3, exponential backoff (1s, 2s, 4s) + jitter |
| | ✅ Token accounting: per-request, per-session, per-user aggregates |
| | ✅ Redaction: detects and masks all PII patterns in test corpus |
| | ✅ Gateway exports clean interface for pipeline stages |

---

### WP-0.6: Pipeline Skeleton (Stage Contracts + Validation)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-software-architect` + `backend-architect` |
| **Duration** | 3 days |
| **Dependencies** | WP-0.2, WP-0.5 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stage.interface.ts` - Stage contract |
| | `packages/core/src/pipeline/pipeline.ts` - Pipeline orchestrator |
| | `packages/core/src/pipeline/stages/` - 7 stage implementations (stubs) |
| | `packages/core/src/pipeline/stages/01-understanding.stage.ts` |
| | `packages/core/src/pipeline/stages/02-premise-audit.stage.ts` |
| | `packages/core/src/pipeline/stages/03-gap-resolution.stage.ts` |
| | `packages/core/src/pipeline/stages/04-target-planning.stage.ts` |
| | `packages/core/src/pipeline/stages/05-compilation.stage.ts` |
| | `packages/core/src/pipeline/stages/06-critique.stage.ts` |
| | `packages/core/src/pipeline/stages/07-refinement.stage.ts` |
| | `packages/core/src/pipeline/validation.ts` - Input/output validation |
| | `packages/core/src/pipeline/provenance.ts` - Provenance tracking |
| | `packages/core/src/pipeline/__tests__/pipeline.test.ts` - Contract tests |
| **Stage Contract** |
| | `interface Stage<In, Out> { name: string; execute(input: In, ctx: Context): Promise<Out>; validateInput(input: In): ValidationResult; validateOutput(output: Out): ValidationResult; }` |
| | `Context` carries: `sessionId`, `userId`, `modelGateway`, `provenanceRecorder`, `config` |
| **Acceptance Criteria** | |
| | ✅ All 7 stages implement Stage interface |
| | ✅ Pipeline executes stages in order, passes IR between stages |
| | ✅ Input/output validation uses Zod schemas from WP-0.2 |
| | ✅ Provenance recorded at each stage: inputHash, outputHash, model, tokens, latency |
| | ✅ Error handling: stage failure stops pipeline, returns structured error |
| | ✅ Configurable: skip stages, max refinement cycles, timeout per stage |

---

### WP-0.7: Golden Evaluation Set (60+ Intents)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `eval-agent` |
| **Duration** | 3 days |
| **Dependencies** | WP-0.2, WP-0.4, DEC-018 |
| **Deliverables** | |
| | `packages/eval/src/golden-set/v1/golden-set.jsonl` - 60+ test cases |
| | `packages/eval/src/golden-set/golden-set-loader.ts` - Loader with filtering |
| | `packages/eval/src/golden-set/categories.ts` - Category definitions |
| | `packages/eval/src/golden-set/__tests__/golden-set.test.ts` - Validation |
| | `docs/eval/golden-set-v1.md` - Documentation with examples |
| **Categories** (per blueprint §9) |
| | `code_generation` (15) - Functions, classes, APIs, databases |
| | `creative_writing` (10) - Stories, marketing, scripts |
| | `analysis_reasoning` (10) - Research, comparison, decision |
| | `data_transformation` (8) - ETL, parsing, formatting |
| | `agentic_workflows` (8) - Multi-step, tool use, planning |
| | `multilingual` (5) - EN/AR, translation, localization |
| | `edge_cases` (4) - Ambiguity, contradiction, safety |
| **Test Case Schema** |
| | `id`, `category`, `intent`, `expectedIr` (optional), `expectedTargets[]`, `minScore`, `tags[]` |
| **Acceptance Criteria** | |
| | ✅ 60+ cases covering all 7 categories |
| | ✅ Each case has unique ID, clear intent, measurable criteria |
| | ✅ Loader supports filtering by category, tag, target |
| | ✅ Cases versioned: `golden-set-loader.load('v1')` |
| | ✅ Documentation explains scoring methodology |

---

### WP-0.8: CI Pipeline (Schema Validity, Deterministic Checks, Rubric Thresholds)
| Field | Value |
|-------|-------|
| **Owner** | `devops-automator` + `engineering-ai-engineer` |
| **Duration** | 2 days |
| **Dependencies** | WP-0.1, WP-0.2, WP-0.4, WP-0.7, DEC-014 |
| **Deliverables** | |
| | `.github/workflows/ci.yml` - Complete CI pipeline |
| | `.github/workflows/nightly-eval.yml` - Nightly evaluation run |
| | `packages/eval/src/ci/ci-runner.ts` - CI evaluation logic |
| | `packages/eval/src/ci/thresholds.ts` - Configurable thresholds |
| | `packages/eval/src/ci/__tests__/ci-runner.test.ts` |
| **CI Stages** |
| | 1. `typecheck` - `pnpm tsc --noEmit` all packages |
| | 2. `lint` - `pnpm lint` (ESLint + Prettier) |
| | 3. `test:unit` - `pnpm test` (Vitest/Jest) |
| | 4. `test:schema` - Validate all IR, targets, rubric against Zod |
| | 5. `test:deterministic` - Run deterministic rubric checks on golden set |
| | 6. `test:rubric` - Full rubric evaluation (sample 10 cases), check thresholds |
| | 7. `build` - `pnpm build` all packages |
| **Thresholds** (configurable) |
| | `minOverallScore: 0.75` |
| | `minDeterministicPassRate: 0.90` |
| | `maxTokenBudgetOverrun: 0.10` |
| | `maxLatencyP95: 30000ms` |
| **Acceptance Criteria** | |
| | ✅ CI passes on clean main branch |
| | ✅ Fails on schema validation errors |
| | ✅ Fails if deterministic checks drop below threshold |
| | ✅ Nightly run evaluates full golden set, posts summary to GitHub |
| | ✅ Artifacts: test reports, coverage, evaluation results |

---

## 📦 PHASE 0 SUMMARY

| Work Package | Owner | Days | Dependencies |
|--------------|-------|------|--------------|
| WP-0.1 Monorepo Scaffold | devops-automator | 3 | DEC-001, DEC-014 |
| WP-0.2 IR Schema v1 | software-architect + backend-architect | 3 | WP-0.1 |
| WP-0.3 Target Definitions | prompt-engineer + backend-architect | 2 | WP-0.2 |
| WP-0.4 Rubric v1 | prompt-engineer + ai-engineer | 2 | WP-0.2 |
| WP-0.5 Model Gateway | backend-architect + ai-engineer | 4 | WP-0.1, DEC-005,013,016,017 |
| WP-0.6 Pipeline Skeleton | software-architect + backend-architect | 3 | WP-0.2, WP-0.5 |
| WP-0.7 Golden Evaluation Set | prompt-engineer + eval-agent | 3 | WP-0.2, WP-0.4, DEC-018 |
| WP-0.8 CI Pipeline | devops-automator + ai-engineer | 2 | WP-0.1,0.2,0.4,0.7, DEC-014 |
| **TOTAL** | | **22 days ≈ 4.5 weeks** | |

> **Note**: Phase 0 estimated at 2 weeks in roadmap but detailed breakdown shows ~4.5 weeks. Recommend: run WP-0.3/0.4/0.7 in parallel, WP-0.5/0.6 in parallel. With 3 engineers, achievable in 2 calendar weeks.

---