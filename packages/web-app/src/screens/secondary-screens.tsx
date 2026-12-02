/**
 * Screens that used to be declared inside `App`.
 *
 * A component declared inside App gets a new identity on every App render, so
 * React unmounts and remounts its subtree and local state disappears. These
 * live at module scope and receive everything they need as props.
 */

import React from "react";
import type { PromptIR } from "@prompt-studio/core";

import { TestBenchDashboard } from "../components/test-bench/TestBenchDashboard";
import TemplateLibrary from "../components/templates/TemplateLibrary";
import {
  getLibraryItems,
  type LibraryItem,
} from "../services/templateService";

export interface SavedPrompt {
  ir: PromptIR;
  name: string;
  description?: string;
}

export const TestBenchScreen: React.FC<{
  testBench: any;
  onRunTests: () => void;
  onDelete: () => void;
  showRunButton: boolean;
}> = ({ testBench, onRunTests, onDelete, showRunButton }) =>
  React.createElement(
    "div",
    { className: "p-4" },
    React.createElement(TestBenchDashboard, {
      testBench,
      onRunTests,
      onDelete,
      showRunButton,
    }),
  );

export interface RefineScreenProps {
  hasPrompt: boolean;
  refineResult: any;
  refineFeedback: string;
  onFeedbackChange: (value: string) => void;
  onRefine: () => void;
  loading: boolean;
}

export const RefineScreen: React.FC<RefineScreenProps> = ({
  hasPrompt,
  refineResult,
  refineFeedback,
  onFeedbackChange,
  onRefine,
  loading,
}) => {
  if (!hasPrompt) {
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
        onFeedbackChange(e.target.value),
      className: "w-full p-3 border rounded mb-4 resize-y",
      placeholder: "Add feedback for refinement...",
      disabled: loading,
      rows: 3,
    }),
    !loading &&
      React.createElement(
        "button",
        {
          onClick: onRefine,
          disabled: !refineFeedback.trim() || loading,
          className:
            "px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed",
        },
        loading ? "Refining..." : "Refine Prompt",
      ),
  );
};

export interface DecomposeScreenProps {
  decomposeResult: any;
  decomposeContent: string;
  onContentChange: (value: string) => void;
  onDecompose: () => void;
  loading: boolean;
}

export const DecomposeScreen: React.FC<DecomposeScreenProps> = ({
  decomposeResult,
  decomposeContent,
  onContentChange,
  onDecompose,
  loading,
}) =>
  React.createElement(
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
        onContentChange(e.target.value),
      className: "w-full p-3 border rounded mb-4 resize-y",
      placeholder: "Enter prompt content to decompose...",
      disabled: loading,
      rows: 5,
    }),
    !loading &&
      React.createElement(
        "button",
        {
          onClick: onDecompose,
          disabled: !decomposeContent.trim() || loading,
          className:
            "px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed",
        },
        loading ? "Decomposing..." : "Decompose Prompt",
      ),
  );

const LIBRARY_COPY = {
  en: {
    saved: "Saved prompts",
    empty: "Nothing saved yet. Compile a prompt and press “Save to library”.",
    loading: "Loading saved prompts…",
    retry: "Retry",
    open: "Open in workspace",
    noIr: "Saved without its IR — text only",
  },
  ar: {
    saved: "الـprompts المحفوظة",
    empty: "لا شيء محفوظ بعد. جمّع prompt واضغط «احفظ في المكتبة».",
    loading: "جارٍ تحميل الـprompts المحفوظة…",
    retry: "أعد المحاولة",
    open: "افتح في الـworkspace",
    noIr: "محفوظ بلا IR — نص فقط",
  },
} as const;

export interface LibraryScreenProps {
  language: "en" | "ar";
  /** Reopens a saved prompt in the workspace with its IR. */
  onOpenPrompt: (prompt: SavedPrompt) => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({
  language,
  onOpenPrompt,
}) => {
  const t = LIBRARY_COPY[language];
  const [items, setItems] = React.useState<LibraryItem[]>([]);
  const [state, setState] = React.useState<
    "loading" | "ready" | "error"
  >("loading");
  const [error, setError] = React.useState<string | null>(null);
  const [reload, setReload] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setState("loading");
    setError(null);
    getLibraryItems()
      .then((data) => {
        if (cancelled) return;
        setItems(data.items);
        setState("ready");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  return (
    <div
      className="min-h-screen bg-subtle p-4 space-y-4"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <section
        className="bg-card p-4 rounded-lg border border-border"
        aria-label={t.saved}
        aria-busy={state === "loading"}
      >
        <h2 className="text-lg font-medium text-text mb-3">{t.saved}</h2>

        {state === "loading" && (
          <p className="text-sm text-muted" role="status">
            {t.loading}
          </p>
        )}

        {state === "error" && (
          <div role="alert" className="space-y-2">
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            <button
              onClick={() => setReload((n) => n + 1)}
              className="px-3 py-1 text-sm bg-subtle hover:bg-muted rounded"
            >
              {t.retry}
            </button>
          </div>
        )}

        {state === "ready" && items.length === 0 && (
          <p className="text-sm text-muted">{t.empty}</p>
        )}

        {state === "ready" && items.length > 0 && (
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 bg-subtle p-3 rounded border border-border"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text break-words">
                    {item.name}
                  </p>
                  <p className="text-xs text-muted">{item.description}</p>
                  {!item.ir && (
                    <p className="text-xs text-muted">{t.noIr}</p>
                  )}
                </div>
                <button
                  onClick={() => {
                    if (!item.ir) return;
                    onOpenPrompt({
                      ir: item.ir,
                      name: item.name,
                      description: item.description,
                    });
                  }}
                  disabled={!item.ir}
                  title={item.ir ? undefined : t.noIr}
                  className="shrink-0 px-3 py-1 text-xs bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t.open}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <TemplateLibrary />
    </div>
  );
};
