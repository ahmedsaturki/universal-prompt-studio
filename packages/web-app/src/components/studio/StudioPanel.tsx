/**
 * StudioPanel — the workspace view of the deterministic compiler.
 *
 * Wires three things the API already provides:
 *   1. POST /v1/lint            → structural report for the compiled prompt
 *   2. POST /v1/export/harness  → the file the chosen harness reads
 *   3. POST /v1/answers         → recompiles the IR with the user's answers
 *
 * No model is called anywhere in this panel.
 */

import React from "react";
import type { PromptDiff } from "@prompt-studio/core";
import type {
  HarnessArtifact,
  PromptIR,
  PromptLintResult,
} from "@prompt-studio/core";

const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || "/v1";
const API_KEY: string = import.meta.env.VITE_API_KEY || "";

const HARNESS_OPTIONS: Array<{ format: string; label: string; file: string }> = [
  { format: "claude_md", label: "Claude Code (CLAUDE.md)", file: "CLAUDE.md" },
  { format: "agents_md", label: "Codex / OpenCode (AGENTS.md)", file: "AGENTS.md" },
  { format: "cursor_rule", label: "Cursor rule (.mdc)", file: ".cursor/rules" },
  { format: "skill_md", label: "Skill (SKILL.md)", file: "SKILL.md" },
  { format: "opencode_agent", label: "OpenCode agent", file: ".opencode/agents" },
  { format: "mcp_tool", label: "MCP tool (JSON)", file: "*.tool.json" },
];

function headers(): Record<string, string> {
  const result: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (API_KEY) result.Authorization = `Bearer ${API_KEY}`;
  return result;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      detail?: string;
      title?: string;
    };
    throw new Error(
      payload.error?.message ||
        payload.detail ||
        payload.title ||
        `HTTP ${response.status}`,
    );
  }

  return (await response.json()) as T;
}

function verdictColor(verdict: PromptLintResult["verdict"]): string {
  if (verdict === "pass") return "text-green-600 dark:text-green-400";
  if (verdict === "revise") return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

export interface StudioPanelProps {
  ir: PromptIR;
  onIrChange?: (ir: PromptIR) => void;
  /** Difference between the prompt before and after the last answer. */
  diff?: PromptDiff | null;
  language?: "en" | "ar";
}

const COPY = {
  en: {
    checks: "Structural check",
    deterministic: "deterministic — no model",
    recheck: "Re-check",
    checking: "Checking…",
    words: "words",
    questions: "Open questions",
    questionsHint:
      "{t.questionsHint}",
    answerPlaceholder: "Your answer…",
    apply: "Apply answers",
    applying: "Recompiling…",
    exportTitle: "Export for your harness",
    exportHint:
      "{t.exportHint}",
    format: "Format",
    render: "Render file",
    rendering: "Rendering…",
    save: "Save to library",
    saving: "Saving…",
    saved: "Saved to library ✓",
    diffTitle: "{t.diffTitle}",
    copy: "Copy",
    download: "Download",
  },
  ar: {
    checks: "الفحص البنيوي",
    deterministic: "حتمي — بلا موديل",
    recheck: "أعد الفحص",
    checking: "جارٍ الفحص…",
    words: "كلمة",
    questions: "أسئلة مفتوحة",
    questionsHint: "الإجابة تستبدل الافتراض وتعيد تركيب الـprompt.",
    answerPlaceholder: "إجابتك…",
    apply: "طبّق الإجابات",
    applying: "جارٍ إعادة التركيب…",
    exportTitle: "صدّر لـharness",
    exportHint: "الملف الذي يقرأه الأداة فعلًا، منسوخ من الـprompt الحالي.",
    format: "الصيغة",
    render: "أنشئ الملف",
    rendering: "جارٍ الإنشاء…",
    save: "احفظ في المكتبة",
    saving: "جارٍ الحفظ…",
    saved: "محفوظ في المكتبة ✓",
    diffTitle: "ما غيّرته إجابتك",
    copy: "نسخ",
    download: "تنزيل",
  },
} as const;

export const StudioPanel: React.FC<StudioPanelProps> = ({
  ir,
  onIrChange,
  diff = null,
  language = "en",
}) => {
  const t = COPY[language];
  const rtl = language === "ar";
  const [activeIr, setActiveIr] = React.useState<PromptIR>(ir);
  const [lint, setLint] = React.useState<PromptLintResult | null>(null);
  const [lintError, setLintError] = React.useState<string | null>(null);
  const [linting, setLinting] = React.useState(false);

  const [format, setFormat] = React.useState<string>("agents_md");
  const [artifact, setArtifact] = React.useState<HarnessArtifact | null>(null);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState(false);

  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [answerError, setAnswerError] = React.useState<string | null>(null);
  const [answering, setAnswering] = React.useState(false);
  const [saveState, setSaveState] = React.useState<
    "idle" | "saving" | "saved"
  >("idle");
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // Blocking gaps come first; non-blocking gaps are still worth answering
  // because an answer replaces an inference the compiler made.
  const questions = React.useMemo(
    () =>
      [...(activeIr.intent?.knownUnknowns ?? [])]
        .sort((a, b) => Number(b.blocking) - Number(a.blocking))
        .slice(0, 3),
    [activeIr],
  );

  const runLint = React.useCallback(async (target: PromptIR) => {
    setLinting(true);
    setLintError(null);
    try {
      const content = target.rendered || "";
      const payload = await post<{ lint: PromptLintResult }>("/lint", {
        content,
      });
      setLint(payload.lint);
    } catch (error) {
      setLintError(error instanceof Error ? error.message : "Lint failed");
    } finally {
      setLinting(false);
    }
  }, []);

  React.useEffect(() => {
    setActiveIr(ir);
    setArtifact(null);
    void runLint(ir);
  }, [ir, runLint]);

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const payload = await post<{ artifact: HarnessArtifact }>(
        "/export/harness",
        { ir: activeIr, format },
      );
      setArtifact(payload.artifact);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const handleAnswer = async () => {
    const filled = Object.fromEntries(
      Object.entries(answers).filter(([, value]) => value.trim().length > 0),
    );
    if (Object.keys(filled).length === 0) {
      setAnswerError("Answer at least one question first.");
      return;
    }

    setAnswering(true);
    setAnswerError(null);
    try {
      const payload = await post<{ ir: PromptIR; lint: PromptLintResult }>(
        "/answers",
        { ir: activeIr, answers: filled },
      );
      setActiveIr(payload.ir);
      setLint(payload.lint);
      setArtifact(null);
      setAnswers({});
      onIrChange?.(payload.ir);
    } catch (error) {
      setAnswerError(
        error instanceof Error ? error.message : "Could not apply answers",
      );
    } finally {
      setAnswering(false);
    }
  };

  const handleSave = async () => {
    setSaveState("saving");
    setSaveError(null);
    try {
      await post("/library", {
        content: activeIr.rendered || "",
        // The IR travels with the saved prompt so it can be reopened in the
        // workspace instead of only being read back as flat text.
        ir: activeIr,
        title: (activeIr.intent?.goal || "").slice(0, 90),
        targetId: activeIr.target?.id,
        outputLanguage: activeIr.outputLanguage,
      });
      setSaveState("saved");
    } catch (error) {
      setSaveState("idle");
      setSaveError(
        error instanceof Error ? error.message : "Could not save to library",
      );
    }
  };

  const download = () => {
    if (!artifact) return;
    const blob = new Blob([artifact.content], { type: artifact.mediaType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = artifact.fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copy = async () => {
    if (!artifact) return;
    try {
      await navigator.clipboard.writeText(artifact.content);
    } catch {
      /* clipboard can be blocked; the textarea below stays selectable */
    }
  };

  return (
    <section
      className="mb-6 space-y-4"
      aria-label="Prompt studio checks"
      aria-live="polite"
      dir={rtl ? "rtl" : "ltr"}
    >
      {/* ================= Structural check ================= */}
      <div className="bg-card p-4 rounded-lg border border-border">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-medium text-text">
            {t.checks}
            <span className="ml-2 text-xs font-normal text-muted">
              {t.deterministic}
            </span>
          </h3>
          <button
            onClick={() => void runLint(activeIr)}
            disabled={linting}
            className="px-3 py-1 text-sm bg-subtle hover:bg-muted rounded disabled:opacity-50"
          >
            {linting ? t.checking : t.recheck}
          </button>
        </div>

        {lintError && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {lintError}
          </p>
        )}

        {lint && !lintError && (
          <>
            <div className="flex items-baseline gap-3 mb-2">
              <span className="text-2xl font-bold text-text">
                {lint.score}
                <span className="text-sm font-normal text-muted">/100</span>
              </span>
              <span
                className={`text-sm font-semibold ${verdictColor(lint.verdict)}`}
              >
                {lint.verdict}
              </span>
              <span className="text-xs text-muted">
                {lint.wordCount} {t.words}
              </span>
            </div>

            <div
              className="h-2 w-full rounded bg-subtle overflow-hidden mb-3"
              role="progressbar"
              aria-valuenow={lint.score}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Structural score"
            >
              <div
                className={`h-full ${
                  lint.verdict === "pass"
                    ? "bg-green-500"
                    : lint.verdict === "revise"
                      ? "bg-amber-500"
                      : "bg-red-500"
                }`}
                style={{ width: `${lint.score}%` }}
              />
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
              {lint.dimensions.map((dimension) => (
                <li
                  key={dimension.id}
                  className="flex items-start gap-2 text-sm"
                >
                  <span
                    className={
                      dimension.passed
                        ? "text-green-600 dark:text-green-400"
                        : "text-red-600 dark:text-red-400"
                    }
                    aria-hidden="true"
                  >
                    {dimension.passed ? "✓" : "✗"}
                  </span>
                  <span className="text-text">{dimension.label}</span>
                  {!dimension.passed && (
                    <span className="text-muted text-xs">
                      — {dimension.fix}
                    </span>
                  )}
                </li>
              ))}
            </ul>

            {lint.hasCriticalError && (
              <p className="mt-3 text-sm text-red-600 dark:text-red-400">
                Blocking problem: resolve it before using this prompt.
              </p>
            )}
          </>
        )}
      </div>

      {/* ================= Open questions ================= */}
      {questions.length > 0 && (
        <div className="bg-card p-4 rounded-lg border border-border">
          <h3 className="text-lg font-medium text-text mb-1">
            {t.questions}
          </h3>
          <p className="text-sm text-muted mb-3">
            Answers replace the inferred assumption and recompile the prompt.
          </p>

          <div className="space-y-2">
            {questions.map((gap) => (
              <label key={gap.description} className="block">
                <span className="block text-sm text-text mb-1">
                  {gap.description}
                  {gap.blocking && (
                    <span className="ml-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      blocking
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  value={answers[gap.description] ?? ""}
                  onChange={(event) =>
                    setAnswers((current) => ({
                      ...current,
                      [gap.description]: event.target.value,
                    }))
                  }
                  placeholder={gap.defaultValue || t.answerPlaceholder}
                  className="w-full px-3 py-2 text-sm rounded border border-border bg-subtle text-text"
                />
              </label>
            ))}
          </div>

          {answerError && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400" role="alert">
              {answerError}
            </p>
          )}

          <button
            onClick={() => void handleAnswer()}
            disabled={answering}
            className="mt-3 px-4 py-2 text-sm bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50"
          >
            {answering ? t.applying : t.apply}
          </button>
        </div>
      )}

      {/* ================= What the answer changed ================= */}
      {diff && (
        <div className="bg-card p-4 rounded-lg border border-border">
          <h3 className="text-lg font-medium text-text mb-1">
            What your answer changed
            <span className="ml-2 text-xs font-normal text-muted">
              score {diff.scoreBefore} → {diff.scoreAfter} (
              {diff.scoreDelta >= 0 ? "+" : ""}
              {diff.scoreDelta}), +{diff.addedLines.length} / −
              {diff.removedLines.length} lines
            </span>
          </h3>
          {diff.summary && (
            <p className="text-sm text-muted mb-2">{diff.summary}</p>
          )}
          <ul className="space-y-0.5 text-xs font-mono">
            {diff.removedLines.slice(0, 8).map((line, index) => (
              <li
                key={`removed-${index}`}
                className="text-red-600 dark:text-red-400 whitespace-pre-wrap"
              >
                − {line.replace(/^[-+]\s*/, "")}
              </li>
            ))}
            {diff.addedLines.slice(0, 8).map((line, index) => (
              <li
                key={`added-${index}`}
                className="text-green-600 dark:text-green-400 whitespace-pre-wrap"
              >
                + {line.replace(/^[-+]\s*/, "")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ================= Harness export ================= */}
      <div className="bg-card p-4 rounded-lg border border-border">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium text-text mb-1">
            {t.exportTitle}
          </h3>
          <button
            onClick={() => void handleSave()}
            disabled={saveState !== "idle" || !activeIr.rendered}
            className="px-3 py-1 text-xs bg-subtle hover:bg-muted rounded disabled:opacity-50"
          >
            {saveState === "saving"
              ? t.saving
              : saveState === "saved"
                ? t.saved
                : t.save}
          </button>
        </div>
        {saveError && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {saveError}
          </p>
        )}
        <p className="text-sm text-muted mb-3">
          The file the tool actually reads. Rendered from the current prompt.
        </p>

        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 min-w-[220px]">
            <span className="block text-xs text-muted mb-1">{t.format}</span>
            <select
              value={format}
              onChange={(event) => {
                setFormat(event.target.value);
                setArtifact(null);
              }}
              className="w-full px-3 py-2 text-sm rounded border border-border bg-subtle text-text"
            >
              {HARNESS_OPTIONS.map((option) => (
                <option key={option.format} value={option.format}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <button
            onClick={() => void handleExport()}
            disabled={exporting}
            className="px-4 py-2 text-sm bg-secondary-600 text-white rounded hover:bg-secondary-700 disabled:opacity-50"
          >
            {exporting ? t.rendering : t.render}
          </button>
        </div>

        {exportError && (
          <p className="mt-2 text-sm text-red-600 dark:text-red-400" role="alert">
            {exportError}
          </p>
        )}

        {artifact && (
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-mono text-text">
                {artifact.fileName}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => void copy()}
                  className="px-3 py-1 text-xs bg-subtle hover:bg-muted rounded"
                >
                  {t.copy}
                </button>
                <button
                  onClick={download}
                  className="px-3 py-1 text-xs bg-primary-600 text-white rounded hover:bg-primary-700"
                >
                  {t.download}
                </button>
              </div>
            </div>
            <textarea
              readOnly
              value={artifact.content}
              rows={8}
              aria-label={`${artifact.fileName} content`}
              className="w-full p-3 text-xs font-mono rounded border border-border bg-subtle text-text"
            />
          </div>
        )}
      </div>
    </section>
  );
};

export default StudioPanel;
