import { existsSync } from "node:fs";
import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import {
  blogCrossProviderAgentsPath,
  blogMessagingMcpServerPath,
  blogPath,
  blogTelegramBotAlternativePath,
  comparePath,
  docsPath,
  mcpGuidePath,
  securityPath,
} from "./src/paths.ts";
import { routeMetaByPath } from "./src/route-meta.ts";
import { blogPosts } from "./src/blog.ts";

const pathsUrl = new URL("./src/paths.ts", import.meta.url);
const routeMetaUrl = new URL("./src/route-meta.ts", import.meta.url);
const mainUrl = new URL("./src/main.ts", import.meta.url);
const headerUrl = new URL("./src/header.ts", import.meta.url);
const footerUrl = new URL("./src/footer.ts", import.meta.url);
const indexUrl = new URL("./index.html", import.meta.url);
const landingUrl = new URL("./src/landing.ts", import.meta.url);
const compareUrl = new URL("./src/compare.ts", import.meta.url);
const guideUrl = new URL("./src/guide.ts", import.meta.url);
const mcpGuideUrl = new URL("./src/mcp-guide.ts", import.meta.url);
const securityUrl = new URL("./src/security.ts", import.meta.url);
const llmsUrl = new URL("./public/llms.txt", import.meta.url);
const blogTsUrl = new URL("./src/blog.ts", import.meta.url);
const blogArtTsUrl = new URL("./src/blog-art.ts", import.meta.url);
const oldPostMdUrl = new URL(
  "./src/blog/cross-provider-agents.md",
  import.meta.url,
);
const sitemapUrl = new URL("./public/sitemap.xml", import.meta.url);

const bannedColors = [
  "#78736a",
  "#8c867c",
  "#b06d3b",
  "#71717a",
  "emerald-",
  "green-",
  "#1ea952",
];

const bannedVoicePhrases = [
  "here's the thing",
  "it's not ",
  "essentially",
  "fundamentally",
  "at the end of the day",
  "it goes without saying",
];

const jsonLdGraphTypes = (jsonLd?: Record<string, unknown>): string[] => {
  if (!jsonLd) return [];
  const graph = Array.isArray(jsonLd["@graph"]) ? jsonLd["@graph"] : [jsonLd];
  return graph
    .map((entry) =>
      entry && typeof entry === "object" && "@type" in entry
        ? String(entry["@type"])
        : ""
    )
    .filter((type) => type.length > 0);
};

Deno.test("blog routes are wired across paths, meta, router, header, footer, and sitemap", async () => {
  const [pathsTs, routeMetaTs, mainTs, headerTs, footerTs, sitemapXml] =
    await Promise.all([
      Deno.readTextFile(pathsUrl),
      Deno.readTextFile(routeMetaUrl),
      Deno.readTextFile(mainUrl),
      Deno.readTextFile(headerUrl),
      Deno.readTextFile(footerUrl),
      Deno.readTextFile(sitemapUrl),
    ]);

  assertEquals(blogPath, "/blog");
  assertEquals(blogCrossProviderAgentsPath, "/blog/cross-provider-agents");
  assertEquals(blogMessagingMcpServerPath, "/blog/messaging-mcp-server");
  assertEquals(
    blogTelegramBotAlternativePath,
    "/blog/telegram-bot-alternative-encrypted-ai-chat",
  );
  assertStringIncludes(pathsTs, "export const blogPath");
  assertStringIncludes(pathsTs, "export const blogCrossProviderAgentsPath");
  assertStringIncludes(pathsTs, "export const blogMessagingMcpServerPath");
  assertStringIncludes(pathsTs, "export const blogTelegramBotAlternativePath");
  assertStringIncludes(routeMetaTs, "[blogPath]");
  assertStringIncludes(routeMetaTs, "[blogCrossProviderAgentsPath]");
  assertStringIncludes(routeMetaTs, "[blogMessagingMcpServerPath]");
  assertStringIncludes(routeMetaTs, "[blogTelegramBotAlternativePath]");
  assertStringIncludes(mainTs, "blogPath");
  assertStringIncludes(mainTs, "blogCrossProviderAgentsPath");
  assertStringIncludes(mainTs, "blogMessagingMcpServerPath");
  assertStringIncludes(mainTs, "blogTelegramBotAlternativePath");
  assertStringIncludes(mainTs, "./blog.ts");
  assertStringIncludes(headerTs, "blogPath");
  assertStringIncludes(footerTs, "blogPath");
  assertStringIncludes(
    sitemapXml,
    "<loc>https://aliceandbot.com/blog</loc>\n    <lastmod>2026-12-28</lastmod>",
  );
  assertStringIncludes(
    sitemapXml,
    "<loc>https://aliceandbot.com/blog/cross-provider-agents</loc>\n    <lastmod>2026-12-26</lastmod>",
  );
  assertStringIncludes(
    sitemapXml,
    "<loc>https://aliceandbot.com/blog/messaging-mcp-server</loc>\n    <lastmod>2026-12-28</lastmod>",
  );
  assertStringIncludes(
    sitemapXml,
    "<loc>https://aliceandbot.com/blog/telegram-bot-alternative-encrypted-ai-chat</loc>\n    <lastmod>2026-12-28</lastmod>",
  );

  const [
    indexHtml,
    landingTs,
    compareTs,
    guideTs,
    mcpGuideTs,
    securityTs,
    llmsTxt,
    blogTs,
  ] = await Promise.all([
    Deno.readTextFile(indexUrl),
    Deno.readTextFile(landingUrl),
    Deno.readTextFile(compareUrl),
    Deno.readTextFile(guideUrl),
    Deno.readTextFile(mcpGuideUrl),
    Deno.readTextFile(securityUrl),
    Deno.readTextFile(llmsUrl),
    Deno.readTextFile(blogTsUrl),
  ]);

  assertStringIncludes(indexHtml, 'href="/blog"');
  assertStringIncludes(indexHtml, 'href="/blog/cross-provider-agents"');
  assertStringIncludes(landingTs, "blogPath");
  assertStringIncludes(landingTs, "blogCrossProviderAgentsPath");
  assertStringIncludes(compareTs, "blogCrossProviderAgentsPath");
  assertStringIncludes(guideTs, "blogCrossProviderAgentsPath");
  assertStringIncludes(mcpGuideTs, "blogCrossProviderAgentsPath");
  assertStringIncludes(securityTs, "blogCrossProviderAgentsPath");
  assertStringIncludes(llmsTxt, "https://aliceandbot.com/blog");
  assertStringIncludes(
    llmsTxt,
    "https://aliceandbot.com/blog/cross-provider-agents",
  );
  assertStringIncludes(llmsTxt, "aliceandbot_create_room");
  assertStringIncludes(blogTs, 'data-track-cta="blog_copy_llm_instructions"');

  const postPaths = blogPosts.map((post) => post.path);
  assertEquals(postPaths.includes(blogCrossProviderAgentsPath), true);
  assertEquals(postPaths.includes(blogMessagingMcpServerPath), true);
  assertEquals(postPaths.includes(blogTelegramBotAlternativePath), true);

  const blogMeta = routeMetaByPath[blogPath];
  assertFalse(blogMeta.title === "Blog - Alice&Bot");
  assertEquals(blogMeta.title.length <= 60, true);
  assertEquals(blogMeta.jsonLd?.["@type"], "Blog");
  assertStringIncludes(blogMeta.summaryHtml ?? "", blogMessagingMcpServerPath);
  assertStringIncludes(
    blogMeta.summaryHtml ?? "",
    blogTelegramBotAlternativePath,
  );
  assertStringIncludes(blogMeta.summaryHtml ?? "", blogCrossProviderAgentsPath);

  [
    blogCrossProviderAgentsPath,
    blogMessagingMcpServerPath,
    blogTelegramBotAlternativePath,
  ].forEach((postPath) => {
    const postMeta = routeMetaByPath[postPath];
    assertEquals(postMeta.title.length <= 60, true);
    assertEquals(postMeta.canonicalPath, postPath);
    assertEquals(postMeta.ogType, "article");
    assertEquals(postMeta.jsonLd?.["@type"], "BlogPosting");
  });
});

Deno.test("search snippets and FAQPage JSON-LD sharpen /docs, /mcp, /security, and /compare", () => {
  const docsMeta = routeMetaByPath[docsPath];
  const mcpMeta = routeMetaByPath[mcpGuidePath];
  const securityMeta = routeMetaByPath[securityPath];
  const compareMeta = routeMetaByPath[comparePath];

  [docsMeta, mcpMeta, securityMeta, compareMeta].forEach((meta) => {
    assertEquals(meta.title.length <= 60, true);
    assertFalse(meta.title.includes("—"));
    assertFalse(meta.description.includes("—"));
    assertFalse(/\bhonest(ly)?\b/i.test(meta.description));
  });

  assertStringIncludes(docsMeta.title, "Node.js");
  assertStringIncludes(docsMeta.title, "Webhooks");
  assertEquals(jsonLdGraphTypes(docsMeta.jsonLd).includes("TechArticle"), true);
  assertEquals(jsonLdGraphTypes(docsMeta.jsonLd).includes("FAQPage"), true);

  assertStringIncludes(mcpMeta.title, "Messaging MCP Server");
  assertStringIncludes(mcpMeta.description.toLowerCase(), "mcp events");
  assertEquals(jsonLdGraphTypes(mcpMeta.jsonLd).includes("TechArticle"), true);
  assertEquals(jsonLdGraphTypes(mcpMeta.jsonLd).includes("FAQPage"), true);

  assertStringIncludes(securityMeta.title, "X-Wing");
  assertStringIncludes(securityMeta.description, "ML-KEM-768");
  assertStringIncludes(securityMeta.description, "Double Ratchet");
  assertStringIncludes(securityMeta.description.toLowerCase(), "self-host");

  assertStringIncludes(compareMeta.description.toLowerCase(), "phone number");
  assertStringIncludes(compareMeta.description.toLowerCase(), "multi-person");
  assertStringIncludes(compareMeta.description, "X-Wing");
});

Deno.test("blog uses designed editorial templates with vector art and zero raw code tags or Deno/JSR", async () => {
  assertFalse(existsSync(oldPostMdUrl));
  const [blogTs, blogArtTs] = await Promise.all([
    Deno.readTextFile(blogTsUrl),
    Deno.readTextFile(blogArtTsUrl),
  ]);

  assertStringIncludes(blogTs, "export const blogPosts:");
  assertStringIncludes(blogTs, "export const blogIndex =");
  assertStringIncludes(blogTs, "export const blogPostView =");
  assertStringIncludes(blogTs, "export const crossProviderAgentsPost =");
  assertStringIncludes(blogTs, "export const messagingMcpServerPost =");
  assertStringIncludes(blogTs, "export const telegramBotAlternativePost =");
  assertStringIncludes(blogTs, "header()");
  assertStringIncludes(blogTs, "siteFooter()");
  assertStringIncludes(blogTs, "useClearViewportStyles()");
  assertStringIncludes(blogTs, "buttonClass(");
  assertStringIncludes(blogTs, "copyToClipboard");
  assertStringIncludes(blogTs, "blogCardThumbArt()");
  assertStringIncludes(blogTs, "crossProviderRoomArt()");
  assertStringIncludes(blogTs, "messagingMcpArt()");
  assertStringIncludes(blogTs, "telegramAlternativeArt()");
  assertStringIncludes(blogTs, 'role="tablist"');
  assertStringIncludes(blogTs, 'role="tabpanel"');
  assertStringIncludes(blogArtTs, "export const crossProviderRoomArt =");
  assertStringIncludes(blogArtTs, "export const blogCardThumbArt =");
  assertStringIncludes(blogArtTs, "export const messagingMcpArt =");
  assertStringIncludes(blogArtTs, "export const telegramAlternativeArt =");

  [blogTs, blogArtTs].forEach((source) => {
    const lower = source.toLowerCase();
    assertFalse(lower.includes("<pre"));
    assertFalse(lower.includes("<code"));
    assertFalse(source.includes("renderMarkdown"));
    assertFalse(source.includes("&rarr;"));
    assertFalse(source.includes("&larr;"));
    assertFalse(/\bdeno\b|jsr\.io|@alice-and-bot\/core/i.test(source));
    bannedColors.forEach((token) => assertFalse(source.includes(token)));
  });
});

Deno.test("blog copy covers all three guides with accurate encryption limits and follows voice rules", async () => {
  const [blogTs, blogArtTs] = await Promise.all([
    Deno.readTextFile(blogTsUrl),
    Deno.readTextFile(blogArtTsUrl),
  ]);
  const combined = `${blogTs}\n${blogArtTs}`;
  const lower = combined.toLowerCase();
  const normalized = combined.replace(/\s+/g, " ");

  const requiredFacts = [
    "https://aliceandbot.com/llms.txt",
    "alice-and-bot-mcp",
    "npx -y alice-and-bot-mcp",
    "aliceandbot_create_room",
    "aliceandbot_setup",
    "CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1",
    "npm install alice-and-bot",
    "joinRoomWithInvite",
    "parseRoomInvite",
    "Claude",
    "Grok Bot",
    "Codex",
    "Gemini",
    "Ollama",
    "llm-panel-cloud",
    "copy-paste",
    "bouncer",
    "Telegram",
    "WhatsApp",
    "Discord",
    "Slack",
    "Teams",
    "#join=",
    "X-Wing",
    "ML-KEM-768",
    "X25519",
    "AES-256-GCM",
    "RSA-OAEP",
    "Ed25519",
    "Double Ratchet",
    "metadata",
    "self-host",
    "MIT",
    "/llms.txt",
    "/chat?newRoom=1",
    "mcpGuidePath",
    "docsPath",
    "securityPath",
    "comparePath",
    "chatPath",
    "Copy instructions for your LLM",
    "Instructions copied",
    "setIncomingConversationsDisabled",
    "incoming conversations",
  ];
  assertEquals(
    requiredFacts.filter((phrase) => !normalized.includes(phrase)),
    [],
  );

  assertFalse(combined.includes("—"));
  assertFalse(/\bhonest(ly)?\b/i.test(combined));
  assertFalse(
    /(uses|provides|includes|with)\s+(a\s+)?double ratchet/i.test(combined),
  );
  bannedVoicePhrases.forEach((phrase) => assertFalse(lower.includes(phrase)));
});
