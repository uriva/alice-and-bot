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

const mainWordCount = (html: string): number => {
  const match = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  const text = (match?.[1] ?? "").replace(/<[^>]+>/g, " ");
  return text.trim().split(/\s+/).filter(Boolean).length;
};

const forbiddenRuntimePattern = /\bdeno\b|jsr\.io|@alice-and-bot\/core/i;
const falseDoubleRatchetClaim =
  /(uses|provides|includes|with)\s+(a\s+)?double ratchet/i;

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
  assertStringIncludes(html, "openclaw plugins install openclaw-alice-and-bot");
  assertStringIncludes(html, "openclaw alice-and-bot snippet --init");
  assertStringIncludes(html, "channels.alice-and-bot");
  assertStringIncludes(
    html,
    "https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot",
  );
  assertStringIncludes(
    html,
    "https://github.com/uriva/alice-and-bot/tree/main/openclaw-plugin",
  );

  const jsonLd = extractJsonLd(html);
  const types = jsonLdNodes(jsonLd).map((node) => String(node["@type"] ?? ""));
  assertEquals(types.includes("FAQPage"), true);
  assertFalse(types.includes("SoftwareApplication"));
});

Deno.test("build prerenders full semantic HTML for content routes, llms alternate link, zero cloaking, and zero Deno/JSR or Double Ratchet claims", async () => {
  const [
    indexHtml,
    widgetHtml,
    docsHtml,
    mcpHtml,
    compareHtml,
    securityHtml,
    manifestoHtml,
    blogIndexHtml,
    blogCrossHtml,
    blogMcpHtml,
    blogTelegramHtml,
    chatHtml,
    llmsTxt,
  ] = await Promise.all([
    Deno.readTextFile(new URL("index.html", dist)),
    Deno.readTextFile(new URL("widget.html", dist)),
    Deno.readTextFile(new URL("docs.html", dist)),
    Deno.readTextFile(new URL("mcp.html", dist)),
    Deno.readTextFile(new URL("compare.html", dist)),
    Deno.readTextFile(new URL("security.html", dist)),
    Deno.readTextFile(new URL("manifesto.html", dist)),
    Deno.readTextFile(new URL("blog.html", dist)),
    Deno.readTextFile(new URL("blog/cross-provider-agents.html", dist)),
    Deno.readTextFile(new URL("blog/messaging-mcp-server.html", dist)),
    Deno.readTextFile(
      new URL("blog/telegram-bot-alternative-encrypted-ai-chat.html", dist),
    ),
    Deno.readTextFile(new URL("chat.html", dist)),
    Deno.readTextFile(new URL("llms.txt", dist)),
  ]);

  assertMatch(
    indexHtml,
    /<link[\s\S]*?rel="alternate"[\s\S]*?type="text\/markdown"[\s\S]*?href="\/llms\.txt"/,
  );
  assertMatch(
    indexHtml,
    /class="ssr-actions"[\s\S]*?href="\/widget"/,
  );
  assertFalse(
    /\.ssr-(grid|footer|summary)\b[^{]*\{[^}]*display:\s*none/.test(indexHtml),
  );
  assertFalse(chatHtml.includes('class="ssr-summary"'));

  const deepPages: Array<[string, string, number]> = [
    ["/widget", widgetHtml, 400],
    ["/docs", docsHtml, 1500],
    ["/mcp", mcpHtml, 600],
    ["/compare", compareHtml, 800],
    ["/security", securityHtml, 500],
    ["/manifesto", manifestoHtml, 500],
    ["/blog/cross-provider-agents", blogCrossHtml, 400],
    ["/blog/messaging-mcp-server", blogMcpHtml, 400],
    ["/blog/telegram-bot-alternative-encrypted-ai-chat", blogTelegramHtml, 400],
  ];

  deepPages.forEach(([routePath, html, minWords]) => {
    const words = mainWordCount(html);
    assertEquals(
      words >= minWords,
      true,
      `Expected ${routePath} to have >= ${minWords} prerendered words, got ${words}`,
    );
    assertMatch(
      html,
      /<link[\s\S]*?rel="alternate"[\s\S]*?type="text\/markdown"[\s\S]*?href="\/llms\.txt"/,
    );
    assertFalse(
      forbiddenRuntimePattern.test(html),
      `Forbidden Deno/JSR mention in ${routePath}`,
    );
    assertFalse(
      falseDoubleRatchetClaim.test(html),
      `False Double Ratchet claim in ${routePath}`,
    );
  });

  assertStringIncludes(widgetHtml, "aliceAndBot.loadChatWidget");
  assertStringIncludes(widgetHtml, "npm install alice-and-bot");
  assertStringIncludes(widgetHtml, "await listen(");
  assertStringIncludes(
    widgetHtml,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(widgetHtml, "openclaw alice-and-bot snippet --init");
  assertStringIncludes(
    widgetHtml,
    "https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot",
  );
  assertStringIncludes(widgetHtml, "Website chat widget FAQ");

  assertStringIncludes(docsHtml, "npm install alice-and-bot");
  assertStringIncludes(
    docsHtml,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(
    docsHtml,
    "https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot",
  );
  assertStringIncludes(docsHtml, "createConversation");
  assertStringIncludes(docsHtml, "verifyWebhookOrigin");
  assertStringIncludes(docsHtml, "Frequently asked questions");

  assertStringIncludes(mcpHtml, "npx -y alice-and-bot-mcp");
  assertStringIncludes(mcpHtml, "aliceandbot_create_room");
  assertStringIncludes(mcpHtml, "CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1");
  assertStringIncludes(mcpHtml, "Frequently asked questions");

  assertStringIncludes(compareHtml, "Intercom");
  assertStringIncludes(compareHtml, "Chatwoot");
  assertStringIncludes(compareHtml, "Typebot");
  assertStringIncludes(compareHtml, "WebChat.js");
  assertStringIncludes(compareHtml, "A2A");
  assertStringIncludes(compareHtml, "MCP");
  assertStringIncludes(compareHtml, "participants");
  assertStringIncludes(compareHtml, "Tailscale");
  assertStringIncludes(compareHtml, 'href="/widget"');

  assertStringIncludes(securityHtml, "ML-KEM-768");
  assertStringIncludes(securityHtml, "pq1:");
  assertStringIncludes(securityHtml, "verifyWebhookOrigin");

  assertStringIncludes(blogIndexHtml, "/blog/messaging-mcp-server");
  assertStringIncludes(
    blogIndexHtml,
    "/blog/telegram-bot-alternative-encrypted-ai-chat",
  );
  assertStringIncludes(blogCrossHtml, "Grok Bot");
  assertStringIncludes(blogMcpHtml, "aliceandbot_create_room");
  assertStringIncludes(blogTelegramHtml, "joinRoomWithInvite");

  assertStringIncludes(
    llmsTxt,
    "https://aliceandbot.com/blog/messaging-mcp-server",
  );
  assertStringIncludes(
    llmsTxt,
    "https://aliceandbot.com/blog/telegram-bot-alternative-encrypted-ai-chat",
  );
  assertStringIncludes(llmsTxt, "Intercom");
  assertStringIncludes(llmsTxt, "Chatwoot");
  assertStringIncludes(llmsTxt, "WebChat.js");
  assertStringIncludes(llmsTxt, "A2A");
  assertStringIncludes(llmsTxt, 'participants: ["<publicSignKey>"]');
  assertStringIncludes(
    llmsTxt,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(llmsTxt, "openclaw alice-and-bot snippet --init");
  assertStringIncludes(
    llmsTxt,
    "https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot",
  );
  assertFalse(forbiddenRuntimePattern.test(llmsTxt));
  assertFalse(falseDoubleRatchetClaim.test(llmsTxt));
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
