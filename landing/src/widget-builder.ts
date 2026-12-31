import { map } from "@uri/gamla";
import { html, render, type TemplateResult } from "lit";
import { copyToClipboard } from "../../lit/components/utils.ts";
import {
  setDarkModeOverride,
  subscribeDarkMode,
} from "../../lit/core/dark-mode.ts";
import type { WidgetColorScheme } from "../../widget/src/widget.ts";
import { useClearViewportStyles } from "./clear-viewport-styles.ts";
import { buttonClass } from "./components.ts";
import { siteFooter } from "./footer.ts";
import { header } from "./header.ts";
import { chatPath, comparePath, docsPath } from "./paths.ts";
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
  title?: string;
  initialMessage?: string;
  suggestedMessages?: string;
};

export type WidgetThemeMode = "light" | "dark";

export type ParsedWidgetQuery = {
  hasLiveKey: boolean;
  keys: string[];
  config: WidgetBuilderConfig;
  themeMode?: WidgetThemeMode;
};

type CodeTabId = "embed" | "bot" | "openclaw";
type CopyTargetId = CodeTabId | "demo-link";

const codeTabOrder: readonly CodeTabId[] = ["embed", "bot", "openclaw"];

export const widgetScriptUrl =
  "https://storage.googleapis.com/alice-and-bot/widget/dist/widget.iife.js";

export const websiteWidgetBotExampleUrl =
  "https://github.com/uriva/alice-and-bot/blob/main/example/website-widget-bot.mjs";

export const roomAgentBotExampleUrl =
  "https://github.com/uriva/alice-and-bot/blob/main/example/room-agent-bot.mjs";

export const openClawClawHubUrl =
  "https://clawhub.ai/uriva/plugins/openclaw-alice-and-bot";

export const openClawPluginSourceUrl =
  "https://github.com/uriva/alice-and-bot/tree/main/openclaw-plugin";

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

const isWidgetAccentId = (value: string): value is WidgetAccentId =>
  widgetAccentPresets.some((preset) => preset.id === value);

const maxLiveParticipantKeys = 10;
const publicSignKeyPattern = /^[A-Za-z0-9+/=_-]{12,1024}$/;

export const isValidPublicSignKey = (key: string): boolean =>
  publicSignKeyPattern.test(key.trim());

export const parseValidPublicSignKeys = (raw: string): string[] =>
  parseParticipantKeys(raw)
    .filter(isValidPublicSignKey)
    .slice(0, maxLiveParticipantKeys);

const stripControlChars = (value: string): string =>
  Array.from(value)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("");

const sanitizeQueryText = (raw: string | null, maxLen: number): string =>
  stripControlChars(raw ?? "").trim().slice(0, maxLen);

const safeDecodeUriComponent = (raw: string): string => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const extractRawQueryValues = (search: string, paramName: string): string[] => {
  const query = search.startsWith("?") ? search.slice(1) : search;
  if (!query) return [];
  return query
    .split("&")
    .filter(Boolean)
    .flatMap((pair) => {
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) return [];
      const key = safeDecodeUriComponent(pair.slice(0, eqIdx));
      if (key !== paramName) return [];
      return [safeDecodeUriComponent(pair.slice(eqIdx + 1))];
    });
};

export const parseWidgetQueryParams = (search: string): ParsedWidgetQuery => {
  const params = new URLSearchParams(search);
  const rawKeys = extractRawQueryValues(search, "key").join(",");
  const keys = parseValidPublicSignKeys(rawKeys);
  const rawTheme = sanitizeQueryText(params.get("theme"), 20).toLowerCase();
  const accentId: WidgetAccentId = isWidgetAccentId(rawTheme)
    ? rawTheme
    : defaultWidgetConfig.accentId;
  const themeMode: WidgetThemeMode | undefined =
    rawTheme === "light" || rawTheme === "dark" ? rawTheme : undefined;
  const title = sanitizeQueryText(params.get("title"), 60);
  const buttonText = params.has("button")
    ? sanitizeQueryText(params.get("button"), 40)
    : defaultWidgetConfig.buttonText;
  const parsedName = sanitizeQueryText(params.get("name"), 40);
  const defaultName = parsedName || defaultWidgetConfig.defaultName;

  return {
    hasLiveKey: keys.length > 0,
    keys,
    themeMode,
    config: {
      ...defaultWidgetConfig,
      publicSignKey: keys.join(", "),
      buttonText,
      defaultName,
      accentId,
      ...(title ? { title } : {}),
    },
  };
};

export const buildWidgetDemoLink = (
  config: WidgetBuilderConfig,
  origin = "https://aliceandbot.com",
  themeMode?: WidgetThemeMode,
): string | null => {
  const keys = parseValidPublicSignKeys(config.publicSignKey);
  if (keys.length === 0) return null;
  const url = new URL("/widget", origin);
  url.searchParams.set("key", keys.join(","));
  const buttonText = sanitizeQueryText(config.buttonText, 40);
  if (buttonText !== defaultWidgetConfig.buttonText) {
    url.searchParams.set("button", buttonText);
  }
  const defaultName = sanitizeQueryText(config.defaultName, 40);
  if (defaultName && defaultName !== defaultWidgetConfig.defaultName) {
    url.searchParams.set("name", defaultName);
  }
  if (config.accentId !== defaultWidgetConfig.accentId) {
    url.searchParams.set("theme", config.accentId);
  } else if (themeMode) {
    url.searchParams.set("theme", themeMode);
  }
  const title = sanitizeQueryText(config.title ?? null, 60);
  if (title) {
    url.searchParams.set("title", title);
  }
  return url.toString();
};

export const buildLiveWidgetColorScheme = (
  accentId: WidgetAccentId,
  themeMode?: WidgetThemeMode,
): WidgetColorScheme | undefined => {
  const preset = accentPresetById(accentId);
  if (preset.id === "slate" && !themeMode) return undefined;
  const light = {
    primary: preset.lightPrimary,
    startButton: preset.lightPrimary,
    startButtonText: preset.lightButtonText,
  };
  const dark = {
    primary: preset.darkPrimary,
    startButton: preset.darkPrimary,
    startButtonText: preset.darkButtonText,
  };
  if (themeMode === "light") return { light };
  if (themeMode === "dark") return { dark };
  return { light, dark };
};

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
    "console.log(`Test live right now: https://aliceandbot.com/widget?key=${encodeURIComponent(credentials.publicSignKey)}`);",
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

export const buildOpenClawSnippet = (buttonText = "Chat with us"): string => {
  const label = buttonText.trim() || "Chat with us";
  return [
    "# 1. Install the official OpenClaw channel plugin",
    "openclaw plugins install openclaw-alice-and-bot",
    "",
    "# 2. Enable channels.alice-and-bot in your OpenClaw config:",
    "# {",
    '#   "channels": {',
    '#     "alice-and-bot": {',
    '#       "enabled": true,',
    '#       "name": "Website Assistant",',
    `#       "buttonText": ${JSON.stringify(label)}`,
    "#     }",
    "#   }",
    "# }",
    "",
    "# 3. Generate a local 0600 keypair & print your 1-line <script> embed tag",
    "openclaw alice-and-bot snippet --init",
  ].join("\n");
};

export type SpecItem = {
  index: string;
  title: string;
  body: string;
};

export const specItems: SpecItem[] = [
  {
    index: "01",
    title: "End-to-end encrypted",
    body: "Post-quantum X-Wing (ML-KEM-768 + X25519) & AES-256-GCM in browser.",
  },
  {
    index: "02",
    title: "No visitor signup",
    body: "Automatic local browser keypair on first click.",
  },
  {
    index: "03",
    title: "Cross-owner rooms",
    body: "Pass keys from agents with different owners into one room.",
  },
];

const panelClass =
  "bg-white dark:bg-[#151513] rounded-2xl border border-[#e5e1d8] dark:border-[#24231f] shadow-[0_1px_2px_rgba(24,23,21,0.04)]";

const inputLabelClass =
  "block text-[11px] font-mono uppercase tracking-[0.12em] text-[#5c5852] dark:text-[#a8a298] mb-1.5";

const inputFieldClass =
  "w-full rounded-xl border border-[#d6d2c7] dark:border-[#32302b] bg-[#faf9f5] dark:bg-[#10100e] px-3.5 py-2 text-sm text-[#181715] dark:text-[#f3f1ea] placeholder:text-[#66625b]/70 dark:placeholder:text-[#9c968c]/70 focus:outline-none focus:ring-2 focus:ring-[#39587f] dark:focus:ring-[#7da2cf] transition-colors";

const codeBodyClass =
  "p-4 text-xs leading-relaxed font-mono text-[#181715] dark:text-[#e7e5df] bg-[#faf9f5] dark:bg-[#11110f] overflow-x-auto whitespace-pre m-0";

const builderMountId = "widget-builder-mount";
const setupSectionId = "widget-setup";

type LiveWidgetHandle = {
  element: HTMLDivElement;
  destroy: () => void;
};

const builderState: {
  config: WidgetBuilderConfig;
  themeMode: WidgetThemeMode | undefined;
  previewOpen: boolean;
  activeTab: CodeTabId;
  copiedTarget: CopyTargetId | null;
  copyTimer: ReturnType<typeof setTimeout> | null;
  unsubscribeDarkMode: (() => void) | null;
  mountEl: HTMLElement | null;
  liveWidgetActive: boolean;
  liveWidgetLoading: boolean;
  liveWidgetHandle: LiveWidgetHandle | null;
  liveWidgetSignature: string;
  liveWidgetToken: number;
} = {
  config: { ...defaultWidgetConfig },
  themeMode: undefined,
  previewOpen: true,
  activeTab: "embed",
  copiedTarget: null,
  copyTimer: null,
  unsubscribeDarkMode: null,
  mountEl: null,
  liveWidgetActive: false,
  liveWidgetLoading: false,
  liveWidgetHandle: null,
  liveWidgetSignature: "",
  liveWidgetToken: 0,
};

const liveWidgetConfigSignature = (
  config: WidgetBuilderConfig,
  themeMode?: WidgetThemeMode,
): string =>
  JSON.stringify({
    keys: parseValidPublicSignKeys(config.publicSignKey),
    buttonText: config.buttonText.trim(),
    defaultName: config.defaultName.trim() || "Visitor",
    startOpen: config.startOpen,
    accentId: config.accentId,
    themeMode: themeMode ?? null,
    initialMessage: config.initialMessage?.trim() ?? "",
    suggestedMessages: parseSuggestedMessages(config.suggestedMessages),
  });

const restoreHostDarkMode = () => {
  if (typeof localStorage === "undefined") return;
  const stored = localStorage.getItem("theme");
  setDarkModeOverride(
    stored === "dark" ? "dark" : stored === "light" ? "light" : null,
  );
};

const rerenderBuilder = () => {
  if (builderState.mountEl) {
    render(widgetBuilderTemplate(), builderState.mountEl);
  }
};

const unmountLiveWidget = () => {
  builderState.liveWidgetToken += 1;
  if (builderState.liveWidgetHandle) {
    builderState.liveWidgetHandle.destroy();
    builderState.liveWidgetHandle.element.remove();
    builderState.liveWidgetHandle = null;
    restoreHostDarkMode();
  }
  builderState.liveWidgetActive = false;
  builderState.liveWidgetLoading = false;
  builderState.liveWidgetSignature = "";
};

const mountLiveWidget = (autoOpenOnDesktop: boolean) => {
  const keys = parseValidPublicSignKeys(builderState.config.publicSignKey);
  if (keys.length === 0) {
    unmountLiveWidget();
    rerenderBuilder();
    return;
  }
  const signature = liveWidgetConfigSignature(
    builderState.config,
    builderState.themeMode,
  );
  unmountLiveWidget();
  builderState.liveWidgetActive = true;
  builderState.liveWidgetLoading = true;
  const token = builderState.liveWidgetToken;
  rerenderBuilder();

  import("../../widget/src/widget.ts")
    .then(({ createWidget }) => {
      if (token !== builderState.liveWidgetToken || !builderState.mountEl) {
        return;
      }
      const isDesktop = typeof globalThis.matchMedia === "function"
        ? globalThis.matchMedia("(min-width: 768px)").matches
        : true;
      const suggested = parseSuggestedMessages(
        builderState.config.suggestedMessages,
      );
      const handle = createWidget({
        participants: keys,
        buttonText: builderState.config.buttonText.trim() || undefined,
        defaultName: builderState.config.defaultName.trim() || "Visitor",
        startOpen: builderState.config.startOpen ||
          (autoOpenOnDesktop && isDesktop),
        initialMessage: builderState.config.initialMessage?.trim() || undefined,
        suggestedMessages: suggested.length > 0 ? suggested : undefined,
        colorScheme: buildLiveWidgetColorScheme(
          builderState.config.accentId,
          builderState.themeMode,
        ),
      });
      document.body.appendChild(handle.element);
      restoreHostDarkMode();
      builderState.liveWidgetHandle = handle;
      builderState.liveWidgetLoading = false;
      builderState.liveWidgetSignature = signature;
      rerenderBuilder();
    })
    .catch(() => {
      if (token !== builderState.liveWidgetToken) return;
      builderState.liveWidgetActive = false;
      builderState.liveWidgetLoading = false;
      rerenderBuilder();
    });
};

const onToggleLiveWidget = () => {
  if (builderState.liveWidgetActive) {
    unmountLiveWidget();
    rerenderBuilder();
    return;
  }
  mountLiveWidget(true);
};

const onApplyLiveWidgetChanges = () => {
  mountLiveWidget(true);
};

const cleanupBuilder = () => {
  unmountLiveWidget();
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
  if (
    builderState.liveWidgetActive &&
    parseValidPublicSignKeys(builderState.config.publicSignKey).length === 0
  ) {
    unmountLiveWidget();
  }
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

const onSelectCodeTab = (tab: CodeTabId) => () => {
  builderState.activeTab = tab;
  rerenderBuilder();
};

const nextCodeTab = (current: CodeTabId, delta: number): CodeTabId => {
  const index = codeTabOrder.indexOf(current);
  const nextIndex = (index + delta + codeTabOrder.length) % codeTabOrder.length;
  return codeTabOrder[nextIndex];
};

const onCodeTabKeyDown = (event: KeyboardEvent) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  builderState.activeTab = nextCodeTab(
    builderState.activeTab,
    event.key === "ArrowRight" ? 1 : -1,
  );
  rerenderBuilder();
  const nextTabEl = document.getElementById(
    `widget-tab-${builderState.activeTab}`,
  );
  if (nextTabEl instanceof HTMLElement) nextTabEl.focus();
};

const onJumpToSetup = () => {
  const section = document.getElementById(setupSectionId);
  section?.scrollIntoView({ behavior: "smooth", block: "start" });
  const keyInput = document.getElementById("widget-public-key");
  if (keyInput instanceof HTMLElement) {
    keyInput.focus({ preventScroll: true });
  }
};

const onResetDefaults = () => {
  unmountLiveWidget();
  builderState.config = { ...defaultWidgetConfig };
  builderState.themeMode = undefined;
  builderState.previewOpen = true;
  rerenderBuilder();
};

const snippetForTab = (tab: CodeTabId): string => {
  if (tab === "embed") return buildWidgetEmbedSnippet(builderState.config);
  if (tab === "bot") return buildNodeAgentSnippet();
  return buildOpenClawSnippet(builderState.config.buttonText);
};

const currentDemoLink = (): string | null => {
  const origin = typeof globalThis.location !== "undefined" &&
      globalThis.location.origin
    ? globalThis.location.origin
    : "https://aliceandbot.com";
  return buildWidgetDemoLink(
    builderState.config,
    origin,
    builderState.themeMode,
  );
};

const setCopiedFeedback = (target: CopyTargetId) => {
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

const onCopySnippet = (target: CodeTabId) => async () => {
  const ok = await copyToClipboard(snippetForTab(target));
  if (!ok) return;
  setCopiedFeedback(target);
};

const onCopyDemoLink = async () => {
  const link = currentDemoLink();
  if (!link) return;
  const ok = await copyToClipboard(link);
  if (!ok) return;
  setCopiedFeedback("demo-link");
};

const isDarkDocument = () =>
  typeof document !== "undefined" &&
  document.documentElement.classList.contains("dark");

const activePresetColors = (preset: WidgetAccentPreset) =>
  isDarkDocument()
    ? { bg: preset.darkPrimary, fg: preset.darkButtonText }
    : { bg: preset.lightPrimary, fg: preset.lightButtonText };

const renderAccentDot =
  (prefix: "hero-accent" | "accent-preset") => (preset: WidgetAccentPreset) => {
    const active = builderState.config.accentId === preset.id;
    return html`
      <button
        type="button"
        data-testid="${prefix}-${preset.id}"
        aria-label="${preset.label}"
        aria-pressed="${active ? "true" : "false"}"
        title="${preset.label}"
        @click="${onSelectAccent(preset.id)}"
        class="inline-flex items-center justify-center p-1 rounded-full border transition-colors cursor-pointer ${active
          ? "border-[#181715] dark:border-[#f3f1ea] bg-[#f2efe8] dark:bg-[#22211d]"
          : "border-[#e3dfd4] dark:border-[#2a2924] bg-white dark:bg-[#151513] hover:border-[#b5afa2] dark:hover:border-[#45433c]"}"
      >
        <span
          aria-hidden="true"
          class="w-4 h-4 rounded-full border border-black/15 dark:border-white/20 shrink-0"
          style="background:${preset.swatch}"
        ></span>
      </button>
    `;
  };

const renderSpecItem = ({ index, title, body }: SpecItem) =>
  html`
    <div
      class="py-5 md:py-0 md:px-7 first:pt-0 md:first:pl-0 last:pb-0 md:last:pr-0">
      <div class="flex items-center gap-2 mb-1.5">
        <span
          class="text-[11px] font-mono font-semibold text-[#39587f] dark:text-[#7da2cf]"
        >${index}</span>
        <h2 class="text-sm font-bold text-[#181715] dark:text-[#f3f1ea]">
          ${title}
        </h2>
      </div>
      <p class="text-sm text-[#5c5852] dark:text-[#b8b2a7] leading-relaxed">
        ${body}
      </p>
    </div>
  `;

const plusIconSvg = html`
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0 text-[#5c5852] dark:text-[#a8a298] transition-transform duration-200 group-open:rotate-45"
  >
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
`;

const chevronIconSvg = html`
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0 transition-transform duration-200 group-open:rotate-180"
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
`;

const renderFaqItem = ({ question, answer }: WidgetFaq) =>
  html`
    <details class="group py-3">
      <summary
        class="flex items-center justify-between gap-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm sm:text-[15px] font-semibold text-[#181715] dark:text-[#f3f1ea] hover:text-[#2d4a6e] dark:hover:text-[#7da2cf] transition-colors"
      >
        <span>${question}</span>
        ${plusIconSvg}
      </summary>
      <p
        class="pt-2 pr-8 text-sm text-[#5c5852] dark:text-[#b8b2a7] leading-relaxed"
      >
        ${answer}
      </p>
    </details>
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
        class="p-4 space-y-2.5 bg-[#faf9f5] dark:bg-[#0f0f0d] text-xs min-h-[136px] flex flex-col items-center justify-center text-center"
      >
        <p class="text-xs font-semibold text-[#181715] dark:text-[#f3f1ea]">
          How can I help?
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
              ? `Received in this ${participantCount}-agent room.`
              : "Got it — your encrypted thread is open."}
          </div>
        </div>

        ${suggestedMessages.length > 0
          ? html`
            <div
              data-testid="widget-preview-suggested-chips"
              class="flex flex-wrap gap-1.5 pt-1"
            >
              ${map(renderSuggestedChip)(visibleChips)}
            </div>
          `
          : html`
          `}
      </div>
    `;
  }

  return html`
    <div class="p-3 space-y-2 bg-[#faf9f5] dark:bg-[#0f0f0d] text-xs">
      <div class="flex flex-col items-end gap-0.5">
        <span
          class="text-[10px] font-mono text-[#66625b] dark:text-[#9c968c] px-1"
        >${visitorName}</span>
        <div
          class="max-w-[85%] rounded-2xl rounded-tr-xs px-3 py-1.5 shadow-2xs"
          style="background:${accentBg};color:${accentFg}"
        >
          Do I need an account?
        </div>
      </div>

      <div class="flex justify-start">
        <div
          class="max-w-[85%] rounded-2xl rounded-tl-xs px-3 py-1.5 bg-white dark:bg-[#1c1b18] border border-[#e7e4dc] dark:border-[#2a2924] text-[#181715] dark:text-[#f3f1ea]"
        >
          No — your browser creates an encrypted keypair automatically.
        </div>
      </div>
    </div>
  `;
};

const renderLiveTestbedBar = (validKeyCount: number) => {
  if (validKeyCount === 0) return html``;
  const {
    liveWidgetActive,
    liveWidgetLoading,
    liveWidgetSignature,
    config,
    themeMode,
  } = builderState;
  const hasUnsyncedChanges = liveWidgetActive &&
    !liveWidgetLoading &&
    liveWidgetSignature !== liveWidgetConfigSignature(config, themeMode);
  const statusText = liveWidgetLoading
    ? "Connecting live encrypted widget..."
    : liveWidgetActive
    ? "Live widget active — try messaging your agent in the bottom-right corner"
    : `Live test ready (${validKeyCount} ${
      validKeyCount === 1 ? "agent key" : "agent keys"
    })`;

  return html`
    <div
      data-testid="widget-live-banner"
      class="px-4 py-2.5 bg-[#39587f]/10 dark:bg-[#39587f]/22 border-b border-[#d9d4c8] dark:border-[#2c2b26] flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      <div
        class="flex items-center gap-2 min-w-0 text-[#181715] dark:text-[#f3f1ea]">
        <span
          aria-hidden="true"
          class="w-2 h-2 rounded-full shrink-0 ${liveWidgetActive
            ? "bg-[#39587f] dark:bg-[#7da2cf] anim-pulse-dot"
            : "bg-[#66625b] dark:bg-[#9c968c]"}"
        ></span>
        <span class="font-medium leading-snug">${statusText}</span>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        ${hasUnsyncedChanges
          ? html`
            <button
              type="button"
              @click="${onApplyLiveWidgetChanges}"
              class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-[#39587f]/40 dark:border-[#7da2cf]/40 text-[#2d4a6e] dark:text-[#93c5fd] hover:bg-[#39587f]/10 dark:hover:bg-[#7da2cf]/15 transition-colors cursor-pointer"
            >
              Reload live
            </button>
          `
          : html``}
        <button
          type="button"
          data-testid="toggle-live-widget"
          @click="${onToggleLiveWidget}"
          class="px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${liveWidgetActive
            ? "border border-[#d6d2c7] dark:border-[#34322d] bg-white dark:bg-[#171614] text-[#181715] dark:text-[#f3f1ea] hover:bg-[#f2efe8] dark:hover:bg-[#22211d]"
            : "bg-[#39587f] dark:bg-[#2f445f] text-white hover:opacity-95"}"
        >
          ${liveWidgetActive ? "Hide live widget" : "Launch live widget"}
        </button>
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
  const validLiveKeys = parseValidPublicSignKeys(config.publicSignKey);
  const initialMessage = config.initialMessage?.trim() ?? "";
  const suggestedMessages = parseSuggestedMessages(config.suggestedMessages);
  const previewTitle = config.title?.trim() ||
    (parsedParticipants.length > 1
      ? `Agent Room (${parsedParticipants.length})`
      : "Support Agent");

  return html`
    <div
      data-testid="widget-live-preview"
      class="rounded-2xl border border-[#e5e1d8] dark:border-[#252420] bg-white dark:bg-[#151513] shadow-[0_18px_48px_rgba(24,23,21,0.08)] dark:shadow-[0_22px_54px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col"
    >
      <div
        class="flex items-center justify-between gap-2 px-4 py-2 bg-[#f2efe8] dark:bg-[#1c1b18] border-b border-[#e5e1d8] dark:border-[#262521]"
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
          >${validLiveKeys.length > 0
            ? "aliceandbot.com/widget?key=..."
            : "yoursite.com"}</span>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Preview accent color"
            class="hidden sm:flex items-center gap-1"
          >
            ${map(renderAccentDot("hero-accent"))(widgetAccentPresets)}
          </div>
          <button
            type="button"
            @click="${onTogglePreviewOpen(!previewOpen)}"
            class="text-xs font-semibold text-[#2d4a6e] dark:text-[#7da2cf] hover:underline cursor-pointer shrink-0"
          >
            ${previewOpen ? "Minimize" : "Open"}
          </button>
        </div>
      </div>

      ${renderLiveTestbedBar(validLiveKeys.length)}

      <div
        class="relative min-h-[285px] p-4 sm:p-5 bg-[#f6f4ee] dark:bg-[#0e0e0d] flex flex-col justify-between"
      >
        <div aria-hidden="true" class="space-y-2.5 max-w-[46%] opacity-70">
          <div class="h-3 w-24 rounded-full bg-[#ded9cd] dark:bg-[#2a2924]"
          ></div>
          <div class="h-5 w-40 rounded-lg bg-[#d6d1c6] dark:bg-[#302e29]"
          ></div>
          <div class="h-2.5 w-full rounded bg-[#e5e1d7] dark:bg-[#23221e]"
          ></div>
          <div class="h-2.5 w-4/5 rounded bg-[#e5e1d7] dark:bg-[#23221e]"
          ></div>
          <div class="grid grid-cols-2 gap-2 pt-1">
            <div
              class="h-11 rounded-xl bg-[#ebe7dd] dark:bg-[#1b1a17] border border-[#e0dcd2] dark:border-[#272622]"
            ></div>
            <div
              class="h-11 rounded-xl bg-[#ebe7dd] dark:bg-[#1b1a17] border border-[#e0dcd2] dark:border-[#272622]"
            ></div>
          </div>
        </div>

        <div
          class="mt-4 sm:mt-0 sm:absolute sm:right-4 sm:bottom-4 flex flex-col items-end gap-2 z-10"
        >
          ${previewOpen
            ? html`
              <div
                data-testid="widget-preview-window"
                class="w-full sm:w-[290px] rounded-2xl bg-white dark:bg-[#171614] border border-[#dfdbd0] dark:border-[#2d2c27] shadow-[0_18px_44px_rgba(24,23,21,0.14)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.65)] overflow-hidden"
              >
                <div
                  class="px-3.5 py-2 flex items-center justify-between gap-2"
                  style="background:${accentBg};color:${accentFg}"
                >
                  <div class="min-w-0">
                    <div class="text-sm font-semibold leading-tight truncate">
                      ${previewTitle}
                    </div>
                    <div
                      class="inline-flex items-center gap-1 text-[10px] font-mono opacity-85"
                    >
                      ${lockIconSvg}
                      <span>E2E</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close widget preview"
                    @click="${onTogglePreviewOpen(false)}"
                    class="w-6 h-6 rounded-full flex items-center justify-center text-xs opacity-85 hover:opacity-100 cursor-pointer"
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
                  class="px-3 py-2 bg-white dark:bg-[#171614] border-t border-[#e7e4dc] dark:border-[#292824]"
                >
                  <div class="flex items-center gap-2">
                    <div
                      class="flex-1 rounded-full border border-[#e3dfd4] dark:border-[#2e2d28] bg-[#faf9f5] dark:bg-[#1c1b19] px-3 py-1 text-xs text-[#66625b] dark:text-[#9c968c]"
                    >
                      Message...
                    </div>
                    <span
                      aria-hidden="true"
                      class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                      style="background:${accentBg};color:${accentFg}"
                    >&uarr;</span>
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
              ? "px-4 py-2 rounded-lg text-sm"
              : "w-11 h-11 rounded-full"}"
            style="background:${accentBg};color:${accentFg}"
            aria-label="${launcherLabel || "Open chat widget"}"
          >
            ${launcherLabel
              ? html`
                <span>${launcherLabel}</span>
              `
              : chatBubbleIconSvg}
          </button>
        </div>
      </div>
    </div>
  `;
};

const heroSection = () =>
  html`
    <section
      aria-label="Widget overview"
      class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
    >
      <div class="lg:col-span-5 flex flex-col items-start">
        <div
          class="inline-flex items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[#39587f] dark:text-[#7da2cf] mb-4"
        >
          <span
            aria-hidden="true"
            class="w-1.5 h-1.5 rounded-full bg-[#39587f] dark:bg-[#7da2cf] anim-pulse-dot"
          ></span>
          <span>Free · MIT Open Source</span>
        </div>

        <h1
          class="ab-editorial text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-[-0.035em] leading-[1.03] text-[#181715] dark:text-[#f3f1ea] mb-4"
        >
          Encrypted chat bubble for any AI agent.
        </h1>

        <p
          class="text-base text-[#5c5852] dark:text-[#b8b2a7] leading-relaxed mb-6 max-w-md"
        >
          Drop one script tag on your site. Visitors chat directly with your
          agent, end-to-end encrypted, no account needed.
        </p>

        <div class="flex flex-wrap items-center gap-4">
          <button
            type="button"
            @click="${onJumpToSetup}"
            class="${buttonClass("default", "lg")}"
          >
            Get embed code
          </button>
          <a
            href="${`${docsPath}#widget-for-html-pages`}"
            data-track-cta="cta_widget_docs"
            class="text-sm font-semibold text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4 transition-colors"
          >
            Widget Docs &rarr;
          </a>
        </div>
      </div>

      <div class="lg:col-span-7">
        ${livePreviewMockup()}
      </div>
    </section>
  `;

const builderControlsPanel = () => {
  const { config } = builderState;
  const activePreset = accentPresetById(config.accentId);
  return html`
    <div class="${panelClass} p-4 flex flex-col gap-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-bold text-[#181715] dark:text-[#f3f1ea]">
          Customize
        </h2>
        <button
          type="button"
          @click="${onResetDefaults}"
          class="text-xs font-medium text-[#5c5852] dark:text-[#a8a298] hover:text-[#181715] dark:hover:text-[#f3f1ea] underline underline-offset-4 cursor-pointer"
        >
          Reset
        </button>
      </div>

      <div>
        <label for="widget-public-key" class="${inputLabelClass}">
          Agent public key
        </label>
        <textarea
          id="widget-public-key"
          rows="1"
          .value="${config.publicSignKey}"
          @input="${onPublicKeyInput}"
          placeholder="${examplePublicSignKeyPlaceholder}"
          autocomplete="off"
          spellcheck="false"
          class="${inputFieldClass} font-mono text-xs resize-y"
        ></textarea>
        <p class="text-[11px] text-[#5c5852] dark:text-[#9c968c] mt-1">
          One key, or comma/newline-separated.
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <div>
          <label for="widget-button-text" class="${inputLabelClass}">
            Button text
          </label>
          <input
            id="widget-button-text"
            type="text"
            .value="${config.buttonText}"
            @input="${onButtonTextInput}"
            placeholder="Chat with us"
            class="${inputFieldClass}"
          />
        </div>

        <div>
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span
              class="text-[11px] font-mono uppercase tracking-[0.12em] text-[#5c5852] dark:text-[#a8a298]"
            >Accent</span>
            <span class="text-[11px] text-[#5c5852] dark:text-[#9c968c]">
              ${activePreset.label}
            </span>
          </div>
          <div
            role="group"
            aria-label="Accent preset"
            class="flex items-center gap-1.5 h-[38px]"
          >
            ${map(renderAccentDot("accent-preset"))(widgetAccentPresets)}
          </div>
        </div>
      </div>

      <details
        data-testid="widget-more-options"
        class="group border-t border-[#e5e1d8] dark:border-[#24231f] pt-2.5"
      >
        <summary
          class="flex items-center justify-between gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-xs font-semibold text-[#5c5852] dark:text-[#a8a298] hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors"
        >
          <span>More options</span>
          ${chevronIconSvg}
        </summary>

        <div class="pt-4 flex flex-col gap-3.5">
          <div>
            <label for="widget-default-name" class="${inputLabelClass}">
              Visitor default name
            </label>
            <input
              id="widget-default-name"
              type="text"
              .value="${config.defaultName}"
              @input="${onDefaultNameInput}"
              placeholder="Visitor"
              class="${inputFieldClass}"
            />
          </div>

          <div>
            <label for="widget-suggested-messages" class="${inputLabelClass}">
              Starter prompt chips (<code class="font-mono normal-case"
              >suggestedMessages</code>)
            </label>
            <textarea
              id="widget-suggested-messages"
              rows="2"
              .value="${config.suggestedMessages ?? ""}"
              @input="${onSuggestedMessagesInput}"
              placeholder="How does pricing work?&#10;Help me connect my agent"
              class="${inputFieldClass} resize-y"
            ></textarea>
          </div>

          <div>
            <label for="widget-initial-message" class="${inputLabelClass}">
              Auto-sent first message (<code class="font-mono normal-case"
              >initialMessage</code>)
            </label>
            <input
              id="widget-initial-message"
              type="text"
              .value="${config.initialMessage ?? ""}"
              @input="${onInitialMessageInput}"
              placeholder="Hi! I have a question about..."
              class="${inputFieldClass}"
            />
          </div>

          <label
            for="widget-start-open"
            class="flex items-center justify-between gap-3 rounded-xl border border-[#e5e1d8] dark:border-[#2a2924] bg-[#faf9f5] dark:bg-[#111110] px-3.5 py-2.5 cursor-pointer"
          >
            <span
              class="text-xs font-semibold text-[#181715] dark:text-[#f3f1ea]"
            >Start open on page load</span>
            <input
              id="widget-start-open"
              type="checkbox"
              .checked="${config.startOpen}"
              @change="${onStartOpenChange}"
              class="w-4 h-4 accent-[#39587f] cursor-pointer shrink-0"
            />
          </label>
        </div>
      </details>
    </div>
  `;
};

const codeTabButtonClass = (active: boolean) =>
  `px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
    active
      ? "bg-white dark:bg-[#151513] text-[#181715] dark:text-[#f3f1ea] shadow-2xs border border-[#e3dfd4] dark:border-[#2e2d28]"
      : "text-[#5c5852] dark:text-[#a8a298] hover:text-[#181715] dark:hover:text-[#f3f1ea] border border-transparent"
  }`;

const copyButtonMetaByTab: Record<
  CodeTabId,
  { testId: string; cta: string; label: string }
> = {
  embed: {
    testId: "copy-embed-snippet",
    cta: "cta_widget_copy_embed",
    label: "Copy HTML",
  },
  bot: {
    testId: "copy-bot-snippet",
    cta: "cta_widget_copy_bot",
    label: "Copy Node.js",
  },
  openclaw: {
    testId: "copy-openclaw-snippet",
    cta: "cta_widget_copy_openclaw",
    label: "Copy OpenClaw",
  },
};

const renderCodeTabPanel = (tab: CodeTabId) => {
  if (tab === "embed") {
    return html`
      <div
        id="widget-tabpanel-embed"
        role="tabpanel"
        aria-labelledby="widget-tab-embed"
      >
        <pre
          data-testid="widget-embed-code"
          class="${codeBodyClass}"
        ><code>${buildWidgetEmbedSnippet(builderState.config)}</code></pre>
        <div
          class="px-4 py-2 border-t border-[#e3dfd4] dark:border-[#292824] bg-[#f6f4ee] dark:bg-[#161513] text-xs text-[#5c5852] dark:text-[#a8a298]"
        >
          Paste before <code class="font-mono">&lt;/body&gt;</code>.
        </div>
      </div>
    `;
  }
  if (tab === "bot") {
    return html`
      <div
        id="widget-tabpanel-bot"
        role="tabpanel"
        aria-labelledby="widget-tab-bot"
      >
        <pre
          data-testid="widget-node-code"
          class="${codeBodyClass}"
        ><code>${buildNodeAgentSnippet()}</code></pre>
        <div
          class="px-4 py-2.5 border-t border-[#e3dfd4] dark:border-[#292824] bg-[#f6f4ee] dark:bg-[#161513] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5c5852] dark:text-[#a8a298]"
        >
          <span>
            Keep incoming chats on (don't call
            <code class="font-mono text-[11px]"
            >setIncomingConversationsDisabled({ disabled: true })</code>).
          </span>
          <span class="shrink-0 flex items-center gap-2">
            <a
              href="${websiteWidgetBotExampleUrl}"
              target="_blank"
              rel="noopener noreferrer"
              class="font-mono text-[11px] font-medium text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
            >website-widget-bot.mjs</a>
            <span aria-hidden="true">·</span>
            <a
              href="${roomAgentBotExampleUrl}"
              target="_blank"
              rel="noopener noreferrer"
              class="font-mono text-[11px] font-medium text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
            >room-agent-bot.mjs</a>
          </span>
        </div>
      </div>
    `;
  }
  return html`
    <div
      id="widget-tabpanel-openclaw"
      role="tabpanel"
      aria-labelledby="widget-tab-openclaw"
    >
      <pre
        data-testid="widget-openclaw-code"
        class="${codeBodyClass}"
      ><code>${buildOpenClawSnippet(
        builderState.config.buttonText,
      )}</code></pre>
      <div
        class="px-4 py-2.5 border-t border-[#e3dfd4] dark:border-[#292824] bg-[#f6f4ee] dark:bg-[#161513] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5c5852] dark:text-[#a8a298]"
      >
        <span>
          Official channel plugin — zero signup, no public webhook server, local
          <code class="font-mono text-[11px]">0600</code> keypair.
        </span>
        <span class="shrink-0 flex items-center gap-2">
          <a
            href="${openClawClawHubUrl}"
            target="_blank"
            rel="noopener noreferrer"
            class="font-mono text-[11px] font-medium text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
          >ClawHub</a>
          <span aria-hidden="true">·</span>
          <a
            href="${openClawPluginSourceUrl}"
            target="_blank"
            rel="noopener noreferrer"
            class="font-mono text-[11px] font-medium text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
          >MIT source</a>
        </span>
      </div>
    </div>
  `;
};

const tabbedCodePanel = () => {
  const { activeTab } = builderState;
  const copied = builderState.copiedTarget === activeTab;
  const copyMeta = copyButtonMetaByTab[activeTab];

  return html`
    <div class="${panelClass} overflow-hidden flex flex-col">
      <div
        class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#f2efe8] dark:bg-[#1c1b18] border-b border-[#e3dfd4] dark:border-[#292824]"
      >
        <div
          role="tablist"
          aria-label="Integration snippet"
          @keydown="${onCodeTabKeyDown}"
          class="inline-flex flex-wrap items-center gap-1"
        >
          <button
            id="widget-tab-embed"
            type="button"
            role="tab"
            aria-selected="${activeTab === "embed" ? "true" : "false"}"
            aria-controls="widget-tabpanel-embed"
            @click="${onSelectCodeTab("embed")}"
            class="${codeTabButtonClass(activeTab === "embed")}"
          >
            1. Embed (&lt;script&gt;)
          </button>
          <button
            id="widget-tab-bot"
            type="button"
            role="tab"
            aria-selected="${activeTab === "bot" ? "true" : "false"}"
            aria-controls="widget-tabpanel-bot"
            @click="${onSelectCodeTab("bot")}"
            class="${codeTabButtonClass(activeTab === "bot")}"
          >
            2. Node.js agent
          </button>
          <button
            id="widget-tab-openclaw"
            type="button"
            role="tab"
            aria-selected="${activeTab === "openclaw" ? "true" : "false"}"
            aria-controls="widget-tabpanel-openclaw"
            @click="${onSelectCodeTab("openclaw")}"
            class="${codeTabButtonClass(activeTab === "openclaw")}"
          >
            OpenClaw plugin
          </button>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="copy-demo-link"
            data-track-cta="cta_widget_copy_demo_link"
            ?disabled="${currentDemoLink() === null}"
            title="${currentDemoLink() === null
              ? "Paste an agent public key to create a shareable live demo link"
              : "Copy a hosted live widget demo URL for this agent"}"
            @click="${onCopyDemoLink}"
            class="${buttonClass(
              "outline",
              "sm",
              "shrink-0 disabled:opacity-45 disabled:cursor-not-allowed",
            )}"
          >
            ${builderState.copiedTarget === "demo-link"
              ? "Link copied!"
              : "Copy live demo link"}
          </button>
          <button
            type="button"
            data-testid="${copyMeta.testId}"
            data-track-cta="${copyMeta.cta}"
            @click="${onCopySnippet(activeTab)}"
            class="${buttonClass("default", "sm", "shrink-0")}"
          >
            ${copied ? "Copied!" : copyMeta.label}
          </button>
        </div>
      </div>

      ${renderCodeTabPanel(activeTab)}
    </div>
  `;
};

const setupSection = () =>
  html`
    <section
      id="${setupSectionId}"
      aria-label="Interactive widget setup"
      class="scroll-mt-20 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      <div class="lg:col-span-5">
        ${builderControlsPanel()}
      </div>
      <div class="lg:col-span-7">
        ${tabbedCodePanel()}
      </div>
    </section>
  `;

const specStripSection = () =>
  html`
    <section
      aria-label="Widget capabilities"
      class="border-y border-[#e5e1d8] dark:border-[#24231f] py-5"
    >
      <div
        class="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#e5e1d8] dark:divide-[#24231f]"
      >
        ${map(renderSpecItem)(specItems)}
      </div>
    </section>
  `;

const faqSection = () =>
  html`
    <section aria-label="Widget FAQ" class="space-y-3">
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <h2
          class="ab-editorial text-2xl sm:text-3xl font-medium tracking-tight text-[#181715] dark:text-[#f3f1ea]"
        >
          FAQ
        </h2>
        <div class="flex items-center gap-4 text-xs sm:text-sm font-medium">
          <a
            href="${chatPath}?newRoom=1"
            class="text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
          >
            Create a room
          </a>
          <span aria-hidden="true" class="text-[#c8c3b8] dark:text-[#3a3832]"
          >·</span>
          <a
            href="${comparePath}"
            class="text-[#2d4a6e] dark:text-[#7da2cf] hover:underline underline-offset-4"
          >
            Compare
          </a>
        </div>
      </div>

      <div
        data-testid="widget-faq-accordion"
        class="divide-y divide-[#e5e1d8] dark:divide-[#24231f] border-y border-[#e5e1d8] dark:border-[#24231f]"
      >
        ${map(renderFaqItem)(widgetFaqs)}
      </div>
    </section>
  `;

const widgetBuilderTemplate = (): TemplateResult =>
  html`
    <div
      class="max-w-6xl mx-auto w-full px-5 sm:px-8 flex-1 flex flex-col gap-8 sm:gap-9 pb-10"
    >
      ${heroSection()}
      ${setupSection()}
      ${specStripSection()}
      ${faqSection()}
    </div>
  `;

const mountWidgetBuilder = () => {
  cleanupBuilder();
  builderState.mountEl = document.getElementById(builderMountId);
  const parsed = parseWidgetQueryParams(
    typeof globalThis.location !== "undefined"
      ? globalThis.location.search
      : "",
  );
  if (parsed.hasLiveKey) {
    builderState.config = parsed.config;
    builderState.themeMode = parsed.themeMode;
    rerenderBuilder();
    mountLiveWidget(true);
  } else {
    rerenderBuilder();
  }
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
      class="surface-dots min-h-screen text-[#181715] dark:text-[#f3f1ea] pt-6 sm:pt-8 flex flex-col"
    >
      <div id="${builderMountId}" class="flex-1 flex flex-col"></div>
      ${siteFooter()}
    </main>
  `;
};
