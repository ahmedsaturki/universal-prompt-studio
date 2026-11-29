# Prompt Studio

A system that turns raw human intent, in any language and at any level of clarity, into prompts that reliably produce the outcome the person wanted.

## Vision

Prompt Studio extracts what the user did not say, verifies prompts through critique and testing, compiles one canonical intent into many targets, and maintains traceability so every sentence in a prompt can be explained by its source.

## Architecture

The Studio Core is a pipeline of typed stages over a canonical document: the Prompt IR.

```
Ingest → Normalize → Understand → Premise Audit → Gap Resolution
  → Target Planning → Compile → Critique → Revise → Package
```

## Packages

| Package | Purpose |
|---------|---------|
| `packages/core` | IR schema, targets, rubric, types |
| `packages/pipeline` | Stage orchestration, caching |
| `packages/evaluation` | Golden test cases and runner |
| `packages/mcp-server` | MCP server with 6 tools |
| `packages/api` | REST API surface |
| `packages/web-app` | Web application |
| `packages/storage` | JSON file-based storage |
| `packages/skill` | Agent Skill package |
| `packages/shared` | Shared utilities |

## Quick Start (Phase 0)

### Prerequisites
- Node.js 18+ or compatible runtime
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Build all packages
npm run build

# Run evaluation tests
npm run test
```

### Local Development Mode

```bash
# Build and watch for changes
npm run build -- --watch

# Run tests in watch mode
npm run test -- --watch
```

### Hosted Mode

For hosted deployment, set the following environment variables:
- `PORT` - Server port (default: 3000)
- `DATABASE_URL` - PostgreSQL connection string (optional for local mode)
- `STORAGE_PATH` - Path to JSON storage file (default: ./data/prompt-studio.json)

```bash
# Run API server
npm run start:api
```

## MCP Server Usage

The MCP server exposes 6 tools:

1. `studio_understand` - Produce an Intent Ledger from raw input
2. `studio_compile` - Compile to a target
3. `studio_critique` - Score a prompt against the rubric
4. `studio_refine` - Revise a prompt with feedback
5. `studio_decompose` - Build a chain or agent spec
6. `studio_library` - Save, get, list, search prompts

### Running the MCP Server

```bash
npm run start:mcp
```

## MVP Targets

1. `chat_completion` - XML-structured task prompt for Claude
2. `system_prompt` - System prompt describing situation and principles
3. `project_instructions` - Persistent context for Claude Projects
4. `markdown_prompt` - Plain text in Markdown format
5. `two_step_chain` - Chain with input/output contracts

## Development Roadmap

- **Phase 0:** IR schema, targets, rubric, pipeline skeleton, golden tests ✅
- **Phase 1:** Understanding, compilation, critique, refinement, provenance ✅
- **Phase 2:** MCP server and Skill package ✅
- **Phase 3:** Web application ✅
- **Phase 4:** Library, versions, projects, style profile (planned)
- **Phase 5:** Decomposition and test bench (planned)
- **Phase 6:** Public API and key management (planned)
- **Phase 7:** Desktop application (planned)

## Phase 3 Complete ✅

All Phase 3 deliverables have been implemented:

- ✅ Web application with Capture and Workspace screens
- ✅ Three-tab interface: Critique, Provenance, Structure
- ✅ Score visualization with progress bars
- ✅ RTL (Arabic) language support
- ✅ TypeScript strict mode compliance

## Build & Test Status

- **Build:** `npm run build` compiles successfully
- **Tests:** All 62 golden tests passing (100% pass rate)

## Usage

### Storage Layer Query API ✅

The storage layer now supports comprehensive querying:

**PromptFilters (15 fields):**
- `targetId`, `outputLanguage`, `projectId` - Direct field filters
- `tags`, `search` - Content-based search
- `sourceHash`, `contentHash` - Hash-based lookups
- `parentId` - Fork relationships
- `createdAfter/Before`, `updatedAfter/Before` - Time-based filtering
- `minVersion`/`maxVersion` - Version range queries
- `hasCritique`, `hasRendered` - Existence checks
- `verdict`, `minScore`/`maxScore` - Quality-based filtering
- `status` - Lifecycle state (draft, in_progress, completed, archived)

**CritiqueFilters (5 fields):**
- `verdict` - Result filter (pass/revise/fail)
- `minScore`/`maxScore` - Score range filtering
- `minIssues` - Issue count filtering
- `dimensionId`/`minDimensionScore` - Dimension-specific queries

**CritiqueEntity Enhancements:**
- `overallScore` - Cached score for fast queries
- `issuesCount` - Issue count caching

## License

MIT