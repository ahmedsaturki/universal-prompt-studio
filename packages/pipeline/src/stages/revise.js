/**
 * Revise Stage
 *
 * Revises a prompt based on feedback or quick actions.
 * Runs up to the configured max refinement cycles.
 */
import { STAGES, createCacheKey } from '../types.js';
/**
 * Quick action mappings to revision strategies
 */
const QUICK_ACTIONS = {
    shorter: (content) => content.split('\n').filter(line => line.trim().length > 0).slice(0, Math.ceil(content.split('\n').length * 0.7)).join('\n'),
    stricter: (content) => content + '\n\nBe precise and rigorous in your responses.',
    'more concrete': (content) => content + '\n\nProvide specific examples and concrete details.',
    'remove assumptions': (content) => content.replace(/\[assumption.*?\]/gi, '').replace(/assumed:/gi, ''),
    'make it a system prompt': (content) => content + '\n\nThis is a system-level instruction.',
    'more specific': (content) => content + '\n\nBe specific about what you want and avoid vague language.',
    'add examples': (content) => content + '\n\nInclude clear examples of desired inputs and outputs.',
    'reduce verbosity': (content) => content.replace(/\s+/g, ' ').trim()
};
/**
 * Apply feedback to content
 */
function applyFeedback(content, feedback) {
    const lowerFeedback = feedback.toLowerCase();
    // Check for quick action
    if (QUICK_ACTIONS[lowerFeedback.replace(/\s+/g, '_')]) {
        return QUICK_ACTIONS[lowerFeedback.replace(/\s+/g, '_')](content);
    }
    // Check for numbered quick actions
    if (lowerFeedback === '1' || lowerFeedback === 'shorter' || lowerFeedback.includes('short')) {
        return QUICK_ACTIONS.shorter(content);
    }
    if (lowerFeedback === '2' || lowerFeedback.includes('concrete')) {
        return QUICK_ACTIONS['more concrete'](content);
    }
    if (lowerFeedback === '3' || lowerFeedback.includes('strict')) {
        return QUICK_ACTIONS.stricter(content);
    }
    // Otherwise, append feedback as guidance
    return content + `\n\nUser guidance: ${feedback}`;
}
/**
 * Stage handler for Revise stage
 */
export const reviseStage = {
    id: 'revise',
    async run(input, context) {
        // Get feedback from context overrides
        const isRefinement = context.overrides?.isRefinement;
        const feedback = context.overrides?.feedback || '';
        const cycleNum = (context.overrides?.refineCycle || 1);
        // Get the current content from rendered field (populated by compile stage)
        // Fall back to building from intent if no rendered content available
        let content = input.ir.rendered;
        if (!content) {
            // Fallback for backwards compatibility
            const intent = input.ir.intent;
            content = `Goal: ${intent.goal}\n\nAudience: ${intent.audience}\n\nSuccess Criteria: ${intent.successCriteria}`;
            if (intent.constraints.length > 0) {
                content += `\n\nConstraints:\n${intent.constraints.map(c => `- ${c.description}`).join('\n')}`;
            }
        }
        // Apply feedback if provided
        if (feedback) {
            content = applyFeedback(content, feedback);
        }
        // Add refinement notes
        const outputIR = {
            ...input.ir,
            rendered: content,
            tags: {
                ...input.ir.tags,
                last_refined: new Date().toISOString(),
                refine_cycle: cycleNum.toString(),
                feedback_applied: feedback || 'auto'
            }
        };
        const assumptions = [
            {
                type: 'default',
                description: `Refined with feedback: "${feedback.substring(0, 50)}${feedback.length > 50 ? '...' : ''}"`,
                source: 'user',
                confidence: feedback ? 0.9 : 0.7,
                confirmed: isRefinement
            }
        ];
        return {
            ir: outputIR,
            assumptions
        };
    },
    cacheKey: (ir) => {
        return createCacheKey(STAGES.REVISE, ir, ir.outputLanguage);
    },
    cacheable: false, // Refinement is not cacheable as it depends on feedback
    timeoutMs: 15000
};
//# sourceMappingURL=revise.js.map