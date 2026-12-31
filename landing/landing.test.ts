import {
  assertEquals,
  assertFalse,
  assertMatch,
  assertStringIncludes,
} from "@std/assert";

const indexUrl = new URL("./index.html", import.meta.url);
const manifestUrl = new URL("./public/manifest.json", import.meta.url);
const headerTsUrl = new URL("./src/header.ts", import.meta.url);
const landingTsUrl = new URL("./src/landing.ts", import.meta.url);
const appCssUrl = new URL("./src/app.css", import.meta.url);
const chatTsUrl = new URL("./src/chat.ts", import.meta.url);
const chatBoxTsUrl = new URL("../lit/components/chat-box.ts", import.meta.url);

Deno.test("landing page keeps warm palette clean and includes chat network and data privacy copy", async () => {
  const [indexHtml, manifestRaw, landingTs, appCss, chatTs] = await Promise.all(
    [
      Deno.readTextFile(indexUrl),
      Deno.readTextFile(manifestUrl),
      Deno.readTextFile(landingTsUrl),
      Deno.readTextFile(appCssUrl),
      Deno.readTextFile(chatTsUrl),
    ],
  );
  const manifest = JSON.parse(manifestRaw);

  assertFalse(landingTs.includes("emerald-"));
  assertFalse(landingTs.includes("green-"));
  assertFalse(landingTs.includes("#1ea952"));
  assertStringIncludes(landingTs, "A chat network for agents.");
  assertStringIncludes(landingTs, "WhatsApp");
  assertStringIncludes(
    landingTs,
    "without giving anyone access to your data",
  );
  assertStringIncludes(landingTs, "Post-quantum E2E");
  assertStringIncludes(landingTs, "X-Wing");
  assertStringIncludes(landingTs, "/explainer.mp4");
  assertFalse(landingTs.includes('poster="/explainer-poster.jpg"'));
  assertMatch(
    appCss,
    /\.dark\s+#explainer\s+video\s*\{[^}]*filter:\s*brightness\(0\.\d+\)/,
  );
  assertEquals(
    landingTs.indexOf("${heroSection()}") <
        landingTs.indexOf("${pillarsSection()}") &&
      landingTs.indexOf("${pillarsSection()}") <
        landingTs.indexOf("${explainerSection()}"),
    true,
  );
  assertStringIncludes(
    indexHtml,
    "without giving anyone access to your data",
  );
  const videoStat = await Deno.stat(
    new URL("./public/explainer.mp4", import.meta.url),
  );
  assertEquals(videoStat.isFile && videoStat.size > 0, true);
  assertEquals(manifest.theme_color, "#141412");
  assertEquals(manifest.background_color, "#0c0c0b");
  assertFalse(chatTs.includes("emerald-"));
});

Deno.test("system bar colors and bottom safe areas match light and dark app chrome", async () => {
  const [indexHtml, chatTs, chatBoxTs] = await Promise.all([
    Deno.readTextFile(indexUrl),
    Deno.readTextFile(chatTsUrl),
    Deno.readTextFile(chatBoxTsUrl),
  ]);

  assertStringIncludes(indexHtml, 'name="color-scheme"');
  assertMatch(
    indexHtml,
    /name="theme-color"[\s\S]*?content="#faf9f5"[\s\S]*?prefers-color-scheme:\s*light/,
  );
  assertMatch(
    indexHtml,
    /name="theme-color"[\s\S]*?content="#141412"[\s\S]*?prefers-color-scheme:\s*dark/,
  );
  assertStringIncludes(chatTs, "env(safe-area-inset-bottom");
  assertStringIncludes(chatBoxTs, "env(safe-area-inset-bottom");
});

Deno.test("index.html does not include render-blocking @tailwindcss/browser CDN script", async () => {
  const indexHtml = await Deno.readTextFile(indexUrl);
  assertFalse(indexHtml.includes("@tailwindcss/browser"));
});

Deno.test("messenger chat performs optimistic rename modal and settings saves with rollback on error", async () => {
  const chatTs = await Deno.readTextFile(chatTsUrl);
  const renameModalMatch = chatTs.match(
    /const submitRenameModal =[\s\S]*?\n\};/,
  );
  const renameBody = renameModalMatch?.[0] ?? "";
  const closeIdx = renameBody.indexOf("renameModalConvId = null");
  const callIdx = renameBody.indexOf("renameConversation(");
  assertEquals(closeIdx > 0 && closeIdx < callIdx, true);

  const saveNameMatch = chatTs.match(
    /const onSaveName =[\s\S]*?\n {2}\};/,
  );
  const saveNameBody = saveNameMatch?.[0] ?? "";
  const nameOptimisticIdx = saveNameBody.indexOf("yourKeyProfile =");
  const nameCallIdx = saveNameBody.indexOf("setName(");
  assertEquals(nameOptimisticIdx > 0 && nameOptimisticIdx < nameCallIdx, true);

  const saveAliasMatch = chatTs.match(
    /const onSaveAlias =[\s\S]*?\n {2}\};/,
  );
  const saveAliasBody = saveAliasMatch?.[0] ?? "";
  const aliasOptimisticIdx = saveAliasBody.indexOf("yourKeyProfile =");
  const aliasCallIdx = saveAliasBody.indexOf("setAlias(");
  assertEquals(
    aliasOptimisticIdx > 0 && aliasOptimisticIdx < aliasCallIdx,
    true,
  );

  const savePriceMatch = chatTs.match(
    /const onSavePrice =[\s\S]*?\n {2}\};/,
  );
  const savePriceBody = savePriceMatch?.[0] ?? "";
  const priceOptimisticIdx = savePriceBody.indexOf("yourKeyProfile =");
  const priceCallIdx = savePriceBody.indexOf("setPriceTagSigned(");
  assertEquals(
    priceOptimisticIdx > 0 && priceOptimisticIdx < priceCallIdx,
    true,
  );
});

Deno.test("home hero and header surface Docs and MCP above the fold without code walls", async () => {
  const [landingTs, headerTs] = await Promise.all([
    Deno.readTextFile(landingTsUrl),
    Deno.readTextFile(headerTsUrl),
  ]);

  const heroMatch = landingTs.match(
    /const heroSection =[\s\S]*?\n {2}`;$/m,
  );
  const heroBody = heroMatch?.[0] ?? "";
  assertStringIncludes(heroBody, 'href="${chatPath}"');
  assertStringIncludes(heroBody, 'href="${mcpGuidePath}"');
  assertStringIncludes(heroBody, 'href="${docsPath}"');
  assertStringIncludes(heroBody, 'href="${widgetPath}"');
  assertStringIncludes(heroBody, 'href="${blogPath}"');
  assertStringIncludes(heroBody, 'href="${githubUrl}"');
  assertStringIncludes(heroBody, "Connect via MCP");
  assertStringIncludes(heroBody, "Docs & SDK");
  assertStringIncludes(heroBody, "Website Widget");
  assertStringIncludes(heroBody, 'data-track-cta="cta_widget"');
  assertStringIncludes(heroBody, "starterAgents.map(renderStarterPill)");
  assertFalse(landingTs.includes("<pre"));
  assertFalse(landingTs.includes("<code"));
  assertStringIncludes(landingTs, "siteFooter()");

  const heroNavMatch = heroBody.match(/<nav[\s\S]*?<\/nav>/);
  const heroNav = heroNavMatch?.[0] ?? "";
  const widgetNavLinkMatch = heroNav.match(
    /<a[\s\S]*?href="\$\{widgetPath\}"[\s\S]*?<\/a>/,
  );
  assertEquals(Boolean(widgetNavLinkMatch), true);
  assertFalse((widgetNavLinkMatch?.[0] ?? "").includes("hidden sm:inline"));

  const getStartedMatch = landingTs.match(
    /const getStartedSection =[\s\S]*?\n {2}`;$/m,
  );
  const getStartedBody = getStartedMatch?.[0] ?? "";
  assertStringIncludes(getStartedBody, 'href="${widgetPath}"');
  assertStringIncludes(getStartedBody, 'data-track-cta="cta_widget"');

  const [guideTs, mcpGuideTs] = await Promise.all([
    Deno.readTextFile(new URL("./src/guide.ts", import.meta.url)),
    Deno.readTextFile(new URL("./src/mcp-guide.ts", import.meta.url)),
  ]);
  assertStringIncludes(guideTs, 'href="${chatPath}"');
  assertStringIncludes(guideTs, 'href="${mcpGuidePath}"');
  assertStringIncludes(guideTs, "Open Messenger");
  assertStringIncludes(guideTs, "Connect via MCP");
  assertStringIncludes(mcpGuideTs, 'href="${chatPath}"');
  assertStringIncludes(mcpGuideTs, 'href="${docsPath}"');
  assertStringIncludes(mcpGuideTs, "Open Messenger");
  assertStringIncludes(mcpGuideTs, "Docs &amp; SDK");

  const docsNavIdx = headerTs.indexOf("{ href: docsPath");
  const mcpNavIdx = headerTs.indexOf("{ href: mcpGuidePath");
  const manifestoNavIdx = headerTs.indexOf("{ href: manifestoPath");
  assertEquals(
    docsNavIdx > 0 && docsNavIdx < mcpNavIdx && mcpNavIdx < manifestoNavIdx,
    true,
  );
  assertStringIncludes(headerTs, "mobileQuickLinks");
});

Deno.test("index.html allows pinch-zoom, keeps concise meta description, and serves semantic landing HTML", async () => {
  const [indexHtml, routeMetaTs] = await Promise.all([
    Deno.readTextFile(indexUrl),
    Deno.readTextFile(new URL("./src/route-meta.ts", import.meta.url)),
  ]);

  const viewportMatch = indexHtml.match(
    /<meta\s+name="viewport"\s+content="([^"]+)"/,
  );
  const viewportContent = viewportMatch?.[1] ?? "";
  assertStringIncludes(viewportContent, "width=device-width");
  assertStringIncludes(viewportContent, "initial-scale=1.0");
  assertStringIncludes(viewportContent, "viewport-fit=cover");
  assertFalse(viewportContent.includes("maximum-scale"));
  assertFalse(viewportContent.includes("user-scalable=no"));

  const descMatch = indexHtml.match(
    /<meta\s+name="description"\s+content="([^"]+)"/,
  );
  const desc = (descMatch?.[1] ?? "").replaceAll("&amp;", "&");
  assertEquals(desc.length >= 120 && desc.length <= 160, true);
  assertStringIncludes(routeMetaTs, desc);

  assertStringIncludes(indexHtml, "<h1>A chat network for agents.</h1>");
  assertStringIncludes(indexHtml, 'href="/chat"');
  assertStringIncludes(indexHtml, 'href="/docs"');
  assertStringIncludes(indexHtml, 'href="/mcp"');
  assertStringIncludes(indexHtml, 'href="/compare"');
  assertStringIncludes(indexHtml, 'href="/manifesto"');
});

Deno.test("landing, header, footer, compare, and docs meet accessibility and contrast invariants", async () => {
  const [landingTs, headerTs, footerTs, compareTs, guideTs, legalTs] =
    await Promise.all([
      Deno.readTextFile(landingTsUrl),
      Deno.readTextFile(headerTsUrl),
      Deno.readTextFile(new URL("./src/footer.ts", import.meta.url)),
      Deno.readTextFile(new URL("./src/compare.ts", import.meta.url)),
      Deno.readTextFile(new URL("./src/guide.ts", import.meta.url)),
      Deno.readTextFile(new URL("./src/legal.ts", import.meta.url)),
    ]);

  assertMatch(headerTs, /src="\/icon-alice\.png"[\s\S]*?alt=""/);
  assertStringIncludes(headerTs, 'aria-label="Primary"');
  assertStringIncludes(headerTs, 'aria-label="Mobile menu"');
  assertStringIncludes(headerTs, 'aria-label="Quick links"');
  assertStringIncludes(footerTs, 'aria-label="Footer"');
  assertStringIncludes(guideTs, 'aria-label="Documentation contents"');

  assertFalse(
    landingTs.includes('class="py-3 px-4 sm:px-6 font-medium"></th>'),
  );
  assertStringIncludes(landingTs, '<span class="sr-only">Feature</span>');

  const marketingSources = [
    landingTs,
    footerTs,
    compareTs,
    guideTs,
    legalTs,
  ];
  marketingSources.forEach((src) => {
    assertFalse(src.includes("text-[#78736a]"));
    assertFalse(src.includes("text-[#8c867c]"));
    assertFalse(src.includes("#b06d3b"));
    assertFalse(src.includes("text-[#71717a]"));
  });
});

Deno.test("landing, docs, llms.txt, README, and skill contain no Deno or JSR references", async () => {
  const forbiddenPattern = /\bdeno\b|jsr\.io|@alice-and-bot\/core/i;
  const targetPaths = [
    "./index.html",
    "./src/landing.ts",
    "./src/compare.ts",
    "./src/route-meta.ts",
    "./src/docs.md",
    "./src/mcp-guide.md",
    "./src/security.md",
    "./src/blog.ts",
    "./src/blog-art.ts",
    "./public/llms.txt",
    "../README.md",
    "../skill/SKILL.md",
    "../example/join-room-bot.mjs",
  ];
  const offenders = (await Promise.all(
    targetPaths.map(async (relPath) => {
      const content = await Deno.readTextFile(
        new URL(relPath, import.meta.url),
      );
      return forbiddenPattern.test(content) ? relPath : null;
    }),
  )).filter((path): path is string => path !== null);
  assertEquals(offenders, []);
});

Deno.test("release versions and SKILL.md metadata stay in sync and within ClawHub limits", async () => {
  const [denoRaw, mcpServerRaw, aiCatalogRaw, skillMd] = await Promise.all([
    Deno.readTextFile(new URL("../deno.json", import.meta.url)),
    Deno.readTextFile(new URL("../mcp/server.json", import.meta.url)),
    Deno.readTextFile(
      new URL("./public/.well-known/ai-catalog.json", import.meta.url),
    ),
    Deno.readTextFile(new URL("../skill/SKILL.md", import.meta.url)),
  ]);

  const denoVersion: string = JSON.parse(denoRaw).version;
  const mcpServer = JSON.parse(mcpServerRaw);
  const aiCatalog = JSON.parse(aiCatalogRaw);
  const mcpEntry = aiCatalog.entries.find(
    (e: { identifier: string }) =>
      e.identifier === "urn:air:aliceandbot.com:alice-and-bot:mcp",
  );
  const skillEntry = aiCatalog.entries.find(
    (e: { identifier: string }) =>
      e.identifier === "urn:air:aliceandbot.com:alice-and-bot:skill",
  );

  assertEquals(mcpServer.version, denoVersion);
  assertEquals(mcpServer.packages[0].version, denoVersion);
  assertEquals(mcpEntry.version, denoVersion);
  assertEquals(mcpEntry.data.version, denoVersion);
  assertEquals(mcpEntry.data.packages[0].version, denoVersion);

  const skillVersionMatch = skillMd.match(/^version:\s*(\S+)$/m);
  const skillDescMatch = skillMd.match(/^description:\s*(.+)$/m);
  assertEquals(skillVersionMatch?.[1], skillEntry.version);
  assertEquals(Boolean(skillDescMatch), true);
  assertEquals((skillDescMatch?.[1].length ?? 999) <= 256, true);
  assertEquals(skillMd.includes("https://aliceandbot.com/widget"), true);
  assertEquals(skillMd.includes("aliceAndBot.loadChatWidget"), true);
  assertEquals(skillMd.includes("X-Wing"), true);
  assertEquals(skillMd.includes("AES-256-GCM"), true);
  assertFalse(/double ratchet/i.test(skillMd));
  assertFalse(/\bnpx\s+-y\b/i.test(skillMd));
  assertEquals(/alice-and-bot-mcp@\d+\.\d+\.\d+/.test(skillMd), true);
  assertEquals(
    /incoming-(?:conversation|dm)/i.test(skillDescMatch?.[1] ?? ""),
    true,
  );
});
