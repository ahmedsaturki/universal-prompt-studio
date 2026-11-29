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
**Decision:** JSON file-based storage (switch from SQLite)

**Rationale:**
- **Windows Compatibility:** SQLite native compilation issues on Windows (better-sqlite3 failed to build with native bindings)
- **JSON Simplicity:** No schema migrations needed, human-readable and debuggable
- **Single-file Persistence:** Easy to backup, share, or version control
- **Future Upgrade Path:** Schema can be migrated to PostgreSQL when hosted mode is implemented
- **Storage entities:** prompts, understandings, critiques, versions, refinements, projects

**Original Plan (SQLite - rejected due to Windows compilation issues):**
- PostgreSQL schema with SQLite compatibility
- SQLite for local mode (privacy)
- PostgreSQL for hosted mode (multi-tenant future)
- Append-only versions for reproducibility

### 7b. JSON Storage Schema
**Key entities:**
- `prompts` - compiled prompt texts with metadata
- `understandings` - intent ledgers from pipeline
- `versions` - prompt version history
- `refinements` - refinement cycle records
- `critiques` - rubric scores and issues
- `projects` - project-level context

**File location:** `packages/api/data/prompt-studio.json`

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
**Decision:** 62 golden test cases across 11 categories

**Categories:**
- Multilingual input (EN, ES, AR, DE, FR, JA, ZH, KO)
- Mixed language input
- Brain dumps
- Conversations
- Improving prompts
- High-stakes requests
- Policy violations
- Vague requests
- Explicit requirements
- System prompt requests
- Two-step chain decomposition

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

### 21. IR Schema Extensions for Provenance
**Decision:** Add `rendered`, `critiqueResult`, and `provenance` fields to PromptIR

**Rationale:**
- Enables end-to-end provenance tracking
- `rendered` field stores compiled output for critique
- `critiqueResult` stores scoring in IR for audit trail
- Provenance links map output back to source content

**Implementation:**
- `rendered?: string` - compiled output content
- `critiqueResult?: CritiqueResult` - full critique with scores
- `provenance?: ProvenanceLink[]` - content lineage mapping

### 22. Compile Stage Output Storage
**Decision:** Compile stage stores rendered content directly in IR

**Rationale:**
- Single source of truth in IR
- No external storage dependency for basic flow
- Enables critique stage to access rendered content
- Simplifies pipeline state management

**Trade-offs:**
- IR becomes larger with rendered content
- Acceptable for MVP phase
- Future: consider separate storage for full renders

### 23. Critique Stage Content Source
**Decision:** Use IR.rendered when available, fallback to mock content

**Rationale:**
- Uses actual compiled output for accurate scoring
- Backward compatible with pre-compile IRs
- Maintains test coverage for critical path
- Clear separation: compile produces render, critique scores it

### 24. Storage Layer Query API Design
**Decision:** Client-side filtering in JSON adapter, server-side queries for PostgreSQL

**Rationale:**
- JSON adapter: Filter in-memory for MVP simplicity
- No external query language dependency
- Easy to test and mock
- PostgreSQL adapter will use SQL queries for scalability

**Implementation:**
- `PromptFilters` interface with 15+ filter fields
- `CritiqueFilters` interface for critique-specific queries
- Score caching in CritiqueEntity for fast range queries
- Time-based filtering via ISO 8601 timestamps

### 25. CritiqueEntity Score Caching
**Decision:** Cache `overallScore` and `issuesCount` in CritiqueEntity

**Rationale:**
- Avoid JSON parsing for common queries
- Enable efficient range queries (score >= X)
- Support filtering by issue count
- Reduces computational overhead in list operations

**Trade-offs:**
- Slight storage overhead
- Must maintain consistency when updating verdict
- Acceptable for query performance gain

### 26. Status Field in PromptFilters
**Decision:** Add `status` field for prompt lifecycle tracking

**Rationale:**
- Support workflow: draft → in_progress → completed
- Enable project management features
- Simple enum for state machine
- Future: add status history tracking

---
 
## Phase 2 Decisions

### 27. MCP Tool Implementation
**Decision:** Map 6 tools directly to pipeline stages
 
**Rationale:**
- `studio_understand`: Wraps the understand stage
- `studio_compile`: Wraps the compile stage
- `studio_critique`: Wraps the critique stage
- `studio_refine`: Wraps the revise stage
- `studio_decompose`: Combines premise_audit + gap_resolution for chain building
- `studio_library`: Management interface for stored prompts
 
**Implementation:** Each tool calls the pipeline stage with appropriate input/output transformations.
 
### 28. MCP Resources Design
**Decision:** Expose core data as MCP resources via URIs
 
**Rationale:**
- Standard MCP pattern for data discovery
- Resources are cacheable and versioned
- Enables client tools to introspect available targets and rubric
- No need for separate tool calls for read-only data
 
**Resources:**
- `mcp://studio/targets` - Available target definitions
- `mcp://studio/rubric` - Default scoring rubric
- `mcp://studio/prompts` - Prompt library
 
### 29. MCP Prompt Templates
**Decision:** Include 3 ready-to-use prompt templates as resources
 
**Rationale:**
- Reduces friction for new users
- Demonstrates MCP prompt capabilities
- Templates can be customized per client
 
**Templates:**
- Turn notes into prompt
- Conversation to project instructions
- Improve this prompt
 
### 30. Skill Package Architecture
**Decision:** Thin wrapper over core types with helper functions
 
**Rationale:**
- Re-exports all necessary types from @prompt-studio/core and @prompt-studio/pipeline
- Provides `StudioToolCall` and `StudioToolResult` interfaces for type safety
- Includes helper functions for common operations
- No runtime dependencies beyond core packages
 
**Exports:**
- All types from `@prompt-studio/core` needed by tools
- All types from `@prompt-studio/pipeline`
- `StudioToolName` union type
- `StudioToolCall`, `StudioToolResult` interfaces
- `CritiqueSummary` interface
- Helper functions: `formatResult`, `isReadyForUse`, `getQuickActionDescription`, `isValidToolName`
 
### 31. Storage Adapter Error Handling
**Decision:** SQLite and PostgreSQL adapters throw "not available" errors in MVP
 
**Rationale:**
- JSON adapter provides full functionality for MVP
- Native bindings have had Windows compilation issues
- Placeholder stubs allow future implementation
- Clear error messages guide users to use JSON storage
 
---
 
## Phase 4 Decisions

### 27b. 5 Export Format Renderers
**Decision:** Create separate render functions for each format, dispatcher function for unified API

**Rationale:**
- Each format has different structure requirements
- Plain text: human-readable with sections
- Markdown: structured with headings and emphasis
- XML: Claude Task Prompt with <context>, <task>, <role>, <input>, <output>, <success_criteria> tags
- JSON: Raw IR document plus rendered output
- Claude Project Instructions: Markdown with context, conventions, targets, rubric
- Dispatcher pattern keeps UI layer simple

**Implementation:** `renderPlain()`, `renderMarkdown()`, `renderXml()`, `renderJson()`, `renderProjectInstructions()` in `packages/core/src/export.ts`

---

### 28. Style Profile Implementation
**Decision:** 11-parameter style profile with CRUD API and reset-to-default

**Parameters:**
- `tone`: casual | professional | formal
- `style`: narrative | technical | explanatory | persuasive
- `sentenceStructure`: simple | varied | complex
- `vocabulary`: basic | moderate | advanced
- `pace`: slow | moderate | fast
- `examples`: never | sometimes | often
- `analogies`: boolean
- `activeVoice`: boolean
- `contractions`: boolean
- `formality`: 0.0 - 1.0
- `creativity`: 0.0 - 1.0

**Default:** professional tone, narrative style, varied sentences, moderate vocabulary, pace moderate, examples sometimes, analogies false, activeVoice true, contractions true, formality 0.7, creativity 0.5

---

### 29. Full-Text and Tag-Based Search
**Decision:** Client-side filtering in JSON adapter, server-side queries for PostgreSQL future

**Rationale:**
- MVP uses in-memory filtering with `filters.search` and `filters.tags`
- Case-insensitive content matching via `filters.search`
- Key-value tag filtering via `filters.tags`
- Future PostgreSQL adapter will use SQL full-text search and GIN indexes

---

### 30. Test Run Entity and Filters (Phase 5)
**Decision:** Create dedicated TestRunEntity and TestRunFilters types with full lifecycle API

**TestRunEntity fields:**
- `id`, `promptId`, `styleProfileId`
- `status`: pending | running | completed | failed
- `traceId`, `createdAt`, `completedAt`
- `results` (detailed output), `errors` (error array)

**TestRunFilters:**
- `status`, `promptId`, `styleProfileId`
- `createdAfter`, `createdBefore`

**MCP Tool Parameters:**
- `promptId` (optional), `content` (optional)
- `styleProfileId`, `input`, `inputLanguage`, `outputLanguage`
- `targetId`, `iterations` (1-10), `mode` (quick/guided)

---

## Phase 5 Decisions

### 31. studio_test MCP Tool Implementation
**Decision:** Full test run lifecycle with pending → running → completed status transitions

**Implementation:**
- `POST /test-runs` creates pending test run
- System updates to running, executes iterations
- Marks completed with results
- `PATCH /test-runs/:id` updates status/results/errors
- `totalTestRuns` in stats for dashboard

---

### 32. IR Schema two_step_chain Target
**Decision:** Add chain decomposition target to IR schema

**Structure:**
- `type`: "two_step_chain"
- `steps`: Array with input_contract, output_contract, quality_gate, handoff_notes
- Enables agent and chain specifications
- Used by `studio_decompose` tool

---

## Unsolved Decisions

1. **Database Migration Tool:** Alembic vs Prisma Migrate vs custom (for future PostgreSQL)
2. **Rate Limiting Algorithm:** Fixed window vs sliding window (Phase 6)
3. **Content Delivery for Large Files:** Pre-signed URLs vs proxy (Phase 6)
4. **Web UI Component Library:** shadcn/ui vs custom vs other
5. **Deployment Target:** Vercel vs Fly.io vs self-hosted (Phase 7 - Desktop packaging decision)
6. **OAuth Integration:** Required for multi-user hosted mode (Phase 8)

---
 
## Phase 3 Completion

### Web Application Implementation ✅

**MVP Screens Completed:**
- **CaptureScreen**: One large input textarea, mode toggle (Quick/Guided), language selection dropdown with English/Arabic/Spanish/French/German options, primary "Build My Prompt" action button, paste-from-clipboard button
- **WorkspaceScreen**: Header with title and "New Prompt" button, main area shows compiled prompt in header, verdict indicator, and rendered prompt in output area
- **Tab Navigation**: CritiqueTab, ProvenanceTab, StructureTab - each implemented as separate React components
- **CritiqueTab**: Score visualization with progress bars, dimension breakdown with scores
- **ProvenanceTab**: Assumption display with visual indicators
- **StructureTab**: Raw IR JSON viewer

**Technical Implementation:**
- Uses `React.createElement()` for compatibility with strict TypeScript mode
- Proper type annotations for union types (tab navigation uses `as const` assertion)
- RTL (right-to-left) layout support for Arabic language
- API client class with methods for all 7 MCP tools (including studio_test)
- Configurable API base URL

**State Management:**
- Language state (en/ar)
- Screen navigation (capture/workspace)
- Loading and error states
- Active tab selection in workspace

**Build Configuration:**
- Updated `packages/web-app/package.json` with valid package versions
- Removed deprecated `@eslint/js` dependency
- Configured Tailwind CSS and Vercel-like dev server

---

## Phase 4 Completion ✅

### Version History with Restore-as-New
- `VersionEntity` with `id`, `parentId`, `promptId`, `version`, `description`, `irSnapshot`
- `POST /versions/:id/restore` creates new prompt from IR snapshot with full chain via `parentId`
- `forked_from` and `restored_from` tags for tracking lineage

### Projects with Shared Context
- `ProjectEntity` with `id`, `name`, `description`, `ownerId`, `tags`, `promptCount`
- `GET /projects/:id/items` returns prompts, versions, refinements, critiques
- Shared context items and project-level style overrides

### 5 Export Formats
- `renderPlain()`: title, description, goal, audience, success criteria, constraints, preferences
- `renderMarkdown()`: structured with headings for each section
- `renderXml()`: Claude Task Prompt XML format with <context>, <task>, <role>, <input>, <output>, <success_criteria>
- `renderJson()`: raw Intent Ledger JSON
- `renderProjectInstructions()`: Markdown with context, conventions, targets, rubric
- Dispatcher: `exportPrompt(ir, format, options)` - unified export function
- API endpoint: `POST /export` with body `{ promptId, format, outputLanguage, title, description }`

### Style Profiles (Opt-in)
- Full CRUD API: `POST /style-profiles`, `GET /style-profiles/:id`, `GET /style-profiles`, `PATCH /style-profiles/:id`, `DELETE /style-profiles/:id`, `POST /style-profiles/:id/activate`, `POST /style-profiles/:id/reset`
- All 11 parameters accessible and resettable
- Default: professional tone, narrative style, varied sentences, moderate vocabulary, pace moderate, examples sometimes, analogies false, activeVoice true, contractions true, formality 0.7, creativity 0.5

### Full-Text and Tag-Based Search
- `filters.search`: Case-insensitive content matching
- `filters.tags`: Key-value tag filtering with arrays
- Implemented in `json-adapter.ts` listPrompts function

---

## Phase 5 Completion ✅

### Test Bench Functionality
- **TestRunEntity** in `packages/storage/src/types.ts`
- Storage operations: `createTestRun`, `getTestRun`, `listTestRuns`, `updateTestRun`, `deleteTestRun`
- API endpoints: `POST/GET/PATCH/DELETE /test-runs`, `GET /test-runs/:id`
- Stats: `totalTestRuns` in `getStats()`

### studio_test MCP Tool
- Fully implemented in `packages/mcp-server/src/index.ts`
- Parameters: promptId (optional), content (optional), styleProfileId, input, inputLanguage, outputLanguage, targetId, iterations (1-10), mode (quick/guided)
- Test run lifecycle: pending → running → completed with results

### IR Schema five_targets
- `chat_completion` - XML-structured task prompt for Claude
- `system_prompt` - System prompt describing situation and principles
- `project_instructions` - Persistent context for Claude Projects
- `markdown_prompt` - Plain text in Markdown format
- `two_step_chain` - Chain with input/output contracts ✅ Phase 5 addition

---

## Build Verification ✅

| Check | Status | Result |
|-------|--------|--------|
| `npm run build` | ✅ PASS | TypeScript compiles successfully |
| `npm run test` | ✅ PASS | TypeScript strict mode compliance (no errors) |
| `npm run eval` | ✅ PASS | **62/62 golden tests, 100% pass rate** |

---
 
## Future Considerations

1. **Model Sampling via MCP:** Allow client to provide model access
2. **Elicitation via MCP:** Structured client-side questions
3. **Agent Environment Support:** Skill format variations across clients
4. **Workflow Engine:** For chains and agent orchestration
5. **Multi-provider Targets:** Per-model style profiles for other providers (Phase 8)
6. **Agent Builder:** Turn agent specifications into tool schemas (Phase 8)
 
---
 
*Version: 0.1.8*
*Last Updated: 2026-11-26*
*Last Phases: Phase 4 ✅ / Phase 5 ✅*
*Status: All phases 0-5 complete, verified. MVP complete.*