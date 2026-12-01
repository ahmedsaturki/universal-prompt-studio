/**
 * Phase 6 Modal Component
 * Accessible modal dialog with backdrop
 */

import React from "react";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "full";
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
  showHeader?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  size = "md",
  closeOnOverlayClick = true,
  closeOnEscape = true,
  showHeader = true,
  footer,
  children,
}) => {
  const sizeClasses = {
    xs: "max-w-xs",
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    full: "max-w-4xl",
  };

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent) => {
      if (closeOnEscape && e.key === "Escape") {
        onClose();
      }
    },
    [closeOnEscape, onClose],
  );

  const handleOverlayClick = React.useCallback(
    (e: React.MouseEvent) => {
      if (closeOnOverlayClick && e.target === e.currentTarget) {
        onClose();
      }
    },
    [closeOnOverlayClick, onClose],
  );

  if (!isOpen) return null;

  return React.createElement(
    React.Fragment,
    null,
    // Backdrop
    React.createElement(
      "div",
      {
        className:
          "fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4",
        onClick: handleOverlayClick,
        onKeyDown: handleKeyDown,
        "aria-label": "Modal overlay",
      },
      // Modal
      React.createElement(
        "div",
        {
          className: [
            "bg-card rounded-lg shadow-xl w-full",
            sizeClasses[size],
            "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2",
          ].join(" "),
          role: "dialog",
          "aria-modal": "true",
          "aria-labelledby": title ? "modal-title" : undefined,
          tabIndex: -1,
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === "Escape" && closeOnEscape) {
              e.preventDefault();
              onClose();
            }
          },
        },
        showHeader &&
          title &&
          React.createElement(
            "div",
            {
              className:
                "px-6 py-4 border-b border-border rounded-t-lg flex items-center justify-between",
            },
            React.createElement(
              "h2",
              {
                id: "modal-title",
                className: "text-xl font-semibold text-text",
              },
              title,
            ),
            React.createElement(
              "button",
              {
                onClick: onClose,
                className: "text-muted hover:text-text transition-colors",
                "aria-label": "Close modal",
                type: "button",
              },
              React.createElement(
                "svg",
                {
                  className: "h-6 w-6",
                  fill: "none",
                  stroke: "currentColor",
                  viewBox: "0 0 24 24",
                },
                React.createElement("path", {
                  strokeLinecap: "round",
                  strokeLinejoin: "round",
                  strokeWidth: 2,
                  d: "M6 18L18 6M6 6l12 12",
                }),
              ),
            ),
          ),
        React.createElement(
          "div",
          { className: showHeader ? "px-6 py-4" : "p-6" },
          children,
        ),
        footer &&
          React.createElement(
            "div",
            {
              className:
                "px-6 py-4 border-t border-border rounded-b-lg flex justify-end gap-3",
            },
            footer,
          ),
      ),
    ),
  );
};

export default Modal;
