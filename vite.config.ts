/// <reference types="vitest/config" />
import { existsSync } from "node:fs"
import { fileURLToPath, URL } from "node:url"

import devServer from "@hono/vite-dev-server"
import solid from "@solidjs/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { cn as cnTables } from "cn/vite"
import { routePathFromFile } from "filesystem-routing"
import { fileRoutes } from "filesystem-routing/vite"
import { defineConfig, type Plugin } from "vite"

// The dev API reads process.env like the deployed function does.
if (existsSync(".env")) {
  process.loadEnvFile()
}

// The map is the page nearly everyone lands on, so its route chunk and the
// chunks it imports download alongside the entry instead of after it runs.
function preloadMapRoute(): Plugin {
  return {
    name: "preload-map-route",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, { bundle }) {
        const chunks = new Map(
          Object.values(bundle ?? {}).flatMap((c) =>
            c.type === "chunk" ? [[c.fileName, c]] : [],
          ),
        )

        const route = [...chunks.values()].find(
          (c) =>
            c.isDynamicEntry &&
            c.moduleIds.some((id) => id.includes("/src/routes/index.tsx")),
        )

        const files = new Set<string>()

        const add = (fileName: string) => {
          const chunk = chunks.get(fileName)

          if (chunk && !chunk.isEntry && !files.has(fileName)) {
            files.add(fileName)

            for (const dep of chunk.imports) {
              add(dep)
            }
          }
        }

        if (route) {
          add(route.fileName)
        }

        return [...files].map((file) => ({
          tag: "link",
          attrs: { rel: "modulepreload", crossorigin: true, href: `/${file}` },
          injectTo: "head",
        }))
      },
    },
  }
}

export default defineConfig(({ mode }) => ({
  build: {
    target: "es2023",
  },
  plugins: [
    // Tests sit beside their routes without becoming pages.
    fileRoutes({
      toPath: (file) =>
        file.endsWith(".test") ? undefined : routePathFromFile(file),
    }),
    solid(),
    tailwindcss(),
    preloadMapRoute(),
    // Compiles merge tables for only the classes we use, into src/lib.
    cnTables({ content: ["src/**/*.{ts,tsx}"], out: "src/lib/cn-tables.ts" }),
    // Serves the Hono app for /api in dev; everything else falls through to
    // Vite, as Vercel's rewrites do in production.
    mode !== "test" &&
      devServer({
        entry: "server/index.ts",
        exclude: [/^(?!\/api(?:\/|$))/u],
        injectClientScript: false,
      }),
  ],
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("src", import.meta.url)),
    },
  },
  test: {
    clearMocks: true,
    environment: "happy-dom",
    projects: [
      {
        extends: true,
        test: {
          name: "client",
          globals: true,
          include: ["src/**/*.test.{ts,tsx}"],
          setupFiles: "./src/test/setup.ts",
          pool: "threads",
        },
      },
      {
        test: {
          name: "server",
          environment: "node",
          include: ["server/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "scripts",
          environment: "node",
          include: ["scripts/**/*.test.ts"],
        },
      },
    ],
  },
}))
