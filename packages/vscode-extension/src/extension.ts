import * as vscode from "vscode";
import { execFile } from "child_process";
import * as path from "path";

function runCli(args: string[], onDone: (out: string, err?: string) => void): void {
  const cliPath = path.join(__dirname, "..", "..", "..", "cli", "dist", "index.js");
  execFile(process.execPath, [cliPath, ...args], { cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath }, (error, stdout, stderr) => {
    if (error) {
      onDone(stdout || "", stderr || error.message);
      return;
    }
    onDone(stdout || "", stderr || undefined);
  });
}

function getActiveText(): string | undefined {
  return vscode.window.activeTextEditor?.document.getText();
}

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Prompt Studio");

  context.subscriptions.push(
    vscode.commands.registerCommand("promptStudio.compile", () => {
      const text = getActiveText();
      if (!text) {
        vscode.window.showWarningMessage("No active editor text to compile.");
        return;
      }
      runCli(["compile", text], (out, err) => {
        output.clear();
        output.appendLine(out);
        if (err) output.appendLine(`ERROR: ${err}`);
        output.show(true);
      });
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("promptStudio.lint", () => {
      const text = getActiveText();
      if (!text) {
        vscode.window.showWarningMessage("No active editor text to lint.");
        return;
      }
      runCli(["lint", text], (out, err) => {
        output.clear();
        output.appendLine(out);
        if (err) output.appendLine(`ERROR: ${err}`);
        output.show(true);
      });
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("promptStudio.export", () => {
      const text = getActiveText();
      if (!text) {
        vscode.window.showWarningMessage("No active editor text to export.");
        return;
      }
      runCli(["export", text], (out, err) => {
        output.clear();
        output.appendLine(out);
        if (err) output.appendLine(`ERROR: ${err}`);
        output.show(true);
      });
    }),
  );
}

export function deactivate(): void {
  // no-op
}
