/**
 * Phase 9.5 ErrorBoundary Component
 * Catches render errors (e.g., lazy chunk load failures offline) and shows a friendly fallback.
 */
import React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return React.createElement(
        "div",
        { className: "p-4 text-center text-muted" },
        React.createElement("div", { className: "text-4xl mb-2" }, "⚠️"),
        React.createElement(
          "p",
          { className: "font-medium" },
          "Something went wrong",
        ),
        React.createElement(
          "p",
          { className: "text-sm mt-2" },
          "Failed to load a component. Please check your connection and refresh.",
        ),
        React.createElement(
          "button",
          {
            className:
              "mt-4 px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700",
            onClick: () => window.location.reload(),
          },
          "Refresh Page",
        ),
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
