/**
 * Phase 6 Export Types
 * Enhanced export dialog and format options
 */

import type { PromptIR } from "@prompt-studio/core";

// ============================================================================
// Capture Input (for API compatibility)
// ============================================================================

export interface CaptureInput {
  /** Content to compile */
  content: string;
  /** Compilation mode */
  mode: "quick" | "guided";
  /** Input language */
  language: string;
  /** Output language (optional) */
  outputLanguage?: string;
}

// ============================================================================
// Export Formats
// ============================================================================

export type ExportFormat =
  | "plain"
  | "markdown"
  | "xml"
  | "json"
  | "project-instructions"
  | "anthropic"
  | "openai"
  | "google"
  | "azure"
  | "system-prompt"
  | "user-prompt"
  | "combined";

export interface ExportFormatInfo {
  /** Format identifier */
  id: ExportFormat;
  /** Display name */
  name: string;
  /** File extension */
  extension: string;
  /** MIME type */
  mimeType: string;
  /** Description */
  description: string;
  /** Whether it's the default format */
  isDefault: boolean;
  /** Icon to display (icon name from lucide-react) */
  icon?: string;
}

export const EXPORT_FORMATS: ExportFormatInfo[] = [
  {
    id: "plain",
    name: "Plain Text",
    extension: ".txt",
    mimeType: "text/plain",
    description: "Plain text format, no formatting",
    isDefault: true,
    icon: "file-text",
  },
  {
    id: "markdown",
    name: "Markdown",
    extension: ".md",
    mimeType: "text/markdown",
    description: "Markdown formatted with headers and code blocks",
    isDefault: false,
    icon: "heading-1",
  },
  {
    id: "json",
    name: "JSON",
    extension: ".json",
    mimeType: "application/json",
    description: "Structured JSON with IR and metadata",
    isDefault: false,
    icon: "code",
  },
  {
    id: "xml",
    name: "XML",
    extension: ".xml",
    mimeType: "application/xml",
    description: "XML structured format",
    isDefault: false,
    icon: "xml",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    extension: ".json",
    mimeType: "application/json",
    description: "Claude API system prompt format",
    isDefault: false,
    icon: "bot-message",
  },
  {
    id: "openai",
    name: "OpenAI",
    extension: ".json",
    mimeType: "application/json",
    description: "ChatGPT system/user prompt format",
    isDefault: false,
    icon: "message-square",
  },
  {
    id: "google",
    name: "Google",
    extension: ".json",
    mimeType: "application/json",
    description: "Google AI prompt format",
    isDefault: false,
    icon: "cloud",
  },
  {
    id: "azure",
    name: "Azure OpenAI",
    extension: ".json",
    mimeType: "application/json",
    description: "Azure OpenAI deployment format",
    isDefault: false,
    icon: "cloud-sun",
  },
  {
    id: "project-instructions",
    name: "Project Instructions",
    extension: ".md",
    mimeType: "text/markdown",
    description: "Complete project documentation format",
    isDefault: false,
    icon: "file-jpg",
  },
  {
    id: "system-prompt",
    name: "System Prompt",
    extension: ".txt",
    mimeType: "text/plain",
    description: "Just the system prompt portion",
    isDefault: false,
    icon: "cpu",
  },
  {
    id: "user-prompt",
    name: "User Prompt",
    extension: ".txt",
    mimeType: "text/plain",
    description: "Just the user prompt portion",
    isDefault: false,
    icon: "user",
  },
  {
    id: "combined",
    name: "Combined",
    extension: ".md",
    mimeType: "text/markdown",
    description: "System and user prompts combined",
    isDefault: false,
    icon: "shuffle",
  },
];

// ============================================================================
// Export Request
// ============================================================================

export interface ExportRequest {
  /** Prompt ID to export */
  promptId: string;
  /** Output format */
  format: ExportFormat;
  /** Output language (optional) */
  outputLanguage?: string;
  /** Custom title */
  title?: string;
  /** Custom description */
  description?: string;
  /** Include provenance info */
  includeProvenance?: boolean;
  /** Include critique scores */
  includeScores?: boolean;
  /** Include assumptions */
  includeAssumptions?: boolean;
  /** Custom sections to include */
  sections?: ExportSection[];
  /** Style profile ID */
  styleProfileId?: string;
}

export type ExportSection =
  | "intent"
  | "constraints"
  | "preferences"
  | "non-goals"
  | "known-unknowns"
  | "contradictions"
  | "failure-modes"
  | "provenance"
  | "critique"
  | "assumptions";

// ============================================================================
// Export Response
// ============================================================================

export interface ExportResponse {
  /** Exported content */
  content: string;
  /** MIME type */
  mimeType: string;
  /** File extension */
  extension: string;
  /** Format used */
  format: ExportFormat;
  /** File name */
  fileName: string;
  /** Size in bytes */
  size: number;
  /** Preview content (truncated) */
  preview?: string;
}

// ============================================================================
// Export Template Variables
// ============================================================================

export interface ExportVariables {
  /** Prompt title */
  title: string;
  /** Prompt description */
  description: string;
  /** Target name */
  targetName: string;
  /** Target ID */
  targetId: string;
  /** Intent goal */
  goal: string;
  /** Intent audience */
  audience: string;
  /** Intent success criteria */
  successCriteria: string;
  /** Intent constraints */
  constraints: string;
  /** Intent preferences */
  preferences: string;
  /** Intent non-goals */
  nonGoals: string;
  /** Intent known unknowns */
  knownUnknowns: string;
  /** Intent contradictions */
  contradictions: string;
  /** Intent failure modes */
  failureModes: string;
  /** Version number */
  version: string;
  /** Creation date */
  createdAt: string;
  /** Last modified date */
  updatedAt: string;
  /** Overall score */
  score: number;
  /** Verdict */
  verdict: string;
}

export type TemplateVariableName = keyof ExportVariables;

// ============================================================================
// Custom Template
// ============================================================================

export interface CustomTemplate {
  /** Template ID */
  id: string;
  /** Template name */
  name: string;
  /** Template content with {{variable}} placeholders */
  template: string;
  /** Preview example */
  preview?: string;
  /** Associated format */
  format: ExportFormat;
  /** Creation timestamp */
  createdAt: string;
  /** Last modified timestamp */
  updatedAt: string;
  /** Owner ID */
  ownerId?: string;
  /** Whether it's public */
  isPublic?: boolean;
}

export interface TemplateRenderResult {
  /** Rendered content */
  content: string;
  /** Variables used */
  variablesUsed: TemplateVariableName[];
  /** Warnings */
  warnings?: string[];
}

// ============================================================================
// Export History
// ============================================================================

export interface ExportHistory {
  /** Export ID */
  id: string;
  /** Prompt ID */
  promptId: string;
  /** Format used */
  format: ExportFormat;
  /** File name */
  fileName: string;
  /** Size in bytes */
  size: number;
  /** Export timestamp */
  exportedAt: string;
  /** Who exported it */
  exportedBy: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Export Dialog State
// ============================================================================

export interface ExportDialogState {
  isOpen: boolean;
  promptId: string;
  format: ExportFormat;
  title: string;
  description: string;
  outputLanguage: string;
  includeProvenance: boolean;
  includeScores: boolean;
  includeAssumptions: boolean;
  sections: ExportSection[];
  styleProfileId?: string;
  showPreview: boolean;
}
