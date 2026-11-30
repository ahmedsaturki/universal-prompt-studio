/**
 * Phase 6 Badge Component
 * Status and label badges with variants
 */

import React from "react";

export interface BadgeProps {
  variant?:
    | "primary"
    | "secondary"
    | "success"
    | "warning"
    | "danger"
    | "info"
    | "gray";
  size?: "xs" | "sm" | "md" | "lg";
  rounded?: boolean;
  children?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = "primary",
  size = "sm",
  rounded = true,
  children,
}) => {
  const variantClasses = {
    primary: "bg-primary-100 text-primary-800",
    secondary: "bg-secondary-100 text-secondary-800",
    success: "bg-green-100 text-green-800",
    warning: "bg-amber-100 text-amber-800",
    danger: "bg-red-100 text-red-800",
    info: "bg-blue-100 text-blue-800",
    gray: "bg-gray-100 text-gray-800",
  };

  const sizeClasses = {
    xs: "px-1.5 py-0.5 text-xs",
    sm: "px-2 py-0.5 text-xs",
    md: "px-2.5 py-1 text-sm",
    lg: "px-3 py-1.5 text-sm font-medium",
  };

  const roundedClass = rounded ? "rounded-full" : "rounded";

  return React.createElement(
    "span",
    {
      className: [
        "inline-flex items-center justify-center font-medium",
        variantClasses[variant],
        sizeClasses[size],
        roundedClass,
        "transition-colors",
      ].join(" "),
    },
    children,
  );
};

export const VerdictBadge: React.FC<{
  verdict: "pass" | "revise" | "fail" | "pending";
}> = ({ verdict }) => {
  const config = {
    pass: { variant: "success" as const, label: "Pass" },
    revise: { variant: "warning" as const, label: "Revise" },
    fail: { variant: "danger" as const, label: "Fail" },
    pending: { variant: "gray" as const, label: "Pending" },
  };

  return React.createElement(
    Badge,
    { variant: config[verdict].variant },
    config[verdict].label,
  );
};

export default Badge;
