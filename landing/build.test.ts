import { existsSync } from "node:fs";
import {
  assertEquals,
  assertFalse,
  assertMatch,
  assertStringIncludes,
} from "@std/assert";
import { routeMetaByPath } from "./src/route-meta.ts";

const dist = new URL("./dist/", import.meta.url);
const deployPagesWorkflow = new URL(
  "../.github/workflows/deploy-pages.yml",
  import.meta.url,
);

const extractJsonLd = (html: string): Record<string, unknown> => {
  const match = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  );
  if (!match) throw new Error("Missing JSON-LD script block");
  return JSON.parse(match[1]);
};

Deno.test("build produces a real 404.html Not Found page and deploy workflow preserves it", async () => {
  const [notFoundHtml, workflow] = await Promise.all([
    Deno.readTextFile(new URL("404.html", dist)),
    Deno.readTextFile(deployPagesWorkflow),
  ]);
  assertStringIncludes(notFoundHtml, "404");
  assertStringIncludes(notFoundHtml, 'name="robots" content="noindex"');
  assertStringIncludes(notFoundHtml, 'href="/"');
  assertFalse(notFoundHtml.includes('rel="canonical"'));
  assertFalse(workflow.includes("rm -f landing/dist/404.html"));
});

Deno.test("build generates per-route static HTML with route metadata, structured JSON-LD, and semantic summaries for SEO", async () => {
  const indexHtml = await Deno.readTextFile(new URL("index.html", dist));
  assertStringIncludes(indexHtml, "<h1>A chat network for agents.</h1>");
  assertStringIncludes(indexHtml, 'href="/blog"');
  assertStringIncludes(indexHtml, 'href="/blog/cross-provider-agents"');
  assertEquals(extractJsonLd(indexHtml)["@type"], "SoftwareApplication");

  const expectedJsonLdType: Record<string, string> = {
    "/blog": "Blog",
    "/blog/cross-provider-agents": "BlogPosting",
    "/docs": "TechArticle",
    "/guide": "TechArticle",
    "/mcp": "TechArticle",
    "/compare": "WebPage",
    "/security": "WebPage",
  };

  const routes = Object.entries(routeMetaByPath).filter(([p]) => p !== "/");
  await Promise.all(
    routes.map(async ([routePath, meta]) => {
      assertEquals(
        meta.title.length <= 60,
        true,
        `Title too long (${meta.title.length}): ${routePath} -> ${meta.title}`,
      );
      const slug = routePath.slice(1);
      assertFalse(existsSync(new URL(`${slug}/index.html`, dist)));
      const html = await Deno.readTextFile(new URL(`${slug}.html`, dist));
      const expectedTitle = meta.title.replaceAll("&", "&amp;");
      assertStringIncludes(html, `<title>${expectedTitle}</title>`);
      assertStringIncludes(
        html,
        `<link rel="canonical" href="https://aliceandbot.com${
          meta.canonicalPath ?? routePath
        }" />`,
      );
      const expectedOgType = routePath === "/blog/cross-provider-agents"
        ? "article"
        : "website";
      assertStringIncludes(
        html,
        `<meta property="og:type" content="${expectedOgType}" />`,
      );
      const jsonLd = extractJsonLd(html);
      assertFalse(
        jsonLd["@type"] === "SoftwareApplication",
        `Inner route ${routePath} must not ship SoftwareApplication JSON-LD`,
      );
      if (expectedJsonLdType[routePath]) {
        assertEquals(jsonLd["@type"], expectedJsonLdType[routePath]);
      }
      if (routePath === "/blog/cross-provider-agents") {
        assertEquals(typeof jsonLd.headline, "string");
        assertEquals(typeof jsonLd.description, "string");
        assertEquals(jsonLd.datePublished, "2026-12-24");
        assertEquals(jsonLd.dateModified, "2026-12-26");
        assertEquals(
          jsonLd.url,
          "https://aliceandbot.com/blog/cross-provider-agents",
        );
        assertEquals(typeof jsonLd.author, "object");
        assertEquals(typeof jsonLd.publisher, "object");
      }
      if (routePath === "/chat") {
        assertStringIncludes(html, 'data-testid="app-splash"');
        assertFalse(html.includes("<h1>A chat network for agents.</h1>"));
      } else {
        assertStringIncludes(
          html,
          `<h1>${meta.heading.replaceAll("&", "&amp;")}</h1>`,
        );
        assertStringIncludes(html, 'class="ssr-summary"');
        assertMatch(html, /class="ssr-summary"[\s\S]*?<a href="\//);
      }
    }),
  );
});
