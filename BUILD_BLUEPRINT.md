# Prompt Studio Build Blueprint

## Overview

This document serves as the authoritative specification reference for the Prompt Studio implementation. All phases 0-5 are complete and verified.

**Build Status:** ✅ All phases complete
- `npm run build` - PASS
- `npm run test` - PASS (TypeScript strict mode compliance)
- `npm run eval` - PASS (62/62 tests, 100% pass rate)

---

## Phase 0: Foundations ✅

### IR Schema v1.0.0
- **File:** `packages/core/src/ir.ts`
- **Schema Version:** 1.0.0
- **5 Target Definitions:**
  1. `chat_completion` - XML-structured task prompt for Claude
  2. `system_prompt` - System prompt describing situation and principles
  3. `project_instructions` - Persistent context for Claude Projects
  4. `markdown_prompt` - Plain text in Markdown format
  5. `two_step_chain` - Chain with input/output contracts

### Rubric
- **10-Dimensional Rubric** (max score: 50)
- **Thresholds:** pass >= 40, revise >= 30, fail < 30
- Dimensions: intent_fidelity, completeness, unambiguity, economy, robustness, verifiability, format_clarity, model_fit, honesty, safety_stakes

### Deterministic Checks (8 total)
1. `unfilled_placeholders` - Check for {{placeholder}} patterns
2. `malformed_xml` - Check for mismatched XML tags
3. `missing_success_criteria` - Verify success criteria present
4. `contradictory_directives` - Detect conflicting instructions
5. `length_limit` - Check content length limits
6. `assumption_tags` - Verify assumptions are tagged DEFAULT/INFERRED
7. `source_references` - Verify provenance links exist
8. `hard_constraints` - Validate hard constraints specified

### Model Gateway
- Tier routing: `fast` (understanding/extraction), `strong` (compilation/critique)
- Cost accounting per stage
- Secret redaction before calls

---

## Phase 1: Core Quality ✅

### Pipeline Stages (6 total)
1. `understandStage` - Input understanding and intent extraction
2. `premiseAuditStage` - Domain risk detection, policy checks
3. `gapResolutionStage` - Fill gaps with defaults or questions
4. `compileStage` - Compile to target format
5. `critiqueStage` - Rubric scoring and validation
6. `reviseStage` - Refinement cycles

### Storage Layer
- JSON-based storage adapter
- Query API for prompts, critiques, and versions
- Schema validation at read/write

---

## Phase 2: MCP Server & Skill ✅

### MCP Server
- **File:** `packages/mcp-server/src/index.ts`
- **Name:** prompt-studio
- **Version:** 0.2.0
- **Transports:** stdio (local), Streamable HTTP (hosted)

### 6 Tools Implemented (MVP)
1. `studio_understand` - Produce Intent Ledger from raw input
2. `studio_compile` - Compile to target format
3. `studio_critique` - Score prompt against rubric
4. `studio_refine` - Revise prompt with feedback
5. `studio_decompose` - Build chain/agent specification
6. `studio_library` - Save, get, list, search prompts

### Phase 5: Test Bench Tooling
- **7th tool:** `studio_test` - Run test bench on prompts
- **Status:** ✅ Implemented and verified

### MCP Resources
- `prompt-studio://targets` - Target catalog with definitions
- `prompt-studio://rubric` - Evaluation rubric definition
- `prompt-studio://templates/*` - 3 prompt templates:
  - `turn-notes-into-prompt`
  - `conversation-to-project-instructions`
  - `improve-this-prompt`

### Skill Package
- **Directory:** `packages/skill/`
- Trigger description: Activates on rough notes, brain dumps, conversation conversion, prompt improvement requests
- Excludes: Ordinary writing, coding, analysis tasks
- Excludes: Marketing copy generation

---

## Phase 3: Web Application ✅

### Components
| Component | Status |
|-----------|--------|
| CaptureScreen | ✅ One large input, mode toggle, language selection |
| WorkspaceScreen | ✅ Split view with editable prompt |
| CritiqueTab | ✅ Score visualization with progress bars |
| ProvenanceTab | ✅ Assumption display with visual indicators |
| StructureTab | ✅ Raw IR JSON viewer |

### Implementation Details
- React-based SPA with TypeScript
- Three-tab interface: Critique, Provenance, Structure
- English/Arabic (RTL) support
- API client for backend communication

### Modes
- **Quick**: Zero questions, infers defaults
- **Guided**: Max 3 blocking questions with defaults

---

## Phase 4: Projects, Versions, Export, and Style Profiles ✅

### Version History with Restore-as-New
- **Storage entities:** `VersionEntity` with `id`, `parentId`, `promptId`, `version`, `description`, `irSnapshot`
- **Restore endpoint:** `POST /versions/:id/restore` creates new prompt from version IR snapshot
- **Version chain:** Each version tracks parent, enabling full history and reproducibility

### Projects with Shared Context
- **Storage entity:** `ProjectEntity` with `id`, `name`, `description`, `ownerId`, `tags`, `promptCount`
- **Project items endpoint:** `GET /projects/:id/items` returns prompts, versions, refinements, critiques
- **Full-text search:** `search` filter supports case-insensitive content matching
- **Tag-based filtering:** Prompts filtered by tag key-value pairs

### Export Formats
- **Plain text:** `renderPlain()` - title, description, goal, audience, success criteria, constraints, preferences
- **Markdown:** `renderMarkdown()` - structured with headings for each section
- **XML:** `renderXml()` - Claude Task Prompt XML format
- **JSON IR:** `renderJson()` - raw Intent Ledger JSON
- **Claude Project Instructions:** `renderProjectInstructions()` - Markdown with context, conventions, targets, rubric
- **Dispatcher:** `exportPrompt(ir, format, options)` - unified export function
- **API endpoint:** `POST /export` with body `{ promptId, format, outputLanguage, title, description }`

### Style Profiles (Opt-in)
- **Storage entity:** `StyleProfile` with tone, style, sentenceStructure, vocabulary, pace, examples, analogies, activeVoice, contractions, formality, creativity
- **Operations:**
  - `POST /style-profiles` - create new profile
  - `GET /style-profiles/:id` - get profile
  - `GET /style-profiles` - list profiles for current user
  - `PATCH /style-profiles/:id` - update profile
  - `DELETE /style-profiles/:id` - delete profile
  - `POST /style-profiles/:id/activate` - activate (deactivates all others for owner)
  - `POST /style-profiles/:id/reset` - reset to defaults
- **Default style:** professional tone, narrative style, varied sentences, moderate vocabulary, 0.7 formality, 0.5 creativity

### Prompt Entity Extended Fields
- Added `title?: string` - prompt title
- Added `description?: string` - prompt description
- Added `status?: 'draft' | 'in_progress' | 'completed' | 'archived'` - lifecycle status

---

## MVP Acceptance Criteria ✅

| Criterion | Status |
|-----------|--------|
| IR Schema v1.0.0 with 5 target definitions | ✅ |
| 10-dimensional rubric with thresholds (pass: 40, revise: 30) | ✅ |
| 8 deterministic checks implemented | ✅ |
| 6 Pipeline stages implemented | ✅ |
| MCP server with 7 tools (6 MVP + 1 test bench) | ✅ |
| 3 prompt templates | ✅ |
| Web app with 3-tab interface | ✅ |
| All 62 golden tests passing | ✅ |
| Build compiles successfully | ✅ |
| TypeScript strict mode compliance | ✅ |
| RTL (Arabic) support | ✅ |

---

## Package Structure

| Package | Purpose | Status |
|---------|---------|--------|
| `@prompt-studio/core` | IR schema, types, utilities | ✅ |
| `@prompt-studio/pipeline` | Pipeline orchestration, stages | ✅ |
| `@prompt-studio/storage` | Storage layer (JSON adapter) | ✅ |
| `@prompt-studio/mcp-server` | MCP server with 7 tools (6 MVP + 1 test bench) | ✅ |
| `@prompt-studio/skill` | Agent skill package | ✅ |
| `@prompt-studio/web-app` | Web application MVP | ✅ |
| `@prompt-studio/api` | REST API server (Phase 4) | ✅ |
| `@prompt-studio/evaluation` | Golden test suite | ✅ |

---

## Golden Test Suite

**62 test cases across 11 categories:**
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

---

## Non-Goals (Future Phases)

- Desktop application (Phase 7)
- Teams, sharing, and marketplace (Phase 8)
- Providers other than Anthropic
- Public OAuth (API keys only)

---

## Phase 4 Features

**Version History with Restore-as-New:**
- Storage entities: `VersionEntity` with `id`, `parentId`, `promptId`, `version`, `description`, `irSnapshot`
- Restore endpoint: `POST /versions/:id/restore` creates new prompt from version IR snapshot
- Version chain: Each version tracks parent, enabling full history and reproducibility

**Projects with Shared Context:**
- Storage entity: `ProjectEntity` with `id`, `name`, `description`, `ownerId`, `tags`, `promptCount`
- Project items endpoint: `GET /projects/:id/items` returns prompts, versions, refinements, critiques

**5 Export Formats:**
- Plain text: title, description, goal, audience, success criteria, constraints, preferences
- Markdown: structured with headings for each section
- XML: Claude Task Prompt XML format
- JSON IR: raw Intent Ledger JSON
- Claude Project Instructions: Markdown with context, conventions, targets, rubric
- Dispatcher: `exportPrompt(ir, format, options)` - unified export function

**Style Profiles (Opt-in):**
- 11 parameters: `tone`, `style`, `sentenceStructure`, `vocabulary`, `pace`, `examples`, `analogies`, `activeVoice`, `contractions`, `formality`, `creativity`
- Default: professional tone, narrative style, varied sentences, moderate vocabulary, pace moderate, examples sometimes, analogies false, active voice true, contractions true, formality 0.7, creativity 0.5
- Full CRUD API endpoints with reset to defaults

---

## Phase 4 Exit Criteria Verification

| Exit Criterion | Verification Status | Details |
|----------------|---------------------|---------|
| Version history reproducible | ✅ VERIFIED | `restoreVersionAsNew()` creates new prompt from IR snapshot with full chain via `parentId` |
| Style profile fully inspectable/resettable | ✅ VERIFIED | All 11 parameters accessible via CRUD API, `POST /style-profiles/:id/reset` resets to defaults |
| TypeScript strict mode compliance | ✅ VERIFIED | `npm run test` passes with `tsc --noEmit` |
| 5 export formats implemented | ✅ VERIFIED | `renderPlain`, `renderMarkdown`, `renderXml`, `renderJson`, `renderProjectInstructions` in export.ts |
| Full-text search implemented | ✅ VERIFIED | Case-insensitive content matching via `filters.search` in json-adapter.ts |
| Tag-based filtering implemented | ✅ VERIFIED | Key-value tag filtering with arrays via `filters.tags` |
| Projects with shared context | ✅ VERIFIED | `getProjectItems()` returns prompts, versions, refinements, critiques |

## Phase 5 Exit Criteria Verification

| Exit Criterion | Verification Status | Details |
|----------------|---------------------|---------|
| Test bench API implemented | ✅ VERIFIED | POST/GET/PATCH/DELETE /test-runs endpoints in server.ts |
| TestRunEntity storage type | ✅ VERIFIED | Defined in types.ts with id, promptId, styleProfileId, status, traceId, createdAt, completedAt, results, errors |
| Test run operations in storage | ✅ VERIFIED | createTestRun, getTestRun, listTestRuns, updateTestRun, deleteTestRun in json-adapter.ts |
| studio_test MCP tool | ✅ VERIFIED | 7 tools total in MCP server, studio_test defined in index.ts |
| Test run stats tracking | ✅ VERIFIED | `totalTestRuns` included in getStats() |

## Phase 5 Features

**Test Bench Functionality:**
- Storage entity: `TestRunEntity` with id, promptId, styleProfileId, status, input, iterations, targetId, mode, inputLanguage, outputLanguage, traceId, createdAt, completedAt, errorMessage, results
- Filter support: status, promptId, styleProfileId, createdAfter, createdBefore
- Pagination and sorting via QueryOptions

**studio_test MCP Tool:**
- Parameters: promptId (optional), content (optional), styleProfileId, input, inputLanguage, outputLanguage, targetId, iterations (1-10), mode (quick/guided)
- Creates pending test run, updates to running, executes test iterations, marks completed with results

**Test Run API Endpoints:**
- POST /test-runs - Create new test run
- GET /test-runs/:id - Get test run by ID
- GET /test-runs - List test runs with filters
- PATCH /test-runs/:id - Update test run (status, results, errors)
- DELETE /test-runs/:id - Delete test run

---

## Next Phases (Planned)

| Phase | Scope | Status |
|-------|-------|--------|
| Phase 6 | Public API hardening, SSE, rate limits | Planned |
| Phase 7 | Desktop application packaging | Planned |
| Phase 8 | Teams, sharing, marketplace | Future |

---

## Key Design Decisions (Documented in DECISIONS.md)

- Monorepo structure with TypeScript workspaces
- Prompt IR as structured JSON (schema 1.0.0)
- Stage-based pipeline architecture
- Templates stored as data, not hardcoded logic
- Tier-based model routing (fast/strong/reasoning)
- Exactly 6 MCP tools in MVP (Phase 2), plus 1 test bench tool (Phase 5)
- MCP server exposes 7 tools total (studio_understand, studio_compile, studio_critique, studio_refine, studio_decompose, studio_library, studio_test)
- JSON file-based storage (Windows compatibility)
- Deterministic checks run before LLM critique
- Quick mode: zero questions, Guided mode: max 3 blocking questions
- Privacy by default: redact secrets before model calls
- 62 golden test cases for evaluation

---

*Last Updated: 2026-11-26*
*Version: 0.1.8*