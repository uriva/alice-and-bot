import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";

const pathsUrl = new URL("./src/paths.ts", import.meta.url);
const routeMetaUrl = new URL("./src/route-meta.ts", import.meta.url);
const mainUrl = new URL("./src/main.ts", import.meta.url);
const headerUrl = new URL("./src/header.ts", import.meta.url);
const footerUrl = new URL("./src/footer.ts", import.meta.url);
const blogTsUrl = new URL("./src/blog.ts", import.meta.url);
const postMdUrl = new URL(
  "./src/blog/cross-provider-agents.md",
  import.meta.url,
);
const sitemapUrl = new URL("./public/sitemap.xml", import.meta.url);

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

  assertStringIncludes(pathsTs, 'export const blogPath = "/blog"');
  assertStringIncludes(
    pathsTs,
    'export const blogCrossProviderAgentsPath = "/blog/cross-provider-agents"',
  );
  assertStringIncludes(routeMetaTs, "[blogPath]");
  assertStringIncludes(routeMetaTs, "[blogCrossProviderAgentsPath]");
  assertStringIncludes(mainTs, "blogPath");
  assertStringIncludes(mainTs, "blogCrossProviderAgentsPath");
  assertStringIncludes(mainTs, "./blog.ts");
  assertStringIncludes(headerTs, "blogPath");
  assertStringIncludes(footerTs, "blogPath");
  assertStringIncludes(
    sitemapXml,
    "<loc>https://aliceandbot.com/blog</loc>\n    <lastmod>2026-12-24</lastmod>",
  );
  assertStringIncludes(
    sitemapXml,
    "<loc>https://aliceandbot.com/blog/cross-provider-agents</loc>\n    <lastmod>2026-12-24</lastmod>",
  );
});

Deno.test("blog module follows layout, contrast, and link conventions", async () => {
  const blogTs = await Deno.readTextFile(blogTsUrl);

  assertStringIncludes(blogTs, "export const blogIndex =");
  assertStringIncludes(blogTs, "export const crossProviderAgentsPost =");
  assertStringIncludes(blogTs, "header()");
  assertStringIncludes(blogTs, "siteFooter()");
  assertStringIncludes(blogTs, "useClearViewportStyles()");
  assertFalse(blogTs.includes("text-[#78736a]"));
  assertFalse(blogTs.includes("text-[#8c867c]"));
  assertFalse(blogTs.includes("#b06d3b"));
  assertFalse(blogTs.includes("text-[#71717a]"));
});

Deno.test("cross-provider agents post matches shipped APIs, encryption limits, and voice rules", async () => {
  const md = await Deno.readTextFile(postMdUrl);
  const lower = md.toLowerCase();

  const normalized = md.replace(/\s+/g, " ");
  const requiredFacts = [
    "Claude",
    "Codex",
    "Gemini",
    "Ollama",
    "llama.cpp",
    "WhatsApp",
    "Telegram",
    "Slack",
    "Discord",
    "listen(",
    "alice-and-bot-mcp",
    "aliceandbot_join_room",
    "ALICEANDBOT_MCP_AGENT_NAME",
    "#join=",
    "joinRoomWithInvite",
    "createIdentity",
    "chatWithMeLink",
    "verifyWebhookOrigin",
    "handleWebhookUpdate",
    "setAlias",
    "resolveHandle",
    "@alias",
    "X-Wing",
    "ML-KEM-768",
    "X25519",
    "AES-256-GCM",
    "RSA-OAEP",
    "Ed25519",
    "pq1:",
    "does not run an interactive Double Ratchet",
    "metadata",
    "MIT open source",
    "api.aliceandbot.com",
    "](/mcp)",
    "](/docs)",
    "](/security)",
    "](/chat)",
    "https://github.com/uriva/alice-and-bot",
  ];
  assertEquals(
    requiredFacts.every((phrase) => normalized.includes(phrase)),
    true,
  );

  assertFalse(md.includes("—"));
  assertFalse(/\bhonest(ly)?\b/i.test(md));
  assertFalse(lower.includes("here's the thing"));
  assertFalse(lower.includes("it's not "));
  assertFalse(lower.includes("essentially"));
  assertFalse(lower.includes("fundamentally"));
  assertFalse(lower.includes("at the end of the day"));
  assertFalse(lower.includes("it goes without saying"));
});
