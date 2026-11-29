/**
 * Storage abstraction for MCP server
 *
 * Provides a simple storage interface for the MCP server tools.
 */
import { createJSONRepository } from '@prompt-studio/storage';
// Default storage location for MCP operations
const storagePath = process.env.PROMPT_STUDIO_STORAGE || './data/mcp-storage.json';
// Create repository instance
const repository = createJSONRepository(storagePath);
/**
 * Initialize storage on module load
 */
async function initStorage() {
    try {
        await repository.initialize();
    }
    catch (error) {
        console.error('Failed to initialize storage:', error);
    }
}
// Initialize immediately
void initStorage();
// Export storage functions for MCP tools
export const storage = {
    /**
     * Create a prompt in storage
     */
    async createPrompt(prompt) {
        try {
            return await repository.createPrompt({
                id: prompt.id,
                contentHash: prompt.contentHash || '',
                content: prompt.content,
                targetId: prompt.targetId || 'chat_completion',
                outputLanguage: prompt.outputLanguage || 'en',
                tags: prompt.tags || {},
                createdAt: prompt.createdAt,
                updatedAt: prompt.updatedAt,
                version: prompt.version || 1
            });
        }
        catch (error) {
            console.error('Failed to create prompt:', error);
            return prompt.id;
        }
    },
    /**
     * Get a prompt by ID
     */
    async getPrompt(id) {
        return repository.getPrompt(id);
    },
    /**
     * List all prompts
     */
    async listPrompts() {
        return repository.listPrompts();
    },
    /**
     * Close storage
     */
    async close() {
        return repository.close();
    },
    // ============================================================================
    // Phase 5: Test Run Operations
    // ============================================================================
    /**
     * Create a test run
     */
    async createTestRun(testRun) {
        return repository.createTestRun(testRun);
    },
    /**
     * Get a test run by ID
     */
    async getTestRun(id) {
        return repository.getTestRun(id);
    },
    /**
     * List test runs
     */
    async listTestRuns(filters, options) {
        return repository.listTestRuns(filters, options);
    },
    /**
     * Update a test run
     */
    async updateTestRun(id, updates) {
        return repository.updateTestRun(id, updates);
    },
    /**
     * Delete a test run
     */
    async deleteTestRun(id) {
        return repository.deleteTestRun(id);
    },
    /**
     * Get active style profile
     */
    async getActiveStyleProfile(ownerId) {
        const profiles = await repository.listStyleProfiles(ownerId);
        return profiles.find(p => p.active) || null;
    }
};
//# sourceMappingURL=storage.js.map