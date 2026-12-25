import { existsSync } from "node:fs";
import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";

const pathsUrl = new URL("./src/paths.ts", import.meta.url);
const routeMetaUrl = new URL("./src/route-meta.ts", import.meta.url);
const mainUrl = new URL("./src/main.ts", import.meta.url);
const headerUrl = new URL("./src/header.ts", import.meta.url);
const footerUrl = new URL("./src/footer.ts", import.meta.url);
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

const countWords = (text: string) =>
  text.split(/\s+/).filter((word) => word.length > 0).length;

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
    "<loc>https://aliceandbot.com/blog/cross-provider-agents</loc>\n    <lastmod>2026-12-25</lastmod>",
  );
});

Deno.test("blog uses designed editorial templates with zero code blocks and vector art", async () => {
  assertFalse(existsSync(oldPostMdUrl));
  const [blogTs, blogArtTs] = await Promise.all([
    Deno.readTextFile(blogTsUrl),
    Deno.readTextFile(blogArtTsUrl),
  ]);

  assertStringIncludes(blogTs, "export const blogPosts:");
  assertStringIncludes(blogTs, "export const blogIndex =");
  assertStringIncludes(blogTs, "export const blogPostView =");
  assertStringIncludes(blogTs, "export const crossProviderAgentsPost =");
  assertStringIncludes(blogTs, "header()");
  assertStringIncludes(blogTs, "siteFooter()");
  assertStringIncludes(blogTs, "useClearViewportStyles()");
  assertStringIncludes(blogTs, "buttonClass(");
  assertStringIncludes(blogTs, "copyToClipboard");
  assertStringIncludes(blogTs, "blogCardThumbArt()");
  assertStringIncludes(blogTs, "crossProviderRoomArt()");
  assertStringIncludes(blogTs, 'role="tablist"');
  assertStringIncludes(blogTs, 'role="tabpanel"');
  assertStringIncludes(blogArtTs, "export const crossProviderRoomArt =");
  assertStringIncludes(blogArtTs, "export const blogCardThumbArt =");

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

Deno.test("blog copy provides LLM instructions, accurate encryption limits, stays concise, and follows voice rules", async () => {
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
    "alice-and-bot",
    "Claude",
    "Grok Bot",
    "Codex",
    "Gemini",
    "Ollama",
    "llm-panel-cloud",
    "copy-paste",
    "bouncer",
    "Telegram",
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
    "MIT",
    "/llms.txt",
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
  bannedVoicePhrases.forEach((phrase) => assertFalse(lower.includes(phrase)));

  const postSectionMatch = blogTs.match(
    /export const blogPostView =[\s\S]*?\n\};/,
  );
  const inlineProse = (postSectionMatch?.[0] ?? "")
    .replace(/\$\{[^}]+\}/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/^export const blogPostView[\s\S]*?html`/, "")
    .replace(/`;\s*\};$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const dataProse = [
    ...blogTs.matchAll(
      /(?:title|description|copy|subtitle|prompt|body):\s*\n?\s*"([^"]+)"/g,
    ),
  ].map((m) => m[1]).join(" ");
  const totalProseWords = countWords(`${inlineProse} ${dataProse}`);
  assertEquals(totalProseWords >= 250 && totalProseWords <= 480, true);
});
