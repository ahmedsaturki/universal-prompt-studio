/**
 * Storage Types
 *
 * Type definitions for storage entities and operations.
 */

import type { PromptIR, CritiqueResult, Assumption } from "@prompt-studio/core";

// ============================================================================
// Entity Types
// ============================================================================

export interface PromptEntity {
  /** Unique ID */
  id: string;

  /** SHA-256 hash of the prompt content */
  contentHash: string;

  /** The prompt content (markdown or text) */
  content: string;

  /**
   * The compiled IR this content was rendered from.
   *
   * Without it a saved prompt is a dead copy of its rendered text: it can be
   * read but not reopened in the workspace. Optional because prompts saved
   * before this field existed only have their rendered content.
   */
  ir?: PromptIR;

  /** Target ID for the prompt */
  targetId: string;

  /** Output language */
  outputLanguage: string;

  /** Prompt title */
  title?: string;

  /** Description of the prompt */
  description?: string;

  /** Metadata tags */
  tags: Record<string, string | string[]>;

  /** Status in prompt lifecycle */
  status?: "draft" | "in_progress" | "completed" | "archived";

  /** Created timestamp */
  createdAt: string;

  /** Last modified timestamp */
  updatedAt: string;

  /** Version number (current/latest version) */
  version: number;

  /** Parent prompt ID (for forks) */
  parentId?: string;

  /** Project ID this belongs to */
  projectId?: string;
}

export interface UnderstandingEntity {
  /** Unique ID */
  id: string;

  /** Associated prompt ID (if any) */
  promptId?: string;

  /** SHA-256 hash of input */
  inputHash: string;

  /** Original user input */
  input: string;

  /** Extracted intent JSON */
  intentJson: string;

  /** Identified gaps (JSON array) */
  gapsJson: string;

  /** Detected contradictions (JSON array) */
  contradictionsJson: string;

  /** Assumptions (JSON array) */
  assumptionsJson: string;

  /** Source language */
  sourceLanguage: string;

  /** Output language requested */
  outputLanguage: string;

  /** Created timestamp */
  createdAt: string;

  /** Processing status */
  status: "pending" | "processing" | "completed" | "failed";

  /** Error message if failed */
  errorMessage?: string;
}

export interface CritiqueEntity {
  /** Unique ID */
  id: string;

  /** Associated prompt ID */
  promptId: string;

  /** Full critique result JSON */
  critiqueJson: string;

  /** Scores by dimension (JSON) */
  scoresJson: string;

  /** Issues found (JSON array) */
  issuesJson: string;

  /** Verdict: pass/revise/fail */
  verdict: "pass" | "revise" | "fail";

  /** Overall score (0-50) - cached for fast querying */
  overallScore?: number;

  /** Number of issues found */
  issuesCount?: number;

  /** Created timestamp */
  createdAt: string;

  /** Model used for critique */
  modelUsed?: string;

  /** Token count */
  tokenCount?: number;
}

export interface VersionEntity {
  /** Unique ID */
  id: string;

  /** Parent version ID */
  parentId?: string;

  /** Associated prompt ID */
  promptId: string;

  /** Version description/changes */
  description: string;

  /** Version number (semantic) */
  version: string;

  /** Commit hash or identifier */
  commitId?: string;

  /** Author of this version */
  authorId?: string;

  /** Tags for this version */
  tags: string[];

  /** Created timestamp */
  createdAt: string;

  /** IR JSON snapshot */
  irSnapshot?: string;
}

export interface RefinementEntity {
  /** Unique ID */
  id: string;

  /** Parent prompt version */
  promptId: string;

  /** Parent version ID */
  parentVersionId: string;

  /** Child prompt ID (resulting prompt) */
  childPromptId: string;

  /** Child version ID */
  childVersionId: string;

  /** Feedback that triggered refinement */
  feedback: string;

  /** Number of refinement cycles */
  cycle: number;

  /** Resulting verdict */
  verdict: "pass" | "revise" | "fail";

  /** Created timestamp */
  createdAt: string;
}

export interface ProjectEntity {
  /** Unique ID */
  id: string;

  /** Project name */
  name: string;

  /** Project description */
  description?: string;

  /** Owner/user ID */
  ownerId: string;

  /** Project metadata */
  tags: Record<string, string | string[]>;

  /** Optional custom metadata */
  metadata?: Record<string, string | string[]>;

  /** Created timestamp */
  createdAt: string;

  /** Last modified timestamp */
  updatedAt: string;

  /** Prompt count */
  promptCount: number;
}

export interface StyleProfile {
  /** Unique ID */
  id: string;

  /** Profile name */
  name: string;

  /** Profile description */
  description?: string;

  /** Owner/user ID */
  ownerId: string;

  /** Style parameters */
  style: {
    /** Tone of voice */
    tone?:
      | "formal"
      | "informal"
      | "professional"
      | "casual"
      | "technical"
      | "creative";

    /** Writing style */
    style?:
      | "narrative"
      | "expository"
      | "descriptive"
      | "persuasive"
      | "instructional";

    /** Sentence structure preference */
    sentenceStructure?: "short" | "medium" | "long" | "varied";

    /** Vocabulary level */
    vocabulary?: "simple" | "moderate" | "complex" | "technical";

    /** Pace of writing */
    pace?: "slow" | "moderate" | "fast";

    /** Use of examples */
    examples?: "always" | "sometimes" | "never";

    /** Use of analogies */
    analogies?: boolean;

    /** Use of active voice */
    activeVoice?: boolean;

    /** Use of contractions */
    contractions?: boolean;

    /** Formality level (0-1) */
    formality?: number;

    /** Creativity level (0-1) */
    creativity?: number;
  };

  /** Tags for categorization */
  tags: string[];

  /** Whether this profile is active */
  active: boolean;

  /** Created timestamp */
  createdAt: string;

  /** Last modified timestamp */
  updatedAt: string;
}

// ============================================================================
// Test Run Entity (Phase 5)
// ============================================================================

export interface TestRunEntity {
  /** Unique ID */
  id: string;

  /** Associated prompt ID (if any) */
  promptId?: string;

  /** Style profile ID to apply */
  styleProfileId?: string;

  /** Status of the test run */
  status: "pending" | "running" | "completed" | "failed" | "cancelled";

  /** Trace ID for the pipeline run */
  traceId?: string;

  /** Input text used for the test */
  input: string;

  /** Number of test iterations */
  iterations?: number;

  /** Current iteration number */
  currentIteration?: number;

  /** Input language */
  inputLanguage?: string;

  /** Output language */
  outputLanguage?: string;

  /** Target ID for compilation */
  targetId?: string;

  /** Mode: 'quick' or 'guided' */
  mode?: "quick" | "guided";

  /** Created timestamp */
  createdAt: string;

  /** Started timestamp */
  startedAt?: string;

  /** Completed timestamp */
  completedAt?: string;

  /** Error message if failed */
  errorMessage?: string;

  /** Test results (JSON array) */
  resultsJson?: string;

  /** Output from the test run (JSON) */
  output?: unknown;
}

export interface ServerEntity {
  /** Unique ID */
  id: string;
  /** Server name */
  name: string;
  /** Server URL */
  url?: string;
  /** Server type */
  type?: string;
  /** Server metadata */
  metadata?: Record<string, string | string[]>;
  /** Created timestamp */
  createdAt: string;
  /** Last modified timestamp */
  updatedAt: string;
}

export interface TestRunFilters {
  /** Status filter */
  status?: TestRunEntity["status"];

  /** Prompt ID filter */
  promptId?: string;

  /** Style profile ID filter */
  styleProfileId?: string;

  /** Created after timestamp (ISO 8601) */
  createdAfter?: string;

  /** Created before timestamp (ISO 8601) */
  createdBefore?: string;
}

// ============================================================================
// Storage Configuration
// ============================================================================

export interface JSONConfig {
  type: "json";
  path: string;
}

export interface SQLiteConfig {
  type: "sqlite";
  path: string;
}

export interface PostgresConfig {
  type: "postgresql";
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl?: boolean;
}

export type DatabaseConfig = JSONConfig | SQLiteConfig | PostgresConfig;

// ============================================================================
// Query Options
// ============================================================================

export interface QueryOptions {
  limit?: number;
  offset?: number;
  orderBy?: string;
  orderDir?: "ASC" | "DESC";
}

export interface PromptFilters {
  targetId?: string;
  outputLanguage?: string;
  projectId?: string;
  tags?: Record<string, string | string[]>;
  search?: string;
  /** Source hash to find prompts by input */
  sourceHash?: string;
  /** Content hash to find duplicates */
  contentHash?: string;
  /** Parent prompt ID (for forks) */
  parentId?: string;
  /** Created after timestamp (ISO 8601) */
  createdAfter?: string;
  /** Created before timestamp (ISO 8601) */
  createdBefore?: string;
  /** Updated after timestamp (ISO 8601) */
  updatedAfter?: string;
  /** Updated before timestamp (ISO 8601) */
  updatedBefore?: string;
  /** Minimum version number */
  minVersion?: number;
  /** Maximum version number */
  maxVersion?: number;
  /** Has critique result */
  hasCritique?: boolean;
  /** Has rendered output */
  hasRendered?: boolean;
  /** Verdict filter: pass, revise, or fail */
  verdict?: "pass" | "revise" | "fail";
  /** Minimum rubric score (0-50) */
  minScore?: number;
  /** Maximum rubric score (0-50) */
  maxScore?: number;
  /** Status filter for prompt lifecycle */
  status?: "draft" | "in_progress" | "completed" | "archived";
}

// ============================================================================
// Critique Filters
// ============================================================================

export interface CritiqueFilters {
  /** Verdict filter: pass, revise, or fail */
  verdict?: "pass" | "revise" | "fail";
  /** Minimum rubric score (0-50) */
  minScore?: number;
  /** Maximum rubric score (0-50) */
  maxScore?: number;
  /** Minimum number of issues */
  minIssues?: number;
  /** Has specific dimension score */
  dimensionId?: string;
  /** Minimum dimension score */
  minDimensionScore?: number;
}

// ============================================================================
// Storage Repository Interface
// ============================================================================

export interface StorageRepository {
  // Prompt operations
  createPrompt(prompt: PromptEntity): Promise<string>;
  getPrompt(id: string): Promise<PromptEntity | null>;
  getPromptByHash(hash: string): Promise<PromptEntity | null>;
  listPrompts(
    filters?: PromptFilters,
    options?: QueryOptions,
  ): Promise<PromptEntity[]>;
  updatePrompt(
    id: string,
    updates: Partial<PromptEntity>,
  ): Promise<PromptEntity | null>;
  deletePrompt(id: string): Promise<void>;
  forkPrompt(id: string, description?: string): Promise<string>;

  // Understanding operations
  createUnderstanding(understanding: UnderstandingEntity): Promise<string>;
  getUnderstanding(id: string): Promise<UnderstandingEntity | null>;
  getUnderstandingByInputHash(
    hash: string,
  ): Promise<UnderstandingEntity | null>;
  listUnderstandings(options?: QueryOptions): Promise<UnderstandingEntity[]>;
  updateUnderstandingStatus(
    id: string,
    status: UnderstandingEntity["status"],
    errorMessage?: string,
  ): Promise<void>;

  // Critique operations
  createCritique(critique: CritiqueEntity): Promise<string>;
  getCritique(id: string): Promise<CritiqueEntity | null>;
  getCritiqueByPromptId(promptId: string): Promise<CritiqueEntity | null>;
  listCritiques(
    promptId: string,
    filters?: CritiqueFilters,
    options?: QueryOptions,
  ): Promise<CritiqueEntity[]>;
  deleteCritique(id: string): Promise<void>;
  updateCritiqueVerdict(
    id: string,
    verdict: CritiqueEntity["verdict"],
    overallScore?: number,
  ): Promise<void>;

  // Version operations
  createVersion(version: VersionEntity): Promise<string>;
  getVersion(id: string): Promise<VersionEntity | null>;
  getVersionsByPromptId(
    promptId: string,
    options?: QueryOptions,
  ): Promise<VersionEntity[]>;
  listVersions(promptId: string): Promise<VersionEntity[]>;
  getLatestVersion(promptId: string): Promise<VersionEntity | null>;
  updateVersion(id: string, updates: Partial<VersionEntity>): Promise<void>;
  deleteVersion(id: string): Promise<void>;

  // Refinement operations
  createRefinement(refinement: RefinementEntity): Promise<string>;
  listRefinements(promptId: string): Promise<RefinementEntity[]>;
  getRefinement(id: string): Promise<RefinementEntity | null>;

  // Project operations
  createProject(project: ProjectEntity): Promise<string>;
  getProject(id: string): Promise<ProjectEntity | null>;
  listProjects(
    ownerId?: string,
    options?: QueryOptions,
  ): Promise<ProjectEntity[]>;
  updateProject(id: string, updates: Partial<ProjectEntity>): Promise<void>;
  deleteProject(id: string): Promise<void>;
  incrementPromptCount(projectId: string): Promise<void>;

  // Project items operations (shared context)
  getProjectItems(
    projectId: string,
    types?: ("prompt" | "version" | "refinement" | "critique")[],
    options?: QueryOptions,
  ): Promise<{
    prompts: PromptEntity[];
    versions: VersionEntity[];
    refinements: RefinementEntity[];
    critiques: CritiqueEntity[];
  }>;

  // Version restore-as-new
  restoreVersionAsNew(versionId: string, title?: string): Promise<string>;

  // Style Profile operations (Phase 4)
  createStyleProfile(profile: StyleProfile): Promise<string>;
  getStyleProfile(id: string): Promise<StyleProfile | null>;
  listStyleProfiles(
    ownerId: string,
    options?: QueryOptions,
  ): Promise<StyleProfile[]>;
  updateStyleProfile(id: string, updates: Partial<StyleProfile>): Promise<void>;
  deleteStyleProfile(id: string): Promise<void>;
  activateStyleProfile(id: string): Promise<void>;
  resetStyleProfile(id: string): Promise<void>;

  // Test Run operations (Phase 5)
  createTestRun(testRun: TestRunEntity): Promise<string>;
  getTestRun(id: string): Promise<TestRunEntity | null>;
  listTestRuns(
    filters?: TestRunFilters,
    options?: QueryOptions,
  ): Promise<TestRunEntity[]>;
  updateTestRun(
    id: string,
    updates: Partial<TestRunEntity>,
  ): Promise<TestRunEntity | null>;
  deleteTestRun(id: string): Promise<void>;

  // Server operations (Phase 4)
  createServer(server: ServerEntity): Promise<string>;
  getServer(id: string): Promise<ServerEntity | null>;
  listServers(filters?: Record<string, unknown>): Promise<ServerEntity[]>;
  updateServer(id: string, updates: Partial<ServerEntity>): Promise<void>;
  deleteServer(id: string): Promise<void>;

  // Database lifecycle
  initialize(): Promise<void>;
  close(): Promise<void>;
  getStats(): Promise<{
    totalPrompts: number;
    totalVersions: number;
    totalCritiques: number;
    totalTestRuns?: number;
    totalServers?: number;
    storageSize: number;
  }>;
}
