/**
 * Gap Resolution Stage
 *
 * Analyzes and fills gaps in the prompt request.
 * Resolves unknowns, infers defaults, and prepares the IR for compilation.
 * May generate blocking questions in guided mode.
 */

import type {
  PromptIR,
  StageInput,
  StageOutput,
  Intent,
  Gap,
  Assumption,
} from "@prompt-studio/core";
import type { PipelineContext, StageId, BlockingQuestion } from "../types.js";
import { STAGES, createCacheKey } from "../types.js";
import { IR_SCHEMA_VERSION } from "@prompt-studio/core";

interface GapResolution {
  gapId: string;
  description: string;
  resolved: boolean;
  resolutionType: "default" | "user_input" | "inferred" | "cannot_resolve";
  resolvedValue?: string;
  confidence: number;
  source: "system" | "user" | "inferred";
}

interface GapResolutionResult {
  schemaVersion: typeof IR_SCHEMA_VERSION;
  id: string;
  sourceHash: string;
  outputLanguage: string;
  intent: Intent;
  target: { id: string; version: string };
  tags: Record<string, string | string[]>;
  createdAt: string;
  updatedAt: string;
  gapResolutionVersion: string;
  resolvedGaps: GapResolution[];
  blockingQuestions: BlockingQuestion[];
  irReady: boolean;
}

/**
 * Standard default values for common gaps
 */
const DEFAULT_VALUES: Record<string, string> = {
  target_audience: "helpful AI assistant",
  output_style: "clear and concise",
  complexity_level: "intermediate",
  output_format: "text",
  context_depth: "sufficient context provided",
  verification_required: "no",
  tone: "professional",
  length_preference: "adequate",
};

/**
 * Check if a gap can be auto-resolved with a default
 */
function canAutoResolve(gapDescription: string): {
  canResolve: boolean;
  defaultValue?: string;
  confidence: number;
} {
  const lowerDesc = gapDescription.toLowerCase();

  // Check for direct matches in defaults
  for (const [key, value] of Object.entries(DEFAULT_VALUES)) {
    if (lowerDesc.includes(key.replace(/_/g, " "))) {
      return {
        canResolve: true,
        defaultValue: value,
        confidence: 0.8,
      };
    }
  }

  // Pattern-based resolution
  const patterns: Array<[RegExp, string, number]> = [
    [/audience/i, "helpful AI assistant", 0.7],
    [/style/i, "clear and concise", 0.7],
    [/format/i, "text", 0.8],
    [/tone/i, "professional", 0.7],
    [/complexity/i, "intermediate", 0.6],
    [/length/i, "adequate", 0.7],
    [/depth/i, "sufficient context provided", 0.6],
    [/verify/i, "no", 0.7],
  ];

  for (const [pattern, defaultValue, confidence] of patterns) {
    if (pattern.test(gapDescription)) {
      return { canResolve: true, defaultValue, confidence };
    }
  }

  return { canResolve: false, confidence: 0.1 };
}

/**
 * Generate a blocking question for user input
 */
function generateBlockingQuestion(gapDescription: string): string {
  const lowerDesc = gapDescription.toLowerCase();

  const questionTemplates: Array<[RegExp, string]> = [
    [/audience/, "Who is the primary audience for this prompt?"],
    [/style/, "What tone or style should the output have?"],
    [/format/, "What output format is expected (text, JSON, XML, etc.)?"],
    [/complexity/, "What level of detail/complexity is needed?"],
    [/length/, "What length is appropriate for this task?"],
    [/context/, "What additional context should be provided?"],
    [/verification/, "Should there be verification steps before finalizing?"],
    [/tone/, "What tone should be used (formal, casual, technical, etc.)?"],
    [/depth/, "How much background/context should be included?"],
    [/default/i, "Please clarify: " + gapDescription],
  ];

  for (const [pattern, question] of questionTemplates) {
    if (pattern.test(lowerDesc)) {
      return question;
    }
  }

  return `Please clarify: ${gapDescription}`;
}

/**
 * Resolve a single gap
 */
function resolveGap(
  gap: Gap,
  mode: "quick" | "guided",
  context: PipelineContext,
): { resolution: GapResolution; blockingQuestion?: string } {
  const resolution: GapResolution = {
    gapId: `gap_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    description: gap.description,
    resolved: false,
    resolutionType: "cannot_resolve",
    confidence: 0,
    source: "system",
  };

  // First, try to auto-resolve with defaults
  const autoResolution = canAutoResolve(gap.description);

  if (autoResolution.canResolve && mode === "quick") {
    resolution.resolved = true;
    resolution.resolutionType = "default";
    resolution.resolvedValue = autoResolution.defaultValue;
    resolution.confidence = autoResolution.confidence;
    resolution.source = "system";
    return { resolution };
  }

  // If guided mode or cannot auto-resolve, generate a blocking question
  if (mode === "guided" && gap.blocking) {
    const blockingQuestion = generateBlockingQuestion(gap.description);
    resolution.source = "user";
    resolution.confidence = 0.1;
    return { resolution, blockingQuestion };
  } else if (mode === "guided" && !gap.blocking) {
    // Non-blocking gap - still try to infer
    if (autoResolution.canResolve) {
      resolution.resolved = true;
      resolution.resolutionType = "inferred";
      resolution.resolvedValue = autoResolution.defaultValue;
      resolution.confidence = autoResolution.confidence;
      resolution.source = "inferred";
    } else {
      const blockingQuestion = generateBlockingQuestion(gap.description);
      resolution.confidence = 0.2;
      return { resolution, blockingQuestion };
    }
  } else {
    // Quick mode - use best available inference
    if (autoResolution.canResolve) {
      resolution.resolved = true;
      resolution.resolutionType = "inferred";
      resolution.resolvedValue = autoResolution.defaultValue;
      resolution.confidence = autoResolution.confidence;
      resolution.source = "inferred";
    } else {
      // Mark as unresolved but note it
      resolution.resolved = false;
      resolution.resolutionType = "cannot_resolve";
      resolution.confidence = 0.1;
    }
  }

  return { resolution };
}

/**
 * Update intent with gap resolutions
 */
function updateIntentWithResolutions(
  intent: Intent,
  resolutions: GapResolution[],
): Intent {
  const updatedConstraints = [...intent.constraints];
  const updatedPreferences = [...intent.preferences];
  const updatedGaps = [...intent.knownUnknowns];

  for (const r of resolutions) {
    if (r.resolved && r.resolvedValue) {
      // Add as a validated constraint or preference based on confidence
      const constraint = {
        description: r.description,
        source: r.source === "user" ? ("inferred" as const) : r.source,
        confidence: r.confidence,
      };

      if (r.confidence >= 0.7) {
        updatedConstraints.push({ ...constraint, source: "inferred" as const });
      } else {
        updatedPreferences.push({
          ...(constraint as any),
          weight: Math.round(r.confidence * 10),
        });
      }
    }
  }

  return {
    ...intent,
    constraints: updatedConstraints,
    preferences: updatedPreferences,
    knownUnknowns: updatedGaps,
  };
}

/**
 * Stage handler for Gap Resolution stage
 */
export const gapResolutionStage = {
  id: "gap_resolution" as const,

  async run(
    input: StageInput<PromptIR>,
    context: PipelineContext,
  ): Promise<StageOutput<PromptIR>> {
    const ir = input.ir;
    const intent = ir.intent;
    const gaps: Gap[] = ir.intent.knownUnknowns || [];
    const mode: "quick" | "guided" = context.mode;

    // Track blocking questions for guided mode
    const blockingQuestions: BlockingQuestion[] = [];

    // Resolve each gap
    const resolutions: GapResolution[] = [];

    for (const gap of gaps) {
      const result = resolveGap(gap, mode, context);
      resolutions.push(result.resolution);

      if (result.blockingQuestion) {
        const bq: BlockingQuestion = {
          id: result.resolution.gapId,
          question: result.blockingQuestion,
          hasDefault: false,
        };
        blockingQuestions.push(bq);
      }
    }

    // Check if IR is ready for compilation
    const unresolvedBlockingGaps = gaps.filter(
      (g, i) =>
        g.blocking &&
        (!resolutions[i].resolved ||
          resolutions[i].resolutionType === "cannot_resolve"),
    );

    const irReady = unresolvedBlockingGaps.length === 0 || mode === "quick";

    // Update intent with resolved gaps
    const updatedIntent = updateIntentWithResolutions(intent, resolutions);

    // Build gap resolution result
    const result: GapResolutionResult = {
      schemaVersion: "1.0.0" as const,
      id: input.ir.id,
      sourceHash: input.ir.sourceHash,
      outputLanguage: input.ir.outputLanguage,
      intent: updatedIntent,
      target: input.ir.target,
      tags: {
        ...input.ir.tags,
        gap_resolved_at: new Date().toISOString(),
        gap_resolution_version: "1.0.0",
        gaps_resolved: String(resolutions.filter((r) => r.resolved).length),
        gaps_total: String(gaps.length),
      },
      createdAt: input.ir.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      gapResolutionVersion: "1.0.0",
      resolvedGaps: resolutions,
      blockingQuestions,
      irReady,
    };

    // Add assumptions about gap resolution
    const assumptionCount = resolutions.filter((r) => r.resolved).length;
    const isQuickMode = mode === "quick";
    const assumptions: Assumption[] = [
      {
        type: "inferred",
        description: `Gap resolution completed: ${assumptionCount}/${gaps.length} gaps resolved`,
        source: "pipeline",
        confidence: irReady ? 0.9 : 0.6,
        confirmed: irReady || isQuickMode,
      },
    ];

    // Add blocking questions to context
    if (blockingQuestions.length > 0) {
      context.blockingQuestions = blockingQuestions.map((bq, i) => ({
        id: `bq_${i + 1}`,
        question: bq.question,
        hasDefault: bq.hasDefault,
        defaultValue: bq.defaultValue,
      }));
    }

    return {
      ir: result,
      assumptions,
    };
  },

  cacheKey: (ir: PromptIR): string => {
    return createCacheKey(STAGES.GAP_RESOLUTION, ir, ir.outputLanguage);
  },

  cacheable: true,
  timeoutMs: 5000,
};
