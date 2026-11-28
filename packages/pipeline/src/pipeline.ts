/**
 * Pipeline Runner
 * 
 * Orchestrates the execution of stages over a Prompt IR.
 */

import type { 
  PromptIR, 
  StageInput, 
  StageOutput,
  CritiqueResult,
  ModelProviderAdapter
} from '@prompt-studio/core'
import type { StageId, StageResult, PipelineContext, PipelineConfig, BlockingQuestion } from './types'
import { STAGES } from './types'

// ============================================================================
// Stage Registry
// ============================================================================

interface StageRegistryItem {
  handler: {
    id: StageId
    run: (input: StageInput<PromptIR>, context: PipelineContext) => Promise<StageOutput<PromptIR>>
    cacheKey: (ir: PromptIR) => string
    cacheable: boolean
    timeoutMs?: number
  }
  enabled: boolean
}

const stageRegistry = new Map<StageId, StageRegistryItem>()

/**
 * Register a stage handler
 */
export function registerStage(
  id: StageId,
  handler: StageRegistryItem['handler'],
  enabled = true
): void {
  stageRegistry.set(id, { handler, enabled })
}

/**
 * Get all registered stages in order
 */
export function getPipelineStages(): StageId[] {
  return Object.values(STAGES)
}

/**
 * Get a specific stage
 */
export function getStage(id: StageId): StageRegistryItem | undefined {
  return stageRegistry.get(id)
}

// ============================================================================
// Pipeline Runner
// ============================================================================

export class PipelineRunner {
  private adapter: ModelProviderAdapter
  private cache?: Map<string, StageOutput<PromptIR>>
  private config: PipelineConfig
  
  constructor(
    adapter: ModelProviderAdapter,
    config: PipelineConfig,
    cache?: Map<string, StageOutput<PromptIR>>
  ) {
    this.adapter = adapter
    this.config = config
    this.cache = cache
  }
  
  /**
   * Run the full pipeline
   */
  async run(
    ir: PromptIR,
    context: PipelineContext
  ): Promise<{
    ir: PromptIR
    results: StageResult[]
    critique?: CritiqueResult
    traceId: string
  }> {
    const results: StageResult[] = []
    let currentIR = { ...ir }
    
    const stages = getPipelineStages()
    
    for (const stageId of stages) {
      const stageItem = getStage(stageId)
      if (!stageItem || !stageItem.enabled) {
        results.push({
          stage: stageId,
          success: false,
          error: `Stage ${stageId} not registered or disabled`,
          durationMs: 0
        })
        continue
      }
      
      const startTime = Date.now()
      
      try {
        // Check cache
        const cacheKey = stageItem.handler.cacheKey(currentIR)
        let stageOutput: StageOutput<PromptIR>
        
        if (this.config.useCache && stageItem.handler.cacheable && this.cache?.has(cacheKey)) {
          stageOutput = this.cache.get(cacheKey)!
          results.push({
            stage: stageId,
            success: true,
            durationMs: Date.now() - startTime,
            fromCache: true
          })
        } else {
          const input: StageInput<PromptIR> = {
            ir: currentIR,
            traceId: context.traceId
          }
          
          stageOutput = await this.withTimeout(
            stageItem.handler.run(input, context),
            stageItem.timeoutMs ?? this.config.stageTimeoutMs
          )
          
          // Cache result
          if (this.config.useCache && stageItem.handler.cacheable) {
            this.cache?.set(cacheKey, stageOutput)
          }
          
          results.push({
            stage: stageId,
            success: true,
            durationMs: Date.now() - startTime,
            fromCache: false,
            warnings: stageOutput.warnings,
            assumptions: stageOutput.assumptions
          })
        }
        
        currentIR = stageOutput.ir
        
        // Early exit on critical failures
        if (stageId === STAGES.CRITIQUE) {
          const critique = stageOutput as unknown as CritiqueResult
          if (critique?.verdict === 'fail') {
            break
          }
        }
        
      } catch (error) {
        results.push({
          stage: stageId,
          success: false,
          error: error instanceof Error ? error.message : String(error),
          durationMs: Date.now() - startTime
        })
        
        // Return partial result on failure
        break
      }
    }
    
    return {
      ir: currentIR,
      results,
      traceId: context.traceId
    }
  }
  
  /**
   * Run with timeout
   */
  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout>
    
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`Operation timed out after ${timeoutMs}ms`))
      }, timeoutMs)
    })
    
    try {
      return await Promise.race([promise, timeout])
    } finally {
      clearTimeout(timeoutId)
    }
  }
  
  /**
   * Run refinement cycle
   */
  async refine(
    ir: PromptIR,
    feedback: string,
    context: PipelineContext
  ): Promise<{ ir: PromptIR; results: StageResult[] }> {
    // Mark this as a refinement
    const refinementContext = {
      ...context,
      overrides: {
        ...context.overrides,
        isRefinement: true,
        feedback
      }
    }
    
    return this.run(ir, refinementContext)
  }
}

// ============================================================================
// Stage Utilities
// ============================================================================

/**
 * Create a cache key for a stage
 */
export function createCacheKey(stageId: StageId, ir: PromptIR, language: string): string {
  const contentHash = ir.sourceHash
  const schemaVersion = ir.schemaVersion
  const targetId = ir.target.id
  const targetVersion = ir.target.version
  
  return `${stageId}:${contentHash}:${schemaVersion}:${targetId}:${targetVersion}:${language}`
}

/**
 * Generate tracing ID
 */
export function generateTraceId(): string {
  return `trace_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
}

/**
 * Create initial pipeline context
 */
export function createPipelineContext(options: {
  mode?: 'quick' | 'guided',
  inputLanguage: string,
  outputLanguage?: string,
  costBudget?: number
}): PipelineContext {
  return {
    traceId: generateTraceId(),
    inputLanguage: options.inputLanguage,
    outputLanguage: options.outputLanguage ?? options.inputLanguage,
    mode: options.mode ?? 'quick',
    blockingQuestions: [],
    overrides: {},
    costBudget: options.costBudget,
    tokensUsed: { input: 0, output: 0 }
  }
}