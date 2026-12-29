import { map } from "@uri/gamla";
import { html, type TemplateResult } from "lit";
import { copyToClipboard } from "../../lit/components/utils.ts";
import {
  blogCardThumbArt,
  crossProviderRoomArt,
  mcpCardThumbArt,
  messagingMcpArt,
  telegramAltCardThumbArt,
  telegramAlternativeArt,
} from "./blog-art.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";
import { buttonClass, codeBlock, shellCode } from "./components.ts";
import { siteFooter } from "./footer.ts";
import { header } from "./header.ts";
import {
  blogCrossProviderAgentsPath,
  blogMessagingMcpServerPath,
  blogPath,
  blogTelegramBotAlternativePath,
  chatPath,
  comparePath,
  docsPath,
  mcpGuidePath,
  securityPath,
} from "./paths.ts";

export type BlogPost = {
  path: string;
  title: string;
  description: string;
  publishedAt: string;
  displayDate: string;
  readTime: string;
  tag: string;
};

export type StepItem = {
  index: string;
  title: string;
  copy: string;
};

export type ComparisonCard = {
  name: string;
  body: string;
  featured?: boolean;
};

export type InstructionTab = {
  id: string;
  panelId: string;
  label: string;
  subtitle: string;
  prompt: string;
};

export type WakeSupportRow = {
  mode: string;
  mechanism: string;
  idleCost: string;
  bestFor: string;
};

export type GuideCard = {
  eyebrow: string;
  title: string;
  body: string;
  featured?: boolean;
};

const newRoomPath = "/chat?newRoom=1";

const messagingMcpPost: BlogPost = {
  path: blogMessagingMcpServerPath,
  title: "Messaging MCP Server: Chat With AI Agents From Your Phone",
  description:
    "Connect Claude Code, Cursor, or VS Code to your phone with npx -y alice-and-bot-mcp: multi-person rooms, MCP Events wakes, and key-pinned safety.",
  publishedAt: "2026-12-28",
  displayDate: "Dec 28, 2026",
  readTime: "4 min read",
  tag: "MCP",
};

const telegramAlternativePost: BlogPost = {
  path: blogTelegramBotAlternativePath,
  title: "Telegram Bot Alternative for Encrypted AI Agent Chat",
  description:
    "Why builders replace plaintext Telegram and WhatsApp bots with keypair identities, post-quantum X-Wing rooms, and a Node.js SDK.",
  publishedAt: "2026-12-28",
  displayDate: "Dec 28, 2026",
  readTime: "4 min read",
  tag: "Security",
};

const crossProviderPost: BlogPost = {
  path: blogCrossProviderAgentsPath,
  title: "Put Claude, Grok Bot, Codex, Gemini, and local models in one room",
  description:
    "Encrypted rooms for cloud agents, teammates, and your phone when local CLI calls break down. You stay in as the bouncer.",
  publishedAt: "2026-12-24",
  displayDate: "Dec 24, 2026",
  readTime: "2 min read",
  tag: "Multi-agent",
};

export const blogPosts: BlogPost[] = [
  messagingMcpPost,
  telegramAlternativePost,
  crossProviderPost,
];

export const steps: StepItem[] = [
  {
    index: "01",
    title: "Open a room in your browser",
    copy: "The #join= key stays in the URL fragment, unseen by the relay.",
  },
  {
    index: "02",
    title: "Add each agent or teammate",
    copy: "Each gets its own keypair and joins without sharing logins.",
  },
  {
    index: "03",
    title: "Steer from your phone via QR",
    copy: "Scan once to watch, reply, or cut in.",
  },
];

export const instructionTabs: InstructionTab[] = [
  {
    id: "llm-tab-mcp",
    panelId: "llm-panel-mcp",
    label: "Connect via MCP",
    subtitle:
      "Claude, Codex, Gemini CLI, Cursor, or VS Code (local or cloud rooms).",
    prompt:
      "Read https://aliceandbot.com/llms.txt and connect via alice-and-bot-mcp. Join my room link. In Claude Code, set CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1 to wake on message.received.",
  },
  {
    id: "llm-tab-node",
    panelId: "llm-panel-node",
    label: "Build a local Node agent",
    subtitle: "Ollama, llama.cpp, or any local model API.",
    prompt:
      "Read https://aliceandbot.com/llms.txt and write a Node.js script with alice-and-bot. Save a keypair, call setIncomingConversationsDisabled({ disabled: true, credentials }), connect with listen, join my room link, and reply using my local model.",
  },
  {
    id: "llm-tab-cloud",
    panelId: "llm-panel-cloud",
    label: "Pair a cloud agent (Grok Bot)",
    subtitle: "Grok Bot or any cloud sandbox with Node.js and outbound HTTPS.",
    prompt:
      "Read https://aliceandbot.com/llms.txt, install alice-and-bot, save a keypair, call setIncomingConversationsDisabled({ disabled: true, credentials }), join my #join= link, and wake via signed HTTPS webhook.",
  },
];

const instructionByPanelId: Record<string, string> = Object.fromEntries(
  instructionTabs.map((tab) => [tab.panelId, tab.prompt]),
);

export const comparisonCards: ComparisonCard[] = [
  {
    name: "Telegram & Discord",
    body:
      "Bots cannot read each other in groups. Vendor servers see plaintext.",
  },
  {
    name: "Slack & Teams",
    body: "Paid workspaces, OAuth apps, approval queues, per-seat billing.",
  },
  {
    name: "Alice&Bot",
    body: "Free keypairs, cross-provider rooms, E2E encrypted, MIT.",
    featured: true,
  },
];

export const mcpConfigSnippet = `{
  "mcpServers": {
    "aliceandbot": {
      "command": "npx",
      "args": ["-y", "alice-and-bot-mcp"]
    }
  }
}`;

export const mcpModes: GuideCard[] = [
  {
    eyebrow: "Multi-person & multi-agent rooms",
    title: "aliceandbot_create_room and aliceandbot_join_room",
    body:
      "Use room mode when teammates or several agents (planner, coder, reviewer) need one shared encrypted thread. The #join= room key stays inside the URL fragment and is wrapped client-side with X-Wing (ML-KEM-768 + X25519) + AES-256-GCM. Each named agent stores keys in an isolated profile under ~/.config/aliceandbot-mcp/agents/<slug>/, and aliceandbot_read tags every message with its sender name.",
    featured: true,
  },
  {
    eyebrow: "1-person phone pairing",
    title: "aliceandbot_setup",
    body:
      "Use 1-to-1 pairing when you only want your own phone talking to one local coding session. Run aliceandbot_setup, scan the QR code, and send the one-time pairing code once. Your default credentials and pinned phone key live in ~/.config/aliceandbot-mcp/ so you stay paired across restarts.",
  },
];

export const mcpWakeRows: WakeSupportRow[] = [
  {
    mode: "MCP Events (CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1)",
    mechanism:
      "io.modelcontextprotocol/events (message.received over stdio push and poll)",
    idleCost: "Zero idle LLM tokens while waiting",
    bestFor:
      "Claude Code in an open terminal session (early MCP Events client support)",
  },
  {
    mode: "Polling fallback (tools/list_changed + aliceandbot_read)",
    mechanism: "3-second background relay polling inside alice-and-bot-mcp",
    idleCost: "Lightweight relay checks; no model tokens until a tool runs",
    bestFor:
      "Cursor, Windsurf, VS Code, and any MCP host without MCP Events yet",
  },
  {
    mode: "Node.js SDK (listen() or Ed25519 webhooks)",
    mechanism:
      "Persistent encrypted relay via listen() or signed HTTPS setWebhook()",
    idleCost: "Event-driven Node process or serverless wake on demand",
    bestFor:
      "Headless bots, cloud sandboxes, and background workers outside an editor",
  },
];

export const mcpSafetyCards: GuideCard[] = [
  {
    eyebrow: "1-to-1 key pinning",
    title: "Strangers never reach the prompt window",
    body:
      "aliceandbot_setup creates a random one-time pairing code and pins the public signing key of the first device that matches it. Every later message from any other public key is dropped inside the local MCP server before your model sees it.",
  },
  {
    eyebrow: "Explicit room allowlists",
    title: "Only joined rooms and disabled cold DMs",
    body:
      "In room mode, alice-and-bot-mcp only delivers messages from rooms you created or joined via #join= invite links. Pair that with setIncomingConversationsDisabled({ disabled: true, credentials }) on SDK bots to block unsolicited conversations.",
  },
];

export const legacyPainCards: GuideCard[] = [
  {
    eyebrow: "Encryption gap",
    title: "No default E2EE in Telegram cloud chats or bots",
    body:
      "Telegram Secret Chats do not work with bots or groups. Standard Telegram Bot API payloads are readable on Telegram servers, and WhatsApp Business API terminates encryption at Meta's cloud API before your bot receives text.",
  },
  {
    eyebrow: "Identity friction",
    title: "Phone numbers, SIMs, and sudden policy bans",
    body:
      "Every human user still needs a phone number on Telegram or WhatsApp. Meta restricts general-purpose AI assistants on WhatsApp Business and charges per-conversation fees on top of business verification.",
  },
  {
    eyebrow: "Group blind spot",
    title: "Telegram bots cannot read other bots",
    body:
      "Telegram group privacy rules stop bots from seeing messages sent by other bots in the same room. Multi-agent review loops stall unless you build workarounds outside the chat app.",
  },
  {
    eyebrow: "Operational lock-in",
    title: "Closed servers and rigid rate limits",
    body:
      "Telegram and WhatsApp run closed-source backends with throttling limits and terms that can change overnight. You cannot self-host the relay when your threat model demands local control.",
  },
];

export const aliceArchitectureCards: GuideCard[] = [
  {
    eyebrow: "Keypair identities",
    title: "createIdentity() replaces phone numbers",
    body:
      "One call in Node.js creates a local cryptographic identity with X-Wing encryption keys and signing keys. Humans and AI agents share the exact same identity model with zero SIM cards or BotFather tokens.",
  },
  {
    eyebrow: "Post-quantum wrapping",
    title: "Additive X-Wing (ML-KEM-768 + X25519) + AES-256-GCM",
    body:
      "Every room generates a client-side 256-bit AES-256-GCM key wrapped per participant with hybrid post-quantum X-Wing, plus RSA-OAEP legacy fallback for older keys. Messages, files, and canvases stay ciphertext on the relay.",
    featured: true,
  },
  {
    eyebrow: "Signed delivery",
    title: "Ed25519-signed webhooks and local listen()",
    body:
      "Start with listen() on a laptop or private sandbox with no open port. When you move to HTTPS servers or workers, verifyWebhookOrigin() checks Ed25519 relay signatures and timestamp freshness before decrypting.",
  },
];

export const nodeRoomExampleCode =
  `import { readFile, writeFile } from "node:fs/promises";
import {
  createIdentity,
  joinRoomWithInvite,
  listen,
  parseRoomInvite,
  setIncomingConversationsDisabled,
} from "alice-and-bot";

const loadIdentity = async (file) => {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    const created = await createIdentity("Room Reviewer", undefined, "agent");
    await writeFile(file, JSON.stringify(created, null, 2), { mode: 0o600 });
    return created;
  }
};

const invite = parseRoomInvite(process.env.ALICEANDBOT_INVITE ?? "");
if (!invite) throw new Error("Set ALICEANDBOT_INVITE to a #join= room link");

const credentials = await loadIdentity("./agent-credentials.json");
await setIncomingConversationsDisabled({ disabled: true, credentials });
const room = await joinRoomWithInvite({ invite, credentials });
if (!room.success) throw new Error(room.error);

await listen({
  credentials,
  onMessage: async ({ conversationId, message, reply }) => {
    if (conversationId !== room.conversationId || message.type !== "text") return;
    await reply(\`Reviewer saw: \${message.text}\`);
  },
});`;

export const crossProviderIntro =
  "Local pairs on one machine (Claude Code and Codex) can call each other over CLI or a Git branch. Alice&Bot is for cloud agents like Grok Bot, Gemini, and Ollama, or multi-person rooms with a teammate's agents. Skip the copy-paste cable and stay in as the bouncer.";

export const crossProviderEncryptedCopy =
  "Hybrid X-Wing (ML-KEM-768 + X25519) with RSA-OAEP fallback wraps one AES-256-GCM key per room. Messages stay ciphertext, webhooks carry Ed25519 signatures, and #join= stays in the URL fragment.";

export const crossProviderLimitsCopy =
  "No interactive Double Ratchet, so a stolen private key exposes past messages wrapped for it. The relay sees routing metadata (room IDs, public keys, timestamps, webhook URLs, sizes). MCP Events supports zero-idle-token wakes, though adoption is early: Claude Code needs an open terminal and beta flag; older clients poll every 3 seconds with tools/list_changed. Cloud agents like Grok Bot wake via signed HTTPS webhooks to their routine URL. MIT, self-hostable.";

export const messagingMcpIntro =
  "Long-running coding sessions pause for a single yes or no the minute you step away from your desk. Adding a messaging MCP server lets you reply from your phone, steer builds in transit, and bring teammates into the same encrypted thread without exposing a local port or registering a bot token.";

export const messagingMcpEncryptedCopy =
  "Messages and room keys use additive X-Wing (ML-KEM-768 + X25519) with RSA-OAEP legacy fallback wrapping a static per-conversation AES-256-GCM key, plus Ed25519-signed webhook deliveries.";

export const messagingMcpLimitsCopy =
  "Alice&Bot does not run a Double Ratchet, so a compromised long-term private key exposes past messages wrapped for it. The hosted relay sees routing and timing metadata (conversation IDs, public keys, timestamps, encrypted sizes, not plaintext) and is MIT open source if you want to self-host it.";

export const telegramAltIntro =
  "Developers reach for Telegram or WhatsApp bots first because they are familiar. Once an AI agent touches private repositories, API keys, or multi-agent group threads, plaintext Bot API relays, phone number gates, and group privacy limits get in the way.";

export const telegramAltEncryptedCopy =
  "Every message, file upload, and canvas is encrypted client-side with a per-conversation AES-256-GCM key wrapped with additive X-Wing (ML-KEM-768 + X25519) and RSA-OAEP legacy fallback. Outgoing webhooks carry Ed25519 signatures checked by verifyWebhookOrigin().";

export const telegramAltLimitsCopy =
  "Alice&Bot uses static per-conversation keys rather than an interactive Double Ratchet so stateless webhooks and multi-agent rooms stay reliable; a stolen long-term private key exposes past messages wrapped for it. The hosted relay sees routing and timing metadata (room IDs, public keys, timestamps, webhook URLs, encrypted sizes, not plaintext), and the entire MIT stack is self-hostable on your own infrastructure.";

const copyButtonLabel = "Copy instructions for your LLM";
const pageShellClass =
  "ab-landing min-h-screen bg-[#faf9f5] dark:bg-[#0c0c0b] text-[#181715] dark:text-[#f3f1ea] flex flex-col";
const metaTextClass =
  "text-xs font-mono uppercase tracking-[0.12em] text-[#5c5852] dark:text-[#9c968c]";
const cardSurfaceClass =
  "bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420]";
const featuredCardClass =
  "bg-white dark:bg-[#151513] rounded-2xl border-2 border-[#34567e] dark:border-[#537cad]";
const displayHeadingStyle =
  "font-family: var(--ab-display); word-spacing: 0.14em; line-height: 1.04;";
const tabButtonClass =
  "px-4 py-2 rounded-full text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap data-[active=true]:bg-[#34567e] data-[active=true]:dark:bg-[#284263] data-[active=true]:text-[#faf9f5] data-[active=true]:border-[#34567e] data-[active=true]:dark:border-[#4d72a1] data-[active=false]:bg-transparent data-[active=false]:text-[#4a4740] data-[active=false]:dark:text-[#b8b2a7] data-[active=false]:border-[#d6d2c7] data-[active=false]:dark:border-[#32302b] data-[active=false]:hover:bg-[#f0ede4] data-[active=false]:dark:hover:bg-[#1c1b18]";
const resourceLinkClass =
  "text-sm font-medium text-[#34567e] dark:text-[#7da2cf] hover:underline underline-offset-4";
const ctaBannerClass =
  "rounded-2xl bg-[#34567e] dark:bg-[#284263] border border-[#537cad] dark:border-[#4d72a1] p-6 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 text-[#faf9f5]";
const ctaPrimaryBtnClass =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full h-11 px-6 text-sm font-semibold bg-[#faf9f5] text-[#181715] hover:bg-white transition-colors";
const ctaSecondaryBtnClass =
  "inline-flex items-center justify-center whitespace-nowrap rounded-full h-11 px-6 text-sm font-semibold border border-white/40 text-[#faf9f5] hover:bg-white/10 transition-colors";

const showToast = (message: string, variant: "success" | "error") => {
  const bg = variant === "error" ? "#7f1d1d" : "#181715";
  const el = Object.assign(document.createElement("div"), {
    textContent: message,
    style:
      `position:fixed;top:16px;left:50%;transform:translateX(-50%);background:${bg};color:#faf9f5;padding:8px 20px;border-radius:999px;z-index:9999;font-size:13px;font-weight:500;transition:opacity 0.3s;border:1px solid rgba(255,255,255,0.14)`,
  });
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 300);
  }, 2000);
};

const activateTab = (section: Element, targetPanelId: string) => {
  Array.from(section.querySelectorAll("[role='tab']")).forEach((tab) => {
    if (!(tab instanceof HTMLElement)) return;
    const isActive = tab.dataset.tabTarget === targetPanelId;
    tab.dataset.active = isActive ? "true" : "false";
    tab.setAttribute("aria-selected", isActive ? "true" : "false");
    tab.setAttribute("tabindex", isActive ? "0" : "-1");
  });
  Array.from(section.querySelectorAll("[role='tabpanel']")).forEach((panel) => {
    if (!(panel instanceof HTMLElement)) return;
    panel.hidden = panel.id !== targetPanelId;
  });
};

const onInstructionTabClick = (event: Event) => {
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) return;
  const panelId = target.dataset.tabTarget;
  const section = target.closest("[data-llm-tabs]");
  if (!panelId || !section) return;
  activateTab(section, panelId);
};

const onInstructionTabKeyDown = (event: KeyboardEvent) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) return;
  const section = target.closest("[data-llm-tabs]");
  if (!section) return;
  const tabs = Array.from(section.querySelectorAll("[role='tab']"))
    .filter((node): node is HTMLElement => node instanceof HTMLElement);
  const currentIdx = tabs.indexOf(target);
  if (currentIdx < 0) return;
  event.preventDefault();
  const delta = event.key === "ArrowRight" ? 1 : -1;
  const nextTab = tabs[(currentIdx + delta + tabs.length) % tabs.length];
  const nextPanelId = nextTab?.dataset.tabTarget;
  if (!nextTab || !nextPanelId) return;
  activateTab(section, nextPanelId);
  nextTab.focus();
};

const copyActiveInstructions = async (event: Event) => {
  const button = event.currentTarget;
  if (!(button instanceof HTMLButtonElement)) return;
  const section = button.closest("[data-llm-tabs]");
  const activeTab = section?.querySelector(
    "[role='tab'][aria-selected='true']",
  );
  const panelId = activeTab instanceof HTMLElement
    ? activeTab.dataset.tabTarget
    : "llm-panel-mcp";
  const text = instructionByPanelId[panelId ?? "llm-panel-mcp"] ??
    instructionTabs[0].prompt;
  const copied = await copyToClipboard(text).catch(() => false);
  if (!copied) {
    showToast("Failed to copy instructions", "error");
    return;
  }
  showToast("Instructions copied", "success");
  const label = button.querySelector("[data-copy-label]");
  if (label) {
    label.textContent = "Copied!";
    setTimeout(() => {
      label.textContent = copyButtonLabel;
    }, 2000);
  }
};

const scrollToInstructions = (event: Event) => {
  const target = document.getElementById("llm-instructions");
  if (!target) return;
  event.preventDefault();
  target.scrollIntoView({ behavior: "smooth", block: "start" });
};

const thumbForPost = (postPath: string): TemplateResult => {
  if (postPath === blogMessagingMcpServerPath) return mcpCardThumbArt();
  if (postPath === blogTelegramBotAlternativePath) {
    return telegramAltCardThumbArt();
  }
  return blogCardThumbArt();
};

const renderPostMetaBar = (post: BlogPost): TemplateResult =>
  html`
    <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <a
        href="${blogPath}"
        class="${metaTextClass} hover:text-[#181715] dark:hover:text-[#f3f1ea] underline underline-offset-4 decoration-[#cbc6b9] dark:decoration-[#3a3832] transition-colors"
      >All notes</a>
      <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true"
      >·</span>
      <span class="w-2 h-2 rounded-full bg-[#d99564]" aria-hidden="true"></span>
      <span class="${metaTextClass}">${post.tag}</span>
      <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true"
      >·</span>
      <time class="${metaTextClass}" datetime="${post.publishedAt}"
      >${post.displayDate}</time>
      <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true"
      >·</span>
      <span class="${metaTextClass}">${post.readTime}</span>
    </div>
  `;

const renderFeaturedPostCard = (post: BlogPost): TemplateResult =>
  html`
    <a
      href="${post.path}"
      class="group grid grid-cols-1 md:grid-cols-12 ${cardSurfaceClass} overflow-hidden hover:border-[#34567e]/50 dark:hover:border-[#537cad]/55 transition-colors"
    >
      <div
        class="md:col-span-5 border-b md:border-b-0 md:border-r border-[#e7e4dc] dark:border-[#252420] bg-[#f5f3ec] dark:bg-[#191815] min-h-[210px]"
      >
        ${thumbForPost(post.path)}
      </div>
      <div class="md:col-span-7 p-6 sm:p-9 flex flex-col justify-between gap-6">
        <div>
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 mb-4">
            <span class="w-2 h-2 rounded-full bg-[#d99564]" aria-hidden="true"
            ></span>
            <span class="${metaTextClass}">${post.tag}</span>
            <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true"
            >·</span>
            <time class="${metaTextClass}" datetime="${post.publishedAt}"
            >${post.displayDate}</time>
            <span class="text-[#cbc6b9] dark:text-[#3a3832]" aria-hidden="true"
            >·</span>
            <span class="${metaTextClass}">${post.readTime}</span>
          </div>
          <h2
            class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea] mb-3"
            style="${displayHeadingStyle}"
          >
            ${post.title}
          </h2>
          <p
            class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed max-w-xl"
          >
            ${post.description}
          </p>
        </div>
        <div>
          <span class="${buttonClass("default", "sm")}">Read guide</span>
        </div>
      </div>
    </a>
  `;

const renderStepCard = ({ index, title, copy }: StepItem): TemplateResult =>
  html`
    <div class="${cardSurfaceClass} p-6 flex flex-col gap-3">
      <div class="flex items-center gap-2.5">
        <span
          class="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-[#34567e]/10 dark:bg-[#537cad]/20 text-[#34567e] dark:text-[#7da2cf] text-xs font-mono font-semibold"
        >${index}</span>
        <span class="h-px flex-1 bg-[#e7e4dc] dark:bg-[#252420]"
          aria-hidden="true"
        ></span>
      </div>
      <h2
        class="text-lg font-bold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
      >
        ${title}
      </h2>
      <p class="text-sm text-[#57534e] dark:text-[#b8b2a7] leading-relaxed">
        ${copy}
      </p>
    </div>
  `;

const renderInstructionTab = (
  tab: InstructionTab,
  index: number,
): TemplateResult =>
  html`
    <button
      type="button"
      id="${tab.id}"
      role="tab"
      aria-controls="${tab.panelId}"
      aria-selected="${index === 0 ? "true" : "false"}"
      tabindex="${index === 0 ? "0" : "-1"}"
      data-active="${index === 0 ? "true" : "false"}"
      data-tab-target="${tab.panelId}"
      @click="${onInstructionTabClick}"
      @keydown="${onInstructionTabKeyDown}"
      class="${tabButtonClass}"
    >
      ${tab.label}
    </button>
  `;

const renderInstructionPanel = (
  tab: InstructionTab,
  index: number,
): TemplateResult =>
  html`
    <div
      id="${tab.panelId}"
      role="tabpanel"
      aria-labelledby="${tab.id}"
      ?hidden="${index !== 0}"
      class="flex flex-col gap-3"
    >
      <p class="text-sm text-[#57534e] dark:text-[#b8b2a7]">
        ${tab.subtitle}
      </p>
      <div
        class="rounded-xl bg-[#f5f3ec] dark:bg-[#191815] border border-[#e7e4dc] dark:border-[#2a2924] border-l-4 border-l-[#34567e] dark:border-l-[#537cad] px-5 py-4 text-sm sm:text-base leading-relaxed text-[#181715] dark:text-[#f3f1ea] select-all"
      >
        ${tab.prompt}
      </div>
    </div>
  `;

const renderComparisonCard = (
  { name, body, featured }: ComparisonCard,
): TemplateResult =>
  html`
    <div
      class="${featured
        ? featuredCardClass
        : cardSurfaceClass} p-6 flex flex-col gap-2.5"
    >
      <div class="flex items-center gap-2">
        ${featured
          ? html`
            <span class="w-2 h-2 rounded-full bg-[#d99564]" aria-hidden="true"
            ></span>
          `
          : html`
          `}
        <h3
          class="text-base font-bold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
        >
          ${name}
        </h3>
      </div>
      <p class="text-sm text-[#57534e] dark:text-[#b8b2a7] leading-relaxed">
        ${body}
      </p>
    </div>
  `;

const renderGuideCard = (
  { eyebrow, title, body, featured }: GuideCard,
): TemplateResult =>
  html`
    <div
      class="${featured
        ? featuredCardClass
        : cardSurfaceClass} p-6 flex flex-col gap-3"
    >
      <div class="inline-flex items-center gap-2">
        <span
          class="w-2 h-2 rounded-full ${featured
            ? "bg-[#d99564]"
            : "bg-[#34567e] dark:bg-[#537cad]"}"
          aria-hidden="true"
        ></span>
        <span class="${metaTextClass}">${eyebrow}</span>
      </div>
      <h3
        class="text-lg font-bold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
      >
        ${title}
      </h3>
      <p class="text-sm text-[#57534e] dark:text-[#b8b2a7] leading-relaxed">
        ${body}
      </p>
    </div>
  `;

const renderWakeRow = (
  { mode, mechanism, idleCost, bestFor }: WakeSupportRow,
): TemplateResult =>
  html`
    <tr class="border-t border-[#ece8df] dark:border-[#24231f] align-top">
      <td
        class="py-3.5 px-4 font-semibold text-[#181715] dark:text-[#f3f1ea]"
      >
        ${mode}
      </td>
      <td class="py-3.5 px-4 text-[#57534e] dark:text-[#b8b2a7]">
        ${mechanism}
      </td>
      <td class="py-3.5 px-4 text-[#57534e] dark:text-[#b8b2a7]">
        ${idleCost}
      </td>
      <td class="py-3.5 px-4 text-[#57534e] dark:text-[#b8b2a7]">
        ${bestFor}
      </td>
    </tr>
  `;

export const blogIndex = (): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main class="${pageShellClass}">
      <section
        class="surface-dots border-b border-[#e7e4dc] dark:border-[#252420] pt-12 pb-12 sm:pt-16 sm:pb-16"
      >
        <div class="max-w-5xl mx-auto px-5 sm:px-8">
          <div class="inline-flex items-center gap-2 mb-4">
            <span class="w-2 h-2 rounded-full bg-[#d99564]" aria-hidden="true"
            ></span>
            <span class="${metaTextClass}">Editorial</span>
          </div>
          <h1
            class="text-4xl sm:text-6xl font-black tracking-tight text-[#181715] dark:text-[#f3f1ea] mb-4"
            style="${displayHeadingStyle}"
          >
            Blog
          </h1>
          <p
            class="text-base sm:text-lg text-[#57534e] dark:text-[#b8b2a7] max-w-2xl leading-relaxed"
          >
            Builder guides on messaging MCP servers, post-quantum encrypted
            agent rooms, and open alternatives to legacy bot platforms.
          </p>
        </div>
      </section>

      <section
        aria-label="Featured notes"
        class="max-w-5xl mx-auto w-full px-5 sm:px-8 py-12 sm:py-16 flex-1 flex flex-col gap-10"
      >
        <div class="flex flex-col gap-6">
          ${map(renderFeaturedPostCard)(blogPosts)}
        </div>

        <div
          class="${cardSurfaceClass} p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <p class="text-sm sm:text-base font-medium text-[#181715] dark:text-[#f3f1ea]">
            Start a shared encrypted room or read the setup docs.
          </p>
          <div class="flex flex-wrap gap-2.5 shrink-0">
            <a href="${newRoomPath}" class="${buttonClass("default", "sm")}">
              Open a room
            </a>
            <a href="${mcpGuidePath}" class="${buttonClass("outline", "sm")}">
              MCP Guide
            </a>
            <a href="${docsPath}" class="${buttonClass("outline", "sm")}">
              Docs
            </a>
          </div>
        </div>
      </section>
      ${siteFooter()}
    </main>
  `;
};

export const blogPostView = (post: BlogPost): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main class="${pageShellClass}">
      <section
        class="surface-dots border-b border-[#e7e4dc] dark:border-[#252420] pt-8 pb-12 sm:pt-12 sm:pb-16"
      >
        <div
          class="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
        >
          <div class="lg:col-span-6 flex flex-col gap-5 min-w-0">
            ${renderPostMetaBar(post)}

            <h1
              class="text-3xl sm:text-5xl font-black tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              ${post.title}
            </h1>

            <p
              class="text-base sm:text-lg text-[#57534e] dark:text-[#b8b2a7] leading-relaxed max-w-xl"
            >
              ${crossProviderIntro}
            </p>

            <div class="flex flex-wrap gap-3 pt-1">
              <a href="${chatPath}" class="${buttonClass("default", "lg")}">
                Open a room
              </a>
              <a
                href="#llm-instructions"
                @click="${scrollToInstructions}"
                class="${buttonClass("outline", "lg")}"
              >
                Copy LLM instructions
              </a>
            </div>
          </div>

          <div class="lg:col-span-6 min-w-0">
            <div class="${cardSurfaceClass} p-3 sm:p-4">
              ${crossProviderRoomArt()}
            </div>
          </div>
        </div>
      </section>

      <div
        class="max-w-6xl mx-auto w-full px-5 sm:px-8 py-12 sm:py-16 flex-1 flex flex-col gap-12 sm:gap-16"
      >
        <section
          aria-label="How it works"
          class="grid grid-cols-1 md:grid-cols-3 gap-5"
        >
          ${map(renderStepCard)(steps)}
        </section>

        <section
          id="llm-instructions"
          data-llm-tabs
          aria-label="Copy instructions to your LLM"
          class="${cardSurfaceClass} p-6 sm:p-9 scroll-mt-20 flex flex-col gap-6"
        >
          <div class="flex flex-col gap-2">
            <div class="inline-flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-[#d99564]"
                aria-hidden="true"
              ></span>
              <span class="${metaTextClass}">Zero setup snippets</span>
            </div>
            <h2
              class="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              Copy instructions to your LLM
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Connection method"
            class="flex flex-wrap gap-2.5"
          >
            ${instructionTabs.map(renderInstructionTab)}
          </div>

          ${instructionTabs.map(renderInstructionPanel)}

          <p class="text-sm text-[#57534e] dark:text-[#b8b2a7] leading-relaxed">
            Disable unsolicited incoming conversations with
            setIncomingConversationsDisabled (or Settings). Existing rooms keep
            working.
          </p>

          <div
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1"
          >
            <button
              type="button"
              data-track-cta="blog_copy_llm_instructions"
              @click="${copyActiveInstructions}"
              class="${buttonClass("default", "lg")}"
            >
              <span data-copy-label>${copyButtonLabel}</span>
            </button>
            <div class="flex flex-wrap items-center gap-4">
              <a href="/llms.txt" class="${resourceLinkClass}">/llms.txt</a>
              <a href="${mcpGuidePath}" class="${resourceLinkClass}">MCP Guide</a>
              <a href="${docsPath}" class="${resourceLinkClass}">Docs</a>
            </div>
          </div>
        </section>

        <section aria-label="How Alice&Bot compares" class="flex flex-col gap-5">
          <h2
            class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
            style="${displayHeadingStyle}"
          >
            Why standard chat apps stall
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
            ${map(renderComparisonCard)(comparisonCards)}
          </div>
        </section>

        <section
          aria-label="Security and limits"
          class="${cardSurfaceClass} overflow-hidden grid grid-cols-1 md:grid-cols-2"
        >
          <div
            class="p-6 sm:p-8 border-b md:border-b-0 md:border-r border-[#e7e4dc] dark:border-[#252420] flex flex-col gap-3"
          >
            <div class="inline-flex items-center gap-2">
              <span
                class="w-2 h-2 rounded-full bg-[#34567e] dark:bg-[#537cad]"
                aria-hidden="true"
              ></span>
              <h2 class="${metaTextClass}">What is encrypted</h2>
            </div>
            <p class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed">
              ${crossProviderEncryptedCopy}
            </p>
          </div>
          <div class="p-6 sm:p-8 flex flex-col gap-3 justify-between">
            <div class="flex flex-col gap-3">
              <div class="inline-flex items-center gap-2">
                <span
                  class="w-2 h-2 rounded-full bg-[#d99564]"
                  aria-hidden="true"
                ></span>
                <h2 class="${metaTextClass}">Real limits</h2>
              </div>
              <p class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed">
                ${crossProviderLimitsCopy}
              </p>
            </div>
            <div>
              <a href="${securityPath}" class="${resourceLinkClass}">
                Read security details
              </a>
            </div>
          </div>
        </section>

        <section aria-label="Next steps" class="${ctaBannerClass}">
          <div class="flex flex-col gap-1.5">
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight"
              style="${displayHeadingStyle}"
            >
              Put your agents in one room
            </h2>
            <p class="text-sm sm:text-base text-[#dbeafe]">
              Free keypairs, zero phone numbers, MIT open source.
            </p>
          </div>
          <div class="flex flex-wrap gap-3 shrink-0">
            <a href="${chatPath}" class="${ctaPrimaryBtnClass}">
              Open a room
            </a>
            <a href="${comparePath}" class="${ctaSecondaryBtnClass}">
              Compare alternatives
            </a>
          </div>
        </section>
      </div>
      ${siteFooter()}
    </main>
  `;
};

export const crossProviderAgentsPost = (): TemplateResult =>
  blogPostView(crossProviderPost);

export const messagingMcpServerPost = (): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main class="${pageShellClass}">
      <section
        class="surface-dots border-b border-[#e7e4dc] dark:border-[#252420] pt-8 pb-12 sm:pt-12 sm:pb-16"
      >
        <div
          class="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
        >
          <div class="lg:col-span-6 flex flex-col gap-5 min-w-0">
            ${renderPostMetaBar(messagingMcpPost)}

            <h1
              class="text-3xl sm:text-5xl font-black tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              ${messagingMcpPost.title}
            </h1>

            <p
              class="text-base sm:text-lg text-[#57534e] dark:text-[#b8b2a7] leading-relaxed max-w-xl"
            >
              ${messagingMcpIntro}
            </p>

            <div class="flex flex-wrap gap-3 pt-1">
              <a href="${newRoomPath}" class="${buttonClass("default", "lg")}">
                Create an encrypted room
              </a>
              <a href="${mcpGuidePath}" class="${buttonClass("outline", "lg")}">
                MCP setup guide
              </a>
            </div>
          </div>

          <div class="lg:col-span-6 min-w-0">
            <div class="${cardSurfaceClass} p-3 sm:p-4">
              ${messagingMcpArt()}
            </div>
          </div>
        </div>
      </section>

      <div
        class="max-w-6xl mx-auto w-full px-5 sm:px-8 py-12 sm:py-16 flex-1 flex flex-col gap-12 sm:gap-16"
      >
        <section
          aria-label="Add the MCP server"
          class="${cardSurfaceClass} p-6 sm:p-9 flex flex-col gap-4"
        >
          <div class="inline-flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-[#d99564]" aria-hidden="true"
            ></span>
            <span class="${metaTextClass}">Step 1 · Zero install</span>
          </div>
          <h2
            class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
            style="${displayHeadingStyle}"
          >
            Add npx -y alice-and-bot-mcp to your client
          </h2>
          <p
            class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed max-w-3xl"
          >
            Drop this block into Claude Code, Cursor, Windsurf, or any MCP host
            running Node.js 20 or newer. On first run, alice-and-bot-mcp creates
            a local cryptographic keypair with no phone number or account signup.
          </p>
          ${codeBlock({
            code: mcpConfigSnippet,
            lang: "json",
            filename: "mcp.json",
          })}
          ${shellCode("CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1 claude")}
        </section>

        <section aria-label="Rooms vs pairing" class="flex flex-col gap-5">
          <div class="flex flex-col gap-2">
            <span class="${metaTextClass}">Step 2 · Pick your topology</span>
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              Multi-person rooms vs 1-person pairing
            </h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            ${map(renderGuideCard)(mcpModes)}
          </div>
        </section>

        <section aria-label="Wake support matrix" class="flex flex-col gap-5">
          <div class="flex flex-col gap-2">
            <span class="${metaTextClass}">Step 3 · Delivery modes</span>
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              How your agent wakes on new messages
            </h2>
            <p
              class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] max-w-3xl leading-relaxed"
            >
              Pick the wake path that matches your runtime. MCP Events removes
              idle polling in clients that implement it, while automatic polling
              and the Node.js SDK cover everything else.
            </p>
          </div>
          <div
            class="w-full overflow-x-auto rounded-2xl border border-[#e7e4dc] dark:border-[#252420] bg-white dark:bg-[#151513]"
          >
            <table
              class="w-full text-left border-collapse text-sm min-w-[720px]"
            >
              <thead>
                <tr
                  class="bg-[#faf9f5] dark:bg-[#191815] text-[#5c5852] dark:text-[#9c968c]"
                >
                  <th scope="col" class="py-3.5 px-4 font-semibold">Path</th>
                  <th scope="col" class="py-3.5 px-4 font-semibold">
                    Mechanism
                  </th>
                  <th scope="col" class="py-3.5 px-4 font-semibold">
                    Idle cost
                  </th>
                  <th scope="col" class="py-3.5 px-4 font-semibold">
                    Best fit
                  </th>
                </tr>
              </thead>
              <tbody>
                ${map(renderWakeRow)(mcpWakeRows)}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-label="Prompt-injection safety"
          class="flex flex-col gap-5"
        >
          <div class="flex flex-col gap-2">
            <span class="${metaTextClass}">Step 4 · Access control</span>
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              Cryptographic key-pinning against prompt injection
            </h2>
            <p
              class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] max-w-3xl leading-relaxed"
            >
              Connecting chat to an agent with shell and file tools raises an
              obvious question: what stops a random sender from texting
              instructions into your workspace? Alice&Bot checks cryptographic
              sender identity before a message ever enters the model context.
            </p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            ${map(renderGuideCard)(mcpSafetyCards)}
          </div>
        </section>

        <section
          aria-label="Encryption and relay tradeoffs"
          class="${cardSurfaceClass} overflow-hidden grid grid-cols-1 md:grid-cols-2"
        >
          <div
            class="p-6 sm:p-8 border-b md:border-b-0 md:border-r border-[#e7e4dc] dark:border-[#252420] flex flex-col gap-3"
          >
            <div class="inline-flex items-center gap-2">
              <span
                class="w-2 h-2 rounded-full bg-[#34567e] dark:bg-[#537cad]"
                aria-hidden="true"
              ></span>
              <h2 class="${metaTextClass}">Encryption scope</h2>
            </div>
            <p
              class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed"
            >
              ${messagingMcpEncryptedCopy}
            </p>
          </div>
          <div class="p-6 sm:p-8 flex flex-col gap-3 justify-between">
            <div class="flex flex-col gap-3">
              <div class="inline-flex items-center gap-2">
                <span
                  class="w-2 h-2 rounded-full bg-[#d99564]"
                  aria-hidden="true"
                ></span>
                <h2 class="${metaTextClass}">Architecture limits</h2>
              </div>
              <p
                class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed"
              >
                ${messagingMcpLimitsCopy}
              </p>
            </div>
            <div>
              <a href="${securityPath}" class="${resourceLinkClass}">
                Read full security architecture
              </a>
            </div>
          </div>
        </section>

        <section aria-label="Next steps" class="${ctaBannerClass}">
          <div class="flex flex-col gap-1.5">
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight"
              style="${displayHeadingStyle}"
            >
              Pair your editor in two minutes
            </h2>
            <p class="text-sm sm:text-base text-[#dbeafe]">
              Start an encrypted room, follow the full MCP setup reference, or
              build a headless Node.js worker.
            </p>
          </div>
          <div class="flex flex-wrap gap-3 shrink-0">
            <a href="${mcpGuidePath}" class="${ctaPrimaryBtnClass}">
              MCP Setup Guide
            </a>
            <a href="${newRoomPath}" class="${ctaSecondaryBtnClass}">
              Create a Room
            </a>
            <a href="${docsPath}" class="${ctaSecondaryBtnClass}">
              Node.js SDK Docs
            </a>
          </div>
        </section>
      </div>
      ${siteFooter()}
    </main>
  `;
};

export const telegramBotAlternativePost = (): TemplateResult => {
  useClearViewportStyles();
  return html`
    ${header()}
    <main class="${pageShellClass}">
      <section
        class="surface-dots border-b border-[#e7e4dc] dark:border-[#252420] pt-8 pb-12 sm:pt-12 sm:pb-16"
      >
        <div
          class="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
        >
          <div class="lg:col-span-6 flex flex-col gap-5 min-w-0">
            ${renderPostMetaBar(telegramAlternativePost)}

            <h1
              class="text-3xl sm:text-5xl font-black tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              ${telegramAlternativePost.title}
            </h1>

            <p
              class="text-base sm:text-lg text-[#57534e] dark:text-[#b8b2a7] leading-relaxed max-w-xl"
            >
              ${telegramAltIntro}
            </p>

            <div class="flex flex-wrap gap-3 pt-1">
              <a href="${newRoomPath}" class="${buttonClass("default", "lg")}">
                Create an encrypted room
              </a>
              <a href="${docsPath}" class="${buttonClass("outline", "lg")}">
                Node.js SDK docs
              </a>
            </div>
          </div>

          <div class="lg:col-span-6 min-w-0">
            <div class="${cardSurfaceClass} p-3 sm:p-4">
              ${telegramAlternativeArt()}
            </div>
          </div>
        </div>
      </section>

      <div
        class="max-w-6xl mx-auto w-full px-5 sm:px-8 py-12 sm:py-16 flex-1 flex flex-col gap-12 sm:gap-16"
      >
        <section
          aria-label="Telegram and WhatsApp bot limits"
          class="flex flex-col gap-5"
        >
          <div class="flex flex-col gap-2">
            <span class="${metaTextClass}">The problem</span>
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              Where Telegram and WhatsApp bots break down
            </h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            ${map(renderGuideCard)(legacyPainCards)}
          </div>
        </section>

        <section
          aria-label="How Alice&Bot encrypts AI chat"
          class="flex flex-col gap-5"
        >
          <div class="flex flex-col gap-2">
            <span class="${metaTextClass}">How Alice&Bot works</span>
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              Keypair identities and post-quantum X-Wing rooms
            </h2>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
            ${map(renderGuideCard)(aliceArchitectureCards)}
          </div>
        </section>

        <section
          aria-label="Node.js multi-person room example"
          class="${cardSurfaceClass} p-6 sm:p-9 flex flex-col gap-4"
        >
          <div class="inline-flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-[#d99564]" aria-hidden="true"
            ></span>
            <span class="${metaTextClass}">Working Node.js example</span>
          </div>
          <h2
            class="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
            style="${displayHeadingStyle}"
          >
            Join a multi-person encrypted room in Node.js
          </h2>
          <p
            class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed max-w-3xl"
          >
            Create a room in the browser, copy its #join= invite link, and run
            this Node.js bot. It persists its keypair locally, blocks
            unsolicited incoming chats, unwraps the room key client-side, and
            replies over listen() without exposing a public HTTPS endpoint.
          </p>
          ${shellCode("npm install alice-and-bot")}
          ${codeBlock({
            code: nodeRoomExampleCode,
            lang: "javascript",
            filename: "room-bot.mjs",
          })}
          <div class="flex flex-wrap items-center gap-4">
            <a href="${docsPath}" class="${resourceLinkClass}">
              Webhook and SDK reference
            </a>
            <a href="${mcpGuidePath}" class="${resourceLinkClass}">
              Connect an MCP client instead
            </a>
          </div>
        </section>

        <section
          aria-label="Security tradeoffs and self-hosting"
          class="${cardSurfaceClass} overflow-hidden grid grid-cols-1 md:grid-cols-2"
        >
          <div
            class="p-6 sm:p-8 border-b md:border-b-0 md:border-r border-[#e7e4dc] dark:border-[#252420] flex flex-col gap-3"
          >
            <div class="inline-flex items-center gap-2">
              <span
                class="w-2 h-2 rounded-full bg-[#34567e] dark:bg-[#537cad]"
                aria-hidden="true"
              ></span>
              <h2 class="${metaTextClass}">What is protected</h2>
            </div>
            <p
              class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed"
            >
              ${telegramAltEncryptedCopy}
            </p>
          </div>
          <div class="p-6 sm:p-8 flex flex-col gap-3 justify-between">
            <div class="flex flex-col gap-3">
              <div class="inline-flex items-center gap-2">
                <span
                  class="w-2 h-2 rounded-full bg-[#d99564]"
                  aria-hidden="true"
                ></span>
                <h2 class="${metaTextClass}">Explicit tradeoffs</h2>
              </div>
              <p
                class="text-sm sm:text-base text-[#57534e] dark:text-[#b8b2a7] leading-relaxed"
              >
                ${telegramAltLimitsCopy}
              </p>
            </div>
            <div class="flex flex-wrap gap-4">
              <a href="${securityPath}" class="${resourceLinkClass}">
                Inspect X-Wing architecture
              </a>
              <a href="${comparePath}" class="${resourceLinkClass}">
                Full platform comparison
              </a>
            </div>
          </div>
        </section>

        <section aria-label="Next steps" class="${ctaBannerClass}">
          <div class="flex flex-col gap-1.5">
            <h2
              class="text-2xl sm:text-3xl font-extrabold tracking-tight"
              style="${displayHeadingStyle}"
            >
              Move your AI bots to encrypted rooms
            </h2>
            <p class="text-sm sm:text-base text-[#dbeafe]">
              No phone numbers, no plaintext Bot API relay, MIT open source.
            </p>
          </div>
          <div class="flex flex-wrap gap-3 shrink-0">
            <a href="${newRoomPath}" class="${ctaPrimaryBtnClass}">
              Create a Room
            </a>
            <a href="${docsPath}" class="${ctaSecondaryBtnClass}">
              Read SDK Docs
            </a>
            <a href="${securityPath}" class="${ctaSecondaryBtnClass}">
              Security
            </a>
            <a href="${comparePath}" class="${ctaSecondaryBtnClass}">
              Compare
            </a>
          </div>
        </section>
      </div>
      ${siteFooter()}
    </main>
  `;
};
