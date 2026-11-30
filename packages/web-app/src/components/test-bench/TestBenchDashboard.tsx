/**
 * Phase 6 Test Bench Dashboard Component
 * Complete test bench interface with results visualization
 */

import React from "react";
import { Card } from "../common/Card.js";
import { Button } from "../common/Button.js";
import { Badge, VerdictBadge } from "../common/Badge.js";
import { ProgressBar } from "../common/Progress.js";

import type {
  TestBench,
  TestBenchmarkSession,
  TestVariant,
  TestResult,
  TestBenchMetrics,
} from "../../types/testBench.js";

export interface TestBenchDashboardProps {
  testBench?: TestBench | TestBenchmarkSession;
  onRunTests?: () => void;
  onDelete?: () => void;
  showRunButton?: boolean;
}

export const TestBenchDashboard: React.FC<TestBenchDashboardProps> = ({
  testBench,
  onRunTests,
  onDelete,
  showRunButton = true,
}) => {
  const [activeTab, setActiveTab] = React.useState<
    "overview" | "variants" | "results" | "metrics"
  >("overview");
  const [expandedResult, setExpandedResult] = React.useState<string | null>(
    null,
  );

  if (!testBench) {
    return React.createElement(
      "div",
      { className: "space-y-4" },
      React.createElement(
        Card,
        {
          title: "Test Bench Not Found",
          padding: "lg",
        },
        React.createElement(
          "p",
          { className: "text-muted" },
          "Create a test bench first to view results.",
        ),
        React.createElement(
          Button,
          {
            onClick: () => {
              /* Navigate to create */
            },
            className: "mt-4",
          },
          "Create Test Bench",
        ),
      ),
    );
  }

  const calculateMetrics = (): TestBenchMetrics => {
    const results = testBench.results || [];
    const completed = results.filter((r) => r.status === "completed");
    const passed = completed.filter((r) => r.verdict === "pass");
    const failed = completed.filter((r) => r.verdict === "fail");

    const totalTokens = results.reduce(
      (sum, r) => sum + (r.tokens?.total || 0),
      0,
    );
    const totalDuration = results.reduce(
      (sum, r) => sum + (r.durationMs || 0),
      0,
    );
    const avgScore =
      completed.length > 0
        ? completed.reduce((sum, r) => sum + (r.score || 0), 0) /
          completed.length
        : 0;

    return {
      passRate: results.length > 0 ? (passed.length / results.length) * 100 : 0,
      avgScore,
      totalTests: results.length,
      passedTests: passed.length,
      failedTests: failed.length,
      skippedTests: results.filter((r) => r.status === "skipped").length,
      totalDurationMs: totalDuration,
      avgTestDurationMs:
        results.length > 0 ? totalDuration / results.length : 0,
      tokens: { totalInput: 0, totalOutput: 0, total: totalTokens },
      dimensionScores: {},
    };
  };

  const metrics = calculateMetrics();

  // Render overview tab
  const renderOverview = () => {
    const resultsCount = testBench.results?.length || 0;
    const variantsCount = testBench.variants?.length || 0;

    return React.createElement(
      "div",
      { className: "space-y-6" },
      React.createElement(
        Card,
        { title: "Overview", padding: "lg" },
        React.createElement(
          "div",
          { className: "grid grid-cols-1 md:grid-cols-4 gap-6" },
          React.createElement(
            "div",
            { className: "text-center" },
            React.createElement(
              "p",
              { className: "text-2xl font-bold text-text" },
              variantsCount,
            ),
            React.createElement(
              "p",
              { className: "text-xs text-muted" },
              "Variants",
            ),
          ),
          React.createElement(
            "div",
            { className: "text-center" },
            React.createElement(
              "p",
              { className: "text-2xl font-bold text-text" },
              resultsCount,
            ),
            React.createElement(
              "p",
              { className: "text-xs text-muted" },
              "Results",
            ),
          ),
          React.createElement(
            "div",
            { className: "text-center" },
            React.createElement(
              "p",
              { className: "text-2xl font-bold text-success" },
              metrics.passRate.toFixed(1) + "%",
            ),
            React.createElement(
              "p",
              { className: "text-xs text-muted" },
              "Pass Rate",
            ),
          ),
          React.createElement(
            "div",
            { className: "text-center" },
            React.createElement(
              "p",
              { className: "text-2xl font-bold text-text" },
              metrics.avgScore.toFixed(1) + "/5",
            ),
            React.createElement(
              "p",
              { className: "text-xs text-muted" },
              "Avg Score",
            ),
          ),
        ),
      ),
      React.createElement(
        Card,
        { title: "Current Status", padding: "lg" },
        React.createElement(
          "div",
          { className: "flex items-center gap-4" },
          React.createElement(
            "div",
            { className: "flex-1" },
            testBench.status === "running"
              ? React.createElement(
                  "div",
                  null,
                  React.createElement(
                    "div",
                    { className: "flex items-center gap-2 mb-2" },
                    React.createElement(
                      Badge,
                      { variant: "primary" },
                      "Running",
                    ),
                    React.createElement(
                      "span",
                      { className: "text-sm text-muted" },
                      `Progress: ${metrics.passRate.toFixed(1)}%`,
                    ),
                  ),
                  React.createElement(ProgressBar, {
                    value: resultsCount,
                    max: variantsCount || 1,
                    showLabel: true,
                  }),
                )
              : testBench.status === "completed"
                ? React.createElement(
                    "div",
                    { className: "flex items-center gap-3" },
                    React.createElement(
                      Badge,
                      { variant: "success" },
                      "Completed",
                    ),
                    React.createElement(
                      "span",
                      { className: "text-sm text-muted" },
                      `Completed: ${new Date(testBench.completedAt || testBench.createdAt).toLocaleString()}`,
                    ),
                  )
                : React.createElement(
                    "div",
                    { className: "flex items-center gap-3" },
                    React.createElement(Badge, { variant: "gray" }, "Idle"),
                    React.createElement(
                      "span",
                      { className: "text-sm text-muted" },
                      `Created: ${new Date(testBench.createdAt).toLocaleString()}`,
                    ),
                  ),
          ),
          showRunButton &&
            React.createElement(
              Button,
              {
                variant: testBench.status === "idle" ? "primary" : "secondary",
                onClick: onRunTests,
                type: "button",
              },
              testBench.status === "idle" ? "Run Tests" : "Re-run Tests",
            ),
        ),
      ),
    );
  };

  // Render variants tab
  const renderVariants = () => {
    const variants = testBench.variants || [];
    if (variants.length === 0) {
      return React.createElement(
        "div",
        { className: "text-center py-12" },
        React.createElement(
          "p",
          { className: "text-muted" },
          "No variants defined",
        ),
        React.createElement(
          "p",
          { className: "text-sm text-muted mt-2" },
          "Add variants to test different prompts",
        ),
      );
    }
    return React.createElement(
      "div",
      { className: "space-y-4" },
      React.createElement(
        "div",
        { className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" },
        variants.map((variant) =>
          React.createElement(
            Card,
            { key: variant.id, padding: "md" },
            React.createElement(
              "div",
              { className: "space-y-2" },
              React.createElement(
                "div",
                { className: "flex items-start justify-between" },
                React.createElement(
                  "span",
                  { className: "text-xs font-mono text-muted" },
                  variant.id.slice(0, 8),
                ),
                variant.tags &&
                  Object.keys(variant.tags).length > 0 &&
                  React.createElement(
                    "div",
                    { className: "flex gap-1 mt-2 flex-wrap" },
                    Object.entries(variant.tags).flatMap(([key, value]) => {
                      const tags = Array.isArray(value) ? value : [value];
                      return tags.map((tag: string) =>
                        React.createElement(
                          Badge,
                          { key: tag, variant: "gray" },
                          tag,
                        ),
                      );
                    }),
                  ),
              ),
              React.createElement(
                "p",
                { className: "text-sm text-text line-clamp-2" },
                variant.input,
              ),
            ),
          ),
        ),
      ),
    );
  };

  // Render results tab
  const renderResults = () => {
    const results = testBench.results || [];
    if (results.length === 0) {
      return React.createElement(
        "div",
        { className: "text-center py-12" },
        React.createElement("p", { className: "text-muted" }, "No results yet"),
        React.createElement(
          "p",
          { className: "text-sm text-muted mt-2" },
          "Run tests to see results",
        ),
        React.createElement(
          Button,
          {
            onClick: onRunTests,
            className: "mt-4",
            type: "button",
          },
          "Run Tests",
        ),
      );
    }

    const resultElements = results.map((result) => {
      const isExpanded = result.id === expandedResult;
      return React.createElement(
        Card,
        {
          key: result.id,
          padding: isExpanded ? "lg" : "md",
          className: "cursor-pointer hover:shadow-md",
        },
        React.createElement(
          "div",
          { className: "flex items-start justify-between" },
          React.createElement(
            "div",
            { className: "flex-1" },
            React.createElement(
              "div",
              { className: "flex items-center gap-3 mb-2" },
              React.createElement(VerdictBadge, {
                verdict: result.verdict || "pending",
              }),
              React.createElement(
                "span",
                { className: "text-xs text-muted" },
                `Status: ${result.status}`,
              ),
              result.durationMs &&
                React.createElement(
                  "span",
                  { className: "text-xs text-muted" },
                  `Duration: ${Math.round(result.durationMs)}ms`,
                ),
            ),
            result.score !== undefined &&
              React.createElement(
                "div",
                { className: "flex items-center gap-2 mb-2" },
                React.createElement(
                  "p",
                  { className: "text-sm font-medium text-text" },
                  `Score: ${result.score.toFixed(1)}/5`,
                ),
                React.createElement(ProgressBar, {
                  value: result.score,
                  max: 5,
                  height: "sm",
                  showLabel: false,
                }),
              ),
          ),
          isExpanded &&
            React.createElement(
              "div",
              { className: "mt-4 pt-4 border-t border-border" },
              React.createElement(
                "h4",
                { className: "text-sm font-medium text-text mb-2" },
                "Result Details",
              ),
              result.output &&
                React.createElement(
                  "pre",
                  {
                    className:
                      "bg-muted p-3 rounded-md text-xs overflow-x-auto",
                  },
                  result.output,
                ),
            ),
          React.createElement(
            "button",
            {
              onClick: (e: React.MouseEvent) => {
                e.stopPropagation();
                setExpandedResult(
                  result.id === expandedResult ? null : result.id,
                );
              },
              type: "button",
              className: "text-xs text-muted hover:text-text",
            },
            isExpanded ? "Collapse" : "Expand",
          ),
        ),
      );
    });

    return React.createElement(
      "div",
      { className: "space-y-3" },
      resultElements,
    );
  };

  // Render metrics tab
  const renderMetrics = () => {
    return React.createElement(
      "div",
      { className: "space-y-6" },
      React.createElement(
        Card,
        { title: "Performance Metrics", padding: "lg" },
        React.createElement(
          "div",
          { className: "grid grid-cols-1 md:grid-cols-3 gap-6" },
          React.createElement(
            "div",
            { className: "text-center" },
            React.createElement(
              "p",
              { className: "text-3xl font-bold text-text" },
              metrics.passRate.toFixed(1) + "%",
            ),
            React.createElement(
              "p",
              { className: "text-sm text-muted" },
              "Pass Rate",
            ),
          ),
          React.createElement(
            "div",
            { className: "text-center" },
            React.createElement(
              "p",
              { className: "text-3xl font-bold text-text" },
              metrics.totalTests,
            ),
            React.createElement(
              "p",
              { className: "text-sm text-muted" },
              "Total Tests",
            ),
          ),
          React.createElement(
            "div",
            { className: "text-center" },
            React.createElement(
              "p",
              { className: "text-3xl font-bold text-text" },
              metrics.avgScore.toFixed(1) + "/5",
            ),
            React.createElement(
              "p",
              { className: "text-sm text-muted" },
              "Average Score",
            ),
          ),
        ),
      ),
      React.createElement(
        Card,
        { title: "Timing Analysis", padding: "lg" },
        React.createElement(
          "div",
          { className: "space-y-4" },
          React.createElement(
            "div",
            { className: "flex justify-between items-center" },
            React.createElement(
              "p",
              { className: "text-sm text-muted" },
              "Average Test Duration",
            ),
            React.createElement(
              "p",
              { className: "font-mono text-lg" },
              `${Math.round(metrics.avgTestDurationMs)}ms`,
            ),
          ),
          React.createElement(ProgressBar, {
            value: Math.min(100, metrics.avgTestDurationMs / 100),
            max: 100,
            showLabel: false,
          }),
          React.createElement(
            "div",
            { className: "flex justify-between text-sm text-muted" },
            React.createElement("span", null, "< 100ms"),
            React.createElement("span", null, "> 5000ms"),
          ),
          React.createElement(
            "p",
            { className: "text-xs text-muted mt-2" },
            `Total test duration: ${(metrics.totalDurationMs / 1000).toFixed(2)}s (${(metrics.totalDurationMs / (metrics.totalTests || 1) / 1000).toFixed(3)}s per test)`,
          ),
        ),
      ),
      React.createElement(
        Card,
        { title: "Token Usage", padding: "lg" },
        React.createElement(
          "div",
          { className: "space-y-4" },
          React.createElement(
            "div",
            { className: "grid grid-cols-3 gap-4 text-center" },
            React.createElement(
              "div",
              null,
              React.createElement(
                "p",
                { className: "text-xl font-semibold text-primary-600" },
                metrics.tokens.total.toLocaleString(),
              ),
              React.createElement(
                "p",
                { className: "text-xs text-muted" },
                "Total Tokens",
              ),
            ),
            React.createElement(
              "div",
              null,
              React.createElement(
                "p",
                { className: "text-xl font-semibold text-secondary-600" },
                (metrics.tokens.total / (metrics.totalTests || 1)).toFixed(0) +
                  " avg",
              ),
              React.createElement(
                "p",
                { className: "text-xs text-muted" },
                "Avg/Test",
              ),
            ),
          ),
          React.createElement(
            "div",
            { className: "mt-4 h-2 bg-subtle rounded-full overflow-hidden" },
            React.createElement("div", {
              className: "h-full bg-primary-600",
              style: {
                width: `${Math.min(100, metrics.tokens.total / 10000)}%`,
              },
            }),
          ),
        ),
      ),
    );
  };

  // Current active tab content
  const currentTabContent =
    activeTab === "overview"
      ? renderOverview()
      : activeTab === "variants"
        ? renderVariants()
        : activeTab === "results"
          ? renderResults()
          : renderMetrics();

  return React.createElement(
    "div",
    { className: "space-y-6" },
    // Header with stats
    React.createElement(
      "div",
      { className: "flex items-center justify-between mb-6" },
      React.createElement(
        "div",
        null,
        React.createElement(
          "h3",
          { className: "text-2xl font-bold text-text" },
          testBench.name,
        ),
        React.createElement(
          "p",
          { className: "text-muted mt-1" },
          `Created: ${new Date(testBench.createdAt).toLocaleDateString()}`,
        ),
      ),
      React.createElement(
        "div",
        { className: "flex items-center gap-3" },
        React.createElement(
          Badge,
          { variant: "gray" },
          testBench.status.toUpperCase(),
        ),
        React.createElement(
          Button,
          {
            variant: "secondary",
            size: "sm",
            onClick: onDelete,
            type: "button",
          },
          "Delete",
        ),
      ),
    ),
    // Tabs
    React.createElement(
      "div",
      { className: "border-b border-subtle mb-6" },
      React.createElement(
        "nav",
        { className: "-mb-px flex space-x-8" },
        (["overview", "variants", "results", "metrics"] as const).map((tab) =>
          React.createElement(
            "button",
            {
              key: tab,
              onClick: () => setActiveTab(tab),
              type: "button",
              className: [
                "py-2 px-1 border-b-2 font-medium text-sm",
                activeTab === tab
                  ? "border-primary-500 text-primary-600"
                  : "border-transparent text-muted hover:text-text hover:border-border",
              ].join(" "),
            },
            tab.charAt(0).toUpperCase() + tab.slice(1),
          ),
        ),
      ),
    ),
    // Tab content
    currentTabContent,
  );
};

export default TestBenchDashboard;
