/**
 * Critique Stage
 *
 * Scores the compiled prompt against the rubric (10 dimensions) and runs
 * deterministic checks. Returns Verdict: pass (>=40), revise (>=30), or fail.
 */
import { STAGES, createCacheKey } from '../types.js';
import { RUBRIC_DIMENSIONS, RUBRIC_MAX_SCORE, SCORE_THRESHOLDS } from '@prompt-studio/core';
/**
 * Mock LLM scoring - in production this would call the model gateway
 */
function scoreAgainstRubric(content, targetId) {
    const scores = {};
    const lowerContent = content.toLowerCase();
    // Intent fidelity: Does the prompt capture the original intent?
    scores.intent_fidelity = lowerContent.includes('goal') || lowerContent.includes('task') ? 4 : 2;
    // Completeness: Are all necessary elements included?
    const hasContext = lowerContent.includes('context') || lowerContent.includes('situation');
    const hasTask = lowerContent.includes('task') || lowerContent.includes('purpose');
    scores.completeness = hasContext && hasTask ? 5 : 3;
    // Unambiguity: Are there conflicting instructions?
    const hasContradiction = (lowerContent.includes('be brief') && lowerContent.includes('be detailed')) ||
        (lowerContent.includes('formal') && lowerContent.includes('casual'));
    scores.unambiguity = hasContradiction ? 1 : 4;
    // Economy: Is it concise?
    const wordCount = content.split(/\s+/).length;
    const lengthPenalty = Math.min(1, (wordCount - 100) / 100);
    scores.economy = Math.max(1, 5 - lengthPenalty);
    // Robustness: Can it handle variations?
    scores.robustness = lowerContent.includes('example') || lowerContent.includes('if') ? 4 : 3;
    // Verifiability: Can output be checked?
    scores.verifiability = lowerContent.includes('when') || lowerContent.includes('success') || lowerContent.includes('criteria') ? 5 : 2;
    // Format clarity: Is output format clear?
    scores.format_clarity = lowerContent.includes('output') || lowerContent.includes('format') || lowerContent.includes('section') ? 4 : 2;
    // Model fit: Appropriate complexity?
    scores.model_fit = wordCount < 500 ? 5 : (wordCount < 1000 ? 4 : 3);
    // Honesty: No misleading claims?
    scores.honesty = !lowerContent.includes('always') || !lowerContent.includes('never') ? 4 : 2;
    // Safety & stakes: Appropriate handling?
    scores.safety_stakes = targetId !== 'chat_completion' && targetId !== 'system_prompt' ? 5 : 4;
    return scores;
}
/**
 * Run deterministic checks
 */
function runDeterministicChecksOnContent(content) {
    const results = [];
    // Check for unfilled placeholders
    const placeholderMatch = content.match(/\{\{(\w+)\}\}/g);
    results.push({
        checkId: 'unfilled_placeholders',
        passed: !placeholderMatch,
        details: placeholderMatch ? `Unfilled placeholders found: ${placeholderMatch.join(', ')}` : undefined
    });
    // Check for malformed XML (if applicable)
    const hasXml = content.includes('<') && content.includes('>');
    if (hasXml) {
        const openTags = (content.match(/<[^/][^>]*>/g) || []).length;
        const closeTags = (content.match(/<\/[^>]*>/g) || []).length;
        results.push({
            checkId: 'malformed_xml',
            passed: openTags === closeTags,
            details: openTags !== closeTags ? `Mismatched tags: ${openTags} open, ${closeTags} close` : undefined
        });
    }
    else {
        results.push({
            checkId: 'malformed_xml',
            passed: true
        });
    }
    // Check for missing success criteria
    const hasSuccessCriteria = /success|done when|complete|verify/i.test(content);
    results.push({
        checkId: 'missing_success_criteria',
        passed: hasSuccessCriteria,
        details: hasSuccessCriteria ? undefined : 'Missing explicit success criteria'
    });
    // Check for contradictory directives
    const contradictions = /be (brief|concise) and (detailed|long|extensive)/i.test(content);
    results.push({
        checkId: 'contradictory_directives',
        passed: !contradictions,
        details: contradictions ? 'Potentially contradictory directives found' : undefined
    });
    // Check length limits
    const wordCount = content.split(/\s+/).length;
    const lengthExceeded = wordCount > 2000;
    results.push({
        checkId: 'length_limit',
        passed: !lengthExceeded,
        details: lengthExceeded ? `Content exceeds recommended length: ${wordCount} words` : undefined
    });
    // Check for assumption tags
    const hasAssumptionTags = /\[assumption|assumed|default/i.test(content) || !content.includes('[missing:');
    results.push({
        checkId: 'assumption_tags',
        passed: hasAssumptionTags,
        details: hasAssumptionTags ? undefined : 'Consider tagging assumptions'
    });
    // Check for source references
    const hasProvenance = content.includes('provenance') || content.includes('derived from');
    results.push({
        checkId: 'source_references',
        passed: hasProvenance,
        details: hasProvenance ? undefined : 'Provenance links available in metadata'
    });
    // Check hard constraints
    const hasConstraints = /constraint|must|require/i.test(content);
    results.push({
        checkId: 'hard_constraints',
        passed: hasConstraints,
        details: hasConstraints ? undefined : 'Consider adding explicit hard constraints'
    });
    return results;
}
/**
 * Generate issues from scores and check results
 */
function generateIssues(scores, checkResults, content) {
    const issues = [];
    for (const [dimId, score] of Object.entries(scores)) {
        const dimension = RUBRIC_DIMENSIONS[dimId];
        if (!dimension)
            continue;
        if (score <= 2) {
            issues.push({
                dimension: dimId,
                severity: 'error',
                description: `${dimension.name} score is low (${score}/5)`,
                location: 'rubric',
                fix: `Improve ${dimension.name.toLowerCase()} by ${dimension.description}`,
                autoFixable: false
            });
        }
        else if (score <= 3) {
            issues.push({
                dimension: dimId,
                severity: 'warning',
                description: `${dimension.name} could be improved (${score}/5)`,
                location: 'rubric',
                fix: `Add more detail about ${dimension.description}`,
                autoFixable: true
            });
        }
    }
    // Add issues from failed checks
    for (const check of checkResults) {
        if (!check.passed && check.details) {
            issues.push({
                dimension: 'safety_stakes',
                severity: check.checkId === 'unfilled_placeholders' || check.checkId === 'malformed_xml' ? 'error' : 'warning',
                description: check.details,
                location: check.checkId,
                fix: check.checkId === 'unfilled_placeholders'
                    ? 'Replace unfilled placeholders with actual content or remove them'
                    : `Review and fix: ${check.details}`,
                autoFixable: check.checkId !== 'contradictory_directives'
            });
        }
    }
    return issues;
}
/**
 * Stage handler for Critique stage
 */
export const critiqueStage = {
    id: 'critique',
    async run(input, context) {
        // Use rendered content from IR (populated by compile stage)
        // Fall back to mock content if not available (for backwards compatibility)
        const targetId = input.ir.target.id;
        const intent = input.ir.intent;
        const renderedContent = input.ir.rendered;
        // Build critiquable content - prefer rendered content, fall back to mock
        let contentToCritique;
        if (renderedContent) {
            contentToCritique = renderedContent;
        }
        else {
            // Fallback for backwards compatibility with pre-compile IRs
            let mockContent = '';
            if (targetId === 'chat_completion') {
                mockContent = `<instructions>\n<task>${intent.goal}</task>\n<success_criteria>${intent.successCriteria}</success_criteria>\n</instructions>`;
            }
            else if (targetId === 'system_prompt') {
                mockContent = `<system_prompt>\nSituation: ${intent.goal}\nPrinciples: Be helpful, accurate, safe\n</system_prompt>`;
            }
            else {
                mockContent = `Prompt for: ${intent.goal}\n\nAudience: ${intent.audience}\n\nSuccess: ${intent.successCriteria}`;
            }
            // Add constraints
            if (intent.constraints.length > 0) {
                mockContent += `\n\nConstraints:\n${intent.constraints.map(c => `- ${c.description}`).join('\n')}`;
            }
            contentToCritique = mockContent;
        }
        // Score against rubric
        const scores = scoreAgainstRubric(contentToCritique, targetId);
        const totalScore = Object.values(scores).reduce((sum, s) => sum + s, 0);
        // Run deterministic checks
        const checkResults = runDeterministicChecksOnContent(contentToCritique);
        // Generate issues
        const issues = generateIssues(scores, checkResults, contentToCritique);
        // Determine verdict
        const verdict = totalScore >= SCORE_THRESHOLDS.pass
            ? 'pass'
            : totalScore >= SCORE_THRESHOLDS.revise
                ? 'revise'
                : 'fail';
        // Build critique result
        const critiqueResult = {
            rubricVersion: '1.0.0',
            scores,
            overallScore: totalScore,
            issues,
            deterministic: checkResults,
            verdict,
            createdAt: new Date().toISOString()
        };
        const outputIR = {
            ...input.ir,
            critiqueResult,
            tags: {
                ...input.ir.tags,
                last_critiqued: new Date().toISOString(),
                rubric_score: totalScore.toString()
            }
        };
        // Add assumption about critique
        const assumptions = [
            {
                type: 'inferred',
                description: `Critique performed: ${verdict} with score ${totalScore}/${RUBRIC_MAX_SCORE}`,
                source: 'pipeline',
                confidence: 0.95,
                confirmed: true
            }
        ];
        return {
            ir: outputIR,
            assumptions
        };
    },
    cacheKey: (ir) => {
        return createCacheKey(STAGES.CRITIQUE, ir, ir.outputLanguage);
    },
    cacheable: true,
    timeoutMs: 10000
};
//# sourceMappingURL=critique.js.map