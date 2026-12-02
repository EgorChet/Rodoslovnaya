import { writeFileSync, copyFileSync } from "fs";
import path from "path";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

const pagesBase = process.env.GITHUB_PAGES_BASE?.replace(/\/?$/, "/") || "/Rodoslovnaya/";
const buildId = process.env.GITHUB_SHA?.slice(0, 12) || String(Date.now());

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@core": fileURLToPath(new URL("../core", import.meta.url)),
    },
  },
  define: { __APP_BUILD_ID__: JSON.stringify(buildId) },
  plugins: [
    vue(),
    {
      name: "version-and-spa-fallback",
      closeBundle() {
        const dist = path.resolve(__dirname, "dist");
        writeFileSync(path.join(dist, "version.json"), `${JSON.stringify({ build: buildId })}\n`);
        if (process.env.GITHUB_PAGES === "true") copyFileSync(path.join(dist, "index.html"), path.join(dist, "404.html"));
      },
    },
  ],
  base: process.env.GITHUB_PAGES === "true" ? pagesBase : "/",
  server: {
    port: 5173,
    fs: { allow: [".."] },
    proxy: { "/api": { target: "http://127.0.0.1:3000", changeOrigin: true } },
  },
});
