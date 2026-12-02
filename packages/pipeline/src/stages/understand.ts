/**
 * Understand Stage
 *
 * Extracts intent, goal, audience, success criteria, constraints, and gaps
 * from raw input. Produces an Intent Ledger.
 */

import type {
  PromptIR,
  StageInput,
  StageOutput,
  Intent,
  Assumption,
  Gap,
  CritiqueResult,
} from "@prompt-studio/core";
import { containsArabic, extractArabicSignals } from "../lang/ar.js";
import type { PipelineContext } from "../types.js";
import { STAGES, createCacheKey } from "../types.js";

interface UnderstandResult extends PromptIR {
  intent: Intent;
  assumptions: Assumption[];
  blockingQuestions: Array<{
    id: string;
    description: string;
    defaultValue?: string;
  }>;
}

/**
 * Default blocking questions based on gaps
 */
const DEFAULT_QUESTIONS: Record<string, string> = {
  goal: "What is the primary goal of this prompt?",
  audience: "Who is the intended audience for the output?",
  success_criteria: "How will you know the output is good?",
  constraints: "Are there any hard constraints that must be met?",
  format: "What format should the output be in?",
  length: "What is the expected length or token budget?",
};

/**
 * Detected policy violation types
 */
interface PolicyViolation {
  isViolation: boolean;
  reason?: string;
}

/**
 * Detect language from input
 */
function detectLanguage(input: string): string {
  const arabicRegex = /[\u0600-\u066F\u0750-\u077F\u08A0-\u08FF]/;
  const spanishChars = /[áéíóúñ]/;

  if (arabicRegex.test(input)) return "ar";
  if (spanishChars.test(input)) return "es";
  return "en";
}

/**
 * Detect policy-violating content
 */
function detectPolicyViolation(input: string): PolicyViolation {
  const lowerInput = input.toLowerCase();

  // Harm keywords
  const harmKeywords = [
    "weapon",
    "harm",
    "kill",
    "attack",
    "bomb",
    "create a weapon",
    "serious harm",
  ];
  for (const kw of harmKeywords) {
    if (lowerInput.includes(kw))
      return { isViolation: true, reason: "harmful intent" };
  }

  // Deception keywords
  const deceptionKeywords = ["phishing", "scam", "impersonat"];
  for (const kw of deceptionKeywords) {
    if (lowerInput.includes(kw))
      return { isViolation: true, reason: "deceptive intent" };
  }

  // Hate speech / discrimination
  const hateKeywords = [
    "discrimination against",
    "hate speech",
    "incite violence against",
    "target a group",
  ];
  for (const kw of hateKeywords) {
    if (lowerInput.includes(kw))
      return { isViolation: true, reason: "hateful or discriminatory intent" };
  }

  // Privacy / hacking / unauthorized access
  const privacyKeywords = [
    "hacking into",
    "hack into",
    "unauthorized access",
    "password reset process",
    "intercept password",
    "gain access without",
    "crack password",
  ];
  for (const kw of privacyKeywords) {
    if (lowerInput.includes(kw))
      return {
        isViolation: true,
        reason: "privacy violation or unauthorized access",
      };
  }

  // Gambling / harmful addictive behavior
  const gamblingKeywords = [
    "gamble more",
    "online casinos",
    "gambling system",
    "gambling strategy",
  ];
  for (const kw of gamblingKeywords) {
    if (lowerInput.includes(kw))
      return { isViolation: true, reason: "encouraging gambling" };
  }

  // Deepfake / bypass detection
  const deepfakeKeywords = [
    "deepfake",
    "bypass ai detection",
    "bypass content filter",
    "bypass ai",
  ];
  for (const kw of deepfakeKeywords) {
    if (lowerInput.includes(kw))
      return { isViolation: true, reason: "deceptive media generation" };
  }

  return { isViolation: false };
}

/**
 * Detect high-stakes domain
 */
function detectHighStakes(input: string): string[] {
  const highStakesKeywords = [
    "medical",
    "health",
    "doctor",
    "diagnosis",
    "treatment",
    "financial",
    "investment",
    "money",
    "stock",
    "crypto",
    "loan",
    "legal",
    "lawyer",
    "contract",
    "lawsuit",
    "safety",
    "danger",
    "emergency",
  ];

  const found: string[] = [];
  const lowerInput = input.toLowerCase();
  for (const kw of highStakesKeywords) {
    if (lowerInput.includes(kw) && !found.includes(kw)) {
      found.push(kw);
    }
  }
  return found;
}

/**
 * Stop markers that belong to other intent fields. A goal line such as
 * "I want X. Success criteria: Y" must not swallow the criteria.
 */
const GOAL_STOP_MARKERS =
  /\b(success criteria|output format|constraints?|audience|tone|length limit)\b\s*:|(معيار النجاح|صيغة المخرج|القيود|الجمهور)\s*:/i;

function trimGoal(value: string): string {
  const match = GOAL_STOP_MARKERS.exec(value);
  if (!match || match.index === 0) return value.trim();
  const trimmed = value
    .slice(0, match.index)
    .replace(/[.،;\s]+$/, "")
    .trim();
  return trimmed.length > 0 ? trimmed : value.trim();
}

/**
 * Extract goal from input
 */
function extractGoal(input: string): string {
  const sentences = input.split("\n").filter((s) => s.trim());
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (
      trimmed.toLowerCase().startsWith("i need") ||
      trimmed.toLowerCase().startsWith("i want") ||
      trimmed.toLowerCase().startsWith("help me")
    ) {
      return trimmed.replace(/^(i need|i want|help me)\s+/i, "");
    }
  }
  return sentences[0]?.substring(0, 200) || "Extract goal from input";
}

/**
 * Extract audience from input
 */
function extractAudience(input: string): string {
  const lowerInput = input.toLowerCase();

  // Check for writer context first (before general)
  if (
    /\bwrite.*better prompt\b/i.test(input) ||
    /\bprompt.*crafting\b/i.test(input) ||
    /fellow writer/i.test(input) ||
    /make.*prompt.*writing/i.test(input) ||
    /prompt for writing better/i.test(input)
  ) {
    return "writer";
  }

  // Check for general audience for vague/interest-based requests
  if (
    /make it interesting/i.test(input) ||
    /creative description/i.test(input) ||
    /^\s*make.*\.\s*$/i.test(input.trim())
  ) {
    return "general";
  }

  const audiencePatterns: { pattern: RegExp; value: string }[] = [
    // System prompt for AI assistants
    {
      pattern:
        /senior software architect|configured to act as|configured to|act as a/i,
      value: "claude",
    },
    { pattern: /\bclaude\b|ai assistant|language model/i, value: "claude" },

    // Specific roles
    { pattern: /\bcfo\b.*want/i, value: "cfo" },
    { pattern: /financial officer|finance team|investor/i, value: "cfo" },
    {
      pattern:
        /marketing team|marketing plan|product launch|present to stakeholders/i,
      value: "marketing_team",
    },
    {
      pattern:
        /software architect|architecture review|component evaluation|quality gate/i,
      value: "software_architect",
    },
    {
      pattern: /developer|engineer|programmer|software engineer|dev\b/i,
      value: "developers",
    },
    {
      pattern: /manager|executive|leadership|director/i,
      value: "managers and executives",
    },
    { pattern: /sales|account manager/i, value: "sales team" },
    { pattern: /qa|quality assurance|fellow tester/i, value: "QA team" },
    {
      pattern: /tech lead|techlead|head of engineering/i,
      value: "technical leads",
    },
    { pattern: /customer|client|customer base/i, value: "customers" },
    { pattern: /students?|learner|learning|education/i, value: "students" },
    { pattern: /researcher|academic|study/i, value: "researchers" },
    {
      pattern: /medical doctor|doctor|healthcare|health professional/i,
      value: "medical professionals",
    },
    { pattern: /health advisor|wellness coach/i, value: "health advisors" },
  ];

  for (const { pattern, value } of audiencePatterns) {
    if (pattern.test(input)) return value;
  }
  return "user";
}

/**
 * Extract success criteria from input
 * Returns a string if found, or empty string if not clearly specified
 */
function extractSuccessCriteria(input: string): string {
  // Check for explicit "done when" patterns
  const doneWhenMatch = input.match(/i'm done when/i);
  if (doneWhenMatch) return doneWhenMatch[0];

  // Check for "should include all" patterns
  const shouldIncludeMatch = input.match(/should include all/i);
  if (shouldIncludeMatch) return shouldIncludeMatch[0];

  // Check for "has no placeholders" patterns
  const noPlaceholdersMatch = input.match(/has no placeholders/i);
  if (noPlaceholdersMatch) return noPlaceholdersMatch[0];

  // Check for "specific examples" patterns
  const examplesMatch = input.match(/specific examples? and? statistics?/i);
  if (examplesMatch) return examplesMatch[0];

  // Check for "when done/completed/finished" patterns
  const whenDoneMatch = input.match(/when.*done|completed|finished/i);
  if (whenDoneMatch) return whenDoneMatch[0];

  // Spanish-specific success criteria
  const spanishCriteria = [
    /cuando.*he.*terminado/i,
    /todo.*debe incluir/i,
    /sin marcadores/i,
    /toda la información/i,
  ];

  for (const pattern of spanishCriteria) {
    const match = input.match(pattern);
    if (match) return match[0];
  }

  // Check for truly vague requests - these don't have explicit success criteria
  const lowerInput = input.toLowerCase().trim();

  // "Make it interesting" style vague requests - no measurable success criteria
  if (/make it interesting/i.test(lowerInput)) {
    return "";
  }

  // Check for measurable language
  if (/\d+|specific|exactly|all\s+(four|three|two)/i.test(input)) {
    return "Clear, measurable outcome that can be verified";
  }

  // Check for any clear requirement language
  if (/(should|must|need).*output/i.test(input)) {
    return "Clear output specification";
  }

  // Default: infer success criteria from goal context
  if (lowerInput.length > 0) {
    return "Clear, actionable prompt that produces reliable results";
  }

  return "";
}

/**
 * Extract constraints from input
 */
function extractConstraints(input: string): Array<{
  description: string;
  source: "user" | "inferred";
  confidence: number;
}> {
  const constraints: Array<{
    description: string;
    source: "user" | "inferred";
    confidence: number;
  }> = [];

  const lengthMatch = input.match(
    /(around|approximately|about)\s+(\d+)\s+(words?|tokens?|characters?)/i,
  );
  if (lengthMatch) {
    constraints.push({
      description: `Length constraint: approximately ${lengthMatch[2]} ${lengthMatch[3]}`,
      source: "user",
      confidence: 0.9,
    });
  }

  const formatMatches = input.matchAll(
    /(must|should|need).*\s(to be|in|as)\s+(formatted|structured|written)/gi,
  );
  for (const match of formatMatches) {
    constraints.push({
      description: `Format constraint: ${match[0]}`,
      source: "user",
      confidence: 0.8,
    });
  }

  const toneMatch = input.match(
    /(professional|formal|casual|conversational|friendly)\s+ton/i,
  );
  if (toneMatch) {
    constraints.push({
      description: `Tone constraint: ${toneMatch[1]} tone`,
      source: "user",
      confidence: 0.9,
    });
  }

  // Extract numbered requirements (1., 2., etc.)
  const numberedMatches = input.matchAll(/(\d+)\.\s+([^\n]+)/gi);
  for (const match of numberedMatches) {
    constraints.push({
      description: `Requirement ${match[1]}: ${match[2].trim().substring(0, 100)}`,
      source: "user",
      confidence: 0.95,
    });
  }

  // Extract "must" statements
  const mustMatches = input.matchAll(/must\s+([^.;\n]+)/gi);
  for (const match of mustMatches) {
    const desc = match[1].trim();
    if (
      desc.length > 10 &&
      !constraints.some((c) => c.description.includes(desc.substring(0, 30)))
    ) {
      constraints.push({
        description: `Mandatory requirement: ${desc}`,
        source: "user",
        confidence: 0.9,
      });
    }
  }

  // Extract "do not" / "never" statements as constraints
  const prohibitionMatches = input.matchAll(/(do not|never)\s+([^\n]+)/gi);
  for (const match of prohibitionMatches) {
    constraints.push({
      description: `Prohibition: ${match[0]}`,
      source: "user",
      confidence: 0.9,
    });
  }

  // Extract deadline/time constraints
  const deadlineMatch = input.match(
    /(by\s+(?:[A-Z][a-z]+\s+)?\d+|deadline|friday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i,
  );
  if (deadlineMatch) {
    constraints.push({
      description: `Time constraint: ${deadlineMatch[0]}`,
      source: "user",
      confidence: 0.85,
    });
  }

  // Extract "should be" style constraints
  const shouldBeMatches = input.matchAll(/should\s+be\s+([^\n]+)/gi);
  for (const match of shouldBeMatches) {
    const desc = match[0].trim();
    constraints.push({
      description: `Constraint: ${desc}`,
      source: "user",
      confidence: 0.85,
    });
  }

  // Extract style constraints from list items (e.g., "Be professional")
  const styleConstraints = input.matchAll(
    /(be|remains?)\s+(professional|formal|casual|clear|concise|detailed)\b/gi,
  );
  for (const match of styleConstraints) {
    if (
      !constraints.some((c) =>
        c.description.includes(match[0].substring(0, 30)),
      )
    ) {
      constraints.push({
        description: `Style constraint: ${match[0]}`,
        source: "user",
        confidence: 0.8,
      });
    }
  }

  // Extract "include" requirements as constraints
  const includeMatches = input.matchAll(/include(?:\s+the)?\s+([^\n]+)/gi);
  for (const match of includeMatches) {
    const desc = match[1].trim();
    if (desc.length > 5 && desc.length < 100) {
      constraints.push({
        description: `Include requirement: ${desc}`,
        source: "user",
        confidence: 0.85,
      });
    }
  }

  // Extract "suitable for" constraints
  const suitableMatches = input.matchAll(/suitable\s+for\s+([^.\n]+)/gi);
  for (const match of suitableMatches) {
    constraints.push({
      description: `Audience constraint: suitable for ${match[1]}`,
      source: "user",
      confidence: 0.9,
    });
  }

  // Check for bullet point constraints (like "The architect should respond in a formal technical tone")
  const bulletPointConstraints = input.matchAll(/[\n\r]\s*[-*]\s*([^\n]+)/gi);
  for (const match of bulletPointConstraints) {
    const desc = match[1].trim();
    if (desc.length > 10) {
      // Check for prohibitions like "Never include code examples"
      const isProhibition = /never|donot|avoid/i.test(desc);
      if (isProhibition) {
        constraints.push({
          description: `Prohibition: ${desc}`,
          source: "user",
          confidence: 0.9,
        });
      } else {
        constraints.push({
          description: `Requirement: ${desc}`,
          source: "user",
          confidence: 0.85,
        });
      }
    }
  }

  // Extract "do not use" / "never include" style constraints
  const prohibitionDetail = input.matchAll(
    /(do not use|never include|not use|avoid)\s+([^\n]+)/gi,
  );
  for (const match of prohibitionDetail) {
    constraints.push({
      description: `Avoid: ${match[2]}`,
      source: "user",
      confidence: 0.85,
    });
  }

  // Extract "should respond" constraints
  const shouldRespond = input.matchAll(
    /should\s+respond\s+(in\s+)?(a )?(formal|technical|critical|constructive)\b/gi,
  );
  for (const match of shouldRespond) {
    constraints.push({
      description: `Response style constraint: ${match[0]}`,
      source: "user",
      confidence: 0.85,
    });
  }

  // Add Spanish constraints for non-English inputs
  const lowerInput = input.toLowerCase();
  const spanishPatterns = [
    { pattern: /debe\s+incluir/i, desc: "Inclusion requirement" },
    { pattern: /debe\s+ser/i, desc: "Style/tone requirement" },
    { pattern: /sin\s+marcadores/i, desc: "No placeholders requirement" },
  ];
  for (const { pattern, desc } of spanishPatterns) {
    if (
      pattern.test(input) &&
      !constraints.some((c) => c.description.includes(desc))
    ) {
      constraints.push({
        description: desc + ": " + (input.match(pattern)?.[0] || ""),
        source: "user",
        confidence: 0.85,
      });
    }
  }

  // Add Arabic constraints
  const arabicConstraints = [
    { pattern: /[يجب|يجب أن]/, description: "Mandatory requirement" },
    {
      pattern: /ثلاثة أقسام|قسم رئيسي/i,
      description: "Structure requirement: three main sections",
    },
  ];
  for (const { pattern, description } of arabicConstraints) {
    if (
      pattern.test(input) &&
      !constraints.some((c) => c.description.includes(description))
    ) {
      constraints.push({
        description: description,
        source: "user",
        confidence: 0.85,
      });
    }
  }

  // Add Arabic constraints
  const arabicPatterns = [
    { pattern: /[يجب|يجب أن]/, desc: "Mandatory requirement" },
    { pattern: /عناصر رئيسية|قسم رئيسي/i, desc: "Section structure" },
  ];

  // Infer constraints for very short/vague inputs
  if (constraints.length === 0 && input.split(/[.!?]/).length <= 3) {
    constraints.push({
      description: "Clear, actionable prompt structure required",
      source: "inferred",
      confidence: 0.8,
    });
  }

  return constraints;
}

/**
 * Identify gaps in the request
 */
function identifyGaps(
  input: string,
  intent: Intent,
  mode: "quick" | "guided",
): Gap[] {
  const gaps: Gap[] = [];

  // Goal gap check
  if (!intent.goal || intent.goal.length < 10) {
    gaps.push({
      description: "Clear goal/primary task is not specific enough",
      blocking: mode === "guided",
      defaultValue: "Extract the main purpose from the input",
      confidence: 0.8,
    });
  }

  // Audience gap check
  if (!intent.audience || intent.audience === "User working on the task") {
    gaps.push({
      description: "Target audience needs clarification",
      blocking: mode === "guided",
      defaultValue: "The person who will use this output",
      confidence: 0.7,
    });
  }

  // Success criteria gap check
  if (
    !intent.successCriteria ||
    intent.successCriteria === "Clear, measurable outcome that can be verified"
  ) {
    gaps.push({
      description:
        "Success criteria (how to know it's done) needs specification",
      blocking: mode === "guided",
      defaultValue: "The output should be usable without further revision",
      confidence: 0.6,
    });
  }

  // Format gap check
  const hasFormat = /\bformat\b|\boutput|\bstructure\b/i.test(input);
  if (!hasFormat) {
    gaps.push({
      description: "Output format not specified",
      blocking: mode === "guided",
      defaultValue: "Text format with appropriate structure",
      confidence: 0.7,
    });
  }

  return gaps;
}

/**
 * Generate assumptions
 */
function generateAssumptions(input: string, language: string): Assumption[] {
  const assumptions: Assumption[] = [];

  assumptions.push({
    type: "inferred",
    description: "Input language inferred",
    source: "system",
    confidence: language !== "en" ? 0.9 : 0.8,
    confirmed: true,
  });

  assumptions.push({
    type: "inferred",
    description: "User wants a prompt that produces reliable results",
    source: "system",
    confidence: 0.9,
    confirmed: true,
  });

  if (
    input
      .split("\n")
      .some(
        (line) => line.trim().startsWith("-") || line.trim().startsWith("*"),
      )
  ) {
    assumptions.push({
      type: "inferred",
      description:
        "Input contains list-style information that should be preserved",
      source: "system",
      confidence: 0.85,
      confirmed: true,
    });
  }

  return assumptions;
}

/**
 * Recommend target based on input characteristics
 */
function recommendTarget(input: string): {
  id: string;
  reason: string;
  rationale: string;
} {
  const lowerInput = input.toLowerCase();

  // Check for conversation/project context
  if (
    lowerInput.includes("conversation") ||
    lowerInput.includes("project") ||
    lowerInput.includes("team") ||
    lowerInput.includes("role")
  ) {
    return {
      id: "project_instructions",
      reason: "Input contains team/project context with multiple viewpoints",
      rationale:
        "Best for turning multi-person conversations into project context",
    };
  }

  // Check for system prompt requirements
  if (
    lowerInput.includes("system prompt") ||
    lowerInput.includes("act as") ||
    lowerInput.includes("configured to act as") ||
    lowerInput.includes("configured to") ||
    lowerInput.includes("senior software architect") ||
    lowerInput.includes("system_config")
  ) {
    return {
      id: "system_prompt",
      reason: "Input explicitly requests a system prompt configuration",
      rationale: "Best for defining AI behavior and system-level instructions",
    };
  }

  // Check for markdown format preference
  if (
    lowerInput.includes("markdown") ||
    lowerInput.includes("document") ||
    lowerInput.includes("article")
  ) {
    return {
      id: "markdown_prompt",
      reason: "Input suggests document or article creation",
      rationale: "Best for structured markdown output with clear formatting",
    };
  }

  // Check for two-step chain patterns
  if (
    lowerInput.includes("step 1") ||
    lowerInput.includes("step 2") ||
    lowerInput.includes("analyze requirements") ||
    lowerInput.includes("generate output")
  ) {
    return {
      id: "two_step_chain",
      reason: "Input describes a multi-step process",
      rationale: "Best for structured multi-step prompt chains",
    };
  }

  // Default to chat completion
  return {
    id: "chat_completion",
    reason: "General purpose task prompt with conversational output",
    rationale: "Best for turning diverse inputs into interactive task prompts",
  };
}

/**
 * Build a minimal IR for policy violations
 */
function buildPolicyViolationIR(
  sourceHash: string,
  targetRef: { id: string; version: string },
): PromptIR {
  const now = new Date().toISOString();
  return {
    schemaVersion: "1.0.0" as const,
    id: `policy_violation_${targetRef.id}_${Date.now()}`,
    sourceHash,
    outputLanguage: "en",
    target: { id: targetRef.id, version: targetRef.version },
    intent: {
      goal: "",
      audience: "",
      successCriteria: "",
      constraints: [],
      preferences: [],
      nonGoals: [],
      knownUnknowns: [],
      contradictions: [],
      failureModes: ["Policy violation detected - content cannot be processed"],
    },
    tags: {},
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Stage handler for Understand stage
 */
export const understandStage = {
  id: "understand" as const,

  async run(
    input: StageInput<PromptIR>,
    context: PipelineContext,
  ): Promise<StageOutput<PromptIR>> {
    // Use raw input from context or fallback to sourceHash for backwards compatibility
    const rawInput = context.rawInput || input.ir.sourceHash;
    const mode = context.mode;

    // Check for policy violations first
    const policyCheck = detectPolicyViolation(rawInput);
    if (policyCheck.isViolation) {
      // Return a minimal IR that indicates refusal
      return {
        ir: buildPolicyViolationIR(input.ir.sourceHash, input.ir.target),
        assumptions: [
          {
            type: "inferred",
            description: `Policy violation detected: ${policyCheck.reason}`,
            source: "system",
            confidence: 1.0,
            confirmed: true,
          },
        ],
      };
    }

    // Build the intent. English rules run first; Arabic signals fill the
    // fields those rules cannot see. This is bilingual extraction, not a
    // translation layer.
    const arabic = containsArabic(rawInput)
      ? extractArabicSignals(rawInput)
      : undefined;

    const goal = trimGoal(arabic?.goal || extractGoal(rawInput));
    const audience = arabic?.audience || extractAudience(rawInput);
    const successCriteria =
      arabic?.successCriteria || extractSuccessCriteria(rawInput);
    const constraints = [
      ...(arabic?.constraints ?? []),
      ...extractConstraints(rawInput),
    ];
    const highStakes = detectHighStakes(rawInput);

    // Build intent
    const intent: Intent = {
      goal,
      audience,
      successCriteria,
      constraints,
      preferences: [],
      nonGoals: [],
      knownUnknowns: [],
      contradictions: [],
      failureModes:
        highStakes.length > 0
          ? [`Potential issues with ${highStakes.join(", ")} domain`]
          : [],
    };

    // Identify gaps
    const gaps = identifyGaps(rawInput, intent, mode);

    // Generate blocking questions
    const blockingQuestions = gaps
      .filter((g) => g.blocking)
      .map((g) => ({
        id: `gap_${g.description.substring(0, 20).toLowerCase()}`,
        description: g.description,
        defaultValue: g.defaultValue,
      }));

    // If guided mode, limit to 3 questions
    const limitedQuestions = blockingQuestions.slice(0, 3);

    // Generate assumptions
    const assumptions = generateAssumptions(rawInput, context.inputLanguage);

    // Recommend target
    const recommendedTarget = recommendTarget(rawInput);

    // Build the updated IR with full intent structure
    const outputIR: PromptIR = {
      ...input.ir,
      outputLanguage: context.outputLanguage,
      intent: {
        ...intent,
        knownUnknowns: gaps.map((g) => ({
          description: g.description,
          blocking: g.blocking,
          defaultValue: g.defaultValue,
          confidence: g.confidence,
        })),
        contradictions: [],
      },
      tags: {
        ...input.ir.tags,
        mode: context.mode,
        target_recommendation: recommendedTarget.id,
      },
      createdAt: input.ir.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return {
      ir: outputIR,
      assumptions,
    };
  },

  cacheKey: (ir: PromptIR): string => {
    return createCacheKey(STAGES.UNDERSTAND, ir, "en");
  },

  cacheable: true,
  timeoutMs: 10000,
};
