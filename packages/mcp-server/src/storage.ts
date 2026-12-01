/**
 * Storage abstraction for MCP server
 *
 * Provides a simple storage interface for the MCP server tools.
 */

import {
  createJSONRepository,
  type PromptEntity,
  type TestRunEntity,
} from "@prompt-studio/storage";

// Default storage location for MCP operations
const storagePath =
  process.env.PROMPT_STUDIO_STORAGE || "./data/mcp-storage.json";

// Create repository instance
const repository = createJSONRepository(storagePath);

/**
 * Initialize storage on module load
 */
async function initStorage(): Promise<void> {
  try {
    await repository.initialize();
  } catch (error) {
    console.error("Failed to initialize storage:", error);
  }
}

// Initialize immediately
void initStorage();

// Export storage functions for MCP tools
export const storage = {
  /**
   * Create a prompt in storage
   */
  async createPrompt(
    prompt: Partial<PromptEntity> & {
      id: string;
      content: string;
      createdAt: string;
      updatedAt: string;
      version: number;
    },
  ): Promise<string> {
    try {
      return await repository.createPrompt({
        id: prompt.id,
        contentHash: prompt.contentHash || "",
        content: prompt.content,
        targetId: prompt.targetId || "chat_completion",
        outputLanguage: prompt.outputLanguage || "en",
        tags: prompt.tags || {},
        createdAt: prompt.createdAt,
        updatedAt: prompt.updatedAt,
        version: prompt.version || 1,
      });
    } catch (error) {
      console.error("Failed to create prompt:", error);
      return prompt.id;
    }
  },

  /**
   * Get a prompt by ID
   */
  async getPrompt(id: string): Promise<PromptEntity | null> {
    return repository.getPrompt(id);
  },

  /**
   * List all prompts
   */
  async listPrompts(): Promise<PromptEntity[]> {
    return repository.listPrompts();
  },

  /**
   * Close storage
   */
  async close(): Promise<void> {
    return repository.close();
  },

  // ============================================================================
  // Phase 5: Test Run Operations
  // ============================================================================

  /**
   * Create a test run
   */
  async createTestRun(testRun: TestRunEntity): Promise<string> {
    return repository.createTestRun(testRun);
  },

  /**
   * Get a test run by ID
   */
  async getTestRun(id: string): Promise<TestRunEntity | null> {
    return repository.getTestRun(id);
  },

  /**
   * List test runs
   */
  async listTestRuns(filters?: any, options?: any): Promise<TestRunEntity[]> {
    return repository.listTestRuns(filters, options);
  },

  /**
   * Update a test run
   */
  async updateTestRun(
    id: string,
    updates: Partial<TestRunEntity>,
  ): Promise<TestRunEntity | null> {
    return repository.updateTestRun(id, updates);
  },

  /**
   * Delete a test run
   */
  async deleteTestRun(id: string): Promise<void> {
    return repository.deleteTestRun(id);
  },

  /**
   * Get active style profile
   */
  async getActiveStyleProfile(ownerId: string): Promise<any | null> {
    const profiles = await repository.listStyleProfiles(ownerId);
    return profiles.find((p) => p.active) || null;
  },
};
