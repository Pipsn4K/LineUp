import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function serviceWorker(): Plugin {
  return {
    name: "lineup-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const assetPaths = Object.values(bundle)
        .filter((file) => file.type === "chunk" || file.fileName.endsWith(".css"))
        .map((file) => file.fileName)
        .sort();
      const worker = readFileSync(new URL("./pwa/service-worker.js", import.meta.url), "utf8");
      const assets = JSON.stringify(assetPaths);
      const version = createHash("sha256").update(assets).update(worker).digest("hex").slice(0, 16);

      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: `const buildVersion = "${version}";\nconst assetPaths = ${assets};\n${worker}`,
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_APP_BASE || "/",
  plugins: [react(), serviceWorker()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
  },
});
