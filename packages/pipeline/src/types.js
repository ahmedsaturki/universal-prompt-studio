/**
 * Pipeline Types
 *
 * Stage contracts and pipeline orchestration types.
 */
// ============================================================================
// Stage Identifiers
// ============================================================================
export const STAGES = {
    INGEST: 'ingest',
    NORMALIZE: 'normalize',
    UNDERSTAND: 'understand',
    PREMISE_AUDIT: 'premise_audit',
    GAP_RESOLUTION: 'gap_resolution',
    TARGET_PLANNING: 'target_planning',
    COMPILE: 'compile',
    CRITIQUE: 'critique',
    REVISE: 'revise',
    PACKAGE: 'package'
};
// ============================================================================
// Cache Utilities
// ============================================================================
/**
 * Creates a cache key for a stage execution
 */
export function createCacheKey(stageId, ir, language) {
    const contentHash = ir.sourceHash;
    const targetHash = ir.target.id;
    return `${stageId}:${contentHash}:${targetHash}:${language}`;
}
//# sourceMappingURL=types.js.map