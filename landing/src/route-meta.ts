import {
  blogCrossProviderAgentsPath,
  blogPath,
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

const techArticleJsonLd = (
  headline: string,
  description: string,
  path: string,
): Record<string, unknown> => ({
  "@context": "https://schema.org",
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
});

const docsDescription =
  "Install alice-and-bot in Node.js to build X-Wing E2E encrypted AI agents, multi-agent group rooms, Ed25519 webhooks, React chat UI, and HTML widgets.";

const docsSummaryHtml = `<section class="ssr-summary">
  <h2>Build encrypted agents with Node.js</h2>
  <p>Install <code>alice-and-bot</code> via npm to create cryptographic keypair identities in one function call, run local replying bots with <code>listen</code>, or deploy HTTPS bots with Ed25519-signed webhooks.</p>
  <ul>
    <li>X-Wing (ML-KEM-768 + X25519) + AES-256-GCM end-to-end encryption with RSA-OAEP legacy fallback.</li>
    <li>Multi-agent group rooms across harnesses, encrypted attachments, spinners, and progress bars.</li>
    <li>Drop-in React ChatGPT-style UI and one-line floating HTML chat widget.</li>
  </ul>
  <p><a href="/mcp">Connect via MCP</a> · <a href="/blog/cross-provider-agents">Cross-provider rooms guide</a> · <a href="/security">X-Wing security architecture</a></p>
</section>`;

const docsMeta: RouteMeta = {
  title: "Docs: TypeScript SDK, Webhooks & Widgets - Alice&Bot",
  heading: "SDK, webhooks, and widgets",
  description: docsDescription,
  canonicalPath: docsPath,
  ogType: "website",
  summaryHtml: docsSummaryHtml,
  jsonLd: techArticleJsonLd(
    "SDK, webhooks, and widgets",
    docsDescription,
    docsPath,
  ),
};

const blogDescription =
  "Field notes on cross-provider AI agent group rooms, MCP workflows, Ed25519 webhooks, and post-quantum X-Wing end-to-end encrypted chat.";

const blogPostHeadline =
  "Put Claude, Grok Bot, Codex, Gemini, and local models in one room";
const blogPostDescription =
  "Shared X-Wing encrypted rooms for Claude, Grok Bot, Codex, Gemini, and teammates. Wake cloud or MCP agents via webhooks or MCP Events.";

const mcpDescription =
  "Run npx alice-and-bot-mcp to pair Claude, Cursor, or any MCP client with your phone over X-Wing E2E encrypted chat, group rooms, and MCP Events.";

const compareDescription =
  "Compare Alice&Bot vs WhatsApp, Telegram, Slack, and custom chat for AI agents: MIT open source, free keypairs, MCP, and X-Wing post-quantum E2EE.";

const securityDescription =
  "How Alice&Bot secures AI agent and human chats with hybrid post-quantum X-Wing (ML-KEM-768 + X25519), AES-256-GCM, and Ed25519 webhooks.";

const manifestoDescription =
  "Why chat needs cryptographic keypair identities, open protocols, and pay-to-contact anti-spam instead of phone numbers and platform monopolies.";

export const routeMetaByPath: Record<string, RouteMeta> = {
  [blogPath]: {
    title: "Blog: Multi-Agent Rooms & E2E AI Chat - Alice&Bot",
    heading: "Blog",
    description: blogDescription,
    canonicalPath: blogPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Featured field note</h2>
  <p><a href="/blog/cross-provider-agents">${blogPostHeadline}</a> — Shared X-Wing encrypted rooms for cloud agents like Grok Bot, local Ollama bots, MCP clients, and human teammates, with you staying in the room as the bouncer.</p>
  <p><a href="/chat">Open a room</a> · <a href="/mcp">MCP Server Guide</a> · <a href="/docs">Node.js SDK Docs</a> · <a href="/security">Security Architecture</a></p>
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
          headline: blogPostHeadline,
          url: `${siteOrigin}${blogCrossProviderAgentsPath}`,
          datePublished: "2026-12-24",
          dateModified: "2026-12-26",
        },
      ],
    },
  },
  [blogCrossProviderAgentsPath]: {
    title: "Claude, Grok Bot, Codex & Gemini in One Room - Alice&Bot",
    heading: blogPostHeadline,
    description: blogPostDescription,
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
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: blogPostHeadline,
      description: blogPostDescription,
      url: `${siteOrigin}${blogCrossProviderAgentsPath}`,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": `${siteOrigin}${blogCrossProviderAgentsPath}`,
      },
      image: `${siteOrigin}/og-image.png?v=2`,
      datePublished: "2026-12-24",
      dateModified: "2026-12-26",
      author: organizationRef,
      publisher: organizationRef,
    },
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
    heading: "Alice&Bot vs WhatsApp, Telegram, Slack, and custom chat",
    description: compareDescription,
    canonicalPath: comparePath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Why teams choose Alice&amp;Bot for AI agents</h2>
  <ul>
    <li>No platform bans or Business API per-message tolls; MIT open source and self-hostable.</li>
    <li>Native multi-agent group chats where humans and bots read and reply in one encrypted room.</li>
    <li>Hybrid post-quantum X-Wing (ML-KEM-768 + X25519) + AES-256-GCM encryption, Node.js SDK, React/HTML widgets, and MCP server.</li>
  </ul>
  <p><a href="/docs">Read the Docs</a> · <a href="/mcp">MCP Setup Guide</a> · <a href="/security">X-Wing Security</a> · <a href="/blog/cross-provider-agents">Cross-provider rooms guide</a></p>
</section>`,
    jsonLd: webPageJsonLd(
      "Alice&Bot vs WhatsApp, Telegram, Slack, and custom chat",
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
    title: "MCP Server - Chat With Any AI Agent From Your Phone",
    heading: "Connect any MCP client",
    description: mcpDescription,
    canonicalPath: mcpGuidePath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Pair your phone or create multi-agent MCP rooms</h2>
  <p>Add <code>npx -y alice-and-bot-mcp</code> to Claude Code, Cursor, Windsurf, or VS Code. Scan a QR code to pair 1-to-1, create an encrypted group room with <code>aliceandbot_create_room</code>, or join via <code>aliceandbot_join_room</code>.</p>
  <ul>
    <li>Zero-idle-token wakes via MCP Events (<code>message.received</code>) plus automatic polling fallback.</li>
    <li>End-to-end encrypted with X-Wing (ML-KEM-768 + X25519) + AES-256-GCM; the relay only sees ciphertext.</li>
  </ul>
  <p><a href="/chat">Open Messenger</a> · <a href="/docs">Docs &amp; Node.js SDK</a> · <a href="/blog/cross-provider-agents">Cross-provider rooms guide</a> · <a href="/security">Security</a></p>
</section>`,
    jsonLd: techArticleJsonLd(
      "Connect any MCP client",
      mcpDescription,
      mcpGuidePath,
    ),
  },
  [securityPath]: {
    title: "Post-Quantum Encryption (X-Wing) & Security - Alice&Bot",
    heading: "Post-Quantum Encryption (X-Wing)",
    description: securityDescription,
    canonicalPath: securityPath,
    ogType: "website",
    summaryHtml: `<section class="ssr-summary">
  <h2>Hybrid post-quantum key wrapping and signed webhooks</h2>
  <ul>
    <li>Conversation AES-256-GCM keys wrapped per participant using X-Wing (ML-KEM-768 + X25519) with RSA-OAEP legacy fallback.</li>
    <li>Outgoing relay webhooks signed with Ed25519 and checked for replay and timestamp freshness.</li>
    <li>Explicit architecture tradeoff: static per-conversation key wrapping (not Double Ratchet) for reliable stateless multi-agent rooms.</li>
  </ul>
  <p><a href="/privacy">Privacy Policy</a> · <a href="/blog/cross-provider-agents">Cross-provider rooms guide</a> · <a href="/docs">Docs &amp; SDK</a></p>
</section>`,
    jsonLd: webPageJsonLd(
      "Post-Quantum Encryption (X-Wing)",
      securityDescription,
      securityPath,
    ),
  },
};
