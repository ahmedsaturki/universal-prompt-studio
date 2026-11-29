import { GOLDEN_EVAL_CASES } from './cases.js';
import { validatePromptIR, createPromptIR, MVP_TARGETS } from '@prompt-studio/core';
import { createPipelineContext, understandStage } from '@prompt-studio/pipeline';
async function debugCase(id) {
    const testCase = GOLDEN_EVAL_CASES.find(c => c.id === id);
    if (!testCase) {
        console.log(`Case ${id} not found`);
        return;
    }
    console.log(`\n==================== DEBUG: ${id} ====================`);
    console.log('Input:', testCase.input.substring(0, 150).replace(/\n/g, ' '));
    console.log('Sentence count:', testCase.input.split(/[.!?]/).length);
    console.log('Expected IR:', JSON.stringify(testCase.expectedIR, null, 2));
    const targetId = testCase.expectedTarget || 'chat_completion';
    const targetDef = MVP_TARGETS[targetId] || MVP_TARGETS.chat_completion;
    const sourceHash = `test_${testCase.id}`;
    const ir = createPromptIR(sourceHash, testCase.language, {
        id: targetId,
        version: targetDef.version
    });
    const context = createPipelineContext({
        mode: 'quick',
        inputLanguage: testCase.language,
        outputLanguage: testCase.language
    });
    context.rawInput = testCase.input;
    const traceId = context.traceId;
    const result = await understandStage.run({ ir, traceId, input: testCase.input }, context);
    console.log('Result:');
    console.log('  Goal:', JSON.stringify(result.ir.intent.goal.substring(0, 50)));
    console.log('  Audience:', result.ir.intent.audience);
    console.log('  Success Criteria:', JSON.stringify(result.ir.intent.successCriteria));
    console.log('  Constraints:', result.ir.intent.constraints.length);
    console.log('  Failure Modes:', result.ir.intent.failureModes);
    const validation = validatePromptIR(result.ir);
    console.log('  Valid:', validation.valid, validation.errors);
}
async function main() {
    const testIds = [
        'mixed_lang',
        'vague_simple'
    ];
    for (const id of testIds) {
        await debugCase(id);
    }
}
main().catch(console.error);
//# sourceMappingURL=debug4.js.map