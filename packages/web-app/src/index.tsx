/**
 * Prompt Studio Web App - v0.1.8 (Phase 6 + Phase 9)
 *
 * React-based web application for prompt development and management.
 * Features: SSE streaming, real-time progress, rate limits, export, test bench, dark mode, Template Library
 */

import React from "react";
import ReactDOM from "react-dom/client";

import "./styles/index.css";

import type { RateLimitStatus } from "./types/index";
import type { TestBench } from "./types/testBench";
import { diffPrompts } from "@prompt-studio/core";
import type { PromptDiff, PromptIR } from "@prompt-studio/core";

// ============================================================================
// Imports for App Component
// ============================================================================

import { useSSE } from "./hooks/useSSE";
import { UsageIndicator, TokenMeter } from "./components/auth/UsageIndicator";
import { ProgressBar } from "./components/common/Progress";
import { Button } from "./components/common/Button";
import { Badge, VerdictBadge } from "./components/common/Badge";
import { Menu } from "./components/common/Menu";
import { QuickExport, useQuickExport } from "./components/export/QuickExport";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import TemplateLibrary from "./components/templates/TemplateLibrary";
import {
  getTemplateLibrary,
  getLibraryItems,
  exportTemplates,
  importTemplates,
  type Template,
  type LibraryItem,
  type ImportTemplateData,
} from "./services/templateService";
import { ImportExportDialog } from "./components/templates/ImportExportDialog";
import { StudioPanel } from "./components/studio/StudioPanel";
import { WorkspaceScreen } from "./screens/WorkspaceScreen";
import { CaptureScreenWithSSE } from "./screens/CaptureScreen";
import { API_BASE_URL, apiHeaders } from "./services/api";
import {
  DecomposeScreen,
  LibraryScreen,
  RefineScreen,
  TestBenchScreen,
} from "./screens/secondary-screens";

// Phase 9: Analytics
import { useAnalytics, initAnalytics } from "./analytics";

// Phase 9: Theme hook
import { useTheme } from "./hooks/useTheme";
// Phase 9: Productivity Shortcuts
import { useProductivityShortcuts } from "./hooks/useHotkeys";
// Phase 9.4: Offline detection and persistence
import { useOfflineStatus } from "./hooks/useOfflineStatus";
import { useOfflinePersistence } from "./hooks/useOfflinePersistence";
import { OfflineIndicator } from "./components/common/OfflineIndicator";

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
export const ExportDialog = React.lazy(
  () => import("./components/export/ExportDialog"),
);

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

const App: React.FC = () => {
  const [language, setLanguage] = React.useState<"en" | "ar">("en");
  const [currentScreen, setCurrentScreen] = React.useState<
    "capture" | "workspace" | "test-bench" | "refine" | "decompose" | "library"
  >("capture");
  const [result, setResult] = React.useState<CompileResult | null>(null);
  const [lastDiff, setLastDiff] = React.useState<PromptDiff | null>(null);
  const [rateLimit, setRateLimit] = React.useState<RateLimitStatus>({
    remaining: 100,
    limit: 100,
    used: 0,
    resetAt: new Date(Date.now() + 60000).toISOString(),
    isLimited: false,
  });
  const [showExportDialog, setShowExportDialog] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [refineFeedback, setRefineFeedback] = React.useState("");
  const [refineResult, setRefineResult] = React.useState<RefineResponse | null>(
    null,
  );
  const [decomposeResult, setDecomposeResult] = React.useState<{
    steps: Array<{
      description: string;
      target: string;
      order: number;
      assumptions: string[];
    }>;
    ir: unknown;
    traceId: string;
    requestId?: string;
  } | null>(null);
  const [decomposeContent, setDecomposeContent] = React.useState("");

  // Library state for prompts and templates
  const [libraryItems, setLibraryItems] = React.useState<LibraryItem[]>([]);
  const [libraryLoading, setLibraryLoading] = React.useState(true);
  const [libraryError, setLibraryError] = React.useState<string | null>(null);
  const [showImportExportDialog, setShowImportExportDialog] =
    React.useState(false);

  // Fetch library items on mount
  React.useEffect(() => {
    const fetchLibraryItems = async () => {
      try {
        const data = await getLibraryItems();
        setLibraryItems(data.items);
      } catch (e) {
        setLibraryError(
          e instanceof Error ? e.message : "Failed to load library items",
        );
      } finally {
        setLibraryLoading(false);
      }
    };
    fetchLibraryItems();
  }, []);

  // Phase 9.7: Initialize analytics client
  React.useEffect(() => {
    initAnalytics({
      endpoint: "/v1/analytics/events",
      batchSize: 10,
      flushIntervalMs: 30_000,
    });
  }, []);

  // Offline status for resetting wasOffline flag
  const { resetWasOffline } = useOfflineStatus();

  // Phase 9: Theme state
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();

  // Phase 9: Productivity Shortcuts
  useProductivityShortcuts();

  // Phase 9.4: Offline persistence for prompt IR data
  const offlinePersistence = useOfflinePersistence<CompileResult>({
    dbName: "prompt-studio",
    storeName: "prompts",
    version: 1,
  });

  // Phase 9.3: Quick Export keyboard shortcut (Cmd/Ctrl+E)
  useQuickExport(
    result?.prompt || "",
    result?.ir,
    result?.title,
    result?.description,
    result?.verdict,
    result?.scores,
    (result?.ir as { id?: string } | undefined)?.id ?? "prompt",
  );

  const mockTestBench: TestBench = {
    id: "test-bench-1",
    name: "Sample Test Bench",
    variants: [
      {
        id: "v1",
        input: "Original input",
        createdAt: new Date().toISOString(),
      },
      {
        id: "v2",
        input: "Rewritten input",
        createdAt: new Date().toISOString(),
      },
    ],
    config: {
      workers: 1,
      stopOnFail: false,
      timeoutSeconds: 30,
      trackTokens: true,
      strictMode: false,
    },
    results: [],
    status: "idle",
    createdAt: new Date().toISOString(),
  };

  // Track if we've already loaded persisted data to avoid repeated loads
  const loadedPersistedRef = React.useRef(false);

  // Load persisted IR data on mount (once)
  React.useEffect(() => {
    const loadPersistedData = async () => {
      if (offlinePersistence.isReady && !loadedPersistedRef.current) {
        loadedPersistedRef.current = true;
        const all = await offlinePersistence.getAll();
        if (all.length > 0 && !result) {
          // Load the most recent prompt (by key order, which matches creation order)
          const latest = all[all.length - 1];
          setResult(latest.value);
        }
      }
    };
    loadPersistedData();
  }, [offlinePersistence.isReady, offlinePersistence.getAll]);

  const handleSetRateLimit = (limit: RateLimitStatus) => {
    setRateLimit(limit);
  };

  const handleNavigate = (
    screen:
      | "capture"
      | "workspace"
      | "test-bench"
      | "refine"
      | "decompose"
      | "library",
  ) => {
    setCurrentScreen(screen);
  };

  const handleExport = (
    format: "json" | "markdown" | "txt" | "csv" | "html",
  ) => {
    console.log("Export:", format);
    setShowExportDialog(false);
  };

  const handleRefine = async () => {
    if (!refineFeedback.trim()) return;
    // Track refine started
    const analytics = useAnalytics();
    if (analytics) {
      analytics.track("refine_started", {
        feedbackLength: refineFeedback.length,
      });
    }
    // Check if offline before attempting to refine
    if (!navigator.onLine) {
      setError(
        "Cannot refine while offline. Please connect to the internet and try again.",
      );
      if (analytics) {
        analytics.track("refine_failed", {
          error: "offline",
          feedbackLength: refineFeedback.length,
        });
      }
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/refine`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          ir: result?.ir,
          feedback: refineFeedback,
        }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `HTTP ${response.status}`);
      }
      const data = (await response.json()) as RefineResponse;
      setRefineResult(data);
      // Persist refined IR to IndexedDB and update result state
      if (offlinePersistence.isReady && result) {
        const refinedResult: CompileResult = {
          ...result,
          ir: data.ir,
        };
        await offlinePersistence.set(
          refinedResult.id ?? `prompt-${Date.now()}`,
          refinedResult,
        );
        setResult(refinedResult);
      }
      // Reset wasOffline flag on successful online operation
      resetWasOffline();
      // Track refine completed
      if (analytics) {
        analytics.track("refine_completed", {
          success: true,
          feedbackLength: refineFeedback.length,
        });
      }
      setCurrentScreen("refine");
    } catch (e) {
      // Track refine failed
      if (analytics) {
        analytics.track("refine_failed", {
          error: e instanceof Error ? e.message : "Unknown error",
          feedbackLength: refineFeedback.length,
        });
      }
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleRunTests = () => {
    console.log("Run tests clicked");
  };

  const handleDelete = () => {
    console.log("Delete clicked");
  };

  const handleDecompose = async () => {
    if (!decomposeContent.trim()) return;
    // Track decompose started
    const analytics = useAnalytics();
    if (analytics) {
      analytics.track("decompose_started", {
        contentLength: decomposeContent.length,
      });
    }
    // Check if offline before attempting to decompose
    if (!navigator.onLine) {
      setError(
        "Cannot decompose while offline. Please connect to the internet and try again.",
      );
      if (analytics) {
        analytics.track("decompose_failed", {
          error: "offline",
          contentLength: decomposeContent.length,
        });
      }
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/decompose`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          content: decomposeContent,
        }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `HTTP ${response.status}`);
      }
      const data = await response.json();
      setDecomposeResult(data);
      // Reset wasOffline flag on successful online operation
      resetWasOffline();
      // Track decompose completed
      if (analytics) {
        analytics.track("decompose_completed", {
          success: true,
          contentLength: decomposeContent.length,
        });
      }
    } catch (e) {
      // Track decompose failed
      if (analytics) {
        analytics.track("decompose_failed", {
          error: e instanceof Error ? e.message : "Unknown error",
          contentLength: decomposeContent.length,
        });
      }
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleGoBack = () => {
    if (currentScreen === "workspace") {
      setCurrentScreen("capture");
    }
  };

  // ============================================================================
  // Capture Screen with SSE Integration
  // ============================================================================

  return React.createElement(AppProvider, {
    currentScreen,
    result,
    rateLimit,
    rtl: language === "ar",
    children: React.createElement(
      ErrorBoundary,
      null,
      React.createElement(
        React.Suspense,
        {
          fallback: React.createElement(
            "div",
            {
              className: "p-4 text-muted",
              role: "status",
              "aria-live": "polite",
            },
            "Loading...",
          ),
        },
        React.createElement(
          React.Fragment,
          null,
          // Language toggle — the product is Arabic-first, so the Arabic UI
          // path must be reachable without editing code.
          React.createElement(
            "button",
            {
              onClick: () => setLanguage(language === "ar" ? "en" : "ar"),
              className:
                "fixed top-3 left-1/2 -translate-x-1/2 z-50 px-3 py-1 text-xs rounded-full bg-primary-700/90 text-white shadow",
              "aria-label": "Toggle interface language",
              title: "Toggle interface language",
            },
            language === "ar" ? "English" : "العربية",
          ),
          currentScreen === "capture" &&
            React.createElement(CaptureScreenWithSSE, {
              theme,
              onThemeChange: setTheme,
              language,
              onNavigate: setCurrentScreen,
              onCompiled: setResult,
              result,
              loading,
              offlinePersistence,
            }),
          currentScreen === "workspace" &&
            React.createElement(WorkspaceScreen, {
              result,
              error,
              loading,
              setLoading,
              setError,
              onBack: handleGoBack,
              diff: lastDiff,
              language,
              onBackToCapture: () => setCurrentScreen("capture"),
              onRefine: () => setCurrentScreen("refine"),
              onDecompose: () => setCurrentScreen("decompose"),
              onTestBench: () => setCurrentScreen("test-bench"),
              onExport: () => setShowExportDialog(true),
              onIrChange: (ir) => {
                if (result?.ir?.rendered) {
                  setLastDiff(diffPrompts(result.ir.rendered, ir.rendered || ""));
                }
                setResult((prev) =>
                  prev ? { ...prev, ir, prompt: ir.rendered || prev.prompt } : prev,
                );
              },
            }),
          currentScreen === "test-bench" &&
            React.createElement(TestBenchScreen, {
              testBench: mockTestBench,
              onRunTests: handleRunTests,
              onDelete: handleDelete,
              showRunButton: true,
            }),
          currentScreen === "refine" &&
            React.createElement(RefineScreen, {
              hasPrompt: Boolean(result?.ir),
              refineResult,
              refineFeedback,
              onFeedbackChange: setRefineFeedback,
              onRefine: handleRefine,
              loading,
            }),
          currentScreen === "decompose" &&
            React.createElement(DecomposeScreen, {
              decomposeResult,
              decomposeContent,
              onContentChange: setDecomposeContent,
              onDecompose: handleDecompose,
              loading,
            }),
          currentScreen === "library" &&
            React.createElement(LibraryScreen, { language }),
          React.createElement(ExportDialog, {
            isOpen: showExportDialog,
            onClose: () => setShowExportDialog(false),
            promptId: result?.ir?.id ?? "unknown",
            prompt: result?.prompt || "",
            ir: result?.ir,
            title: result?.title,
            description: result?.description,
            verdict: result?.verdict,
          }),
        ),
      ),
    ),
  });
};

interface AppProviderProps {
  currentScreen: string;
  result: CompileResult | null;
  rateLimit: RateLimitStatus;
  rtl: boolean;
  children?: React.ReactNode;
}

function AppProvider({
  currentScreen,
  result,
  rateLimit,
  rtl,
  children,
}: AppProviderProps) {
  return React.createElement(React.Fragment, null, children);
}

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
      })
      .catch((err) => {
        console.error("Service Worker registration failed:", err);
      });
  });
}
