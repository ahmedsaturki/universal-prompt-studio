# Prompt Studio - Implementation Plan: Phase 2 (MCP + Skill)

> Continuation of IMPLEMENTATION_PLAN.md

---

## 🔌 PHASE 2: MCP SERVER & SKILL PACKAGE (2 weeks)

### WP-2.1: MCP Server Core (stdio + Streamable HTTP)
| Field | Value |
|-------|-------|
| **Owner** | `mcp-builder` + `backend-architect` |
| **Duration** | 4 days |
| **Dependencies** | WP-0.1, WP-0.6, DEC-005, DEC-020 |
| **Deliverables** | |
| | `packages/mcp/src/server/mcp-server.ts` - Main server class |
| | `packages/mcp/src/server/transports/stdio.transport.ts` |
| | `packages/mcp/src/server/transports/http-stream.transport.ts` |
| | `packages/mcp/src/server/transports/transport.interface.ts` |
| | `packages/mcp/src/server/protocol/protocol-handler.ts` - JSON-RPC 2.0 |
| | `packages/mcp/src/server/protocol/message-router.ts` |
| | `packages/mcp/src/server/session/session-manager.ts` |
| | `packages/mcp/src/server/__tests__/mcp-server.test.ts` |
| | `packages/mcp/src/server/__tests__/transports.test.ts` |
| **Transports** |
| | `stdio`: For CLI, local agents, subprocess communication |
| | `HTTP Streamable`: For web clients, remote agents (SSE + POST) |
| | Both implement `Transport` interface: `send()`, `receive()`, `close()` |
| **Protocol** |
| | JSON-RPC 2.0 over transport |
| | Methods: `initialize`, `tools/list`, `tools/call`, `resources/list`, `resources/read`, `prompts/list`, `prompts/get` |
| | Notifications: `progress`, `logging` |
| **Session Management** |
| | Per-connection session state |
| | Auth context (API key, user ID) |
| | Request correlation IDs |
| **Acceptance Criteria** | |
| | ✅ stdio transport works with CLI client |
| | ✅ HTTP transport: SSE for notifications, POST for requests |
| | ✅ Protocol compliance: passes MCP inspector tests |
| | ✅ Session isolation: no cross-session data leakage |
| | ✅ Graceful shutdown on both transports |
| | ✅ Error responses follow JSON-RPC 2.0 spec |

---

### WP-2.2: MCP Tools Implementation (6 Tools)
| Field | Value |
|-------|-------|
| **Owner** | `mcp-builder` + `engineering-prompt-engineer` |
| **Duration** | 4 days |
| **Dependencies** | WP-2.1, WP-1.8 (provenance) |
| **Deliverables** | |
| | `packages/mcp/src/tools/tool-registry.ts` |
| | `packages/mcp/src/tools/01-analyze-intent.tool.ts` |
| | `packages/mcp/src/tools/02-audit-premises.tool.ts` |
| | `packages/mcp/src/tools/03-resolve-gaps.tool.ts` |
| | `packages/mcp/src/tools/04-plan-targets.tool.ts` |
| | `packages/mcp/src/tools/05-compile-prompts.tool.ts` |
| | `packages/mcp/src/tools/06-critique-refine.tool.ts` |
| | `packages/mcp/src/tools/__tests__/tools.test.ts` |
| | `packages/mcp/src/tools/schemas/` - Zod schemas for each tool |
| **Tool Specifications** (per blueprint §4) |
| | 1. `analyze_intent`: Raw intent → IntentLedger |
| | 2. `audit_premises`: IntentLedger → PremiseAudit |
| | 3. `resolve_gaps`: IntentLedger + PremiseAudit → GapPlan (interactive) |
| | 4. `plan_targets`: IntentLedger + GapPlan → TargetPlan |
| | 5. `compile_prompts`: IntentLedger + GapPlan + TargetPlan → CompiledPrompts |
| | 6. `critique_refine`: CompiledPrompts + TargetPlan → FinalPrompts + CritiqueReport |
| **Tool Design** |
| | Each tool: `name`, `description`, `inputSchema`, `outputSchema`, `handler` |
| | Handlers delegate to Pipeline stages (WP-1.1 through WP-1.7) |
| | `resolve_gaps` supports `interactionMode: "quick" | "guided"` |
| | `critique_refine` supports `maxCycles: 0-2` |
| | All tools return provenance metadata |
| **Acceptance Criteria** | |
| | ✅ All 6 tools registered and callable via MCP |
| | | Input/output validation via Zod schemas |
| | | Tools compose: output of tool N = input of tool N+1 |
| | | `resolve_gaps` handles both quick and guided modes |
| | | `critique_refine` respects maxCycles, returns best result |
| | | Error handling: structured errors with codes |
| | | Latency: each tool < 30s (matches pipeline stages) |

---

### WP-2.3: MCP Resources + Template Prompts
| Field | Value |
|-------|-------|
| **Owner** | `mcp-builder` + `engineering-technical-writer` |
| **Duration** | 2 days |
| **Dependencies** | WP-2.1 |
| **Deliverables** | |
| | `packages/mcp/src/resources/resource-registry.ts` |
| | `packages/mcp/src/resources/targets.resource.ts` - Target specs |
| | `packages/mcp/src/resources/rubric.resource.ts` - Rubric definition |
| | `packages/mcp/src/resources/golden-set.resource.ts` - Evaluation cases |
| | `packages/mcp/src/resources/provenance.resource.ts` - Session traces |
| | `packages/mcp/src/prompts/prompt-registry.ts` |
| | `packages/mcp/src/prompts/quick-start.prompt.ts` |
| | `packages/mcp/src/prompts/guided-workflow.prompt.ts` |
| | `packages/mcp/src/prompts/target-specific/*.prompt.ts` |
| | `packages/mcp/src/__tests__/resources-prompts.test.ts` |
| **Resources** (read-only, URI-addressable) |
| | `prompt-studio://targets/{targetId}` - Target specification |
| | `prompt-studio://rubric/{version}` - Rubric definition |
| | `prompt-studio://golden-set/{category}` - Evaluation cases |
| | `prompt-studio://provenance/{sessionId}` - Full trace |
| **Template Prompts** (parameterized) |
| | `quick-start`: "Create a prompt for {intent} targeting {targets}" |
| | `guided-workflow`: Multi-step prompt with gap resolution |
| | `target-specific`: Per-target optimization prompts |
| **Acceptance Criteria** | |
| | ✅ All resources listable and readable via MCP |
| | ✅ Resources return current versioned data (from WP-0.3, 0.4, 0.7) |
| | ✅ Template prompts render correctly with parameters |
| | ✅ Provenance resource returns complete session trace |

---

### WP-2.4: Skill Package (SKILL.md + References + Scripts)
| Field | Value |
|-------|-------|
| **Owner** | `skill-creator` + `engineering-prompt-engineer` |
| **Duration** | 3 days |
| **Dependencies** | WP-2.2, DEC-021 |
| **Deliverables** | |
| | `packages/skill/SKILL.md` - Skill manifest |
| | `packages/skill/references/` - Reference documentation |
| | `packages/skill/references/ir-schema.md` |
| | `packages/skill/references/targets.md` |
| | `packages/skill/references/rubric.md` |
| | `packages/skill/references/mcp-tools.md` |
| | `packages/skill/references/workflows.md` |
| | `packages/skill/scripts/` - Automation scripts |
| | `packages/skill/scripts/generate-prompt.ts` - CLI wrapper |
| | `packages/skill/scripts/evaluate-prompt.ts` |
| | `packages/skill/scripts/validate-ir.ts` |
| | `packages/skill/templates/` - Prompt templates |
| | `packages/skill/package.json` - NPM package config |
| | `packages/skill/__tests__/skill.test.ts` |
| **SKILL.md Structure** |
| | `name`: "prompt-studio" |
| | `version`: "1.0.0" |
| | `description`: "Professional prompt engineering via MCP" |
| | `tools`: List of 6 tools with descriptions |
| | `resources`: List of 4 resource types |
| | `prompts`: List of template prompts |
| | `workflows`: Quick / Guided / API |
| | `installation`: `npx @prompt-studio/skill install` |
| | `configuration`: API keys, model preferences |
| **Packaging** (DEC-021) |
| | Published as `@prompt-studio/skill` to npm |
| | Includes: SKILL.md, references/, scripts/, templates/ |
| | Post-install: registers with local MCP registry |
| **Acceptance Criteria** | |
| | ✅ SKILL.md validates against skill schema |
| | ✅ All references accurate and complete |
| | ✅ Scripts work: `generate-prompt`, `evaluate-prompt`, `validate-ir` |
| | ✅ Package publishes to npm (dry-run) |
| | ✅ Dogfooding: skill can build its own prompts |

---

### WP-2.5: Dogfooding Verification
| Field | Value |
|-------|-------|
| **Owner** | `engineering-prompt-engineer` + `mcp-builder` |
| **Duration** | 2 days |
| **Dependencies** | WP-2.2, WP-2.3, WP-2.4 |
| **Deliverables** | |
| | `packages/skill/dogfood/` - Dogfooding test cases |
| | `packages/skill/dogfood/01-build-prompt-studio.prompt.md` |
| | `packages/skill/dogfood/02-create-mcp-tool.prompt.md` |
| | `packages/skill/dogfood/03-design-rubric.prompt.md` |
| | `packages/skill/dogfood/results/` - Generated outputs |
| | `packages/skill/dogfood/verify.ts` - Verification script |
| | `docs/dogfooding-report.md` - Results report |
| **Dogfooding Cases** |
| | 1. Use Prompt Studio to create the prompt for "Build Prompt Studio" |
| | 2. Use Prompt Studio to create an MCP tool specification |
| | 3. Use Prompt Studio to design a rubric for prompt evaluation |
| | 4. Verify outputs meet own quality thresholds |
| **Verification Script** |
| | Runs full pipeline on dogfood cases |
| | Checks: score ≥ 0.75, all deterministic checks pass |
| | Compares generated prompts to hand-written baselines |
| **Acceptance Criteria** | |
| | ✅ All 3 dogfood cases pass rubric evaluation |
| | ✅ Generated prompts are usable (human eval ≥ 4/5) |
| | ✅ Verification script runs in CI |
| | ✅ Report documents any gaps found |

---

## 📦 PHASE 2 SUMMARY

| Work Package | Owner | Days | Dependencies |
|--------------|-------|------|--------------|
| WP-2.1 MCP Server Core | mcp-builder + backend-architect | 4 | WP-0.1, 0.6, DEC-005, 020 |
| WP-2.2 MCP Tools (6) | mcp-builder + prompt-engineer | 4 | WP-2.1, WP-1.8 |
| WP-2.3 Resources + Prompts | mcp-builder + tech-writer | 2 | WP-2.1 |
| WP-2.4 Skill Package | skill-creator + prompt-engineer | 3 | WP-2.2, DEC-021 |
| WP-2.5 Dogfooding | prompt-engineer + mcp-builder | 2 | WP-2.2, 2.3, 2.4 |
| **TOTAL** | | **15 days ≈ 3 weeks** | |

> **Note**: Roadmap says 2 weeks. With 2 engineers parallelizing (WP-2.1→2.2→2.4 sequential, WP-2.3 parallel), achievable in ~2 calendar weeks. Dogfooding (WP-2.5) can overlap with Phase 3 start.

---