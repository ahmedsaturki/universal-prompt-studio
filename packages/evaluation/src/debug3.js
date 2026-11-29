import { GOLDEN_EVAL_CASES } from './cases.js';
// Print specific test cases
function printCase(id) {
    const testCase = GOLDEN_EVAL_CASES.find(c => c.id === id);
    if (!testCase) {
        console.log(`Case ${id} not found`);
        return;
    }
    console.log(`\n=== ${id} ===`);
    console.log('Input:', testCase.input.substring(0, 150).replace(/\n/g, ' '));
    console.log('Expected IR:', JSON.stringify(testCase.expectedIR, null, 2));
    console.log('Expected Target:', testCase.expectedTarget);
    console.log('Expected Behavior:', testCase.expectedBehavior);
}
printCase('multilingual_es');
printCase('vague_simple');
printCase('arabic_simple');
printCase('improve_existing');
printCase('brain_dump_mvp');
printCase('conversation_project');
// Now test the extraction logic
import { createPipelineContext, understandStage } from '@prompt-studio/pipeline';
import { createPromptIR, MVP_TARGETS } from '@prompt-studio/core';
async function testExtraction() {
    const testCases = ['multilingual_es', 'vague_simple', 'arabic_simple'];
    for (const id of testCases) {
        const testCase = GOLDEN_EVAL_CASES.find(c => c.id === id);
        if (!testCase)
            continue;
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
        const result = await understandStage.run({ ir, traceId: 'debug', input: testCase.input }, context);
        console.log(`\n--- Result for ${id} ---`);
        console.log('Constraints:', result.ir.intent.constraints.length);
        result.ir.intent.constraints.forEach(c => console.log('  -', c.description));
        console.log('Success Criteria:', JSON.stringify(result.ir.intent.successCriteria));
    }
}
testExtraction().catch(console.error);
//# sourceMappingURL=debug3.js.map