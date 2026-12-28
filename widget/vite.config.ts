import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import deno from "@deno/vite-plugin";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const pinnedPqHybrid = resolve(
  __dirname,
  "../node_modules/.deno/@noble+post-quantum@0.5.4/node_modules/@noble/post-quantum/hybrid.js",
);

export default defineConfig({
  root: "./",
  server: { port: 3000, allowedHosts: true },
  resolve: existsSync(pinnedPqHybrid)
    ? { alias: { "@noble/post-quantum/hybrid.js": pinnedPqHybrid } }
    : undefined,
  plugins: [deno()],
  build: {
    sourcemap: true,
    outDir: "dist",
    lib: {
      entry: "src/entry.ts",
      name: "aliceAndBot",
      fileName: "widget",
      formats: ["iife"],
    },
  },
});
