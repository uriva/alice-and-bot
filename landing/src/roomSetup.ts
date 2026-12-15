import { html, nothing, type TemplateResult } from "lit";
import { buttonClass } from "./components.ts";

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
  copiedLink: boolean;
  copiedInstructions: boolean;
  onCopyLink: () => void;
  onCopyInstructions: () => void;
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
const panelTitleClass =
  "text-sm font-semibold text-[#181715] dark:text-[#f3f1ea]";
const panelCaptionClass =
  "text-xs leading-relaxed text-[#66625b] dark:text-[#9c968c]";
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

const roomSetupPanels = ({
  entry,
  copiedLink,
  copiedInstructions,
  onCopyLink,
  onCopyInstructions,
}:
  & Pick<
    RoomSetupCardProps,
    | "copiedLink"
    | "copiedInstructions"
    | "onCopyLink"
    | "onCopyInstructions"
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
        <div class="${panelTitleClass}">Add Any Agent</div>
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
          copiedLink: props.copiedLink,
          copiedInstructions: props.copiedInstructions,
          onCopyLink: props.onCopyLink,
          onCopyInstructions: props.onCopyInstructions,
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
