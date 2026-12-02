import React from "react";
import { lintPrompt } from "@prompt-studio/core";

interface Props {
  rendered: string;
}

export const WhatIfPanel: React.FC<Props> = ({ rendered }) => {
  const words = React.useMemo(() => rendered.trim().split(/\s+/).filter(Boolean), [rendered]);
  const [trimWords, setTrimWords] = React.useState(words.length);
  const [maxWords, setMaxWords] = React.useState(300);
  const [maxTokens, setMaxTokens] = React.useState(0);
  const useTokens = maxTokens > 0;

  // Tweak actual prompt content: keep only the first `trimWords` words.
  const content = React.useMemo(
    () => words.slice(0, trimWords).join(" "),
    [words, trimWords],
  );

  const result = React.useMemo(() => {
    return lintPrompt(content, {
      maxWords,
      ...(useTokens ? { maxTokens } : {}),
    });
  }, [content, maxWords, maxTokens, useTokens]);

  return React.createElement(
    "div",
    { className: "mb-6 bg-card p-4 rounded-lg border border-border" },
    React.createElement("h3", { className: "text-lg font-medium text-text mb-3" }, "What-if: budget sliders"),
          React.createElement(
        "div",
        { className: "space-y-3" },
        React.createElement(
          "label",
          { className: "block text-sm text-text" },
          `Content length: ${trimWords} words`,
          React.createElement("input", {
            type: "range",
            min: 0,
            max: words.length,
            step: 1,
            value: trimWords,
            onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
              setTrimWords(Number(e.target.value)),
            className: "w-full",
          }),
        ),
        React.createElement(
          "label",
          { className: "block text-sm text-text" },
          `Max words: ${maxWords}`,
        React.createElement("input", {
          type: "range",
          min: 50,
          max: 1000,
          step: 10,
          value: maxWords,
          onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
            setMaxWords(Number(e.target.value)),
          className: "w-full",
        }),
      ),
      React.createElement(
        "label",
        { className: "block text-sm text-text" },
        `Token budget: ${useTokens ? maxTokens : "off"}`,
        React.createElement("input", {
          type: "range",
          min: 0,
          max: 4000,
          step: 50,
          value: maxTokens,
          onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
            setMaxTokens(Number(e.target.value)),
          className: "w-full",
        }),
      ),
      React.createElement(
        "div",
        { className: "flex items-center gap-3" },
        React.createElement(
          "span",
          { className: "text-2xl font-bold text-text" },
          `${result.score}/100`,
        ),
        React.createElement("span", { className: "text-sm text-muted" }, result.verdict),
        result.readingLevel &&
          React.createElement(
            "span",
            { className: "text-sm text-muted" },
            `reading: ${result.readingLevel.grade} (${result.readingLevel.label})`,
          ),
      ),
    ),
  );
};
