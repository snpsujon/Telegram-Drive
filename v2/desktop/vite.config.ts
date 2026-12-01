import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const host = process.env.TAURI_DEV_HOST;
const uiSrc = path.resolve(__dirname, "../packages/ui/src");

export default defineConfig(async () => ({
  plugins: [react()],
  resolve: {
    alias: [
      { find: "@tgdrive/ui/file-types", replacement: path.join(uiSrc, "lib/file-types.ts") },
      { find: "@tgdrive/ui/format", replacement: path.join(uiSrc, "lib/format.ts") },
      { find: "@tgdrive/ui/drive", replacement: path.join(uiSrc, "drive/index.ts") },
      { find: "@tgdrive/ui/dashboard", replacement: path.join(uiSrc, "dashboard/index.ts") },
      { find: "@tgdrive/ui", replacement: path.join(uiSrc, "index.ts") },
    ],
  },
  optimizeDeps: {
    include: ["@tgdrive/ui"],
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
