/**
 * JSON Storage Adapter
 *
 * JSON file-based storage implementation for MVP phase.
 */

import * as fs from "fs";
import * as path from "path";
import type { StorageRepository } from "./types.js";
import type {
  PromptEntity,
  UnderstandingEntity,
  CritiqueEntity,
  VersionEntity,
  RefinementEntity,
  ProjectEntity,
  StyleProfile,
  TestRunEntity,
  TestRunFilters,
  PromptFilters,
  CritiqueFilters,
  QueryOptions,
  ServerEntity,
} from "./types.js";

interface JSONStorageData {
  prompts: Record<string, PromptEntity>;
  understandings: Record<string, UnderstandingEntity>;
  critiques: Record<string, CritiqueEntity>;
  versions: Record<string, VersionEntity>;
  refinements: Record<string, RefinementEntity>;
  projects: Record<string, ProjectEntity>;
  styleProfiles: Record<string, StyleProfile>;
  testRuns: Record<string, TestRunEntity>;
  servers: Record<string, ServerEntity>;
  indexes: {
    byHash: Record<string, string>; // contentHash -> promptId
    byProject: Record<string, string[]>; // projectId -> [promptId, ...]
  };
}

/**
 * JSON file-based storage repository
 */
export class JSONStorageRepository implements StorageRepository {
  private data: JSONStorageData;
  private filePath: string;
  private initialized = false;

  constructor(config: { type: "json"; path: string }) {
    this.filePath = config.path;
    this.data = {
      prompts: {},
      understandings: {},
      critiques: {},
      versions: {},
      refinements: {},
      projects: {},
      styleProfiles: {},
      testRuns: {},
      servers: {},
      indexes: {
        byHash: {},
        byProject: {},
      },
    };
  }

  async initialize(): Promise<void> {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, "utf-8");
        const parsed = JSON.parse(content) as JSONStorageData;
        // Validate structure - ensure indexes.byHash exists
        if (!parsed.indexes?.byHash) {
          throw new Error("Invalid storage data structure");
        }
        this.data = parsed;
      }
    } catch (e) {
      // If file is corrupted or doesn't exist, start fresh
      this.data = {
        prompts: {},
        understandings: {},
        critiques: {},
        versions: {},
        refinements: {},
        projects: {},
        styleProfiles: {},
        testRuns: {},
        servers: {},
        indexes: {
          byHash: {},
          byProject: {},
        },
      };
    }
    this.initialized = true;
  }

  private save(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    // Atomic write: serialize to a temp file in the same directory, fsync it,
    // then rename over the target. A crash mid-write leaves the previous file
    // intact instead of truncating it.
    const tmpPath = `${this.filePath}.tmp-${process.pid}`;
    const payload = JSON.stringify(this.data, null, 2);
    const fd = fs.openSync(tmpPath, "w");
    try {
      fs.writeFileSync(fd, payload, "utf-8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpPath, this.filePath);
  }

  async close(): Promise<void> {
    this.save();
    this.initialized = false;
  }

  // ============================================================================
  // Prompt Operations
  // ============================================================================

  async createPrompt(prompt: PromptEntity): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.prompts[prompt.id] = prompt;
    this.data.indexes.byHash[prompt.contentHash] = prompt.id;
    if (prompt.projectId) {
      if (!this.data.indexes.byProject[prompt.projectId]) {
        this.data.indexes.byProject[prompt.projectId] = [];
      }
      this.data.indexes.byProject[prompt.projectId].push(prompt.id);
    }
    this.save();
    return prompt.id;
  }

  async getPrompt(id: string): Promise<PromptEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.prompts[id] || null;
  }

  async getPromptByHash(hash: string): Promise<PromptEntity | null> {
    if (!this.initialized) await this.initialize();
    const promptId = this.data.indexes.byHash[hash];
    return promptId ? this.data.prompts[promptId] || null : null;
  }

  async listPrompts(
    filters?: PromptFilters,
    options?: QueryOptions,
  ): Promise<PromptEntity[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.prompts);

    // Apply filters
    if (filters?.targetId) {
      items = items.filter((p) => p.targetId === filters.targetId);
    }
    if (filters?.outputLanguage) {
      items = items.filter((p) => p.outputLanguage === filters.outputLanguage);
    }
    if (filters?.projectId) {
      items = items.filter((p) => p.projectId === filters.projectId);
    }
    if (filters?.search) {
      const searchLower = filters.search.toLowerCase();
      items = items.filter((p) =>
        p.content.toLowerCase().includes(searchLower),
      );
    }
    if (filters?.tags) {
      items = items.filter((p) =>
        Object.entries(filters.tags!).every(([key, value]) => {
          const tagValue = p.tags[key];
          if (Array.isArray(value)) {
            return (
              Array.isArray(tagValue) && value.some((v) => tagValue.includes(v))
            );
          }
          if (Array.isArray(tagValue)) {
            return tagValue.includes(value);
          }
          return tagValue === value;
        }),
      );
    }
    if (filters?.sourceHash) {
      // Find all prompts that are connected to this source hash via versions
      const connectedPromptIds = Object.values(this.data.versions)
        .filter((v) => !!v.irSnapshot)
        .map((v) => {
          try {
            const snapshot = JSON.parse(v.irSnapshot!);
            return snapshot.sourceHash === filters.sourceHash
              ? v.promptId
              : null;
          } catch {
            return null;
          }
        })
        .filter((id): id is string => id !== null);
      items = items.filter((p) => connectedPromptIds.includes(p.id));
    }
    if (filters?.contentHash) {
      items = items.filter((p) => p.contentHash === filters.contentHash);
    }
    if (filters?.parentId) {
      items = items.filter((p) => p.parentId === filters.parentId);
    }
    if (filters?.createdAfter) {
      items = items.filter((p) => p.createdAt >= filters.createdAfter!);
    }
    if (filters?.createdBefore) {
      items = items.filter((p) => p.createdAt <= filters.createdBefore!);
    }
    if (filters?.updatedAfter) {
      items = items.filter((p) => p.updatedAt >= filters.updatedAfter!);
    }
    if (filters?.updatedBefore) {
      items = items.filter((p) => p.updatedAt <= filters.updatedBefore!);
    }
    if (
      filters?.minVersion !== undefined ||
      filters?.maxVersion !== undefined
    ) {
      items = items.filter((p) => {
        const minV = filters.minVersion ?? 0;
        const maxV = filters.maxVersion ?? Infinity;
        return p.version >= minV && p.version <= maxV;
      });
    }
    if (filters?.hasCritique !== undefined) {
      items = items.filter((p) => {
        const critique = Object.values(this.data.critiques).find(
          (c) => c.promptId === p.id,
        );
        return filters.hasCritique ? !!critique : !critique;
      });
    }
    if (filters?.hasRendered !== undefined) {
      // Check if there's a version with rendered content in IR snapshot
      items = items.filter((p) => {
        const versions = Object.values(this.data.versions).filter(
          (v) => v.promptId === p.id,
        );
        if (filters.hasRendered!) {
          return versions.some(
            (v) => v.irSnapshot && JSON.parse(v.irSnapshot).rendered,
          );
        }
        return !versions.some(
          (v) => v.irSnapshot && JSON.parse(v.irSnapshot).rendered,
        );
      });
    }
    if (
      filters?.verdict ||
      filters?.minScore !== undefined ||
      filters?.maxScore !== undefined
    ) {
      // Filter by verdict/score from critique entity
      items = items.filter((p) => {
        const critique = Object.values(this.data.critiques).find(
          (c) => c.promptId === p.id,
        );
        if (!critique) return !filters!.hasCritique;
        let crit: { verdict?: string; overallScore?: number };
        try {
          crit = JSON.parse(critique.critiqueJson);
        } catch {
          return false;
        }
        if (filters?.verdict && crit.verdict !== filters.verdict) return false;
        const score = crit.overallScore ?? 0;
        if (filters?.minScore !== undefined && score < filters.minScore!)
          return false;
        if (filters?.maxScore !== undefined && score > filters.maxScore!)
          return false;
        return true;
      });
    }

    // Apply sorting
    if (options?.orderBy) {
      const dir = options.orderDir === "DESC" ? -1 : 1;
      items.sort((a, b) => {
        const aVal = a.createdAt || "";
        const bVal = b.createdAt || "";
        return aVal < bVal ? -dir : aVal > bVal ? dir : 0;
      });
    }

    // Apply pagination
    if (options?.limit) {
      items = items.slice(
        options.offset || 0,
        (options.offset || 0) + options.limit,
      );
    }

    return items;
  }

  async updatePrompt(
    id: string,
    updates: Partial<PromptEntity>,
  ): Promise<PromptEntity | null> {
    if (!this.initialized) await this.initialize();
    if (this.data.prompts[id]) {
      this.data.prompts[id] = {
        ...this.data.prompts[id],
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      this.save();
      return this.data.prompts[id];
    }
    return null;
  }

  async deletePrompt(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    const prompt = this.data.prompts[id];
    if (prompt) {
      delete this.data.prompts[id];
      delete this.data.indexes.byHash[prompt.contentHash];
      if (prompt.projectId) {
        const idx = this.data.indexes.byProject[prompt.projectId]?.indexOf(id);
        if (idx !== -1) {
          this.data.indexes.byProject[prompt.projectId].splice(idx, 1);
        }
      }
      this.save();
    }
  }

  async forkPrompt(id: string, description?: string): Promise<string> {
    if (!this.initialized) await this.initialize();
    const parent = this.data.prompts[id];
    if (!parent) {
      throw new Error(`Prompt ${id} not found`);
    }

    const newId = `fork_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    await this.createPrompt({
      id: newId,
      contentHash: parent.contentHash,
      content: parent.content,
      targetId: parent.targetId,
      outputLanguage: parent.outputLanguage,
      tags: {
        ...parent.tags,
        forked_from: id,
        description: description || "Forked prompt",
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
      parentId: id,
    });

    return newId;
  }

  // ============================================================================
  // Understanding Operations
  // ============================================================================

  async createUnderstanding(
    understanding: UnderstandingEntity,
  ): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.understandings[understanding.id] = understanding;
    this.save();
    return understanding.id;
  }

  async getUnderstanding(id: string): Promise<UnderstandingEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.understandings[id] || null;
  }

  async getUnderstandingByInputHash(
    hash: string,
  ): Promise<UnderstandingEntity | null> {
    if (!this.initialized) await this.initialize();
    return (
      Object.values(this.data.understandings).find(
        (u) => u.inputHash === hash,
      ) || null
    );
  }

  async listUnderstandings(
    options?: QueryOptions,
  ): Promise<UnderstandingEntity[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.understandings);

    // Apply sorting
    if (options?.orderBy) {
      const dir = options.orderDir === "DESC" ? -1 : 1;
      items.sort((a, b) => {
        const aVal = a.createdAt || "";
        const bVal = b.createdAt || "";
        return aVal < bVal ? -dir : aVal > bVal ? dir : 0;
      });
    }

    // Apply pagination
    if (options?.limit) {
      items = items.slice(
        options.offset || 0,
        (options.offset || 0) + options.limit,
      );
    }

    return items;
  }

  async updateUnderstandingStatus(
    id: string,
    status: UnderstandingEntity["status"],
    errorMessage?: string,
  ): Promise<void> {
    if (!this.initialized) await this.initialize();
    if (this.data.understandings[id]) {
      this.data.understandings[id].status = status;
      if (errorMessage !== undefined) {
        this.data.understandings[id].errorMessage = errorMessage;
      }
      this.save();
    }
  }

  // ============================================================================
  // Critique Operations
  // ============================================================================

  async createCritique(critique: CritiqueEntity): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.critiques[critique.id] = critique;
    this.save();
    return critique.id;
  }

  async getCritique(id: string): Promise<CritiqueEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.critiques[id] || null;
  }

  async getCritiqueByPromptId(
    promptId: string,
  ): Promise<CritiqueEntity | null> {
    if (!this.initialized) await this.initialize();
    return (
      Object.values(this.data.critiques).find((c) => c.promptId === promptId) ||
      null
    );
  }

  async listCritiques(
    promptId: string,
    filters?: CritiqueFilters,
    options?: QueryOptions,
  ): Promise<CritiqueEntity[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.critiques).filter(
      (c) => c.promptId === promptId,
    );

    // Apply filters
    if (filters?.verdict) {
      items = items.filter((c) => c.verdict === filters.verdict);
    }
    if (filters?.minScore !== undefined) {
      items = items.filter((c) => (c.overallScore ?? 0) >= filters.minScore!);
    }
    if (filters?.maxScore !== undefined) {
      items = items.filter((c) => (c.overallScore ?? 0) <= filters.maxScore!);
    }
    if (filters?.minIssues !== undefined) {
      items = items.filter((c) => (c.issuesCount ?? 0) >= filters.minIssues!);
    }
    if (filters?.dimensionId) {
      items = items.filter((c) => {
        try {
          const scores = JSON.parse(c.scoresJson);
          return scores[filters.dimensionId!] !== undefined;
        } catch {
          return false;
        }
      });
    }
    if (filters?.minDimensionScore !== undefined && filters?.dimensionId) {
      items = items.filter((c) => {
        try {
          const scores = JSON.parse(c.scoresJson);
          return (
            (scores[filters.dimensionId!] ?? 0) >= filters.minDimensionScore!
          );
        } catch {
          return false;
        }
      });
    }

    // Apply sorting
    if (options?.orderBy) {
      const dir = options.orderDir === "DESC" ? -1 : 1;
      items.sort((a, b) => {
        const aVal = a.createdAt || "";
        const bVal = b.createdAt || "";
        return aVal < bVal ? -dir : aVal > bVal ? dir : 0;
      });
    }

    // Apply pagination
    if (options?.limit) {
      items = items.slice(
        options.offset || 0,
        (options.offset || 0) + options.limit,
      );
    }

    return items;
  }

  async deleteCritique(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    delete this.data.critiques[id];
    this.save();
  }

  async updateCritiqueVerdict(
    id: string,
    verdict: CritiqueEntity["verdict"],
    overallScore?: number,
  ): Promise<void> {
    if (!this.initialized) await this.initialize();
    const critique = this.data.critiques[id];
    if (critique) {
      critique.verdict = verdict;
      if (overallScore !== undefined) {
        critique.overallScore = overallScore;
      }
      this.save();
    }
  }

  // ============================================================================
  // Version Operations
  // ============================================================================

  async createVersion(version: VersionEntity): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.versions[version.id] = version;
    this.save();
    return version.id;
  }

  async getVersion(id: string): Promise<VersionEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.versions[id] || null;
  }

  async getVersionsByPromptId(
    promptId: string,
    options?: QueryOptions,
  ): Promise<VersionEntity[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.versions).filter(
      (v) => v.promptId === promptId,
    );

    // Apply sorting
    if (options?.orderBy) {
      const dir = options.orderDir === "DESC" ? -1 : 1;
      items.sort((a, b) => {
        const aVal = a.createdAt || "";
        const bVal = b.createdAt || "";
        return aVal < bVal ? -dir : aVal > bVal ? dir : 0;
      });
    }

    // Apply pagination
    if (options?.limit) {
      items = items.slice(
        options.offset || 0,
        (options.offset || 0) + options.limit,
      );
    }

    return items;
  }

  async listVersions(promptId: string): Promise<VersionEntity[]> {
    if (!this.initialized) await this.initialize();

    return Object.values(this.data.versions).filter(
      (v) => v.promptId === promptId,
    );
  }

  async getLatestVersion(promptId: string): Promise<VersionEntity | null> {
    if (!this.initialized) await this.initialize();
    const versions = Object.values(this.data.versions).filter(
      (v) => v.promptId === promptId,
    );
    if (versions.length === 0) return null;
    return (
      versions.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null
    );
  }

  async updateVersion(
    id: string,
    updates: Partial<VersionEntity>,
  ): Promise<void> {
    if (!this.initialized) await this.initialize();
    if (this.data.versions[id]) {
      this.data.versions[id] = { ...this.data.versions[id], ...updates };
      this.save();
    }
  }

  async deleteVersion(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    delete this.data.versions[id];
    this.save();
  }

  // ============================================================================
  // Refinement Operations
  // ============================================================================

  async createRefinement(refinement: RefinementEntity): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.refinements[refinement.id] = refinement;
    this.save();
    return refinement.id;
  }

  async listRefinements(promptId: string): Promise<RefinementEntity[]> {
    if (!this.initialized) await this.initialize();
    return Object.values(this.data.refinements).filter(
      (r) => r.promptId === promptId,
    );
  }

  async getRefinement(id: string): Promise<RefinementEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.refinements[id] || null;
  }

  // ============================================================================
  // Project Operations
  // ============================================================================

  async createProject(project: ProjectEntity): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.projects[project.id] = project;
    this.save();
    return project.id;
  }

  async getProject(id: string): Promise<ProjectEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.projects[id] || null;
  }

  async listProjects(
    ownerId?: string,
    options?: QueryOptions,
  ): Promise<ProjectEntity[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.projects);
    if (ownerId) {
      items = items.filter((p) => p.ownerId === ownerId);
    }

    // Apply sorting
    if (options?.orderBy) {
      const dir = options.orderDir === "DESC" ? -1 : 1;
      items.sort((a, b) => {
        const aVal = a.createdAt || "";
        const bVal = b.createdAt || "";
        return aVal < bVal ? -dir : aVal > bVal ? dir : 0;
      });
    }

    // Apply pagination
    if (options?.limit) {
      items = items.slice(
        options.offset || 0,
        (options.offset || 0) + options.limit,
      );
    }

    return items;
  }

  async updateProject(
    id: string,
    updates: Partial<ProjectEntity>,
  ): Promise<void> {
    if (!this.initialized) await this.initialize();
    if (this.data.projects[id]) {
      this.data.projects[id] = { ...this.data.projects[id], ...updates };
      this.save();
    }
  }

  async deleteProject(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    // Delete related prompts
    const prompts = this.data.indexes.byProject[id] || [];
    for (const promptId of prompts) {
      delete this.data.prompts[promptId];
    }
    delete this.data.indexes.byProject[id];
    // Delete the project
    delete this.data.projects[id];
    this.save();
  }

  async incrementPromptCount(projectId: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    if (this.data.projects[projectId]) {
      this.data.projects[projectId].promptCount =
        (this.data.projects[projectId].promptCount || 0) + 1;
      this.data.projects[projectId].updatedAt = new Date().toISOString();
      this.save();
    }
  }

  // ============================================================================
  // Phase 4: Project Items Operations (Shared Context)
  // ============================================================================

  async getProjectItems(
    projectId: string,
    types?: ("prompt" | "version" | "refinement" | "critique")[],
    options?: QueryOptions,
  ): Promise<{
    prompts: PromptEntity[];
    versions: VersionEntity[];
    refinements: RefinementEntity[];
    critiques: CritiqueEntity[];
  }> {
    if (!this.initialized) await this.initialize();

    const result: {
      prompts: PromptEntity[];
      versions: VersionEntity[];
      refinements: RefinementEntity[];
      critiques: CritiqueEntity[];
    } = {
      prompts: [],
      versions: [],
      refinements: [],
      critiques: [],
    };

    // Get prompts for this project
    if (!types || types.includes("prompt")) {
      const projectPromptIds = this.data.indexes.byProject[projectId] || [];
      result.prompts = projectPromptIds
        .map((id) => this.data.prompts[id])
        .filter((p): p is PromptEntity => p !== undefined);
    }

    // Get versions for prompts in this project
    if (!types || types.includes("version")) {
      // Get prompt IDs first - either from result if we already have prompts, or from the index
      const promptIds: string[] = types?.includes("prompt")
        ? result.prompts.map((p) => p.id)
        : this.data.indexes.byProject[projectId] || [];
      result.versions = Object.values(this.data.versions).filter((v) =>
        promptIds.includes(v.promptId),
      );
    }

    // Get refinements for prompts in this project
    if (!types || types.includes("refinement")) {
      const projectPromptIds = result.versions.map((v) => v.promptId);
      result.refinements = Object.values(this.data.refinements).filter((r) =>
        projectPromptIds.includes(r.promptId),
      );
    }

    // Get critiques for prompts in this project
    if (!types || types.includes("critique")) {
      // Get prompt IDs first - either from result if we already have prompts, or from the index
      const promptIds: string[] = types?.includes("prompt")
        ? result.prompts.map((p) => p.id)
        : this.data.indexes.byProject[projectId] || [];
      result.critiques = Object.values(this.data.critiques).filter((c) =>
        promptIds.includes(c.promptId),
      );
    }

    return result;
  }

  // ============================================================================
  // Phase 4: Version Restore-as-New
  // ============================================================================

  async restoreVersionAsNew(
    versionId: string,
    title?: string,
  ): Promise<string> {
    if (!this.initialized) await this.initialize();

    const version = this.data.versions[versionId];
    if (!version) {
      throw new Error(`Version ${versionId} not found`);
    }

    // Get the parent prompt to restore from
    const parentPrompt = this.data.prompts[version.promptId];
    if (!parentPrompt) {
      throw new Error(`Parent prompt ${version.promptId} not found`);
    }

    // Create a new prompt from the version's IR snapshot
    const newId = `restored_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();

    let content = parentPrompt.content;
    if (version.irSnapshot) {
      try {
        const snapshot = JSON.parse(version.irSnapshot);
        if (snapshot.rendered) {
          content = snapshot.rendered;
        }
      } catch {
        // Use original content if snapshot is invalid
      }
    }

    await this.createPrompt({
      id: newId,
      contentHash: this.generateContentHash(content),
      content,
      targetId: parentPrompt.targetId,
      outputLanguage: parentPrompt.outputLanguage,
      title:
        title ||
        parentPrompt.title ||
        `Restored: ${version.description || version.version}`,
      description: `Restored from version ${version.version}: ${version.description || ""}`,
      tags: {
        ...parentPrompt.tags,
        restored_from: versionId,
        restored_version: version.version,
      },
      createdAt: now,
      updatedAt: now,
      version: 1,
      parentId: parentPrompt.id,
      projectId: parentPrompt.projectId,
    });

    // Create a version for the restored prompt
    const newVersionId = `v_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    await this.createVersion({
      id: newVersionId,
      parentId: versionId,
      promptId: newId,
      description: `Restored from version ${version.version}`,
      version: "1.0.0",
      createdAt: now,
      tags: ["restored"],
      irSnapshot: version.irSnapshot,
    });

    return newId;
  }

  private generateContentHash(content: string): string {
    // Simple hash for demonstration - in production use proper crypto
    return require("crypto")
      .createHash("sha256")
      .update(content)
      .digest("hex")
      .substring(0, 16);
  }

  // ============================================================================
  // Phase 4: Style Profile Operations
  // ============================================================================

  async createStyleProfile(profile: StyleProfile): Promise<string> {
    if (!this.initialized) await this.initialize();
    if (this.data.styleProfiles[profile.id]) {
      throw new Error(`Style profile ${profile.id} already exists`);
    }
    this.data.styleProfiles[profile.id] = profile;
    this.save();
    return profile.id;
  }

  async getStyleProfile(id: string): Promise<StyleProfile | null> {
    if (!this.initialized) await this.initialize();
    return this.data.styleProfiles[id] || null;
  }

  async listStyleProfiles(
    ownerId: string,
    options?: QueryOptions,
  ): Promise<StyleProfile[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.styleProfiles).filter(
      (p) => p.ownerId === ownerId,
    );

    // Apply sorting
    if (options?.orderBy) {
      const dir = options.orderDir === "DESC" ? -1 : 1;
      items.sort((a, b) => {
        const aVal = a.createdAt || "";
        const bVal = b.createdAt || "";
        return aVal < bVal ? -dir : aVal > bVal ? dir : 0;
      });
    }

    // Apply pagination
    if (options?.limit) {
      items = items.slice(
        options.offset || 0,
        (options.offset || 0) + options.limit,
      );
    }

    return items;
  }

  async updateStyleProfile(
    id: string,
    updates: Partial<StyleProfile>,
  ): Promise<void> {
    if (!this.initialized) await this.initialize();
    if (this.data.styleProfiles[id]) {
      this.data.styleProfiles[id] = {
        ...this.data.styleProfiles[id],
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      this.save();
    }
  }

  async deleteStyleProfile(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    delete this.data.styleProfiles[id];
    this.save();
  }

  async activateStyleProfile(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    if (this.data.styleProfiles[id]) {
      // Deactivate all other profiles for this owner
      const ownerId = this.data.styleProfiles[id].ownerId;
      Object.values(this.data.styleProfiles).forEach((p) => {
        if (p.ownerId === ownerId && p.id !== id) {
          p.active = false;
        }
      });
      // Activate this profile
      this.data.styleProfiles[id].active = true;
      this.data.styleProfiles[id].updatedAt = new Date().toISOString();
      this.save();
    }
  }

  async resetStyleProfile(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    if (this.data.styleProfiles[id]) {
      // Reset to default style
      this.data.styleProfiles[id].style = {
        tone: "professional",
        style: "narrative",
        sentenceStructure: "varied",
        vocabulary: "moderate",
        pace: "moderate",
        examples: "sometimes",
        analogies: false,
        activeVoice: true,
        contractions: true,
        formality: 0.7,
        creativity: 0.5,
      };
      this.data.styleProfiles[id].updatedAt = new Date().toISOString();
      this.save();
    }
  }

  // ============================================================================
  // Phase 5: Test Run Operations
  // ============================================================================

  async createTestRun(testRun: TestRunEntity): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.testRuns[testRun.id] = testRun;
    this.save();
    return testRun.id;
  }

  async getTestRun(id: string): Promise<TestRunEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.testRuns[id] || null;
  }

  async listTestRuns(
    filters?: TestRunFilters,
    options?: QueryOptions,
  ): Promise<TestRunEntity[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.testRuns);

    // Apply filters
    if (filters?.status) {
      items = items.filter((t) => t.status === filters.status);
    }
    if (filters?.promptId) {
      items = items.filter((t) => t.promptId === filters.promptId);
    }
    if (filters?.styleProfileId) {
      items = items.filter((t) => t.styleProfileId === filters.styleProfileId);
    }
    if (filters?.createdAfter) {
      items = items.filter((t) => t.createdAt >= filters.createdAfter!);
    }
    if (filters?.createdBefore) {
      items = items.filter((t) => t.createdAt <= filters.createdBefore!);
    }

    // Apply sorting
    if (options?.orderBy) {
      const dir = options.orderDir === "DESC" ? -1 : 1;
      items.sort((a, b) => {
        const aVal = a.createdAt || "";
        const bVal = b.createdAt || "";
        return aVal < bVal ? -dir : aVal > bVal ? dir : 0;
      });
    }

    // Apply pagination
    if (options?.limit) {
      items = items.slice(
        options.offset || 0,
        (options.offset || 0) + options.limit,
      );
    }

    return items;
  }

  async updateTestRun(
    id: string,
    updates: Partial<TestRunEntity>,
  ): Promise<TestRunEntity | null> {
    if (!this.initialized) await this.initialize();
    if (this.data.testRuns[id]) {
      this.data.testRuns[id] = { ...this.data.testRuns[id], ...updates };
      if (updates.status === "completed" || updates.status === "failed") {
        this.data.testRuns[id].completedAt = new Date().toISOString();
      }
      this.save();
      return this.data.testRuns[id];
    }
    return null;
  }

  async deleteTestRun(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();
    delete this.data.testRuns[id];
    this.save();
  }

  // ============================================================================
  // Server Operations
  // ============================================================================

  async createServer(server: ServerEntity): Promise<string> {
    if (!this.initialized) await this.initialize();
    this.data.servers[server.id] = server;
    this.save();
    return server.id;
  }

  async getServer(id: string): Promise<ServerEntity | null> {
    if (!this.initialized) await this.initialize();
    return this.data.servers[id] || null;
  }

  async listServers(
    filters?: Record<string, unknown>,
  ): Promise<ServerEntity[]> {
    if (!this.initialized) await this.initialize();

    let items = Object.values(this.data.servers);

    // Apply filters
    if (filters?.type) {
      items = items.filter((s) => s.type === filters.type);
    }
    if (filters?.name) {
      const nameFilter = filters.name as string;
      items = items.filter((s) =>
        s.name?.toLowerCase().includes(nameFilter.toLowerCase()),
      );
    }

    return items;
  }

  async updateServer(
    id: string,
    updates: Partial<ServerEntity>,
  ): Promise<void> {
    if (!this.initialized) await this.initialize();

    const existing = this.data.servers[id];
    if (!existing) {
      throw new Error(`Server ${id} not found`);
    }

    this.data.servers[id] = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.save();
  }

  async deleteServer(id: string): Promise<void> {
    if (!this.initialized) await this.initialize();

    if (!this.data.servers[id]) {
      throw new Error(`Server ${id} not found`);
    }

    delete this.data.servers[id];
    this.save();
  }

  // ============================================================================
  // Updated Stats with Test Runs
  // ============================================================================

  async getStats(): Promise<{
    totalPrompts: number;
    totalVersions: number;
    totalCritiques: number;
    totalTestRuns: number;
    totalServers: number;
    storageSize: number;
  }> {
    if (!this.initialized) await this.initialize();

    let storageSize = 0;
    try {
      if (fs.existsSync(this.filePath)) {
        const stat = fs.statSync(this.filePath);
        storageSize = stat.size;
      }
    } catch {
      // File size not available
    }

    return {
      totalPrompts: Object.keys(this.data.prompts).length,
      totalVersions: Object.keys(this.data.versions).length,
      totalCritiques: Object.keys(this.data.critiques).length,
      totalTestRuns: Object.keys(this.data.testRuns).length,
      totalServers: Object.keys(this.data.servers).length,
      storageSize,
    };
  }
}
