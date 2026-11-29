# Prompt Studio - Implementation Plan: Phase 1 (Core Quality)

> Continuation of IMPLEMENTATION_PLAN.md

---

## 🎯 PHASE 1: CORE QUALITY PIPELINE (3 weeks)

### WP-1.1: Understanding Stage — Intent Ledger Production
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `backend-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-0.2, WP-0.5, WP-0.6 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stages/01-understanding.stage.ts` - Full implementation |
| | `packages/core/src/pipeline/stages/understanding/intent-analyzer.ts` - LLM-based analysis |
| | `packages/core/src/pipeline/stages/understanding/constraint-extractor.ts` - Deterministic extraction |
| | `packages/core/src/pipeline/stages/understanding/success-criteria-generator.ts` |
| | `packages/core/src/pipeline/stages/understanding/prompts/analyze-intent.prompt.ts` |
| | `packages/core/src/pipeline/stages/understanding/__tests__/understanding.stage.test.ts` |
| | `packages/core/src/pipeline/stages/understanding/__tests__/fixtures/` - Test fixtures |
| **Function** |
| | Input: Raw user intent (string) + optional context files |
| | Output: `IntentLedger` { canonicalIntent, constraints[], successCriteria[], provenance } |
| | **Steps**: |
| | 1. Normalize input (trim, encoding, language detection) |
| | 2. LLM call: Analyze intent → canonical form, implicit constraints, domain |
| | 3. Deterministic: Extract explicit constraints (MUST/SHALL/NOT) via regex + NLP |
| | 4. Generate measurable success criteria from intent + constraints |
| | 5. Record provenance: modelUsed, tokens, latency, inputHash, outputHash |
| **Prompt Strategy** |
| | Use `standard` tier model (DEC-016) |
| | System prompt: "You are an expert requirements analyst..." |
| | Few-shot examples from golden set (WP-0.7) |
| | Structured output: JSON schema matching IntentLedger |
| **Acceptance Criteria** | |
| | ✅ Produces valid IntentLedger for all golden set cases |
| | ✅ Canonical intent preserves user meaning (human eval ≥ 4/5) |
| | ✅ Constraints: ≥ 90% recall on explicit MUST/SHALL statements |
| | ✅ Success criteria: specific, measurable, testable |
| | ✅ Provenance recorded completely |
| | ✅ Latency < 10s for typical intent (< 500 words) |

---

### WP-1.2: Premise Audit Stage
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `engineering-ai-engineer` |
| **Duration** | 3 days |
| **Dependencies** | WP-1.1 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stages/02-premise-audit.stage.ts` |
| | `packages/core/src/pipeline/stages/premise-audit/assumption-identifier.ts` |
| | `packages/core/src/pipeline/stages/premise-audit/risk-assessor.ts` |
| | `packages/core/src/pipeline/stages/premise-audit/evidence-gatherer.ts` |
| | `packages/core/src/pipeline/stages/premise-audit/prompts/audit-premises.prompt.ts` |
| | `packages/core/src/pipeline/stages/premise-audit/__tests__/premise-audit.stage.test.ts` |
| **Function** |
| | Input: `IntentLedger` |
| | Output: `PremiseAudit` { assumptions[], risks[], evidence[], confidenceScores } |
| | **Steps**: |
| | 1. Identify implicit assumptions in canonical intent + constraints |
| | 2. Classify each: `domain_knowledge`, `technical_feasibility`, `resource_availability`, `user_context` |
| | 3. Assess risk: `high`/`medium`/`low` based on impact × uncertainty |
| | 4. Gather evidence: known facts, documentation references, best practices |
| | 5. Assign confidence score (0-1) per assumption |
| | 6. Flag `high_risk_unverified` assumptions for Gap Resolution |
| **Prompt Strategy** |
| | Use `premium` tier for complex reasoning |
| | Chain-of-thought: "List assumptions, then evaluate each..." |
| | Output: structured JSON matching PremiseAudit schema |
| **Acceptance Criteria** | |
| | ✅ Identifies ≥ 3 assumptions per typical intent |
| | ✅ Risk classification matches expert judgment (≥ 80% agreement) |
| | ✅ High-risk unverified assumptions always flagged |
| | ✅ Evidence references are real/verifiable (not hallucinated) |
| | ✅ Confidence scores calibrated: high-confidence assumptions > 0.8 accuracy |

---

### WP-1.3: Gap Resolution Stage (Blocking vs Defaultable)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `backend-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-1.2 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stages/03-gap-resolution.stage.ts` |
| | `packages/core/src/pipeline/stages/gap-resolution/gap-classifier.ts` |
| | `packages/core/src/pipeline/stages/gap-resolution/question-generator.ts` |
| | `packages/core/src/pipeline/stages/gap-resolution/default-resolver.ts` |
| | `packages/core/src/pipeline/stages/gap-resolution/interaction-handler.ts` |
| | `packages/core/src/pipeline/stages/gap-resolution/prompts/resolve-gaps.prompt.ts` |
| | `packages/core/src/pipeline/stages/gap-resolution/__tests__/gap-resolution.stage.test.ts` |
| **Function** |
| | Input: `IntentLedger` + `PremiseAudit` |
| | Output: `GapPlan` { gaps[], each: {id, question, type, resolution, source} } |
| | **Gap Types**: |
| | - `blocking` → MUST be resolved by user (no sensible default) |
| | - `defaultable` → Can use sensible default, user can override |
| | **Resolution Sources**: `user_answer` | `default_applied` | `inferred` | `deferred` |
| | **Steps**: |
| | 1. From PremiseAudit, extract all `high_risk_unverified` assumptions |
| | 2. Classify each gap: blocking vs defaultable (LLM + rules) |
| | 3. For defaultable: generate sensible default with rationale |
| | 4. For blocking: generate clarifying question |
| | 5. **Interaction Mode**: |
| |   - `Quick`: Auto-apply defaults, defer blocking to user via single form |
| |   - `Guided`: Present each gap interactively, user answers/confirms |
| | 6. Record all resolutions in GapPlan |
| **Classification Rules** (LLM + deterministic) |
| | Blocking if: affects success criteria, no industry standard, user-specific |
| | Defaultable if: has common convention, low risk, reversible |
| **Acceptance Criteria** | |
| | ✅ All high-risk assumptions → gaps |
| | ✅ Classification accuracy ≥ 85% vs expert labels |
| | ✅ Defaultable gaps have reasonable defaults (human eval ≥ 4/5) |
| | ✅ Blocking gaps have clear, answerable questions |
| | ✅ Quick mode: < 3 questions presented, rest defaulted |
| | ✅ Guided mode: all gaps presented, user can skip defaultable |
| | ✅ Provenance: records which gaps user answered vs defaulted |

---

### WP-1.4: Target Planning Stage
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `backend-architect` |
| **Duration** | 3 days |
| **Dependencies** | WP-0.3, WP-1.3 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stages/04-target-planning.stage.ts` |
| | `packages/core/src/pipeline/stages/target-planning/target-selector.ts` |
| | `packages/core/src/pipeline/stages/target-planning/rubric-allocator.ts` |
| | `packages/core/src/pipeline/stages/target-planning/context-budgeter.ts` |
| | `packages/core/src/pipeline/stages/target-planning/model-tier-assigner.ts` |
| | `packages/core/src/pipeline/stages/target-planning/__tests__/target-planning.stage.test.ts` |
| **Function** |
| | Input: `IntentLedger` + `GapPlan` |
| | Output: `TargetPlan` { targets[], each: {id, spec, rubricWeights, modelTier, contextBudget} } |
| | **Steps**: |
| | 1. Select relevant targets from registry (WP-0.3) based on intent domain |
| | 2. Allocate rubric weights per target (customize from base rubric) |
| | 3. Calculate context budget per target (tokens available - safety margin) |
| | 4. Assign model tier per target based on complexity + quality needs |
| | 5. Generate target-specific compilation instructions |
| **Selection Logic** |
| | Default: all 5 MVP targets |
| | Optional: user selects subset in Guided mode |
| | Auto: infer from intent (e.g., "GitHub Action" → include github-copilot) |
| **Acceptance Criteria** | |
| | ✅ Selects appropriate targets for golden set cases |
| | ✅ Rubric weights sum to 1.0 per target |
| | ✅ Context budgets respect target limits (from WP-0.3) |
| | ✅ Model tier assignment: complex → premium, simple → fast |
| | ✅ Output validates against TargetPlan schema |

---

### WP-1.5: Compilation Stage (4 Targets + IR)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `backend-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-0.3, WP-1.4 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stages/05-compilation.stage.ts` |
| | `packages/core/src/pipeline/stages/compilation/prompt-compiler.ts` |
| | `packages/core/src/pipeline/stages/compilation/template-renderer.ts` |
| | `packages/core/src/pipeline/stages/compilation/context-packer.ts` |
| | `packages/core/src/pipeline/stages/compilation/token-estimator.ts` |
| | `packages/core/src/pipeline/stages/compilation/__tests__/compilation.stage.test.ts` |
| **Function** |
| | Input: `IntentLedger` + `GapPlan` + `TargetPlan` |
| | Output: `CompiledPrompts` { targets[], each: {system, user, metadata, tokensEstimated} } |
| | **Steps per Target**: |
| | 1. Load target templates (system + user) from WP-0.3 |
| | 2. Prepare context: intent, constraints, resolved gaps, success criteria |
| | 3. Pack context into template variables (prioritize by importance) |
| | 4. Render templates (Handlebars/Mustache) |
| | 5. Estimate tokens (use Model Gateway token counter) |
| | 6. If over budget: compress (summarize, drop low-priority, truncate examples) |
| | 7. Generate metadata: targetId, version, timestamp, tokenCount, compressionApplied |
| **Compression Strategies** |
| | 1. Summarize long context sections (LLM) |
| | 2. Drop lowest-priority examples |
| | 3. Truncate constraint descriptions |
| | 4. Use abbreviated notation |
| **Acceptance Criteria** | |
| | ✅ Compiles valid prompts for all 5 targets |
| | ✅ Token estimates within 10% of actual (validate with Gateway) |
| | ✅ All prompts ≤ contextBudgetTokens |
| | ✅ Compression preserves critical information (human eval) |
| | ✅ Metadata complete and accurate |
| | ✅ Templates render without errors for all golden set cases |

---

### WP-1.6: Critique Stage (Deterministic + LLM)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-ai-engineer` + `engineering-prompt-engineer` |
| **Duration** | 5 days |
| **Dependencies** | WP-0.4, WP-1.5 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stages/06-critique.stage.ts` |
| | `packages/core/src/pipeline/stages/critique/deterministic-checker.ts` |
| | `packages/core/src/pipeline/stages/critique/llm-judge.ts` |
| | `packages/core/src/pipeline/stages/critique/score-aggregator.ts` |
| | `packages/core/src/pipeline/stages/critique/prompts/critique-dimension-*.prompt.ts` (10 files) |
| | `packages/core/src/pipeline/stages/critique/__tests__/critique.stage.test.ts` |
| | `packages/core/src/pipeline/stages/critique/__tests__/deterministic.test.ts` |
| | `packages/core/src/pipeline/stages/critique/__tests__/llm-judge.test.ts` |
| **Function** |
| | Input: `CompiledPrompts` + `TargetPlan` + `Rubric` |
| | Output: `CritiqueReport` { dimensions[], overallScore, passThreshold, evidence } |
| | **Per-Dimension Evaluation**: |
| | **Deterministic (4)**: instruction_clarity, constraint_coverage, structure_adherence, token_efficiency |
| | - Run code-based checks, return pass/fail + evidence |
| | **LLM Judge (6)**: context_completeness, example_quality, tone_consistency, edge_case_handling, security_safety, maintainability |
| | - Call Model Gateway with dimension-specific prompt |
| | - Parse structured response: score (0-1), reasoning, evidence quotes |
| | - Run 3x for consistency, use median (DEC-019) |
| | **Aggregation**: |
| | `overallScore = Σ(weight_i × score_i)` |
| | `pass = overallScore ≥ passThreshold (default 0.75)` |
| | **Evidence**: All dimension scores + deterministic check outputs + LLM reasoning |
| **Acceptance Criteria** | |
| | ✅ Deterministic checks: 100% consistent on same input |
| | ✅ LLM judge: median of 3 runs, variance < 0.1 |
| | ✅ Overall score correlates with human expert rating (r ≥ 0.7) |
| | ✅ Pass/fail threshold: 80% precision on golden set |
| | ✅ Evidence sufficient to debug failures |
| | ✅ Latency: < 30s for 5 targets × 6 LLM dimensions |

---

### WP-1.7: Refinement Stage (Up to 2 Cycles)
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `backend-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-1.6 |
| **Deliverables** | |
| | `packages/core/src/pipeline/stages/07-refinement.stage.ts` |
| | `packages/core/src/pipeline/stages/refinement/refinement-planner.ts` |
| | `packages/core/src/pipeline/stages/refinement/prompt-reviser.ts` |
| | `packages/core/src/pipeline/stages/refinement/convergence-checker.ts` |
| | `packages/core/src/pipeline/stages/refinement/prompts/refine-prompt.prompt.ts` |
| | `packages/core/src/pipeline/stages/refinement/__tests__/refinement.stage.test.ts` |
| **Function** |
| | Input: `CompiledPrompts` + `CritiqueReport` + `TargetPlan` |
| | Output: `RefinementCycle` { cycleNumber, changes, newScore, converged } × N |
| | **Steps per Cycle**: |
| | 1. If `overallScore ≥ passThreshold` OR `cycleNumber > maxCycles (2)`: stop, converged=true |
| | 2. Identify failing dimensions (score < dimension threshold) |
| | 3. For each failing dimension, generate specific revision instruction |
| | 4. Call Model Gateway to revise prompt (system + user) per target |
| | 5. Re-run Critique Stage on revised prompts |
| | 6. If `newScore > previousScore + minImprovement (0.02)`: accept, continue |
| | 7. Else: stop, converged=false (diminishing returns) |
| | **Revision Strategy**: |
| | - Targeted: only rewrite sections related to failing dimensions |
| | - Preserve: working parts, token budget, structure |
| | - Use `standard` tier model |
| **Acceptance Criteria** | |
| | ✅ Max 2 cycles enforced |
| | ✅ Score improves in ≥ 70% of golden set cases needing refinement |
| | ✅ Convergence detection works (stops when no meaningful improvement) |
| | ✅ Revisions don't break passing dimensions |
| | ✅ Provenance: records each cycle's changes, scores, model used |
| | ✅ Final output: best-scoring version per target |

---

### WP-1.8: Provenance Tracking (End-to-End)
| Field | Value |
|-------|-------|
| **Owner** | `backend-architect` + `engineering-software-architect` |
| **Duration** | 2 days |
| **Dependencies** | WP-0.6, WP-1.1 through WP-1.7 |
| **Deliverables** | |
| | `packages/core/src/pipeline/provenance/provenance-recorder.ts` |
| | `packages/core/src/pipeline/provenance/provenance-store.ts` |
| | `packages/core/src/pipeline/provenance/provenance-query.ts` |
| | `packages/core/src/pipeline/provenance/__tests__/provenance.test.ts` |
| | `packages/core/src/pipeline/provenance/export.ts` - JSON/Markdown export |
| **Function** |
| | Automatic recording at every stage (via Pipeline orchestrator) |
| | **Per-Stage Record**: |
| | `{ stageName, sessionId, timestamp, inputHash, outputHash, modelUsed, modelTier, tokensIn, tokensOut, latencyMs, configSnapshot }` |
| | **Storage**: In-memory (dev) / PostgreSQL (prod) via Storage package |
| | **Query API**: By sessionId, by stage, by model, time range |
| | **Export**: Full trace for audit, debugging, reproducibility |
| **Acceptance Criteria** | |
| | ✅ Every pipeline stage records provenance automatically |
| | ✅ Input/output hashes enable exact reproduction |
| | ✅ Query API returns complete trace for any session |
| | ✅ Export produces human-readable audit trail |
| | ✅ Storage backend swappable (interface-based) |
| | ✅ No performance impact > 5% on pipeline latency |

---

## 📦 PHASE 1 SUMMARY

| Work Package | Owner | Days | Dependencies |
|--------------|-------|------|--------------|
| WP-1.1 Understanding Stage | prompt-engineer + backend-architect | 4 | WP-0.2, 0.5, 0.6 |
| WP-1.2 Premise Audit | prompt-engineer + ai-engineer | 3 | WP-1.1 |
| WP-1.3 Gap Resolution | prompt-engineer + backend-architect | 4 | WP-1.2 |
| WP-1.4 Target Planning | prompt-engineer + backend-architect | 3 | WP-0.3, WP-1.3 |
| WP-1.5 Compilation | prompt-engineer + backend-architect | 4 | WP-0.3, WP-1.4 |
| WP-1.6 Critique | ai-engineer + prompt-engineer | 5 | WP-0.4, WP-1.5 |
| WP-1.7 Refinement | prompt-engineer + backend-architect | 4 | WP-1.6 |
| WP-1.8 Provenance | backend-architect + software-architect | 2 | WP-0.6, WP-1.1-1.7 |
| **TOTAL** | | **29 days ≈ 6 weeks** | |

> **Note**: Roadmap says 3 weeks. With parallelization (WP-1.1→1.2→1.3→1.4 sequential, but 1.5/1.6/1.7 can overlap with later stages), 3 engineers can deliver in ~3 calendar weeks. Critical path: Understanding → Premise → Gap → Target → Compile → Critique → Refine = 23 days minimum.