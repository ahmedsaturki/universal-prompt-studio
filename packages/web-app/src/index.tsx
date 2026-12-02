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

// Same-origin by default; the dev server proxies /v1 to the API. Set
// VITE_API_BASE_URL when the API lives on another origin.
const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || "/v1";

// API key for auth middleware (must start with 'sk_' and be >20 chars)
const API_KEY = import.meta.env.VITE_API_KEY || "";

function apiHeaders(
  customHeaders: Record<string, string> = {},
): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    ...customHeaders,
  };
  if (API_KEY) {
    h.Authorization = `Bearer ${API_KEY}`;
  }
  return h;
}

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

  const CaptureScreenWithSSE: React.FC = () => {
    const [content, setContent] = React.useState("");
    const [mode, setMode] = React.useState<"quick" | "guided">("quick");
    const [languageState, setLanguageState] = React.useState("en");
    const [sseLoading, setSseLoading] = React.useState(false);
    const [sseError, setSseError] = React.useState<string | null>(null);
    const [pipelineState, setPipelineState] = React.useState<any>(null);
    const [importDialogOpen, setImportDialogOpen] = React.useState(false);
    const [exportFormat, setExportFormat] = React.useState<
      "JSON" | "CSV" | null
    >(null);

    // Library state for prompts display
    const [libraryItems, setLibraryItems] = React.useState<LibraryItem[]>([]);
    const [libraryLoading, setLibraryLoading] = React.useState(true);
    const [libraryError, setLibraryError] = React.useState<string | null>(null);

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

    const handleExport = async (format: "JSON" | "CSV") => {
      try {
        const result = await exportTemplates({ format });
        // Handle export result - could trigger download
        console.log("Export result:", result);
      } catch (e) {
        console.error("Export failed:", e);
      }
    };

    const handleImport = async (data: any) => {
      try {
        const importData: ImportTemplateData = {
          format: typeof data === "string" ? "JSON" : "JSON",
          data,
        };
        const result = await importTemplates(importData);
        console.log("Import result:", result);
        setImportDialogOpen(false);
        // Refresh library items after import
        const newData = await getLibraryItems();
        setLibraryItems(newData.items);
      } catch (e) {
        console.error("Import failed:", e);
      }
    };

    const {
      startStream,
      stopStream,
      isStreaming,
      pipelineState: sseState,
      error: sseErr,
    } = useSSE({
      autoConnect: false,
    });

    const { isOnline, wasOffline, resetWasOffline } = useOfflineStatus();

    const handleSubmit = async () => {
      if (!content.trim()) return;

      // Track compile started
      const analytics = useAnalytics();
      if (analytics) {
        analytics.track("compile_started", {
          contentLength: content.length,
          mode,
        });
      }

      // Check if offline before attempting to compile
      if (!isOnline) {
        setSseError(
          "Cannot compile while offline. Please connect to the internet and try again.",
        );
        if (analytics) {
          analytics.track("compile_failed", {
            error: "offline",
            contentLength: content.length,
            mode,
          });
        }
        return;
      }

      setSseLoading(true);
      setSseError(null);
      setPipelineState(null);

      const traceId = `trace_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      try {
        // Start SSE streaming
        startStream(`${API_BASE_URL}/compile/stream?traceId=${traceId}`);

        // Make the compile request
        const response = await fetch(`${API_BASE_URL}/compile`, {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({
            content,
            mode,
            language: languageState,
            outputLanguage: languageState,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(
            errorData.error?.message || `HTTP ${response.status}`,
          );
        }

        const data = await response.json();
        setPipelineState(data);
        // Persist to IndexedDB for offline access
        if (offlinePersistence.isReady) {
          await offlinePersistence.set(data.id ?? `prompt-${Date.now()}`, data);
        }
        setResult(data);
        // Reset wasOffline flag on successful online operation
        resetWasOffline();
        // Track compile completed
        if (analytics) {
          analytics.track("compile_completed", {
            success: true,
            contentLength: content.length,
            mode,
          });
        }
        setCurrentScreen("workspace");
      } catch (e) {
        // Track compile failed
        if (analytics) {
          analytics.track("compile_failed", {
            error: e instanceof Error ? e.message : "Unknown error",
            contentLength: content.length,
            mode,
          });
        }
        // Check if error is due to network failure
        if (!navigator.onLine) {
          setSseError(
            "Network connection lost. Please check your internet and try again.",
          );
        } else {
          setSseError(e instanceof Error ? e.message : "Unknown error");
        }
      } finally {
        setSseLoading(false);
        stopStream();
      }
    };

    const handlePaste = async () => {
      try {
        const text = await navigator.clipboard.readText();
        setContent(text);
      } catch (e) {
        // Clipboard access not available
      }
    };

    // Update pipeline state from SSE
    React.useEffect(() => {
      if (sseState) {
        setPipelineState((prev: any) => ({
          ...prev,
          ...sseState,
        }));
      }
      if (sseErr) {
        setSseError(sseErr);
      }
    }, [sseState, sseErr]);

    const rtl = language === "ar";

    return React.createElement(
      "div",
      {
        className: "min-h-screen bg-subtle flex flex-col",
        dir: rtl ? "rtl" : "ltr",
      },
      React.createElement(
        "header",
        {
          className:
            "bg-primary-600 text-white p-4 shadow-md flex items-center justify-between",
        },
        React.createElement(
          "h1",
          { className: "text-2xl font-bold" },
          "Prompt Studio",
        ),
        // Skip link for accessibility
        React.createElement(
          "a",
          {
            href: "#main-content",
            className:
              "sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-primary-600 focus:text-white",
          },
          "Skip to main content",
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement(UsageIndicator, {
            inputTokens: (pipelineState as any)?.tokensUsed?.input || 0,
            outputTokens: (pipelineState as any)?.tokensUsed?.output || 0,
            totalTokens: (pipelineState as any)?.tokensUsed?.total || 0,
            className: "text-white text-sm",
          }),
          React.createElement(
            "button",
            {
              className:
                "theme-toggle p-2 rounded-md hover:bg-subtle/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2",
              onClick: () => {
                // Cycle: light -> dark -> system -> light
                const next =
                  theme === "light"
                    ? "dark"
                    : theme === "dark"
                      ? "system"
                      : "light";
                setTheme(next);
              },
              "aria-label": `Theme: ${theme} (click to change)`,
              title: `Theme: ${theme === "system" ? "System (auto)" : theme} (click to cycle light/dark/system)`,
            },
            theme === "light"
              ? // Sun icon
                React.createElement(
                  "svg",
                  {
                    key: "sun",
                    className: "w-5 h-5",
                    fill: "none",
                    stroke: "currentColor",
                    strokeWidth: 2,
                    viewBox: "0 0 24 24",
                    "aria-hidden": "true",
                  },
                  React.createElement("circle", { cx: 12, cy: 12, r: 4 }),
                  React.createElement("path", {
                    d: "M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41",
                  }),
                )
              : theme === "dark"
                ? // Moon icon
                  React.createElement(
                    "svg",
                    {
                      key: "moon",
                      className: "w-5 h-5",
                      fill: "none",
                      stroke: "currentColor",
                      strokeWidth: 2,
                      viewBox: "0 0 24 24",
                      "aria-hidden": "true",
                    },
                    React.createElement("path", {
                      d: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z",
                    }),
                  )
                : // System icon (monitor)
                  React.createElement(
                    "svg",
                    {
                      key: "system",
                      className: "w-5 h-5",
                      fill: "none",
                      stroke: "currentColor",
                      strokeWidth: 2,
                      viewBox: "0 0 24 24",
                      "aria-hidden": "true",
                    },
                    React.createElement("rect", {
                      x: 2,
                      y: 3,
                      width: 20,
                      height: 14,
                      rx: 2,
                    }),
                    React.createElement("path", { d: "M8 21h8m-4-4v4" }),
                  ),
          ),
          React.createElement(QuickExport, {
            prompt: result?.prompt || "",
            ir: result?.ir,
            title: result?.title,
            description: result?.description,
            verdict: result?.verdict,
            scores: result?.scores,
            promptId: result?.ir?.id ?? "prompt",
          }),
          React.createElement(OfflineIndicator, {
            isOnline,
            wasOffline,
            onSync: resetWasOffline,
          }),
          React.createElement(
            "button",
            {
              className:
                "btn-help p-2 rounded-md hover:bg-subtle/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2",
              onClick: () =>
                alert(
                  "Keyboard Shortcuts:\n• Cmd/Ctrl+K — Focus search/input\n• Cmd/Ctrl+S — Save prompt\n• Cmd/Ctrl+C — Copy\n• Cmd/Ctrl+V — Paste\n• Cmd/Ctrl+/ — Open help\n• Cmd/Ctrl+Shift+D — Decompose prompt\n• Cmd/Ctrl+Shift+R — Refine prompt\n• Cmd/Ctrl+E — Quick export (markdown)",
                ),
              "aria-label": "Open help and shortcuts",
              title: "Help and shortcuts (Cmd/Ctrl+/)",
            },
            React.createElement(
              "svg",
              {
                className: "w-5 h-5",
                fill: "none",
                stroke: "currentColor",
                viewBox: "0 0 24 24",
                "aria-hidden": "true",
              },
              React.createElement("circle", { cx: 12, cy: 12, r: 10 }),
              React.createElement("path", { d: "M12 16v-4M12 8h.01" }),
            ),
          ),
        ),
      ),
      // Main content area with sidebar and prompts list
      React.createElement(
        "main",
        {
          id: "main-content",
          className: "flex-1 flex flex-col md:flex-row pt-3 pb-24",
          dir: rtl ? "rtl" : "ltr",
        },
        // Templates Sidebar
        React.createElement(
          "aside",
          {
            className:
              "w-full md:w-64 bg-card border-r border-border p-4 space-y-4 overflow-y-auto max-h-[70vh]",
            "aria-label": "Templates and actions",
          },
          React.createElement(
            "div",
            { className: "mb-3" },
            React.createElement(
              "h3",
              { className: "text-lg font-semibold text-text mb-3" },
              "Templates",
            ),
          ),
          // New Prompt button
          React.createElement(
            "button",
            {
              onClick: () => setContent(""),
              className:
                "w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 transition-colors",
              title: "Create new prompt",
            },
            React.createElement(
              "svg",
              {
                className: "w-4 h-4",
                fill: "none",
                stroke: "currentColor",
                viewBox: "0 0 24 24",
              },
              React.createElement("path", {
                strokeLinecap: "round",
                strokeLinejoin: "round",
                strokeWidth: 2,
                d: "M12 4v16m8-8H4",
              }),
            ),
            "New Prompt",
          ),
          React.createElement(
            "button",
            {
              onClick: () => setImportDialogOpen(true),
              className:
                "w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 transition-colors",
              title: "Import templates",
            },
            React.createElement(
              "svg",
              {
                className: "w-4 h-4",
                fill: "none",
                stroke: "currentColor",
                viewBox: "0 0 24 24",
              },
              React.createElement("path", {
                strokeLinecap: "round",
                strokeLinejoin: "round",
                strokeWidth: 2,
                d: "M7 16a4 4 0 01-.8-2H3m4 8v-4a4 4 0 00-4-4H3m16 0v4m-3-4a4 4 0 004 4v1m4-5a4 4 0 014 4v1M5 11a4 4 0 118 0 4 4 0 01-8 4v-1a4 4 0 00-4-4z",
              }),
            ),
            "Import",
          ),
          React.createElement(
            "button",
            {
              onClick: () => handleExport("JSON"),
              className:
                "w-full flex items-center justify-center gap-2 px-3 py-2 bg-secondary-600 text-white rounded hover:bg-secondary-700 transition-colors",
              title: "Export templates as JSON",
            },
            React.createElement(
              "svg",
              {
                className: "w-4 h-4",
                fill: "none",
                stroke: "currentColor",
                viewBox: "0 0 24 24",
              },
              React.createElement("path", {
                strokeLinecap: "round",
                strokeLinejoin: "round",
                strokeWidth: 2,
                d: "M8 7V3m8 4v4m-5 8h.01M12 16v4m-2 0a2 2 0 102 0v6m-6 6a2 2 0 100-4h4a2 2 0 100 4h-4z",
              }),
            ),
            "Export JSON",
          ),
          React.createElement(
            "button",
            {
              onClick: () => handleExport("CSV"),
              className:
                "w-full flex items-center justify-center gap-2 px-3 py-2 bg-accent-600 text-white rounded hover:bg-accent-700 transition-colors",
              title: "Export templates as CSV",
            },
            React.createElement(
              "svg",
              {
                className: "w-4 h-4",
                fill: "none",
                stroke: "currentColor",
                viewBox: "0 0 24 24",
              },
              React.createElement("path", {
                strokeLinecap: "round",
                strokeLinejoin: "round",
                strokeWidth: 2,
                d: "M9 17h6m-2 0v-6m-2 0a2 2 0 102 0v6m-6 6a2 2 0 100-4h4a2 2 0 100 4h-4z",
              }),
            ),
            "Export CSV",
          ),
        ),
        // Main Content Area
        React.createElement(
          "div",
          { className: "flex-1 flex flex-col", "aria-label": "Main content" },
          // Create a Prompt Section with QuickExport
          React.createElement(
            "div",
            {
              className: "bg-card rounded-lg shadow-sm p-6 mb-4",
              "aria-label": "Create a Prompt section",
            },
            React.createElement(
              "div",
              { className: "flex justify-between items-center mb-3" },
              React.createElement(
                "h2",
                { className: "text-xl font-semibold text-text" },
                "Create a Prompt",
              ),
              React.createElement(
                Button,
                {
                  onClick: () => setCurrentScreen("library"),
                  variant: "ghost",
                  size: "sm",
                  className: "text-sm",
                },
                "View Library",
              ),
            ),
            // SSE Progress overlay
            isStreaming &&
              pipelineState &&
              React.createElement(
                "div",
                {
                  className:
                    "mb-6 p-4 bg-muted rounded-lg border border-border",
                },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-3 mb-2" },
                  React.createElement(
                    "span",
                    { className: "text-primary-600 dark:text-primary-400" },
                    "⏳",
                  ),
                  React.createElement(
                    "span",
                    {
                      className:
                        "font-medium text-primary-600 dark:text-primary-400",
                    },
                    "Processing...",
                  ),
                ),
                React.createElement(PipelineTimeline, {
                  stages: (pipelineState as any)?.pipelineState?.stages || [],
                  currentStage: (pipelineState as any)?.pipelineState
                    ?.currentStage,
                }),
                React.createElement(
                  "div",
                  { className: "mt-4" },
                  React.createElement(ProgressBar, {
                    value: ((pipelineState as any)?.progress || 0) * 100,
                    max: 100,
                  }),
                ),
              ),
            // Quick Export component
            React.createElement(QuickExport, {
              prompt: result?.prompt || "",
              ir: result?.ir,
              title: result?.title,
              description: result?.description,
              verdict: result?.verdict,
              scores: result?.scores,
              promptId: result?.ir?.id ?? "prompt",
            }),
            // Prompt input + compile trigger
            React.createElement(
              "div",
              { className: "mt-4 border-t border-border pt-4" },
              React.createElement(
                "label",
                {
                  htmlFor: "prompt-input",
                  className: "block text-sm font-medium text-text mb-1",
                },
                "Your prompt",
              ),
              React.createElement("textarea", {
                id: "prompt-input",
                value: content,
                onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setContent(e.target.value),
                rows: 6,
                placeholder:
                  "Describe what you want the model to do. The compiler asks when something required is missing…",
                className:
                  "w-full px-3 py-2 text-sm rounded border border-border bg-subtle text-text font-mono",
              }),
              React.createElement(
                "div",
                { className: "mt-3 flex flex-wrap items-center gap-2" },
                React.createElement(
                  "select",
                  {
                    value: mode,
                    onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
                      setMode(e.target.value as "quick" | "guided"),
                    "aria-label": "Compile mode",
                    className:
                      "px-3 py-2 text-sm rounded border border-border bg-subtle text-text",
                  },
                  React.createElement("option", { value: "quick" }, "Quick"),
                  React.createElement(
                    "option",
                    { value: "guided" },
                    "Guided (asks when it must)",
                  ),
                ),
                React.createElement(
                  "button",
                  {
                    onClick: () => void handleSubmit(),
                    disabled: sseLoading || !content.trim(),
                    className:
                      "px-4 py-2 text-sm bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50",
                  },
                  sseLoading ? "Compiling…" : "Compile",
                ),
              ),
              sseError &&
                React.createElement(
                  "p",
                  { className: "mt-2 text-sm text-red-600", role: "alert" },
                  sseError,
                ),
            ),
          ),
          // Prompts List Section
          React.createElement(
            "div",
            {
              className: "px-4 pb-24",
              "aria-label": "Library prompts section",
            },
            React.createElement(
              "div",
              { className: "flex items-center justify-between mb-3" },
              React.createElement(
                "h3",
                { className: "text-lg font-semibold text-text" },
                "Library Prompts",
              ),
              libraryLoading &&
                React.createElement(
                  "span",
                  { className: "text-xs text-muted" },
                  "Loading...",
                ),
            ),
            libraryError &&
              React.createElement(
                "div",
                {
                  className:
                    "mb-3 p-2 bg-red-50 dark:bg-red-900 text-red-700 dark:text-red-200 rounded text-sm",
                },
                libraryError,
              ),
            libraryItems.length === 0 &&
              !libraryLoading &&
              React.createElement(
                "div",
                { className: "text-center py-8 text-muted" },
                React.createElement(
                  "p",
                  { className: "mb-2" },
                  "No prompts available",
                ),
                React.createElement(
                  Button,
                  {
                    onClick: () => setCurrentScreen("library"),
                    className: "mt-2",
                  },
                  "View Full Library",
                ),
              ),
            libraryItems.length > 0 &&
              React.createElement(
                "div",
                { className: "grid gap-2 sm:grid-cols-2 lg:grid-cols-1" },
                libraryItems.slice(0, 10).map((item: LibraryItem) =>
                  React.createElement(
                    "div",
                    {
                      key: item.id,
                      className:
                        "bg-subtle rounded-lg p-3 hover:bg-card hover:shadow transition-shadow",
                    },
                    React.createElement(
                      "div",
                      { className: "flex justify-between items-start mb-2" },
                      React.createElement(
                        "h4",
                        { className: "font-medium text-sm text-text" },
                        item.name,
                      ),
                      item.rating &&
                        React.createElement(
                          Badge,
                          { variant: "secondary" },
                          `${item.rating}`,
                        ),
                    ),
                    item.description &&
                      React.createElement(
                        "p",
                        { className: "text-xs text-muted mb-2 line-clamp-2" },
                        item.description,
                      ),
                    item.tags &&
                      Object.keys(item.tags).length > 0 &&
                      React.createElement(
                        "div",
                        { className: "flex flex-wrap gap-1" },
                        Object.entries(item.tags).map(([key, value]) => {
                          const tagValue =
                            typeof value === "string"
                              ? value
                              : value.join(", ");
                          return React.createElement(
                            "span",
                            {
                              key: key,
                              className:
                                "text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded",
                            },
                            tagValue,
                          );
                        }),
                      ),
                  ),
                ),
              ),
            libraryItems.length >= 10 &&
              React.createElement(
                "div",
                { className: "mt-3 text-center" },
                React.createElement(
                  Button,
                  {
                    onClick: () => setCurrentScreen("library"),
                    variant: "ghost",
                    size: "sm",
                  },
                  "View More Prompts",
                ),
              ),
          ),
        ),
        // Offline indicator
        React.createElement(OfflineIndicator, {
          isOnline,
          wasOffline,
          onSync: resetWasOffline,
        }),
        // Help button
        React.createElement(
          "button",
          {
            className:
              "btn-help p-2 rounded-md hover:bg-subtle/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2",
            onClick: () =>
              alert(
                "Keyboard Shortcuts:\n• Cmd/Ctrl+K — Focus search/input\n• Cmd/Ctrl+S — Save prompt\n• Cmd/Ctrl+C — Copy\n• Cmd/Ctrl+V — Paste\n• Cmd/Ctrl+/ — Open help\n• Cmd/Ctrl+Shift+D — Decompose prompt\n• Cmd/Ctrl+Shift+R — Refine prompt\n• Cmd/Ctrl+E — Quick export (markdown)",
              ),
            "aria-label": "Open help and shortcuts",
            title: "Help and shortcuts (Cmd/Ctrl+/)",
          },
          React.createElement(
            "svg",
            {
              className: "w-5 h-5",
              fill: "none",
              stroke: "currentColor",
              viewBox: "0 0 24 24",
              "aria-hidden": "true",
            },
            React.createElement("circle", { cx: 12, cy: 12, r: 10 }),
            React.createElement("path", { d: "M12 16v-4M12 8h.01" }),
          ),
        ),
        // Import/Export Dialog
        React.createElement(ImportExportDialog, {
          isOpen: importDialogOpen,
          onClose: () => setImportDialogOpen(false),
          onImport: handleImport,
          onExport: handleExport,
        }),
        // Bottom Action Bar
        React.createElement(
          "div",
          {
            className:
              "fixed bottom-0 left-0 right-0 bg-card border-t border-border shadow-lg p-4",
            "aria-label": "Prompt actions",
          },
          React.createElement(
            "div",
            { className: "max-w-3xl mx-auto flex gap-2 justify-end" },
            result &&
              React.createElement(
                "button",
                {
                  onClick: () => setCurrentScreen("refine"),
                  disabled: loading,
                  className:
                    "px-4 py-2 bg-secondary-600 text-white rounded hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed",
                  title: "Refine prompt with feedback",
                },
                "Refine",
              ),
          ),
        ),
      ),
    );
  };

  const WorkspaceScreen: React.FC<{
    result: CompileResult | null;
    error: string | null;
    loading: boolean;
    setLoading: (v: boolean) => void;
    setError: (v: string | null) => void;
    onBack: () => void;
    onIrChange?: (ir: NonNullable<CompileResult["ir"]>) => void;
    diff?: PromptDiff | null;
  }> = ({
    result,
    error,
    loading,
    setLoading,
    setError,
    onBack,
    onIrChange,
    diff,
  }) => {
    if (!result?.ir) {
      return React.createElement(
        "div",
        { className: "p-4", dir: language === "ar" ? "rtl" : "ltr" },
        React.createElement(
          "h2",
          { className: "text-xl font-semibold text-text mb-4" },
          "Workspace",
        ),
        React.createElement(
          "p",
          { className: "text-muted" },
          "No prompt compiled yet. Return to the Capture screen to create one.",
        ),
        React.createElement(
          "button",
          {
            onClick: () => setCurrentScreen("capture"),
            className:
              "mt-4 px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700",
          },
          "Back to Capture",
        ),
      );
    }

    return React.createElement(
      "div",
      { className: "p-4", dir: language === "ar" ? "rtl" : "ltr" },
      React.createElement(
        "header",
        { className: "flex justify-between items-center mb-6" },
        React.createElement(
          "h1",
          { className: "text-2xl font-bold text-text" },
          result.title || "Compiled Prompt",
        ),
        React.createElement(
          "button",
          {
            onClick: onBack,
            className: "px-3 py-1 text-sm bg-subtle hover:bg-muted rounded",
          },
          "Back",
        ),
      ),
      error &&
        React.createElement(
          "div",
          {
            className:
              "mb-4 p-3 bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 rounded",
          },
          error,
        ),

      // Description
      React.createElement(
        "div",
        { className: "mb-6" },
        React.createElement(
          "h3",
          { className: "text-lg font-medium text-text mb-2" },
          "Description",
        ),
        React.createElement(
          "p",
          { className: "text-muted" },
          result.description || "No description available.",
        ),
      ),

      // Verdict badge
      result.verdict &&
        React.createElement(
          "div",
          { className: "mb-6 flex justify-center" },
          React.createElement(VerdictBadge, { verdict: result.verdict }),
        ),

      // Generated Prompt
      React.createElement(
        "div",
        { className: "mb-6" },
        React.createElement(
          "h3",
          { className: "text-lg font-medium text-text mb-2" },
          "Generated Prompt",
        ),
        React.createElement(
          "div",
          { className: "bg-card p-4 rounded-lg border border-border" },
          React.createElement(
            "pre",
            { className: "whitespace-pre-wrap text-sm text-text font-mono" },
            result.prompt || result.ir?.rendered || "(no prompt rendered)",
          ),
        ),
      ),

      // Structural lint, blocking questions, and harness export
      React.createElement(StudioPanel, {
        ir: result.ir,
        onIrChange,
        diff: diff ?? null,
      }),

      // Intent Structure
      React.createElement(
        "div",
        { className: "mb-6" },
        React.createElement(
          "h3",
          { className: "text-lg font-medium text-text mb-3" },
          "Intent Structure",
        ),
        React.createElement(
          "div",
          { className: "bg-card p-4 rounded-lg border border-border" },
          React.createElement(
            "pre",
            { className: "text-xs text-muted overflow-x-auto" },
            JSON.stringify(result.ir, null, 2),
          ),
        ),
      ),

      // Scores (if available)
      result.scores &&
        React.createElement(
          "div",
          { className: "mb-6" },
          React.createElement(
            "h3",
            { className: "text-lg font-medium text-text mb-3" },
            "Scores",
          ),
          React.createElement(
            "div",
            { className: "grid grid-cols-2 md:grid-cols-4 gap-4" },
            Object.entries(result.scores).map(([key, value]) =>
              React.createElement(
                "div",
                { key, className: "bg-subtle p-3 rounded" },
                React.createElement(
                  "dt",
                  { className: "text-xs text-muted" },
                  key,
                ),
                React.createElement(
                  "dd",
                  { className: "text-sm font-medium text-text" },
                  value.toFixed(2),
                ),
              ),
            ),
          ),
        ),

      // Actions
      React.createElement(
        "div",
        { className: "flex gap-3 mt-6" },
        React.createElement(
          "button",
          {
            onClick: () => setCurrentScreen("refine"),
            disabled: loading,
            className:
              "px-4 py-2 bg-secondary-600 text-white rounded hover:bg-secondary-700 disabled:opacity-50",
          },
          "Refine",
        ),
        React.createElement(
          "button",
          {
            onClick: () => setCurrentScreen("decompose"),
            disabled: loading,
            className:
              "px-4 py-2 bg-accent-600 text-white rounded hover:bg-accent-700 disabled:opacity-50",
          },
          "Decompose",
        ),
        React.createElement(
          "button",
          {
            onClick: () => setShowExportDialog(true),
            disabled: loading,
            className:
              "px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50",
          },
          "Export",
        ),
      ),
    );
  };

  const TestBenchScreen: React.FC<{
    testBench: any;
    onRunTests: () => void;
    onDelete: () => void;
    showRunButton: boolean;
  }> = ({ testBench, onRunTests, onDelete, showRunButton }) => {
    return React.createElement(
      "div",
      { className: "p-4" },
      React.createElement(TestBenchDashboard, {
        testBench,
        onRunTests,
        onDelete,
        showRunButton,
      }),
    );
  };

  const RefineScreen: React.FC = () => {
    if (!result?.ir) {
      return React.createElement(
        "div",
        { className: "p-4" },
        React.createElement(
          "p",
          { className: "text-muted" },
          "Please compile a prompt first to refine it.",
        ),
      );
    }
    return React.createElement(
      "div",
      { className: "p-4" },
      React.createElement(
        "h2",
        { className: "text-xl font-semibold text-text" },
        "Refine Prompt",
      ),
      refineResult &&
        React.createElement(
          "div",
          { className: "mb-4" },
          React.createElement(
            "h3",
            { className: "text-lg font-medium mb-3" },
            "Refined IR",
          ),
          React.createElement(
            "pre",
            {
              className:
                "bg-subtle p-3 rounded border border-border text-sm overflow-x-auto",
            },
            JSON.stringify(refineResult?.ir, null, 2),
          ),
        ),
      refineResult &&
        React.createElement(
          "div",
          { className: "mb-4" },
          React.createElement(
            "h3",
            { className: "text-lg font-medium mb-3" },
            "Stage Results",
          ),
          refineResult?.results &&
            React.createElement(
              "pre",
              {
                className:
                  "bg-subtle p-3 rounded border border-border text-sm overflow-x-auto",
              },
              JSON.stringify(refineResult.results, null, 2),
            ),
        ),
      !refineResult &&
        React.createElement(
          "p",
          { className: "text-muted" },
          "Enter feedback to refine the prompt",
        ),
      React.createElement("textarea", {
        value: refineFeedback,
        onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
          setRefineFeedback(e.target.value),
        className: "w-full p-3 border rounded mb-4 resize-y",
        placeholder: "Add feedback for refinement...",
        disabled: loading,
        rows: 3,
      }),
      !loading &&
        React.createElement(
          "button",
          {
            onClick: handleRefine,
            disabled: !refineFeedback.trim() || loading,
            className:
              "px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed",
          },
          loading ? "Refining..." : "Refine Prompt",
        ),
    );
  };

  const DecomposeScreen: React.FC = () => {
    return React.createElement(
      "div",
      { className: "p-4" },
      React.createElement(
        "h2",
        { className: "text-xl font-semibold text-text" },
        "Decompose Prompt",
      ),
      decomposeResult &&
        React.createElement(
          "div",
          { className: "mb-4" },
          React.createElement(
            "h3",
            { className: "text-lg font-medium mb-3 text-text" },
            "Decomposition Steps",
          ),
          React.createElement(
            "pre",
            {
              className:
                "bg-card p-3 rounded border border-border text-xs overflow-x-auto",
            },
            JSON.stringify(decomposeResult?.steps, null, 2),
          ),
        ),
      decomposeResult &&
        React.createElement(
          "div",
          { className: "mb-4" },
          React.createElement(
            "h3",
            { className: "text-lg font-medium mb-3 text-text" },
            "Generated IR",
          ),
          React.createElement(
            "pre",
            {
              className:
                "bg-card p-3 rounded border border-border text-sm overflow-x-auto",
            },
            JSON.stringify(decomposeResult?.ir, null, 2),
          ),
        ),
      !decomposeResult &&
        React.createElement(
          "p",
          { className: "text-muted" },
          "Enter prompt content to decompose",
        ),
      React.createElement("textarea", {
        value: decomposeContent,
        onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
          setDecomposeContent(e.target.value),
        className: "w-full p-3 border rounded mb-4 resize-y",
        placeholder: "Enter prompt content to decompose...",
        disabled: loading,
        rows: 5,
      }),
      !loading &&
        React.createElement(
          "button",
          {
            onClick: handleDecompose,
            disabled: !decomposeContent.trim() || loading,
            className:
              "px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed",
          },
          loading ? "Decomposing..." : "Decompose Prompt",
        ),
    );
  };

  const LibraryScreen: React.FC = () => {
    return React.createElement(
      "div",
      {
        className: "min-h-screen bg-subtle p-4",
        dir: language === "ar" ? "rtl" : "ltr",
      },
      React.createElement(TemplateLibrary),
    );
  };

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
          currentScreen === "capture" &&
            React.createElement(CaptureScreenWithSSE),
          currentScreen === "workspace" &&
            React.createElement(WorkspaceScreen, {
              result,
              error,
              loading,
              setLoading,
              setError,
              onBack: handleGoBack,
              diff: lastDiff,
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
          currentScreen === "refine" && React.createElement(RefineScreen),
          currentScreen === "decompose" && React.createElement(DecomposeScreen),
          currentScreen === "library" && React.createElement(LibraryScreen),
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

// Phase 9.4: Register Service Worker for offline support
if ("serviceWorker" in navigator) {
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
