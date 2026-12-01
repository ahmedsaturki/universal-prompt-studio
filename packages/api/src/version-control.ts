import { PromptIR } from "@prompt-studio/core";

export interface PromptVersion {
  id: string;
  promptId: string;
  version: string;
  ir: PromptIR;
  message: string;
  timestamp: number;
  author: string;
}

export interface VersionDiff {
  oldVersion: string;
  newVersion: string;
  diff: Record<string, any>;
}

export interface PaginatedVersions {
  versions: PromptVersion[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export class VersionControlService {
  private versions: Map<string, PromptVersion[]> = new Map();
  private currentVersions: Map<string, string> = new Map(); // promptId -> currentVersionId

  async createVersion(
    promptId: string,
    ir: PromptIR,
    message: string,
    author: string,
  ): Promise<PromptVersion> {
    const promptVersions = this.versions.get(promptId) || [];
    const nextVersionNumber = promptVersions.length + 1;
    const versionString = `v${nextVersionNumber}.0.0`;

    const newVersion: PromptVersion = {
      id: crypto.randomUUID(),
      promptId,
      version: versionString,
      ir,
      message,
      timestamp: Date.now(),
      author,
    };

    promptVersions.push(newVersion);
    this.versions.set(promptId, promptVersions);
    this.currentVersions.set(promptId, newVersion.id);

    return newVersion;
  }

  async getVersions(
    promptId: string,
    page = 1,
    limit = 10,
  ): Promise<PaginatedVersions> {
    const promptVersions = this.versions.get(promptId) || [];
    const total = promptVersions.length;
    const totalPages = Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const end = start + limit;

    const paginated = promptVersions.slice(start, end);

    return {
      versions: paginated,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async getVersion(
    promptId: string,
    versionId: string,
  ): Promise<PromptVersion | undefined> {
    const promptVersions = this.versions.get(promptId) || [];
    return promptVersions.find((v) => v.id === versionId);
  }

  async getCurrentVersion(
    promptId: string,
  ): Promise<PromptVersion | undefined> {
    const currentVersionId = this.currentVersions.get(promptId);
    if (!currentVersionId) return undefined;
    return this.getVersion(promptId, currentVersionId);
  }

  async rollback(
    promptId: string,
    versionId: string,
  ): Promise<PromptVersion | undefined> {
    const version = await this.getVersion(promptId, versionId);
    if (!version) return undefined;

    // Create a new version for the rollback event
    return this.createVersion(
      promptId,
      version.ir,
      `Rollback to ${version.version}`,
      "System",
    );
  }

  async compareVersions(
    promptId: string,
    v1Id: string,
    v2Id: string,
  ): Promise<VersionDiff | undefined> {
    const v1 = await this.getVersion(promptId, v1Id);
    const v2 = await this.getVersion(promptId, v2Id);

    if (!v1 || !v2) return undefined;

    return {
      oldVersion: v1.version,
      newVersion: v2.version,
      diff: this.calculateDiff(v1.ir, v2.ir),
    };
  }

  private calculateDiff(oldIr: PromptIR, newIr: PromptIR): Record<string, any> {
    const diff: Record<string, any> = {};

    // Simple diff implementation for IR fields that exist in PromptIR
    const fields: (keyof PromptIR)[] = [
      "schemaVersion",
      "id",
      "sourceHash",
      "outputLanguage",
      "tags",
      "createdAt",
      "updatedAt",
      "rendered",
    ];

    for (const field of fields) {
      if (JSON.stringify(oldIr[field]) !== JSON.stringify(newIr[field])) {
        diff[field] = {
          old: oldIr[field],
          new: newIr[field],
        };
      }
    }

    return diff;
  }

  // In-memory storage - in production this would be backed by a database
  static instance: VersionControlService;

  static getInstance(): VersionControlService {
    if (!VersionControlService.instance) {
      VersionControlService.instance = new VersionControlService();
    }
    return VersionControlService.instance;
  }
}
