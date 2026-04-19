import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const ingestTarget = process.env.INGEST_PROXY_TARGET ?? "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: ingestTarget, changeOrigin: true },
      "/healthz": { target: ingestTarget, changeOrigin: true },
    },
  },
});
