import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { resolveCtaClick } from "./src/cta-tracking.ts";
import {
  routeMetaByPath,
  widgetFaqs as routeWidgetFaqs,
} from "./src/route-meta.ts";
import {
  buildLiveWidgetColorScheme,
  buildNodeAgentSnippet,
  buildOpenClawSnippet,
  buildWidgetDemoLink,
  buildWidgetEmbedSnippet,
  defaultWidgetConfig,
  isValidPublicSignKey,
  openClawClawHubUrl,
  openClawPluginSourceUrl,
  parseParticipantKeys,
  parseSuggestedMessages,
  parseValidPublicSignKeys,
  parseWidgetQueryParams,
  widgetAccentPresets,
  widgetFaqs,
  widgetScriptUrl,
} from "./src/widget-builder.ts";

const forbiddenRuntimePattern = /\bdeno\b|jsr\.io|@alice-and-bot\/core/i;

Deno.test("buildWidgetEmbedSnippet emits real participants API, safe quoting, and theme presets without dialingTo", () => {
  const defaultSnippet = buildWidgetEmbedSnippet(defaultWidgetConfig);
  assertStringIncludes(defaultSnippet, `src="${widgetScriptUrl}"`);
  assertStringIncludes(defaultSnippet, "aliceAndBot.loadChatWidget({");
  assertStringIncludes(
    defaultSnippet,
    'participants: ["<your-agent-publicSignKey>"],',
  );
  assertStringIncludes(defaultSnippet, 'buttonText: "Chat with us",');
  assertStringIncludes(defaultSnippet, 'defaultName: "Visitor",');
  assertStringIncludes(defaultSnippet, "startOpen: false,");
  assertFalse(defaultSnippet.includes("dialingTo"));
  assertFalse(defaultSnippet.includes("colorScheme"));
  assertFalse(defaultSnippet.includes("initialMessage"));
  assertFalse(defaultSnippet.includes("suggestedMessages"));

  const customSnippet = buildWidgetEmbedSnippet({
    publicSignKey: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A-test",
    buttonText: "Ask Uri's Bot",
    defaultName: "Guest's Browser",
    startOpen: true,
    accentId: "terracotta",
  });
  assertStringIncludes(
    customSnippet,
    'participants: ["MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A-test"],',
  );
  assertStringIncludes(customSnippet, 'buttonText: "Ask Uri\\u0027s Bot",');
  assertStringIncludes(
    customSnippet,
    'defaultName: "Guest\\u0027s Browser",',
  );
  assertStringIncludes(customSnippet, "startOpen: true,");
  assertStringIncludes(customSnippet, "colorScheme: {");
  assertStringIncludes(customSnippet, 'primary: "#9a5b38"');
  assertStringIncludes(customSnippet, 'primary: "#b86f46"');
  assertFalse(customSnippet.includes("dialingTo"));

  const iconOnlySnippet = buildWidgetEmbedSnippet({
    ...defaultWidgetConfig,
    buttonText: "   ",
  });
  assertFalse(iconOnlySnippet.includes("buttonText:"));
});

Deno.test("parseParticipantKeys and buildWidgetEmbedSnippet support multi-owner keys, initialMessage, and suggestedMessages", () => {
  assertEquals(parseParticipantKeys(""), []);
  assertEquals(parseParticipantKeys("  , \n , "), []);
  assertEquals(parseParticipantKeys("  key-a  "), ["key-a"]);
  assertEquals(
    parseParticipantKeys("key-a, key-b\nkey-c,\nkey-a ,  "),
    ["key-a", "key-b", "key-c"],
  );

  assertEquals(parseSuggestedMessages(undefined), []);
  assertEquals(parseSuggestedMessages("  \n  "), []);
  assertEquals(
    parseSuggestedMessages(
      "  Compare pricing, plans, and self-hosting \n\nHelp me connect an agent's key\n",
    ),
    [
      "Compare pricing, plans, and self-hosting",
      "Help me connect an agent's key",
    ],
  );

  const multiAgentSnippet = buildWidgetEmbedSnippet({
    ...defaultWidgetConfig,
    publicSignKey: "owner-a-key,\nowner-b-key\nowner-a-key",
    initialMessage: "Hi! I'd like help setting up a room.",
    suggestedMessages:
      "Compare pricing, plans, and self-hosting\nAsk Bob's agent",
  });
  assertStringIncludes(
    multiAgentSnippet,
    [
      "  participants: [",
      '    "owner-a-key",',
      '    "owner-b-key",',
      "  ],",
    ].join("\n"),
  );
  assertStringIncludes(
    multiAgentSnippet,
    '  initialMessage: "Hi! I\\u0027d like help setting up a room.",',
  );
  assertStringIncludes(
    multiAgentSnippet,
    [
      "  suggestedMessages: [",
      '    "Compare pricing, plans, and self-hosting",',
      '    "Ask Bob\\u0027s agent",',
      "  ],",
    ].join("\n"),
  );

  const blankOptionalSnippet = buildWidgetEmbedSnippet({
    ...defaultWidgetConfig,
    initialMessage: "   ",
    suggestedMessages: "\n   \n",
  });
  assertFalse(blankOptionalSnippet.includes("initialMessage"));
  assertFalse(blankOptionalSnippet.includes("suggestedMessages"));
});

Deno.test("buildNodeAgentSnippet provides zero-server Node.js listen() handler with sender attribution and zero Deno/JSR references", () => {
  const snippet = buildNodeAgentSnippet();
  assertStringIncludes(snippet, "npm install alice-and-bot");
  assertStringIncludes(snippet, 'from "node:fs/promises"');
  assertStringIncludes(snippet, 'from "alice-and-bot"');
  assertStringIncludes(snippet, "createIdentity(");
  assertStringIncludes(snippet, "getProfile");
  assertStringIncludes(snippet, "message.publicSignKey");
  assertStringIncludes(snippet, "conversationId");
  assertStringIncludes(snippet, "credentials.publicSignKey");
  assertStringIncludes(snippet, "await listen({");
  assertStringIncludes(snippet, "mode: 0o600");
  assertFalse(forbiddenRuntimePattern.test(snippet));
});

Deno.test("buildOpenClawSnippet emits 3-step official channel plugin setup with custom buttonText and zero Deno/JSR references", () => {
  const defaultSnippet = buildOpenClawSnippet();
  assertStringIncludes(
    defaultSnippet,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(defaultSnippet, '"channels"');
  assertStringIncludes(defaultSnippet, '"alice-and-bot"');
  assertStringIncludes(defaultSnippet, '"buttonText": "Chat with us"');
  assertStringIncludes(defaultSnippet, "openclaw alice-and-bot snippet --init");
  assertFalse(forbiddenRuntimePattern.test(defaultSnippet));

  const customSnippet = buildOpenClawSnippet("Ask our agent");
  assertStringIncludes(customSnippet, '"buttonText": "Ask our agent"');
  assertEquals(
    openClawClawHubUrl,
    "https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot",
  );
  assertEquals(
    openClawPluginSourceUrl,
    "https://github.com/uriva/alice-and-bot/tree/main/openclaw-plugin",
  );
});

Deno.test("CTA tracking records /widget navigation and widget copy/docs clicks while excluding /chat", () => {
  const origin = "https://aliceandbot.com";

  assertEquals(
    resolveCtaClick({
      href: "/widget",
      sourcePath: "/",
      origin,
    }),
    {
      cta: "cta_widget",
      source_path: "/",
      target_path: "/widget",
    },
  );

  assertEquals(
    resolveCtaClick({
      explicitCta: "cta_widget_copy_embed",
      sourcePath: "/widget",
      origin,
    }),
    {
      cta: "cta_widget_copy_embed",
      source_path: "/widget",
      target_path: "/widget",
    },
  );

  assertEquals(
    resolveCtaClick({
      explicitCta: "cta_widget_copy_bot",
      sourcePath: "/widget",
      origin,
    }),
    {
      cta: "cta_widget_copy_bot",
      source_path: "/widget",
      target_path: "/widget",
    },
  );

  assertEquals(
    resolveCtaClick({
      explicitCta: "cta_widget_copy_openclaw",
      sourcePath: "/widget",
      origin,
    }),
    {
      cta: "cta_widget_copy_openclaw",
      source_path: "/widget",
      target_path: "/widget",
    },
  );

  assertEquals(
    resolveCtaClick({
      explicitCta: "cta_widget_docs",
      href: "/docs#widget-for-html-pages",
      sourcePath: "/widget",
      origin,
    }),
    {
      cta: "cta_widget_docs",
      source_path: "/widget",
      target_path: "/docs",
    },
  );

  assertEquals(
    resolveCtaClick({
      href: "/widget",
      sourcePath: "/chat",
      origin,
    }),
    null,
  );

  assertEquals(
    resolveCtaClick({
      explicitCta: "cta_widget_copy_embed",
      sourcePath: "/chat/room-1",
      origin,
    }),
    null,
  );
});

Deno.test("widget builder page, docs, navigation, and metadata meet SEO, palette, and API invariants", async () => {
  const [
    widgetBuilderTs,
    docsMd,
    llmsTxt,
    sitemapXml,
    headerTs,
    footerTs,
    landingTs,
  ] = await Promise.all([
    Deno.readTextFile(new URL("./src/widget-builder.ts", import.meta.url)),
    Deno.readTextFile(new URL("./src/docs.md", import.meta.url)),
    Deno.readTextFile(new URL("./public/llms.txt", import.meta.url)),
    Deno.readTextFile(new URL("./public/sitemap.xml", import.meta.url)),
    Deno.readTextFile(new URL("./src/header.ts", import.meta.url)),
    Deno.readTextFile(new URL("./src/footer.ts", import.meta.url)),
    Deno.readTextFile(new URL("./src/landing.ts", import.meta.url)),
  ]);

  assertEquals(widgetAccentPresets.length >= 3, true);
  assertEquals(widgetFaqs.length >= 4, true);
  assertEquals(widgetFaqs, routeWidgetFaqs);
  const faqText = widgetFaqs.map((f) => `${f.question} ${f.answer}`).join(" ");
  assertStringIncludes(faqText, "ML-KEM-768 + X25519");
  assertStringIncludes(faqText, "AES-256-GCM");
  assertStringIncludes(faqText, "RSA-OAEP");
  assertStringIncludes(faqText, "not Double Ratchet");
  assertStringIncludes(faqText, "Ed25519");
  assertStringIncludes(faqText, "agents with different owners");
  assertStringIncludes(
    faqText,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(faqText, "openclaw alice-and-bot snippet --init");
  assertStringIncludes(faqText, openClawClawHubUrl);
  assertStringIncludes(landingTs, "agents with different owners");

  assertFalse(forbiddenRuntimePattern.test(widgetBuilderTs));
  assertFalse(forbiddenRuntimePattern.test(docsMd));
  assertFalse(forbiddenRuntimePattern.test(llmsTxt));

  [widgetBuilderTs, docsMd, llmsTxt].forEach((content) => {
    assertFalse(content.includes("dialingTo"));
    assertFalse(content.includes("embedScript("));
  });

  assertStringIncludes(docsMd, "[Interactive Widget Builder](/widget)");
  assertStringIncludes(docsMd, 'participants: ["<publicSignKey>"]');
  assertStringIncludes(docsMd, "`initialMessage`");
  assertStringIncludes(docsMd, "`suggestedMessages`");
  assertStringIncludes(
    docsMd,
    "setIncomingConversationsDisabled({ disabled: true",
  );
  assertStringIncludes(
    docsMd,
    "https://github.com/uriva/alice-and-bot/blob/main/example/website-widget-bot.mjs",
  );
  assertStringIncludes(
    docsMd,
    "https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs",
  );
  assertStringIncludes(
    docsMd,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(docsMd, "openclaw alice-and-bot snippet --init");
  assertStringIncludes(docsMd, openClawClawHubUrl);
  assertStringIncludes(llmsTxt, "https://aliceandbot.com/widget");
  assertStringIncludes(llmsTxt, 'participants: ["<publicSignKey>"]');
  assertStringIncludes(
    llmsTxt,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(llmsTxt, "openclaw alice-and-bot snippet --init");
  assertStringIncludes(llmsTxt, openClawClawHubUrl);
  assertStringIncludes(sitemapXml, "<loc>https://aliceandbot.com/widget</loc>");

  assertStringIncludes(headerTs, '{ href: widgetPath, label: "Widget" }');
  assertStringIncludes(footerTs, 'href="${widgetPath}"');
  assertStringIncludes(landingTs, 'href="${widgetPath}"');

  assertStringIncludes(widgetBuilderTs, "cta_widget_copy_embed");
  assertStringIncludes(widgetBuilderTs, "cta_widget_copy_bot");
  assertStringIncludes(widgetBuilderTs, "cta_widget_copy_openclaw");
  assertStringIncludes(widgetBuilderTs, 'data-track-cta="cta_widget_docs"');
  assertStringIncludes(widgetBuilderTs, "OpenClaw plugin");
  assertStringIncludes(
    widgetBuilderTs,
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(
    widgetBuilderTs,
    "openclaw alice-and-bot snippet --init",
  );
  assertStringIncludes(widgetBuilderTs, openClawClawHubUrl);
  assertStringIncludes(widgetBuilderTs, openClawPluginSourceUrl);
  assertStringIncludes(widgetBuilderTs, "ML-KEM-768 + X25519");
  assertStringIncludes(widgetBuilderTs, "AES-256-GCM");
  assertStringIncludes(widgetBuilderTs, "agents with different owners");
  assertStringIncludes(widgetBuilderTs, "subscribeDarkMode");
  assertStringIncludes(widgetBuilderTs, `${"${chatPath}"}?newRoom=1`);
  assertStringIncludes(
    widgetBuilderTs,
    "https://github.com/uriva/alice-and-bot/blob/main/example/website-widget-bot.mjs",
  );
  assertStringIncludes(
    widgetBuilderTs,
    "https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs",
  );
  assertStringIncludes(
    widgetBuilderTs,
    "setIncomingConversationsDisabled({ disabled: true })",
  );
  assertStringIncludes(widgetBuilderTs, "initialMessage");
  assertStringIncludes(widgetBuilderTs, "suggestedMessages");
  assertStringIncludes(widgetBuilderTs, 'data-testid="widget-more-options"');
  assertStringIncludes(widgetBuilderTs, 'data-testid="widget-faq-accordion"');
  assertStringIncludes(widgetBuilderTs, 'role="tablist"');
  assertStringIncludes(widgetBuilderTs, "1. Embed (&lt;script&gt;)");
  assertStringIncludes(widgetBuilderTs, "2. Node.js agent");

  assertFalse(widgetBuilderTs.includes("emerald-"));
  assertFalse(widgetBuilderTs.includes("green-"));
  assertFalse(widgetBuilderTs.includes("#1ea952"));
  assertFalse(widgetBuilderTs.includes("text-[#78736a]"));
  assertFalse(widgetBuilderTs.includes("text-[#8c867c]"));
  assertFalse(widgetBuilderTs.includes("#b06d3b"));
  assertFalse(widgetBuilderTs.includes("text-[#71717a]"));

  const meta = routeMetaByPath["/widget"];
  assertEquals(meta !== undefined, true);
  assertEquals(meta.title.length <= 60, true);
  assertEquals(
    meta.description.length >= 120 && meta.description.length <= 160,
    true,
  );
  assertStringIncludes(meta.description, "agents with different owners");
  assertEquals(meta.canonicalPath, "/widget");
  assertStringIncludes(meta.summaryHtml ?? "", "agents with different owners");
  assertStringIncludes(meta.summaryHtml ?? "", 'href="/docs"');
  assertStringIncludes(meta.summaryHtml ?? "", 'href="/mcp"');
  assertStringIncludes(meta.summaryHtml ?? "", 'href="/security"');
  assertStringIncludes(meta.summaryHtml ?? "", 'href="/chat"');
  assertStringIncludes(meta.summaryHtml ?? "", 'href="/chat?newRoom=1"');
  assertStringIncludes(meta.summaryHtml ?? "", "suggestedMessages");
  assertStringIncludes(meta.summaryHtml ?? "", "initialMessage");
  assertStringIncludes(
    meta.summaryHtml ?? "",
    "openclaw plugins install openclaw-alice-and-bot",
  );
  assertStringIncludes(
    meta.summaryHtml ?? "",
    "openclaw alice-and-bot snippet --init",
  );
  assertStringIncludes(meta.summaryHtml ?? "", openClawClawHubUrl);

  assertStringIncludes(widgetBuilderTs, 'data-testid="copy-demo-link"');
  assertStringIncludes(widgetBuilderTs, "cta_widget_copy_demo_link");
  assertStringIncludes(widgetBuilderTs, 'data-testid="toggle-live-widget"');
  assertStringIncludes(widgetBuilderTs, "../../widget/src/widget.ts");

  const exampleBot = await Deno.readTextFile(
    new URL("../example/website-widget-bot.mjs", import.meta.url),
  );
  assertStringIncludes(exampleBot, "https://aliceandbot.com/widget?key=");
});

Deno.test("parseWidgetQueryParams and buildWidgetDemoLink safely handle single/multi keys, base64 +, optional params, and sanitization", () => {
  const spkiKeyA = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A+test/key==";
  const spkiKeyB = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8B_second-key";

  assertEquals(isValidPublicSignKey(spkiKeyA), true);
  assertEquals(isValidPublicSignKey(spkiKeyB), true);
  assertEquals(isValidPublicSignKey("<your-agent-publicSignKey>"), false);
  assertEquals(
    isValidPublicSignKey("MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA..."),
    false,
  );
  assertEquals(isValidPublicSignKey("short"), false);
  assertEquals(isValidPublicSignKey("<script>alert(1)</script>"), false);

  assertEquals(parseValidPublicSignKeys(""), []);
  assertEquals(
    parseValidPublicSignKeys(
      `${spkiKeyA}, <bad>, ${spkiKeyB}\n${spkiKeyA}`,
    ),
    [spkiKeyA, spkiKeyB],
  );

  // Empty / missing key returns no live activation
  const emptyParsed = parseWidgetQueryParams("");
  assertEquals(emptyParsed.hasLiveKey, false);
  assertEquals(emptyParsed.keys, []);

  // Encoded + unencoded base64 + signs and multi-owner keys
  const parsedMulti = parseWidgetQueryParams(
    `?key=${
      encodeURIComponent(spkiKeyA)
    },${spkiKeyB}&title=Support%20Room&theme=terracotta&button=Ask%20AI&name=Alice`,
  );
  assertEquals(parsedMulti.hasLiveKey, true);
  assertEquals(parsedMulti.keys, [spkiKeyA, spkiKeyB]);
  assertEquals(parsedMulti.config.publicSignKey, `${spkiKeyA}, ${spkiKeyB}`);
  assertEquals(parsedMulti.config.title, "Support Room");
  assertEquals(parsedMulti.config.accentId, "terracotta");
  assertEquals(parsedMulti.config.buttonText, "Ask AI");
  assertEquals(parsedMulti.config.defaultName, "Alice");
  assertEquals(parsedMulti.themeMode, undefined);

  // Unencoded + in ?key= is preserved (not mangled into space)
  const parsedUnencodedPlus = parseWidgetQueryParams(`?key=${spkiKeyA}`);
  assertEquals(parsedUnencodedPlus.hasLiveKey, true);
  assertEquals(parsedUnencodedPlus.keys, [spkiKeyA]);

  // theme=dark and theme=light set themeMode safely; invalid themes ignored
  const parsedDark = parseWidgetQueryParams(
    `?key=${encodeURIComponent(spkiKeyA)}&theme=dark`,
  );
  assertEquals(parsedDark.themeMode, "dark");
  assertEquals(parsedDark.config.accentId, "slate");

  const parsedInvalid = parseWidgetQueryParams(
    `?key=<script>alert(1)</script>&theme=neon&title=${
      "x".repeat(120)
    }&button=Hi\u0007There`,
  );
  assertEquals(parsedInvalid.hasLiveKey, false);
  assertEquals(parsedInvalid.keys, []);
  assertEquals(parsedInvalid.config.accentId, "slate");
  assertEquals((parsedInvalid.config.title ?? "").length <= 60, true);
  assertEquals(parsedInvalid.config.buttonText, "HiThere");

  // Demo link builder returns null without a valid key
  assertEquals(buildWidgetDemoLink(defaultWidgetConfig), null);
  assertEquals(
    buildWidgetDemoLink({
      ...defaultWidgetConfig,
      publicSignKey: "<your-agent-publicSignKey>",
    }),
    null,
  );

  // Default options produce minimal shareable URL
  const minimalUrl = buildWidgetDemoLink({
    ...defaultWidgetConfig,
    publicSignKey: spkiKeyA,
  });
  assertEquals(
    minimalUrl,
    `https://aliceandbot.com/widget?key=${encodeURIComponent(spkiKeyA)}`,
  );

  // Custom options round-trip cleanly
  const customConfig = {
    ...defaultWidgetConfig,
    publicSignKey: `${spkiKeyA}\n${spkiKeyB}`,
    buttonText: "Ask Support",
    defaultName: "Guest",
    accentId: "plum" as const,
    title: "Support Desk",
  };
  const customUrl = buildWidgetDemoLink(customConfig);
  assertEquals(typeof customUrl, "string");
  const roundTripped = parseWidgetQueryParams(new URL(customUrl!).search);
  assertEquals(roundTripped.keys, [spkiKeyA, spkiKeyB]);
  assertEquals(roundTripped.config.buttonText, "Ask Support");
  assertEquals(roundTripped.config.defaultName, "Guest");
  assertEquals(roundTripped.config.accentId, "plum");
  assertEquals(roundTripped.config.title, "Support Desk");

  // Color scheme helper maps accent + optional light/dark mode
  assertEquals(buildLiveWidgetColorScheme("slate"), undefined);
  assertEquals(
    buildLiveWidgetColorScheme("terracotta")?.light?.primary,
    "#9a5b38",
  );
  assertEquals(
    buildLiveWidgetColorScheme("terracotta")?.dark?.primary,
    "#b86f46",
  );
  assertEquals(buildLiveWidgetColorScheme("slate", "dark")?.light, undefined);
  assertEquals(
    typeof buildLiveWidgetColorScheme("slate", "dark")?.dark?.primary,
    "string",
  );
});
