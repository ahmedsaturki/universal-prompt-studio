import React from "react";

export interface ImportExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (data: any) => void;
  onExport: (format: "JSON" | "CSV") => void;
}

const ImportExportDialog: React.FC<ImportExportDialogProps> = ({
  isOpen,
  onClose,
  onImport,
  onExport,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transform transition-all duration-300 scale-100">
        <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            Import / Export Templates
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
            aria-label="Close dialog"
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

        <div className="p-8 space-y-8">
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">
              Export
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => onExport("JSON")}
                className="flex flex-col items-center justify-center p-4 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:border-blue-200 dark:hover:border-blue-800 transition-all group"
              >
                <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">
                  📄
                </span>
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  JSON Format
                </span>
              </button>
              <button
                onClick={() => onExport("CSV")}
                className="flex flex-col items-center justify-center p-4 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-green-50 dark:hover:bg-green-900/20 hover:border-green-200 dark:hover:border-green-800 transition-all group"
              >
                <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">
                  📊
                </span>
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  CSV Format
                </span>
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">
              Import
            </h3>
            <div className="relative group">
              <input
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (ev) => onImport(ev.target?.result);
                    reader.readAsText(file);
                  }
                }}
              />
              <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl group-hover:border-blue-500 dark:group-hover:border-blue-400 transition-colors bg-gray-50 dark:bg-gray-800/50">
                <span className="text-3xl mb-3 text-gray-400 group-hover:text-blue-500 transition-colors">
                  📥
                </span>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Click to upload or drag and drop
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  JSON or CSV files supported
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 bg-gray-50 dark:bg-gray-800/80 border-t border-gray-100 dark:border-gray-700 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              // Note: actual import logic to be implemented by parent
              onExport("JSON"); // placeholder
              onClose();
            }}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-md hover:shadow-lg transform transition-all active:scale-95"
          >
            Import
          </button>
        </div>
      </div>
    </div>
  );
};

export { ImportExportDialog };
export default ImportExportDialog;
