# Studio Tool Reference

## Pipeline Stage Mappings

| Tool Name           | Pipeline Stage | Description                                       |
| ------------------- | -------------- | ------------------------------------------------- |
| `studio_understand` | understand     | Extract intent, constraints, gaps from user input |
| `studio_compile`    | compile        | Convert parsed input to PromptIR                  |
| `studio_critique`   | critique       | Evaluate prompt quality against rubric            |
| `studio_refine`     | revise         | Apply improvements to prompt IR                   |
| `studio_decompose`  | decompose      | Break complex requests into steps                 |
| `studio_library`    | library        | Manage prompt templates                           |
| `studio_test`       | test           | Execute test runs for quality validation          |

## Resource URIs

| URI                    | Description                          |
| ---------------------- | ------------------------------------ |
| `mcp://studio/targets` | List of available target definitions |
| `mcp://studio/rubric`  | Default evaluation rubric            |
| `mcp://studio/prompts` | Prompt template library              |

## Error Codes

| Code            | Meaning                 | Resolution                  |
| --------------- | ----------------------- | --------------------------- |
| `invalid_input` | Input validation failed | Check required fields       |
| `stage_error`   | Pipeline stage failed   | See error details           |
| `not_ready`     | Tool not initialized    | Import and initialize first |

## Type Aliases

```typescript
type StudioToolName =
  | "studio_understand"
  | "studio_compile"
  | "studio_critique"
  | "studio_refine"
  | "studio_decompose"
  | "studio_library"
  | "studio_test";

type Verdict = "pass" | "revise" | "fail";

type ToolError = {
  code: "invalid_input" | "stage_error" | "not_ready";
  message: string;
  details?: unknown;
};

type StudioTestResult = {
  testRunId: string;
  promptId: string;
  iterations: number;
  completedIterations: number;
  status: "pending" | "running" | "completed" | "failed";
  results: StudioTestIteration[];
  traceId: string;
  createdAt: string;
  completedAt?: string;
};

type StudioTestIteration = {
  iteration: number;
  promptId: string;
  ir?: unknown;
  compiledAt?: string;
  styleApplied?: boolean;
  targetId?: string;
  outputLanguage?: string;
  status: "success" | "failed";
  error?: string;
};
```
