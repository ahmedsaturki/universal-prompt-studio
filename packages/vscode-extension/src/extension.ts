import * as vscode from "vscode";
import { spawn } from "child_process";
import * as path from "path";

function cliPath(): string {
  return path.join(__dirname, "..", "..", "..", "cli", "dist", "index.js");
}

function runCli(args: string[], stdin: string, onDone: (out: string, err?: string) => void): void {
  const child = spawn("node", [cliPath(), ...args], { stdio: ["pipe", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (d) => (stdout += d.toString()));
  child.stderr.on("data", (d) => (stderr += d.toString()));
  child.on("error", (e) => onDone(stdout, e.message));
  child.on("close", () => onDone(stdout, stderr || undefined));
  child.stdin.write(stdin);
  child.stdin.end();
}

function getActiveText(): string | undefined {
  return vscode.window.activeTextEditor?.document.getText();
}

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Prompt Studio");

  const makeHandler = (cmd: string) => () => {
    const text = getActiveText();
    if (!text) {
      vscode.window.showWarningMessage("No active editor text.");
      return;
    }
    runCli([cmd], text, (out, err) => {
      output.clear();
      output.appendLine(out);
      if (err) output.appendLine(`ERROR: ${err}`);
      output.show(true);
    });
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("promptStudio.compile", makeHandler("compile")),
    vscode.commands.registerCommand("promptStudio.lint", makeHandler("lint")),
    vscode.commands.registerCommand("promptStudio.export", makeHandler("export")),
  );
}

export function deactivate(): void {
  // no-op
}
