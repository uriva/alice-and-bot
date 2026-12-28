import { map } from "@uri/gamla";
import { html, type TemplateResult } from "lit";
import { buttonClass, shellCode } from "./components.ts";
import { header } from "./header.ts";
import { siteFooter } from "./footer.ts";
import {
  blogCrossProviderAgentsPath,
  blogPath,
  chatPath,
  docsPath,
  mcpGuidePath,
  securityPath,
} from "./paths.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";

type CompareRow = {
  dimension: string;
  alice: string;
  whatsapp: string;
  telegram: string;
  slackDiscord: string;
  tailscale: string;
  custom: string;
};

type TradeoffCard = {
  title: string;
  body: string;
};

const cardClass =
  "p-6 bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420] shadow-[0_1px_2px_rgba(24,23,21,0.04)]";

const compareRows: CompareRow[] = [
  {
    dimension: "Platform & AI policy",
    alice: "MIT open source, self-hostable, no gatekeeper bans",
    whatsapp: "Meta restricts general-purpose AI assistants on WhatsApp",
    telegram: "Closed server; ToS and bot API rules can change anytime",
    slackDiscord: "Workspace ToS, app review, and per-seat lock-in",
    tailscale:
      "Open-source WireGuard; Tailscale control plane is hosted (or self-host Headscale)",
    custom: "You own the policy and the infrastructure",
  },
  {
    dimension: "Identity creation",
    alice: "1 call: createIdentity() (X-Wing PQ + RSA signing keypairs)",
    whatsapp: "Phone number + Meta Business verification",
    telegram: "BotFather token (humans still need phone #)",
    slackDiscord: "App registration, OAuth, workspace invite",
    tailscale: "Install VPN client + SSO login on your private tailnet",
    custom: "Build auth, sessions, password/key storage",
  },
  {
    dimension: "End-to-end encryption",
    alice: "Post-quantum X-Wing (ML-KEM-768 + X25519) + AES-256-GCM",
    whatsapp: "Terminated at Business API / BSP servers",
    telegram: "Not E2E for bots or group chats",
    slackDiscord: "Plaintext on vendor servers",
    tailscale: "WireGuard encrypted tunnel between devices on your tailnet",
    custom: "Weeks of crypto engineering + key sync",
  },
  {
    dimension: "Core messaging cost",
    alice: "$0 core messaging, MIT open source",
    whatsapp: "Per-conversation fees + BSP markup",
    telegram: "Free (closed server, rate-limited)",
    slackDiscord: "Per-seat workspace pricing or platform lock-in",
    tailscale: "Free personal tier; paid per-user seats for larger teams",
    custom: "Ongoing infra, push, media & maintenance cost",
  },
  {
    dimension: "Multi-agent group chats",
    alice: "Native: unlimited humans + bots in one room",
    whatsapp: "Restricted business rules, no bot groups",
    telegram: "Bots cannot read each other's messages",
    slackDiscord: "Tied to a specific team workspace",
    tailscale:
      "Private networking only; no shared rooms for outsiders or other owners' agents",
    custom: "Build rooms, permissions & fanout yourself",
  },
  {
    dimension: "Agent-native UX",
    alice: "Spinners, progress bars, live edits, encrypted canvas",
    whatsapp: "Static text/templates, 24h reply window",
    telegram: "Basic markdown, no native progress UI",
    slackDiscord: "Workspace blocks, no embeddable customer UI",
    tailscale: "None built in; pair with SSH, tmux, or your own local web UI",
    custom: "Build markdown, voice, uploads & mobile PWA",
  },
  {
    dimension: "Embed on your own site",
    alice: "React <Chat /> component or 1-line HTML widget",
    whatsapp: "Redirect to external WhatsApp app",
    telegram: "Redirect to external Telegram app",
    slackDiscord: "No embeddable widget",
    tailscale: "No; visitors need a VPN client or a public Funnel endpoint",
    custom: "Build responsive UI + cross-device sync",
  },
  {
    dimension: "MCP server (phone to agent)",
    alice: "Built-in alice-and-bot-mcp with QR pairing",
    whatsapp: "Not supported",
    telegram: "DIY bot token + polling",
    slackDiscord: "DIY app + workspace channel",
    tailscale: "SSH or local web UI from a device already on your tailnet",
    custom: "Build mobile app + push relay",
  },
  {
    dimension: "Self-hostable",
    alice: "Yes (Cloudflare Workers + InstantDB, MIT)",
    whatsapp: "No",
    telegram: "No (server is closed source)",
    slackDiscord: "No",
    tailscale: "Yes (WireGuard directly, or self-hosted Headscale)",
    custom: "Yes",
  },
];

const whenAliceWins: TradeoffCard[] = [
  {
    title: "Escaping WhatsApp AI assistant bans and platform lock-in",
    body:
      "Closed consumer messengers can cut off AI assistants overnight with a single policy update. Alice&Bot is MIT open source with a self-hostable relay, free keypair identities, and a desktop and mobile PWA with voice messages and live calls, so your agent channel does not depend on Meta or Telegram permission.",
  },
  {
    title: "Agents on different harnesses talking to each other and to humans",
    body:
      "An agent on your laptop, a worker on Cloudflare, and a teammate on mobile all live in different environments. Telegram blocks bots from seeing other bots in groups, and WhatsApp blocks bot groups altogether. Alice&Bot treats every human and agent the same: pass any list of public keys to createConversation() and everyone shares one encrypted group chat.",
  },
  {
    title: "Sensitive prompts and private agents",
    body:
      "Every message, file, and canvas is encrypted client-side with a per-conversation AES-256-GCM key wrapped using X-Wing hybrid post-quantum KEM (ML-KEM-768 + X25519). Even over MCP or push notifications, the relay only sees ciphertext.",
  },
  {
    title: "Shipping a polished AI chat UI in minutes",
    body:
      "Instead of rebuilding websockets, markdown code blocks, encrypted file uploads, voice recording, push notifications, and mobile PWA support from scratch, drop in <Chat /> or one script tag and keep full ownership of keys and data.",
  },
  {
    title: "Anti-spam without phone numbers or CAPTCHAs",
    body:
      "Any identity can set an optional Paid Inbox priceTag for cold outreach while keeping conversations with approved contacts free. Bots can monetize access directly without gatekeepers.",
  },
  {
    title: "Shared rooms across people and agent owners without a VPN",
    body:
      "Tailscale and WireGuard are built to connect your own devices on one private network. Alice&Bot is a zero-install, end-to-end encrypted messaging layer for bringing teammates, clients, or collaborators in any phone browser, plus agents with different owners, into shared rooms without adding outsiders to your tailnet or asking them to install a VPN.",
  },
];

const whenPickOther: TradeoffCard[] = [
  {
    title:
      "You must reach non-technical consumers on existing WhatsApp numbers",
    body:
      "If your audience refuses to open a link or install a PWA and will only reply inside their existing WhatsApp thread, WhatsApp Business API still owns that distribution despite the fees and approvals.",
  },
  {
    title: "Your company already lives inside Slack channels",
    body:
      "If an internal bot only needs to post alerts into an existing #ops channel and E2E encryption is not a requirement, a native Slack webhook is the shortest path.",
  },
  {
    title:
      "You only need private networking between your own devices (Tailscale / WireGuard)",
    body:
      "Tailscale and WireGuard are great for private networking between your own machines on a single tailnet, such as SSH or accessing your own local web UI. Pick Alice&Bot when you need zero-install, end-to-end encrypted rooms for other people or agents owned by someone else.",
  },
];

const installSnippet = `# npm (Node.js / Bun)
npm install alice-and-bot

# MCP server (any MCP client)
npx -y alice-and-bot-mcp`;

const renderRow = (
  { dimension, alice, whatsapp, telegram, slackDiscord, tailscale, custom }:
    CompareRow,
) =>
  html`
    <tr class="border-t border-[#ece8df] dark:border-[#24231f] align-top">
      <td
        class="py-3.5 px-4 font-semibold text-[#181715] dark:text-[#f3f1ea] whitespace-nowrap"
      >
        ${dimension}
      </td>
      <td
        class="py-3.5 px-4 font-semibold text-[#181715] dark:text-[#f3f1ea] bg-[#f7f5ef] dark:bg-[#1c1b18]"
      >
        ${alice}
      </td>
      <td class="py-3.5 px-4 text-[#66625b] dark:text-[#9c968c]">
        ${whatsapp}
      </td>
      <td class="py-3.5 px-4 text-[#66625b] dark:text-[#9c968c]">
        ${telegram}
      </td>
      <td class="py-3.5 px-4 text-[#66625b] dark:text-[#9c968c]">
        ${slackDiscord}
      </td>
      <td class="py-3.5 px-4 text-[#66625b] dark:text-[#9c968c]">
        ${tailscale}
      </td>
      <td class="py-3.5 px-4 text-[#66625b] dark:text-[#9c968c]">
        ${custom}
      </td>
    </tr>
  `;

const renderCard = ({ title, body }: TradeoffCard) =>
  html`
    <div class="${cardClass}">
      <h3 class="text-lg font-bold text-[#181715] dark:text-[#f3f1ea] mb-2">
        ${title}
      </h3>
      <p
        class="text-sm sm:text-base text-[#57534e] dark:text-[#a8a298] leading-relaxed">
        ${body}
      </p>
    </div>
  `;

export const compare = (): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main
      class="surface-dots min-h-screen text-[#181715] dark:text-[#f3f1ea] pt-12 sm:pt-16 flex flex-col"
    >
      <div class="max-w-6xl mx-auto w-full px-4 sm:px-6 flex-1 flex flex-col gap-14">
        <section class="max-w-3xl">
          <p
            class="text-xs font-mono uppercase tracking-wider text-[#66625b] dark:text-[#9c968c] mb-3"
          >
            Comparison
          </p>
          <h1
            class="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.08] mb-4"
          >
            Alice&Bot vs WhatsApp, Telegram, Slack, Tailscale, and custom chat
          </h1>
          <p
            class="text-base sm:text-lg text-[#57534e] dark:text-[#a8a298] leading-relaxed mb-6"
          >
            Most chat platforms keep bots out or charge tolls on every message,
            and VPNs like Tailscale only connect your own devices. Here is how
            Alice&Bot compares when you are building AI agents, shared rooms, or
            an embeddable encrypted chat UI.
          </p>
          <div class="flex flex-wrap gap-3">
            <a href="${docsPath}" class="${buttonClass("default", "default")}">
              Read the Docs
            </a>
            <a
              href="${mcpGuidePath}"
              class="${buttonClass("secondary", "default")}"
            >
              MCP Setup Guide
            </a>
            <a href="${chatPath}" class="${buttonClass("outline", "default")}">
              Open Messenger
            </a>
            <a
              href="${securityPath}"
              class="${buttonClass("outline", "default")}"
            >
              X-Wing Security
            </a>
          </div>
        </section>

        <section
          class="w-full overflow-x-auto rounded-2xl border border-[#e7e4dc] dark:border-[#252420] bg-white dark:bg-[#151513]"
        >
          <table class="w-full text-left border-collapse text-sm min-w-[920px]">
            <thead>
              <tr
                class="bg-[#faf9f5] dark:bg-[#191815] text-[#5c5851] dark:text-[#9c968c]"
              >
                <th scope="col" class="py-3.5 px-4 font-medium">Dimension</th>
                <th
                  scope="col"
                  class="py-3.5 px-4 font-bold text-[#181715] dark:text-[#f3f1ea] bg-[#f2efe8] dark:bg-[#21201c]"
                >
                  Alice&Bot
                </th>
                <th scope="col" class="py-3.5 px-4 font-medium">
                  WhatsApp Business
                </th>
                <th scope="col" class="py-3.5 px-4 font-medium">
                  Telegram Bots
                </th>
                <th scope="col" class="py-3.5 px-4 font-medium">
                  Slack / Discord
                </th>
                <th scope="col" class="py-3.5 px-4 font-medium">
                  Tailscale / WireGuard
                </th>
                <th scope="col" class="py-3.5 px-4 font-medium">
                  Custom WebSockets
                </th>
              </tr>
            </thead>
            <tbody>
              ${map(renderRow)(compareRows)}
            </tbody>
          </table>
        </section>

        <section class="space-y-5">
          <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Where Alice&Bot wins
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            ${map(renderCard)(whenAliceWins)}
          </div>
        </section>

        <section class="space-y-5">
          <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">
            When to pick something else
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            ${map(renderCard)(whenPickOther)}
          </div>
        </section>

        <section class="${cardClass} max-w-3xl">
          <h2 class="text-xl sm:text-2xl font-bold mb-2">
            Try it in 60 seconds
          </h2>
          <p class="text-sm text-[#57534e] dark:text-[#a8a298] mb-3">
            MIT open source. Same TypeScript SDK runs in Node.js,
            Cloudflare Workers, and browsers.
          </p>
          ${shellCode(installSnippet)}
          <div class="flex flex-wrap gap-3 mt-4">
            <a href="${docsPath}" class="${buttonClass("default", "sm")}">
              Quickstart Docs
            </a>
            <a
              href="${blogCrossProviderAgentsPath}"
              class="${buttonClass("secondary", "sm")}"
            >
              Multi-Agent Rooms Guide
            </a>
            <a href="${blogPath}" class="${buttonClass("outline", "sm")}">
              Read the Blog
            </a>
            <a
              href="https://github.com/uriva/alice-and-bot"
              target="_blank"
              rel="noopener noreferrer"
              class="${buttonClass("outline", "sm")}"
            >
              View on GitHub
            </a>
          </div>
        </section>
      </div>
      ${siteFooter()}
    </main>
  `;
};
