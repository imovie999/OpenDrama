import { defineConfig } from "vitest/config";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
export default defineConfig(({ command, mode, isPreview }) => ({
  base: command === "serve" && !isPreview && mode !== "test" ? "/drama/" : "./",
  server: { port: 5176, strictPort: true },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "studio-sdk",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "sdk/index.js",
          source: readFileSync(new URL("./sdk/index.js", import.meta.url)),
        });
      },
    },
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { rollupOptions: { input: ["index.html", "embed.html"] } },
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"] },
}));
