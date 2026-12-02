import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import * as fs from "fs";
import * as path from "path";

/**
 * Vite plugin: inject all build assets into the service worker pre-cache list.
 * Runs in closeBundle after Vite writes dist/, reads the generated assets,
 * and rewrites dist/service-worker.js to include them in ASSETS_TO_CACHE.
 */
function injectAssetsIntoSW() {
  return {
    name: "inject-assets-into-sw",
    closeBundle() {
      const distDir = path.resolve(__dirname, "dist");
      const swPath = path.join(distDir, "service-worker.js");

      if (!fs.existsSync(swPath)) {
        console.warn(
          "[inject-assets-into-sw] service-worker.js not found in dist, skipping",
        );
        return;
      }

      // Collect all hashed assets under dist/assets
      const assetsDir = path.join(distDir, "assets");
      let assetFiles: string[] = [];
      if (fs.existsSync(assetsDir)) {
        assetFiles = fs
          .readdirSync(assetsDir)
          .filter(
            (f) =>
              f.endsWith(".js") ||
              f.endsWith(".css") ||
              f.endsWith(".wasm") ||
              f.endsWith(".map"),
          )
          .map((f) => "/assets/" + f);
      }

      // Also include index.html and favicon if present
      const rootFiles = ["/", "/index.html", "/favicon.ico"];

      const allAssets = [...rootFiles, ...assetFiles].sort();

      let swContent = fs.readFileSync(swPath, "utf-8");

      // Replace the ASSETS_TO_CACHE array declaration (handles with/without semicolon)
      const newAssetsArray = allAssets.map((a) => `  '${a}'`).join(",\n");
      const replacement = `const ASSETS_TO_CACHE = [\n${newAssetsArray}\n]`;

      const replaced = swContent.replace(
        /const ASSETS_TO_CACHE\s*=\s*\[[\s\S]*?\](?:\s*;)?/,
        replacement,
      );

      if (replaced === swContent) {
        console.warn(
          "[inject-assets-into-sw] ASSETS_TO_CACHE pattern not found, skipping",
        );
        return;
      }

      fs.writeFileSync(swPath, replaced);
      console.log(
        `[inject-assets-into-sw] Injected ${allAssets.length} assets into service worker pre-cache`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), injectAssetsIntoSW()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    // Exact hosts only, supplied per environment (no blanket allowlist).
    allowedHosts: process.env.VITE_ALLOWED_HOSTS
      ? process.env.VITE_ALLOWED_HOSTS.split(",")
      : undefined,
    // The browser calls /v1 on its own origin; the dev server forwards it to
    // the API. Keeps the app same-origin (no CORS, no hardcoded host).
    proxy: {
      "/v1": {
        target: process.env.PROMPT_STUDIO_API_URL || "http://127.0.0.1:3100",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      output: {
        // Phase 9.5: Split vendor libraries so app code changes don't invalidate
        // the cached vendor chunks, and keep the initial entry chunk lean.
        manualChunks: {
          "react-vendor": ["react", "react-dom"],
          "state-vendor": ["zustand", "immer"],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": "/src",
      "@prompt-studio/core": path.resolve(__dirname, "../core/src"),
    },
  },
});
