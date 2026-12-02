import React from "react";

interface Props {
  prompt: string;
}

export const TemplateVariablesPanel: React.FC<Props> = ({ prompt }) => {
  const names = React.useMemo(() => {
    const set = new Set<string>();
    const re = /\{\{\s*([a-zA-Z_][\w]*)\s*\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(prompt)) !== null) set.add(m[1]);
    return Array.from(set);
  }, [prompt]);

  const [values, setValues] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    setValues((prev) => {
      const next: Record<string, string> = {};
      for (const n of names) next[n] = prev[n] ?? "";
      return next;
    });
  }, [names.join(",")]);

  const filled = React.useMemo(() => {
    return prompt.replace(/\{\{\s*([a-zA-Z_][\w]*)\s*\}\}/g, (_, name) => {
      const v = values[name];
      return v && v.trim() ? v : `{{${name}}}`;
    });
  }, [prompt, values]);

  const [copied, setCopied] = React.useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(filled);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  if (names.length === 0) return null;

  return React.createElement(
    "div",
    { className: "mb-6 bg-card p-4 rounded-lg border border-border" },
    React.createElement("h3", { className: "text-lg font-medium text-text mb-3" }, "Template variables"),
    React.createElement(
      "div",
      { className: "grid grid-cols-1 md:grid-cols-2 gap-3 mb-3" },
      names.map((name) =>
        React.createElement(
          "label",
          { key: name, className: "block text-sm text-text" },
          name,
          React.createElement("input", {
            type: "text",
            value: values[name] ?? "",
            onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
              setValues((prev) => ({ ...prev, [name]: e.target.value })),
            className: "mt-1 w-full px-2 py-1 text-sm rounded border border-border bg-subtle text-text",
          }),
        ),
      ),
    ),
    React.createElement(
      "div",
      { className: "flex items-center gap-2" },
      React.createElement(
        "button",
        {
          onClick: handleCopy,
          className: "px-3 py-1 text-sm bg-primary-600 text-white rounded hover:bg-primary-700",
        },
        copied ? "Copied!" : "Copy filled",
      ),
    ),
    React.createElement("pre", { className: "mt-3 text-xs text-muted whitespace-pre-wrap" }, filled),
  );
};
