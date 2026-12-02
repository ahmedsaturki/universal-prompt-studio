/**
 * Screens that used to be declared inside `App`.
 *
 * A component declared inside App gets a new identity on every App render, so
 * React unmounts and remounts its subtree and local state disappears. These
 * live at module scope and receive everything they need as props.
 */

import React from "react";

import { TestBenchDashboard } from "../components/test-bench/TestBenchDashboard";
import TemplateLibrary from "../components/templates/TemplateLibrary";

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

export const LibraryScreen: React.FC<{ language: "en" | "ar" }> = ({
  language,
}) =>
  React.createElement(
    "div",
    {
      className: "min-h-screen bg-subtle p-4",
      dir: language === "ar" ? "rtl" : "ltr",
    },
    React.createElement(TemplateLibrary),
  );
