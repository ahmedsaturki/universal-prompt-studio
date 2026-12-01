/**
 * Phase 6 Button Component
 * Accessible, theme-aware button with loading states
 */

import React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "link";
  size?: "xs" | "sm" | "md" | "lg";
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  children,
  className = "",
  ...props
}) => {
  const baseClasses =
    "inline-flex items-center justify-center rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

  const variantClasses = {
    primary:
      "bg-primary-600 text-white hover:bg-primary-700 focus-visible:ring-primary-500",
    secondary:
      "bg-secondary text-secondary-900 hover:bg-secondary-100 focus-visible:ring-secondary-500",
    outline:
      "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 focus-visible:ring-primary-500",
    ghost: "text-gray-700 hover:bg-gray-100 focus-visible:ring-gray-500",
    danger: "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500",
    link: "text-primary-600 underline-offset-4 hover:underline focus-visible:ring-primary-500",
  };

  const sizeClasses = {
    xs: "px-2.5 py-1.5 text-xs",
    sm: "px-3 py-2 text-sm",
    md: "px-4 py-2 text-sm",
    lg: "px-5 py-3 text-base font-semibold",
  };

  return React.createElement(
    "button",
    {
      type: "button",
      className: [
        baseClasses,
        variantClasses[variant],
        sizeClasses[size],
        className,
      ]
        .filter(Boolean)
        .join(" "),
      disabled: disabled || loading,
      ...props,
    },
    loading
      ? React.createElement("span", { className: "mr-2 animate-spin" }, "⏳")
      : leftIcon
        ? React.createElement(
            React.Fragment,
            null,
            React.createElement(
              "span",
              { className: "mr-2 flex-shrink-0" },
              leftIcon,
            ),
            children,
          )
        : children,
    rightIcon && !loading
      ? React.createElement(
          "span",
          { className: "ml-2 flex-shrink-0" },
          rightIcon,
        )
      : null,
  );
};

export default Button;
