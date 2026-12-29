import { map } from "@uri/gamla";
import { html, render, type TemplateResult } from "lit";
import { copyToClipboard } from "../../lit/components/utils.ts";
import { subscribeDarkMode } from "../../lit/core/dark-mode.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";
import { buttonClass } from "./components.ts";
import { siteFooter } from "./footer.ts";
import { header } from "./header.ts";
import {
  chatPath,
  comparePath,
  docsPath,
  mcpGuidePath,
  securityPath,
} from "./paths.ts";
import { type FaqItem as WidgetFaq, widgetFaqs } from "./route-meta.ts";
import { onRouteLeave } from "./router.ts";

export { type WidgetFaq, widgetFaqs };

export type WidgetAccentId = "slate" | "ink" | "terracotta" | "plum";

export type WidgetAccentPreset = {
  id: WidgetAccentId;
  label: string;
  swatch: string;
  lightPrimary: string;
  lightButtonText: string;
  darkPrimary: string;
  darkButtonText: string;
};

export type WidgetBuilderConfig = {
  publicSignKey: string;
  buttonText: string;
  defaultName: string;
  startOpen: boolean;
  accentId: WidgetAccentId;
  initialMessage?: string;
  suggestedMessages?: string;
};

export const widgetScriptUrl =
  "https://storage.googleapis.com/alice-and-bot/widget/dist/widget.iife.js";

const websiteWidgetBotExampleUrl =
  "https://github.com/uriva/alice-and-bot/blob/main/example/website-widget-bot.mjs";

const roomAgentBotExampleUrl =
  "https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs";

export const examplePublicSignKeyPlaceholder =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...";

export const placeholderPublicSignKey = "<your-agent-publicSignKey>";

export const widgetAccentPresets: WidgetAccentPreset[] = [
  {
    id: "slate",
    label: "Slate Blue",
    swatch: "#39587f",
    lightPrimary: "#39587f",
    lightButtonText: "#ffffff",
    darkPrimary: "#2f445f",
    darkButtonText: "#ffffff",
  },
  {
    id: "ink",
    label: "Warm Ink",
    swatch: "#181715",
    lightPrimary: "#181715",
    lightButtonText: "#faf9f5",
    darkPrimary: "#f3f1ea",
    darkButtonText: "#181715",
  },
  {
    id: "terracotta",
    label: "Terracotta",
    swatch: "#9a5b38",
    lightPrimary: "#9a5b38",
    lightButtonText: "#ffffff",
    darkPrimary: "#b86f46",
    darkButtonText: "#ffffff",
  },
  {
    id: "plum",
    label: "Deep Plum",
    swatch: "#5b4b8a",
    lightPrimary: "#5b4b8a",
    lightButtonText: "#ffffff",
    darkPrimary: "#7361ab",
    darkButtonText: "#ffffff",
  },
];

export const defaultWidgetConfig: WidgetBuilderConfig = {
  publicSignKey: "",
  buttonText: "Chat with us",
  defaultName: "Visitor",
  startOpen: false,
  accentId: "slate",
  initialMessage: "",
  suggestedMessages: "",
};

const accentPresetById = (id: WidgetAccentId): WidgetAccentPreset =>
  widgetAccentPresets.find((preset) => preset.id === id) ??
    widgetAccentPresets[0];

const escapeForSingleQuotedAttr = (value: string) =>
  JSON.stringify(value).replaceAll("'", "\\u0027");

export const parseParticipantKeys = (raw: string): string[] =>
  Array.from(
    new Set(
      raw
        .split(/[\r\n,]+/)
        .map((key) => key.trim())
        .filter((key) => key.length > 0),
    ),
  );

export const parseSuggestedMessages = (raw?: string): string[] =>
  (raw ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

const formatParticipantsLines = (participants: string[]): string[] =>
  participants.length === 1
    ? [`  participants: [${escapeForSingleQuotedAttr(participants[0])}],`]
    : [
      "  participants: [",
      ...participants.map((key) => `    ${escapeForSingleQuotedAttr(key)},`),
      "  ],",
    ];

export const buildWidgetEmbedSnippet = (
  config: WidgetBuilderConfig,
): string => {
  const parsedParticipants = parseParticipantKeys(config.publicSignKey);
  const participants = parsedParticipants.length > 0
    ? parsedParticipants
    : [placeholderPublicSignKey];
  const buttonText = config.buttonText.trim();
  const defaultName = config.defaultName.trim() || "Visitor";
  const initialMessage = config.initialMessage?.trim() ?? "";
  const suggestedMessages = parseSuggestedMessages(config.suggestedMessages);
  const preset = accentPresetById(config.accentId);
  const optionLines = [
    ...formatParticipantsLines(participants),
    ...(buttonText
      ? [`  buttonText: ${escapeForSingleQuotedAttr(buttonText)},`]
      : []),
    `  defaultName: ${escapeForSingleQuotedAttr(defaultName)},`,
    `  startOpen: ${config.startOpen ? "true" : "false"},`,
    ...(initialMessage
      ? [`  initialMessage: ${escapeForSingleQuotedAttr(initialMessage)},`]
      : []),
    ...(suggestedMessages.length > 0
      ? [
        "  suggestedMessages: [",
        ...suggestedMessages.map((msg) =>
          `    ${escapeForSingleQuotedAttr(msg)},`
        ),
        "  ],",
      ]
      : []),
    ...(preset.id !== "slate"
      ? [
        "  colorScheme: {",
        `    light: { primary: "${preset.lightPrimary}", startButton: "${preset.lightPrimary}", startButtonText: "${preset.lightButtonText}" },`,
        `    dark: { primary: "${preset.darkPrimary}", startButton: "${preset.darkPrimary}", startButtonText: "${preset.darkButtonText}" },`,
        "  },",
      ]
      : []),
  ];

  return [
    "<script",
    `  src="${widgetScriptUrl}"`,
    "  async",
    "  onload='aliceAndBot.loadChatWidget({",
    ...optionLines,
    "})'",
    "></script>",
  ].join("\n");
};

export const buildNodeAgentSnippet = (): string =>
  [
    "// npm install alice-and-bot",
    "// Run locally or on any server: node widget-agent.mjs",
    'import { readFile, writeFile } from "node:fs/promises";',
    'import { createIdentity, getProfile, listen } from "alice-and-bot";',
    "",
    'const credsFile = "./agent-credentials.json";',
    'const credentials = await readFile(credsFile, "utf8")',
    "  .then(JSON.parse)",
    "  .catch(async () => {",
    '    const created = await createIdentity("Support Agent", undefined, "agent");',
    "    await writeFile(credsFile, JSON.stringify(created, null, 2), { mode: 0o600 });",
    "    return created;",
    "  });",
    "",
    'console.log("Paste this publicSignKey into your widget snippet:");',
    "console.log(credentials.publicSignKey);",
    "",
    "// Keep incoming conversations enabled (default) so new visitors can open chats.",
    "await listen({",
    "  credentials,",
    "  onMessage: async ({ conversationId, message, reply }) => {",
    '    if (message.type !== "text") return;',
    "    const profile = await getProfile(message.publicSignKey).catch(() => null);",
    "    const sender = profile?.name?.trim() ||",
    "      (profile?.alias ? `@${profile.alias}` : message.publicSignKey.slice(0, 8));",
    "    console.log(`[${conversationId}] ${sender}: ${message.text}`);",
    "    await reply(`Hi ${sender}! Thanks for reaching out — you said: ${message.text}`);",
    "  },",
    "});",
  ].join("\n");

type ValuePoint = {
  eyebrow: string;
  title: string;
  body: string;
};

const valuePoints: ValuePoint[] = [
  {
    eyebrow: "Zero visitor friction",
    title: "Automatic browser keypair",
    body:
      "Visitors click once and start an encrypted chat immediately—no account, no login wall, no app switch.",
  },
  {
    eyebrow: "Post-quantum E2EE",
    title: "X-Wing + AES-256-GCM",
    body:
      "Static per-conversation AES-256-GCM keys wrapped with additive X-Wing (ML-KEM-768 + X25519). Relay sees ciphertext only.",
  },
  {
    eyebrow: "Open multi-owner layer",
    title: "Agents with different owners",
    body:
      "Connect a local Node.js listen() agent, OpenClaw, or Ed25519 webhook today—and add agents with different owners into the same encrypted participants room.",
  },
  {
    eyebrow: "Free & MIT",
    title: "No Intercom bill or Meta review",
    body:
      "$0 core messaging with zero per-seat pricing, zero gatekeeper approvals, and a self-hostable open-source stack.",
  },
];

const cardClass =
  "p-5 sm:p-6 bg-white dark:bg-[#151513] rounded-2xl border border-[#e7e4dc] dark:border-[#252420] shadow-[0_1px_2px_rgba(24,23,21,0.04)]";

const inputLabelClass =
  "block text-xs font-semibold uppercase tracking-[0.12em] text-[#5c5852] dark:text-[#a8a298] mb-1.5";

const inputFieldClass =
  "w-full rounded-xl border border-[#d6d2c7] dark:border-[#32302b] bg-[#faf9f5] dark:bg-[#10100e] px-3.5 py-2.5 text-sm text-[#181715] dark:text-[#f3f1ea] placeholder:text-[#66625b]/70 dark:placeholder:text-[#9c968c]/70 focus:outline-none focus:ring-2 focus:ring-[#39587f] dark:focus:ring-[#7da2cf] transition-colors";

const codePanelClass =
  "rounded-2xl border border-[#e7e4dc] dark:border-[#252420] bg-white dark:bg-[#151513] overflow-hidden shadow-[0_1px_2px_rgba(24,23,21,0.04)] flex flex-col";

const codeHeaderClass =
  "flex items-center justify-between gap-3 px-4 py-3 bg-[#f2efe8] dark:bg-[#1c1b18] border-b border-[#e3dfd4] dark:border-[#292824]";

const codeBodyClass =
  "p-4 text-xs sm:text-[13px] leading-relaxed font-mono text-[#181715] dark:text-[#e7e5df] bg-[#faf9f5] dark:bg-[#121210] overflow-x-auto whitespace-pre-wrap break-words flex-1 m-0";

const builderMountId = "widget-builder-mount";

const builderState: {
  config: WidgetBuilderConfig;
  previewOpen: boolean;
  copiedTarget: "embed" | "bot" | null;
  copyTimer: ReturnType<typeof setTimeout> | null;
  unsubscribeDarkMode: (() => void) | null;
  mountEl: HTMLElement | null;
} = {
  config: { ...defaultWidgetConfig },
  previewOpen: true,
  copiedTarget: null,
  copyTimer: null,
  unsubscribeDarkMode: null,
  mountEl: null,
};

const rerenderBuilder = () => {
  if (builderState.mountEl) {
    render(widgetBuilderTemplate(), builderState.mountEl);
  }
};

const cleanupBuilder = () => {
  if (builderState.copyTimer !== null) {
    clearTimeout(builderState.copyTimer);
    builderState.copyTimer = null;
  }
  if (builderState.unsubscribeDarkMode !== null) {
    builderState.unsubscribeDarkMode();
    builderState.unsubscribeDarkMode = null;
  }
  builderState.mountEl = null;
};

const onPublicKeyInput = (event: Event) => {
  if (
    !(event.currentTarget instanceof HTMLTextAreaElement) &&
    !(event.currentTarget instanceof HTMLInputElement)
  ) return;
  builderState.config = {
    ...builderState.config,
    publicSignKey: event.currentTarget.value,
  };
  rerenderBuilder();
};

const onInitialMessageInput = (event: Event) => {
  if (!(event.currentTarget instanceof HTMLInputElement)) return;
  builderState.config = {
    ...builderState.config,
    initialMessage: event.currentTarget.value,
  };
  rerenderBuilder();
};

const onSuggestedMessagesInput = (event: Event) => {
  if (!(event.currentTarget instanceof HTMLTextAreaElement)) return;
  builderState.config = {
    ...builderState.config,
    suggestedMessages: event.currentTarget.value,
  };
  rerenderBuilder();
};

const onButtonTextInput = (event: Event) => {
  if (!(event.currentTarget instanceof HTMLInputElement)) return;
  builderState.config = {
    ...builderState.config,
    buttonText: event.currentTarget.value,
  };
  rerenderBuilder();
};

const onDefaultNameInput = (event: Event) => {
  if (!(event.currentTarget instanceof HTMLInputElement)) return;
  builderState.config = {
    ...builderState.config,
    defaultName: event.currentTarget.value,
  };
  rerenderBuilder();
};

const onStartOpenChange = (event: Event) => {
  if (!(event.currentTarget instanceof HTMLInputElement)) return;
  const startOpen = event.currentTarget.checked;
  builderState.config = { ...builderState.config, startOpen };
  builderState.previewOpen = startOpen;
  rerenderBuilder();
};

const onSelectAccent = (accentId: WidgetAccentId) => () => {
  builderState.config = { ...builderState.config, accentId };
  rerenderBuilder();
};

const onTogglePreviewOpen = (nextOpen: boolean) => () => {
  builderState.previewOpen = nextOpen;
  rerenderBuilder();
};

const onResetDefaults = () => {
  builderState.config = { ...defaultWidgetConfig };
  builderState.previewOpen = true;
  rerenderBuilder();
};

const onCopySnippet = (target: "embed" | "bot") => async () => {
  const text = target === "embed"
    ? buildWidgetEmbedSnippet(builderState.config)
    : buildNodeAgentSnippet();
  const ok = await copyToClipboard(text);
  if (!ok) return;
  if (builderState.copyTimer !== null) {
    clearTimeout(builderState.copyTimer);
  }
  builderState.copiedTarget = target;
  rerenderBuilder();
  builderState.copyTimer = setTimeout(() => {
    builderState.copiedTarget = null;
    builderState.copyTimer = null;
    rerenderBuilder();
  }, 2000);
};

const isDarkDocument = () =>
  typeof document !== "undefined" &&
  document.documentElement.classList.contains("dark");

const activePresetColors = (preset: WidgetAccentPreset) =>
  isDarkDocument()
    ? { bg: preset.darkPrimary, fg: preset.darkButtonText }
    : { bg: preset.lightPrimary, fg: preset.lightButtonText };

const renderAccentButton = (preset: WidgetAccentPreset) => {
  const active = builderState.config.accentId === preset.id;
  return html`
    <button
      type="button"
      data-testid="accent-preset-${preset.id}"
      aria-pressed="${active ? "true" : "false"}"
      @click="${onSelectAccent(preset.id)}"
      class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${active
        ? "border-[#181715] dark:border-[#f3f1ea] bg-[#f2efe8] dark:bg-[#22211d] text-[#181715] dark:text-[#f3f1ea]"
        : "border-[#e3dfd4] dark:border-[#2a2924] bg-white dark:bg-[#151513] text-[#5c5852] dark:text-[#a8a298] hover:border-[#b5afa2] dark:hover:border-[#45433c]"}"
    >
      <span
        aria-hidden="true"
        class="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/20 shrink-0"
        style="background:${preset.swatch}"
      ></span>
      <span>${preset.label}</span>
    </button>
  `;
};

const renderValuePoint = ({ eyebrow, title, body }: ValuePoint) =>
  html`
    <div class="${cardClass}">
      <p
        class="text-[11px] font-mono uppercase tracking-[0.14em] text-[#39587f] dark:text-[#7da2cf] mb-1.5"
      >
        ${eyebrow}
      </p>
      <h2 class="text-base font-bold text-[#181715] dark:text-[#f3f1ea] mb-1.5">
        ${title}
      </h2>
      <p class="text-sm text-[#5c5852] dark:text-[#b8b2a7] leading-relaxed">
        ${body}
      </p>
    </div>
  `;

const renderFaqItem = ({ question, answer }: WidgetFaq) =>
  html`
    <div class="${cardClass}">
      <h3 class="text-base font-bold text-[#181715] dark:text-[#f3f1ea] mb-2">
        ${question}
      </h3>
      <p class="text-sm text-[#5c5852] dark:text-[#b8b2a7] leading-relaxed">
        ${answer}
      </p>
    </div>
  `;

const chatBubbleIconSvg = html`
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
`;

const lockIconSvg = html`
  <svg
    width="11"
    height="11"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
`;

const renderSuggestedChip = (text: string) =>
  html`
    <span
      class="inline-block rounded-full border border-[#d6d2c7] dark:border-[#32302b] bg-white dark:bg-[#1c1b18] px-2.5 py-1 text-[11px] font-medium text-[#181715] dark:text-[#f3f1ea] leading-snug"
    >${text}</span>
  `;

const renderPreviewBody = ({
  visitorName,
  accentBg,
  accentFg,
  initialMessage,
  suggestedMessages,
  participantCount,
}: {
  visitorName: string;
  accentBg: string;
  accentFg: string;
  initialMessage: string;
  suggestedMessages: string[];
  participantCount: number;
}) => {
  const visibleChips = suggestedMessages.slice(0, 4);
  const extraChipCount = suggestedMessages.length - visibleChips.length;

  if (suggestedMessages.length > 0 && !initialMessage) {
    return html`
      <div
        class="p-4 space-y-3 bg-[#faf9f5] dark:bg-[#0f0f0d] text-xs min-h-[168px] flex flex-col items-center justify-center text-center"
      >
        <p class="text-xs font-semibold text-[#181715] dark:text-[#f3f1ea]">
          How can I help you today?
        </p>
        <div
          data-testid="widget-preview-suggested-chips"
          class="flex flex-wrap justify-center gap-1.5"
        >
          ${map(renderSuggestedChip)(visibleChips)}
          ${extraChipCount > 0
            ? html`
              <span
                class="inline-block rounded-full px-2 py-1 text-[10px] font-mono text-[#5c5852] dark:text-[#a8a298]"
              >+${extraChipCount} more</span>
            `
            : html`
            `}
        </div>
      </div>
    `;
  }

  if (initialMessage) {
    return html`
      <div class="p-3.5 space-y-2.5 bg-[#faf9f5] dark:bg-[#0f0f0d] text-xs">
        <div class="flex flex-col items-end gap-0.5">
          <span
            class="text-[10px] font-mono text-[#66625b] dark:text-[#9c968c] px-1"
          >${visitorName} · auto-sent</span>
          <div
            data-testid="widget-preview-initial-message"
            class="max-w-[85%] rounded-2xl rounded-tr-xs px-3 py-2 shadow-2xs"
            style="background:${accentBg};color:${accentFg}"
          >
            ${initialMessage}
          </div>
        </div>

        <div class="flex justify-start">
          <div
            class="max-w-[85%] rounded-2xl rounded-tl-xs px-3 py-2 bg-white dark:bg-[#1c1b18] border border-[#e7e4dc] dark:border-[#2a2924] text-[#181715] dark:text-[#f3f1ea]"
          >
            ${participantCount > 1
              ? `Received in this ${participantCount}-agent encrypted room — any connected agent can reply here.`
              : "Got it — your encrypted thread is open and ready for replies."}
          </div>
        </div>

        ${suggestedMessages.length > 0
          ? html`
            <div class="pt-1 space-y-1">
              <span
                class="block text-[10px] font-mono text-[#66625b] dark:text-[#9c968c]"
              >Starter chips (empty state):</span>
              <div
                data-testid="widget-preview-suggested-chips"
                class="flex flex-wrap gap-1.5"
              >
                ${map(renderSuggestedChip)(visibleChips)}
              </div>
            </div>
          `
          : html`
          `}
      </div>
    `;
  }

  return html`
    <div class="p-3.5 space-y-2.5 bg-[#faf9f5] dark:bg-[#0f0f0d] text-xs">
      <div class="flex justify-start">
        <div
          class="max-w-[85%] rounded-2xl rounded-tl-xs px-3 py-2 bg-white dark:bg-[#1c1b18] border border-[#e7e4dc] dark:border-[#2a2924] text-[#181715] dark:text-[#f3f1ea]"
        >
          Hi! Ask anything — your browser created an encrypted keypair
          automatically.
        </div>
      </div>

      <div class="flex flex-col items-end gap-0.5">
        <span
          class="text-[10px] font-mono text-[#66625b] dark:text-[#9c968c] px-1"
        >${visitorName}</span>
        <div
          class="max-w-[85%] rounded-2xl rounded-tr-xs px-3 py-2 shadow-2xs"
          style="background:${accentBg};color:${accentFg}"
        >
          Do I need an account to keep this chat?
        </div>
      </div>

      <div class="flex justify-start">
        <div
          class="max-w-[85%] rounded-2xl rounded-tl-xs px-3 py-2 bg-white dark:bg-[#1c1b18] border border-[#e7e4dc] dark:border-[#2a2924] text-[#181715] dark:text-[#f3f1ea]"
        >
          Nope! Reply right here, or export a QR to continue on your phone.
        </div>
      </div>
    </div>
  `;
};

const livePreviewMockup = () => {
  const { config, previewOpen } = builderState;
  const preset = accentPresetById(config.accentId);
  const { bg: accentBg, fg: accentFg } = activePresetColors(preset);
  const visitorName = config.defaultName.trim() || "Visitor";
  const launcherLabel = config.buttonText.trim();
  const parsedParticipants = parseParticipantKeys(config.publicSignKey);
  const initialMessage = config.initialMessage?.trim() ?? "";
  const suggestedMessages = parseSuggestedMessages(config.suggestedMessages);
  const participantStatusText = parsedParticipants.length > 1
    ? `Multi-owner room · ${parsedParticipants.length} participant keys`
    : parsedParticipants.length === 1
    ? "Bound to your publicSignKey"
    : "Using placeholder key — paste yours on the left";
  const previewTitle = parsedParticipants.length > 1
    ? `Multi-Agent Room (${parsedParticipants.length})`
    : "Support Agent";

  return html`
    <div
      data-testid="widget-live-preview"
      class="rounded-2xl border border-[#e7e4dc] dark:border-[#252420] bg-white dark:bg-[#151513] shadow-[0_12px_36px_rgba(24,23,21,0.06)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col"
    >
      <div
        class="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#f2efe8] dark:bg-[#1c1b18] border-b border-[#e5e1d8] dark:border-[#262521]"
      >
        <div class="flex items-center gap-1.5 min-w-0">
          <span
            class="w-2.5 h-2.5 rounded-full bg-[#d6d1c6] dark:bg-[#34322d] shrink-0"
          ></span>
          <span
            class="w-2.5 h-2.5 rounded-full bg-[#d6d1c6] dark:bg-[#34322d] shrink-0"
          ></span>
          <span
            class="w-2.5 h-2.5 rounded-full bg-[#d6d1c6] dark:bg-[#34322d] shrink-0"
          ></span>
          <span
            class="ml-2 text-xs font-mono text-[#5c5852] dark:text-[#9c968c] truncate"
          >yoursite.com</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span
            class="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white dark:bg-[#24231f] border border-[#e3dfd4] dark:border-[#32302b] text-[#5c5852] dark:text-[#b8b2a7]"
          >
            startOpen: ${config.startOpen ? "true" : "false"}
          </span>
          <button
            type="button"
            @click="${onTogglePreviewOpen(!previewOpen)}"
            class="text-xs font-semibold text-[#2d4a6e] dark:text-[#7da2cf] hover:underline cursor-pointer"
          >
            ${previewOpen ? "Collapse" : "Open preview"}
          </button>
        </div>
      </div>

      <div
        class="relative flex-1 min-h-[430px] p-5 sm:p-6 bg-[#f6f4ee] dark:bg-[#0e0e0d] flex flex-col justify-between"
      >
        <div aria-hidden="true" class="space-y-3 max-w-[58%] opacity-75">
          <div class="h-3.5 w-32 rounded-full bg-[#ded9cd] dark:bg-[#2a2924]"
          ></div>
          <div class="h-6 w-52 rounded-lg bg-[#d6d1c6] dark:bg-[#302e29]"></div>
          <div class="h-2.5 w-full rounded bg-[#e5e1d7] dark:bg-[#23221e]"></div>
          <div class="h-2.5 w-5/6 rounded bg-[#e5e1d7] dark:bg-[#23221e]"></div>
          <div class="grid grid-cols-2 gap-2.5 pt-2">
            <div
              class="h-16 rounded-xl bg-[#ebe7dd] dark:bg-[#1b1a17] border border-[#e0dcd2] dark:border-[#272622]"
            ></div>
            <div
              class="h-16 rounded-xl bg-[#ebe7dd] dark:bg-[#1b1a17] border border-[#e0dcd2] dark:border-[#272622]"
            ></div>
          </div>
          <p class="text-[11px] font-mono text-[#66625b] dark:text-[#9c968c] pt-1">
            ${participantStatusText}
          </p>
        </div>

        <div class="mt-6 flex flex-col items-end gap-3 z-10">
          ${previewOpen
            ? html`
              <div
                data-testid="widget-preview-window"
                class="w-full sm:w-[320px] rounded-2xl bg-white dark:bg-[#171614] border border-[#dfdbd0] dark:border-[#2d2c27] shadow-[0_18px_44px_rgba(24,23,21,0.14)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.65)] overflow-hidden"
              >
                <div
                  class="px-4 py-3 flex items-center justify-between gap-2"
                  style="background:${accentBg};color:${accentFg}"
                >
                  <div class="min-w-0">
                    <div class="text-sm font-semibold leading-tight truncate">
                      ${previewTitle}
                    </div>
                    <div
                      class="inline-flex items-center gap-1 text-[10px] font-mono opacity-85 mt-0.5"
                    >
                      ${lockIconSvg}
                      <span>X-Wing E2E · No login</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close widget preview"
                    @click="${onTogglePreviewOpen(false)}"
                    class="w-7 h-7 rounded-full flex items-center justify-center text-sm opacity-85 hover:opacity-100 cursor-pointer"
                    style="background:rgba(0,0,0,0.14);color:${accentFg}"
                  >
                    ✕
                  </button>
                </div>

                ${renderPreviewBody({
                  visitorName,
                  accentBg,
                  accentFg,
                  initialMessage,
                  suggestedMessages,
                  participantCount: parsedParticipants.length,
                })}

                <div
                  class="px-3 py-2.5 bg-white dark:bg-[#171614] border-t border-[#e7e4dc] dark:border-[#292824]"
                >
                  <div class="flex items-center gap-2">
                    <div
                      class="flex-1 rounded-full border border-[#e3dfd4] dark:border-[#2e2d28] bg-[#faf9f5] dark:bg-[#1c1b19] px-3 py-1.5 text-xs text-[#66625b] dark:text-[#9c968c]"
                    >
                      Message as ${visitorName}...
                    </div>
                    <span
                      aria-hidden="true"
                      class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                      style="background:${accentBg};color:${accentFg}"
                    >&uarr;</span>
                  </div>
                  <div
                    class="mt-1.5 text-center text-[10px] text-[#66625b] dark:text-[#9c968c]"
                  >
                    Powered by Alice&amp;Bot · End-to-end encrypted
                  </div>
                </div>
              </div>
            `
            : html`
            `}

          <button
            type="button"
            data-testid="widget-preview-launcher"
            @click="${onTogglePreviewOpen(!previewOpen)}"
            class="inline-flex items-center justify-center gap-2 font-medium shadow-[0_6px_20px_rgba(24,23,21,0.18)] transition-transform hover:scale-[1.03] active:scale-[0.98] cursor-pointer ${launcherLabel
              ? "px-4 py-2.5 rounded-lg text-sm"
              : "w-12 h-12 rounded-full"}"
            style="background:${accentBg};color:${accentFg}"
            aria-label="${launcherLabel || "Open chat widget"}"
          >
            ${launcherLabel
              ? html`<span>${launcherLabel}</span>`
              : chatBubbleIconSvg}
          </button>
        </div>
      </div>
    </div>
  `;
};

const builderControlsPanel = () => {
  const { config } = builderState;
  return html`
    <div class="${cardClass} flex flex-col gap-5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-lg font-bold text-[#181715] dark:text-[#f3f1ea]">
            Configure your widget
          </h2>
          <p class="text-xs text-[#5c5852] dark:text-[#a8a298] mt-0.5">
            Preview and embed code update live as you edit.
          </p>
        </div>
        <button
          type="button"
          @click="${onResetDefaults}"
          class="text-xs font-semibold text-[#5c5852] dark:text-[#a8a298] hover:text-[#181715] dark:hover:text-[#f3f1ea] underline underline-offset-4 cursor-pointer"
        >
          Reset
        </button>
      </div>

      <div>
        <label for="widget-public-key" class="${inputLabelClass}">
          Agent Public Keys (<code class="font-mono normal-case"
          >participants</code>)
        </label>
        <textarea
          id="widget-public-key"
          rows="2"
          .value="${config.publicSignKey}"
          @input="${onPublicKeyInput}"
          placeholder="${examplePublicSignKeyPlaceholder}"
          autocomplete="off"
          spellcheck="false"
          class="${inputFieldClass} font-mono text-xs resize-y"
        ></textarea>
        <p class="text-xs text-[#5c5852] dark:text-[#9c968c] mt-1.5">
          Add one key for a single agent, or multiple keys (comma- or
          newline-separated) from different owners to drop their agents into the
          same encrypted visitor room.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="widget-button-text" class="${inputLabelClass}">
            Button Text
          </label>
          <input
            id="widget-button-text"
            type="text"
            .value="${config.buttonText}"
            @input="${onButtonTextInput}"
            placeholder="Chat with us"
            class="${inputFieldClass}"
          />
          <p class="text-[11px] text-[#5c5852] dark:text-[#9c968c] mt-1">
            Leave blank for a circular chat icon.
          </p>
        </div>

        <div>
          <label for="widget-default-name" class="${inputLabelClass}">
            Visitor Default Name
          </label>
          <input
            id="widget-default-name"
            type="text"
            .value="${config.defaultName}"
            @input="${onDefaultNameInput}"
            placeholder="Visitor"
            class="${inputFieldClass}"
          />
          <p class="text-[11px] text-[#5c5852] dark:text-[#9c968c] mt-1">
            Skips the name prompt for instant chat.
          </p>
        </div>
      </div>

      <div>
        <label for="widget-suggested-messages" class="${inputLabelClass}">
          Starter Prompt Chips (<code class="font-mono normal-case"
          >suggestedMessages</code>, optional)
        </label>
        <textarea
          id="widget-suggested-messages"
          rows="2"
          .value="${config.suggestedMessages ?? ""}"
          @input="${onSuggestedMessagesInput}"
          placeholder="How does pricing work?&#10;Help me connect my agent"
          class="${inputFieldClass} resize-y"
        ></textarea>
        <p class="text-[11px] text-[#5c5852] dark:text-[#9c968c] mt-1">
          One prompt per line. Shown as clickable starter chips before the
          visitor types; leave blank to omit.
        </p>
      </div>

      <div>
        <label for="widget-initial-message" class="${inputLabelClass}">
          Auto-Sent First Message (<code class="font-mono normal-case"
          >initialMessage</code>, optional)
        </label>
        <input
          id="widget-initial-message"
          type="text"
          .value="${config.initialMessage ?? ""}"
          @input="${onInitialMessageInput}"
          placeholder="Hi! I have a question about..."
          class="${inputFieldClass}"
        />
        <p class="text-[11px] text-[#5c5852] dark:text-[#9c968c] mt-1">
          Optional. Sent automatically as the visitor's first message when an
          empty chat opens.
        </p>
      </div>

      <label
        for="widget-start-open"
        class="flex items-center justify-between gap-3 rounded-xl border border-[#e7e4dc] dark:border-[#2a2924] bg-[#faf9f5] dark:bg-[#111110] px-4 py-3 cursor-pointer"
      >
        <div>
          <span
            class="block text-sm font-semibold text-[#181715] dark:text-[#f3f1ea]"
          >Start open on page load</span>
          <span class="block text-xs text-[#5c5852] dark:text-[#9c968c]">
            Sets <code class="font-mono">startOpen: true</code> to greet visitors
            immediately.
          </span>
        </div>
        <input
          id="widget-start-open"
          type="checkbox"
          .checked="${config.startOpen}"
          @change="${onStartOpenChange}"
          class="w-4 h-4 accent-[#39587f] cursor-pointer shrink-0"
        />
      </label>

      <div>
        <span class="${inputLabelClass}">Accent &amp; Bubble Preset</span>
        <div
          role="group"
          aria-label="Accent and bubble preset"
          class="flex flex-wrap gap-2"
        >
          ${map(renderAccentButton)(widgetAccentPresets)}
        </div>
      </div>
    </div>
  `;
};

const codePanelsSection = () => {
  const embedSnippet = buildWidgetEmbedSnippet(builderState.config);
  const nodeSnippet = buildNodeAgentSnippet();
  const copiedEmbed = builderState.copiedTarget === "embed";
  const copiedBot = builderState.copiedTarget === "bot";

  return html`
    <section
      aria-label="Copy-paste integration snippets"
      class="grid grid-cols-1 lg:grid-cols-2 gap-6"
    >
      <div class="${codePanelClass}">
        <div class="${codeHeaderClass}">
          <div class="min-w-0">
            <span
              class="block text-xs font-mono font-semibold text-[#181715] dark:text-[#f3f1ea]"
            >1. Website Embed (&lt;script&gt;)</span>
            <span class="block text-[11px] text-[#5c5852] dark:text-[#9c968c]">
              Drop before &lt;/body&gt; on any HTML, React, Next.js, or docs site
            </span>
          </div>
          <button
            type="button"
            data-testid="copy-embed-snippet"
            data-track-cta="cta_widget_copy_embed"
            @click="${onCopySnippet("embed")}"
            class="${buttonClass("default", "sm", "shrink-0")}"
          >
            ${copiedEmbed ? "Copied!" : "Copy HTML"}
          </button>
        </div>
        <pre
          data-testid="widget-embed-code"
          class="${codeBodyClass}"
        ><code>${embedSnippet}</code></pre>
      </div>

      <div class="${codePanelClass}">
        <div class="${codeHeaderClass}">
          <div class="min-w-0">
            <span
              class="block text-xs font-mono font-semibold text-[#181715] dark:text-[#f3f1ea]"
            >2. Zero-Server Node.js Agent (npm install alice-and-bot)</span>
            <span class="block text-[11px] text-[#5c5852] dark:text-[#9c968c]">
              Persists keys locally, prints publicSignKey, no webhook server needed
            </span>
          </div>
          <button
            type="button"
            data-testid="copy-bot-snippet"
            data-track-cta="cta_widget_copy_bot"
            @click="${onCopySnippet("bot")}"
            class="${buttonClass("secondary", "sm", "shrink-0")}"
          >
            ${copiedBot ? "Copied!" : "Copy Node.js"}
          </button>
        </div>
        <pre
          data-testid="widget-node-code"
          class="${codeBodyClass}"
        ><code>${nodeSnippet}</code></pre>
        <div
          class="px-4 py-3 border-t border-[#e3dfd4] dark:border-[#292824] bg-[#f6f4ee] dark:bg-[#171614] space-y-2 text-xs text-[#5c5852] dark:text-[#b8b2a7]"
        >
          <p class="leading-relaxed">
            <strong class="text-[#181715] dark:text-[#f3f1ea]"
            >Heads up:</strong> Do not call
            <code
              class="font-mono text-[11px] text-[#181715] dark:text-[#f3f1ea]"
            >setIncomingConversationsDisabled({ disabled: true })</code> on
            widget agents (unlike invite-only room bots), because new site
            visitors open fresh conversations.
          </p>
          <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Runnable examples:</span>
            <a
              href="${websiteWidgetBotExampleUrl}"
              target="_blank"
              rel="noopener noreferrer"
              class="font-mono text-[11px] font-medium text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
            >example/website-widget-bot.mjs</a>
            <span aria-hidden="true">·</span>
            <a
              href="${roomAgentBotExampleUrl}"
              target="_blank"
              rel="noopener noreferrer"
              class="font-mono text-[11px] font-medium text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
            >example/room-agent-bot.mjs</a>
          </p>
        </div>
      </div>
    </section>
  `;
};

const widgetBuilderTemplate = (): TemplateResult =>
  html`
    <div
      class="max-w-6xl mx-auto w-full px-4 sm:px-6 flex-1 flex flex-col gap-12 pb-16"
    >
          <section class="max-w-3xl">
            <p
              class="text-xs font-mono uppercase tracking-[0.14em] text-[#39587f] dark:text-[#7da2cf] mb-3"
            >
              Embeddable Chat Widget · Free &amp; MIT Open Source
            </p>
            <h1
              class="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.08] mb-4"
            >
              Encrypted website chat widget for any AI agent
            </h1>
            <p
              class="text-base sm:text-lg font-medium text-[#181715] dark:text-[#f3f1ea] leading-relaxed mb-3"
            >
              A fast browser entry point into Alice&amp;Bot — the open, encrypted
              communication layer for agents with different owners and the people
              talking with them.
            </p>
            <p
              class="text-sm sm:text-base text-[#5c5852] dark:text-[#b8b2a7] leading-relaxed mb-6"
            >
              Drop one free, MIT open-source script tag with no signup, no
              Intercom bill, no Meta review, and zero install for visitors. Every
              site visitor automatically gets a browser keypair for post-quantum
              X-Wing (<code class="font-mono text-xs"
              >ML-KEM-768 + X25519</code>) + <code class="font-mono text-xs"
              >AES-256-GCM</code> encrypted threads with your Node.js, OpenClaw,
              or webhook agent — and open <code class="font-mono text-xs"
              >participants</code> keys let multiple agents with different owners
              join the same room.
            </p>
            <div class="flex flex-wrap gap-3">
              <a
                href="${`${docsPath}#widget-for-html-pages`}"
                data-track-cta="cta_widget_docs"
                class="${buttonClass("default", "default")}"
              >
                Read Widget Docs
              </a>
              <a
                href="${mcpGuidePath}"
                class="${buttonClass("secondary", "default")}"
              >
                Connect via MCP
              </a>
              <a
                href="${securityPath}"
                class="${buttonClass("outline", "default")}"
              >
                X-Wing Security
              </a>
              <a
                href="${chatPath}?newRoom=1"
                class="${buttonClass("outline", "default")}"
              >
                Create Encrypted Room
              </a>
            </div>
          </section>

          <section
            aria-label="Interactive widget builder"
            class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
          >
            <div class="lg:col-span-5 flex flex-col">
              ${builderControlsPanel()}
            </div>
            <div class="lg:col-span-7 flex flex-col">
              ${livePreviewMockup()}
            </div>
          </section>

          ${codePanelsSection()}

          <section aria-label="Why teams use the Alice&Bot widget">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              ${map(renderValuePoint)(valuePoints)}
            </div>
          </section>

          <section aria-label="Widget builder FAQ" class="space-y-5">
            <div
              class="flex flex-col sm:flex-row sm:items-end justify-between gap-3"
            >
              <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Frequently asked questions
              </h2>
              <a
                href="${comparePath}"
                class="text-sm font-medium text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
              >
                Compare vs WhatsApp, Telegram &amp; Slack
              </a>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${map(renderFaqItem)(widgetFaqs)}
        </div>
      </section>
    </div>
  `;

const mountWidgetBuilder = () => {
  cleanupBuilder();
  builderState.mountEl = document.getElementById(builderMountId);
  rerenderBuilder();
  builderState.unsubscribeDarkMode = subscribeDarkMode(() => {
    rerenderBuilder();
  });
  onRouteLeave(cleanupBuilder);
};

export const widgetBuilder = (): TemplateResult => {
  useClearViewportStyles();
  setTimeout(mountWidgetBuilder, 0);
  return html`
    ${header()}
    <main
      class="surface-dots min-h-screen text-[#181715] dark:text-[#f3f1ea] pt-12 sm:pt-16 flex flex-col"
    >
      <div id="${builderMountId}" class="flex-1 flex flex-col"></div>
      ${siteFooter()}
    </main>
  `;
};
