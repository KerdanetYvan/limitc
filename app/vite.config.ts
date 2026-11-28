/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const page = (name: string) =>
  fileURLToPath(new URL(`./${name}.html`, import.meta.url));

// Tauri attend un port fixe en développement.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    target: "es2022",
    // Pas d'images en data: URL : la CSP n'autorise que les fichiers servis par l'app.
    assetsInlineLimit: 0,
    // Trois pages : le widget, le flyout et le premier lancement.
    rollupOptions: {
      input: {
        widget: page("index"),
        flyout: page("flyout"),
        onboarding: page("onboarding"),
      },
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
