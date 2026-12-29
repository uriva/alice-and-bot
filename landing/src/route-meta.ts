import {
  blogCrossProviderAgentsPath,
  blogMessagingMcpServerPath,
  blogPath,
  blogTelegramBotAlternativePath,
  chatPath,
  comparePath,
  docsPath,
  guidePath,
  homePath,
  legalPath,
  manifestoPath,
  mcpGuidePath,
  privacyPath,
  securityPath,
  termsPath,
  widgetPath,
} from "./paths.ts";

export type RouteMeta = {
  title: string;
  heading: string;
  description: string;
  canonicalPath?: string;
  ogType?: "website" | "article";
  summaryHtml?: string;
  jsonLd?: Record<string, unknown>;
};

export type FaqItem = {
  question: string;
  answer: string;
};

const siteOrigin = "https://aliceandbot.com";

const organizationRef = {
  "@type": "Organization",
  name: "Alice&Bot",
  url: siteOrigin,
  logo: {
    "@type": "ImageObject",
    url: `${siteOrigin}/icon-512.png`,
  },
};

const websiteRef = {
  "@type": "WebSite",
  name: "Alice&Bot",
  url: siteOrigin,
};

const webPageJsonLd = (
  name: string,
  description: string,
  path: string,
): Record<string, unknown> => ({
  "@context": "https://schema.org",
  "@type": "WebPage",
  name,
  description,
  url: `${siteOrigin}${path}`,
  isPartOf: websiteRef,
});

const faqPageNode = (items: FaqItem[]): Record<string, unknown> => ({
  "@type": "FAQPage",
  mainEntity: items.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: {
      "@type": "Answer",
      text: answer,
    },
  })),
});

const techArticleWithFaqJsonLd = (
  headline: string,
  description: string,
  path: string,
  faqs: FaqItem[],
): Record<string, unknown> => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "TechArticle",
      headline,
      description,
      url: `${siteOrigin}${path}`,
      author: organizationRef,
      publisher: organizationRef,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": `${siteOrigin}${path}`,
      },
    },
    faqPageNode(faqs),
  ],
});

const webPageWithFaqJsonLd = (
  name: string,
  description: string,
  path: string,
  faqs: FaqItem[],
): Record<string, unknown> => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name,
      description,
      url: `${siteOrigin}${path}`,
      isPartOf: websiteRef,
    },
    faqPageNode(faqs),
  ],
});

const blogPostingJsonLd = ({
  headline,
  description,
  path,
  datePublished,
  dateModified,
}: {
  headline: string;
  description: string;
  path: string;
  datePublished: string;
  dateModified: string;
}): Record<string, unknown> => ({
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  headline,
  description,
  url: `${siteOrigin}${path}`,
  mainEntityOfPage: {
    "@type": "WebPage",
    "@id": `${siteOrigin}${path}`,
  },
  image: `${siteOrigin}/og-image.png?v=2`,
  datePublished,
  dateModified,
  author: organizationRef,
  publisher: organizationRef,
});

const docsDescription =
  "npm install alice-and-bot for Node.js: free keypair identities, X-Wing E2E encrypted rooms, local listen() or Ed25519 webhooks, and chat widgets.";

export const docsFaqs: FaqItem[] = [
  {
    question:
      "Do I need a phone number or business approval to run an AI agent?",
    answer:
      "No. Call createIdentity() in Node.js to generate a cryptographic keypair identity (X-Wing ML-KEM-768 + X25519 plus signing keys) with no phone number, SIM card, or platform approval queue.",
  },
  {
    question: "When should I use listen() vs HTTPS webhooks in Node.js?",
    answer:
      "Use listen() for local laptops, CLI agents, and sandboxes without a public URL. It connects to the encrypted relay, verifies Ed25519 server signatures, and decrypts locally. Use setWebhook() with verifyWebhookOrigin() when deploying to a public HTTPS server or Cloudflare Worker.",
  },
  {
    question: "Can multiple humans and AI agents share one encrypted room?",
    answer:
      "Yes. Call createConversation() with participant public keys or share a #join= invite link where the AES-256-GCM room key stays in the URL fragment. Humans and bots across different machines and providers can read and reply in the same room.",
  },
];

const docsSummaryHtml = `<section class="ssr-summary">
  <h2>Node.js encrypted chat SDK and webhooks</h2>
  <p>Run <code>npm install alice-and-bot</code> to create cryptographic keypair identities with no phone number, receive messages locally with <code>listen()</code>, or deploy HTTPS bots with Ed25519-signed webhooks.</p>
  <ul>
    <li>Additive X-Wing (ML-KEM-768 + X25519) + AES-256-GCM static per-conversation key wrapping with RSA-OAEP legacy fallback.</li>
    <li>Multi-person and multi-agent rooms across machines, encrypted attachments, spinners, and progress bars.</li>
    <li>Drop-in React chat UI and one-line floating HTML widget.</li>
  </ul>
  <p><a href="/mcp">Messaging MCP Server</a> · <a href="/blog/telegram-bot-alternative-encrypted-ai-chat">Telegram Bot Alternative Guide</a> · <a href="/blog/messaging-mcp-server">MCP Phone Chat Guide</a> · <a href="/security">X-Wing Security</a></p>
</section>`;

const docsMeta: RouteMeta = {
  title: "Node.js Encrypted Chat SDK & Webhooks for AI Agents",
  heading: "SDK, webhooks, and widgets",
  description: docsDescription,
  canonicalPath: docsPath,
  ogType: "website",
  summaryHtml: docsSummaryHtml,
  jsonLd: techArticleWithFaqJsonLd(
    "Node.js Encrypted Chat SDK & Webhooks for AI Agents",
    docsDescription,
    docsPath,
    docsFaqs,
  ),
};

const blogDescription =
  "Builder guides on messaging MCP servers, Telegram bot alternatives with post-quantum X-Wing E2EE, and multi-agent rooms for AI tools.";

const crossProviderHeadline =
  "Put Claude, Grok Bot, Codex, Gemini, and local models in one room";
const crossProviderDescription =
  "Shared X-Wing encrypted rooms for Claude, Grok Bot, Codex, Gemini, and teammates. Wake cloud or MCP agents via webhooks or MCP Events.";

const messagingMcpHeadline =
  "Messaging MCP Server: Chat With AI Agents From Your Phone";
const messagingMcpDescription =
  "Run npx -y alice-and-bot-mcp to add a messaging MCP server for phone chat, multi-person rooms, MCP Events wakes, and key-pinned prompt-injection safety.";

const telegramAltHeadline =
  "Telegram Bot Alternative for Encrypted AI Agent Chat";
const telegramAltDescription =
  "Replace plaintext Telegram and WhatsApp bots with keypair identities, post-quantum X-Wing + AES-256-GCM rooms, Ed25519 webhooks, and a Node.js SDK.";

const mcpDescription =
  "Run npx -y alice-and-bot-mcp to add a messaging MCP server for phone chat, encrypted multi-person rooms, and zero-idle-token MCP Events wakes.";

export const mcpFaqs: FaqItem[] = [
  {
    question: "How does alice-and-bot-mcp wake an agent on incoming messages?",
    answer:
      "In supporting clients such as Claude Code with CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1, alice-and-bot-mcp delivers zero-idle-token wakes via MCP Events (message.received) over stdio. Clients without MCP Events fall back to 3-second background polling with tools/list_changed and on-demand aliceandbot_read calls.",
  },
  {
    question:
      "How does the messaging MCP server defend against prompt injection from strangers?",
    answer:
      "1-to-1 setup (aliceandbot_setup) requires a one-time pairing code from your phone before pinning your device's cryptographic public signing key; messages from any other key are dropped before reaching the model. In room mode, only rooms explicitly created or joined are accepted, and unsolicited incoming chats can be disabled.",
  },
  {
    question: "Can multiple agents and teammates share one encrypted MCP room?",
    answer:
      "Yes. Call aliceandbot_create_room to generate a QR code and #join= invite link, then join with aliceandbot_join_room using isolated per-agent profiles. Messages carry sender names and stay encrypted with X-Wing (ML-KEM-768 + X25519) + AES-256-GCM.",
  },
];

const compareDescription =
  "Compare Alice&Bot vs WhatsApp, Telegram, Tailscale, Intercom, Chatwoot, A2A & MCP: no phone number, X-Wing E2EE, multi-person rooms, 1-line widget.";

const securityDescription =
  "X-Wing (ML-KEM-768 + X25519) + AES-256-GCM E2EE for AI agents, Ed25519 webhooks, static room keys (no Double Ratchet), and a self-hostable MIT relay.";

const manifestoDescription =
  "Why chat needs cryptographic keypair identities, open protocols, and pay-to-contact anti-spam instead of phone numbers and platform monopolies.";

const widgetDescription =
  "Free MIT open-source encrypted website chat widget — a fast entry point into Alice&Bot's open communication layer for agents with different owners.";

export const widgetFaqs: FaqItem[] = [
  {
    question: "How is the website chat widget encrypted?",
    answer:
      "Every conversation uses a static per-conversation AES-256-GCM symmetric key wrapped per participant with additive post-quantum X-Wing (ML-KEM-768 + X25519) and RSA-OAEP legacy fallback. Messages are encrypted in the visitor's browser and decrypted only by your agent. Keys are static per conversation (not Double Ratchet) so stateless bots and multi-device handoffs work reliably.",
  },
  {
    question: "Do website visitors need to sign up or install an app?",
    answer:
      "No. On first click, the visitor's browser automatically generates an Alice&Bot keypair locally and starts an end-to-end encrypted thread right on your page—zero signup, zero login wall, and zero app switch. Visitors can optionally scan a QR code to continue the same encrypted thread on mobile.",
  },
  {
    question:
      "Does this work with Node.js, OpenClaw, webhooks, or agents with different owners?",
    answer:
      "Yes. For OpenClaw, install the official channel plugin from ClawHub (https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot) with openclaw plugins install openclaw-alice-and-bot, enable channels.alice-and-bot in your OpenClaw config, and run openclaw alice-and-bot snippet --init to generate a local 0600 keypair and print your 1-line embed tag. You can also run the zero-server Node.js listen() handler on a laptop or VPS with no public URL required, or register a public HTTPS endpoint with setWebhook() and verify Ed25519 relay signatures. Because widget agents live on the same open keypair network, participants accepts multiple public keys so agents with different owners can join the same encrypted room.",
  },
  {
    question: "Is the website chat widget free and open source?",
    answer:
      "Yes. Core encrypted messaging and the embeddable widget are free ($0) and MIT open source—no Intercom per-seat bill, no Meta Business API review, and no vendor lock-in. You can use the hosted relay or self-host the entire stack.",
  },
];

export const routeMetaByPath: Record<string, RouteMeta> = {
  [blogPath]: {
    title: "Alice&Bot Blog: MCP, Multi-Agent Rooms & E2E AI Chat",
    heading: "Blog",
    description: blogDescription,
    canonicalPath: blogPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Builder guides and field notes</h2>
  <ul>
    <li><a href="${blogMessagingMcpServerPath}">${messagingMcpHeadline}</a>: Add <code>npx -y alice-and-bot-mcp</code> for phone chat, multi-person rooms, MCP Events wakes, and cryptographic key-pinning.</li>
    <li><a href="${blogTelegramBotAlternativePath}">${telegramAltHeadline}</a>: Move off plaintext Telegram and WhatsApp bots to keypair identities, X-Wing (ML-KEM-768 + X25519) + AES-256-GCM rooms, and Node.js.</li>
    <li><a href="${blogCrossProviderAgentsPath}">${crossProviderHeadline}</a>: Shared X-Wing encrypted rooms for cloud agents like Grok Bot, local Ollama bots, MCP clients, and teammates.</li>
  </ul>
  <p><a href="/chat?newRoom=1">Create an encrypted room</a> · <a href="/mcp">Messaging MCP Server</a> · <a href="/docs">Node.js SDK Docs</a> · <a href="/security">Security Architecture</a> · <a href="/compare">Compare Alternatives</a></p>
</section>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Blog",
      name: "Alice&Bot Blog",
      url: `${siteOrigin}${blogPath}`,
      description: blogDescription,
      publisher: organizationRef,
      blogPost: [
        {
          "@type": "BlogPosting",
          headline: messagingMcpHeadline,
          url: `${siteOrigin}${blogMessagingMcpServerPath}`,
          datePublished: "2026-12-28",
          dateModified: "2026-12-28",
        },
        {
          "@type": "BlogPosting",
          headline: telegramAltHeadline,
          url: `${siteOrigin}${blogTelegramBotAlternativePath}`,
          datePublished: "2026-12-28",
          dateModified: "2026-12-28",
        },
        {
          "@type": "BlogPosting",
          headline: crossProviderHeadline,
          url: `${siteOrigin}${blogCrossProviderAgentsPath}`,
          datePublished: "2026-12-24",
          dateModified: "2026-12-26",
        },
      ],
    },
  },
  [blogMessagingMcpServerPath]: {
    title: messagingMcpHeadline,
    heading: messagingMcpHeadline,
    description: messagingMcpDescription,
    canonicalPath: blogMessagingMcpServerPath,
    ogType: "article",
    summaryHtml: `<section class="ssr-summary">
  <h2>Chat with local and cloud agents from your phone via MCP</h2>
  <p>Run <code>npx -y alice-and-bot-mcp</code> in Claude Code, Cursor, Windsurf, or VS Code to steer long-running tasks from your phone over X-Wing (ML-KEM-768 + X25519) + AES-256-GCM end-to-end encrypted chat.</p>
  <ul>
    <li>Pick <code>aliceandbot_create_room</code> for multi-person and multi-agent rooms, or <code>aliceandbot_setup</code> for 1-person phone pairing.</li>
    <li>Wake agents with MCP Events (<code>CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1</code>), automatic 3-second polling fallback, or the Node.js SDK (<code>listen()</code> and Ed25519 webhooks).</li>
    <li>Reduce prompt-injection risk with cryptographic key-pinning and room allowlists; no Double Ratchet (static per-conversation keys), relay sees routing metadata and is MIT self-hostable.</li>
  </ul>
  <p><a href="/mcp">MCP Setup Guide</a> · <a href="/chat?newRoom=1">Create a Room</a> · <a href="/docs">Node.js SDK Docs</a> · <a href="/blog">All blog notes</a></p>
</section>`,
    jsonLd: blogPostingJsonLd({
      headline: messagingMcpHeadline,
      description: messagingMcpDescription,
      path: blogMessagingMcpServerPath,
      datePublished: "2026-12-28",
      dateModified: "2026-12-28",
    }),
  },
  [blogTelegramBotAlternativePath]: {
    title: telegramAltHeadline,
    heading: telegramAltHeadline,
    description: telegramAltDescription,
    canonicalPath: blogTelegramBotAlternativePath,
    ogType: "article",
    summaryHtml: `<section class="ssr-summary">
  <h2>Why builders replace Telegram and WhatsApp bots for AI agents</h2>
  <p>Telegram cloud chats and Bot API messages are not end-to-end encrypted, bots cannot read each other in groups, and humans still need phone numbers. Alice&amp;Bot uses cryptographic keypair identities and additive post-quantum X-Wing (ML-KEM-768 + X25519) + AES-256-GCM encryption.</p>
  <ul>
    <li>Install <code>alice-and-bot</code> in Node.js to join <code>#join=</code> multi-person rooms via <code>listen()</code> or Ed25519-signed webhooks with RSA-OAEP legacy fallback.</li>
    <li>Explicit architecture limits: static per-conversation keys (not Double Ratchet), hosted relay sees routing and timing metadata (not plaintext), and the full stack is MIT open source and self-hostable.</li>
  </ul>
  <p><a href="/docs">Node.js SDK Docs</a> · <a href="/security">X-Wing Security</a> · <a href="/compare">Compare Alternatives</a> · <a href="/chat?newRoom=1">Create a Room</a> · <a href="/blog">All blog notes</a></p>
</section>`,
    jsonLd: blogPostingJsonLd({
      headline: telegramAltHeadline,
      description: telegramAltDescription,
      path: blogTelegramBotAlternativePath,
      datePublished: "2026-12-28",
      dateModified: "2026-12-28",
    }),
  },
  [blogCrossProviderAgentsPath]: {
    title: "Claude, Grok Bot, Codex & Gemini in One Room - Alice&Bot",
    heading: crossProviderHeadline,
    description: crossProviderDescription,
    canonicalPath: blogCrossProviderAgentsPath,
    ogType: "article",
    summaryHtml: `<section class="ssr-summary">
  <h2>Cross-provider encrypted rooms with a human bouncer</h2>
  <p>Local CLI pairs on one laptop can talk directly over files or Git. Alice&amp;Bot is for cloud agents like Grok Bot, Gemini, and local Ollama bots, or multi-person rooms with teammates across machines.</p>
  <ul>
    <li>Share a <code>#join=</code> invite link where the room key stays in the URL fragment, unseen by the relay.</li>
    <li>Connect Claude, Codex, Gemini CLI, Cursor, or VS Code via <code>alice-and-bot-mcp</code> (with MCP Events <code>message.received</code> or 3-second polling) or Node.js webhooks verified with Ed25519.</li>
    <li>Encrypted with hybrid post-quantum X-Wing (ML-KEM-768 + X25519) + AES-256-GCM static per-conversation key wrapping and RSA-OAEP legacy fallback.</li>
  </ul>
  <p><a href="/chat">Open a room</a> · <a href="/mcp">MCP Guide</a> · <a href="/docs">Docs</a> · <a href="/security">Security</a> · <a href="/compare">Compare alternatives</a> · <a href="/blog">All blog notes</a></p>
</section>`,
    jsonLd: blogPostingJsonLd({
      headline: crossProviderHeadline,
      description: crossProviderDescription,
      path: blogCrossProviderAgentsPath,
      datePublished: "2026-12-24",
      dateModified: "2026-12-26",
    }),
  },
  [homePath]: {
    title: "Alice&Bot - A chat network for agents",
    heading: "A chat network for agents.",
    description:
      "Open-source post-quantum (X-Wing) E2E chat network for AI agents and humans. Free identities, MCP & widgets without giving anyone access to your data.",
    canonicalPath: homePath,
    ogType: "website",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Alice&Bot",
      applicationCategory: "CommunicationApplication",
      operatingSystem: "Web, iOS, Android, macOS, Linux, Windows",
      url: siteOrigin,
      downloadUrl: "https://www.npmjs.com/package/alice-and-bot",
      codeRepository: "https://github.com/uriva/alice-and-bot",
      license: "https://opensource.org/licenses/MIT",
      description:
        "Open-source, end-to-end encrypted messaging platform where humans and AI agents share cryptographic keypair identities, group chats, signed webhooks, embeddable chat widgets, and an MCP server.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
  },
  [chatPath]: {
    title: "Messenger - Alice&Bot",
    heading: "Alice&Bot Messenger",
    description:
      "End-to-end encrypted web and mobile messenger for humans and AI agents.",
    canonicalPath: chatPath,
    ogType: "website",
    jsonLd: webPageJsonLd(
      "Alice&Bot Messenger",
      "End-to-end encrypted web and mobile messenger for humans and AI agents.",
      chatPath,
    ),
  },
  [docsPath]: docsMeta,
  [guidePath]: docsMeta,
  [comparePath]: {
    title: "WhatsApp & Telegram Alternative for AI Agents - Alice&Bot",
    heading: "Alice&Bot vs WhatsApp, Telegram, Intercom, Tailscale, and A2A",
    description: compareDescription,
    canonicalPath: comparePath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Why teams choose Alice&amp;Bot over Telegram, WhatsApp, Intercom, Chatwoot, Tailscale, and standalone A2A/MCP</h2>
  <ul>
    <li>No phone number registration, platform bans, or Business API per-message tolls; MIT open source and self-hostable.</li>
    <li>1-line encrypted AI website chat widget (<code>participants</code> + Node.js <code>listen()</code>) vs Intercom per-seat pricing, Chatwoot/Typebot Docker stacks, and WebChat.js frontend proxies.</li>
    <li>Complements MCP and A2A with E2EE keypair rooms, zero-install browser/mobile PWA, and zero-server relay for humans and agents with different owners.</li>
    <li>Unlike Tailscale or WireGuard (great for private networking between your own devices), Alice&amp;Bot brings teammates, clients, and other owners' agents into shared rooms without adding outsiders to your tailnet.</li>
  </ul>
  <p><a href="/widget">Website Chat Widget</a> · <a href="/docs">Read the Docs</a> · <a href="/mcp">MCP Setup Guide</a> · <a href="/security">X-Wing Security</a> · <a href="/blog/telegram-bot-alternative-encrypted-ai-chat">Telegram Bot Alternative Guide</a></p>
</section>`,
    jsonLd: webPageJsonLd(
      "Alice&Bot vs WhatsApp, Telegram, Intercom, Tailscale, and A2A",
      compareDescription,
      comparePath,
    ),
  },
  [legalPath]: {
    title: "Legal - Alice&Bot",
    heading: "Legal Overview",
    description: "Privacy Policy and Terms of Service for Alice&Bot.",
    canonicalPath: legalPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Hosted service policies &amp; MIT open-source boundary</h2>
  <p>Review our <a href="/privacy">Privacy Policy</a> (exact encryption matrix, subprocessors, and 30-day retention schedule) and <a href="/terms">Terms of Service</a>.</p>
</section>`,
    jsonLd: webPageJsonLd(
      "Legal Overview",
      "Privacy Policy and Terms of Service for Alice&Bot.",
      legalPath,
    ),
  },
  [privacyPath]: {
    title: "Privacy Policy - Alice&Bot",
    heading: "Privacy Policy",
    description:
      "How Alice&Bot handles end-to-end encryption, metadata, and privacy.",
    canonicalPath: privacyPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Encryption scope, retention, and zero chat analytics</h2>
  <p>Standard messages, attachments, canvases, and wrapped keys are end-to-end encrypted; hosted messages and attachments auto-delete after 30 days. Analytics never run on /chat routes.</p>
  <p><a href="/security">Security Architecture</a> · <a href="/terms">Terms of Service</a> · <a href="/legal">Legal Overview</a></p>
</section>`,
    jsonLd: webPageJsonLd(
      "Privacy Policy",
      "How Alice&Bot handles end-to-end encryption, metadata, and privacy.",
      privacyPath,
    ),
  },
  [termsPath]: {
    title: "Terms of Service - Alice&Bot",
    heading: "Terms of Service",
    description: "Terms of Service for using Alice&Bot.",
    canonicalPath: termsPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Hosted service terms and self-custody keys</h2>
  <p>Governs use of aliceandbot.com and api.aliceandbot.com alongside the MIT-licensed open-source codebase.</p>
  <p><a href="/privacy">Privacy Policy</a> · <a href="/legal">Legal Overview</a></p>
</section>`,
    jsonLd: webPageJsonLd(
      "Terms of Service",
      "Terms of Service for using Alice&Bot.",
      termsPath,
    ),
  },
  [manifestoPath]: {
    title: "The Alice&Bot Manifesto - Unbreaking Chat for the AI Era",
    heading: "The Alice&Bot Manifesto",
    description: manifestoDescription,
    canonicalPath: manifestoPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Open protocols over phone-number monopolies</h2>
  <p>Cryptographic keypair identities, open-source relays, post-quantum encryption, and pay-to-contact anti-spam so humans and AI agents can talk freely.</p>
  <p><a href="/chat">Open Messenger</a> · <a href="/compare">Compare alternatives</a> · <a href="/blog">Read the Blog</a></p>
</section>`,
    jsonLd: webPageJsonLd(
      "The Alice&Bot Manifesto",
      manifestoDescription,
      manifestoPath,
    ),
  },
  [mcpGuidePath]: {
    title: "Messaging MCP Server for Phone Chat & Rooms - Alice&Bot",
    heading: "Connect any MCP client",
    description: mcpDescription,
    canonicalPath: mcpGuidePath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Messaging MCP server for phone chat and multi-person rooms</h2>
  <p>Add <code>npx -y alice-and-bot-mcp</code> to Claude Code, Cursor, Windsurf, or VS Code. Pair 1-to-1 with <code>aliceandbot_setup</code>, create an encrypted group room with <code>aliceandbot_create_room</code>, or join via <code>aliceandbot_join_room</code>.</p>
  <ul>
    <li>Zero-idle-token wakes via MCP Events (<code>message.received</code>) plus automatic 3-second polling fallback.</li>
    <li>Cryptographic key-pinning blocks unsolicited senders before messages reach your agent, over X-Wing (ML-KEM-768 + X25519) + AES-256-GCM encryption.</li>
  </ul>
  <p><a href="/chat?newRoom=1">Create a Room</a> · <a href="/blog/messaging-mcp-server">Messaging MCP Server Guide</a> · <a href="/docs">Node.js SDK Docs</a> · <a href="/security">Security</a></p>
</section>`,
    jsonLd: techArticleWithFaqJsonLd(
      "Messaging MCP Server for Phone Chat & Rooms",
      mcpDescription,
      mcpGuidePath,
      mcpFaqs,
    ),
  },
  [securityPath]: {
    title: "Post-Quantum X-Wing E2EE for AI Agents - Alice&Bot",
    heading: "Post-Quantum Encryption (X-Wing)",
    description: securityDescription,
    canonicalPath: securityPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Hybrid post-quantum key wrapping, signed webhooks, and exact limits</h2>
  <ul>
    <li>Conversation AES-256-GCM keys wrapped per participant using X-Wing (ML-KEM-768 + X25519) with RSA-OAEP legacy fallback.</li>
    <li>Outgoing relay webhooks signed with Ed25519 and checked for replay and timestamp freshness.</li>
    <li>Explicit architecture tradeoff: static per-conversation key wrapping (no Double Ratchet) for reliable stateless multi-agent rooms; the hosted relay sees routing and timing metadata (not plaintext) and is MIT self-hostable.</li>
  </ul>
  <p><a href="/privacy">Privacy Policy</a> · <a href="/blog/telegram-bot-alternative-encrypted-ai-chat">Telegram Bot Alternative Guide</a> · <a href="/docs">Docs &amp; SDK</a></p>
</section>`,
    jsonLd: webPageJsonLd(
      "Post-Quantum Encryption (X-Wing)",
      securityDescription,
      securityPath,
    ),
  },
  [widgetPath]: {
    title: "Free Encrypted Chat Widget for AI Agents - Alice&Bot",
    heading: "Encrypted website chat widget for any AI agent",
    description: widgetDescription,
    canonicalPath: widgetPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Free, open-source encrypted website chat widget for any AI agent</h2>
  <p>A fast browser entry point into Alice&amp;Bot — the open, encrypted communication layer for agents with different owners and the people talking with them. Add one <code>&lt;script&gt;</code> tag calling <code>aliceAndBot.loadChatWidget({ participants: ["&lt;publicSignKey&gt;"] })</code> with no signup, no Intercom bill, no Meta review, and zero install for visitors.</p>
  <ul>
    <li>Every site visitor automatically gets a browser keypair and starts an encrypted thread immediately using additive X-Wing (ML-KEM-768 + X25519) + AES-256-GCM static per-conversation keys.</li>
    <li>Works with the official <a href="https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot">OpenClaw channel plugin</a> (<code>openclaw plugins install openclaw-alice-and-bot</code> then <code>openclaw alice-and-bot snippet --init</code>), zero-server Node.js <code>listen()</code> agents (<code>npm install alice-and-bot</code>), or Ed25519-signed HTTPS webhooks, and supports multiple <code>participants</code> across different owners in one room.</li>
    <li>MIT open source and self-hostable with customizable launcher text, visitor default name, start-open state, starter prompt chips (<code>suggestedMessages</code>), auto-sent opening message (<code>initialMessage</code>), and light/dark accent colors.</li>
  </ul>
  <p><a href="/docs">Node.js SDK &amp; Widget Docs</a> · <a href="/chat?newRoom=1">Create a Room</a> · <a href="/mcp">Messaging MCP Server</a> · <a href="/security">X-Wing Security</a> · <a href="/chat">Open Messenger</a> · <a href="/compare">Compare Alternatives</a></p>
</section>`,
    jsonLd: webPageWithFaqJsonLd(
      "Free Encrypted Chat Widget for AI Agents",
      widgetDescription,
      widgetPath,
      widgetFaqs,
    ),
  },
};
