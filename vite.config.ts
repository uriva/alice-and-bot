import { defineConfig, type Plugin } from "vite";
import deno from "@deno/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type RouteMeta, routeMetaByPath } from "./landing/src/route-meta.ts";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const siteOrigin = "https://aliceandbot.com";

const escapeAttr = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const bootBlockPattern = /<!--SSR_BOOT_START-->[\s\S]*?<!--SSR_BOOT_END-->/;

const chatSplashMarkup = `<div
        id="app-boot-splash"
        class="app-splash"
        data-testid="app-splash"
        aria-label="Loading Alice&amp;Bot"
      >
        <img
          src="/icon.png"
          alt=""
          width="104"
          height="104"
          class="app-splash-logo app-splash-logo-light"
        />
        <img
          src="/icon-dark.png"
          alt=""
          width="104"
          height="104"
          class="app-splash-logo app-splash-logo-dark"
        />
        <span class="app-splash-wordmark">Alice&amp;Bot</span>
        <div class="app-splash-track" aria-hidden="true">
          <div class="app-splash-bar"></div>
        </div>
      </div>`;

const escapeJsonLd = (jsonLd: Record<string, unknown>) =>
  JSON.stringify(jsonLd, null, 2).replaceAll("</", "<\\/");

const routeShellMarkup = (meta: RouteMeta, summaryHtml: string) =>
  `<div id="app-boot-splash" class="ssr-shell ssr-doc" data-testid="app-splash">
        <header class="ssr-header">
          <div class="ssr-header-inner">
            <a href="/" class="ssr-brand">
              <img src="/icon-alice.png" alt="" width="32" height="32" />
              <span>Alice&amp;Bot</span>
            </a>
            <nav class="ssr-nav" aria-label="Primary">
              <a href="/docs">Docs</a>
              <a href="/mcp">MCP</a>
              <a href="/widget">Widget</a>
              <a href="/compare">Compare</a>
              <a href="/blog">Blog</a>
              <a href="/security">Security</a>
              <a href="/manifesto">Manifesto</a>
              <a href="/chat">Messenger</a>
            </nav>
          </div>
        </header>
        <main class="ssr-main">
          <h1>${escapeHtml(meta.heading)}</h1>
          <p class="ssr-lead">${escapeHtml(meta.description)}</p>
          <div class="ssr-actions">
            <a href="/chat" class="ssr-btn-primary">Open Messenger</a>
            <a href="/docs" class="ssr-btn-secondary">Docs &amp; SDK</a>
            <a href="/mcp" class="ssr-btn-secondary">Connect via MCP</a>
            <a href="/widget" class="ssr-btn-secondary">Chat Widget</a>
          </div>
          ${summaryHtml}
        </main>
      </div>`;

const notFoundHtml = () =>
  `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="referrer" content="no-referrer" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="robots" content="noindex" />
    <title>404 - Page Not Found - Alice&amp;Bot</title>
    <meta name="description" content="The page you are looking for does not exist on Alice&amp;Bot." />
    <link rel="icon" type="image/png" href="/icon-alice.png" />
    <meta name="color-scheme" content="light dark" />
    <script>
      try {
        var t = localStorage.getItem("theme");
        var d = t === "dark" ||
          (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
        if (d) document.documentElement.classList.add("dark");
      } catch (_) {}
    </script>
    <style>
      html, body { margin: 0; padding: 0; width: 100%; min-height: 100vh; }
      body {
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #f6f4ee;
        color: #181715;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 24px;
        box-sizing: border-box;
        text-align: center;
      }
      html.dark body { background: #0c0c0b; color: #f3f1ea; }
      main { max-width: 480px; }
      h1 { font-size: 2rem; font-weight: 800; letter-spacing: -0.03em; margin: 0 0 12px; }
      p { font-size: 1rem; line-height: 1.6; color: #5c5851; margin: 0 0 24px; }
      html.dark p { color: #a8a298; }
      .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
      a {
        display: inline-flex;
        align-items: center;
        padding: 10px 18px;
        border-radius: 999px;
        font-size: 14px;
        font-weight: 600;
        text-decoration: none;
      }
      .primary { background: #181715; color: #faf9f5; }
      html.dark .primary { background: #f3f1ea; color: #181715; }
      .secondary { background: #ffffff; color: #181715; border: 1px solid #d6d2c7; }
      html.dark .secondary { background: #171614; color: #f3f1ea; border-color: #2e2d28; }
    </style>
  </head>
  <body>
    <main>
      <h1>404 - Page Not Found</h1>
      <p>The page you are looking for does not exist.</p>
      <nav class="actions" aria-label="Recovery links">
        <a href="/" class="primary">Go to Home</a>
        <a href="/chat" class="secondary">Open Messenger</a>
        <a href="/docs" class="secondary">Docs</a>
        <a href="/mcp" class="secondary">MCP</a>
      </nav>
    </main>
  </body>
</html>
`;

const withRouteMeta = (
  html: string,
  routePath: string,
  meta: RouteMeta,
  summaryHtml: string,
) => {
  const canonicalUrl = `${siteOrigin}${meta.canonicalPath ?? routePath}`;
  const titleAttr = escapeAttr(meta.title);
  const descAttr = escapeAttr(meta.description);
  const ogTypeAttr = escapeAttr(meta.ogType ?? "website");
  const bootMarkup = routePath === "/chat"
    ? chatSplashMarkup
    : routeShellMarkup(meta, summaryHtml);
  const withHead = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${titleAttr}</title>`)
    .replace(
      /(<meta\s+name="description"\s+content=")[\s\S]*?(")/,
      `$1${descAttr}$2`,
    )
    .replace(
      /(<link\s+rel="canonical"\s+href=")[\s\S]*?(")/,
      `$1${canonicalUrl}$2`,
    )
    .replace(
      /(<meta\s+property="og:type"\s+content=")[\s\S]*?(")/,
      `$1${ogTypeAttr}$2`,
    )
    .replace(
      /(<meta\s+property="og:url"\s+content=")[\s\S]*?(")/,
      `$1${canonicalUrl}$2`,
    )
    .replace(
      /(<meta\s+property="og:title"\s+content=")[\s\S]*?(")/,
      `$1${titleAttr}$2`,
    )
    .replace(
      /(<meta\s+property="og:description"\s+content=")[\s\S]*?(")/,
      `$1${descAttr}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:title"\s+content=")[\s\S]*?(")/,
      `$1${titleAttr}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:description"\s+content=")[\s\S]*?(")/,
      `$1${descAttr}$2`,
    )
    .replace(bootBlockPattern, bootMarkup);
  return meta.jsonLd
    ? withHead.replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      `<script type="application/ld+json">\n${
        escapeJsonLd(meta.jsonLd)
      }\n    </script>`,
    )
    : withHead;
};

const loadRouteSummaryRenderer = async (): Promise<
  (routePath: string, meta: RouteMeta) => string
> => {
  const moduleUrl = new URL("./landing/src/ssr-content.ts", import.meta.url)
    .href;
  const mod = await import(moduleUrl);
  return mod.renderRouteSummaryHtml;
};

const spaFallback = (): Plugin => ({
  name: "spa-fallback-404",
  closeBundle: async () => {
    const distDir = resolve(__dirname, "landing/dist");
    const src = resolve(distDir, "index.html");
    if (!existsSync(src)) {
      console.warn(
        "spaFallback: index.html not found, skipping route HTML generation",
      );
      return;
    }
    writeFileSync(resolve(distDir, "404.html"), notFoundHtml());
    const renderRouteSummaryHtml = await loadRouteSummaryRenderer();
    const indexHtml = readFileSync(src, "utf8");
    Object.entries(routeMetaByPath)
      .filter(([routePath]) => routePath !== "/")
      .forEach(([routePath, meta]) => {
        const outputPath = resolve(distDir, `${routePath.slice(1)}.html`);
        mkdirSync(dirname(outputPath), { recursive: true });
        writeFileSync(
          outputPath,
          withRouteMeta(
            indexHtml,
            routePath,
            meta,
            renderRouteSummaryHtml(routePath, meta),
          ),
        );
      });
  },
});

const buildServiceWorker = (): Plugin => ({
  name: "build-service-worker",
  buildStart: async () => {
    const cmd = new Deno.Command("deno", {
      args: [
        "bundle",
        "--platform",
        "browser",
        "--format",
        "iife",
        "--minify",
        resolve(__dirname, "landing/src/sw-entry.ts"),
        "--output",
        resolve(__dirname, "landing/public/sw.js"),
      ],
    });
    const out = await cmd.output();
    if (!out.success) {
      throw new Error(new TextDecoder().decode(out.stderr));
    }
  },
});

const pinnedPqHybrid = resolve(
  __dirname,
  "node_modules/.deno/@noble+post-quantum@0.5.4/node_modules/@noble/post-quantum/hybrid.js",
);

export default defineConfig({
  root: "./landing",
  server: { port: 3000, allowedHosts: true },
  resolve: existsSync(pinnedPqHybrid)
    ? { alias: { "@noble/post-quantum/hybrid.js": pinnedPqHybrid } }
    : undefined,
  plugins: [buildServiceWorker(), deno(), tailwindcss(), spaFallback()],
  build: { sourcemap: true, outDir: resolve(__dirname, "landing/dist") },
});
