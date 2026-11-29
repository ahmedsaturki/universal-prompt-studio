/**
 * Compile Stage
 *
 * Renders the Prompt IR to the target format using templates.
 */
import { STAGES, createCacheKey } from '../types.js';
import { MVP_TARGETS } from '@prompt-studio/core';
/**
 * Render a template with variables
 */
function renderTemplate(template, variables) {
    let result = template;
    // Replace {{variable}} patterns
    for (const [key, value] of Object.entries(variables)) {
        const pattern = new RegExp(`\\{\\{${key}}\\}\\}`, 'g');
        result = result.replace(pattern, value);
    }
    // Replace unmatched placeholders with [missing: variable]
    result = result.replace(/\{\{(\w+)\}\}/g, (_, key) => `[missing: ${key}]`);
    return result.trim();
}
/**
 * Get target definition by ID
 */
function getTargetDefinition(targetId) {
    return MVP_TARGETS[targetId] || undefined;
}
/**
 * Compile prompt for chat_completion target
 */
function compileChatCompletion(ir) {
    const target = getTargetDefinition('chat_completion');
    if (!target)
        throw new Error('chat_completion target not found');
    const intent = ir.intent;
    const variables = {
        context: `Goal: ${intent.goal}\n\nAudience: ${intent.audience}`,
        task: intent.goal,
        constraints_section: intent.constraints.length > 0
            ? `\n<constraints>\n${intent.constraints.map(c => `- ${c.description}`).join('\n')}\n</constraints>`
            : '',
        output_format: '\n<output_format>\nSpecify the expected output structure clearly\n</output_format>',
        success_criteria: intent.successCriteria
    };
    const content = renderTemplate(target.template, variables);
    // Generate provenance links
    const contentStr = content.toString();
    const provenance = [];
    const addProvenance = (text, source, sourceRef) => {
        const idx = contentStr.indexOf(text);
        if (idx >= 0) {
            provenance.push({
                span: [idx, idx + text.length],
                source,
                sourceRef,
                confidence: 0.9,
                explanation: `Derived from ${source === 'input' ? 'user input' : 'system inference'}`
            });
        }
    };
    // Add provenance for key sections
    addProvenance(`Goal: ${intent.goal}`, 'input', 'sourceHash');
    addProvenance(intent.audience, 'inference', 'audience_extraction');
    addProvenance(intent.successCriteria, 'input', 'success_criteria');
    return { content, provenance };
}
/**
 * Compile prompt for system_prompt target
 */
function compileSystemPrompt(ir) {
    const target = getTargetDefinition('system_prompt');
    if (!target)
        throw new Error('system_prompt target not found');
    const intent = ir.intent;
    const variables = {
        situation: `You are configured to act as an AI assistant. Your role is to provide helpful, accurate, and safe responses.`,
        user_profile: intent.audience,
        principles: `Follow the user's instructions while maintaining safety and helpfulness. Adapt tone to the user's style.`,
        decision_rules: intent.constraints.map(c => `- ${c.description}`).join('\n') || 'None specified'
    };
    const content = renderTemplate(target.template, variables);
    const contentStr = content.toString();
    const provenance = [
        {
            span: [0, contentStr.length],
            source: 'inference',
            sourceRef: 'system_prompt_compiler',
            confidence: 0.9,
            explanation: 'Generated from intent ledger and target template'
        }
    ];
    return { content, provenance };
}
/**
 * Compile prompt for project_instructions target
 */
function compileProjectInstructions(ir) {
    const target = getTargetDefinition('project_instructions');
    if (!target)
        throw new Error('project_instructions target not found');
    const intent = ir.intent;
    const variables = {
        project_name: 'Prompt Studio Project',
        project_context: `Purpose: ${intent.goal}\n\nAudience: ${intent.audience}`,
        conventions: `- Keep responses concise\n- Use bullet points for lists\n- Cite sources when making claims`,
        session_conventions: '- Follow the tone guidelines above'
    };
    const content = renderTemplate(target.template, variables);
    const contentStr = content.toString();
    const provenance = [
        {
            span: [0, contentStr.length],
            source: 'inference',
            sourceRef: 'project_instructions_compiler',
            confidence: 0.9,
            explanation: 'Generated from intent ledger with project conventions'
        }
    ];
    return { content, provenance };
}
/**
 * Compile prompt for markdown_prompt target
 */
function compileMarkdownPrompt(ir) {
    const target = getTargetDefinition('markdown_prompt');
    if (!target)
        throw new Error('markdown_prompt target not found');
    const intent = ir.intent;
    const variables = {
        title: `Instructions: ${intent.goal.substring(0, 50)}...`,
        body: `## Context\n${intent.goal}\n\n## Audience\n${intent.audience}\n\n## Requirements\n${intent.constraints.map(c => `- ${c.description}`).join('\n') || 'None specified'}`,
        success_criteria: intent.successCriteria
    };
    const content = renderTemplate(target.template, variables);
    const contentStr = content.toString();
    const provenance = [];
    return { content, provenance };
}
/**
 * Compile prompt for two_step_chain target
 */
function compileTwoStepChain(ir) {
    const target = getTargetDefinition('two_step_chain');
    if (!target)
        throw new Error('two_step_chain target not found');
    const intent = ir.intent;
    const variables = {
        step1_name: 'Analyze Requirements',
        step1_description: `Given the request: "${intent.goal}", identify the core requirements and extract key information.`,
        step1_input_contract: 'Raw user request text',
        step1_output_contract: 'Structured list of requirements with clear boundaries',
        step1_quality_gate: 'All essential requirements identified and no contradictory constraints found',
        step2_name: 'Generate Output',
        step2_description: `Create the final output based on the structured requirements.`,
        step2_input_contract: 'List of validated requirements from Step 1',
        step2_output_contract: 'Output that meets all requirements and success criteria',
        step2_quality_gate: 'Output matches requirements and exceeds success criteria'
    };
    const content = renderTemplate(target.template, variables);
    const contentStr = content.toString();
    const provenance = [
        {
            span: [0, contentStr.length],
            source: 'inference',
            sourceRef: 'chain_compiler',
            confidence: 0.85,
            explanation: 'Generated from intent ledger with two-step chain pattern'
        }
    ];
    return { content, provenance };
}
/**
 * Stage handler for Compile stage
 */
export const compileStage = {
    id: 'compile',
    async run(input, context) {
        const targetId = input.ir.target.id;
        const target = getTargetDefinition(targetId);
        if (!target) {
            throw new Error(`Target "${targetId}" not found`);
        }
        let compiled;
        switch (targetId) {
            case 'chat_completion':
                compiled = compileChatCompletion(input.ir);
                break;
            case 'system_prompt':
                compiled = compileSystemPrompt(input.ir);
                break;
            case 'project_instructions':
                compiled = compileProjectInstructions(input.ir);
                break;
            case 'markdown_prompt':
                compiled = compileMarkdownPrompt(input.ir);
                break;
            case 'two_step_chain':
                compiled = compileTwoStepChain(input.ir);
                break;
            default:
                throw new Error(`Unknown target: ${targetId}`);
        }
        // Add rendered content and provenance to IR
        const outputIR = {
            ...input.ir,
            rendered: compiled.content,
            provenance: compiled.provenance,
            tags: {
                ...input.ir.tags,
                compiled_at: new Date().toISOString(),
                target_version: target.version
            }
        };
        // Store rendered output
        const assumptions = [
            {
                type: 'default',
                description: `Compiled to target: ${targetId}`,
                source: 'pipeline',
                confidence: 1.0,
                confirmed: true
            }
        ];
        return {
            ir: outputIR,
            assumptions
        };
    },
    cacheKey: (ir) => {
        return createCacheKey(STAGES.COMPILE, ir, ir.outputLanguage);
    },
    cacheable: true,
    timeoutMs: 15000
};
//# sourceMappingURL=compile.js.map