/**
 * WorkspaceScreen — the compiled-prompt view.
 *
 * Lives outside `App` on purpose: a component declared inside App gets a new
 * identity on every App render, which remounts the subtree and throws away
 * local state (answers in progress, rendered artifacts, diff). Passing what it
 * needs as props keeps the element type stable.
 */

import React from "react";
import type { PromptDiff, PromptIR } from "@prompt-studio/core";
import { lintPrompt } from "@prompt-studio/core";

import { VerdictBadge } from "../components/common/Badge";
import { StudioPanel } from "../components/studio/StudioPanel";
import { WhatIfPanel } from "../components/common/WhatIfPanel";
import { TemplateVariablesPanel } from "../components/common/TemplateVariablesPanel";
import { useUndoRedo } from "../hooks/useUndoRedo";
import { exportPromptPdf } from "../services/pdfExport";

export interface WorkspaceResult {
  ir?: PromptIR;
  title?: string;
  description?: string;
  verdict?: Parameters<typeof VerdictBadge>[0]["verdict"];
  scores?: Record<string, number>;
  prompt?: string;
}

export interface WorkspaceScreenProps {
  result: WorkspaceResult | null;
  error: string | null;
  loading: boolean;
  setLoading: (v: boolean) => void;
  setError: (v: string | null) => void;
  onBack: () => void;
  onIrChange?: (ir: PromptIR) => void;
  diff?: PromptDiff | null;
  language: "en" | "ar";
  onBackToCapture: () => void;
  onRefine: () => void;
  onDecompose: () => void;
  onExport: () => void;
  onTestBench?: () => void;
}

export const WorkspaceScreen: React.FC<WorkspaceScreenProps> = ({
  result,
  error,
  loading,
  onBack,
  onIrChange,
  diff,
  language,
  onBackToCapture,
  onRefine,
  onDecompose,
  onExport,
  onTestBench,
}) => {
  const dir = language === "ar" ? "rtl" : "ltr";

  const irUndo = useUndoRedo<PromptIR | null>(result?.ir ?? null);
  const editingIr = irUndo.value;

  const lastIrIdRef = React.useRef<string | null>(result?.ir?.id ?? null);
  React.useEffect(() => {
    const newId = result?.ir?.id ?? null;
    if (newId && newId !== lastIrIdRef.current) {
      lastIrIdRef.current = newId;
      if (result?.ir) irUndo.reset(result.ir);
    }
  }, [result?.ir]);

  if (!result?.ir) {
    return React.createElement(
      "div",
      { className: "p-4", dir },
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
          onClick: onBackToCapture,
          className:
            "mt-4 px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700",
        },
        "Back to Capture",
      ),
    );
  }

  return React.createElement(
    "div",
    { className: "p-4", dir },
    React.createElement(
      "header",
      { className: "flex justify-between items-center mb-6" },
      React.createElement(
        "h1",
        { className: "text-2xl font-bold text-text" },
        result.title || "Compiled Prompt",
      ),
      React.createElement(
        "div",
        { className: "flex items-center gap-2" },
        React.createElement(
          "button",
          {
            onClick: irUndo.undo,
            disabled: !irUndo.canUndo,
            className: "px-3 py-1 text-sm bg-subtle hover:bg-muted rounded disabled:opacity-40",
          },
          "Undo",
        ),
        React.createElement(
          "button",
          {
            onClick: irUndo.redo,
            disabled: !irUndo.canRedo,
            className: "px-3 py-1 text-sm bg-subtle hover:bg-muted rounded disabled:opacity-40",
          },
          "Redo",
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
          result.prompt || result.ir.rendered || "(no prompt rendered)",
        ),
      ),
    ),

    // What-if budget sliders
    React.createElement(WhatIfPanel, {
      rendered: result.prompt || (editingIr ?? result.ir).rendered || "",
    }),

    React.createElement(TemplateVariablesPanel, {
      prompt: result.prompt || (editingIr ?? result.ir).rendered || "",
    }),

    // Structural lint, blocking questions, and harness export
    React.createElement(StudioPanel, {
      ir: editingIr ?? result.ir,
      onIrChange: (ir: PromptIR) => {
        irUndo.set(ir);
        onIrChange?.(ir);
      },
      diff: diff ?? null,
      language,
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
          onClick: onRefine,
          disabled: loading,
          className:
            "px-4 py-2 bg-secondary-600 text-white rounded hover:bg-secondary-700 disabled:opacity-50",
        },
        "Refine",
      ),
      React.createElement(
        "button",
        {
          onClick: onDecompose,
          disabled: loading,
          className:
            "px-4 py-2 bg-accent-600 text-white rounded hover:bg-accent-700 disabled:opacity-50",
        },
        "Decompose",
      ),
      onTestBench &&
        React.createElement(
          "button",
          {
            onClick: onTestBench,
            disabled: loading,
            className:
              "px-4 py-2 bg-subtle text-text border border-border rounded hover:bg-card disabled:opacity-50",
          },
          "Test Bench",
        ),
      React.createElement(
        "button",
        {
          onClick: onExport,
          disabled: loading,
          className:
            "px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50",
        },
        "Export",
      ),
      React.createElement(
        "button",
        {
          onClick: () =>
            exportPromptPdf({
              title: result.title,
              prompt: result.prompt || result.ir?.rendered || "",
              verdict: result.verdict,
              readingLevel: lintPrompt(result.prompt || result.ir?.rendered || "").readingLevel?.label,
            }),
          disabled: loading,
          className:
            "px-4 py-2 bg-subtle text-text border border-border rounded hover:bg-card disabled:opacity-50",
        },
        "Export PDF",
      ),
    ),
  );
};

export default WorkspaceScreen;
