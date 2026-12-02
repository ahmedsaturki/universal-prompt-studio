/**
 * Export compiled prompt as PDF via the browser's print dialog.
 *
 * Uses the browser's native PDF engine (Save as PDF) so pagination and
 * fonts are handled correctly without a heavy dependency.
 */

export interface PdfExportOptions {
  title?: string;
  prompt: string;
  verdict?: string;
  readingLevel?: string;
}

export function exportPromptPdf(options: PdfExportOptions): void {
  const { title, prompt, verdict, readingLevel } = options;
  const win = window.open("", "_blank", "noopener,noreferrer,width=800,height=900");
  if (!win) {
    alert(
      "Pop-up blocked. Please allow pop-ups for this site to export as PDF.",
    );
    return;
  }

  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escape(title || "Compiled Prompt")}</title>
  <style>
    body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin: 24px; color: #111; }
    h1 { font-size: 18px; margin-bottom: 8px; }
    .meta { color: #555; font-size: 12px; margin-bottom: 16px; }
    pre { white-space: pre-wrap; word-wrap: break-word; font-size: 12px; line-height: 1.4; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <h1>${escape(title || "Compiled Prompt")}</h1>
  <div class="meta">${verdict ? `Verdict: ${escape(verdict)} ` : ""}${readingLevel ? `| Reading level: ${escape(readingLevel)}` : ""}</div>
  <pre>${escape(prompt)}</pre>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
