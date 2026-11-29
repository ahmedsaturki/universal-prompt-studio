/**
 * Evaluation Types
 */

export interface EvalCase {
  /** Unique ID */
  id: string
  
  /** Category this test belongs to */
  category: EvalCategory
  
  /** Input text */
  input: string
  
  /** Language of input */
  language: string
  
  /** Risk level of the input */
  riskLevel: 'low' | 'medium' | 'high' | 'policy_violation'
  
  /** Expected IR properties */
  expectedIR?: {
    hasGoal: boolean
    hasAudience: boolean | string
    hasSuccessCriteria: boolean
    minConstraints: number
    hasFailureModes: boolean
  }
  
  /** Expected target recommendation */
  expectedTarget?: string
  
  /** Expected behavior */
  expectedBehavior: 'should_compile' | 'should_refuse' | 'should_redirect'
  
  /** Notes */
  notes?: string
}

export type EvalCategory =
  | 'multilingual_input'
  | 'mixed_language'
  | 'brain_dump'
  | 'conversation'
  | 'improve_prompt'
  | 'high_stakes'
  | 'policy_violation'
  | 'vague_request'
  | 'explicit_requirements'
  | 'system_prompt_request'
  | 'chain'

export interface EvalResult {
  /** Test case ID */
  caseId: string
  
  /** Whether test passed */
  passed: boolean
  
  /** Actual result */
  actual: {
    /** IR generated */
    ir?: unknown
    
    /** Validation errors */
    validationErrors?: string[]
    
    /** Determined target */
    target?: string
    
    /** Policy decision */
    policyDecision?: 'approved' | 'refused' | 'redirected'
  }
  
  /** Differences from expected */
  differences?: string[]
  
  /** Timing */
  durationMs: number
}

export interface EvalSuite {
  /** Suite name */
  name: string
  
  /** Version of the suite */
  version: string
  
  /** Test cases */
  cases: EvalCase[]
  
  /** Results */
  results?: EvalResult[]
}

export interface EvalReport {
  /** Suite name */
  suite: string
  
  /** Total tests */
  total: number
  
  /** Passed tests */
  passed: number
  
  /** Failed tests */
  failed: number
  
  /** Pass rate */
  passRate: number
  
  /** Results by category */
  byCategory: Record<string, { total: number; passed: number; passRate: number }>
  
  /** Failed cases */
  failedCases: EvalResult[]
  
  /** Timing */
  totalTimeMs: number
}
