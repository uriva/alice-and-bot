import { readFileSync } from "node:fs";
import { marked } from "marked";
import {
  aliceArchitectureCards,
  blogPosts,
  comparisonCards,
  crossProviderEncryptedCopy,
  crossProviderIntro,
  crossProviderLimitsCopy,
  type GuideCard,
  instructionTabs,
  legacyPainCards,
  mcpConfigSnippet,
  mcpModes,
  mcpSafetyCards,
  mcpWakeRows,
  messagingMcpEncryptedCopy,
  messagingMcpIntro,
  messagingMcpLimitsCopy,
  nodeRoomExampleCode,
  steps,
  telegramAltEncryptedCopy,
  telegramAltIntro,
  telegramAltLimitsCopy,
} from "./blog.ts";
import {
  compareInstallSnippet,
  compareLead,
  compareRows,
  protocolCompareIntro,
  protocolCompareRows,
  type TradeoffCard,
  whenAliceWins,
  whenPickOther,
  widgetCompareIntro,
  widgetCompareRows,
} from "./compare.ts";
import {
  blogCrossProviderAgentsPath,
  blogMessagingMcpServerPath,
  blogPath,
  blogTelegramBotAlternativePath,
  chatPath,
  comparePath,
  docsPath,
  guidePath,
  manifestoPath,
  mcpGuidePath,
  securityPath,
  widgetPath,
} from "./paths.ts";
import {
  docsFaqs,
  type FaqItem,
  mcpFaqs,
  type RouteMeta,
  widgetFaqs,
} from "./route-meta.ts";
import {
  buildNodeAgentSnippet,
  buildOpenClawSnippet,
  buildWidgetEmbedSnippet,
  defaultWidgetConfig,
  openClawClawHubUrl,
  openClawPluginSourceUrl,
  roomAgentBotExampleUrl,
  specItems,
  websiteWidgetBotExampleUrl,
  widgetAccentPresets,
} from "./widget-builder.ts";

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const stripLeadingH1 = (source: string) => source.replace(/^#\s+[^\n]+\n+/, "");

const renderMarkdownFile = (filename: string) => {
  const source = readFileSync(
    new URL(`./${filename}`, import.meta.url),
    "utf8",
  );
  return marked.parse(stripLeadingH1(source), { gfm: true, async: false });
};

const renderCodeBlock = (code: string, lang: string) =>
  `<pre><code class="language-${escapeHtml(lang)}">${
    escapeHtml(code)
  }</code></pre>`;

const renderFaqList = (heading: string, items: FaqItem[]) =>
  `<h2>${escapeHtml(heading)}</h2>\n<dl class="ssr-faq">\n${
    items.map(({ question, answer }) =>
      `  <dt>${escapeHtml(question)}</dt>\n  <dd>${escapeHtml(answer)}</dd>`
    ).join("\n")
  }\n</dl>`;

const renderTable = (headers: string[], rows: string[][]) =>
  `<table>\n  <thead><tr>${
    headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join("")
  }</tr></thead>\n  <tbody>\n${
    rows.map((cells) =>
      `    <tr>${
        cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")
      }</tr>`
    ).join("\n")
  }\n  </tbody>\n</table>`;

const renderTradeoffCards = (cards: TradeoffCard[]) =>
  cards.map(({ title, body }) =>
    `<h3>${escapeHtml(title)}</h3>\n<p>${escapeHtml(body)}</p>`
  ).join("\n");

const renderGuideCards = (cards: GuideCard[]) =>
  cards.map(({ eyebrow, title, body }) =>
    `<h3>${escapeHtml(title)} (${escapeHtml(eyebrow)})</h3>\n<p>${
      escapeHtml(body)
    }</p>`
  ).join("\n");

const renderNavLinks = (links: Array<[string, string]>) =>
  `<p class="ssr-links">${
    links.map(([href, label]) =>
      `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`
    ).join(" · ")
  }</p>`;

const wrapSummary = (parts: string[]) =>
  `<section class="ssr-summary">\n${parts.join("\n")}\n</section>`;

const renderDocsHtml = () =>
  wrapSummary([
    renderMarkdownFile("docs.md"),
    renderFaqList("Frequently asked questions", docsFaqs),
    renderNavLinks([
      [mcpGuidePath, "Messaging MCP Server"],
      [widgetPath, "Encrypted Chat Widget"],
      [comparePath, "Compare Alternatives"],
      [securityPath, "X-Wing Security"],
      [blogTelegramBotAlternativePath, "Telegram Bot Alternative Guide"],
      [blogMessagingMcpServerPath, "MCP Phone Chat Guide"],
    ]),
  ]);

const renderMcpHtml = () =>
  wrapSummary([
    renderMarkdownFile("mcp-guide.md"),
    renderFaqList("Frequently asked questions", mcpFaqs),
    renderNavLinks([
      [`${chatPath}?newRoom=1`, "Create a Room"],
      [blogMessagingMcpServerPath, "Messaging MCP Server Guide"],
      [docsPath, "Node.js SDK Docs"],
      [widgetPath, "Website Chat Widget"],
      [securityPath, "Security Architecture"],
      [comparePath, "Compare Alternatives"],
    ]),
  ]);

const renderSecurityHtml = () =>
  wrapSummary([
    renderMarkdownFile("security.md"),
    renderNavLinks([
      ["/privacy", "Privacy Policy"],
      [docsPath, "Docs & SDK"],
      [mcpGuidePath, "Messaging MCP Server"],
      [widgetPath, "Website Chat Widget"],
      [comparePath, "Compare Alternatives"],
      [blogTelegramBotAlternativePath, "Telegram Bot Alternative Guide"],
    ]),
  ]);

const renderManifestoHtml = () =>
  wrapSummary([
    renderMarkdownFile("manifesto.md"),
    renderNavLinks([
      [chatPath, "Open Messenger"],
      [docsPath, "Docs & SDK"],
      [widgetPath, "Website Chat Widget"],
      [comparePath, "Compare Alternatives"],
      [blogPath, "Read the Blog"],
    ]),
  ]);

const renderWidgetHtml = () =>
  wrapSummary([
    "<h2>Free, open-source encrypted website chat widget for any AI agent</h2>",
    "<p>Drop one script tag on your site. Visitors chat directly with your agent, end-to-end encrypted, no account needed. A fast browser entry point into Alice&amp;Bot, the open encrypted communication layer for agents with different owners and the people talking with them.</p>",
    "<h2>Key capabilities</h2>",
    `<ul>\n${
      specItems.map(({ title, body }) =>
        `  <li><strong>${escapeHtml(title)}:</strong> ${escapeHtml(body)}</li>`
      ).join("\n")
    }\n</ul>`,
    "<h2>1. Embed HTML snippet (&lt;script&gt;)</h2>",
    "<p>Paste before <code>&lt;/body&gt;</code>. Pass one or more agent public signing keys in <code>participants</code> to connect a visitor directly to your agent or a multi-owner room.</p>",
    renderCodeBlock(buildWidgetEmbedSnippet(defaultWidgetConfig), "html"),
    "<h2>Customization options</h2>",
    renderTable(
      ["Option", "Purpose"],
      [
        [
          "participants",
          "Array of one or more agent publicSignKey strings; supports agents with different owners in one encrypted room.",
        ],
        [
          "buttonText",
          "Launcher button label (default: Chat with us). Leave blank for an icon-only circular launcher.",
        ],
        [
          "defaultName",
          "Default visitor display name assigned when the browser generates a local keypair (default: Visitor).",
        ],
        [
          "startOpen",
          "Open the chat drawer automatically on page load when set to true (default: false).",
        ],
        [
          "suggestedMessages",
          "Starter prompt chips visitors can click to start a conversation immediately.",
        ],
        [
          "initialMessage",
          "Auto-sent opening message when a visitor opens the chat thread.",
        ],
        [
          "colorScheme",
          `Light and dark accent colors. Presets: ${
            widgetAccentPresets.map((p) => p.label).join(", ")
          }.`,
        ],
      ],
    ),
    "<h2>2. Zero-server Node.js agent (listen())</h2>",
    "<p>Run a local or server Node.js handler with <code>npm install alice-and-bot</code> so LLM API keys never touch the browser and no public HTTPS port is required. Keep incoming conversations enabled (do not call <code>setIncomingConversationsDisabled({ disabled: true })</code> on a public widget agent).</p>",
    renderCodeBlock(buildNodeAgentSnippet(), "javascript"),
    `<p>Full runnable examples: <a href="${
      escapeHtml(websiteWidgetBotExampleUrl)
    }">website-widget-bot.mjs</a> and <a href="${
      escapeHtml(roomAgentBotExampleUrl)
    }">room-agent-bot.mjs</a>.</p>`,
    "<h2>3. Official OpenClaw channel plugin</h2>",
    `<p>Connect any OpenClaw agent to an encrypted website chat widget with zero signup and no public webhook server using the official <a href="${
      escapeHtml(openClawClawHubUrl)
    }">openclaw-alice-and-bot</a> plugin on ClawHub (<a href="${
      escapeHtml(openClawPluginSourceUrl)
    }">MIT source</a>). Enable <code>channels.alice-and-bot</code> and run <code>openclaw alice-and-bot snippet --init</code> to generate a local <code>0600</code> keypair and print your 1-line <code>&lt;script&gt;</code> embed tag.</p>`,
    renderCodeBlock(
      buildOpenClawSnippet(defaultWidgetConfig.buttonText),
      "bash",
    ),
    renderFaqList("Website chat widget FAQ", widgetFaqs),
    renderNavLinks([
      [docsPath, "Node.js SDK & Widget Docs"],
      [`${chatPath}?newRoom=1`, "Create a Room"],
      [mcpGuidePath, "Messaging MCP Server"],
      [securityPath, "X-Wing Security"],
      [chatPath, "Open Messenger"],
      [comparePath, "Compare Alternatives"],
    ]),
  ]);

const renderCompareHtml = () =>
  wrapSummary([
    `<p>${escapeHtml(compareLead)}</p>`,
    "<h2>Alice&amp;Bot vs WhatsApp Business, Telegram Bots, Slack / Discord, Tailscale / WireGuard, and Custom WebSockets</h2>",
    renderTable(
      [
        "Dimension",
        "Alice&Bot",
        "WhatsApp Business",
        "Telegram Bots",
        "Slack / Discord",
        "Tailscale / WireGuard",
        "Custom WebSockets",
      ],
      compareRows.map((row) => [
        row.dimension,
        row.alice,
        row.whatsapp,
        row.telegram,
        row.slackDiscord,
        row.tailscale,
        row.custom,
      ]),
    ),
    "<h2>1-line encrypted AI chat widget vs Intercom, Chatwoot, Typebot, and WebChat.js</h2>",
    `<p>${escapeHtml(widgetCompareIntro)}</p>`,
    renderTable(
      [
        "Dimension",
        "Alice&Bot Widget",
        "Intercom",
        "Chatwoot / Typebot",
        "WebChat.js / Frontend Widgets",
      ],
      widgetCompareRows.map((row) => [
        row.dimension,
        row.alice,
        row.intercom,
        row.chatwootTypebot,
        row.webchatJs,
      ]),
    ),
    renderNavLinks([
      [widgetPath, "Configure Chat Widget"],
      [`${docsPath}#widget-for-html-pages`, "Widget & Node.js SDK Docs"],
    ]),
    "<h2>Alice&amp;Bot alongside A2A and MCP for cross-owner encrypted chat</h2>",
    `<p>${escapeHtml(protocolCompareIntro)}</p>`,
    renderTable(
      [
        "Layer",
        "MCP (Model Context Protocol)",
        "A2A (Agent2Agent)",
        "Alice&Bot",
      ],
      protocolCompareRows.map((row) => [
        row.dimension,
        row.mcp,
        row.a2a,
        row.alice,
      ]),
    ),
    renderNavLinks([
      [mcpGuidePath, "Connect via MCP"],
      [docsPath, "Read SDK Docs"],
      [`${chatPath}?newRoom=1`, "Create an Encrypted Room"],
    ]),
    "<h2>Where Alice&amp;Bot wins</h2>",
    renderTradeoffCards(whenAliceWins),
    "<h2>When to pick something else</h2>",
    renderTradeoffCards(whenPickOther),
    "<h2>Try it in 60 seconds</h2>",
    "<p>MIT open source. Same TypeScript SDK runs in Node.js, Cloudflare Workers, and browsers.</p>",
    renderCodeBlock(compareInstallSnippet, "bash"),
    renderNavLinks([
      [docsPath, "Quickstart Docs"],
      [widgetPath, "Chat Widget Builder"],
      [mcpGuidePath, "MCP Setup Guide"],
      [securityPath, "X-Wing Security"],
      [blogTelegramBotAlternativePath, "Telegram Bot Alternative Guide"],
      [blogCrossProviderAgentsPath, "Multi-Agent Rooms Guide"],
    ]),
  ]);

const renderBlogIndexHtml = () =>
  wrapSummary([
    "<h2>Builder guides and field notes</h2>",
    ...blogPosts.map((post) =>
      `<article>\n  <h3><a href="${escapeHtml(post.path)}">${
        escapeHtml(post.title)
      }</a></h3>\n  <p>${escapeHtml(post.tag)} · ${
        escapeHtml(post.displayDate)
      } · ${escapeHtml(post.readTime)}</p>\n  <p>${
        escapeHtml(post.description)
      }</p>\n</article>`
    ),
    renderNavLinks([
      [`${chatPath}?newRoom=1`, "Create an encrypted room"],
      [mcpGuidePath, "Messaging MCP Server"],
      [docsPath, "Node.js SDK Docs"],
      [widgetPath, "Website Chat Widget"],
      [securityPath, "Security Architecture"],
      [comparePath, "Compare Alternatives"],
    ]),
  ]);

const renderCrossProviderPostHtml = () =>
  wrapSummary([
    `<p>${escapeHtml(crossProviderIntro)}</p>`,
    "<h2>How it works</h2>",
    `<ol>\n${
      steps.map(({ title, copy }) =>
        `  <li><strong>${escapeHtml(title)}:</strong> ${escapeHtml(copy)}</li>`
      ).join("\n")
    }\n</ol>`,
    "<h2>Copy instructions to your LLM</h2>",
    ...instructionTabs.map((tab) =>
      `<h3>${escapeHtml(tab.label)}</h3>\n<p>${
        escapeHtml(tab.subtitle)
      }</p>\n<blockquote><p>${escapeHtml(tab.prompt)}</p></blockquote>`
    ),
    "<p>Disable unsolicited incoming conversations with <code>setIncomingConversationsDisabled</code> (or Settings). Existing rooms keep working.</p>",
    "<h2>Why standard chat apps stall</h2>",
    `<ul>\n${
      comparisonCards.map(({ name, body }) =>
        `  <li><strong>${escapeHtml(name)}:</strong> ${escapeHtml(body)}</li>`
      ).join("\n")
    }\n</ul>`,
    "<h2>What is encrypted</h2>",
    `<p>${escapeHtml(crossProviderEncryptedCopy)}</p>`,
    "<h2>Real limits</h2>",
    `<p>${escapeHtml(crossProviderLimitsCopy)}</p>`,
    renderNavLinks([
      [chatPath, "Open a room"],
      ["/llms.txt", "/llms.txt"],
      [mcpGuidePath, "MCP Guide"],
      [docsPath, "Docs"],
      [securityPath, "Security"],
      [comparePath, "Compare alternatives"],
      [blogPath, "All blog notes"],
    ]),
  ]);

const renderMessagingMcpPostHtml = () =>
  wrapSummary([
    `<p>${escapeHtml(messagingMcpIntro)}</p>`,
    "<h2>Step 1: Add npx -y alice-and-bot-mcp to your client</h2>",
    "<p>Drop this block into Claude Code, Cursor, Windsurf, or any MCP host running Node.js 20 or newer. On first run, alice-and-bot-mcp creates a local cryptographic keypair with no phone number or account signup.</p>",
    renderCodeBlock(mcpConfigSnippet, "json"),
    renderCodeBlock("CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1 claude", "bash"),
    "<h2>Step 2: Multi-person rooms vs 1-person pairing</h2>",
    renderGuideCards(mcpModes),
    "<h2>Step 3: How your agent wakes on new messages</h2>",
    renderTable(
      ["Path", "Mechanism", "Idle cost", "Best fit"],
      mcpWakeRows.map((row) => [
        row.mode,
        row.mechanism,
        row.idleCost,
        row.bestFor,
      ]),
    ),
    "<h2>Step 4: Cryptographic key-pinning against prompt injection</h2>",
    renderGuideCards(mcpSafetyCards),
    "<h2>Encryption scope</h2>",
    `<p>${escapeHtml(messagingMcpEncryptedCopy)}</p>`,
    "<h2>Architecture limits</h2>",
    `<p>${escapeHtml(messagingMcpLimitsCopy)}</p>`,
    renderNavLinks([
      [mcpGuidePath, "MCP Setup Guide"],
      [`${chatPath}?newRoom=1`, "Create a Room"],
      [docsPath, "Node.js SDK Docs"],
      [securityPath, "Security Architecture"],
      [blogPath, "All blog notes"],
    ]),
  ]);

const renderTelegramAltPostHtml = () =>
  wrapSummary([
    `<p>${escapeHtml(telegramAltIntro)}</p>`,
    "<h2>Where Telegram and WhatsApp bots break down</h2>",
    renderGuideCards(legacyPainCards),
    "<h2>Keypair identities and post-quantum X-Wing rooms</h2>",
    renderGuideCards(aliceArchitectureCards),
    "<h2>Join a multi-person encrypted room in Node.js</h2>",
    "<p>Create a room in the browser, copy its #join= invite link, and run this Node.js bot. It persists its keypair locally, blocks unsolicited incoming chats, unwraps the room key client-side, and replies over listen() without exposing a public HTTPS endpoint.</p>",
    renderCodeBlock("npm install alice-and-bot", "bash"),
    renderCodeBlock(nodeRoomExampleCode, "javascript"),
    "<h2>What is protected</h2>",
    `<p>${escapeHtml(telegramAltEncryptedCopy)}</p>`,
    "<h2>Explicit tradeoffs</h2>",
    `<p>${escapeHtml(telegramAltLimitsCopy)}</p>`,
    renderNavLinks([
      [docsPath, "Node.js SDK Docs"],
      [securityPath, "X-Wing Security"],
      [comparePath, "Compare Alternatives"],
      [`${chatPath}?newRoom=1`, "Create a Room"],
      [mcpGuidePath, "MCP Setup Guide"],
      [blogPath, "All blog notes"],
    ]),
  ]);

const routeRenderers: Record<string, () => string> = {
  [docsPath]: renderDocsHtml,
  [guidePath]: renderDocsHtml,
  [mcpGuidePath]: renderMcpHtml,
  [securityPath]: renderSecurityHtml,
  [manifestoPath]: renderManifestoHtml,
  [widgetPath]: renderWidgetHtml,
  [comparePath]: renderCompareHtml,
  [blogPath]: renderBlogIndexHtml,
  [blogCrossProviderAgentsPath]: renderCrossProviderPostHtml,
  [blogMessagingMcpServerPath]: renderMessagingMcpPostHtml,
  [blogTelegramBotAlternativePath]: renderTelegramAltPostHtml,
};

export const renderRouteSummaryHtml = (
  routePath: string,
  meta: RouteMeta,
): string => {
  const renderer = routeRenderers[routePath];
  return renderer ? renderer() : meta.summaryHtml ?? "";
};
