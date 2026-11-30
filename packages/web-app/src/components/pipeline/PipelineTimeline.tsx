/**
 * Phase 6 Pipeline Timeline Component
 * Real-time visualization of pipeline execution stages
 */

import React from "react";
import { ProgressBar } from "../common/Progress.js";
import { Badge } from "../common/Badge.js";

import type { PipelineStageId } from "../../types/pipeline.js";
import { PIPELINE_STAGES, STAGE_LABELS } from "../../types/pipeline.js";

export interface PipelineTimelineProps {
  stages: {
    id: PipelineStageId;
    name: string;
    started?: boolean;
    completed?: boolean;
    failed?: boolean;
    progress?: number;
    durationMs?: number;
    warnings?: string[];
  }[];
  currentStage?: PipelineStageId;
  totalProgress?: number;
  tokensUsed?: {
    input: number;
    output: number;
  };
  onStageClick?: (stageId: PipelineStageId) => void;
  showTokens?: boolean;
}

export const PipelineTimeline: React.FC<PipelineTimelineProps> = ({
  stages,
  currentStage,
  totalProgress: propTotalProgress,
  tokensUsed,
  onStageClick,
  showTokens = true,
}) => {
  const stageOrder: PipelineStageId[] = [
    PIPELINE_STAGES.INGEST,
    PIPELINE_STAGES.NORMALIZE,
    PIPELINE_STAGES.UNDERSTAND,
    PIPELINE_STAGES.PREMISE_AUDIT,
    PIPELINE_STAGES.GAP_RESOLUTION,
    PIPELINE_STAGES.TARGET_PLANNING,
    PIPELINE_STAGES.COMPILE,
    PIPELINE_STAGES.CRITIQUE,
    PIPELINE_STAGES.REVISE,
    PIPELINE_STAGES.PACKAGE,
  ];

  // Calculate total progress if not provided
  const totalProgress =
    propTotalProgress ??
    calculateTotalProgress(stages, stageOrder, currentStage);

  return React.createElement(
    React.Fragment,
    null,
    // Overall progress bar at top
    React.createElement(
      "div",
      { className: "mb-6" },
      React.createElement(
        "div",
        { className: "flex justify-between items-center mb-2" },
        React.createElement(
          "span",
          { className: "text-sm font-medium text-text" },
          "Pipeline Progress",
        ),
        React.createElement(
          "span",
          { className: "text-sm text-muted" },
          `${Math.round(totalProgress)}%`,
        ),
      ),
      React.createElement(ProgressBar, {
        value: totalProgress,
        height: "md",
        color: currentStage ? "primary" : "success",
        animated: !!currentStage,
      }),
    ),
    // Token usage indicator
    showTokens &&
      tokensUsed &&
      React.createElement(
        "div",
        {
          className:
            "mb-6 p-3 bg-subtle rounded-lg flex items-center justify-between",
        },
        React.createElement(
          "div",
          { className: "flex items-center gap-4 text-sm" },
          React.createElement(
            "span",
            { className: "flex items-center gap-1" },
            React.createElement(
              "span",
              { className: "font-mono" },
              tokensUsed.input.toString().padStart(4, "0"),
            ),
            "⏎ Input tokens",
          ),
          React.createElement(
            "span",
            { className: "flex items-center gap-1" },
            React.createElement(
              "span",
              { className: "font-mono" },
              tokensUsed.output.toString().padStart(4, "0"),
            ),
            "⏎ Output tokens",
          ),
          React.createElement(
            "span",
            { className: "text-muted" },
            `Total: ${(tokensUsed.input + tokensUsed.output).toLocaleString()}`,
          ),
        ),
      ),
    // Stages list (vertical for mobile, horizontal for desktop)
    React.createElement(
      "div",
      { className: "space-y-3" },
      stageOrder.map((stageId) => {
        const stage = stages.find((s) => s.id === stageId);
        const isCurrent = stageId === currentStage;
        const isCompleted = stage?.completed;
        const isFailed = stage?.failed;
        const hasProgress = stage?.progress && stage.progress < 100;

        const getStatusColor = () => {
          if (isFailed) return "bg-red-600";
          if (isCompleted) return "bg-success";
          if (isCurrent) return "bg-primary-600";
          return "bg-subtle";
        };

        const getBadgeVariant = () => {
          if (isFailed) return "danger";
          if (isCompleted) return "success";
          if (isCurrent) return "primary";
          return "gray";
        };

        return React.createElement(
          "div",
          {
            key: stageId,
            className: [
              "flex items-center p-3 border rounded-lg transition-all",
              isCurrent
                ? "border-primary-300 bg-primary-50 ring-1 ring-primary-200"
                : "border-border bg-card",
              onStageClick && "cursor-pointer hover:shadow-md",
            ].join(" "),
          },
          // Stage indicator
          React.createElement(
            "div",
            { className: "flex-shrink-0 mr-3" },
            React.createElement(
              "div",
              {
                className: [
                  "flex items-center justify-center w-10 h-10 rounded-full",
                  getStatusColor(),
                ].join(" "),
              },
              isCompleted
                ? "✓"
                : isFailed
                  ? "✗"
                  : Math.round((stage?.progress || 0) / 10),
            ),
          ),
          // Stage info
          React.createElement(
            "div",
            { className: "flex-1 min-w-0" },
            React.createElement(
              "div",
              { className: "flex items-center justify-between" },
              React.createElement(
                "p",
                {
                  className: [
                    "font-medium text-sm",
                    isCurrent ? "text-primary-600" : "text-text",
                  ].join(" "),
                },
                STAGE_LABELS[stageId] || stageId,
              ),
              React.createElement(
                Badge,
                { variant: getBadgeVariant() },
                isCompleted
                  ? "Complete"
                  : isFailed
                    ? "Failed"
                    : isCurrent
                      ? "Running"
                      : "Pending",
              ),
            ),
            // Duration
            stage?.durationMs &&
              React.createElement(
                "p",
                { className: "text-xs text-muted mt-1" },
                `Duration: ${Math.round(stage.durationMs)}ms`,
              ),
            // Warnings
            stage?.warnings &&
              stage.warnings.length > 0 &&
              React.createElement(
                "div",
                { className: "mt-2 flex flex-wrap gap-1" },
                stage.warnings.map((w, i) =>
                  React.createElement(
                    "span",
                    {
                      key: i,
                      className:
                        "text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded",
                    },
                    w,
                  ),
                ),
              ),
            // Progress bar for current stage
            hasProgress &&
              React.createElement(
                "div",
                { className: "mt-2" },
                React.createElement(ProgressBar, {
                  value: stage.progress || 0,
                  height: "sm",
                  color: "primary",
                  showLabel: false,
                }),
              ),
          ),
        );
      }),
    ),
  );
};

/**
 * Calculate total pipeline progress based on stage completion
 */
function calculateTotalProgress(
  stages: {
    id: PipelineStageId;
    started?: boolean;
    completed?: boolean;
    progress?: number;
  }[],
  stageOrder: PipelineStageId[],
  currentStage?: PipelineStageId,
): number {
  if (!stages || stages.length === 0) return 0;

  let totalProgress = 0;
  const totalStages = stageOrder.length;

  stages.forEach((stage, index) => {
    if (stage.completed) {
      totalProgress += 100 / totalStages;
    } else if (stage.started && stage.progress) {
      totalProgress += (stage.progress / 100) * (100 / totalStages);
    } else if (index === stageOrder.findIndex((s) => s === currentStage)) {
      // Current stage - count it as in-progress
      totalProgress += 50 / totalStages;
    }
  });

  return Math.min(100, totalProgress);
}

export default PipelineTimeline;
