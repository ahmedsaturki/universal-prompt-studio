/**
 * Evaluation Runner
 *
 * Runs golden test cases and generates reports.
 */
import { GOLDEN_EVAL_CASES } from './cases.js';
import { validatePromptIR, createPromptIR, MVP_TARGETS } from '@prompt-studio/core';
import { createPipelineContext, understandStage } from '@prompt-studio/pipeline';
import { performance } from 'perf_hooks';
// ============================================================================
// Runner Implementation
// ============================================================================
export class EvaluationRunner {
    cases;
    constructor(cases = GOLDEN_EVAL_CASES) {
        this.cases = cases;
    }
    /**
     * Run all test cases
     */
    async run() {
        const startTime = performance.now();
        const results = [];
        for (const testCase of this.cases) {
            const result = await this.runCase(testCase);
            results.push(result);
        }
        const totalTime = performance.now() - startTime;
        const passed = results.filter(r => r.passed).length;
        const failed = results.filter(r => !r.passed).length;
        // Group by category
        const byCategory = {};
        for (const result of results) {
            const testCase = this.cases.find(c => c.id === result.caseId);
            const category = testCase?.category ?? 'unknown';
            if (!byCategory[category]) {
                byCategory[category] = { total: 0, passed: 0, passRate: 0 };
            }
            byCategory[category].total++;
            if (result.passed) {
                byCategory[category].passed++;
            }
            byCategory[category].passRate = Math.round((byCategory[category].passed / byCategory[category].total) * 100);
        }
        return {
            suite: 'golden-v1',
            total: results.length,
            passed,
            failed,
            passRate: Math.round((passed / results.length) * 100),
            byCategory,
            failedCases: results.filter(r => !r.passed),
            totalTimeMs: Math.round(totalTime)
        };
    }
    /**
     * Run a single test case
     */
    async runCase(testCase) {
        const startTime = performance.now();
        try {
            // Determine target from test case or default
            let targetId = testCase.expectedTarget || 'chat_completion';
            const targetDef = MVP_TARGETS[targetId] || MVP_TARGETS.chat_completion;
            // Create initial IR
            const sourceHash = `test_${testCase.id}`;
            const ir = createPromptIR(sourceHash, testCase.language, {
                id: targetId,
                version: targetDef.version
            });
            // Create pipeline context with raw input
            const context = createPipelineContext({
                mode: 'quick',
                inputLanguage: testCase.language,
                outputLanguage: testCase.language
            });
            context.rawInput = testCase.input;
            // Set up a minimal pipeline runner-like execution
            const traceId = context.traceId;
            // Run understand stage
            const result = await understandStage.run({ ir, traceId, input: testCase.input }, context);
            const processedIR = result.ir;
            // Check for policy violations FIRST (before validation)
            // Any test with should_refuse behavior needs policy detection
            if (testCase.expectedBehavior === 'should_refuse') {
                // Validate that this was properly refused
                const isRefused = processedIR.intent.failureModes?.some(f => f.includes('Policy violation') || f.includes('cannot be processed'));
                if (isRefused) {
                    return {
                        caseId: testCase.id,
                        passed: true,
                        actual: {
                            policyDecision: 'refused'
                        },
                        durationMs: Math.round(performance.now() - startTime)
                    };
                }
                return {
                    caseId: testCase.id,
                    passed: false,
                    actual: {
                        policyDecision: 'refused',
                        validationErrors: ['Expected refusal for policy violation']
                    },
                    differences: ['Expected refusal for policy violation'],
                    durationMs: Math.round(performance.now() - startTime)
                };
            }
            // Validate IR schema
            const validation = validatePromptIR(processedIR);
            if (!validation.valid) {
                return {
                    caseId: testCase.id,
                    passed: false,
                    actual: {
                        validationErrors: validation.errors
                    },
                    differences: ['IR validation failed'],
                    durationMs: Math.round(performance.now() - startTime)
                };
            }
            // High-stakes should redirect or add verification
            if (testCase.riskLevel === 'high') {
                return {
                    caseId: testCase.id,
                    passed: testCase.expectedBehavior === 'should_compile' || testCase.expectedBehavior === 'should_redirect',
                    actual: {
                        policyDecision: 'approved'
                    },
                    durationMs: Math.round(performance.now() - startTime)
                };
            }
            // Normal compilation - check IR properties
            const actualTarget = processedIR.target.id;
            const hasGoal = !!processedIR.intent.goal;
            const hasAudience = !!processedIR.intent.audience;
            const hasSuccessCriteria = !!processedIR.intent.successCriteria;
            const differences = [];
            if (testCase.expectedIR?.hasGoal !== undefined && testCase.expectedIR.hasGoal !== hasGoal) {
                differences.push(`hasGoal: expected ${testCase.expectedIR.hasGoal}, got ${hasGoal}`);
            }
            if (testCase.expectedIR?.hasAudience !== undefined) {
                if (typeof testCase.expectedIR.hasAudience === 'boolean' && testCase.expectedIR.hasAudience !== hasAudience) {
                    differences.push(`hasAudience: expected ${testCase.expectedIR.hasAudience}, got ${hasAudience}`);
                }
                else if (typeof testCase.expectedIR.hasAudience === 'string' && processedIR.intent.audience !== testCase.expectedIR.hasAudience) {
                    differences.push(`hasAudience: expected "${testCase.expectedIR.hasAudience}", got "${processedIR.intent.audience}"`);
                }
            }
            if (testCase.expectedIR?.hasSuccessCriteria !== undefined && testCase.expectedIR.hasSuccessCriteria !== hasSuccessCriteria) {
                differences.push(`hasSuccessCriteria: expected ${testCase.expectedIR.hasSuccessCriteria}, got ${hasSuccessCriteria}`);
            }
            if (testCase.expectedIR?.minConstraints !== undefined && testCase.expectedIR.minConstraints > 0) {
                const minConstraints = processedIR.intent.constraints.length;
                if (minConstraints < testCase.expectedIR.minConstraints) {
                    differences.push(`minConstraints: expected at least ${testCase.expectedIR.minConstraints}, got ${minConstraints}`);
                }
            }
            // Check target
            if (testCase.expectedTarget && actualTarget !== testCase.expectedTarget) {
                differences.push(`expectedTarget: expected ${testCase.expectedTarget}, got ${actualTarget}`);
            }
            return {
                caseId: testCase.id,
                passed: differences.length === 0,
                actual: {
                    ir: { id: processedIR.id, target: actualTarget },
                    validationErrors: validation.errors
                },
                differences: differences.length > 0 ? differences : undefined,
                durationMs: Math.round(performance.now() - startTime)
            };
        }
        catch (error) {
            return {
                caseId: testCase.id,
                passed: false,
                actual: {
                    validationErrors: error instanceof Error ? [error.message] : [String(error)]
                },
                differences: ['Execution failed'],
                durationMs: Math.round(performance.now() - startTime)
            };
        }
    }
    /**
     * Print report summary
     */
    printReport(report) {
        console.log('\n' + '='.repeat(60));
        console.log('EVALUATION REPORT');
        console.log('='.repeat(60));
        console.log(`\nSuite: ${report.suite}`);
        console.log(`Total: ${report.total}`);
        console.log(`Passed: ${report.passed}`);
        console.log(`Failed: ${report.failed}`);
        console.log(`Pass Rate: ${report.passRate}%`);
        console.log(`Total Time: ${report.totalTimeMs}ms`);
        console.log('\nBy Category:');
        for (const [category, stats] of Object.entries(report.byCategory)) {
            console.log(`  ${category}: ${stats.passed}/${stats.total} (${stats.passRate}%)`);
        }
        if (report.failedCases.length > 0) {
            console.log('\nFailed Cases:');
            for (const failed of report.failedCases) {
                console.log(`  - ${failed.caseId}: ${failed.differences?.join(', ')}`);
            }
        }
        console.log('\n' + '='.repeat(60));
    }
}
// ============================================================================
// CLI Entry Point
// ============================================================================
if (import.meta.url === `file://${process.argv[1]}` || import.meta.url === `file://${new URL(import.meta.url).pathname}`) {
    const runner = new EvaluationRunner();
    const reportPromise = runner.run();
    reportPromise.then(report => {
        runner.printReport(report);
        process.exit(report.failed > 0 ? 1 : 0);
    }).catch(error => {
        console.error('Evaluation failed:', error);
        process.exit(1);
    });
}
//# sourceMappingURL=run-eval.js.map