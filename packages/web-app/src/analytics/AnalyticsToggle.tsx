/**
 * Analytics Toggle Component - Phase 9.7
 * Toggle for enabling/disabling anonymous analytics tracking
 */

import React from "react";
import { useAnalytics } from "../analytics";

interface AnalyticsToggleProps {
  /** Whether to show as a button or menu item */
  variant?: "button" | "menu-item";
  /** Additional CSS classes */
  className?: string;
}

export const AnalyticsToggle: React.FC<AnalyticsToggleProps> = ({
  variant = "button",
  className = "",
}) => {
  const { track, optOut, optIn, isEnabled } = useAnalytics();
  const [isOptedOut, setIsOptedOut] = React.useState(false);

  React.useEffect(() => {
    // Check initial opt-out state
    setIsOptedOut(localStorage.getItem("analytics-opt-out") === "true");
  }, []);

  const handleToggle = async () => {
    if (isOptedOut) {
      optIn();
      await track("analytics_toggled", { from: "opt-out", to: "opt-in" });
    } else {
      optOut();
      await track("analytics_toggled", { from: "opt-in", to: "opt-out" });
    }
    setIsOptedOut(!isOptedOut);
  };

  if (variant === "menu-item") {
    return React.createElement(
      "div",
      {
        className:
          "flex items-center gap-2 py-2 px-3 hover:bg-subtle/80 rounded-md transition-colors cursor-pointer",
      },
      React.createElement(
        "span",
        { className: "flex-shrink-0" },
        React.createElement(
          "svg",
          {
            className: "w-4 h-4",
            fill: "none",
            stroke: "currentColor",
            viewBox: "0 0 24 24",
            "aria-hidden": "true",
          },
          React.createElement("path", { d: "M12 8v8m-4-4h8" }),
        ),
      ),
      React.createElement("span", { className: "text-sm" }, "Analytics"),
      React.createElement(
        "span",
        { className: "ml-auto text-xs" },
        isOptedOut ? "Off" : "On",
      ),
      React.createElement(
        "span",
        { className: "ml-1 text-xs opacity-50" },
        isOptedOut ? "PII-free" : "PII-free",
      ),
    );
  }

  // Button variant (for header)
  return React.createElement(
    "button",
    {
      className: `btn-help p-2 rounded-md hover:bg-subtle/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 ${className}`,
      onClick: handleToggle,
      "aria-label": isOptedOut ? "Enable analytics" : "Disable analytics",
      title: isOptedOut
        ? "Enable anonymous analytics"
        : "Disable anonymous analytics",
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
      isOptedOut
        ? React.createElement("path", { d: "M12 8v8m-4-4h8" })
        : React.createElement("path", { d: "M12 8v8m-4-4h8M8 12h8M16 12h4" }),
    ),
  );
};
