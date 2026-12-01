import { contextBridge, ipcRenderer } from "electron";

/**
 * Expose limited, safe APIs to the renderer via contextBridge.
 * Run with contextIsolation: true in BrowserWindow.
 */
contextBridge.exposeInMainWorld("electronAPI", {
  /**
   * Check if the API server is healthy via the /health endpoint.
   */
  checkHealth: (): Promise<boolean> => {
    return new Promise((resolve) => {
      fetch("http://localhost:3000/health")
        .then((res) => res.json())
        .then((data) => resolve(data.status === "healthy"))
        .catch(() => resolve(false));
    });
  },

  /**
   * Request the application to quit.
   */
  quit: (): void => {
    ipcRenderer.send("app-quit");
  },
});
