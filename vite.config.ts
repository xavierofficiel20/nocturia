// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const nitroPreset =
  process.env["NITRO_PRESET"] || (process.env["VERCEL"] ? "vercel" : "node-server");

export default defineConfig({
  nitro: { preset: nitroPreset },
  tanstackStart: {
    // Redirect TanStack Start's bundled server and client entries to src/server.ts and src/client.tsx.
    // nitro/vite builds from this
    server: { entry: "server" },
    client: { entry: "client" },
    router: {
      routeFileIgnorePattern: "\\.(test|spec)\\.tsx?$",
    },
  },
  vite: {
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/history",
        "@tanstack/react-query",
        "@tanstack/react-router > @tanstack/react-store",
        "@tanstack/router-core",
        "@tanstack/router-core/ssr/client",
        "@tanstack/router-core/scroll-restoration-script",
        "cookie-es",
        "seroval",
        "seroval-plugins/web",
        "@radix-ui/react-dialog",
        "@radix-ui/react-slot",
        "@radix-ui/react-switch",
        "class-variance-authority",
        "clsx",
        "lucide-react",
        "motion/react",
        "recharts",
        "tailwind-merge",
        "zod",
      ],
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
      warmup: {
        clientFiles: [
          "./src/client.tsx",
          "./src/router.tsx",
          "./src/routes/__root.tsx",
          "./src/routes/index.tsx",
        ],
      },
    },
  },
});
