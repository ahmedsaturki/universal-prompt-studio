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
  deleteLibraryItem,
  renameLibraryItem,
  compareLibraryItems,
  exportLibrary,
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
  language: "en" | "ar";
  hasPrompt: boolean;
  refineResult: any;
  refineFeedback: string;
  onFeedbackChange: (value: string) => void;
  onRefine: () => void;
  loading: boolean;
}

export const RefineScreen: React.FC<RefineScreenProps> = ({
  language,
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
        language === "ar" ? "جمّع prompt أولاً لتحسينه." : "Please compile a prompt first to refine it.",
      ),
    );
  }

  return React.createElement(
    "div",
    { className: "p-4" },
    React.createElement(
      "h2",
      { className: "text-xl font-semibold text-text" },
      language === "ar" ? "تحسين Prompt" : "Refine Prompt",
    ),
    refineResult &&
      React.createElement(
        "div",
        { className: "mb-4" },
        React.createElement(
          "h3",
          { className: "text-lg font-medium mb-3" },
          language === "ar" ? "IR محسّن" : "Refined IR",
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
          language === "ar" ? "نتائج المراحل" : "Stage Results",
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
        language === "ar" ? "أدخل ملاحظات لتحسين الـprompt" : "Enter feedback to refine the prompt",
      ),
    React.createElement("textarea", {
      value: refineFeedback,
      onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
        onFeedbackChange(e.target.value),
      className: "w-full p-3 border rounded mb-4 resize-y",
      placeholder: language === "ar" ? "أضف ملاحظات للتحسين..." : "Add feedback for refinement...",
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
        loading ? (language === "ar" ? "جارٍ التحسين..." : "Refining...") : (language === "ar" ? "تحسين Prompt" : "Refine Prompt"),
      ),
  );
};

export interface DecomposeScreenProps {
  language: "en" | "ar";
  decomposeResult: any;
  decomposeContent: string;
  onContentChange: (value: string) => void;
  onDecompose: () => void;
  loading: boolean;
}

export const DecomposeScreen: React.FC<DecomposeScreenProps> = ({
  language,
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
      language === "ar" ? "تفكيك Prompt" : "Decompose Prompt",
    ),
    decomposeResult &&
      React.createElement(
        "div",
        { className: "mb-4" },
        React.createElement(
          "h3",
          { className: "text-lg font-medium mb-3 text-text" },
          language === "ar" ? "خطوات التفكيك" : "Decomposition Steps",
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
          language === "ar" ? "IR مُولَّد" : "Generated IR",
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
        language === "ar" ? "أدخل محتوى الـprompt للتفكيك" : "Enter prompt content to decompose",
      ),
    React.createElement("textarea", {
      value: decomposeContent,
      onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
        onContentChange(e.target.value),
      className: "w-full p-3 border rounded mb-4 resize-y",
      placeholder: language === "ar" ? "أدخل محتوى الـprompt للتفكيك..." : "Enter prompt content to decompose...",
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
        loading ? (language === "ar" ? "جارٍ التفكيك..." : "Decomposing...") : (language === "ar" ? "تفكيك Prompt" : "Decompose Prompt"),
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
    delete: "Delete",
  },
  ar: {
    saved: "الـprompts المحفوظة",
    empty: "لا شيء محفوظ بعد. جمّع prompt واضغط «احفظ في المكتبة».",
    loading: "جارٍ تحميل الـprompts المحفوظة…",
    retry: "أعد المحاولة",
    open: "افتح في الـworkspace",
    noIr: "محفوظ بلا IR — نص فقط",
    delete: "حذف",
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
  const [compareAnchor, setCompareAnchor] = React.useState<string | null>(null);
  const [compareResult, setCompareResult] = React.useState<any>(null);
  const [query, setQuery] = React.useState("");
  const [tagFilter, setTagFilter] = React.useState("");
  const [favorites, setFavorites] = React.useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("ps:favorites") || "[]"));
    } catch {
      return new Set();
    }
  });
  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem("ps:favorites", JSON.stringify(Array.from(next)));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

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
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-medium text-text">{t.saved}</h2>
          <button
            onClick={() => exportLibrary().catch((e) => setError(e instanceof Error ? e.message : String(e)))}
            className="px-3 py-1 text-xs bg-subtle hover:bg-muted rounded"
          >
            {language === "ar" ? "تصدير نسخة احتياطية" : "Export backup"}
          </button>
        </div>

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
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={language === "ar" ? "بحث في المكتبة..." : "Search library..."}
              className="w-full mb-2 p-2 border rounded text-sm bg-card"
              aria-label={language === "ar" ? "بحث" : "Search"}
            />
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="w-full mb-2 p-2 border rounded text-sm bg-card"
              aria-label={language === "ar" ? "تصفية حسب الوسم" : "Filter by tag"}
            >
              <option value="">{language === "ar" ? "كل الأوسام" : "All tags"}</option>
              {Array.from(
                new Set(
                  items.flatMap((it) =>
                    Object.values((it.tags as Record<string, string> | undefined) || {}),
                  ),
                ),
              )
                .filter(Boolean)
                .map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
            </select>
            <ul className="space-y-2">
            {items
              .filter((item) => {
                const q = query.trim().toLowerCase();
                if (q && !((item.name || "").toLowerCase().includes(q) || (item.description || "").toLowerCase().includes(q))) return false;
                if (tagFilter) {
                  const tags = (item.tags as Record<string, string> | undefined) || {};
                  if (!Object.values(tags).some((v) => v === tagFilter)) return false;
                }
                return true;
              })
              .sort((a, b) => (favorites.has(b.id) ? 1 : 0) - (favorites.has(a.id) ? 1 : 0))
              .map((item) => (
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
                <div className="shrink-0 flex flex-wrap gap-2">
                  <button
                    onClick={() => toggleFavorite(item.id)}
                    className="px-2 py-1 text-xs bg-subtle hover:bg-muted rounded"
                    title={language === "ar" ? "تفضيل" : "Favorite"}
                    aria-pressed={favorites.has(item.id)}
                  >
                    {favorites.has(item.id) ? "★" : "☆"}
                  </button>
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
                    className="px-3 py-1 text-xs bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {t.open}
                  </button>
                  <button
                    onClick={async () => {
                      const next = window.prompt("New title", item.name);
                      if (!next || !next.trim()) return;
                      try {
                        await renameLibraryItem(item.id, next.trim());
                        setItems((prev) =>
                          prev.map((x) =>
                            x.id === item.id ? { ...x, name: next.trim() } : x,
                          ),
                        );
                      } catch (e) {
                        setError(e instanceof Error ? e.message : String(e));
                      }
                    }}
                    className="px-3 py-1 text-xs bg-subtle hover:bg-muted rounded"
                  >
                    {language === "ar" ? "إعادة تسمية" : "Rename"}
                  </button>
                  <button
                    onClick={async () => {
                      if (!compareAnchor) {
                        setCompareAnchor(item.id);
                        return;
                      }
                      if (compareAnchor === item.id) {
                        setCompareAnchor(null);
                        return;
                      }
                      try {
                        const res = await compareLibraryItems(compareAnchor, item.id);
                        setCompareResult(res);
                      } catch (e) {
                        setError(e instanceof Error ? e.message : String(e));
                      } finally {
                        setCompareAnchor(null);
                      }
                    }}
                    className="px-3 py-1 text-xs bg-subtle hover:bg-muted rounded"
                  >
                    {compareAnchor === item.id
                      ? language === "ar"
                        ? "إلغاء"
                        : "Cancel"
                      : language === "ar"
                        ? "قارن"
                        : "Compare"}
                  </button>
                  <button
                    onClick={async () => {
                      if (!window.confirm(item.name)) return;
                      try {
                        await deleteLibraryItem(item.id);
                        setItems((prev) =>
                          prev.filter((x) => x.id !== item.id),
                        );
                      } catch (e) {
                        setError(e instanceof Error ? e.message : String(e));
                      }
                    }}
                    className="px-3 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700"
                  >
                    {t.delete}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          </>
        )}
      </section>

      {compareResult && (
        <section className="bg-card p-4 rounded-lg border border-border space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-medium text-text">
              {language === "ar" ? "نتيجة المقارنة" : "Comparison result"}
            </h3>
            <button
              onClick={() => setCompareResult(null)}
              className="text-xs text-muted hover:text-text"
            >
              {language === "ar" ? "إغلاق" : "Close"}
            </button>
          </div>
          <p className="text-sm text-text">
            {language === "ar" ? "Δ Score" : "Score delta"}: {" "}
            {compareResult.diff?.scoreDelta ?? 0}
            {" "}({compareResult.diff?.scoreBefore} →{" "}
            {compareResult.diff?.scoreAfter})
          </p>
          {Array.isArray(compareResult.diff?.addedLines) &&
            compareResult.diff.addedLines.length > 0 && (
              <div>
                <p className="text-xs font-medium text-green-600">
                  {language === "ar" ? "أسطر مضافة" : "Added lines"}
                </p>
                <ul className="text-xs text-muted list-disc pl-4">
                  {compareResult.diff.addedLines.map((l: string, i: number) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
          {Array.isArray(compareResult.diff?.removedLines) &&
            compareResult.diff.removedLines.length > 0 && (
              <div>
                <p className="text-xs font-medium text-red-600">
                  {language === "ar" ? "أسطر محذوفة" : "Removed lines"}
                </p>
                <ul className="text-xs text-muted list-disc pl-4">
                  {compareResult.diff.removedLines.map((l: string, i: number) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
        </section>
      )}

      <TemplateLibrary />
    </div>
  );
};
