/**
 * Prompt Studio Web App - v0.1.8 (Phase 6 + Phase 9)
 *
 * React-based web application for prompt development and management.
 * Features: SSE streaming, real-time progress, rate limits, export, test bench, dark mode, Template Library
 */

import React from "react";
import ReactDOM from "react-dom/client";

import "./styles/index.css";

import App from "./App";

import type { RateLimitStatus } from "./types/index";
import type { TestBench } from "./types/testBench";
import { diffPrompts } from "@prompt-studio/core";
import type { PromptDiff, PromptIR } from "@prompt-studio/core";

// ============================================================================
// Type Exports
// ============================================================================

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

export interface PromptItem {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  tags: string[];
  ir?: PromptIR;
}

export interface CompileResult {
  ir: PromptIR;
  prompt: string;
  scores?: Record<string, number>;
  verdict?: "pass" | "revise" | "fail";
  assumptions?: Array<{
    type: "default" | "inferred";
    description: string;
    confidence: number;
  }>;
  title?: string;
  description: string;
  id?: string;
}

export interface RefineResponse {
  ir: PromptIR;
  feedback: string;
  results: Array<{
    stage: string;
    success: boolean;
    durationMs: number;
    error?: string;
  }>;
  traceId: string;
  requestId?: string;
}

// Export Phase 6 types from types directory
export type {
  PipelineStageId,
  PipelineStageInfo,
  PipelineEvent,
  PipelineRunState,
  PipelineProgressEvent,
  StageProgressEvent,
  StageCompleteEvent,
  TokenUpdateEvent,
  PipelineCompleteEvent,
  PipelineErrorEvent,
  WarningEvent,
} from "./types/pipeline";

export { PIPELINE_STAGES, STAGE_LABELS } from "./types/pipeline";

export type { RateLimitStatus } from "./types/rateLimit";

export type {
  TestBench,
  TestBenchmarkSession,
  TestVariant,
  TestResult,
  TestBenchMetrics,
} from "./types/testBench";

export type {
  ExportFormat,
  ExportFormatInfo,
  ExportSection,
} from "./types/export";

export { EXPORT_FORMATS } from "./types/export";

// ============================================================================
// Store Exports
// ============================================================================

export { usePipelineStore } from "./stores/pipelineStore";
export { useAuthStore, useAuth, useRateLimitWarning } from "./stores/authStore";
export { useAppStore } from "./stores/appStore";

// ============================================================================
// Component Exports - Phase 6 + Phase 9
// ============================================================================

export { Button, type ButtonProps } from "./components/common/Button";
export { Card } from "./components/common/Card";
export { Modal } from "./components/common/Modal";
export { Badge, VerdictBadge } from "./components/common/Badge";
export { ProgressBar, StepIndicator } from "./components/common/Progress";

// Phase 9.5: PipelineTimeline is lazy-loaded (non-critical for initial render)
const PipelineTimeline = React.lazy(() =>
  import("./components/pipeline/PipelineTimeline").then((m) => ({
    default: m.PipelineTimeline,
  })),
);

export { PipelineTimeline };

export {
  RateLimitBanner,
  type RateLimitBannerProps,
} from "./components/auth/RateLimitBanner";
export { UsageIndicator, TokenMeter } from "./components/auth/UsageIndicator";

export const TestBenchDashboard = React.lazy(
  () => import("./components/test-bench/TestBenchDashboard"),
);
export { ExportDialog } from "./App";

// Phase 9: Theme export
export { useTheme, type ThemeContextValue } from "./hooks/useTheme";
// Phase 9: Productivity Shortcuts
export { useProductivityShortcuts } from "./hooks/useHotkeys";
// Phase 9.4: Offline support
export { useOfflinePersistence } from "./hooks/useOfflinePersistence";
export { useOfflineStatus } from "./hooks/useOfflineStatus";
export { OfflineIndicator } from "./components/common/OfflineIndicator";

// Export SSE hooks
export {
  useSSE,
  usePipelineStage,
  type UseSSEReturn,
  type SSEOptions,
} from "./hooks/useSSE";

// Export API client
export { APIClient, getAPIClient } from "./services/apiClient";

// ============================================================================
// Constants
// ============================================================================


// ============================================================================
// Main App (Phase 6 + Phase 9 Enhanced)
// ============================================================================

// ============================================================================
// Root Render
// ============================================================================

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement,
);
root.render(React.createElement(App));

// Phase 9.4: Register Service Worker for offline support.
// Never in development: a cached service worker serves stale bundles and
// hides the code the dev server just compiled.
if (!import.meta.env.DEV && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/service-worker.js")
      .then((registration) => {
        console.log(
          "Service Worker registered with scope:",
          registration.scope,
        );

        // Prompt the user when a new service worker is waiting to take over.
        const notifyUpdate = () => {
          const waiting = registration.waiting;
          if (!waiting) return;
          const accepted = window.confirm(
            "A new version of Prompt Studio is available. Reload to update?",
          );
          if (accepted) {
            waiting.postMessage({ type: "SKIP_WAITING" });
            waiting.addEventListener("statechange", () => {
              if (waiting.state === "activated") window.location.reload();
            });
          }
        };

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              notifyUpdate();
            }
          });
        });

        // Also check on focus (returning to the tab).
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            registration.update().catch(() => undefined);
          }
        });
      })
      .catch((err) => {
        console.error("Service Worker registration failed:", err);
      });
  });
}
