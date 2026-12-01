/**
 * Prompt Studio Web App Types
 *
 * Type definitions for the web application.
 */

export interface WebAppConfig {
  title?: string;
  locale?: "en" | "ar";
  apiBaseUrl?: string;
}

export interface CaptureInput {
  content: string;
  mode: "quick" | "guided";
  language: string;
  outputLanguage?: string;
}

export interface CompileResult {
  ir: unknown;
  prompt: string;
  scores?: Record<string, number>;
  verdict?: "pass" | "revise" | "fail";
  assumptions?: Array<{
    type: "default" | "inferred";
    description: string;
    confidence: number;
  }>;
}

export interface PromptStudioApp {
  config: WebAppConfig;
  initialize(): Promise<void>;
  getLanguage(): "en" | "ar";
  setLanguage(lang: "en" | "ar"): void;
  getCurrentScreen(): "capture" | "workspace";
  navigateTo(screen: "capture" | "workspace"): void;
  getLastResult(): CompileResult | null;
  setLastResult(result: CompileResult): void;
  isRTL(): boolean;
}

export interface RubricDimension {
  id: string;
  name: string;
  description: string;
  maxScore: number;
}

export interface CritiqueScore {
  dimension: string;
  score: number;
  status: "pass" | "warning" | "fail";
}

export interface Assumption {
  type: "default" | "inferred";
  description: string;
  source: string;
  confidence: number;
  confirmed: boolean;
}

export interface WorkspaceState {
  currentIR?: unknown;
  currentPrompt?: string;
  critique?: CritiqueScore[];
  assumptions?: Assumption[];
  provenance?: Array<{
    span: [number, number];
    source: "input" | "inference";
    sourceRef: string;
    explanation: string;
  }>;
}

export interface LibraryItem {
  id: string;
  name: string;
  description?: string;
  targetId: string;
  tags: Record<string, string | string[]>;
  createdAt: string;
  rating?: number;
  usageCount?: number;
}

export interface LibraryResponse {
  items: LibraryItem[];
  total: number;
  hasNext: boolean;
}

export interface TargetDefinition {
  id: string;
  version: string;
  name: string;
  description: string;
  constraints: {
    maxLength?: number;
    maxTokens?: number;
    supportsMultiLanguage?: boolean;
    requiresSuccessCriteria?: boolean;
  };
}

export interface SettingsState {
  locale: "en" | "ar";
  model: string;
  temperature: number;
  maxTokens: number;
  darkMode: boolean;
}
