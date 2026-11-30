import { app, BrowserWindow, ipcMain } from "electron";
import { spawn, ChildProcess } from "child_process";
import * as path from "path";
import * as url from "url";
import * as http from "http";

/**
 * API Server configuration
 * The web-app expects the API at http://localhost:3000
 * The Vite dev server runs at http://localhost:3001
 */
const API_PORT = Number(process.env.API_PORT || 3000);
const VITE_PORT = process.env.VITE_PORT || "3001";
const API_SCRIPT = path.resolve(__dirname, "..", "api", "dist", "server.js");

let apiProcess: ChildProcess | null = null;
let mainWindow: BrowserWindow | null = null;
let isQuitting = false;

/**
 * Poll the API /health endpoint until it responds healthy (or we time out).
 * Returns true when the API is reachable, false on timeout.
 */
function waitForApiHealthy(timeoutMs = 15000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  const probe = (): Promise<boolean> =>
    isApiHealthy().then((ok) => {
      if (ok) return true;
      if (Date.now() > deadline) return false;
      return new Promise((resolve) => setTimeout(() => resolve(probe()), 300));
    });
  return probe();
}

/**
 * One-shot health check against the API /health endpoint.
 */
function isApiHealthy(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${API_PORT}/health`, (res) => {
      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed.status === "healthy");
        } catch {
          resolve(false);
        }
      });
    });
    req.on("error", () => resolve(false));
    req.setTimeout(3000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

/**
 * Start the API server as a child process if it is not already running.
 */
async function startApiServer(): Promise<void> {
  if (await isApiHealthy()) {
    // An external API instance is already serving on this port - reuse it.
    return;
  }

  apiProcess = spawn("node", [API_SCRIPT], {
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      PORT: String(API_PORT),
      RATE_LIMIT_MAX_REQUESTS: "100000",
      RATE_LIMIT_BURST_LIMIT: "100000",
    },
    windowsHide: true,
  });

  apiProcess.stdout?.on("data", (data) => {
    console.log(`[api] ${data}`);
  });

  apiProcess.stderr?.on("data", (data) => {
    console.error(`[api:err] ${data}`);
  });

  apiProcess.on("exit", (code) => {
    console.log(`[api] exited with code ${code}`);
    apiProcess = null;
    if (!isQuitting && mainWindow) {
      mainWindow.close();
    }
  });
}

/**
 * Stop the child API process, if we own it.
 */
function stopApiServer(): void {
  isQuitting = true;
  if (apiProcess) {
    const proc = apiProcess;
    apiProcess = null;
    try {
      proc.kill();
    } catch {
      /* already terminated */
    }
  }
}

/**
 * Create the main application window.
 */
function createWindow(): void {
  if (mainWindow) {
    mainWindow.focus();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: "Universal Prompt Studio",
    backgroundColor: "#0f172a",
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  // Open external links in the system browser, never in-app.
  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (targetUrl.startsWith("http")) {
      void import("electron").then(({ shell }) =>
        shell.openExternal(targetUrl),
      );
    }
    return { action: "deny" };
  });

  const isDev = process.env.NODE_ENV === "development";
  if (isDev) {
    void mainWindow.loadURL(`http://localhost:${VITE_PORT}`);
    mainWindow.webContents.openDevTools();
  } else {
    const appUrl = url.format({
      pathname: path.join(__dirname, "..", "web-app", "dist", "index.html"),
      protocol: "file:",
      slashes: true,
    });
    void mainWindow.loadURL(appUrl);
  }

  mainWindow.on("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(async () => {
  await startApiServer();
  createWindow();

  ipcMain.on("app-quit", () => {
    app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  stopApiServer();
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("will-quit", () => {
  stopApiServer();
});
