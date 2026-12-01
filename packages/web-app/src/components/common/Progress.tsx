/**
 * Phase 6 Progress Components
 * Progress bar and step indicators
 */

import React from "react";

export interface ProgressBarProps {
  value: number;
  max?: number;
  height?: "xs" | "sm" | "md" | "lg";
  color?: "primary" | "secondary" | "success" | "warning" | "danger" | "info";
  animated?: boolean;
  striped?: boolean;
  showLabel?: boolean;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  height = "md",
  color = "primary",
  animated = true,
  striped = false,
  showLabel = true,
  label,
}) => {
  const percentage = Math.min(100, Math.max(0, (value / max) * 100));

  const heightClasses = {
    xs: "h-1",
    sm: "h-2",
    md: "h-3",
    lg: "h-4",
  };

  const colorClasses = {
    primary: "bg-primary-600",
    secondary: "bg-secondary",
    success: "bg-green-500",
    warning: "bg-amber-500",
    danger: "bg-red-500",
    info: "bg-blue-500",
  };

  const animatedClasses = animated ? "progress-bar-animated" : "";
  const stripedClasses = striped
    ? "bg-gradient-to-r from-border via-border/50 to-border"
    : "";

  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "div",
      { className: "w-full bg-subtle rounded-full overflow-hidden" },
      React.createElement("div", {
        className: [
          colorClasses[color],
          heightClasses[height],
          animatedClasses,
          stripedClasses,
          "transition-all duration-300",
        ].join(" "),
        style: { width: `${percentage}%` },
      }),
    ),
    showLabel &&
      React.createElement(
        "div",
        {
          className:
            "flex justify-between items-center mt-1 text-xs text-muted",
        },
        React.createElement(
          "span",
          null,
          label || `${Math.round(percentage)}%`,
        ),
        React.createElement(
          "span",
          { className: "font-mono" },
          `${Math.round(value)} / ${max}`,
        ),
      ),
  );
};

export interface StepIndicatorProps {
  steps: {
    id: string;
    label: string;
    status: "pending" | "active" | "completed" | "failed";
  }[];
  currentStep?: string;
  direction?: "horizontal" | "vertical";
}

export const StepIndicator: React.FC<StepIndicatorProps> = ({
  steps,
  currentStep,
  direction = "horizontal",
}) => {
  const currentIndex = steps.findIndex(
    (s: { id: string }) => s.id === currentStep,
  );
  const isLast = currentIndex >= steps.length - 1;

  const getStepClass = (step: {
    id: string;
    label: string;
    status: "pending" | "active" | "completed" | "failed";
  }) => {
    const isActive = step.id === currentStep;
    const isCompletedStep = step.status === "completed";
    const isFailed = step.status === "failed";

    if (isFailed) return "bg-red-600";
    if (isActive || step.status === "active") return "bg-primary-600";
    if (isCompletedStep) return "bg-success";
    return "bg-border";
  };

  const getStepLabelClass = (step: {
    id: string;
    label: string;
    status: "pending" | "active" | "completed" | "failed";
  }) => {
    const isActive = step.id === currentStep;
    const isCompletedStep = step.status === "completed";
    const isFailed = step.status === "failed";

    if (isFailed) return "text-red-600";
    if (isActive) return "text-primary-600 font-medium";
    if (isCompletedStep) return "text-success";
    return "text-muted";
  };

  const stepIndicator = (
    step: {
      id: string;
      label: string;
      status: "pending" | "active" | "completed" | "failed";
    },
    index: number,
  ) => {
    const isPast = index < currentIndex;
    const isConnector = index < steps.length - 1;
    const isCompletedStep = step.status === "completed";
    const isFailed = step.status === "failed";

    return React.createElement(
      React.Fragment,
      { key: step.id },
      React.createElement(
        "div",
        { className: "flex items-start gap-3" },
        React.createElement(
          "div",
          { className: "flex-shrink-0" },
          React.createElement(
            "div",
            {
              className: [
                "flex items-center justify-center w-8 h-8 rounded-full",
                getStepClass(step),
              ].join(" "),
            },
            isCompletedStep ? "✓" : isFailed ? "✗" : index + 1,
          ),
        ),
        React.createElement(
          "div",
          { className: "flex-1 min-w-0" },
          React.createElement(
            "p",
            { className: getStepLabelClass(step) },
            step.label,
          ),
          step.status === "active" && isLast
            ? React.createElement(
                "div",
                { className: "mt-2" },
                React.createElement(ProgressBar, {
                  value: 100,
                  height: "sm",
                  color: "primary",
                }),
              )
            : null,
        ),
        isConnector &&
          React.createElement(
            "div",
            { className: "absolute left-4 top-8 bottom-0 w-0.5 bg-border" },
            null,
          ),
      ),
    );
  };

  if (direction === "vertical") {
    return React.createElement(
      "div",
      { className: "space-y-4" },
      steps.map((step, index) => stepIndicator(step, index)),
    );
  }

  // Horizontal layout
  return React.createElement(
    "div",
    { className: "flex items-between justify-between" },
    steps.map((step, index) => {
      const isPast = index < currentIndex;
      const isConnector = index < steps.length - 1;
      const isCompletedStep = step.status === "completed";
      const isFailed = step.status === "failed";

      return React.createElement(
        React.Fragment,
        { key: step.id },
        React.createElement(
          "div",
          { className: "flex items-center text-center flex-1" },
          React.createElement(
            "div",
            {
              className: [
                "mx-auto flex items-center justify-center w-10 h-10 rounded-full",
                getStepClass(step),
              ].join(" "),
            },
            isCompletedStep ? "✓" : isFailed ? "✗" : index + 1,
          ),
          React.createElement(
            "p",
            { className: ["mt-2 text-xs", getStepLabelClass(step)].join(" ") },
            step.label,
          ),
          isConnector &&
            React.createElement(
              "div",
              {
                className: [
                  "h-0.5 flex-1",
                  isPast ? "bg-border" : "bg-subtle",
                ].join(" "),
              },
              null,
            ),
        ),
      );
    }),
  );
};

export default ProgressBar;
