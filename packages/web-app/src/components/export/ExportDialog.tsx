/**
 * Phase 6 Export Dialog Component
 * Enhanced export dialog with format options and preview
 */

import React from "react";
import { Modal } from "../common/Modal.js";
import { Button } from "../common/Button.js";
import { Badge } from "../common/Badge.js";

import {
  EXPORT_FORMATS,
  type ExportFormat,
  type ExportFormatInfo,
  type ExportSection,
} from "../../types/index.js";

export interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  promptId: string;
  prompt: string;
  ir?: unknown;
  title?: string;
  description?: string;
  verdict?: "pass" | "revise" | "fail";
  scores?: Record<string, number>;
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  isOpen,
  onClose,
  promptId,
  prompt,
  ir,
  title,
  description,
  verdict,
  scores,
}) => {
  const [format, setFormat] = React.useState<ExportFormat>("markdown");
  const [exportTitle, setExportTitle] = React.useState(title || "");
  const [exportDescription, setExportDescription] = React.useState(
    description || "",
  );
  const [outputLanguage, setOutputLanguage] = React.useState("en");
  const [includeProvenance, setIncludeProvenance] = React.useState(true);
  const [includeScores, setIncludeScores] = React.useState(false);
  const [selectedSections, setSelectedSections] = React.useState<
    ExportSection[]
  >(["intent", "constraints"]);
  const [showPreview, setShowPreview] = React.useState(true);

  React.useEffect(() => {
    if (title) setExportTitle(title);
    if (description) setExportDescription(description);
  }, [title, description]);

  const handleExport = async () => {
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptId,
          format,
          title: exportTitle,
          description: exportDescription,
          outputLanguage,
          includeProvenance,
          includeScores,
          sections: selectedSections,
        }),
      });

      if (!response.ok) throw new Error("Export failed");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `prompt-${promptId}.${format === "markdown" ? "md" : format === "json" ? "json" : "txt"}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      onClose();
    } catch (err) {
      console.error("Export error:", err);
    }
  };

  const generatePreview = (): string => {
    const formatInfo = EXPORT_FORMATS.find((f) => f.id === format);

    if (format === "markdown") {
      return `# ${exportTitle || "Prompt"}\n\n${exportDescription || ""}\n\n---\n\n\`\`\`\n${prompt}\n\`\`\``;
    }

    if (format === "json") {
      return JSON.stringify(
        {
          title: exportTitle,
          description: exportDescription,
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
    }

    if (format === "plain") {
      return prompt;
    }

    return prompt;
  };

  return React.createElement(
    Modal,
    {
      isOpen,
      onClose,
      title: "Export Prompt",
      size: "xl",
      showHeader: true,
      children: React.createElement(
        "div",
        { className: "space-y-6" },
        // Format selector
        React.createElement(
          "div",
          { className: "space-y-3" },
          React.createElement(
            "label",
            { className: "block text-sm font-medium text-text" },
            "Export Format",
          ),
          React.createElement(
            "div",
            { className: "grid grid-cols-2 md:grid-cols-3 gap-2" },
            EXPORT_FORMATS.map((f) =>
              React.createElement(
                "button",
                {
                  key: f.id,
                  onClick: () => setFormat(f.id),
                  type: "button",
                  className: [
                    "flex-1 p-3 text-left rounded-lg border",
                    format === f.id
                      ? "border-primary-500 bg-primary-50"
                      : "border-border bg-card hover:border-gray-300",
                    "transition-colors",
                  ].join(" "),
                },
                React.createElement(
                  "div",
                  { className: "flex items-center gap-2" },
                  React.createElement(Badge, { variant: "gray" }, f.id),
                  React.createElement("span", { className: "text-sm" }, f.name),
                ),
                React.createElement(
                  "p",
                  { className: "text-xs text-muted mt-1" },
                  f.description,
                ),
              ),
            ),
          ),
        ),

        // Metadata inputs
        React.createElement(
          "div",
          { className: "grid grid-cols-1 md:grid-cols-2 gap-4" },
          React.createElement(
            "div",
            null,
            React.createElement(
              "label",
              { className: "block text-sm font-medium text-gray-700 mb-2" },
              "Title",
            ),
            React.createElement("input", {
              type: "text",
              value: exportTitle,
              onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                setExportTitle(e.target.value),
              className:
                "w-full px-3 py-2 border border-border rounded-md focus:ring-primary-500",
              placeholder: "Enter prompt title",
            }),
          ),
          React.createElement(
            "div",
            null,
            React.createElement(
              "label",
              { className: "block text-sm font-medium text-gray-700 mb-2" },
              "Language",
            ),
            React.createElement(
              "select",
              {
                value: outputLanguage,
                onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
                  setOutputLanguage(e.target.value),
                className:
                  "px-3 py-2 border border-border rounded-md focus:ring-primary-500",
              },
              React.createElement("option", { value: "en" }, "English"),
              React.createElement("option", { value: "ar" }, "Arabic"),
              React.createElement("option", { value: "es" }, "Spanish"),
              React.createElement("option", { value: "fr" }, "French"),
            ),
          ),
        ),

        // Description
        React.createElement(
          "div",
          null,
          React.createElement(
            "label",
            { className: "block text-sm font-medium text-gray-700 mb-2" },
            "Description",
          ),
          React.createElement("textarea", {
            value: exportDescription,
            onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
              setExportDescription(e.target.value),
            rows: 3,
            className:
              "w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500",
            placeholder: "Describe this prompt...",
          }),
        ),

        // Options
        React.createElement(
          "div",
          { className: "space-y-3" },
          React.createElement(
            "h4",
            { className: "text-sm font-medium text-text" },
            "Export Options",
          ),
          React.createElement(
            "div",
            { className: "space-y-2" },
            React.createElement(
              "label",
              { className: "flex items-center gap-2 cursor-pointer" },
              React.createElement("input", {
                type: "checkbox",
                checked: includeProvenance,
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  setIncludeProvenance(e.target.checked),
                className: "h-4 w-4",
              }),
              "Include provenance data",
            ),
            React.createElement(
              "label",
              { className: "flex items-center gap-2 cursor-pointer" },
              React.createElement("input", {
                type: "checkbox",
                checked: includeScores,
                onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                  setIncludeScores(e.target.checked),
                className: "h-4 w-4",
              }),
              "Include critique scores",
            ),
          ),
        ),

        // Preview and actions
        React.createElement(
          "div",
          {
            className: "mt-6 pt-4 border-t border-border flex justify-between",
          },
          React.createElement(
            "button",
            {
              onClick: () => setShowPreview(!showPreview),
              type: "button",
              className: "px-3 py-1.5 text-sm text-muted hover:text-text",
            },
            showPreview ? "Hide Preview" : "Show Preview",
          ),
          React.createElement(
            "div",
            { className: "flex gap-3" },
            React.createElement(
              Button,
              {
                variant: "secondary",
                onClick: onClose,
                type: "button",
              },
              "Cancel",
            ),
            React.createElement(
              Button,
              {
                onClick: handleExport,
                type: "button",
              },
              "Export",
            ),
          ),
        ),
      ),
    },
    null,
  );
};

export default ExportDialog;
