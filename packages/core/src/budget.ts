/**
 * Token-budget optimizer.
 *
 * Trims a prompt to fit within a token budget by cutting at the last
 * sentence/word boundary before the limit, preserving the leading content
 * (which usually carries the role + task).
 */

export function estimateTokensSimple(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return Math.ceil(Math.max(text.length / 4, words * 1.4));
}

export function optimizeForBudget(text: string, maxTokens: number): string {
  if (maxTokens <= 0) return text;
  if (estimateTokensSimple(text) <= maxTokens) return text;

  const limitChars = Math.floor(maxTokens * 4);
  if (text.length <= limitChars) return text;

  const slice = text.slice(0, limitChars);
  // Prefer cutting at a sentence boundary.
  const lastSentence = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? "),
    slice.lastIndexOf("\n"),
  );
  const cutAt =
    lastSentence > limitChars * 0.5 ? lastSentence + 1 : slice.lastIndexOf(" ");
  const trimmed = (cutAt > 0 ? slice.slice(0, cutAt) : slice).trim();
  return trimmed + (trimmed.endsWith(".") ? "" : "…");
}
