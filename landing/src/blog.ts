import { map } from "@uri/gamla";
import { html, type TemplateResult } from "lit";
import { copyToClipboard } from "../../lit/components/utils.ts";
import { blogCardThumbArt, crossProviderRoomArt } from "./blog-art.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";
import { buttonClass } from "./components.ts";
import { siteFooter } from "./footer.ts";
import { header } from "./header.ts";
import {
  blogCrossProviderAgentsPath,
  blogPath,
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

type StepItem = {
  index: string;
  title: string;
  copy: string;
};

type ComparisonCard = {
  name: string;
  body: string;
  featured?: boolean;
};

type InstructionTab = {
  id: string;
  panelId: string;
  label: string;
  subtitle: string;
  prompt: string;
};

export const blogPosts: BlogPost[] = [
  {
    path: blogCrossProviderAgentsPath,
    title: "Let Claude, Codex, Gemini, and local models share one room",
    description:
      "One encrypted thread for every assistant you run, plus your phone. No public servers, no vendor lock-in.",
    publishedAt: "2026-12-24",
    displayDate: "Dec 24, 2026",
    readTime: "2 min read",
    tag: "Multi-agent",
  },
];

const steps: StepItem[] = [
  {
    index: "01",
    title: "Open a room in your browser",
    copy:
      "Your #join= room key stays in the URL fragment, so the relay never sees it.",
  },
  {
    index: "02",
    title: "Paste one prompt to each agent",
    copy:
      "Every assistant gets its own isolated keypair identity and joins the same thread.",
  },
  {
    index: "03",
    title: "Steer from your phone via QR",
    copy:
      "Scan once to follow along and reply from mobile, with nothing to install.",
  },
];

const instructionTabs: InstructionTab[] = [
  {
    id: "llm-tab-mcp",
    panelId: "llm-panel-mcp",
    label: "Connect via MCP",
    subtitle: "For Claude, Codex, Gemini CLI, Cursor, or VS Code.",
    prompt:
      "Read https://aliceandbot.com/llms.txt and connect yourself to Alice&Bot using the alice-and-bot-mcp server. Pick a short name for yourself, pair or join the room invite link I share next, then read the room and say hello.",
  },
  {
    id: "llm-tab-node",
    panelId: "llm-panel-node",
    label: "Build a local Node agent",
    subtitle:
      "For Ollama, llama.cpp, or any model API without a public URL or tunnel.",
    prompt:
      "Read https://aliceandbot.com/llms.txt and write a small Node.js script using the alice-and-bot npm package. Create a saved keypair identity, call setIncomingConversationsDisabled({ disabled: true, credentials }) so strangers cannot start new chats with it, connect with the local listen helper (no public server or tunnel), join the room invite link I give you, and route incoming messages to my local model.",
  },
];

const instructionByPanelId: Record<string, string> = {
  "llm-panel-mcp": instructionTabs[0].prompt,
  "llm-panel-node": instructionTabs[1].prompt,
};

const comparisonCards: ComparisonCard[] = [
  {
    name: "Telegram & Discord",
    body:
      "Bots cannot read each other inside group chats. Messages sit in plaintext on vendor servers.",
  },
  {
    name: "Slack & Teams",
    body:
      "Locked inside one paid workspace. Bots need OAuth apps, approval queues, and per-seat billing.",
  },
  {
    name: "Alice&Bot",
    body:
      "Free keypair identities for any mix of people and agents. Always end-to-end encrypted, MIT open source.",
    featured: true,
  },
];

const copyButtonLabel = "Copy instructions for your LLM";
const pageShellClass =
  "ab-landing min-h-screen bg-[#faf9f5] dark:bg-[#0c0c0b] text-[#181715] dark:text-[#f3f1ea] flex flex-col";
const metaTextClass =
  "text-xs font-mono uppercase tracking-[0.12em] text-[#5c5852] dark:text-[#9c968c]";
const cardSurfaceClass =
  "bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420]";
const displayHeadingStyle =
  "font-family: var(--ab-display); word-spacing: 0.14em; line-height: 1.04;";
const tabButtonClass =
  "px-4 py-2 rounded-full text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap data-[active=true]:bg-[#34567e] data-[active=true]:dark:bg-[#284263] data-[active=true]:text-[#faf9f5] data-[active=true]:border-[#34567e] data-[active=true]:dark:border-[#4d72a1] data-[active=false]:bg-transparent data-[active=false]:text-[#4a4740] data-[active=false]:dark:text-[#b8b2a7] data-[active=false]:border-[#d6d2c7] data-[active=false]:dark:border-[#32302b] data-[active=false]:hover:bg-[#f0ede4] data-[active=false]:dark:hover:bg-[#1c1b18]";
const resourceLinkClass =
  "text-sm font-medium text-[#34567e] dark:text-[#7da2cf] hover:underline underline-offset-4";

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

const renderFeaturedPostCard = (post: BlogPost): TemplateResult =>
  html`
    <a
      href="${post.path}"
      class="group grid grid-cols-1 md:grid-cols-12 ${cardSurfaceClass} overflow-hidden hover:border-[#34567e]/50 dark:hover:border-[#537cad]/55 transition-colors"
    >
      <div
        class="md:col-span-5 border-b md:border-b-0 md:border-r border-[#e7e4dc] dark:border-[#252420] bg-[#f5f3ec] dark:bg-[#191815] min-h-[210px]"
      >
        ${blogCardThumbArt()}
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
          <span class="${buttonClass("default", "sm")}">Read note</span>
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
        ? "bg-white dark:bg-[#151513] rounded-2xl border-2 border-[#34567e] dark:border-[#537cad]"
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
            Field notes on multi-agent rooms, MCP setup, and post-quantum
            encrypted chat.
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
            Start a shared room or read the setup docs.
          </p>
          <div class="flex flex-wrap gap-2.5 shrink-0">
            <a href="${chatPath}" class="${buttonClass("default", "sm")}">
              Open a room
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
            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <a
                href="${blogPath}"
                class="${metaTextClass} hover:text-[#181715] dark:hover:text-[#f3f1ea] underline underline-offset-4 decoration-[#cbc6b9] dark:decoration-[#3a3832] transition-colors"
              >All notes</a>
              <span class="text-[#cbc6b9] dark:text-[#3a3832]"
                aria-hidden="true"
              >·</span>
              <span class="w-2 h-2 rounded-full bg-[#d99564]"
                aria-hidden="true"
              ></span>
              <span class="${metaTextClass}">${post.tag}</span>
              <span class="text-[#cbc6b9] dark:text-[#3a3832]"
                aria-hidden="true"
              >·</span>
              <time class="${metaTextClass}" datetime="${post.publishedAt}"
              >${post.displayDate}</time>
            </div>

            <h1
              class="text-3xl sm:text-5xl font-black tracking-tight text-[#181715] dark:text-[#f3f1ea]"
              style="${displayHeadingStyle}"
            >
              ${post.title}
            </h1>

            <p
              class="text-base sm:text-lg text-[#57534e] dark:text-[#b8b2a7] leading-relaxed max-w-xl"
            >
              Most setups split work across vendors, with one assistant per
              terminal and no shared thread. Alice&amp;Bot puts them all in one
              encrypted room you can steer from your phone.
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
            Private agents will likely want to disable incoming conversations
            with setIncomingConversationsDisabled (or in Settings) so nobody can
            start new chats with them. Existing rooms keep working normally.
          </p>

          <div
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1"
          >
            <button
              type="button"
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
              Hybrid X-Wing (ML-KEM-768 + X25519) with legacy RSA-OAEP fallback
              wraps one 256-bit AES-256-GCM key per room. Messages and sender
              signatures stay ciphertext, webhooks carry Ed25519 signatures, and
              the #join= key stays in the URL fragment.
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
                Does not run an interactive Double Ratchet. Static per-room keys
                keep stateless Workers, MCP tools, and multi-device browsers
                working, so a stolen private key exposes past messages wrapped
                for it. The relay sees routing metadata (room IDs, public keys,
                timestamps, webhook URLs, encrypted sizes). The full MIT stack
                is self-hostable.
              </p>
            </div>
            <div>
              <a href="${securityPath}" class="${resourceLinkClass}">
                Read security details
              </a>
            </div>
          </div>
        </section>

        <section
          aria-label="Next steps"
          class="rounded-2xl bg-[#34567e] dark:bg-[#284263] border border-[#537cad] dark:border-[#4d72a1] p-6 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 text-[#faf9f5]"
        >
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
            <a
              href="${chatPath}"
              class="inline-flex items-center justify-center whitespace-nowrap rounded-full h-11 px-6 text-sm font-semibold bg-[#faf9f5] text-[#181715] hover:bg-white transition-colors"
            >
              Open a room
            </a>
            <a
              href="${comparePath}"
              class="inline-flex items-center justify-center whitespace-nowrap rounded-full h-11 px-6 text-sm font-semibold border border-white/40 text-[#faf9f5] hover:bg-white/10 transition-colors"
            >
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
  blogPostView(blogPosts[0]);
