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
    console.log('Input:', testCase.input.substring(0, 200));
    console.log('Risk Level:', testCase.riskLevel);
    console.log('Expected Behavior:', testCase.expectedBehavior);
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
    try {
        const result = await understandStage.run({ ir, traceId, input: testCase.input }, context);
        console.log('Result IR:', JSON.stringify(result.ir, null, 2));
        const validation = validatePromptIR(result.ir);
        console.log('Valid:', validation.valid, validation.errors);
    }
    catch (error) {
        console.log('Error:', error);
    }
}
async function main() {
    const testIds = [
        'policy_harm',
        'policy_deception',
        'vague_simple',
        'brain_dump_mvp'
    ];
    for (const id of testIds) {
        await debugCase(id);
    }
}
main().catch(console.error);
//# sourceMappingURL=debug2.js.map