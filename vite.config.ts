import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "node:path";

// `vite build` -> dist/ (served by server.mjs on localhost)
// `vite build --mode single` -> dist-single/index.html (one self-contained HTML file)
export default defineConfig(({ mode }) => {
  const single = mode === "single";
  return {
    base: "./",
    plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : [])],
    resolve: { alias: { "@": path.resolve(__dirname, "src") } },
    define: { __BUILD_TARGET__: JSON.stringify(single ? "file" : "server") },
    build: {
      outDir: single ? "dist-single" : "dist",
      assetsInlineLimit: single ? 100_000_000 : 4096,
      chunkSizeWarningLimit: 4000,
      cssCodeSplit: !single,
    },
    server: { port: 5173 },
  };
});
