/**
 * Phase 6 Card Component
 * Reusable card component for displaying content
 */

import React from "react";

export interface CardProps {
  title?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  padding?: "none" | "sm" | "md" | "lg" | "xl";
  variant?: "default" | "outlined" | "elevated" | "ghost";
  footer?: React.ReactNode;
  header?: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  title,
  icon,
  children,
  className = "",
  padding = "md",
  variant = "default",
  footer,
  header,
}) => {
  const paddingClasses = {
    none: "",
    sm: "p-3",
    md: "p-4",
    lg: "p-6",
    xl: "p-8",
  };

  const variantClasses = {
    default: "bg-card border border-border",
    outlined: "bg-card border-2 border-border",
    elevated: "bg-card border border-border shadow-md",
    ghost: "bg-transparent border border-transparent",
  };

  const hasHeader = header || title || icon;

  return React.createElement(
    "div",
    {
      className: [
        "rounded-lg",
        variantClasses[variant],
        paddingClasses[padding],
        className,
      ]
        .filter(Boolean)
        .join(" "),
    },
    hasHeader
      ? React.createElement(
          "div",
          { className: "flex items-start mb-4" },
          icon &&
            React.createElement(
              "div",
              { className: "flex-shrink-0 mr-3" },
              icon,
            ),
          title &&
            React.createElement(
              "h3",
              { className: "text-lg font-semibold text-text" },
              title,
            ),
        )
      : null,
    header,
    children,
    footer &&
      React.createElement(
        "div",
        { className: "mt-4 pt-4 border-t border-border" },
        footer,
      ),
  );
};

export default Card;
