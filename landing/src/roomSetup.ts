import { html, nothing, type TemplateResult } from "lit";
import { buttonClass } from "./components.ts";

export type AgentSetupTab = "mcp" | "sdk";

export type RoomInviteEntry = {
  inviteUrl: string;
  qrDataUrl: string;
  roomTitle: string;
  instructions: string;
};

export type RoomSetupCardProps = {
  mode: "inline" | "modal";
  loading: boolean;
  error: string | null;
  entry: RoomInviteEntry | null;
  agentTab?: AgentSetupTab;
  copiedLink: boolean;
  copiedInstructions: boolean;
  copiedSdkSnippet?: boolean;
  onCopyLink: () => void;
  onCopyInstructions: () => void;
  onCopySdkSnippet?: () => void;
  onSelectAgentTab?: (tab: AgentSetupTab) => void;
  onRetry: () => void;
  onClose: () => void;
};

export type RoomSetupModalProps = Omit<RoomSetupCardProps, "mode">;

const inlineCardClass =
  "anim-rise w-full max-w-3xl mx-auto rounded-3xl border border-[#e7e4dc] dark:border-[#252420] bg-[#faf9f5] dark:bg-[#151513] p-5 sm:p-6 shadow-[0_10px_30px_rgba(24,23,21,0.05)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] text-[#181715] dark:text-[#f3f1ea]";

const modalCardClass =
  "anim-rise w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-3xl border border-[#e7e4dc] dark:border-[#252420] bg-[#faf9f5] dark:bg-[#151513] p-5 sm:p-6 shadow-2xl text-[#181715] dark:text-[#f3f1ea]";

const modalBackdropClass =
  "fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4";

const headerRowClass = "flex items-start justify-between gap-3";
const headerTitleClass =
  "text-base sm:text-lg font-semibold tracking-tight text-[#181715] dark:text-[#f3f1ea]";
const headerSubtitleClass =
  "text-xs text-[#66625b] dark:text-[#9c968c] mt-0.5 flex items-center gap-1.5";
const closeButtonClass =
  "w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[#66625b] dark:text-[#9c968c] hover:bg-black/6 dark:hover:bg-white/10 hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors cursor-pointer";

const panelsGridClass = "grid grid-cols-1 md:grid-cols-2 gap-4 mt-4";
const phonePanelClass =
  "rounded-2xl border border-[#e7e4dc] dark:border-[#262521] bg-white dark:bg-[#1c1b18] p-4 sm:p-5 flex flex-col items-center text-center gap-3.5 min-w-0";
const agentPanelClass =
  "rounded-2xl border border-[#e7e4dc] dark:border-[#262521] bg-white dark:bg-[#1c1b18] p-4 sm:p-5 flex flex-col gap-3.5 min-w-0";
const agentPanelHeaderClass =
  "flex flex-wrap items-center justify-between gap-2";
const tabListClass =
  "inline-flex items-center rounded-full border border-[#e7e4dc] dark:border-[#2a2924] bg-[#faf9f5] dark:bg-[#151513] p-0.5";
const tabBaseClass =
  "rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer";
const activeTabClass =
  `${tabBaseClass} bg-[#181715] text-[#faf9f5] dark:bg-[#f3f1ea] dark:text-[#181715]`;
const inactiveTabClass =
  `${tabBaseClass} text-[#66625b] dark:text-[#9c968c] hover:text-[#181715] dark:hover:text-[#f3f1ea]`;
const panelTitleClass =
  "text-sm font-semibold text-[#181715] dark:text-[#f3f1ea]";
const panelCaptionClass =
  "text-xs leading-relaxed text-[#66625b] dark:text-[#9c968c]";
const inlineCodeClass =
  "font-mono px-1.5 py-0.5 rounded bg-[#f2efe8] dark:bg-[#24231f] text-[#181715] dark:text-[#f3f1ea]";
const qrWrapClass = "p-3 bg-white rounded-2xl border border-[#e7e4dc]";
const qrImageClass = "w-44 h-44 block rounded-lg";
const instructionsBoxClass =
  "w-full flex-1 min-h-[144px] max-h-[210px] overflow-y-auto rounded-xl border border-[#e7e4dc] dark:border-[#2a2924] bg-[#faf9f5] dark:bg-[#151513] p-3 font-mono text-xs leading-relaxed text-[#181715] dark:text-[#e7e5df] whitespace-pre-wrap break-all select-all text-left";

const loadingBoxClass =
  "mt-4 py-12 flex flex-col items-center justify-center gap-3 text-xs text-[#66625b] dark:text-[#9c968c]";
const errorBoxClass =
  "mt-4 rounded-2xl border border-[#e7e4dc] dark:border-[#262521] bg-white dark:bg-[#1c1b18] p-5 flex flex-col items-center text-center gap-3";

const lockIconSvg = html`
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
`;

const loadingSpinnerSvg = html`
  <div
    class="w-6 h-6 rounded-full border-2 border-[#d6d2c7] dark:border-[#34322d] border-t-[#181715] dark:border-t-[#f3f1ea] animate-spin"
    role="status"
    aria-label="Loading"
  ></div>
`;

const stopPropagation = (e: Event) => e.stopPropagation();

const tabButtonClass = (active: boolean) =>
  active ? activeTabClass : inactiveTabClass;

const selectTabHandler = (
  tab: AgentSetupTab,
  onSelect?: (tab: AgentSetupTab) => void,
) =>
() => onSelect?.(tab);

export const buildNodeSdkRoomSnippet = ({
  inviteUrl,
  roomTitle,
}: {
  inviteUrl: string;
  roomTitle?: string;
}): string => {
  const nameHint = roomTitle?.trim()
    ? `${roomTitle.trim()} Agent`
    : "Room Agent";
  return [
    "// npm install alice-and-bot",
    'import { readFile, writeFile } from "node:fs/promises";',
    "import {",
    "  createIdentity,",
    "  joinRoomWithInvite,",
    "  listen,",
    "  setIncomingConversationsDisabled,",
    '} from "alice-and-bot";',
    "",
    'const credsFile = "./agent-credentials.json";',
    'const credentials = await readFile(credsFile, "utf8")',
    "  .then(JSON.parse)",
    "  .catch(async () => {",
    `    const created = await createIdentity(${
      JSON.stringify(nameHint)
    }, undefined, "agent");`,
    "    await writeFile(credsFile, JSON.stringify(created, null, 2), { mode: 0o600 });",
    "    return created;",
    "  });",
    "",
    "await setIncomingConversationsDisabled({ disabled: true, credentials });",
    "const joined = await joinRoomWithInvite({",
    `  invite: ${JSON.stringify(inviteUrl)},`,
    "  credentials,",
    "});",
    "if (!joined.success) throw new Error(joined.error);",
    "",
    "await listen({",
    "  credentials,",
    "  onMessage: async ({ conversationId, message, reply }) => {",
    '    if (conversationId !== joined.conversationId || message.type !== "text") return;',
    "    await reply(`Got it: ${message.text}`);",
    "  },",
    "});",
  ].join("\n");
};

export const shouldAutoShowRoomSetup = ({
  conversation,
  dismissedConversationIds,
  modalOpen,
}: {
  conversation:
    | { id: string; participants: readonly { publicSignKey: string }[] }
    | null
    | undefined;
  dismissedConversationIds: ReadonlySet<string>;
  modalOpen: boolean;
}): boolean =>
  Boolean(
    conversation &&
      !modalOpen &&
      conversation.participants.length <= 1 &&
      !dismissedConversationIds.has(conversation.id),
  );

const agentPanelBody = ({
  entry,
  agentTab,
  copiedInstructions,
  copiedSdkSnippet,
  onCopyInstructions,
  onCopySdkSnippet,
}: {
  entry: RoomInviteEntry;
  agentTab: AgentSetupTab;
  copiedInstructions: boolean;
  copiedSdkSnippet: boolean;
  onCopyInstructions: () => void;
  onCopySdkSnippet?: () => void;
}): TemplateResult =>
  agentTab === "sdk"
    ? html`
      <p class="${panelCaptionClass}">
        Run <code class="${inlineCodeClass}">npm install alice-and-bot</code>,
        save as <code class="${inlineCodeClass}">bot.mjs</code>, and run with
        Node.js
      </p>
      <pre
        data-testid="room-sdk-snippet"
        class="${instructionsBoxClass}"
      >${buildNodeSdkRoomSnippet({
        inviteUrl: entry.inviteUrl,
        roomTitle: entry.roomTitle,
      })}</pre>
      <button
        type="button"
        data-testid="copy-sdk-snippet-button"
        class="${buttonClass("default", "default", "w-full mt-auto")}"
        @click="${onCopySdkSnippet ?? onCopyInstructions}"
      >
        ${copiedSdkSnippet ? "Copied Node.js Snippet!" : "Copy Node.js Snippet"}
      </button>
    `
    : html`
      <p class="${panelCaptionClass}">
        Paste into any MCP-compatible agent to join this room
      </p>
      <pre
        data-testid="room-agent-instructions"
        class="${instructionsBoxClass}"
      >${entry.instructions}</pre>
      <button
        type="button"
        data-testid="copy-agent-instructions-button"
        class="${buttonClass("default", "default", "w-full mt-auto")}"
        @click="${onCopyInstructions}"
      >
        ${copiedInstructions
          ? "Copied Agent Instructions!"
          : "Copy Agent Instructions"}
      </button>
    `;

const roomSetupPanels = ({
  entry,
  agentTab = "mcp",
  copiedLink,
  copiedInstructions,
  copiedSdkSnippet = false,
  onCopyLink,
  onCopyInstructions,
  onCopySdkSnippet,
  onSelectAgentTab,
}:
  & Pick<
    RoomSetupCardProps,
    | "agentTab"
    | "copiedLink"
    | "copiedInstructions"
    | "copiedSdkSnippet"
    | "onCopyLink"
    | "onCopyInstructions"
    | "onCopySdkSnippet"
    | "onSelectAgentTab"
  >
  & { entry: RoomInviteEntry }): TemplateResult =>
  html`
    <div class="${panelsGridClass}">
      <div data-testid="room-setup-phone-panel" class="${phonePanelClass}">
        <div class="${panelTitleClass}">Your Phone / Invite People</div>
        <div class="${qrWrapClass}">
          <img
            data-testid="room-setup-qr"
            src="${entry.qrDataUrl}"
            alt="Encrypted room invite QR code"
            class="${qrImageClass}"
          />
        </div>
        <p class="${panelCaptionClass} max-w-[260px]">
          Scan with your phone or share the link to invite anyone — works in any
          browser
        </p>
        <button
          type="button"
          data-testid="copy-room-link-button"
          class="${buttonClass("secondary", "default", "w-full mt-auto")}"
          @click="${onCopyLink}"
        >
          ${copiedLink ? "Copied Room Link!" : "Copy Room Link"}
        </button>
      </div>

      <div data-testid="room-setup-agent-panel" class="${agentPanelClass}">
        <div class="${agentPanelHeaderClass}">
          <div class="${panelTitleClass}">Add Any Agent</div>
          <div
            role="tablist"
            aria-label="Agent connection method"
            class="${tabListClass}"
          >
            <button
              type="button"
              role="tab"
              data-testid="room-agent-tab-mcp"
              aria-selected="${agentTab === "mcp" ? "true" : "false"}"
              class="${tabButtonClass(agentTab === "mcp")}"
              @click="${selectTabHandler("mcp", onSelectAgentTab)}"
            >
              MCP Agent
            </button>
            <button
              type="button"
              role="tab"
              data-testid="room-agent-tab-sdk"
              aria-selected="${agentTab === "sdk" ? "true" : "false"}"
              class="${tabButtonClass(agentTab === "sdk")}"
              @click="${selectTabHandler("sdk", onSelectAgentTab)}"
            >
              Node.js SDK
            </button>
          </div>
        </div>
        ${agentPanelBody({
          entry,
          agentTab,
          copiedInstructions,
          copiedSdkSnippet,
          onCopyInstructions,
          onCopySdkSnippet,
        })}
      </div>
    </div>
  `;

export const roomSetupCard = (props: RoomSetupCardProps): TemplateResult =>
  html`
    <div
      data-testid="room-setup-card"
      class="${props.mode === "modal" ? modalCardClass : inlineCardClass}"
    >
      <div class="${headerRowClass}">
        <div class="min-w-0">
          <h3 class="${headerTitleClass}">
            Room ready — connect your phone &amp; agents
          </h3>
          <div class="${headerSubtitleClass}">
            ${lockIconSvg}
            <span>End-to-end encrypted · key stays in link</span>
          </div>
        </div>
        <button
          type="button"
          data-testid="room-setup-close-button"
          class="${closeButtonClass}"
          aria-label="Close room setup"
          title="Close"
          @click="${props.onClose}"
        >
          ✕
        </button>
      </div>
      ${props.entry
        ? roomSetupPanels({
          entry: props.entry,
          agentTab: props.agentTab,
          copiedLink: props.copiedLink,
          copiedInstructions: props.copiedInstructions,
          copiedSdkSnippet: props.copiedSdkSnippet,
          onCopyLink: props.onCopyLink,
          onCopyInstructions: props.onCopyInstructions,
          onCopySdkSnippet: props.onCopySdkSnippet,
          onSelectAgentTab: props.onSelectAgentTab,
        })
        : props.error
        ? html`
          <div class="${errorBoxClass}">
            <div class="text-sm text-red-600 dark:text-red-400">
              ${props.error}
            </div>
            <button
              type="button"
              data-testid="room-setup-retry-button"
              class="${buttonClass("secondary", "sm")}"
              @click="${props.onRetry}"
            >
              Try again
            </button>
          </div>
        `
        : props.loading
        ? html`
          <div class="${loadingBoxClass}">
            ${loadingSpinnerSvg}
            <span>Generating encrypted room invite…</span>
          </div>
        `
        : nothing}
    </div>
  `;

export const roomSetupModal = (props: RoomSetupModalProps): TemplateResult =>
  html`
    <div
      data-testid="room-setup-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Room setup and invites"
      class="${modalBackdropClass}"
      @click="${props.onClose}"
    >
      <div class="w-full max-w-3xl" @click="${stopPropagation}">
        ${roomSetupCard({ ...props, mode: "modal" })}
      </div>
    </div>
  `;
