import React, { useState, useEffect } from "react";
import {
  getTemplateLibrary,
  exportTemplates,
  importTemplates,
} from "../../services/templateService";
import { useTemplateVariables } from "../../hooks/useTemplateVariables";
import ImportExportDialog from "./ImportExportDialog";

interface Template {
  id: string;
  name: string;
  category: string;
  description: string;
  content: string;
  version: string;
  tags: string[];
}

interface TemplateLibraryState {
  templates: Template[];
  searchTerm: string;
  selectedCategory: string;
  isLoading: boolean;
  error: string | null;
  isImportExportOpen: boolean;
  isPreviewOpen: boolean;
  previewTemplate: Template | null;
}

const TemplateLibrary: React.FC = () => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<Template | null>(null);

  const {
    variables,
    detectedVariableNames,
    handleTemplateChange,
    updateVariable,
    injectVariables,
  } = useTemplateVariables("");

  const categories = [
    "All",
    "Productivity",
    "Creative",
    "Technical",
    "Business",
    "Educational",
  ];

  useEffect(() => {
    async function fetchTemplates() {
      try {
        const result = await getTemplateLibrary({
          page: 1,
          limit: 50,
        });
        setTemplates(result.items);
        setIsLoading(false);
      } catch (err) {
        console.error("Failed to fetch templates:", err);
        setError("Failed to load template library. Using cached data.");
        // Fall back to mock data on failure
        const mockTemplates: Template[] = [
          {
            id: "1",
            name: "Project Brainstorming",
            category: "Creative",
            description:
              "Generate innovative project ideas with structured analysis.",
            content: "I need to brainstorm a new project for...",
            version: "1.0.0",
            tags: ["brainstorm", "innovation", "ideation"],
          },
          {
            id: "2",
            name: "Code Refactoring",
            category: "Technical",
            description: "Optimize and clean up existing codebases.",
            content: "Review and refactor the following code snippet...",
            version: "1.2.0",
            tags: ["code", "refactor", "clean-code"],
          },
          {
            id: "3",
            name: "Business Strategy Plan",
            category: "Business",
            description:
              "Develop comprehensive business strategies and roadmaps.",
            content: "Create a business strategy plan for...",
            version: "1.1.0",
            tags: ["strategy", "business", "roadmap"],
          },
          {
            id: "4",
            name: "Educational Explainer",
            category: "Educational",
            description:
              "Break down complex topics into simple, understandable explanations.",
            content: "Explain the following concept to a beginner...",
            version: "1.0.5",
            tags: ["education", "learning", "explanation"],
          },
          {
            id: "5",
            name: "Email Professionalization",
            category: "Productivity",
            description:
              "Transform rough notes into professional business emails.",
            content: "Draft a professional email based on these points...",
            version: "1.0.0",
            tags: ["email", "professional", "writing"],
          },
        ];
        setTemplates(mockTemplates);
        setIsLoading(false);
      }
    }

    fetchTemplates();
  }, [searchTerm, selectedCategory]);

  const filteredTemplates = templates.filter((template) => {
    const matchesSearch =
      template.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      template.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      template.tags.some((tag) =>
        tag.toLowerCase().includes(searchTerm.toLowerCase()),
      );
    const matchesCategory =
      selectedCategory === "All" || template.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleImport = async (data: any) => {
    try {
      const result = await importTemplates(data);
      setTemplates((prev) => [...result.templates, ...prev]);
      setIsImportExportOpen(false);
    } catch (err) {
      console.error("Failed to import templates:", err);
    }
  };

  const handleExport = async (format: "JSON" | "CSV") => {
    try {
      const result = await exportTemplates({
        format,
        templateIds: templates.map((t) => t.id),
        includeVersions: true,
      });
      // Trigger download
      const blob = new Blob([JSON.stringify(result, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `templates-${format.toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setIsImportExportOpen(false);
    } catch (err) {
      console.error("Failed to export templates:", err);
    }
  };

  const handleUseTemplate = async (template: Template) => {
    // Open preview with variable detection
    setPreviewTemplate(template);
    setIsPreviewOpen(true);
    handleTemplateChange(template.content);
  };

  return (
    <div className="container mx-auto p-4 bg-white dark:bg-gray-900 min-h-screen transition-colors duration-300">
      <h1 className="text-3xl font-bold mb-6 text-gray-900 dark:text-white">
        Template Library
      </h1>

      {error && (
        <div className="mb-4 p-4 rounded-lg bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 text-sm">
          {error}
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-4 mb-8">
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search templates..."
            className="w-full p-3 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 outline-none"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Search templates"
          />
        </div>
        <div className="w-full md:w-48">
          <select
            className="w-full p-3 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 outline-none"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Select category"
          >
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={() => setIsImportExportOpen(true)}
          className="md:mr-2 px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          aria-label="Import/Export templates"
        >
          Import/Export
        </button>
      </div>

      <ImportExportDialog
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        onImport={handleImport}
        onExport={handleExport}
      />

      {isPreviewOpen && previewTemplate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden transform transition-all duration-300 scale-100">
            <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {previewTemplate.name}
              </h2>
              <button
                onClick={() => {
                  setIsPreviewOpen(false);
                  setPreviewTemplate(null);
                  handleTemplateChange("");
                }}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                aria-label="Close preview"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                  Template Content
                </h3>
                <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg min-h-[150px]">
                  <div className="whitespace-pre-wrap text-sm text-gray-900 dark:text-gray-100">
                    {injectVariables(previewTemplate.content)}
                  </div>
                </div>
              </div>

              {detectedVariableNames.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                    Template Variables
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {detectedVariableNames.map((name) => (
                      <div
                        key={name}
                        className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg"
                      >
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          ${name}
                        </label>
                        <input
                          type="text"
                          value={variables[name] || ""}
                          onChange={(e) => updateVariable(name, e.target.value)}
                          className="w-full p-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 outline-none"
                          placeholder={`Enter value for ${name}`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-6 bg-gray-50 dark:bg-gray-800/80 border-t border-gray-100 dark:border-gray-700 flex justify-end gap-3">
                <button
                  onClick={() => {
                    setIsPreviewOpen(false);
                    setPreviewTemplate(null);
                    handleTemplateChange("");
                  }}
                  className="px-6 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    // Here we would track template usage and open the template in the editor
                    console.log("Using template with variables:", {
                      templateId: previewTemplate.id,
                      injectedContent: injectVariables(previewTemplate.content),
                      variables,
                    });
                    setIsPreviewOpen(false);
                    setPreviewTemplate(null);
                    handleTemplateChange("");
                  }}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-md hover:shadow-lg transform transition-all active:scale-95"
                >
                  Use Template
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.length > 0 ? (
            filteredTemplates.map((template) => (
              <div
                key={template.id}
                className="p-6 border border-gray-200 dark:border-gray-800 rounded-xl hover:shadow-lg transition-all duration-300 bg-white dark:bg-gray-800 group cursor-pointer"
              >
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-white group-hover:text-blue-500 transition-colors">
                    {template.name}
                  </h3>
                  <span className="text-xs font-medium px-2.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200">
                    {template.category}
                  </span>
                </div>
                <p className="text-gray-600 dark:text-gray-400 mb-4 line-clamp-2">
                  {template.description}
                </p>
                <div className="flex flex-wrap gap-2 mb-4">
                  {template.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-xs px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between mt-auto">
                  <span className="text-xs text-gray-400 dark:text-gray-500">
                    Version: {template.version}
                  </span>
                  <button
                    onClick={() => handleUseTemplate(template)}
                    className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Use Template
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-full text-center py-12 text-gray-500 dark:text-gray-400">
              No templates found matching your criteria.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TemplateLibrary;
