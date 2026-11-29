/**
 * @prompt-studio/skill - Studio Skill for Agent Integration
 *
 * Provides MCP-style tools for prompt engineering workflows.
 * Enables AI agents to use the Prompt Studio pipeline through natural language tools.
 */
// Helper functions
/**
 * Format a tool result for agent consumption
 */
export function formatResult(result) {
    if (result.error) {
        return `Error: ${result.error}`;
    }
    return JSON.stringify(result.data, null, 2);
}
/**
 * Check if a critique result is ready for use
 */
export function isReadyForUse(critiqueResult) {
    return critiqueResult.verdict === 'pass' && critiqueResult.issues.length === 0;
}
/**
 * Get quick action description for refinement
 */
export function getQuickActionDescription(action) {
    const actions = {
        'shorter': 'Reduce token count and length',
        'stricter': 'Add more specific constraints and requirements',
        'more concrete': 'Add examples, formats, and concrete details',
        'remove assumptions': 'Make implicit knowledge explicit',
        'make it a system prompt': 'Convert to system role instruction format',
        'add examples': 'Include concrete examples for clarity',
        'improve structure': 'Enhance organization and flow'
    };
    return actions[action] || `Apply quick action: ${action}`;
}
/**
 * Validate tool name
 */
export function isValidToolName(name) {
    return ['studio_understand', 'studio_compile', 'studio_critique', 'studio_refine', 'studio_decompose', 'studio_library'].includes(name);
}
//# sourceMappingURL=index.js.map