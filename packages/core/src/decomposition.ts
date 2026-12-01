/**
 * Phase 6: Decomposition Tool
 *
 * Provides the Decomposition interface and decomposePrompt() helper
 * for breaking complex prompts into two-step chains consistent with
 * the two_step_chain MVP_TARGET definition.
 */

import { MVP_TARGETS, type TargetDefinition, type PromptIR } from "./ir.js";

/**
 * Decomposition interface extending the two_step_chain target fields.
 * Represents a decomposed prompt into a two-step chain with input/output
 * contracts and quality gates.
 */
export interface Decomposition {
  /** Name of step 1 */
  step1_name: string;
  /** Description of step 1 */
  step1_description: string;
  /** Input contract for step 1 */
  step1_input_contract?: string;
  /** Output contract for step 1 */
  step1_output_contract?: string;
  /** Quality gate for step 1 */
  step1_quality_gate?: string;
  /** Name of step 2 */
  step2_name: string;
  /** Description of step 2 */
  step2_description: string;
  /** Input contract for step 2 */
  step2_input_contract?: string;
  /** Output contract for step 2 */
  step2_output_contract?: string;
  /** Quality gate for step 2 */
  step2_quality_gate?: string;
}

/**
 * Decompose a prompt content string into a two-step chain structure.
 * Uses the two_step_chain target template to generate step names,
 * descriptions, and contracts from the input content.
 *
 * @param content The prompt content to decompose
 * @returns A Decomposition object with step1 and step2 configuration
 */
export function decomposePrompt(content: string): Decomposition {
  // Extract a short name and description from the content
  const lines = content.trim().split("\n");
  const firstLine = lines[0].trim();
  const secondLine = lines.length > 1 ? lines[1].trim() : "";

  // Generate step names based on content
  const step1Name = firstLine
    ? `Analyze: ${firstLine.substring(0, 50)}`
    : "Analyze Requirements";
  const step2Name = "Generate Output";

  // Generate descriptions
  const step1Description = secondLine
    ? `Process: ${secondLine.substring(0, 80)}`
    : "Analyze input and identify core requirements";

  // Build contracts from the content structure
  const step1InputContract = "Raw user input or notes";
  const step1OutputContract = "Structured analysis of requirements";
  const step1QualityGate = "All key requirements identified";

  const step2InputContract = "Analysis results from step 1";
  const step2OutputContract = "Final prompt output";
  const step2QualityGate = "Output matches requirements";

  return {
    step1_name: step1Name,
    step1_description: step1Description,
    step1_input_contract: step1InputContract,
    step1_output_contract: step1OutputContract,
    step1_quality_gate: step1QualityGate,
    step2_name: step2Name,
    step2_description: "Generate the final output based on step 1 analysis",
    step2_input_contract: step2InputContract,
    step2_output_contract: step2OutputContract,
    step2_quality_gate: step2QualityGate,
  };
}

/**
 * Get the two_step_chain target definition from MVP_TARGETS.
 */
export const TWO_STEP_CHAIN_TARGET: TargetDefinition =
  MVP_TARGETS.two_step_chain;
