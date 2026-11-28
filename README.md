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
| `packages/shared` | Shared utilities |

## Quick Start (Phase 0)

```bash
# Install dependencies
bun install

# Build all packages
bun build

# Run evaluation
bun run packages/evaluation/src/run-eval.ts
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
bun run packages/mcp-server/src/index.ts
```

## MVP Targets

1. `chat_completion` - XML-structured task prompt for Claude
2. `system_prompt` - System prompt describing situation and principles
3. `project_instructions` - Persistent context for Claude Projects
4. `markdown_prompt` - Plain text in Markdown format
5. `two_step_chain` - Chain with input/output contracts

## Development Roadmap

- **Phase 0:** IR schema, targets, rubric, pipeline skeleton, golden tests
- **Phase 1:** Understanding, compilation, critique, refinement, provenance
- **Phase 2:** MCP server and Skill package
- **Phase 3:** Web application
- **Phase 4:** Library, versions, projects, style profile
- **Phase 5:** Decomposition and test bench
- **Phase 6:** Public API and key management
- **Phase 7:** Desktop application

## License

MIT