/**
 * Template Management Service - Phase 10
 * API client for template library, import/export, sharing, and metrics.
 */

import type { PromptIR } from "@prompt-studio/core";

// Same origin by default; the dev server proxies /v1 to the API.
const API_BASE = import.meta.env.VITE_API_BASE || window.location.origin;
const API_KEY = import.meta.env.VITE_API_KEY || "";

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (API_KEY) {
    headers.Authorization = `Bearer ${API_KEY}`;
  }
  return headers;
}

export interface LibraryItem {
  id: string;
  name: string;
  description?: string;
  targetId: string;
  tags: Record<string, string | string[]>;
  outputLanguage?: string;
  createdAt: string;
  rating?: number;
  usageCount?: number;
  /** True when the saved prompt carries its compiled IR */
  hasIr?: boolean;
  /** The compiled IR, so a saved prompt reopens in the workspace */
  ir?: PromptIR;
}

export interface LibraryResponse {
  items: LibraryItem[];
  total: number;
  hasNext: boolean;
  requestId?: string;
}

export interface LibraryQueryParams {
  query?: string;
  targetId?: string;
  language?: string;
  tags?: string[];
  sortBy?: "created" | "rating" | "popularity";
  limit?: number;
  offset?: number;
}

/**
 * Fetch prompts from the library (separate from templates)
 */
export async function getLibraryItems(
  params: LibraryQueryParams = {},
): Promise<LibraryResponse> {
  const {
    query,
    targetId,
    language,
    tags,
    sortBy = "created",
    limit = 20,
    offset = 0,
  } = params;
  const url = new URL(`/v1/library`, API_BASE);

  if (query) url.searchParams.set("query", query);
  if (targetId) url.searchParams.set("targetId", targetId);
  if (language) url.searchParams.set("language", language);
  if (tags) url.searchParams.set("tags", tags.join(","));
  url.searchParams.set("sortBy", sortBy);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("offset", String(offset));

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || "Failed to fetch library items",
    );
  }

  return response.json();
}

/**
 * Rename a saved prompt in the library.
 */
export async function renameLibraryItem(id: string, title: string): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/library/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ title }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to rename library item");
  }
}

export async function exportLibrary(): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/library/export`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error("Failed to export library");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "prompt-studio-backup.json";
  link.click();
  URL.revokeObjectURL(url);
}

export async function compareLibraryItems(
  a: string,
  b: string,
): Promise<{ diff: any }> {
  const response = await fetch(`${API_BASE}/v1/library/compare`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ a, b }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to compare library items");
  }
  return response.json();
}

/**
 * Delete a saved prompt from the library.
 */
export async function deleteLibraryItem(id: string): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/library/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });
  if (!response.ok && response.status !== 204) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || "Failed to delete library item",
    );
  }
}

export interface TemplateSearchParams {
  search?: string;
  category?: string;
  tags?: string;
  page?: number;
  limit?: number;
}

export interface Template {
  id: string;
  name: string;
  category: string;
  description: string;
  content: string;
  version: string;
  tags: string[];
  author?: string;
  createdAt?: string;
  updatedAt?: string;
  usageCount?: number;
  averageRating?: number;
}

export interface TemplateVersion {
  id: string;
  promptId: string;
  version: string;
  ir: any;
  message: string;
  timestamp: number;
  author: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ImportTemplateData {
  format: "JSON" | "CSV";
  data: string | object;
  overwrite?: boolean;
}

export interface ExportTemplateData {
  format: "JSON" | "CSV";
  templateIds?: string[];
  includeVersions?: boolean;
}

export interface ShareTemplateData {
  userId: string;
  permission: "view" | "edit" | "admin";
  message?: string;
}

export interface TemplateMetrics {
  templateId: string;
  totalUses: number;
  uniqueUsers: number;
  averageRating: number;
  averageDurationMs: number;
  completionRate: number;
  modificationRate: number;
  shareCount: number;
  exportCount: number;
  byCategory: Record<string, { uses: number; rating: number }>;
  recentActivity: Array<{ date: string; uses: number; avgRating: number }>;
  topReferrers: Array<{ source: string; count: number }>;
}

/**
 * Fetch template library with search and filter
 */
export async function getTemplateLibrary(
  params: TemplateSearchParams = {},
): Promise<PaginatedResult<Template>> {
  const { search, category, tags, page = 1, limit = 10 } = params;
  const url = new URL(`/v1/templates`, API_BASE);

  if (search) url.searchParams.set("search", search);
  if (category) url.searchParams.set("category", category);
  if (tags) url.searchParams.set("tags", tags);
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", String(limit));

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || "Failed to fetch template library",
    );
  }

  // The API answers with `templates`; the component expects `items`. Mapping
  // here keeps one contract: without it the library rendered `undefined` and
  // crashed on `.filter`.
  const data = (await response.json()) as {
    templates?: Template[];
    items?: Template[];
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  };

  return {
    items: data.templates ?? data.items ?? [],
    total: data.total ?? 0,
    page: data.page ?? page,
    limit: data.limit ?? limit,
    totalPages: data.totalPages ?? 1,
  };
}

/**
 * Fetch a single template by ID
 */
export async function getTemplateById(templateId: string): Promise<Template> {
  const response = await fetch(`${API_BASE}/v1/templates/${templateId}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to fetch template");
  }

  return response.json();
}

/**
 * Create a new template
 */
export async function createTemplate(
  template: Omit<Template, "id" | "version" | "createdAt" | "updatedAt">,
): Promise<Template> {
  const response = await fetch(`${API_BASE}/v1/templates`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(template),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to create template");
  }

  return response.json();
}

/**
 * Update an existing template
 */
export async function updateTemplate(
  templateId: string,
  updates: Partial<Template>,
): Promise<Template> {
  const response = await fetch(`${API_BASE}/v1/templates/${templateId}`, {
    method: "PATCH",
    headers: getAuthHeaders(),
    body: JSON.stringify(updates),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to update template");
  }

  return response.json();
}

/**
 * Delete a template
 */
export async function deleteTemplate(templateId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/templates/${templateId}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to delete template");
  }
}

/**
 * Track template usage for performance metrics
 */
export async function trackTemplateUsage(
  templateId: string,
  options: {
    used?: boolean;
    modified?: boolean;
    durationMs?: number;
    rating?: number;
    feedback?: string;
  },
): Promise<{ success: boolean }> {
  const response = await fetch(`${API_BASE}/v1/templates/${templateId}/usage`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(options),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || "Failed to track template usage",
    );
  }

  return response.json();
}

/**
 * Export templates (JSON or CSV)
 */
export async function exportTemplates(
  params: ExportTemplateData,
): Promise<any> {
  const response = await fetch(`${API_BASE}/v1/templates/export`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to export templates");
  }

  return response.json();
}

/**
 * Import templates from JSON or CSV
 */
export async function importTemplates(
  params: ImportTemplateData,
): Promise<{ templates: Template[]; imported: number }> {
  const response = await fetch(`${API_BASE}/v1/templates/import`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to import templates");
  }

  return response.json();
}

/**
 * Share a template with another user
 */
export async function shareTemplate(
  templateId: string,
  shareData: ShareTemplateData,
): Promise<{ share: any }> {
  const response = await fetch(`${API_BASE}/v1/templates/${templateId}/share`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(shareData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to share template");
  }

  return response.json();
}

/**
 * Get template collaborators
 */
export async function getTemplateCollaborators(
  templateId: string,
): Promise<{ collaborators: any[] }> {
  const response = await fetch(
    `${API_BASE}/v1/templates/${templateId}/collaborators`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    },
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || "Failed to get collaborators");
  }

  return response.json();
}

/**
 * Update collaborator permission
 */
export async function updateCollaboratorPermission(
  templateId: string,
  userId: string,
  permission: "view" | "edit" | "admin",
): Promise<{ collaborator: any }> {
  const response = await fetch(
    `${API_BASE}/v1/templates/${templateId}/collaborators/${userId}`,
    {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify({ permission }),
    },
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || "Failed to update collaborator permission",
    );
  }

  return response.json();
}

/**
 * Get template performance metrics
 */
export async function getTemplateMetrics(
  templateId: string,
): Promise<TemplateMetrics> {
  const response = await fetch(
    `${API_BASE}/v1/templates/${templateId}/metrics`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    },
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || "Failed to get template metrics",
    );
  }

  return response.json();
}
