/**
 * Pipeline Runner
 *
 * Orchestrates the execution of stages over a Prompt IR.
 */
import { STAGES } from './types.js';
import { understandStage } from './stages/understand.js';
import { premiseAuditStage } from './stages/premise_audit.js';
import { gapResolutionStage } from './stages/gap_resolution.js';
import { compileStage } from './stages/compile.js';
import { critiqueStage } from './stages/critique.js';
import { reviseStage } from './stages/revise.js';
const stageRegistry = new Map();
/**
 * Register a stage handler
 */
export function registerStage(id, handler, enabled = true) {
    stageRegistry.set(id, { handler, enabled });
}
/**
 * Get all registered stages in order
 */
export function getPipelineStages() {
    return Object.values(STAGES);
}
/**
 * Get a specific stage
 */
export function getStage(id) {
    return stageRegistry.get(id);
}
// ============================================================================
// Pipeline Runner
// ============================================================================
export class PipelineRunner {
    adapter;
    cache;
    config;
    constructor(adapter, config, cache) {
        this.adapter = adapter;
        this.config = config;
        this.cache = cache;
    }
    /**
     * Run the full pipeline
     */
    async run(ir, context) {
        const results = [];
        let currentIR = { ...ir };
        const stages = getPipelineStages();
        for (const stageId of stages) {
            const stageItem = getStage(stageId);
            if (!stageItem || !stageItem.enabled) {
                results.push({
                    stage: stageId,
                    success: false,
                    error: `Stage ${stageId} not registered or disabled`,
                    durationMs: 0
                });
                continue;
            }
            const startTime = Date.now();
            try {
                // Check cache
                const cacheKey = stageItem.handler.cacheKey(currentIR);
                let stageOutput;
                if (this.config.useCache && stageItem.handler.cacheable && this.cache?.has(cacheKey)) {
                    stageOutput = this.cache.get(cacheKey);
                    results.push({
                        stage: stageId,
                        success: true,
                        durationMs: Date.now() - startTime,
                        fromCache: true
                    });
                }
                else {
                    const input = {
                        ir: currentIR,
                        traceId: context.traceId
                    };
                    stageOutput = await this.withTimeout(stageItem.handler.run(input, context), stageItem.handler.timeoutMs ?? this.config.stageTimeoutMs);
                    // Cache result
                    if (this.config.useCache && stageItem.handler.cacheable) {
                        this.cache?.set(cacheKey, stageOutput);
                    }
                    results.push({
                        stage: stageId,
                        success: true,
                        durationMs: Date.now() - startTime,
                        fromCache: false,
                        warnings: stageOutput.warnings,
                        assumptions: stageOutput.assumptions
                    });
                }
                currentIR = stageOutput.ir;
                // Early exit on critical failures
                if (stageId === STAGES.CRITIQUE) {
                    const critique = stageOutput;
                    if (critique?.verdict === 'fail') {
                        break;
                    }
                }
            }
            catch (error) {
                results.push({
                    stage: stageId,
                    success: false,
                    error: error instanceof Error ? error.message : String(error),
                    durationMs: Date.now() - startTime
                });
                // Return partial result on failure
                break;
            }
        }
        return {
            ir: currentIR,
            results,
            traceId: context.traceId
        };
    }
    /**
     * Run with timeout
     */
    async withTimeout(promise, timeoutMs) {
        let timeoutId;
        const timeout = new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
                reject(new Error(`Operation timed out after ${timeoutMs}ms`));
            }, timeoutMs);
        });
        try {
            return await Promise.race([promise, timeout]);
        }
        finally {
            if (timeoutId !== undefined) {
                clearTimeout(timeoutId);
            }
        }
    }
    /**
     * Run refinement cycle
     */
    async refine(ir, feedback, context) {
        // Mark this as a refinement
        const refinementContext = {
            ...context,
            overrides: {
                ...context.overrides,
                isRefinement: true,
                feedback,
                refineCycle: context.overrides?.refineCycle ?
                    context.overrides.refineCycle + 1 : 1
            }
        };
        return this.run(ir, refinementContext);
    }
}
// ============================================================================
// Stage Registration
// ============================================================================
/**
 * Register all default stage handlers
 */
export function registerDefaultStages() {
    registerStage('understand', understandStage, true);
    registerStage('premise_audit', premiseAuditStage, true);
    registerStage('gap_resolution', gapResolutionStage, true);
    registerStage('compile', compileStage, true);
    registerStage('critique', critiqueStage, true);
    registerStage('revise', reviseStage, true);
}
/**
 * Initialize the pipeline with default stages
 */
export function initializePipeline() {
    registerDefaultStages();
}
// Auto-register stages when this module is imported
initializePipeline();
// ============================================================================
// Stage Utilities
// ============================================================================
/**
 * Generate tracing ID
 */
export function generateTraceId() {
    return `trace_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}
/**
 * Create initial pipeline context
 */
export function createPipelineContext(options) {
    return {
        traceId: generateTraceId(),
        inputLanguage: options.inputLanguage,
        outputLanguage: options.outputLanguage ?? options.inputLanguage,
        mode: options.mode ?? 'quick',
        blockingQuestions: [],
        overrides: {},
        costBudget: options.costBudget,
        tokensUsed: { input: 0, output: 0 }
    };
}
//# sourceMappingURL=pipeline.js.map