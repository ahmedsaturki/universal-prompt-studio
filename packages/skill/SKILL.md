# Studio Skill for Agent Integration

Provides MCP-style tools for prompt engineering workflows. Enables AI agents to use the Prompt Studio pipeline through natural language tools.

## Overview

The `@prompt-studio/skill` package provides a skill system for AI agents to interact with the Prompt Studio pipeline. It exposes seven core tools that map to the pipeline stages and a library function for managing prompts.

The tools provide an MCP-style interface for prompt engineering workflows, enabling agents to:

1. Understand and analyze prompt requirements
2. Compile structured prompts to various targets
3. Critique and evaluate prompt quality
4. Refine prompts through natural-language feedback
5. Decompose complex tasks into chains
6. Manage prompts in a library
7. Execute test runs for quality validation

## Available Tools

### `studio_understand`

Analyzes user input to extract intent, constraints, preferences, gaps, and contradictions.

**Input:**

- `input` (string): The user's prompt or request to analyze

**Output:**

- `intent`: Identified user intent
- `constraints`: List of constraints found
- `preferences`: User preferences extracted
- `gaps`: Identified knowledge gaps
- `contradictions`: Any conflicting requirements

### `studio_compile`

Compiles a prompt request into a structured PromptIR.

**Input:**

- `intent` (string): The intent specification
- `constraints` (array): Required constraints
- `preferences` (array): User preferences
- `targets` (array): Target definitions for rendering
- `systemPrompt` (string, optional): System-level instructions

**Output:**

- `PromptIR` object ready for rendering

### `studio_critique`

Critiques a PromptIR or rendered output against quality criteria.

**Input:**

- `promptIR`: The prompt IR to critique
- `targets` (array): Target definitions
- `rubric` (object): Scoring rubric dimensions

**Output:**

- `CritiqueResult` with scores, issues, and recommendation

### `studio_refine`

Applies quick refinements to improve a prompt.

**Input:**

- `promptIR`: The prompt IR to refine
- `actions` (array): Quick action suggestions to apply
- `options` (object): Refinement options (e.g., maxTokens, strictness)

**Output:**

- Refined `PromptIR`

### `studio_decompose`

Breaks down a complex request into manageable sub-requests.

**Input:**

- `input` (string): Complex request to decompose
- `depth` (number, optional): Decomposition depth

**Output:**

- `steps`: Array of sub-requests
- `gaps`: Knowledge gaps between steps

### `studio_library`

Manages the prompt template library.

**Input:**

- `action` (string): 'list', 'get', 'save', or 'delete'
- `id` (string, optional): Prompt ID for get/delete
- `prompt` (object, optional): Prompt to save

**Output:**

- List of prompts or saved/operation result

### `studio_test`

Executes test runs for prompts with style profile application. Records results and metrics for quality validation.

**Input:**

- `input` (string): Input text to test with
- `promptId` (string, optional): ID of existing prompt to test
- `content` (string, optional): Prompt content to test
- `styleProfileId` (string, optional): Style profile ID to apply
- `targetId` (string, optional): Target to compile to
- `iterations` (number, optional): Number of test iterations (1-10, default: 1)
- `mode` ('quick' | 'guided', optional): Test execution mode
- `inputLanguage` (string, optional): Input language (default: 'en')
- `outputLanguage` (string, optional): Output language (default: 'en')

**Output:**

- `StudioTestResult` with test run ID, status, iterations, and results

## Resources

### `mcp://studio/targets`

Returns available target definitions for rendering.

### `mcp://studio/rubric`

Returns the default rubric for prompt evaluation.

### `mcp://studio/prompts`

Returns the prompt template library.

## Usage Example

```typescript
import {
  studio_understand,
  studio_compile,
  studio_critique,
} from "@prompt-studio/skill";

// Analyze user input
const understanding = await studio_understand({
  input: "Create a video explaining quantum computing for 10-year-olds",
});

// Compile prompt
const promptIR = await studio_compile({
  intent: understanding.data.intent,
  constraints: understanding.data.constraints,
  preferences: understanding.data.preferences,
  targets: [{ id: "hyperframes", version: "v1" }],
});

// Critique result
const critique = await studio_critique({
  promptIR: promptIR.data,
});
```

## Integration with MCP Servers

This skill package integrates with the MCP server implementation in `packages/mcp-server/src/index.ts`. The skill system provides:

1. **Tool abstraction layer**: Tools can be invoked directly via TypeScript or through MCP clients
2. **Type safety**: All inputs and outputs are strongly typed
3. **Pipeline consistency**: Maintains the same stage names as the underlying pipeline
4. **Resource access**: Provides access to targets, rubric, and prompt library via MCP resources

## Key Types

### `StudioToolName`

Union type of all available tool names:

```typescript
type StudioToolName =
  | "studio_understand"
  | "studio_compile"
  | "studio_critique"
  | "studio_refine"
  | "studio_decompose"
  | "studio_library"
  | "studio_test";
```

### `StudioToolCall`

Structure for invoking a tool:

```typescript
interface StudioToolCall {
  tool: StudioToolName;
  input: Record<string, unknown>;
}
```

### `StudioToolResult`

Structure returned from tool invocation:

```typescript
interface StudioToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  warnings?: string[];
}
```

### `CritiqueSummary`

Summary of critique results:

```typescript
interface CritiqueSummary {
  scores: Record<string, number>;
  totalScore: number;
  verdict: "pass" | "revise" | "fail";
  issues: Issue[];
  deterministicChecks: DeterministicCheckResult[];
}
```

## Helper Functions

- `formatResult(result)`: Format a tool result as string or JSON
- `isReadyForUse(critiqueResult)`: Check if critique passes
- `getQuickActionDescription(action)`: Get description for quick actions
- `isValidToolName(name)`: Type guard for tool name validation
- `formatTestResult(result)`: Format a test result as string or JSON
- `isTestCompleted(result)`: Check if a test run completed successfully
- `createTestConfig(input, options?)`: Create a Studio Test configuration

## Package Dependencies

- `@prompt-studio/core`: Core IR schema and types
- `@prompt-studio/pipeline`: Pipeline stage types and handlers

## Version

Current version: 0.1.8
Compatible with: IR Schema v1.0.0
