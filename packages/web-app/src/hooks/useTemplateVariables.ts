import { useState, useCallback } from "react";

interface TemplateVariables {
  [key: string]: string;
}

export const useTemplateVariables = (initialTemplate: string = "") => {
  const [template, setTemplate] = useState(initialTemplate);
  const [variables, setVariables] = useState<TemplateVariables>({});
  const [detectedVariableNames, setDetectedVariableNames] = useState<string[]>(
    [],
  );

  const detectVariables = useCallback(
    (content: string) => {
      const regex = /\$\{([^}]+)\}/g;
      const matches = [...content.matchAll(regex)];
      const variableNames = Array.from(
        new Set(matches.map((match) => match[1])),
      );
      setDetectedVariableNames(variableNames);

      // Initialize new variables with empty strings if they don't exist
      const newVariables = { ...variables };
      let changed = false;
      variableNames.forEach((name) => {
        if (!(name in newVariables)) {
          newVariables[name] = "";
          changed = true;
        }
      });

      if (changed) {
        setVariables(newVariables);
      }
    },
    [variables],
  );

  const updateVariable = useCallback((name: string, value: string) => {
    setVariables((prev) => ({
      ...prev,
      [name]: value,
    }));
  }, []);

  const injectVariables = useCallback(
    (content: string = template) => {
      let result = content;
      Object.entries(variables).forEach(([name, value]) => {
        const regex = new RegExp(`\\$\\{${name}\\}`, "g");
        result = result.replace(regex, value);
      });
      return result;
    },
    [template, variables],
  );

  const handleTemplateChange = useCallback(
    (newTemplate: string) => {
      setTemplate(newTemplate);
      detectVariables(newTemplate);
    },
    [detectVariables],
  );

  return {
    template,
    variables,
    detectedVariableNames,
    handleTemplateChange,
    updateVariable,
    injectVariables,
  };
};
