/**
 * Phase 9.3 Quick Export Component
 * Provides one-click export to multiple formats from any screen
 */

import React from "react";
import { Menu } from "../common/Menu.js";
import { Button } from "../common/Button.js";
import { EXPORT_FORMATS, type ExportFormat } from "../../types/export.js";
import { useHotkey } from "../../hooks/useHotkeys.js";

interface QuickExportProps {
  /** Current prompt content to export */
  prompt: string;
  /** Current IR if available */
  ir?: unknown;
  /** Optional title */
  title?: string;
  /** Optional description */
  description?: string;
  /** Optional verdict */
  verdict?: "pass" | "revise" | "fail";
  /** Optional scores */
  scores?: Record<string, number>;
  /** Unique prompt ID */
  promptId?: string;
}

export const QuickExport: React.FC<QuickExportProps> = ({
  prompt,
  ir,
  title,
  description,
  verdict,
  scores,
  promptId = "prompt",
}) => {
  const [anchorEl, setAnchorEl] = React.useState<HTMLElement | null>(null);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleExport = async (format: ExportFormat) => {
    try {
      const formatInfo = EXPORT_FORMATS.find((f) => f.id === format);
      const extension = formatInfo?.extension || ".txt";

      let content = "";

      switch (format) {
        case "markdown":
          content = `# ${title || "Prompt"}\n\n${description || ""}\n\n---\n\n\`\`\`\n${prompt}\n\`\`\``;
          break;
        case "json":
          content = JSON.stringify(
            {
              title,
              description,
              prompt,
              verdict,
              scores,
              ir,
              metadata: {
                createdAt: new Date().toISOString(),
                format: "json",
              },
            },
            null,
            2,
          );
          break;
        case "plain":
          content = prompt;
          break;
        case "xml":
          content = `<?xml version="1.0" encoding="UTF-8"?>\n<prompt>\n  <title>${title || "Prompt"}</title>\n  <description>${description || ""}</description>\n  <content><![CDATA[${prompt}]]></content>\n  ${verdict ? `<verdict>${verdict}</verdict>` : ""}\n</prompt>`;
          break;
        case "system-prompt":
          content = `System Prompt:\n\n${prompt}`;
          break;
        case "user-prompt":
          content = `User Prompt:\n\n${prompt}`;
          break;
        case "combined":
          content = `# Combined Prompt\n\n## System Prompt\n\n${prompt}\n\n---\n\n*Generated on ${new Date().toLocaleDateString()}*`;
          break;
        case "project-instructions":
          content = `# Project Instructions\n\n${description || ""}\n\n## Prompt\n\n${prompt}\n\n${verdict ? `## Verdict: ${verdict}\n` : ""}${
            scores
              ? `## Scores\n\n${Object.entries(scores)
                  .map(([k, v]) => `- ${k}: ${v}`)
                  .join("\n")}\n`
              : ""
          }`;
          break;
        case "anthropic":
          content = JSON.stringify(
            {
              system: prompt,
              messages: [{ role: "user", content: "Continue" }],
            },
            null,
            2,
          );
          break;
        case "openai":
          content = JSON.stringify(
            {
              model: "gpt-4",
              messages: [
                { role: "system", content: prompt },
                { role: "user", content: "Continue" },
              ],
            },
            null,
            2,
          );
          break;
        case "google":
          content = JSON.stringify(
            {
              contents: [
                { role: "model", parts: [{ text: prompt }] },
                { role: "user", parts: [{ text: "Continue" }] },
              ],
            },
            null,
            2,
          );
          break;
        case "azure":
          content = JSON.stringify(
            {
              prompt: prompt,
              deployment: "gpt-4",
            },
            null,
            2,
          );
          break;
        default:
          content = prompt;
      }

      const blob = new Blob([content], { type: "text/plain" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${promptId}${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      handleClose();
    } catch (err) {
      console.error("Quick export error:", err);
      handleClose();
    }
  };

  // Group formats for better organization
  const formatGroups = [
    {
      label: "Common",
      formats: ["markdown", "json", "plain", "xml", "project-instructions"],
    },
    {
      label: "Platform Specific",
      formats: ["anthropic", "openai", "google", "azure"],
    },
    {
      label: "Components",
      formats: ["system-prompt", "user-prompt", "combined"],
    },
  ];

  return React.createElement(
    "div",
    { className: "relative" },
    React.createElement(
      Button,
      {
        variant: "outline",
        size: "sm",
        onClick: handleClick,
        "aria-haspopup": "true",
        "aria-expanded": anchorEl !== null,
        "aria-label": "Quick export options",
        className: "flex items-center gap-1.5",
      },
      React.createElement(
        "svg",
        {
          className: "w-4 h-4",
          fill: "none",
          stroke: "currentColor",
          viewBox: "0 0 24 24",
          "aria-hidden": "true",
        },
        React.createElement("path", {
          d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
        }),
      ),
      React.createElement("span", { className: "hidden sm:inline" }, "Export"),
    ),
    React.createElement(Menu, {
      anchorEl,
      open: anchorEl !== null,
      onClose: handleClose,
      position: "bottom-end",
      className: "w-64",
      children: React.createElement(
        React.Fragment,
        null,
        formatGroups.map((group) =>
          React.createElement(
            "div",
            { key: group.label, className: "py-1" },
            React.createElement(
              "div",
              {
                className:
                  "px-3 py-1.5 text-xs font-medium text-muted uppercase tracking-wider",
              },
              group.label,
            ),
            group.formats.map((formatId) => {
              const formatInfo = EXPORT_FORMATS.find((f) => f.id === formatId);
              if (!formatInfo) return null;
              return React.createElement(
                "button",
                {
                  key: formatId,
                  type: "button",
                  onClick: () => handleExport(formatId as ExportFormat),
                  className:
                    "w-full px-3 py-2 text-left text-sm text-text hover:bg-subtle flex items-center gap-2 focus:outline-none focus:bg-subtle",
                },
                React.createElement(
                  "span",
                  { className: "font-mono text-xs text-muted" },
                  formatInfo.extension,
                ),
                React.createElement("span", null, formatInfo.name),
              );
            }),
          ),
        ),
      ),
    }),
  );
};

// Quick export keyboard shortcut hook
export function useQuickExport(
  prompt: string,
  ir?: unknown,
  title?: string,
  description?: string,
  verdict?: "pass" | "revise" | "fail",
  scores?: Record<string, number>,
  promptId?: string,
) {
  useHotkey(
    "meta+e",
    () => {
      // Trigger quick export - defaults to markdown
      const content = `# ${title || "Prompt"}\n\n${description || ""}\n\n---\n\n\`\`\`\n${prompt}\n\`\`\``;
      const blob = new Blob([content], { type: "text/markdown" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${promptId || "prompt"}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    },
    { allowInInputs: true },
  );
}

export default QuickExport;
