import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: [
      "node_modules",
      "src/lib/admin-analytics-charts.test.ts",
      "src/lib/admin-simple.test.ts",
      "src/lib/admin-visuals.test.ts",
      "src/lib/anime-artwork.test.ts",
      "src/lib/anime-palette.test.ts",
      "src/lib/catalogue-cinema.test.ts",
      "src/lib/dyn-import-recovery.test.ts",
      "src/lib/error-capture.test.ts",
      "src/lib/heiwa-seasons.test.ts",
      "src/lib/hero-trailer-lifecycle.test.ts",
      "src/lib/nocturia-cinema-home.test.ts",
      "src/lib/nocturia-simplified.test.ts",
      "src/lib/poster-motion.test.ts",
      "src/lib/settings-cinema.test.ts",
      "src/lib/synopsis-fr.test.ts",
    ],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
