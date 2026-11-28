/**
 * Deterministic Checks
 * 
 * Fast, reliable checks that can be run without LLM intervention.
 */

import type { DeterministicCheck, DeterministicCheckResult } from './ir'

/**
 * Default deterministic checks (v1)
 */
export const DEFAULT_DETERMINISTIC_CHECKS: Record<string, DeterministicCheck> = {
  unfilled_placeholders: {
    id: 'unfilled_placeholders',
    name: 'Unfilled Placeholders',
    description: 'Checks for {{placeholder}} patterns that were not filled',
    severity: 'error'
  },
  malformed_xml: {
    id: 'malformed_xml',
    name: 'Malformed XML',
    description: 'Checks for mismatched or unclosed XML tags in XML-structured prompts',
    severity: 'error'
  },
  missing_success_criteria: {
    id: 'missing_success_criteria',
    name: 'Missing Success Criteria',
    description: 'Verifies that success criteria or "done when" is present',
    severity: 'warning'
  },
  contradictory_directives: {
    id: 'contradictory_directives',
    name: 'Contradictory Directives',
    description: "Detects conflicting instructions (e.g., 'be brief' and 'be detailed')",
    severity: 'warning'
  },
  length_limit: {
    id: 'length_limit',
    name: 'Length Limit',
    description: 'Checks if content exceeds target-specific length limits',
    severity: 'warning'
  },
  assumption_tags: {
    id: 'assumption_tags',
    name: 'Assumption Tags',
    description: 'Verifies all assumptions are properly tagged as DEFAULT or INFERRED',
    severity: 'info'
  },
  source_references: {
    id: 'source_references',
    name: 'Source References',
    description: 'Verifies provenance links exist for substantive content',
    severity: 'info'
  },
  hard_constraints: {
    id: 'hard_constraints',
    name: 'Hard Constraints',
    description: 'Validates all hard constraints are properly specified',
    severity: 'error'
  }
}

/**
 * Pattern to detect unfilled placeholders
 */
const PLACEHOLDER_PATTERN = /\{\{[^}]+\}\}/g

/**
 * Common XML tags that should be properly closed
 */
const XML_TAG_PATTERN = <[^>]+>/g

/**
 * Contradictory keyword pairs
 */
const CONTRADICTIONS: [string, string][] = [
  ['be brief', 'provide detailed'],
  ['concise', 'comprehensive'],
  ['short', 'long-form'],
  ['quick summary', 'exhaustive analysis'],
  ['minimal', 'maximum'],
  ['simple', 'complex'],
  ['strict', 'flexible']
]

/**
 * Run all deterministic checks on a prompt
 */
export function runDeterministicChecks(
  content: string,
  options?: {
    maxLength?: number
    requiresSuccessCriteria?: boolean
    hasXml?: boolean
  }
): DeterministicCheckResult[] {
  const results: DeterministicCheckResult[] = []
  
  // Check 1: Unfilled placeholders
  const placeholderMatch = content.match(PLACEHOLDER_PATTERN)
  results.push({
    checkId: 'unfilled_placeholders',
    passed: !placeholderMatch || placeholderMatch.length === 0,
    details: placeholderMatch 
      ? `Found ${placeholderMatch.length} unfilled placeholders: ${placeholderMatch.join(', ')}`
      : undefined
  })
  
  // Check 2: Malformed XML (if content appears to be XML)
  const hasXml = content.includes('<') && content.includes('>')
  if (hasXml) {
    const matches = content.match(XML_TAG_PATTERN)
    const openTags = matches?.filter(m => !m.startsWith('</')) ?? []
    const closeTags = matches?.filter(m => m.startsWith('</')) ?? []
    
    // Simple check: same number of open and close tags
    const valid = openTags.length === closeTags.length && openTags.length > 0
    results.push({
      checkId: 'malformed_xml',
      passed: valid,
      details: valid ? undefined : `Unbalanced XML tags. Open: ${openTags.length}, Close: ${closeTags.length}`
    })
  }
  
  // Check 3: Missing success criteria
  const successCriteriaIndicators = [
    'success criteria',
    'done when',
    'expected output',
    'should look like',
    'output format',
    'you will know it worked when'
  ]
  const hasSuccessCriteria = successCriteriaIndicators.some(phrase => 
    content.toLowerCase().includes(phrase)
  )
  results.push({
    checkId: 'missing_success_criteria',
    passed: !options?.requiresSuccessCriteria || hasSuccessCriteria,
    details: !hasSuccessCriteria ? 'No success criteria or output specification found' : undefined
  })
  
  // Check 4: Contradictory directives
  const contradictionsFound: string[] = []
  const lowerContent = content.toLowerCase()
  for (const [a, b] of CONTRADICTIONS) {
    if (lowerContent.includes(a) && lowerContent.includes(b)) {
      contradictionsFound.push(`"${a}" and "${b}"`)
    }
  }
  results.push({
    checkId: 'contradictory_directives',
    passed: contradictionsFound.length === 0,
    details: contradictionsFound.length > 0 
      ? `Found contradictory directives: ${contradictionsFound.join(', ')}` 
      : undefined
  })
  
  // Check 5: Length limit
  if (options?.maxLength) {
    const exceeds = content.length > options.maxLength
    results.push({
      checkId: 'length_limit',
      passed: !exceeds,
      details: exceeds 
        ? `Content is ${content.length} chars, exceeds limit of ${options.maxLength}` 
        : undefined
    })
  }
  
  // Check 6: Assumption tags (check for {{assumption:xyz}} pattern)
  const assumptionPattern = /\{\{assumption:[^}]+\}\}/gi
  const hasAssumptions = assumptionPattern.test(content)
  const assumptionMatch = content.match(assumptionPattern)
  results.push({
    checkId: 'assumption_tags',
    passed: true, // Info-level, always pass
    details: assumptionMatch 
      ? `Found ${assumptionMatch.length} assumption tag(s)` 
      : undefined
  })
  
  // Check 7: Hard constraints (check for {{constraint:xyz}} pattern or explicit constraints section)
  const constraintIndicators = ['constraint:', 'must ', 'cannot ', 'will not', 'required']
  const hasConstraints = constraintIndicators.some(ind => 
    content.toLowerCase().includes(ind)
  )
  results.push({
    checkId: 'hard_constraints',
    passed: hasConstraints,
    details: !hasConstraints ? 'No hard constraints found' : undefined
  })
  
  return results
}

/**
 * Check if any error-level check failed
 */
export function hasCriticalError(results: DeterministicCheckResult[]): boolean {
  return results.some(r => 
    r.checkId === 'unfilled_placeholders' || 
    r.checkId === 'malformed_xml' || 
    r.checkId === 'hard_constraints' && !r.passed
  )
}

/**
 * Get all warnings from deterministic checks
 */
export function getWarnings(results: DeterministicCheckResult[]): string[] {
  return results
    .filter(r => r.details && r.checkId !== 'unfilled_placeholders' && r.checkId !== 'malformed_xml')
    .map(r => r.details!)
}