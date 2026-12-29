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

const jsonLdNodes = (
  jsonLd: Record<string, unknown>,
): Record<string, unknown>[] => {
  const raw = Array.isArray(jsonLd["@graph"]) ? jsonLd["@graph"] : [jsonLd];
  return raw.filter((item): item is Record<string, unknown> =>
    typeof item === "object" && item !== null
  );
};

const articleDatesByRoute: Record<
  string,
  { published: string; modified: string }
> = {
  "/blog/cross-provider-agents": {
    published: "2026-12-24",
    modified: "2026-12-26",
  },
  "/blog/messaging-mcp-server": {
    published: "2026-12-28",
    modified: "2026-12-28",
  },
  "/blog/telegram-bot-alternative-encrypted-ai-chat": {
    published: "2026-12-28",
    modified: "2026-12-28",
  },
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

  const expectedJsonLdTypes: Record<string, string[]> = {
    "/blog": ["Blog"],
    "/blog/cross-provider-agents": ["BlogPosting"],
    "/blog/messaging-mcp-server": ["BlogPosting"],
    "/blog/telegram-bot-alternative-encrypted-ai-chat": ["BlogPosting"],
    "/docs": ["TechArticle", "FAQPage"],
    "/guide": ["TechArticle", "FAQPage"],
    "/mcp": ["TechArticle", "FAQPage"],
    "/compare": ["WebPage"],
    "/security": ["WebPage"],
    "/widget": ["WebPage", "FAQPage"],
  };

  const routes = Object.entries(routeMetaByPath).filter(([p]) => p !== "/");
  assertEquals(
    Object.keys(articleDatesByRoute).every((path) => path in routeMetaByPath),
    true,
  );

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
      const articleDates = articleDatesByRoute[routePath];
      const expectedOgType = articleDates ? "article" : "website";
      assertStringIncludes(
        html,
        `<meta property="og:type" content="${expectedOgType}" />`,
      );
      const jsonLd = extractJsonLd(html);
      const nodes = jsonLdNodes(jsonLd);
      const types = nodes.map((node) => String(node["@type"] ?? ""));
      assertFalse(
        types.includes("SoftwareApplication"),
        `Inner route ${routePath} must not ship SoftwareApplication JSON-LD`,
      );
      if (expectedJsonLdTypes[routePath]) {
        expectedJsonLdTypes[routePath].forEach((expectedType) => {
          assertEquals(
            types.includes(expectedType),
            true,
            `Expected ${expectedType} JSON-LD on ${routePath}, got ${
              types.join(", ")
            }`,
          );
        });
      }
      if (types.includes("FAQPage")) {
        const faq = nodes.find((node) => node["@type"] === "FAQPage");
        const mainEntity = Array.isArray(faq?.mainEntity) ? faq.mainEntity : [];
        assertEquals(mainEntity.length >= 2, true);
      }
      if (articleDates) {
        assertEquals(typeof jsonLd.headline, "string");
        assertEquals(typeof jsonLd.description, "string");
        assertEquals(jsonLd.datePublished, articleDates.published);
        assertEquals(jsonLd.dateModified, articleDates.modified);
        assertEquals(jsonLd.url, `https://aliceandbot.com${routePath}`);
        assertEquals(typeof jsonLd.author, "object");
        assertEquals(typeof jsonLd.publisher, "object");
        assertFalse(/\bdeno\b|jsr\.io|@alice-and-bot\/core/i.test(html));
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

Deno.test("build prerenders /widget flat HTML with participants API, FAQPage JSON-LD, and internal links", async () => {
  assertFalse(existsSync(new URL("widget/index.html", dist)));
  const html = await Deno.readTextFile(new URL("widget.html", dist));

  assertStringIncludes(
    html,
    '<link rel="canonical" href="https://aliceandbot.com/widget" />',
  );
  assertStringIncludes(html, '<a href="/widget">Widget</a>');
  assertStringIncludes(html, "participants:");
  assertFalse(html.includes("dialingTo"));
  assertFalse(/\bdeno\b|jsr\.io|@alice-and-bot\/core/i.test(html));
  assertStringIncludes(html, 'href="/docs"');
  assertStringIncludes(html, 'href="/mcp"');
  assertStringIncludes(html, 'href="/security"');
  assertStringIncludes(html, 'href="/chat"');
  assertStringIncludes(html, 'href="/chat?newRoom=1"');
  assertStringIncludes(html, "suggestedMessages");
  assertStringIncludes(html, "initialMessage");

  const jsonLd = extractJsonLd(html);
  const types = jsonLdNodes(jsonLd).map((node) => String(node["@type"] ?? ""));
  assertEquals(types.includes("FAQPage"), true);
  assertFalse(types.includes("SoftwareApplication"));
});

Deno.test("build emits /.well-known/ai-catalog.json conforming to AI Catalog and PulseMCP schema", async () => {
  const [rawCatalog, headers, indexHtml] = await Promise.all([
    Deno.readTextFile(new URL(".well-known/ai-catalog.json", dist)),
    Deno.readTextFile(new URL("_headers", dist)),
    Deno.readTextFile(new URL("index.html", dist)),
  ]);

  assertFalse(
    /\bdeno\b|jsr\.io|@alice-and-bot\/core|double ratchet/i.test(rawCatalog),
  );
  assertStringIncludes(rawCatalog, "X-Wing");
  assertStringIncludes(rawCatalog, "ML-KEM-768");
  assertStringIncludes(rawCatalog, "X25519");
  assertStringIncludes(rawCatalog, "AES-256-GCM");

  const catalog = JSON.parse(rawCatalog);
  assertEquals(catalog.specVersion, "1.0");
  assertEquals(catalog.host.displayName, "Alice&Bot");
  assertEquals(catalog.host.identifier, "https://aliceandbot.com");
  assertEquals(catalog.host.documentationUrl, "https://aliceandbot.com/mcp");
  assertEquals(Array.isArray(catalog.entries), true);
  assertEquals(catalog.entries.length, 5);

  const ids = new Set<string>();
  for (const item of catalog.entries) {
    assertMatch(item.identifier, /^urn:air:aliceandbot\.com:[^:]+(:[^:]+)?$/);
    assertFalse(ids.has(item.identifier));
    ids.add(item.identifier);
    assertEquals(("url" in item) !== ("data" in item), true);
    assertEquals(
      Array.isArray(item.representativeQueries) &&
        item.representativeQueries.length >= 2 &&
        item.representativeQueries.length <= 5,
      true,
    );
  }

  const [entry] = catalog.entries;
  assertEquals(entry.identifier, "urn:air:aliceandbot.com:alice-and-bot:mcp");
  assertEquals(entry.type, "application/mcp-server+json");
  assertEquals("url" in entry, false);
  assertEquals(typeof entry.data, "object");
  assertEquals(entry.version, entry.data.version);
  assertEquals(entry.data.name, "io.github.uriva/alice-and-bot");
  assertEquals(entry.data.websiteUrl, "https://aliceandbot.com/mcp");
  assertEquals(
    entry.data.repository.url,
    "https://github.com/uriva/alice-and-bot",
  );
  assertEquals(entry.data.description.length <= 100, true);
  assertEquals(entry.data.packages[0].registryType, "npm");
  assertEquals(entry.data.packages[0].identifier, "alice-and-bot-mcp");
  assertEquals(entry.data.packages[0].transport.type, "stdio");
  assertEquals(
    entry.extensions["com.aliceandbot/links"].widget,
    "https://aliceandbot.com/widget",
  );
  assertEquals(
    ids.has("urn:air:aliceandbot.com:alice-and-bot:skill"),
    true,
  );
  assertEquals(ids.has("urn:air:aliceandbot.com:docs:web"), true);
  assertEquals(ids.has("urn:air:aliceandbot.com:widget:web"), true);
  assertEquals(ids.has("urn:air:aliceandbot.com:llms-txt:docs"), true);

  assertStringIncludes(headers, "/.well-known/ai-catalog.json");
  assertStringIncludes(
    headers,
    "Content-Type: application/ai-catalog+json; charset=utf-8",
  );
  assertStringIncludes(headers, "Access-Control-Allow-Origin: *");
  assertStringIncludes(
    indexHtml,
    'rel="ai-catalog"',
  );
});
