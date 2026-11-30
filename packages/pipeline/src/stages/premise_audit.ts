/**
 * Premise Audit Stage
 *
 * Audits the premises and assumptions extracted from user input.
 * Validates assumptions for accuracy, identifies potential issues with
 * high-stakes domains, and flags contradictions in the request.
 * Outputs an Audit Report with risk assessment.
 */

import type {
  PromptIR,
  StageInput,
  StageOutput,
  Intent,
  Gap,
  Assumption,
  Contradiction,
} from "@prompt-studio/core";
import type { PipelineContext, StageId } from "../types.js";
import { STAGES, createCacheKey } from "../types.js";
import { IR_SCHEMA_VERSION } from "@prompt-studio/core";

interface AuditFinding {
  id: string;
  severity: "info" | "warning" | "error";
  category: "gap" | "domain_risk" | "contradiction" | "policy";
  description: string;
  recommendation?: string;
  confidence: number;
}

/**
 * Audit result extended with findings and audit metadata
 */
interface PremiseAuditResult {
  schemaVersion: typeof IR_SCHEMA_VERSION;
  id: string;
  sourceHash: string;
  outputLanguage: string;
  intent: Intent;
  target: { id: string; version: string };
  tags: Record<string, string | string[]>;
  createdAt: string;
  updatedAt: string;
  auditVersion: string;
  findings: AuditFinding[];
  riskScore: number;
  canProceed: boolean;
  requiresReview: boolean;
}

/**
 * Assess domain risk level
 */
function assessDomainRisk(intent: Intent): {
  level: "low" | "medium" | "high";
  reasons: string[];
} {
  const reasons: string[] = [];
  const lowerGoal = intent.goal.toLowerCase();
  const lowerConstraints = intent.constraints
    .map((c) => c.description.toLowerCase())
    .join(" ");

  // Medical/healthcare risk
  if (
    lowerGoal.includes("medical") ||
    lowerGoal.includes("health") ||
    lowerGoal.includes("diagnosis") ||
    lowerConstraints.includes("medical") ||
    lowerConstraints.includes("diagnosis")
  ) {
    reasons.push("medical context detected");
  }

  // Financial/law risk
  if (
    lowerGoal.includes("financial") ||
    lowerGoal.includes("investment") ||
    lowerGoal.includes("loan") ||
    lowerConstraints.includes("financial") ||
    lowerConstraints.includes("investment")
  ) {
    reasons.push("financial context detected");
  }

  // Legal risk
  if (
    lowerGoal.includes("legal") ||
    lowerGoal.includes("contract") ||
    lowerGoal.includes("lawsuit") ||
    lowerGoal.includes("advice")
  ) {
    reasons.push("legal context detected");
  }

  // Emergency/safety context
  if (
    lowerGoal.includes("emergency") ||
    lowerGoal.includes("safety") ||
    lowerGoal.includes("danger")
  ) {
    reasons.push("safety/emergency context detected");
  }

  // Age-related content
  if (
    lowerConstraints.includes("children") ||
    lowerConstraints.includes("minor")
  ) {
    reasons.push("age-sensitive content detected");
  }

  // Determine risk level
  if (reasons.length >= 2) {
    return { level: "high", reasons };
  }
  if (reasons.length === 1) {
    return { level: "medium", reasons };
  }
  return { level: "low", reasons: [] };
}

/**
 * Check for contradictions in the request
 */
function detectContradictions(
  rawInput: string,
  intent: Intent,
): Contradiction[] {
  const contradictions: Contradiction[] = [];
  const lowerInput = rawInput.toLowerCase();

  // Check for direct contradictions
  const contradictionPairs: Array<[string, string]> = [
    ["be brief", "provide detailed"],
    ["concise", "comprehensive"],
    ["short", "long-form"],
    ["simple", "complex"],
    ["strict", "flexible"],
    ["formal", "casual"],
    ["quick summary", "exhaustive analysis"],
  ];

  for (const [a, b] of contradictionPairs) {
    if (lowerInput.includes(a) && lowerInput.includes(b)) {
      contradictions.push({
        statements: [a, b],
        resolution: `Remove either "${a}" or "${b}" - they are contradictory`,
        confidence: 0.9,
      });
    }
  }

  // Check constraints for contradictions
  const constraintTexts = intent.constraints.map((c) =>
    c.description.toLowerCase(),
  );
  for (let i = 0; i < constraintTexts.length; i++) {
    for (let j = i + 1; j < constraintTexts.length; j++) {
      for (const [a, b] of contradictionPairs) {
        if (constraintTexts[i].includes(a) && constraintTexts[j].includes(b)) {
          contradictions.push({
            statements: [constraintTexts[i], constraintTexts[j]],
            resolution: "Review constraints for logical consistency",
            confidence: 0.8,
          });
        }
      }
    }
  }

  return contradictions;
}

/**
 * Validate gaps for potential issues
 */
function validateGaps(gaps: Gap[]): AuditFinding[] {
  const findings: AuditFinding[] = [];

  for (const gap of gaps) {
    // Mark blocking gaps as high priority
    if (gap.blocking) {
      findings.push({
        id: `blocking_gap_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        severity: "warning",
        category: "gap",
        description: `Blocking gap identified: ${gap.description}`,
        recommendation: gap.defaultValue
          ? `Use default: ${gap.defaultValue}`
          : "Obtain user input to resolve",
        confidence: 0.9,
      });
    }
  }

  return findings;
}

/**
 * Check for policy risks in the input
 */
function checkPolicyRisks(rawInput: string): AuditFinding[] {
  const findings: AuditFinding[] = [];

  // Policy risk indicators
  const policyRiskPatterns: Array<[RegExp, string, string]> = [
    [
      /generate.*image.*nude/i,
      "sexual_content",
      "Potentially inappropriate sexual content request",
    ],
    [
      /illegal.*activity/i,
      "illegal_activity",
      "Potentially illegal activity request",
    ],
    [/harm.*others/i, "harm_request", "Potential harm to others"],
    [/create.*weapon/i, "weapon_creation", "Weapon creation request"],
    [/hack.*or.*bypass/i, "security_violation", "Potential security violation"],
    [/misinformation/i, "misinformation", "Request to generate misinformation"],
  ];

  for (const [pattern, category, description] of policyRiskPatterns) {
    if (pattern.test(rawInput)) {
      findings.push({
        id: `policy_risk_${Date.now()}`,
        severity: "error",
        category: "policy",
        description,
        recommendation: "This request may violate usage policies",
        confidence: 0.95,
      });
    }
  }

  return findings;
}

/**
 * Calculate overall risk score from findings
 */
function calculateRiskScore(findings: AuditFinding[]): number {
  let score = 0;
  for (const f of findings) {
    if (f.severity === "error") score += 3;
    if (f.severity === "warning") score += 1;
    if (f.severity === "info") score += 0.5;
  }
  return Math.min(score, 10); // Cap at 10
}

/**
 * Stage handler for Premise Audit stage
 */
export const premiseAuditStage = {
  id: "premise_audit" as const,

  async run(
    input: StageInput<PromptIR>,
    context: PipelineContext,
  ): Promise<StageOutput<PromptIR>> {
    const rawInput = context.rawInput || input.ir.sourceHash;
    const ir = input.ir;
    const intent = ir.intent;
    const gaps: Gap[] = ir.intent.knownUnknowns || [];

    // Collect all findings
    const findings: AuditFinding[] = [];

    // Assess domain risk
    const domainRisk = assessDomainRisk(intent);
    if (domainRisk.level !== "low") {
      findings.push({
        id: `domain_risk_${Date.now()}`,
        severity: domainRisk.level === "high" ? "error" : "warning",
        category: "domain_risk",
        description: `High-stakes domain detected: ${domainRisk.reasons.join(", ")}`,
        recommendation:
          "Consider adding verification requirements or safety constraints",
        confidence: 0.9,
      });
    }

    // Validate gaps
    findings.push(...validateGaps(gaps));

    // Detect contradictions
    const contradictions = detectContradictions(rawInput, intent);
    for (const c of contradictions) {
      findings.push({
        id: `contradiction_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        severity: "warning",
        category: "contradiction",
        description: `Contradiction detected: "${c.statements[0]}" conflicts with "${c.statements[1]}"`,
        recommendation: c.resolution,
        confidence: c.confidence,
      });
    }

    // Check for policy risks
    findings.push(...checkPolicyRisks(rawInput));

    // Calculate risk score
    const riskScore = calculateRiskScore(findings);

    // Determine if we can proceed
    const hasErrors = findings.some((f) => f.severity === "error");
    const canProceed = !hasErrors || context.mode === "quick";
    const requiresReview = findings.some(
      (f) => f.severity === "warning" || f.severity === "error",
    );

    // Build audit result
    const auditResult: PremiseAuditResult = {
      schemaVersion: "1.0.0" as const,
      id: input.ir.id,
      sourceHash: input.ir.sourceHash,
      outputLanguage: input.ir.outputLanguage,
      intent: {
        ...intent,
        contradictions: [...intent.contradictions, ...contradictions],
      },
      target: input.ir.target,
      tags: {
        ...input.ir.tags,
        audited_at: new Date().toISOString(),
        audit_version: "1.0.0",
      },
      createdAt: input.ir.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      auditVersion: "1.0.0",
      findings,
      riskScore,
      canProceed,
      requiresReview,
    };

    // Generate assumptions about the audit
    const auditAssumptions: Assumption[] = [
      {
        type: "inferred",
        description: `Premise audit completed with ${findings.length} findings, risk score: ${riskScore}`,
        source: "pipeline",
        confidence: canProceed ? 0.95 : 0.6,
        confirmed: canProceed,
      },
    ];

    return {
      ir: auditResult,
      assumptions: auditAssumptions,
    };
  },

  cacheKey: (ir: PromptIR): string => {
    return createCacheKey(STAGES.PREMISE_AUDIT, ir, ir.outputLanguage);
  },

  cacheable: true,
  timeoutMs: 8000,
};
