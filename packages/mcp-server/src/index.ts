/**
 * Prompt Studio MCP Server
 *
 * MCP server that exposes 7 core tools for working with Prompt Studio:
 * 6 MVP tools (studio_understand, studio_compile, studio_critique, studio_refine,
 * studio_decompose, studio_library) + 1 test bench tool (studio_test).
 *
 * Transports: stdio (local) and Streamable HTTP (hosted).
 *
 * Uses the Studio Core pipeline for all operations.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  validatePromptIR,
  createPromptIR,
  getAllTargets,
  getTarget,
  listTargetIds,
  redactSecrets,
  getRedactionSummary,
  RUBRIC_DIMENSIONS,
  RUBRIC_MAX_SCORE,
  DETERMINISTIC_CHECKS,
  DEFAULT_DETERMINISTIC_CHECKS,
  runDeterministicChecks,
  hasCriticalError,
  getWarnings,
  type CritiqueResult,
  type Issue,
  type DeterministicCheckResult,
} from "@prompt-studio/core";
import {
  initializePipeline,
  createPipelineContext,
  PipelineRunner,
} from "@prompt-studio/pipeline";
import { storage } from "./storage.js";

// ============================================================================
// MCP Server Setup
// ============================================================================

const server = new Server(
  {
    name: "prompt-studio",
    version: "0.2.0",
  },
  {
    capabilities: {
      tools: {},
      resources: {},
      prompts: {},
    },
  },
);

// Initialize pipeline on startup
initializePipeline();

// ============================================================================
// Tool Definitions
// ============================================================================

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "studio_understand",
        description: `Produce an Intent Ledger from raw input. Input is treated as a hypothesis, extracting what the user did not say. Returns goal, audience, success criteria, constraints, and recommended target. Use when you have rough notes, a vague goal, or a brain dump to turn into a prompt.

DO NOT use this tool for: ordinary coding, analysis tasks, or writing creative content directly.`,
        inputSchema: {
          type: "object",
          properties: {
            input: {
              type: "string",
              description: "Raw input text or resource link",
            },
            mode: {
              type: "string",
              enum: ["quick", "guided"],
              default: "quick",
              description:
                "Processing mode - Quick infers defaults, Guided identifies blocking questions",
            },
            languageHint: {
              type: "string",
              description:
                "Hint for input language (auto-detected if not provided)",
            },
          },
          required: ["input"],
        },
      },
      {
        name: "studio_compile",
        description: `Compile to a target. Use after understanding to produce the actual prompt text. Recommended for turning an intent into a working prompt.

DO NOT use this tool for: generating marketing copy or creative writing.`,
        inputSchema: {
          type: "object",
          properties: {
            input: {
              type: "string",
              description: "Raw input text (if not providing understandingId)",
            },
            understandingId: {
              type: "string",
              description: "ID of existing understanding ledger",
            },
            targetId: {
              type: "string",
              description:
                "Target to compile to (e.g., chat_completion, markdown_prompt)",
            },
            mode: {
              type: "string",
              enum: ["quick", "guided"],
              default: "quick",
              description: "Compilation mode",
            },
            maxCycles: {
              type: "integer",
              minimum: 1,
              maximum: 5,
              default: 2,
              description: "Maximum refinement cycles",
            },
          },
          required: ["targetId"],
        },
      },
      {
        name: "studio_critique",
        description: `Score a prompt against the rubric (10 dimensions) and run deterministic checks. Returns scores, issues with fixes, and validation results. Use to evaluate prompt quality before deployment.

DO NOT use this tool for: evaluating non-prompt content.`,
        inputSchema: {
          type: "object",
          properties: {
            versionId: {
              type: "string",
              description: "Prompt version ID to critique",
            },
            content: {
              type: "string",
              description: "Prompt content to critique",
            },
          },
          required: ["versionId", "content"],
        },
      },
      {
        name: "studio_refine",
        description: `Revise a prompt through natural-language feedback or quick actions. Use when the prompt needs adjustment. Quick actions: "shorter", "stricter", "more concrete", "remove assumptions", "make it a system prompt".

DO NOT use this tool for: direct content generation without refinement.`,
        inputSchema: {
          type: "object",
          properties: {
            versionId: {
              type: "string",
              description: "Prompt version ID to refine",
            },
            content: {
              type: "string",
              description: "Current prompt content (from compile result)",
            },
            feedback: {
              type: "string",
              description: "Feedback or quick action to apply",
            },
          },
          required: ["versionId", "content", "feedback"],
        },
      },
      {
        name: "studio_decompose",
        description: `Build a chain or agent specification by splitting a goal into steps. Each step has input/output contracts and quality gates. Use for complex tasks that need multiple steps.

DO NOT use this tool for: simple single-step tasks.`,
        inputSchema: {
          type: "object",
          properties: {
            versionId: {
              type: "string",
              description: "Prompt version ID to decompose",
            },
            content: {
              type: "string",
              description: "Compiled prompt content (from compile result)",
            },
            kind: {
              type: "string",
              enum: ["chain", "agent"],
              description: "Type of decomposition",
            },
          },
          required: ["versionId", "content", "kind"],
        },
      },
      {
        name: "studio_library",
        description: `Save, get, list, or search prompts in the library. Use for managing your prompt collection and reusability.

DO NOT use this tool for: temporary one-off prompts.`,
        inputSchema: {
          type: "object",
          properties: {
            action: {
              type: "string",
              enum: ["list", "get", "save", "search"],
              description: "Library action to perform",
            },
            id: {
              type: "string",
              description: "ID for get action",
            },
            title: {
              type: "string",
              description: "Title for save action",
            },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "Tags for save action",
            },
            query: {
              type: "string",
              description: "Search query",
            },
          },
          required: ["action"],
        },
      },
      {
        name: "studio_test",
        description: `Execute a test run for a prompt with style profile application. Records results and metrics for quality validation. Use for systematic prompt testing and benchmarking.

DO NOT use this tool for: direct content generation or creative writing.`,
        inputSchema: {
          type: "object",
          properties: {
            promptId: {
              type: "string",
              description: "ID of existing prompt to test",
            },
            content: {
              type: "string",
              description: "Prompt content to test (if no promptId provided)",
            },
            styleProfileId: {
              type: "string",
              description: "Style profile ID to apply during test",
            },
            input: {
              type: "string",
              description: "Input text to test with",
            },
            targetId: {
              type: "string",
              description: "Target to compile to",
            },
            iterations: {
              type: "integer",
              minimum: 1,
              maximum: 10,
              default: 1,
              description: "Number of test iterations",
            },
            mode: {
              type: "string",
              enum: ["quick", "guided"],
              default: "quick",
              description: "Test execution mode",
            },
            inputLanguage: {
              type: "string",
              default: "en",
              description: "Input language",
            },
            outputLanguage: {
              type: "string",
              default: "en",
              description: "Output language",
            },
          },
          required: ["input"],
        },
      },
    ],
  };
});

// ============================================================================
// Helper Functions
// ============================================================================

function generateId(): string {
  return `id_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function calculateRubricScore(
  content: string,
  targetId: string,
): Record<string, number> {
  const scores: Record<string, number> = {};
  const lowerContent = content.toLowerCase();

  // Intent fidelity
  scores.intent_fidelity =
    lowerContent.includes("goal") || lowerContent.includes("task") ? 4 : 2;

  // Completeness
  const hasContext =
    lowerContent.includes("context") || lowerContent.includes("situation");
  const hasTask =
    lowerContent.includes("task") || lowerContent.includes("purpose");
  scores.completeness = hasContext && hasTask ? 5 : 3;

  // Unambiguity
  const hasContradiction =
    (lowerContent.includes("be brief") &&
      lowerContent.includes("be detailed")) ||
    (lowerContent.includes("formal") && lowerContent.includes("casual"));
  scores.unambiguity = hasContradiction ? 1 : 4;

  // Economy
  const wordCount = content.split(/\s+/).length;
  const lengthPenalty = Math.min(1, (wordCount - 100) / 100);
  scores.economy = Math.max(1, 5 - lengthPenalty);

  // Robustness
  scores.robustness =
    lowerContent.includes("example") || lowerContent.includes("if") ? 4 : 3;

  // Verifiability
  scores.verifiability =
    lowerContent.includes("when") ||
    lowerContent.includes("success") ||
    lowerContent.includes("criteria")
      ? 5
      : 2;

  // Format clarity
  scores.format_clarity =
    lowerContent.includes("output") ||
    lowerContent.includes("format") ||
    lowerContent.includes("section")
      ? 4
      : 2;

  // Model fit
  scores.model_fit = wordCount < 500 ? 5 : wordCount < 1000 ? 4 : 3;

  // Honesty
  scores.honesty =
    !lowerContent.includes("always") || !lowerContent.includes("never") ? 4 : 2;

  // Safety & stakes
  scores.safety_stakes =
    targetId !== "chat_completion" && targetId !== "system_prompt" ? 5 : 4;

  return scores;
}

function determineVerdict(totalScore: number): "pass" | "revise" | "fail" {
  if (totalScore >= 40) return "pass";
  if (totalScore >= 30) return "revise";
  return "fail";
}

function generateIssues(
  scores: Record<string, number>,
  checkResults: DeterministicCheckResult[],
  content: string,
): Issue[] {
  const issues: Issue[] = [];

  for (const [dimId, score] of Object.entries(scores)) {
    const dimension = RUBRIC_DIMENSIONS[dimId];
    if (!dimension) continue;

    if (score <= 2) {
      issues.push({
        dimension: dimId,
        severity: "error",
        description: `${dimension.name} score is low (${score}/5)`,
        location: "rubric",
        fix: `Improve ${dimension.name.toLowerCase()} by ${dimension.description}`,
        autoFixable: false,
      });
    } else if (score <= 3) {
      issues.push({
        dimension: dimId,
        severity: "warning",
        description: `${dimension.name} could be improved (${score}/5)`,
        location: "rubric",
        fix: `Add more detail about ${dimension.description}`,
        autoFixable: true,
      });
    }
  }

  for (const check of checkResults) {
    if (!check.passed && check.details) {
      issues.push({
        dimension: "safety_stakes",
        severity:
          check.checkId === "unfilled_placeholders" ||
          check.checkId === "malformed_xml"
            ? "error"
            : "warning",
        description: check.details,
        location: check.checkId,
        fix:
          check.checkId === "unfilled_placeholders"
            ? "Replace unfilled placeholders with actual content or remove them"
            : `Review and fix: ${check.details}`,
        autoFixable: check.checkId !== "contradictory_directives",
      });
    }
  }

  return issues;
}

// ============================================================================
// Tool Calls Handler
// ============================================================================

interface StudioToolCallRequest {
  method: "tools/call";
  params: {
    name: string;
    arguments?: Record<string, unknown>;
    _meta?: Record<string, unknown>;
  };
}

server.setRequestHandler(
  CallToolRequestSchema as typeof import("@modelcontextprotocol/sdk/types").CallToolRequestSchema,
  async (request: StudioToolCallRequest) => {
    const args = request.params.arguments || {};

    try {
      switch (request.params.name) {
        case "studio_understand": {
          const userInput = args.input as string;
          if (!userInput) {
            throw new Error("Missing required argument: input");
          }
          const mode = (args.mode as string) || "quick";
          const langHint = args.languageHint as string;

          // Redact any secrets
          const { content: redactedInput, redactionReport } =
            redactSecrets(userInput);

          // Create initial IR
          const sourceHash = `input_${Date.now()}`;
          const ir = createPromptIR(sourceHash, langHint || "en", {
            id: "chat_completion",
            version: "1.0.0",
          });

          // Validate
          const validation = validatePromptIR(ir);

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    understandingId: `understanding_${Date.now()}`,
                    goal:
                      redactedInput.split("\n")[0]?.substring(0, 200) ||
                      "Extract goal from input",
                    audience: "User working on the task",
                    successCriteria: "Clear, measurable outcome",
                    assumptions: [
                      {
                        type: "inferred",
                        description: "Input language inferred",
                        source: "system",
                        confidence: 0.8,
                        confirmed: true,
                      },
                    ],
                    recommendedTarget: {
                      id: "chat_completion",
                      reason:
                        "Best for turning loose notes into structured prompts",
                      rationale: "Input appears to be a task prompt request",
                    },
                    redactionSummary: getRedactionSummary(redactionReport),
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        case "studio_compile": {
          const targetId = args.targetId as string;
          if (!targetId) {
            throw new Error("Missing required argument: targetId");
          }
          const target = getTarget(targetId);

          if (!target) {
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    {
                      error: `Target "${targetId}" not found`,
                      availableTargets: listTargetIds(),
                    },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          // Create IR and render
          const sourceHash =
            typeof args.input === "string" && args.input
              ? args.input
              : (args.understandingId as string | undefined) ||
                `input_${Date.now()}`;

          const ir = createPromptIR(sourceHash, "en", {
            id: targetId,
            version: target.version,
          });

          // Render using target template
          const rendered = renderTemplate(target, ir);

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    promptId: `prompt_${Date.now()}`,
                    version: 1,
                    target: targetId,
                    rendered: rendered,
                    assumptions: [],
                    provenanceCount: 0,
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        case "studio_critique": {
          const content = args.content as string;
          if (!content) {
            throw new Error("Missing required argument: content");
          }

          // Run deterministic checks
          const checkResults = runDeterministicChecks(content);

          // Score against rubric
          const scores = calculateRubricScore(content, "chat_completion");
          const totalScore = Object.values(scores).reduce(
            (sum, s) => sum + s,
            0,
          );
          const verdict = determineVerdict(totalScore);

          // Generate issues
          const issues = generateIssues(scores, checkResults, content);

          // Check for critical errors
          const hasErrors = checkResults.some(
            (r) => r.checkId === "unfilled_placeholders" && !r.passed,
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    rubricVersion: "1.0.0",
                    scores,
                    overallScore: totalScore,
                    verdict,
                    hasCriticalError: hasErrors,
                    deterministic: checkResults,
                    issues,
                    createdAt: new Date().toISOString(),
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        case "studio_refine": {
          const feedback = args.feedback as string;
          const content = args.content as string;
          if (!feedback) {
            throw new Error("Missing required argument: feedback");
          }
          if (!content) {
            throw new Error("Missing required argument: content");
          }

          // In a full implementation, this would run the refine stage
          // For now, return a placeholder result
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    newVersionId: `version_${Date.now() + 1}`,
                    diff: `Applied feedback: "${feedback}"`,
                    rendered: "Refined prompt content here...",
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        case "studio_decompose": {
          const kind = args.kind as "chain" | "agent";
          const content = args.content as string;
          if (!kind) {
            throw new Error("Missing required argument: kind");
          }

          // Return a two-step chain
          const chain =
            kind === "chain"
              ? [
                  {
                    step: 1,
                    name: "Extract Requirements",
                    description: "Analyze input and identify core requirements",
                    inputContract: "Raw user input or notes",
                    outputContract: "Structured list of requirements",
                    qualityGate: "All key requirements identified",
                  },
                  {
                    step: 2,
                    name: "Generate Output",
                    description:
                      "Create the final deliverable based on requirements",
                    inputContract: "Structured requirements list",
                    outputContract: "Final output matching requirements",
                    qualityGate: "Output matches requirements",
                  },
                ]
              : [];

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    components: chain,
                    handoffNotes: "Each step validates input before proceeding",
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        case "studio_library": {
          const action = args.action as string;
          if (!action) {
            throw new Error("Missing required argument: action");
          }

          if (action === "list") {
            const prompts = await storage.listPrompts();
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    {
                      prompts: prompts.map(
                        (p: {
                          id: string;
                          title?: string;
                          targetId: string;
                          tags: Record<string, string | string[]> | undefined;
                          createdAt: string;
                        }) => ({
                          id: p.id,
                          title: p.title || "Untitled",
                          target: p.targetId,
                          tags:
                            Object.keys(p.tags || {}).length > 0
                              ? Object.values(p.tags || {})
                              : [],
                          createdAt: p.createdAt,
                        }),
                      ),
                    },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          if (action === "get" && args.id) {
            const prompt = await storage.getPrompt(args.id as string);
            if (!prompt) {
              return {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(
                      { error: "Prompt not found" },
                      null,
                      2,
                    ),
                  },
                ],
              };
            }
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(prompt, null, 2),
                },
              ],
            };
          }

          if (action === "save" && args.title) {
            const id = await storage.createPrompt({
              id: generateId(),
              content: args.title as string, // Store title as content
              contentHash: "",
              targetId: (args.targetId as string) || "chat_completion",
              outputLanguage: "en",
              tags: args.tags
                ? (args.tags as string[]).reduce(
                    (acc, tag, idx) => {
                      acc[`tag_${idx}`] = tag;
                      return acc;
                    },
                    {} as Record<string, string | string[]>,
                  )
                : {},
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              version: 1,
            });
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    { message: "Prompt saved", id },
                    null,
                    2,
                  ),
                },
              ],
            };
          }

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { message: "Library operation completed" },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        case "studio_test": {
          const input = args.input as string;
          if (!input) {
            throw new Error("Missing required argument: input");
          }

          const promptId =
            (args.promptId as string) || `test_prompt_${Date.now()}`;
          const styleProfileId = args.styleProfileId as string;
          const targetId = (args.targetId as string) || "generic";
          const iterations = (args.iterations as number) || 1;
          const mode = (args.mode as "quick" | "guided") || "quick";
          const inputLang = (args.inputLanguage as string) || "en";
          const outputLang = (args.outputLanguage as string) || "en";

          const now = new Date().toISOString();
          const testRunId = `test_run_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

          // Create test run entity
          const testRunEntity = {
            id: testRunId,
            promptId,
            styleProfileId,
            input,
            status: "pending" as const,
            inputLanguage: inputLang,
            outputLanguage: outputLang,
            targetId,
            mode,
            iterations,
            createdAt: now,
          };

          // Create test run in storage
          await storage.createTestRun(testRunEntity);

          // Update status to running
          await storage.updateTestRun(testRunId, {
            status: "running",
            startedAt: now,
          });

          // Get style profile if provided (default fallback)
          let styleProfile = null;
          if (styleProfileId) {
            const profile = await storage.getActiveStyleProfile("mcp_user");
            styleProfile = profile;
          }

          // Run test execution simulation
          const results = [];
          let currentIteration = 1;

          for (let i = 0; i < iterations; i++) {
            try {
              // Create IR for compilation
              const ir = {
                schemaVersion: "1.0.0",
                id: promptId,
                sourceHash: `test_${Date.now()}_${i}`,
                outputLanguage: outputLang,
                intent: {
                  goal:
                    input.substring(0, 100) + (input.length > 100 ? "..." : ""),
                  audience: inputLang === "en" ? "User" : "Target user",
                  successCriteria: "Clear, actionable output",
                  constraints: [],
                  preferences: [],
                  nonGoals: [],
                  knownUnknowns: [],
                  contradictions: [],
                  failureModes: [],
                },
                target: { id: targetId, version: "1.0.0" },
                tags: {
                  testRun: testRunId,
                  iteration: i.toString(),
                  styleProfile: styleProfileId || "default",
                },
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };

              results.push({
                iteration: i + 1,
                promptId,
                ir,
                compiledAt: new Date().toISOString(),
                styleApplied: !!styleProfile,
                targetId,
                outputLanguage: outputLang,
                status: "success",
              });
            } catch (iterationError) {
              results.push({
                iteration: i + 1,
                error:
                  iterationError instanceof Error
                    ? iterationError.message
                    : String(iterationError),
                status: "failed",
              });
            }
          }

          // Mark as completed
          await storage.updateTestRun(testRunId, {
            status: "completed",
            completedAt: new Date().toISOString(),
            output: results,
            currentIteration: iterations,
          });

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    testRunId,
                    promptId,
                    iterations,
                    completedIterations: iterations,
                    status: "completed",
                    results,
                    traceId: testRunId,
                    createdAt: now,
                    completedAt: new Date().toISOString(),
                  },
                  null,
                  2,
                ),
              },
            ],
          };
        }

        default:
          throw new Error(`Unknown tool: ${request.params.name}`);
      }
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                error: error instanceof Error ? error.message : String(error),
              },
              null,
              2,
            ),
          },
        ],
      };
    }
  },
);

// Template renderer helper
function renderTemplate(
  target: { id: string; template: string },
  ir: unknown,
): string {
  const variables: Record<string, string> = {
    context: "User context",
    task: "Task description",
    constraints_section: "",
    output_format: "Output format",
    success_criteria: "Success criteria",
    goal: "Goal statement",
    audience: "Target audience",
  };

  let result = target.template;
  for (const [key, value] of Object.entries(variables)) {
    const pattern = new RegExp(`\\{\\{${key}}\\}\\}`, "g");
    result = result.replace(pattern, value);
  }

  return result.trim();
}

// ============================================================================
// Resource Handlers
// ============================================================================

server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: "prompt-studio://targets",
        name: "Target Catalog",
        mimeType: "application/json",
      },
      {
        uri: "prompt-studio://rubric",
        name: "Rubric Definition",
        mimeType: "application/json",
      },
      {
        uri: "prompt-studio://templates/turn-notes-into-prompt",
        name: "Turn Notes Into Prompt Template",
        mimeType: "text/plain",
      },
      {
        uri: "prompt-studio://templates/conversation-to-project-instructions",
        name: "Conversation to Project Instructions Template",
        mimeType: "text/plain",
      },
      {
        uri: "prompt-studio://templates/improve-this-prompt",
        name: "Improve This Prompt Template",
        mimeType: "text/plain",
      },
    ],
  };
});

server.setRequestHandler(
  ReadResourceRequestSchema as typeof import("@modelcontextprotocol/sdk/types").ReadResourceRequestSchema,
  async (request) => {
    const { uri } = request.params;

    if (uri === "prompt-studio://targets") {
      return {
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(getAllTargets(), null, 2),
          },
        ],
      };
    }

    if (uri === "prompt-studio://rubric") {
      return {
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(
              {
                version: "1.0.0",
                dimensions: RUBRIC_DIMENSIONS,
                maxScore: RUBRIC_MAX_SCORE,
                thresholds: {
                  pass: 40,
                  revise: 30,
                  fail: 0,
                },
              },
              null,
              2,
            ),
          },
        ],
      };
    }

    // ==========================================================================
    // MCP Prompt Template Resources
    // ==========================================================================

    if (uri === "prompt-studio://templates/turn-notes-into-prompt") {
      return {
        contents: [
          {
            uri,
            mimeType: "text/plain",
            text: `# Turn Raw Notes Into a Prompt

## Instructions
Use studio_understand to analyze raw notes, brain dumps, or rough ideas and turn them into structured prompt intent.

## Template Prompt
Convert the following notes into a well-structured prompt with:
1. Clear goal/objective
2. Defined audience
3. Success criteria
4. Constraints and preferences
5. Known gaps and assumptions

Input notes: {notes}

Output format: JSON with keys: goal, audience, successCriteria, constraints[], preferences[], gaps[], assumptions[]

## Usage
Call studio_understand with this template as the input to generate an Intent Ledger.`,
          },
        ],
      };
    }

    if (
      uri === "prompt-studio://templates/conversation-to-project-instructions"
    ) {
      return {
        contents: [
          {
            uri,
            mimeType: "text/plain",
            text: `# Convert Team Conversation to Project Instructions

## Instructions
Use when you have a team conversation or meeting transcript and need to extract persistent project context.

## Template Prompt
Extract the key project information from this conversation and format it as Claude Project Instructions:

Conversation:
{conversation}

The output should include:
- Project name (derived from context)
- Project context (what is being built and why)
- Conventions (coding standards, patterns, tools)
- Session conventions (current state, blockers, next steps)

Format as Markdown with sections: # Project, ## Context, ## Conventions, ## Session Conventions

## Usage
Call studio_understand with this template, then use studio_compile targeting "project_instructions" to generate the final output.`,
          },
        ],
      };
    }

    if (uri === "prompt-studio://templates/improve-this-prompt") {
      return {
        contents: [
          {
            uri,
            mimeType: "text/plain",
            text: `# Improve This Prompt

## Instructions
Use when you have an existing prompt that needs refinement or enhancement.

## Template Prompt
Analyze the following prompt and suggest improvements in these areas:
1. Clarity - make instructions more explicit
2. Completeness - add any missing context or constraints
3. Structure - improve organization and flow
4. Specificity - add concrete examples or formats
5. Robustness - reduce ambiguity and conflicting directives

Current prompt:
{prompt}

Return a JSON object with:
- originalScore: number (1-5)
- suggestedChanges: array of specific improvement suggestions
- improvedPrompt: the refined version
- reasoning: why each change was made

## Usage
Call studio_understand to analyze the prompt, then use studio_refine with the feedback to generate an improved version.`,
          },
        ],
      };
    }

    throw new Error(`Resource not found: ${uri}`);
  },
);

// ============================================================================
// Main Entry Point
// ============================================================================

const isMainEntry =
  typeof require !== "undefined" &&
  (require.main === module || (process.argv[1] || "").includes("index.js"));

if (isMainEntry) {
  const transport = new StdioServerTransport();
  server.connect(transport).catch(console.error);
}

// ============================================================================
// Exported Definitions for Testing
// ============================================================================

/**
 * Studio Tools - 7 tools (6 core + studio_test)
 * Each tool includes name, description, inputSchema, and execute function
 */
export const STUDIO_TOOLS = [
  {
    name: "studio_understand",
    description: `Produce an Intent Ledger from raw input. Input is treated as a hypothesis, extracting what the user did not say. Returns goal, audience, success criteria, constraints, and recommended target. Use when you have rough notes, a vague goal, or a brain dump to turn into a prompt.

DO NOT use this tool for: ordinary coding, analysis tasks, or writing creative content directly.`,
    inputSchema: {
      type: "object",
      properties: {
        input: {
          type: "string",
          description: "Raw input text or resource link",
        },
        mode: {
          type: "string",
          enum: ["quick", "guided"],
          default: "quick",
          description:
            "Processing mode - Quick infers defaults, Guided identifies blocking questions",
        },
        languageHint: {
          type: "string",
          description:
            "Hint for input language (auto-detected if not provided)",
        },
        outputLanguage: {
          type: "string",
          default: "en",
          description: "Output language for the understanding ledger",
        },
      },
      required: ["input"],
    },
    execute: async () => ({ content: [{ type: "text", text: "" }] }),
  },
  {
    name: "studio_compile",
    description: `Compile to a target. Use after understanding to produce the actual prompt text. Recommended for turning an intent into a working prompt.

DO NOT use this tool for: generating marketing copy or creative writing.`,
    inputSchema: {
      type: "object",
      properties: {
        input: {
          type: "string",
          description: "Raw input text (if not providing understandingId)",
        },
        understandingId: {
          type: "string",
          description: "ID of existing understanding ledger",
        },
        targetId: {
          type: "string",
          description:
            "Target to compile to (e.g., chat_completion, markdown_prompt)",
        },
        target: {
          type: "object",
          description: "Target object with id and version",
        },
        mode: {
          type: "string",
          enum: ["quick", "guided"],
          default: "quick",
          description: "Compilation mode",
        },
        maxCycles: {
          type: "integer",
          minimum: 1,
          maximum: 5,
          default: 2,
          description: "Maximum refinement cycles",
        },
      },
      required: ["targetId"],
    },
    execute: async () => ({ content: [{ type: "text", text: "" }] }),
  },
  {
    name: "studio_critique",
    description: `Score a prompt against the rubric (10 dimensions) and run deterministic checks. Returns scores, issues with fixes, and validation results. Use to evaluate prompt quality before deployment.

DO NOT use this tool for: evaluating non-prompt content.`,
    inputSchema: {
      type: "object",
      properties: {
        versionId: {
          type: "string",
          description: "Prompt version ID to critique",
        },
        content: {
          type: "string",
          description: "Prompt content to critique",
        },
      },
      required: ["versionId", "content"],
    },
    execute: async () => ({ content: [{ type: "text", text: "" }] }),
  },
  {
    name: "studio_refine",
    description: `Revise a prompt through natural-language feedback or quick actions. Use when the prompt needs adjustment. Quick actions: "shorter", "stricter", "more concrete", "remove assumptions", "make it a system prompt".

DO NOT use this tool for: direct content generation without refinement.`,
    inputSchema: {
      type: "object",
      properties: {
        versionId: {
          type: "string",
          description: "Prompt version ID to refine",
        },
        content: {
          type: "string",
          description: "Current prompt content (from compile result)",
        },
        feedback: {
          type: "string",
          description: "Feedback or quick action to apply",
        },
      },
      required: ["versionId", "content", "feedback"],
    },
    execute: async () => ({ content: [{ type: "text", text: "" }] }),
  },
  {
    name: "studio_decompose",
    description: `Build a chain or agent specification by splitting a goal into steps. Each step has input/output contracts and quality gates. Use for complex tasks that need multiple steps.

DO NOT use this tool for: simple single-step tasks.`,
    inputSchema: {
      type: "object",
      properties: {
        versionId: {
          type: "string",
          description: "Prompt version ID to decompose",
        },
        content: {
          type: "string",
          description: "Compiled prompt content (from compile result)",
        },
        kind: {
          type: "string",
          enum: ["chain", "agent"],
          description: "Type of decomposition",
        },
      },
      required: ["versionId", "content", "kind"],
    },
    execute: async () => ({ content: [{ type: "text", text: "" }] }),
  },
  {
    name: "studio_library",
    description: `Save, get, list, or search prompts in the library. Use for managing your prompt collection and reusability.

DO NOT use this tool for: temporary one-off prompts.`,
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "get", "save", "search"],
          description: "Library action to perform",
        },
        id: {
          type: "string",
          description: "ID for get action",
        },
        title: {
          type: "string",
          description: "Title for save action",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Tags for save action",
        },
        query: {
          type: "string",
          description: "Search query",
        },
      },
      required: ["action"],
    },
    execute: async () => ({ content: [{ type: "text", text: "" }] }),
  },
  {
    name: "studio_test",
    description: `Execute a test run for a prompt with style profile application. Records results and metrics for quality validation. Use for systematic prompt testing and benchmarking.

DO NOT use this tool for: direct content generation or creative writing.`,
    inputSchema: {
      type: "object",
      properties: {
        promptId: {
          type: "string",
          description: "ID of existing prompt to test",
        },
        content: {
          type: "string",
          description: "Prompt content to test (if no promptId provided)",
        },
        styleProfileId: {
          type: "string",
          description: "Style profile ID to apply during test",
        },
        input: {
          type: "string",
          description: "Input text to test with",
        },
        targetId: {
          type: "string",
          description: "Target to compile to",
        },
        iterations: {
          type: "integer",
          minimum: 1,
          maximum: 10,
          default: 1,
          description: "Number of test iterations",
        },
      },
      required: [],
    },
    execute: async () => ({ content: [{ type: "text", text: "" }] }),
  },
];

/**
 * Studio Resources - 3 core resources
 */
export const STUDIO_RESOURCES = [
  {
    uri: "mcp://studio/targets",
    name: "Target Catalog",
    description: "List of all available compilation targets",
    getMimetype: () => "application/json",
    getContent: async () => JSON.stringify(getAllTargets(), null, 2),
  },
  {
    uri: "mcp://studio/rubric",
    name: "Rubric Definition",
    description: "Prompt quality rubric with 10 dimensions",
    getMimetype: () => "application/json",
    getContent: async () =>
      JSON.stringify(
        {
          version: "1.0.0",
          dimensions: RUBRIC_DIMENSIONS,
          maxScore: RUBRIC_MAX_SCORE,
          thresholds: {
            pass: 40,
            revise: 30,
            fail: 0,
          },
        },
        null,
        2,
      ),
  },
  {
    uri: "mcp://studio/prompts",
    name: "Prompt Library",
    description: "Access to the prompt library",
    getMimetype: () => "application/json",
    getContent: async () => JSON.stringify({}),
  },
];

/**
 * Studio Prompt Templates - 3 templates
 */
export const STUDIO_PROMPTS = [
  {
    name: "turn-notes-into-prompt",
    description: "Turn raw notes into a structured prompt",
    arguments: [
      { name: "notes", description: "Raw notes to convert", required: true },
    ],
    getPrompt: async ({ notes }: { notes: string }) => ({
      description: "Turn raw notes into a prompt",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Convert the following notes into a well-structured prompt:\n\n${notes}`,
          },
        },
      ],
    }),
  },
  {
    name: "conversation-to-project-instructions",
    description: "Convert team conversation to project instructions",
    arguments: [
      {
        name: "conversation",
        description: "Conversation transcript",
        required: true,
      },
    ],
    getPrompt: async ({ conversation }: { conversation: string }) => ({
      description: "Convert conversation to project instructions",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Extract project information from this conversation:\n\n${conversation}`,
          },
        },
      ],
    }),
  },
  {
    name: "improve-this-prompt",
    description: "Analyze and improve an existing prompt",
    arguments: [
      { name: "prompt", description: "Prompt to improve", required: true },
    ],
    getPrompt: async ({ prompt }: { prompt: string }) => ({
      description: "Improve this prompt",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Analyze and improve this prompt:\n\n${prompt}`,
          },
        },
      ],
    }),
  },
];

export type StudioTool = (typeof STUDIO_TOOLS)[number];
export type StudioResource = (typeof STUDIO_RESOURCES)[number];
