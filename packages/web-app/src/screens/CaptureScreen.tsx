/**
 * CaptureScreenWithSSE — the prompt capture screen.
 *
 * Hoisted out of `App`: a component declared inside App gets a new identity on
 * every parent render, so React remounts it and the typed prompt, open dialogs
 * and library state vanish. Everything it needs is passed in as props.
 */

import React from "react";
import { useUndoRedo } from "../hooks/useUndoRedo";

// Lazy-loaded here too: this screen is the only consumer.
const PipelineTimeline = React.lazy(() =>
  import("../components/pipeline/PipelineTimeline").then((m) => ({
    default: m.PipelineTimeline,
  })),
);

import { useAnalytics } from "../analytics";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { OfflineIndicator } from "../components/common/OfflineIndicator";
import { ProgressBar } from "../components/common/Progress";
import { UsageIndicator } from "../components/auth/UsageIndicator";
import { QuickExport } from "../components/export/QuickExport";
import ImportExportDialog from "../components/templates/ImportExportDialog";
import { useOfflineStatus } from "../hooks/useOfflineStatus";
import { useSSE } from "../hooks/useSSE";
import { API_BASE_URL, apiHeaders } from "../services/api";
import {
  exportTemplates,
  getLibraryItems,
  importTemplates,
  type ImportTemplateData,
  type LibraryItem,
} from "../services/templateService";

export interface CaptureScreenProps {
  theme: any;
  onThemeChange: (theme: any) => void;
  language: "en" | "ar";
  onNavigate: (screen: "capture" | "workspace" | "refine" | "decompose" | "library" | "test-bench") => void;
  onCompiled: (result: any) => void;
  result: any;
  loading: boolean;
  offlinePersistence: {
    isReady: boolean;
    set: (id: string, data: any) => Promise<unknown>;
  };
}

export const CaptureScreenWithSSE: React.FC<CaptureScreenProps> = ({
  theme,
  onThemeChange,
  language,
  onNavigate,
  onCompiled,
  result,
  loading,
  offlinePersistence,
}) => {
  const undoRedo = useUndoRedo("");
  const content = undoRedo.value;
  const setContent = undoRedo.set;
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
      onCompiled(data);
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
      onNavigate("workspace");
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
        language === "ar" ? "استوديو الـPrompts" : "Prompt Studio",
      ),
      // Skip link for accessibility
      React.createElement(
        "a",
        {
          href: "#main-content",
          className:
            "sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-primary-600 focus:text-white",
        },
        language === "ar" ? "تخطّ إلى المحتوى الرئيسي" : "Skip to main content",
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
              onThemeChange(next);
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
                      language === "ar" ? "Prompt جديد" : "New Prompt",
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
                language === "ar" ? "إنشاء prompt" : "Create a Prompt",
              ),
              React.createElement(
                Button,
                {
                  onClick: () => onNavigate("library"),
                  variant: "ghost",
                  size: "sm",
                  className: "text-sm",
                },
                language === "ar" ? "عرض المكتبة" : "View Library",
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
              language === "ar" ? "الـprompt الخاص بك" : "Your prompt",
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
                "button",
                {
                  type: "button",
                  onClick: undoRedo.undo,
                  disabled: !undoRedo.canUndo,
                  className:
                    "px-2 py-1 text-xs rounded border border-border disabled:opacity-40",
                  title: "Undo (Ctrl+Z)",
                },
                "Undo",
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: undoRedo.redo,
                  disabled: !undoRedo.canRedo,
                  className:
                    "px-2 py-1 text-xs rounded border border-border disabled:opacity-40",
                  title: "Redo (Ctrl+Shift+Z)",
                },
                "Redo",
              ),
              React.createElement(
                "input",
                {
                  id: "prompt-file-upload",
                  type: "file",
                  accept: ".md,.txt,.prompt",
                  style: { display: "none" },
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setContent(String(r.result || ""));
                    r.readAsText(f);
                    e.target.value = "";
                  },
                  "aria-label": "Upload prompt file",
                },
              ),
              React.createElement(
                "label",
                {
                  htmlFor: "prompt-file-upload",
                  className:
                    "px-3 py-2 text-sm bg-subtle hover:bg-muted rounded border border-border cursor-pointer",
                },
                language === "ar" ? "رفع ملف" : "Upload file",
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  className:
                    "px-3 py-2 text-sm bg-subtle hover:bg-muted rounded border border-border",
                  onClick: async () => {
                    const url = window.prompt(
                      language === "ar" ? "أدخل رابط الـprompt:" : "Enter prompt URL:",
                    );
                    if (!url) return;
                    try {
                      const res = await fetch(url);
                      if (!res.ok) throw new Error(`HTTP ${res.status}`);
                      const text = await res.text();
                      setContent(text);
                    } catch (e) {
                      alert(
                        language === "ar"
                          ? "فشل جلب الـprompt"
                          : "Failed to fetch prompt",
                      );
                    }
                  },
                },
                language === "ar" ? "استيراد من رابط" : "Import from URL",
              ),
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
                React.createElement("option", { value: "quick" }, language === "ar" ? "سريع" : "Quick"),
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
                sseLoading ? (language === "ar" ? "جارٍ التجميع…" : "Compiling…") : (language === "ar" ? "تجميع" : "Compile"),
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
              language === "ar" ? "Prompts المكتبة" : "Library Prompts",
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
                language === "ar" ? "لا توجد prompts" : "No prompts available",
              ),
              React.createElement(
                Button,
                {
                  onClick: () => onNavigate("library"),
                  className: "mt-2",
                },
                language === "ar" ? "عرض المكتبة كاملة" : "View Full Library",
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
                  onClick: () => onNavigate("library"),
                  variant: "ghost",
                  size: "sm",
                },
                language === "ar" ? "عرض المزيد" : "View More Prompts",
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
                onClick: () => onNavigate("refine"),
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
