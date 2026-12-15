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
  assertStringIncludes(heroBody, 'href="${githubUrl}"');
  assertStringIncludes(heroBody, "Connect via MCP");
  assertStringIncludes(heroBody, "Docs & SDK");
  assertStringIncludes(heroBody, "starterAgents.map(renderStarterPill)");
  assertFalse(landingTs.includes("<pre"));
  assertFalse(landingTs.includes("<code"));
  assertStringIncludes(landingTs, "siteFooter()");

  const docsNavIdx = headerTs.indexOf("{ href: docsPath");
  const mcpNavIdx = headerTs.indexOf("{ href: mcpGuidePath");
  const manifestoNavIdx = headerTs.indexOf("{ href: manifestoPath");
  assertEquals(
    docsNavIdx > 0 && docsNavIdx < mcpNavIdx && mcpNavIdx < manifestoNavIdx,
    true,
  );
  assertStringIncludes(headerTs, "mobileQuickLinks");
});
