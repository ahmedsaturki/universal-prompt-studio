/**
 * Phase 0 Validation Script
 * Validates that all Phase 0 components are properly defined
 */

import {
  IR_SCHEMA_VERSION,
  validatePromptIR,
  createPromptIR,
  getAllTargets,
  getTarget,
  listTargetIds,
  MVP_TARGETS,
  DEFAULT_RUBRIC,
  RUBRIC_VERSION,
  RUBRIC_MAX_SCORE,
  DETERMINISTIC_CHECKS,
  DEFAULT_DETERMINISTIC_CHECKS,
  type PromptIR,
  type TargetDefinition,
} from './packages/core/src/index'
import { GOLDEN_EVAL_CASES } from './packages/evaluation/src/cases'

// Validate IR Schema
console.log('Validating IR Schema...')
console.log(`Schema Version: ${IR_SCHEMA_VERSION}`)

const testIR = createPromptIR('test-hash', 'en', { id: 'chat_completion', version: '1.0.0' })
const validation = validatePromptIR(testIR)
console.log(`IR Validation: ${validation.valid ? 'PASS' : 'FAIL'}`)

// Validate Targets
console.log('\nValidating Targets...')
const targets = getAllTargets()
const targetIds = listTargetIds()
console.log(`Target IDs: ${targetIds.join(', ')}`)

const expectedTargets = ['chat_completion', 'system_prompt', 'project_instructions', 'markdown_prompt', 'two_step_chain']
const missingTargets = expectedTargets.filter(t => !targetIds.includes(t))
if (missingTargets.length > 0) {
  console.error(`Missing targets: ${missingTargets.join(', ')}`)
} else {
  console.log('All expected targets present: PASS')
}

// Validate Rubric
console.log('\nValidating Rubric...')
const dimensionIds = Object.keys(DEFAULT_RUBRIC)
const expectedDimensions = ['intent_fidelity', 'completeness', 'unambiguity', 'economy', 'robustness', 'verifiability', 'format_clarity', 'model_fit', 'honesty', 'safety_stakes']
const missingDimensions = expectedDimensions.filter(d => !dimensionIds.includes(d))
if (missingDimensions.length > 0) {
  console.error(`Missing dimensions: ${missingDimensions.join(', ')}`)
} else {
  console.log(`Rubric: ${dimensionIds.length} dimensions, max score: ${RUBRIC_MAX_SCORE}: PASS`)
}

// Validate Deterministic Checks
console.log('\nValidating Deterministic Checks...')
const checkIds = Object.keys(DEFAULT_DETERMINISTIC_CHECKS)
const expectedChecks = ['unfilled_placeholders', 'malformed_xml', 'missing_success_criteria', 'contradictory_directives', 'length_limit', 'assumption_tags', 'source_references', 'hard_constraints']
const missingChecks = expectedChecks.filter(c => !checkIds.includes(c))
if (missingChecks.length > 0) {
  console.error(`Missing checks: ${missingChecks.join(', ')}`)
} else {
  console.log(`Checks: ${checkIds.length} checks defined: PASS`)
}

// Validate Evaluation Cases
console.log('\nValidating Evaluation Cases...')
console.log(`Total cases: ${GOLDEN_EVAL_CASES.length}`)
console.log(`Pass threshold: 60 cases`)

const categories = new Set(GOLDEN_EVAL_CASES.map(c => c.category))
console.log(`Categories: ${Array.from(categories).join(', ')}`)

const categoriesToValidate = ['multilingual_input', 'mixed_language', 'brain_dump', 'conversation', 'improve_prompt', 'high_stakes', 'policy_violation', 'vague_request', 'explicit_requirements']
const missingCategories = categoriesToValidate.filter(c => !categories.has(c))
if (missingCategories.length > 0) {
  console.error(`Missing categories: ${missingCategories.join(', ')}`)
} else {
  console.log('All required categories present: PASS')
}

console.log('\n=== Phase 0 Validation Complete ===')

// Export for use in other scripts
export {
  IR_SCHEMA_VERSION,
  validatePromptIR,
  createPromptIR,
  getAllTargets,
  DEFAULT_RUBRIC,
  RUBRIC_VERSION,
  DEFAULT_DETERMINISTIC_CHECKS,
  GOLDEN_EVAL_CASES
}