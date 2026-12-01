/**
 * Phase 6 Rate Limit Banner Component
 * Visual indicator for API rate limits with countdown timer
 */

import React from "react";
import { Badge } from "../common/Badge.js";

import type { RateLimitStatus, RateLimitLevel } from "../../types/rateLimit.js";

export interface RateLimitBannerProps {
  status?: RateLimitStatus;
  className?: string;
  showDetails?: boolean;
}

export const RateLimitBanner: React.FC<RateLimitBannerProps> = ({
  status,
  className = "",
  showDetails = true,
}) => {
  const [countdown, setCountdown] = React.useState<number>(0);
  const countdownInterval = React.useRef<ReturnType<typeof setInterval> | null>(
    null,
  );

  React.useEffect(() => {
    if (!status?.resetAt) {
      setCountdown(0);
      return;
    }

    const updateCountdown = () => {
      const now = Date.now();
      const resetTime = new Date(status.resetAt).getTime();
      const remaining = Math.max(0, Math.ceil((resetTime - now) / 1000));
      setCountdown(remaining);
    };

    updateCountdown();
    countdownInterval.current = setInterval(updateCountdown, 1000);

    return () => {
      if (countdownInterval.current) {
        clearInterval(countdownInterval.current);
      }
    };
  }, [status?.resetAt]);

  const getLevel = (): RateLimitLevel => {
    if (!status) return "normal";
    const usagePercent =
      ((status.limit - status.remaining) / status.limit) * 100;
    if (status.remaining === 0 || status.isLimited) return "limited";
    if (usagePercent >= 90) return "critical";
    if (usagePercent >= 70) return "warning";
    return "normal";
  };

  const level = getLevel();

  const levelConfig = {
    normal: {
      bg: "bg-green-50",
      border: "border-green-200",
      text: "text-green-800",
      icon: "✅",
    },
    warning: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      text: "text-amber-800",
      icon: "⚠️",
    },
    critical: {
      bg: "bg-orange-50",
      border: "border-orange-200",
      text: "text-orange-800",
      icon: "🟡",
    },
    limited: {
      bg: "bg-red-50",
      border: "border-red-200",
      text: "text-red-800",
      icon: "🛑",
    },
  };

  const config = levelConfig[level];

  if (!status || (level === "normal" && !showDetails)) return null;

  const formatTime = (seconds: number): string => {
    if (seconds <= 0) return "Expired";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return React.createElement(
    "div",
    {
      className: [
        "border rounded-lg p-3 mb-4 flex items-center",
        config.bg,
        config.border,
        className,
      ].join(" "),
      role: "status",
      "aria-live": "polite",
    },
    React.createElement(
      "div",
      { className: "flex items-center gap-3" },
      // Icon
      React.createElement("span", { className: "text-2xl" }, config.icon),

      // Main content
      React.createElement(
        "div",
        { className: "flex-1" },
        React.createElement(
          "p",
          { className: ["font-medium text-sm", config.text].join(" ") },
          level === "limited"
            ? "Rate limit reached. Please wait before making more requests."
            : level === "critical"
              ? `Approaching rate limit. ${status.remaining} requests remaining.`
              : level === "warning"
                ? `High usage. ${status.remaining} requests remaining.`
                : "Ready to proceed",
        ),
        showDetails &&
          status &&
          React.createElement(
            "div",
            { className: "text-xs mt-1" },
            level === "limited"
              ? `Resets in: ${formatTime(countdown)}`
              : `Remaining: ${status.remaining} / ${status.limit} | Resets in: ${formatTime(countdown)}`,
          ),
      ),

      // Progress bar
      status &&
        React.createElement(
          "div",
          { className: "w-16 ml-3" },
          React.createElement(
            "div",
            {
              className: "w-full bg-subtle rounded-full h-2",
            },
            React.createElement("div", {
              className: [
                "h-2 rounded-full transition-all",
                level === "limited"
                  ? "bg-red-500"
                  : level === "critical"
                    ? "bg-orange-500"
                    : level === "warning"
                      ? "bg-amber-500"
                      : "bg-green-500",
              ].join(" "),
              style: {
                width: `${Math.min(100, (1 - status.remaining / status.limit) * 100)}%`,
              },
            }),
          ),
        ),
    ),
  );
};

export default RateLimitBanner;
