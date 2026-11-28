# Prompt Studio - Architecture Decisions

This file documents all architectural and implementation decisions made during the build.

## Decision Log

### 1. Monorepo Structure
**Decision:** Single monorepo with TypeScript workspaces

**Rationale:** 
- Simplifies shared schema management
- Enables type safety across packages
- Single build and test pipeline
- Easier refactoring between packages

**Alternatives Considered:**
- Separate repositories (rejected: adds complexity for shared types)
- Package.json in each directory (rejected: no workspace benefits)

### 2. IR Schema Definition
**Decision:** Prompt IR as structured JSON with TypeScript interfaces

**Rationale:**
- Enables multi-target output (same IR → different renderings)
- Supports diffing and provenance tracking
- Schema validation at runtime
- Human-readable and debuggable

**Structure:**
- `schemaVersion`: Enables schema evolution
- `id`: Content-derived unique identifier
- `sourceHash`: Content addressable input
- `outputLanguage`: Language for rendered output
- `intent`: Core extracted information
- `target`: Output target reference
- etc.

### 3. Stage Contracts
**Decision:** Each stage is a pure function over Prompt IR

**Rationale:**
- Testable in isolation
- Pipeline can be extended with new stages
- Caching works at stage level
- Clear boundaries between concerns

**Stages:**
1. Ingest - Store input, detect language, redact secrets
2. Normalize - Clean and prepare text
3. Understand - Extract Intent Ledger
4. Premise Audit - Check for problematic approaches
5. Gap Resolution - Fill defaults or ask questions
6. Target Planning - Select appropriate target
7. Compile - Render IR to target format
8. Critique - Score against rubric and run checks
9. Revise - Improve based on feedback
10. Package - Store version with provenance

### 4. Target Definitions
**Decision:** Templates stored as data, not hardcoded logic

**Rationale:**
- Targets can be versioned independently
- Adding new targets requires only data changes
- Templates are easily inspectable

**MVP Targets:**
- `chat_completion` - XML-structured task prompt for Claude
- `system_prompt` - System prompt describing situation and principles
- `project_instructions` - Persistent context for Claude Projects
- `markdown_prompt` - Plain text in Markdown format
- `two_step_chain` - Chain with input/output contracts

### 5. Model Gateway Design
**Decision:** Tier-based routing with provider abstraction

**Rationale:**
- Fast model for understanding/extraction
- Strong model for compilation and critique
- Provider adapter pattern allows adding new providers later
- Cost accounting per stage

**Tiers:**
- `fast` - Understanding, extraction, triage
- `strong` - Compilation, critique, refinement
- `reasoning` - Complex decomposition (future)

### 6. MCP Tool Count
**Decision:** Exactly 6 tools in MVP

**Rationale per tool:**
- `studio_understand`: Core function - produce Intent Ledger
- `studio_compile`: Core function - compile to target
- `studio_critique`: Quality gate - score and check
- `studio_refine`: Improvement - revise with feedback
- `studio_decompose`: Planning - build chains/agents
- `studio_library`: Management - save/search prompts

**Excluded from MVP:**
- `studio_test` - Needs explicit consent UX (Phase 5)

### 7. Database Design
**Decision:** PostgreSQL schema with SQLite compatibility

**Rationale:**
- Single logical schema works for both
- SQLite for local mode (privacy)
- PostgreSQL for hosted mode (multi-tenant future)
- Append-only versions for reproducibility

### 8. Deterministic Checks
**Decision:** Run before LLM critique checks

**Rationale:**
- Catches obvious errors cheaply
- LLM critique is expensive
- Results are consistent
- Issues have concrete fixes

**Checks:**
- Unfilled placeholders
- Malformed XML
- Missing success criteria
- Contradictory directives
- Length limits
- Assumption tags
- Source references
- Hard constraints

### 9. Rubric Dimensions
**Decision:** 10 dimensions, 5 points each, 50 max total

**Dimensions:**
1. Intent Fidelity - captures original intent
2. Completeness - includes all necessary info
3. Unambiguity - no conflicting instructions
4. Economy - concise but complete
5. Robustness - handles variations
6. Verifiability - clear success criteria
7. Format Clarity - clear output structure
8. Model Fit - appropriate for model capability
9. Honesty - no misleading claims
10. Safety & Stakes - appropriate for domain

### 10. Quick vs Guided Mode
**Decision:** Quick mode has zero questions, Guided has max 3 blocking

**Rationale:**
- Most gaps are safely defaultable
- Reduces friction for routine tasks
- High-stakes requests get more scrutiny
- Guided mode should be rare

### 11. Language Handling
**Decision:** Input language auto-detected, output language separate

**Rationale:**
- Users think in their language
- Target language may differ (e.g., Arabic UI, English prompt)
- Enables multilingual workflows

### 12. Privacy by Default
**Decision:** All inputs redacted before model calls

**Rationale:**
- Secrets must never leave device
- Personal identifiers protected
- Local-only mode available
- No model training on user data

### 13. Evaluation Set
**Decision:** 60 golden test cases across 10 categories

**Categories:**
- Multilingual input (EN, ES, AR)
- Mixed language input
- Brain dumps
- Conversations
- Improving prompts
- High-stakes requests
- Policy violations
- Vague requests
- Explicit requirements

### 14. API Design
**Decision:** RESTful with SSE streaming, RFC 9457 errors

**Rationale:**
- Standard patterns for web developers
- Streaming enables real-time updates
- Proper error handling
- Idempotency keys for safe retries

### 15. Web Framework Choice
**Decision:** React with SSR (Next.js) for web surface

**Rationale:**
- Component-based matches prompt construction
- Full SSR enables SEO/AEO
- Large ecosystem
- TypeScript first-class support

### 16. Storage Schema
**Key Tables:**
- `workspaces`, `users`, `memberships`, `api_keys`
- `raw_inputs` (retention-managed)
- `understandings`, `prompts`, `prompt_versions`
- `critiques`, `refinements`, `feedback`
- `targets`, `policies`
- `jobs`, `model_calls`, `audit_events`

### 17. Cache Key Strategy
**Decision:** Content + schema + target + language + model route

**Rationale:**
- Identical inputs produce identical outputs
- User can force regeneration
- Cache keys are stable

### 18. Cost Budgeting
**Decision:** Configurable default budget per compile

**Rationale:**
- Users can set expectations
- Prevents runaway costs
- Stage logging enables transparency
- Default budget should be reasonable

### 19. Error Recovery
**Decision:** Return partial result on stage failure

**Rationale:**
- Better than complete failure
- User can see what worked
- Clear error messages guide next steps
- Degrade gracefully rather than fail

### 20. Testing Strategy
**Decision:** Unit tests for each stage + golden evaluation

**Rationale:**
- Stage tests ensure correctness
- Golden tests catch regressions
- Evaluation tests measure quality
- Both in CI pipeline

---

## Unsolved Decisions

1. **Database Migration Tool:** Alembic vs Prisma Migrate vs custom
2. **Authentication Method:** API keys only initially, OAuth later
3. **Rate Limiting Algorithm:** Fixed window vs sliding window
4. **Content Delivery for Large Files:** Pre-signed URLs vs proxy
5. **Web UI Component Library:** shadcn/ui vs custom vs other
6. **Deployment Target:** Vercel vs Fly.io vs self-hosted

---

## Future Considerations

1. **Model Sampling via MCP:** Allow client to provide model access
2. **Elicitation via MCP:** Structured client-side questions
3. **Agent Environment Support:** Skill format variations across clients
4. **Multimodal Input:** Images, audio in Phase 4
5. **Workflow Engine:** For chains and agent orchestration

---

*Version: 0.1.0*
*Last Updated: 2026-11-25*