import { html, LitElement, nothing, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { empty, map, nonempty } from "@uri/gamla";
import type { Attachment } from "../../protocol/src/clientApi.ts";
import { maxTextLength } from "../../protocol/src/attachmentLimits.ts";
import { findUnreadDividerInfo } from "../core/unread-state.ts";
import {
  avatarColor,
  centerFillStyle,
  chatContainerStyle,
  contentMaxWidthStyle,
  defaultInputBackground,
  defaultPrimary,
  emptyHeadingStyle,
  emptySuggestionsWrapStyle,
  inputBorderColor,
  inputFocusBorderColor,
  inputPlaceholderColor,
  inputSurfaceIsLight,
  inputTextColor,
  isLightColor,
  loadingStyle,
  messageListHorizontalPadding,
  quoteBarColor,
  suggestedGridStyle,
  suggestedMessageButtonStyle,
  titleStyle,
  typingAccentColor,
  typingHaloColor,
  typingTextColor,
} from "./design.ts";
import {
  faArrowLeft,
  faBell,
  faBellSlash,
  faCamera,
  faChevronDown,
  faEllipsisV,
  faFile,
  faImage,
  faMapMarkerAlt,
  faMicrophone,
  faMicrophoneSlash,
  faPaperclip,
  faPaperPlane,
  faPen,
  faReply,
  faStop,
  faTimes,
} from "./icons.ts";
import { ChatMessage } from "./chat-message.ts";
import "./chat-typing-indicator.ts";
import "./chat-avatar.ts";
import { textDirection } from "./markdown.ts";
import { createOverscrollStretchController } from "./overscroll-stretch.ts";
import { isTouchOnlyDevice } from "../core/responsive.ts";
import { compactPublicKey } from "../core/subscriptions.ts";
import {
  convertCompletedShortcodeAtCursor,
  type EmojiEntry,
  getEmojiAutocompleteState,
  insertEmoji,
  parseReactionCommand,
  quickReactionEmojis,
  type ReactionMode,
  replaceEmojiShortcodes,
  searchEmojis,
} from "./emoji.ts";
import {
  findLastEditableMessageId,
  findLatestMessage,
  isGlobalChord,
  isTextInputTarget,
  stepSelectedMessageId,
} from "./shortcuts.ts";
import type {
  AbstracChatMessage,
  ActiveProgress,
  ActiveSpinner,
  ActiveStream,
  CustomColors,
  ReplyQuote,
  SuggestedMessage,
  TimelineEntry,
} from "./types.ts";
import {
  applyOptimisticEdits,
  applyOptimisticReactions,
  createLocalAttachment,
  enqueueOptimisticEdit,
  enqueueOptimisticReaction,
  type PendingOptimisticEdit,
  type PendingOptimisticReaction,
  pruneOptimisticEdits,
  pruneOptimisticReactions,
  rollbackOptimisticEditForMessage,
  rollbackOptimisticReactionForTarget,
  settleOptimisticEdit,
  settleOptimisticReaction,
} from "./optimistic.ts";
import {
  buildTimeline,
  charCountThreshold,
  computeIncomingScrollTarget,
  computeTextareaResize,
  copyToClipboard,
  createPendingOptimisticMessage,
  createTxtFileFromText,
  estimateSerializedLength,
  eventOutside,
  filterParticipants,
  findCompletedSpinners,
  findFirstAppendedIncomingId,
  findNewIncomingMessages,
  formatDuration,
  formatFileSize,
  getActiveSpinnerIds,
  getAutocompleteState,
  insertMention,
  isNearBottom,
  isProgrammaticScrollEvent,
  isStale,
  lastMessageIdByTimestamp,
  maxTextareaHeight,
  mergeOptimisticMessages,
  messageMetadataOverhead,
  minTextareaHeight,
  type OversizedTextOffer,
  type PendingOptimisticMessage,
  playNotificationSound,
  pruneOptimisticMessages,
  recordingExtension,
  recordingMimeType,
  resolveOversizedTextOffer,
  resolveSuggestedMessage,
  sendingStatusText,
  shouldApplyInitialInput,
  shouldAutoFocusInput,
  shouldShowScrollDownButton,
  showAuthorName,
  truncateTextToFit,
} from "./utils.ts";

const indicatorColor = (isDark: boolean, color?: string, stale?: boolean) =>
  stale
    ? (isDark ? "#f87171" : "#b91c1c")
    : (color ?? (isDark ? "#cbd5e1" : "#475569"));

const indicatorTextStyle = (
  isDark: boolean,
  color?: string,
  stale?: boolean,
  isRtl?: boolean,
) =>
  `padding:${isRtl ? "6px 44px 6px 12px" : "6px 12px 6px 44px"};color:${
    indicatorColor(isDark, color, stale)
  };font-size:14px;text-align:start;max-width:100%;min-width:0;box-sizing:border-box;overflow-wrap:anywhere;word-break:break-word`;

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const linearBarTrackStyle = (
  isDark: boolean,
  color?: string,
  stale?: boolean,
  isRtl?: boolean,
) =>
  `width:200px;max-width:100%;box-sizing:border-box;height:8px;border:1px solid ${
    indicatorColor(isDark, color, stale)
  };border-radius:4px;margin-top:4px;overflow:hidden;${
    isRtl
      ? "margin-left:auto;margin-right:0"
      : "margin-left:0;margin-right:auto"
  }`;

const linearBarFillStyle = (
  percentage: number,
  isDark: boolean,
  color?: string,
  stale?: boolean,
) =>
  `height:100%;background-color:${
    indicatorColor(isDark, color, stale)
  };border-radius:4px;width:${
    Math.min(100, Math.max(0, percentage * 100))
  }%;transition:width 0.3s ease`;

const indeterminateBarStyle = (isDark: boolean, color?: string) =>
  `height:100%;width:60px;background-color:${
    indicatorColor(isDark, color)
  };border-radius:4px;animation:indeterminate 1.2s linear infinite`;

const renderSpinnerIndicator = (
  spinner: ActiveSpinner,
  isDark: boolean,
  hideNames?: boolean,
  isGroupChat?: boolean,
  color?: string,
) => {
  if (!spinner.text?.trim()) return nothing;
  const stale = spinner.active && isStale(spinner.timestamp);
  const active = spinner.active && !stale;
  const direction = textDirection(spinner.text);
  const isRtl = direction === "rtl";
  return html`
    <div
      data-testid="spinner-indicator"
      dir="${direction}"
      style="${indicatorTextStyle(isDark, color, stale, isRtl)}"
    >
      <span>${showAuthorName(hideNames, isGroupChat)
        ? html`<b dir="auto">${spinner.authorName}: </b>`
        : nothing}<span data-testid="spinner-text" dir="${direction}">${spinner
        .text}</span>${stale ? " (failed)" : nothing}</span>
      ${active
        ? html`
          <div style="${linearBarTrackStyle(
            isDark,
            color,
            stale,
            isRtl,
          )}">
            <div style="${indeterminateBarStyle(
              isDark,
              color,
            )}"></div>
          </div>
        `
        : html`
          <div style="${linearBarTrackStyle(
            isDark,
            color,
            stale,
            isRtl,
          )}">
            <div style="${linearBarFillStyle(
              1,
              isDark,
              color,
              stale,
            )}"></div>
          </div>
        `}
    </div>
  `;
};

const renderProgressIndicator = (
  progress: ActiveProgress,
  isDark: boolean,
  hideNames?: boolean,
  isGroupChat?: boolean,
  color?: string,
) => {
  if (!progress.text?.trim()) return nothing;
  const stale = progress.percentage < 1 && isStale(progress.timestamp);
  const direction = textDirection(progress.text);
  const isRtl = direction === "rtl";
  return html`
    <div
      data-testid="progress-indicator"
      dir="${direction}"
      style="${indicatorTextStyle(isDark, color, stale, isRtl)}"
    >
      <span>${showAuthorName(hideNames, isGroupChat)
        ? html`<b dir="auto">${progress.authorName}: </b>`
        : nothing}<span dir="${direction}">${progress.text}</span> (${Math
        .round(
          progress.percentage * 100,
        )}%)${stale ? " (failed)" : nothing}</span>
      <div style="${linearBarTrackStyle(
        isDark,
        color,
        stale,
        isRtl,
      )}">
        <div style="${linearBarFillStyle(
          progress.percentage,
          isDark,
          color,
          stale,
        )}"></div>
      </div>
    </div>
  `;
};

const typingSlotPaddingPx = 28;

const typingOverlayWrapperStyle = (hasTopBar: boolean) =>
  `position:absolute;left:0;right:0;bottom:${
    hasTopBar ? "100%" : "calc(100% - 2px)"
  };pointer-events:none;z-index:1`;

const typingOverlayInnerStyle = (hasTopBar: boolean, custom?: CustomColors) =>
  `display:flex;align-items:center;min-width:0;padding:0 ${
    isTransparentInput(custom) ? "12px" : "18px"
  } ${hasTopBar ? "4px" : "0"};${
    custom?.inputMaxWidth
      ? `max-width:${custom.inputMaxWidth};margin:0 auto;width:100%;box-sizing:border-box`
      : contentMaxWidthStyle(custom)
  }`;

const renderTypingIndicatorOverlay = (
  typingUsers: string[],
  isDark: boolean,
  hasTopBar: boolean,
  custom?: CustomColors,
) =>
  empty(typingUsers) ? nothing : html`
    <div
      data-testid="typing-indicator-overlay"
      style="${typingOverlayWrapperStyle(hasTopBar)}"
    >
      <div style="${typingOverlayInnerStyle(hasTopBar, custom)}">
        <chat-typing-indicator
          .names="${typingUsers}"
          .isDark="${isDark}"
          .accentColor="${typingAccentColor(isDark, custom)}"
          .textColor="${typingTextColor(isDark, custom)}"
          .haloColor="${typingHaloColor(isDark, custom)}"
        ></chat-typing-indicator>
      </div>
    </div>
  `;

const lastLitChild = (el: HTMLElement | null): LitElement | null => {
  if (!el) return null;
  if (el.lastElementChild instanceof LitElement) return el.lastElementChild;
  const msgs = el.querySelectorAll("chat-message");
  const last = msgs[msgs.length - 1];
  return last instanceof LitElement ? last : null;
};

const isPointerOnVerticalScrollbar = (
  el: HTMLElement,
  clientX: number,
): boolean => {
  if (el.scrollHeight <= el.clientHeight) return false;
  const rect = el.getBoundingClientRect();
  return clientX >= rect.left + el.clientWidth || clientX <= rect.left;
};

const activeQuickReplyEntryId = (
  timeline: TimelineEntry[],
  isSending: boolean,
): string | null =>
  isSending ? null : timeline.reduce<string | null>(
    (acc, entry) =>
      entry.kind === "message"
        ? entry.msg.id
        : entry.kind === "stream"
        ? entry.stream.elementId
        : acc,
    null,
  );

const spinnerKeyframes =
  `@keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}`;
const indeterminateKeyframes =
  `@keyframes indeterminate{0%{transform:translateX(-100%)}100%{transform:translateX(200px)}}`;
const pulseKeyframes = `@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}`;

const spinnerFadeKeyframes =
  `@keyframes spinnerFadeIn{0%{opacity:0}100%{opacity:1}}`;

const spinnerEl = (isDark: boolean, color?: string) =>
  html`
    <style>
    ${spinnerKeyframes}
    ${spinnerFadeKeyframes}
    </style>
    <div
      data-testid="messages-loading-spinner"
      role="status"
      aria-label="Loading messages"
      style="width:22px;height:22px;border:2px solid ${isDark
        ? "rgba(255,255,255,0.1)"
        : "rgba(24,23,21,0.08)"};border-top:2px solid ${color ?? (isDark
          ? "rgba(255,255,255,0.38)"
          : "rgba(24,23,21,0.32)")};border-radius:50%;animation:spin 0.95s linear infinite,spinnerFadeIn 180ms ease-out 180ms both"
    ></div>
  `;

const messageAreaWrapperStyle =
  "position:relative;display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;overflow:hidden";

const sendingIndicator = (
  label: string,
  primaryColor: string,
  isDark?: boolean,
) =>
  html`
    <div style="display:flex;flex-direction:row-reverse;gap:6px">
      <div
        style="background:${primaryColor};border-radius:16px;padding:10px 14px;display:flex;align-items:center;gap:10px;opacity:0.7"
      >
        <style>
        ${spinnerKeyframes}
        </style>
        <div
          style="width:20px;height:20px;border:3px solid ${isLightColor(
              primaryColor,
              isDark,
            )
            ? "#00000010"
            : "#ffffff1a"};border-top:3px solid ${isLightColor(
              primaryColor,
              isDark,
            )
            ? "#00000040"
            : "#ffffff80"};border-radius:50%;animation:spin 1s linear infinite"
        ></div>
        <span style="color:${isLightColor(primaryColor, isDark)
          ? "#222"
          : "#fff"};font-size:13px">${label}</span>
      </div>
    </div>
    </div>
  `;

const replyBarStyle = (isDark: boolean, custom?: CustomColors) =>
  `display:flex;align-items:center;gap:8px;padding:8px 12px;background:${
    custom?.inputBackground ?? defaultInputBackground(isDark)
  };border-top:1px solid ${inputBorderColor(isDark, custom)}`;

const replyBarQuoteStyle = (isDark: boolean, custom?: CustomColors) =>
  `flex:1;min-width:0;border-left:3px solid ${
    quoteBarColor(isDark, custom)
  };padding:2px 8px;font-size:13px;overflow:hidden`;

const renderReplyBar = (
  reply: { authorName: string; text: string },
  isDark: boolean,
  onClear: () => void,
  custom?: CustomColors,
) => {
  const lightSurface = inputSurfaceIsLight(isDark, custom);
  return html`
    <div data-testid="reply-bar" style="${replyBarStyle(isDark, custom)}">
      <span style="color:${lightSurface
        ? "#6b7280"
        : "#9ca3af"};font-size:16px;display:flex;align-items:center"
      >${faReply}</span>
      <div style="${replyBarQuoteStyle(isDark, custom)}">
        <div
          style="font-weight:600;color:${quoteBarColor(
            isDark,
            custom,
          )};white-space:nowrap;overflow:hidden;text-overflow:ellipsis"
        >
          ${reply.authorName}
        </div>
        <div
          style="color:${lightSurface
            ? "#6b7280"
            : "#9ca3af"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis"
        >
          ${reply.text || "Attachment"}
        </div>
      </div>
      <button
        type="button"
        @click="${onClear}"
        style="background:none;border:none;cursor:pointer;color:${lightSurface
          ? "#6b7280"
          : "#9ca3af"};font-size:18px;padding:4px;line-height:1"
      >
        &times;
      </button>
    </div>
  `;
};

const reactionPreviewKeyStyle = (isDark: boolean, custom?: CustomColors) =>
  `font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;padding:2px 6px;border-radius:6px;flex-shrink:0;background:${
    inputSurfaceIsLight(isDark, custom)
      ? "rgba(24,23,21,0.08)"
      : "rgba(255,255,255,0.1)"
  };color:${inputSurfaceIsLight(isDark, custom) ? "#374151" : "#d1d5db"}`;

const renderReactionPreviewBar = ({
  emoji,
  remove,
  target,
  isDark,
  custom,
}: {
  emoji: string;
  remove: boolean;
  target: { authorName: string; text: string };
  isDark: boolean;
  custom?: CustomColors;
}) => {
  const lightSurface = inputSurfaceIsLight(isDark, custom);
  return html`
    <div
      data-testid="reaction-command-preview"
      style="${replyBarStyle(isDark, custom)}"
    >
      <span style="font-size:18px;line-height:1;flex-shrink:0">${emoji}</span>
      <div style="${replyBarQuoteStyle(isDark, custom)}">
        <div
          style="font-weight:600;color:${quoteBarColor(
            isDark,
            custom,
          )};white-space:nowrap;overflow:hidden;text-overflow:ellipsis"
        >
          ${remove ? "Remove reaction from" : "React to"} ${target.authorName ||
            "previous message"}
        </div>
        <div
          style="color:${lightSurface
            ? "#6b7280"
            : "#9ca3af"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis"
        >
          ${target.text || "Attachment"}
        </div>
      </div>
      <kbd style="${reactionPreviewKeyStyle(isDark, custom)}">Enter</kbd>
    </div>
  `;
};

const oversizedOfferBarStyle = (isDark: boolean, custom?: CustomColors) => {
  const bg = custom?.inputBackground && custom.inputBackground !== "transparent"
    ? custom.inputBackground
    : defaultInputBackground(isDark);
  return `padding:8px 12px;background:${bg};border-top:1px solid ${
    inputBorderColor(isDark, custom)
  }`;
};

const oversizedOfferInnerStyle = (custom?: CustomColors) =>
  `display:flex;align-items:center;gap:10px;flex-wrap:wrap;${
    custom?.inputMaxWidth
      ? `max-width:${custom.inputMaxWidth};margin:0 auto;width:100%;box-sizing:border-box`
      : contentMaxWidthStyle(custom)
  }`;

const oversizedOfferPrimaryBtnStyle = (
  activePrimary: string,
  isDark: boolean,
) =>
  `background:${activePrimary};color:${
    isLightColor(activePrimary, isDark) ? "#222" : "#fff"
  };border:none;border-radius:9999px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;line-height:1.2`;

const oversizedOfferSecondaryBtnStyle = (
  isDark: boolean,
  custom?: CustomColors,
) =>
  `background:transparent;color:${
    inputTextColor(isDark, custom)
  };border:1px solid ${
    inputBorderColor(isDark, custom)
  };border-radius:9999px;padding:5px 10px;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;line-height:1.2`;

const oversizedOfferDismissBtnStyle = (
  isDark: boolean,
  custom?: CustomColors,
) =>
  `background:none;border:none;cursor:pointer;color:${
    inputSurfaceIsLight(isDark, custom) ? "#6b7280" : "#9ca3af"
  };font-size:18px;padding:2px 4px;line-height:1`;

const renderOversizedTextOfferBar = ({
  offer,
  isDark,
  custom,
  isSending,
  onSendAsTxt,
  onAttachAsTxt,
  onCutAndSend,
  onDismiss,
}: {
  offer: OversizedTextOffer;
  isDark: boolean;
  custom?: CustomColors;
  isSending: boolean;
  onSendAsTxt: () => void;
  onAttachAsTxt: () => void;
  onCutAndSend: () => void;
  onDismiss?: () => void;
}) => {
  const lightSurface = inputSurfaceIsLight(isDark, custom);
  const activePrimary = custom?.primary ?? defaultPrimary(isDark);
  const charUnit = offer.removedChars === 1 ? "character" : "characters";
  const removedLabel = `${offer.removedChars.toLocaleString()} ${charUnit}`;
  const heading = offer.confirmingSend
    ? `Message is ${removedLabel} over the limit`
    : "Message exceeds the character limit";
  const subtitle = offer.confirmingSend
    ? (offer.canSendAsTxt
      ? `Send as ${offer.filename} (${
        formatFileSize(offer.byteSize)
      }) to keep everything, or cut the last ${removedLabel}.`
      : `Sending as text will cut the last ${removedLabel}.`)
    : `Convert to ${offer.filename} (${formatFileSize(offer.byteSize)})`;
  return html`
    <div
      data-testid="oversized-text-offer"
      data-confirm="${offer.confirmingSend ? "true" : "false"}"
      style="${oversizedOfferBarStyle(isDark, custom)}"
    >
      <div style="${oversizedOfferInnerStyle(custom)}">
        <span
          style="color:${offer.confirmingSend
            ? (lightSurface ? "#b45309" : "#fbbf24")
            : (lightSurface
              ? "#57534a"
              : "#b5afa5")};font-size:16px;display:flex;align-items:center;flex-shrink:0"
        >${faFile}</span>
        <div style="flex:1;min-width:160px;overflow:hidden">
          <div
            style="font-size:13px;font-weight:600;color:${inputTextColor(
              isDark,
              custom,
            )};white-space:${offer.confirmingSend
              ? "normal"
              : "nowrap"};overflow:hidden;text-overflow:ellipsis"
          >
            ${heading}
          </div>
          <div
            style="font-size:12px;color:${lightSurface
              ? "#6b7280"
              : "#9ca3af"};white-space:${offer.confirmingSend
              ? "normal"
              : "nowrap"};overflow:hidden;text-overflow:ellipsis"
          >
            ${subtitle}
          </div>
        </div>
        <div
          style="display:flex;align-items:center;gap:6px;flex-shrink:0;flex-wrap:wrap">
          ${offer.canSendAsTxt
            ? html`
              <button
                type="button"
                data-testid="send-as-txt-button"
                ?disabled="${isSending}"
                @click="${onSendAsTxt}"
                style="${oversizedOfferPrimaryBtnStyle(activePrimary, isDark)}"
              >
                Send as .txt
              </button>
              <button
                type="button"
                data-testid="attach-as-txt-button"
                title="Attach as .txt file"
                @click="${onAttachAsTxt}"
                style="${oversizedOfferSecondaryBtnStyle(isDark, custom)}"
              >
                Attach
              </button>
            `
            : nothing} ${offer.confirmingSend
            ? html`
              <button
                type="button"
                data-testid="cut-and-send-button"
                ?disabled="${isSending}"
                @click="${onCutAndSend}"
                style="${offer.canSendAsTxt
                  ? oversizedOfferSecondaryBtnStyle(isDark, custom)
                  : oversizedOfferPrimaryBtnStyle(activePrimary, isDark)}"
              >
                Cut &amp; send
              </button>
            `
            : nothing} ${onDismiss
            ? html`
              <button
                type="button"
                data-testid="dismiss-txt-offer-button"
                aria-label="Dismiss"
                title="Dismiss"
                @click="${onDismiss}"
                style="${oversizedOfferDismissBtnStyle(isDark, custom)}"
              >
                &times;
              </button>
            `
            : nothing}
        </div>
      </div>
    </div>
  `;
};

const headerButtonStyle =
  "background:transparent;border:none;cursor:pointer;color:inherit;display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;padding:0;font-size:16px;line-height:1;flex-shrink:0";

const headerInviteButtonStyle = (headerIsLight: boolean) =>
  `display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;border:1px solid ${
    headerIsLight ? "rgba(24,23,21,0.16)" : "rgba(255,255,255,0.18)"
  };background:${
    headerIsLight ? "rgba(24,23,21,0.04)" : "rgba(255,255,255,0.08)"
  };color:inherit;cursor:pointer;font-size:12px;font-weight:600;line-height:1.2;white-space:nowrap;flex-shrink:0;margin-right:4px;transition:background 0.15s,border-color 0.15s`;

const headerInviteIconSvg = html`
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.1"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="19" y1="8" x2="19" y2="14" />
    <line x1="22" y1="11" x2="16" y2="11" />
  </svg>
`;

const roomBannerSlotStyle =
  "width:100%;display:flex;justify-content:center;padding:8px 0 12px;box-sizing:border-box";

const inlineTitleInputStyle = (headerIsLight: boolean) =>
  `width:100%;max-width:240px;box-sizing:border-box;padding:1px 8px;margin:0;border-radius:6px;border:1px solid ${
    headerIsLight ? "rgba(24,23,21,0.22)" : "rgba(255,255,255,0.22)"
  };background:${
    headerIsLight ? "rgba(24,23,21,0.05)" : "rgba(255,255,255,0.08)"
  };color:inherit;font:inherit;letter-spacing:inherit;text-align:center;outline:none;line-height:1.35`;

const messageContainerStyle = (isDark: boolean, custom?: CustomColors) =>
  `flex-grow:1;display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;overscroll-behavior-y:contain;overflow-anchor:none;min-height:0;scrollbar-color:${
    custom?.scrollbarColor ?? (isDark ? "#2a2a2a #111" : "#cbd5e1 #e2e8f0")
  };scrollbar-width:thin`;

const isTransparentInput = (custom?: CustomColors) =>
  custom?.inputBackground === "transparent";

const sendButtonStyle = (isDark: boolean, custom?: CustomColors) => {
  const transparent = isTransparentInput(custom);
  const width = transparent ? "36px" : "44px";
  const shadow = transparent
    ? "none"
    : isDark
    ? "0 2px 10px rgba(0,0,0,0.42)"
    : "0 2px 8px rgba(24,23,21,0.1)";
  return `width:${width};height:44px;min-width:${width};border-radius:50%;border:none;box-shadow:${shadow};cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:18px;line-height:1;padding:0;transition:background 0.2s,color 0.2s,border-color 0.2s,box-shadow 0.2s,transform 0.15s;flex-shrink:0;background:${
    custom?.inputBackground ?? defaultInputBackground(isDark)
  };color:${inputTextColor(isDark, custom)}`;
};

const attachButtonStyle = (isDark: boolean, custom?: CustomColors) =>
  `background:none;border:none;cursor:pointer;color:${
    inputSurfaceIsLight(isDark, custom) ? "#57534a" : "#b5afa5"
  };width:36px;height:36px;padding:0;border-radius:50%;font-size:18px;line-height:1;display:flex;align-items:center;justify-content:center;transition:color 0.15s,background 0.15s`;

const recordingIndicatorStyle = (isDark: boolean) =>
  `background:${
    isDark ? "#7f1d1d" : "#991b1b"
  };color:#fff;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;font-size:14px`;

const attachMenuStyle = (isDark: boolean) =>
  `position:absolute;bottom:calc(100% + 8px);right:0;background:${
    isDark ? "#1a1a1a" : "#ffffff"
  };border:1px solid ${
    isDark ? "#2a2a2a" : "#e5e7eb"
  };border-radius:8px;box-shadow:0 4px 12px ${
    isDark ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.15)"
  };z-index:200;min-width:140px;overflow:hidden`;

const attachMenuItemStyle = (isDark: boolean) =>
  `display:flex;align-items:center;gap:8px;width:100%;padding:10px 14px;background:transparent;border:none;cursor:pointer;font-size:14px;color:${
    isDark ? "#e5e7eb" : "#1a1a1a"
  };white-space:nowrap`;

const charCountStyle = (isDark: boolean, isOver: boolean) =>
  `text-align:right;font-size:12px;padding:2px 8px;color:${
    isOver ? "#ef4444" : (isDark ? "#9ca3af" : "#6b7280")
  }`;

const autocompleteDropdownStyle = (isDark: boolean, custom?: CustomColors) =>
  `position:absolute;bottom:calc(100% + 8px);left:0;right:0;background:${
    custom?.inputBackground ?? defaultInputBackground(isDark)
  };border:1px solid ${
    inputBorderColor(isDark, custom)
  };border-radius:12px;box-shadow:0 8px 24px ${
    isDark ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.15)"
  };z-index:200;max-height:220px;overflow-y:auto;scrollbar-width:thin;display:flex;flex-direction:column;padding:4px 0`;

const autocompleteItemStyle = (
  isSelected: boolean,
  isDark: boolean,
  custom?: CustomColors,
) =>
  `display:flex;align-items:center;gap:12px;padding:8px 16px;cursor:pointer;background:${
    isSelected
      ? (inputSurfaceIsLight(isDark, custom)
        ? "rgba(0,0,0,0.05)"
        : "rgba(255,255,255,0.08)")
      : "transparent"
  };transition:background 0.1s ease`;

const autocompleteItemNameStyle = (isDark: boolean, custom?: CustomColors) =>
  `font-size:14px;font-weight:500;color:${
    inputSurfaceIsLight(isDark, custom) ? "#1e293b" : "#f3f4f6"
  }`;

const autocompleteItemKeyStyle = (isDark: boolean, custom?: CustomColors) =>
  `font-size:11px;font-family:monospace;color:${
    inputSurfaceIsLight(isDark, custom) ? "#64748b" : "#9ca3af"
  }`;

const autocompleteHeaderStyle = (isDark: boolean, custom?: CustomColors) =>
  `padding:6px 16px;font-size:11px;font-weight:600;color:${
    inputSurfaceIsLight(isDark, custom) ? "#64748b" : "#9ca3af"
  };border-bottom:1px solid ${inputBorderColor(isDark, custom)}`;

const emojiAutocompleteGlyphStyle =
  "font-size:18px;line-height:1;width:24px;text-align:center;flex-shrink:0";

type AutocompleteState =
  | {
    kind: "mention";
    triggerIndex: number;
    filter: string;
    filtered: { publicSignKey: string; name: string; avatar: string }[];
    selectedIndex: number;
  }
  | {
    kind: "emoji";
    triggerIndex: number;
    filter: string;
    reactionMode: ReactionMode | null;
    items: readonly EmojiEntry[];
    selectedIndex: number;
  };

const textareaStyle = (
  isDark: boolean,
  custom?: CustomColors,
  enableAttachments?: boolean,
  height = minTextareaHeight,
  overflow: string = "hidden",
) => {
  const transparent = isTransparentInput(custom);
  const border = transparent
    ? "none"
    : `1px solid ${inputBorderColor(isDark, custom)}`;
  const shadow = transparent
    ? "none"
    : isDark
    ? "0 2px 12px rgba(0,0,0,0.45)"
    : "0 2px 10px rgba(24,23,21,0.1)";
  return `width:100%;box-sizing:border-box;padding:${
    enableAttachments ? "10px 48px 10px 16px" : "10px 16px"
  };border:${border};box-shadow:${shadow};border-radius:22px;background:${
    custom?.inputBackground ?? defaultInputBackground(isDark)
  };color:${
    inputTextColor(isDark, custom)
  };font-size:15px;outline:none;resize:none;box-sizing:border-box;height:${height}px;min-height:${minTextareaHeight}px;margin:0;overflow-y:${overflow};overflow-x:hidden;max-height:${maxTextareaHeight}px;line-height:1.5;transition:background 0.2s,color 0.2s,border-color 0.2s,box-shadow 0.2s;font-family:inherit;letter-spacing:0.1px;scrollbar-color:${
    custom?.scrollbarColor ?? (isDark ? "#2a2824 #141412" : "#d6d2c7 #f6f4ee")
  };scrollbar-width:thin`;
};

const kebabHoverCss =
  `.msg-bubble .msg-kebab{opacity:0;transition:opacity .15s}.msg-bubble:hover .msg-kebab,.msg-kebab[data-open]{opacity:.7}.suggested-message-btn:hover{transform:translateY(-1px);filter:brightness(1.06)}.suggested-message-btn:active{transform:translateY(0)}`;

const isMobileCheck = () =>
  typeof globalThis.matchMedia === "function" &&
  globalThis.matchMedia("(max-width: 768px)").matches;

const voiceCallLabel = (state: string, duration: number) => {
  if (state === "calling") return "Calling...";
  if (state === "ringing") return "Incoming call...";
  if (state === "connecting") return "Connecting...";
  if (state === "active") {
    const dur = duration > 0
      ? ` (${Math.floor(duration / 60)}:${
        (duration % 60).toString().padStart(2, "0")
      })`
      : "";
    return `Voice Call Active${dur}`;
  }
  return "";
};

const unreadDividerRowStyle =
  "display:flex;align-items:center;gap:10px;margin:8px 0 4px;width:100%";

const unreadDividerLineStyle = (isDark: boolean) =>
  `flex:1;height:1px;background:${
    isDark ? "rgba(96,165,250,0.28)" : "rgba(37,99,235,0.24)"
  }`;

const unreadDividerPillStyle = (isDark: boolean) =>
  `font-size:11px;font-weight:700;letter-spacing:0.01em;padding:3px 10px;border-radius:9999px;white-space:nowrap;background:${
    isDark ? "rgba(96,165,250,0.18)" : "rgba(37,99,235,0.10)"
  };color:${isDark ? "#93c5fd" : "#1d4ed8"};border:1px solid ${
    isDark ? "rgba(96,165,250,0.34)" : "rgba(37,99,235,0.24)"
  }`;

const backUnreadBadgeStyle = (isDark: boolean) =>
  `display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;margin-left:-4px;margin-right:4px;border-radius:9999px;border:none;cursor:pointer;font-size:11px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;background:${
    isDark ? "#60a5fa" : "#2563eb"
  };color:${isDark ? "#0d1526" : "#ffffff"};flex-shrink:0`;

const renderUnreadMessagesDivider = (count: number, isDark: boolean) =>
  html`
    <div
      data-testid="unread-messages-divider"
      role="separator"
      aria-label="${count === 1
        ? "1 unread message"
        : `${count} unread messages`}"
      style="${unreadDividerRowStyle}"
    >
      <span style="${unreadDividerLineStyle(isDark)}"></span>
      <span style="${unreadDividerPillStyle(isDark)}">${count === 1
        ? "1 unread message"
        : `${count} unread messages`}</span>
      <span style="${unreadDividerLineStyle(isDark)}"></span>
    </div>
  `;

export class ChatBox extends LitElement {
  static override properties = {
    conversationId: { type: String },
    messages: { attribute: false },
    credentials: { attribute: false },
    _showMenu: { type: Boolean, state: true },
    canLoadMore: { type: Boolean },
    loadMore: { attribute: false },
    userId: { attribute: false },
    onSend: { attribute: false },
    onSendWithAttachments: { attribute: false },
    onBack: { attribute: false },
    onClose: { attribute: false },
    title: {},
    emptyMessage: { attribute: false },
    initialInput: { type: String },
    suggestedMessages: { attribute: false },
    typingUsers: { type: Array },
    onInputActivity: { attribute: false },
    isLoading: { type: Boolean },
    isSyncing: { type: Boolean },
    darkModeOverride: { type: Boolean },
    customColors: { attribute: false },
    onDecryptAttachment: { attribute: false },
    enableAttachments: { type: Boolean },
    enableAudioRecording: { type: Boolean },
    enableVoiceCall: { type: Boolean },
    enableNotificationSound: { type: Boolean },
    notificationsMuted: { type: Boolean },
    onToggleNotificationsMute: { attribute: false },
    onOpenRoomInvite: { attribute: false },
    roomBanner: { attribute: false },
    voiceCallState: {},
    voiceCallDuration: { type: Number },
    voiceCallMuted: { type: Boolean },
    remoteStream: { attribute: false },
    onStartCall: { attribute: false },
    onAcceptCall: { attribute: false },
    onRejectCall: { attribute: false },
    onEndCall: { attribute: false },
    onToggleMute: { attribute: false },
    onEdit: { attribute: false },
    onReact: { attribute: false },
    onAvatarClick: { attribute: false },
    onSendLocation: { attribute: false },
    activeSpinners: { type: Array },
    activeProgress: { type: Array },
    activeStreams: { type: Array },
    isGroupChat: { type: Boolean },
    disableAutoFocus: { type: Boolean },
    isDark: { type: Boolean },
    participants: { type: Array },
    unreadDividerAfterTimestamp: { attribute: false },
    otherUnreadCount: { type: Number },
    _input: { state: true },
    _pendingFiles: { state: true },
    _confirmOversizedSend: { state: true },
    _showAttachMenu: { state: true },
    _isRecording: { state: true },
    _recordingDuration: { state: true },
    _isRecordingLocked: { state: true },
    _swipeOffset: { state: true },
    _optimisticMessages: { state: true },
    _optimisticReactions: { state: true },
    _optimisticEdits: { state: true },
    _isSending: { state: true },
    _sendingType: { state: true },
    _fetchingMore: { state: true },
    _textareaHeight: { state: true },
    _textareaOverflow: { state: true },
    _inputAreaHeight: { state: true },
    _replyingTo: { state: true },
    _autocompleteState: { state: true },
    _selectedMessageId: { state: true },
    _showScrollDownButton: { state: true },
    _isEditingTitle: { state: true },
    _titleDraft: { state: true },
    _isMobile: { state: true },
  };

  declare conversationId: string;
  declare messages: AbstracChatMessage[];
  declare credentials:
    | import("../../protocol/src/clientApi.ts").Credentials
    | null;
  declare _showMenu: boolean;
  declare canLoadMore: boolean;
  declare loadMore: () => void;
  declare userId: string;
  declare onSend: (input: string, replyTo?: string) => void | Promise<unknown>;
  declare onSendWithAttachments:
    | ((
      input: string,
      files: File[],
      audioDuration?: number,
      replyTo?: string,
    ) => Promise<void>)
    | undefined;
  declare onBack: (() => void) | undefined;
  declare onClose: (() => void) | undefined;
  declare title: string;
  declare emptyMessage: string | undefined;
  declare initialInput: string | undefined;
  declare suggestedMessages: SuggestedMessage[] | undefined;
  declare typingUsers: string[];
  declare onInputActivity: (() => void) | undefined;
  declare isLoading: boolean;
  declare isSyncing: boolean;
  declare darkModeOverride: boolean | undefined;
  declare customColors: CustomColors | undefined;
  declare onDecryptAttachment:
    | ((url: string) => Promise<string>)
    | undefined;
  declare enableAttachments: boolean;
  declare enableAudioRecording: boolean;
  declare enableVoiceCall: boolean;
  declare enableNotificationSound: boolean;
  declare notificationsMuted: boolean;
  declare onToggleNotificationsMute: (() => void) | undefined;
  declare onOpenRoomInvite: (() => void) | undefined;
  declare roomBanner: TemplateResult | typeof nothing | undefined;
  declare voiceCallState: string;
  declare voiceCallDuration: number;
  declare voiceCallMuted: boolean;
  declare remoteStream: MediaStream | null | undefined;
  declare onStartCall: (() => void) | undefined;
  declare onAcceptCall: (() => void) | undefined;
  declare onRejectCall: (() => void) | undefined;
  declare onEndCall: (() => void) | undefined;
  declare onToggleMute: (() => void) | undefined;
  declare onEdit:
    | ((messageId: string, newText: string) => void | Promise<unknown>)
    | undefined;
  declare onReact:
    | ((
      messageId: string,
      emoji: string,
      remove?: boolean,
    ) => void | Promise<unknown>)
    | undefined;
  declare onAvatarClick: ((authorId: string) => void) | undefined;
  declare onSendLocation:
    | ((
      lat: number,
      lng: number,
      label?: string,
    ) => void | Promise<unknown>)
    | undefined;
  declare activeSpinners: ActiveSpinner[];
  declare activeProgress: ActiveProgress[];
  declare activeStreams: ActiveStream[];
  declare isGroupChat: boolean;
  declare disableAutoFocus: boolean;
  declare isDark: boolean;
  declare participants: {
    publicSignKey: string;
    name: string;
    avatar: string;
  }[];
  declare unreadDividerAfterTimestamp: number | undefined;
  declare otherUnreadCount: number;

  declare private _input: string;
  declare private _pendingFiles: File[];
  declare private _confirmOversizedSend: boolean;
  declare private _showAttachMenu: boolean;
  declare private _isRecording: boolean;
  declare private _recordingDuration: number;
  declare private _isRecordingLocked: boolean;
  declare private _swipeOffset: { x: number; y: number };
  declare private _optimisticMessages: PendingOptimisticMessage[];
  declare private _optimisticReactions: PendingOptimisticReaction[];
  declare private _optimisticEdits: PendingOptimisticEdit[];
  declare private _isSending: boolean;
  declare private _sendingType: "audio" | "image" | "file" | null;
  declare private _fetchingMore: boolean;
  declare private _textareaHeight: number;
  declare private _textareaOverflow: string;
  declare private _inputAreaHeight: number;
  declare private _replyingTo:
    | { id: string; authorName: string; text: string }
    | null;
  declare private _autocompleteState: AutocompleteState | null;
  declare private _selectedMessageId: string | null;
  declare private _showScrollDownButton: boolean;
  declare private _isEditingTitle: boolean;
  declare private _titleDraft: string;
  declare private _isMobile: boolean;

  constructor() {
    super();
    this.conversationId = "";
    this.credentials = null;
    this._showMenu = false;
    this.messages = [];
    this.canLoadMore = false;
    this.loadMore = () => {};
    this.userId = "";
    this.onSend = () => {};
    this.title = "";
    this.typingUsers = [];
    this.isLoading = false;
    this.isSyncing = false;
    this.enableAttachments = false;
    this.enableAudioRecording = false;
    this.enableVoiceCall = false;
    this.enableNotificationSound = true;
    this.notificationsMuted = false;
    this.voiceCallState = "idle";
    this.voiceCallDuration = 0;
    this.voiceCallMuted = false;
    this.otherUnreadCount = 0;
    this.activeSpinners = [];
    this.activeProgress = [];
    this.activeStreams = [];
    this.isGroupChat = false;
    this.disableAutoFocus = false;
    this.isDark = false;
    this.participants = [];
    this._input = "";
    this._pendingFiles = [];
    this._confirmOversizedSend = false;
    this._showAttachMenu = false;
    this._isRecording = false;
    this._recordingDuration = 0;
    this._isRecordingLocked = false;
    this._swipeOffset = { x: 0, y: 0 };
    this._optimisticMessages = [];
    this._optimisticReactions = [];
    this._optimisticEdits = [];
    this._isSending = false;
    this._sendingType = null;
    this._fetchingMore = false;
    this._textareaHeight = minTextareaHeight;
    this._textareaOverflow = "hidden";
    this._inputAreaHeight = 88;
    this._replyingTo = null;
    this._autocompleteState = null;
    this._selectedMessageId = null;
    this._showScrollDownButton = false;
    this._isEditingTitle = false;
    this._titleDraft = "";
    this._isMobile = false;
  }

  private _messagesContainerEl: HTMLDivElement | null = null;
  private _appliedInitialInput = "";
  private _optimisticSeq = 0;
  private _localAttachmentUrls = new Map<Attachment, string>();
  private _consumedQuickReplyEntryIds = new Set<string>();
  private _contentEl: HTMLDivElement | null = null;
  private _inputEl: HTMLTextAreaElement | null = null;
  private _fileInputEl: HTMLInputElement | null = null;
  private _cameraInputEl: HTMLInputElement | null = null;
  private _imageInputEl: HTMLInputElement | null = null;
  private _attachMenuEl: HTMLDivElement | null = null;
  private _remoteAudioEl: HTMLAudioElement | null = null;
  private _mediaRecorder: MediaRecorder | null = null;
  private _audioChunks: Blob[] = [];
  private _stream: MediaStream | null = null;
  private _recordingInterval: number | null = null;
  private _recordingStartTime = 0;
  private _sessionStart = Date.now();
  private _initialLoad = true;
  private _pendingAudioMessageCount: number | null = null;
  private _touchStart: { x: number; y: number } | null = null;
  private _prevActiveSpinnerIds = new Set<string>();
  private _prevMessageCount = 0;
  private _prevLastMessageId: string | null = null;
  private _pendingEditLastOwn = false;
  private _stuckToBottom = true;
  private _lastProgrammaticScrollTop: number | null = null;
  private _pendingAutoScroll = false;
  private _pendingAnchorMessageId: string | null = null;
  private _preIncomingScrollTop: number | null = null;
  private _anchoredIncomingUnread = false;
  private _autoScrollRafId: number | null = null;
  private _overscroll = createOverscrollStretchController({
    getElement: () => this._messagesContainerEl,
    canOverscroll: () => !this.isLoading && !this._isRecording,
  });
  private _userTouchingMessages = false;
  private _loadingMore = false;
  private _prevScrollHeight = 0;
  private _resizeObserver: ResizeObserver | null = null;
  private _inputResizeObserver: ResizeObserver | null = null;
  private _inputAreaEl: HTMLDivElement | null = null;
  private _attachOutsideHandler: ((e: MouseEvent) => void) | null = null;
  private _mobileMediaQuery: MediaQueryList | null = null;
  private _handleMobileMediaChange = (e: MediaQueryListEvent) => {
    this._isMobile = e.matches;
  };

  public focusInput = (): void => {
    if (
      !shouldAutoFocusInput({
        isMobile: this._isMobile || isMobileCheck(),
        disableAutoFocus: this.disableAutoFocus,
        isTouchDevice: isTouchOnlyDevice(),
      })
    ) {
      return;
    }
    this.updateComplete.then(() => this._inputEl?.focus()).catch(() => {});
  };

  public scrollToBottom = (): void => {
    this._stuckToBottom = true;
    this._userTouchingMessages = false;
    this._showScrollDownButton = false;
    if (this.isLoading || this.isSyncing || this.messages.length === 0) {
      this._initialLoad = true;
    }
    this.updateComplete.then(() => {
      this._scheduleAutoScroll();
    }).catch(() => {});
  };

  override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.style.display = "flex";
    this.style.flexDirection = "column";
    this.style.flexGrow = "1";
    this.style.minHeight = "0";
    this.style.minWidth = "0";
    this.style.maxWidth = "100%";
    this.style.width = "100%";
    this.style.overflow = "hidden";
    this._mobileMediaQuery = typeof globalThis.matchMedia === "function"
      ? globalThis.matchMedia("(max-width: 768px)")
      : null;
    this._isMobile = this._mobileMediaQuery?.matches ?? false;
    this._mobileMediaQuery?.addEventListener?.(
      "change",
      this._handleMobileMediaChange,
    );
    globalThis.addEventListener("keydown", this._globalKeydownHandler);
    globalThis.addEventListener("click", this._outsideClickHandler);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this._mobileMediaQuery?.removeEventListener?.(
      "change",
      this._handleMobileMediaChange,
    );
    this._mobileMediaQuery = null;
    globalThis.removeEventListener("keydown", this._globalKeydownHandler);
    globalThis.removeEventListener("click", this._outsideClickHandler);
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._inputResizeObserver) {
      this._inputResizeObserver.disconnect();
      this._inputResizeObserver = null;
    }
    this._cancelPendingAutoScroll();
    this._overscroll.reset();
    this._removeAttachOutside();
    if (this._recordingInterval) clearInterval(this._recordingInterval);
    this._revokeAllLocalAttachmentUrls();
  }

  private _revokeAttachments(attachments?: readonly Attachment[]) {
    (attachments ?? []).forEach((att) => {
      const url = this._localAttachmentUrls.get(att);
      if (url) {
        URL.revokeObjectURL(url);
        this._localAttachmentUrls.delete(att);
      }
    });
  }

  private _revokeAllLocalAttachmentUrls() {
    this._localAttachmentUrls.forEach((url) => URL.revokeObjectURL(url));
    this._localAttachmentUrls.clear();
  }

  private _clearOptimisticState() {
    this._revokeAllLocalAttachmentUrls();
    if (!empty(this._optimisticMessages)) this._optimisticMessages = [];
    if (!empty(this._optimisticReactions)) this._optimisticReactions = [];
    if (!empty(this._optimisticEdits)) this._optimisticEdits = [];
  }

  private _ownDisplayName(): string {
    return this.participants.find((p) => p.publicSignKey === this.userId)
      ?.name ?? "";
  }

  private _effectiveMessages(): AbstracChatMessage[] {
    const edited = applyOptimisticEdits(this.messages, this._optimisticEdits);
    const reacted = applyOptimisticReactions(
      edited,
      this._optimisticReactions,
      this.userId,
      this._ownDisplayName(),
    );
    return mergeOptimisticMessages(
      reacted,
      this._optimisticMessages,
      this.userId,
    );
  }

  private _messageComponents(): ChatMessage[] {
    return Array.from(this.querySelectorAll("chat-message")).filter(
      (el): el is ChatMessage => el instanceof ChatMessage,
    );
  }

  private _findMessageComponent(messageId: string): ChatMessage | null {
    return this._messageComponents().find((el) => el.msg?.id === messageId) ??
      null;
  }

  private _scrollMessageIntoView(messageId: string) {
    this.updateComplete.then(() => {
      const target = this._findMessageComponent(messageId);
      target?.scrollIntoView({ block: "nearest" });
    }).catch(() => {});
  }

  private _enterMessageSelection() {
    const nextId = stepSelectedMessageId(
      this.messages,
      this._selectedMessageId,
      "prev",
    );
    if (!nextId) return;
    this._selectedMessageId = nextId;
    this._inputEl?.blur();
    this._scrollMessageIntoView(nextId);
  }

  private _stepMessageSelection(direction: "prev" | "next") {
    const nextId = stepSelectedMessageId(
      this.messages,
      this._selectedMessageId,
      direction,
    );
    this._selectedMessageId = nextId;
    if (nextId) {
      this._scrollMessageIntoView(nextId);
    } else {
      this.focusInput();
    }
  }

  private _handleEditFinished = () => {
    this.focusInput();
  };

  private _dismissAnyMessagePopup(): boolean {
    return this._messageComponents().some((el) => el.dismissActivePopup());
  }

  private _handleSelectedMessageKeydown(e: KeyboardEvent): boolean {
    if (!this._selectedMessageId) return false;
    if (isTextInputTarget(e.target)) return false;
    if (e.altKey || e.ctrlKey || e.metaKey) return false;

    const selectedId = this._selectedMessageId;
    const key = e.key.toLowerCase();

    if (e.key === "Escape") {
      e.preventDefault();
      if (this._dismissAnyMessagePopup()) return true;
      this._selectedMessageId = null;
      this.focusInput();
      return true;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      this._selectedMessageId = null;
      this.focusInput();
      return true;
    }
    if (e.key === "ArrowUp" || key === "k") {
      e.preventDefault();
      this._stepMessageSelection("prev");
      return true;
    }
    if (e.key === "ArrowDown" || key === "j") {
      e.preventDefault();
      this._stepMessageSelection("next");
      return true;
    }
    if (/^[1-5]$/.test(e.key) && this.onReact) {
      e.preventDefault();
      const emoji = quickReactionEmojis[Number(e.key) - 1];
      this._findMessageComponent(selectedId)?.toggleReaction(emoji);
      this._selectedMessageId = null;
      this.focusInput();
      return true;
    }
    if ((e.key === "+" || e.key === ":" || key === "a") && this.onReact) {
      e.preventDefault();
      this._findMessageComponent(selectedId)?.openReactionPicker();
      return true;
    }
    if (key === "r") {
      e.preventDefault();
      this._selectedMessageId = null;
      this._handleReply(selectedId);
      return true;
    }
    if (key === "e") {
      const started = this._findMessageComponent(selectedId)?.startEdit();
      if (started) {
        e.preventDefault();
        this._selectedMessageId = null;
        return true;
      }
      return false;
    }
    if (key === "c") {
      const msg = this.messages.find((m) => m.id === selectedId);
      if (msg) {
        e.preventDefault();
        copyToClipboard(msg.text);
        this._selectedMessageId = null;
        this.focusInput();
        return true;
      }
    }
    return false;
  }

  private _globalKeydownHandler = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    if (
      e.key === "ArrowUp" && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey
    ) {
      if (this.messages.length > 0) {
        e.preventDefault();
        this._enterMessageSelection();
      }
      return;
    }
    if (this._handleSelectedMessageKeydown(e)) return;
    if (e.key === "Escape") {
      if (this._dismissAnyMessagePopup()) {
        e.preventDefault();
        return;
      }
      if (this._showMenu) {
        this._showMenu = false;
        e.preventDefault();
        return;
      }
      if (this._showAttachMenu) {
        this._showAttachMenu = false;
        this._removeAttachOutside();
        e.preventDefault();
        return;
      }
      if (this._autocompleteState) {
        this._autocompleteState = null;
        e.preventDefault();
        return;
      }
      if (this._confirmOversizedSend) {
        this._confirmOversizedSend = false;
        e.preventDefault();
        return;
      }
      if (this._replyingTo) {
        this._replyingTo = null;
        e.preventDefault();
        return;
      }
      if (this._isEditingTitle) {
        this._cancelEditingTitle();
        e.preventDefault();
        return;
      }
      (this.onClose ?? this.onBack)?.();
    }
  };

  private _outsideClickHandler = (e: MouseEvent) => {
    if (this._showMenu) {
      const path = e.composedPath();
      const isClickInside = path.some((el) => {
        if (el instanceof HTMLElement) {
          return el.hasAttribute("data-testid") &&
            (el.getAttribute("data-testid") === "menu-container" ||
              el.getAttribute("data-testid") === "menu-button");
        }
        return false;
      });
      if (!isClickInside) {
        this._showMenu = false;
      }
    }
    if (this._autocompleteState) {
      const path = e.composedPath();
      const isClickInside = path.some((el) => {
        if (el instanceof HTMLElement) {
          return el === this._inputEl ||
            el.closest(".autocomplete-dropdown") !== null;
        }
        return false;
      });
      if (!isClickInside) {
        this._autocompleteState = null;
      }
    }
  };

  private _handleMenuCall(e: Event) {
    e.stopPropagation();
    this._showMenu = false;
    this.onStartCall?.();
  }

  private _startEditingTitle = (e: Event) => {
    if (!this.credentials) return;
    e.stopPropagation();
    this._showMenu = false;
    this._titleDraft = this.title;
    this._isEditingTitle = true;
    this.performUpdate();
    const input = this.querySelector<HTMLInputElement>(
      '[data-testid="rename-conversation-input"]',
    );
    input?.focus();
    input?.select();
  };

  private _onTitleDraftInput = (e: Event) => {
    if (e.target instanceof HTMLInputElement) {
      this._titleDraft = e.target.value;
    }
  };

  private _cancelEditingTitle = () => {
    this._isEditingTitle = false;
    this._titleDraft = "";
  };

  private _commitEditingTitle = () => {
    if (!this._isEditingTitle) return;
    const trimmed = this._titleDraft.trim();
    this._isEditingTitle = false;
    this._titleDraft = "";
    if (!trimmed || trimmed === this.title) return;
    this.dispatchEvent(
      new CustomEvent("rename-conversation", {
        bubbles: true,
        composed: true,
        detail: { title: trimmed },
      }),
    );
  };

  private _onTitleDraftKeydown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      this._commitEditingTitle();
    } else if (e.key === "Escape") {
      e.preventDefault();
      this._cancelEditingTitle();
    }
  };

  private _handleMenuNewThread = (e: Event) => {
    e.stopPropagation();
    this._showMenu = false;
    this.dispatchEvent(
      new CustomEvent("new-thread", { bubbles: true, composed: true }),
    );
  };

  private _handleMenuSecretIdentity(e: Event) {
    e.stopPropagation();
    this._showMenu = false;
    this.dispatchEvent(
      new CustomEvent("secret-identity", { bubbles: true, composed: true }),
    );
  }

  private _handleMenuImportIdentity(e: Event) {
    e.stopPropagation();
    this._showMenu = false;
    this.dispatchEvent(
      new CustomEvent("import-identity", { bubbles: true, composed: true }),
    );
  }

  private _handleMenuParticipants(e: Event) {
    e.stopPropagation();
    this._showMenu = false;
    this.dispatchEvent(
      new CustomEvent("show-participants", { bubbles: true, composed: true }),
    );
  }

  private _handleMenuToggleNotificationsMute = (e: Event) => {
    e.stopPropagation();
    this._showMenu = false;
    this.onToggleNotificationsMute?.();
  };

  private _handleHeaderOpenRoomInvite = (e: Event) => {
    e.stopPropagation();
    this.onOpenRoomInvite?.();
  };

  private _handleMenuOpenRoomInvite = (e: Event) => {
    e.stopPropagation();
    this._showMenu = false;
    this.onOpenRoomInvite?.();
  };

  private _renderMenuContent() {
    return html`
      ${this.onOpenRoomInvite
        ? html`
          <div
            data-testid="menu-invite-room"
            class="menu-item"
            @click="${this._handleMenuOpenRoomInvite}"
          >
            Invite / Add Agent
          </div>
        `
        : nothing} ${this.enableVoiceCall && this.voiceCallState === "idle"
        ? html`
          <div
            class="menu-item"
            @click="${this._handleMenuCall}"
          >
            Voice Call
          </div>
        `
        : nothing} ${this.onToggleNotificationsMute
        ? html`
          <div
            data-testid="menu-toggle-mute-notifications"
            class="menu-item"
            @click="${this._handleMenuToggleNotificationsMute}"
          >
            ${this.notificationsMuted
              ? "Unmute notifications"
              : "Mute notifications"}
          </div>
        `
        : nothing} ${this.credentials
        ? html`
          <div
            class="menu-item"
            @click="${this._handleMenuNewThread}"
          >
            New Thread
          </div>
          <div
            class="menu-item"
            @click="${this._handleMenuSecretIdentity}"
          >
            Export Identity
          </div>
        `
        : nothing}
      <div
        class="menu-item"
        @click="${this._handleMenuImportIdentity}"
      >
        Import Identity
      </div>
      <div
        class="menu-item"
        @click="${this._handleMenuParticipants}"
      >
        Participants
      </div>
    `;
  }

  private _handleHeaderToggleNotificationsMute = (e: Event) => {
    e.stopPropagation();
    this.onToggleNotificationsMute?.();
  };

  private _renderHeaderInviteButton(headerIsLight: boolean) {
    if (!this.onOpenRoomInvite) return nothing;
    return html`
      <button
        data-testid="header-invite-button"
        type="button"
        title="Invite people or agents"
        aria-label="Invite people or agents"
        @mousedown="${(e: Event) => e.preventDefault()}"
        @click="${this._handleHeaderOpenRoomInvite}"
        style="${headerInviteButtonStyle(headerIsLight)}"
      >
        ${headerInviteIconSvg}
        <span>Invite</span>
      </button>
    `;
  }

  private _renderHeaderMuteButton() {
    if (!this.onToggleNotificationsMute) return nothing;
    return html`
      <button
        data-testid="header-toggle-mute-button"
        type="button"
        aria-pressed="${this.notificationsMuted ? "true" : "false"}"
        aria-label="${this.notificationsMuted
          ? "Unmute notifications"
          : "Mute notifications"}"
        title="${this.notificationsMuted
          ? "Notifications muted — click to unmute"
          : "Mute notifications"}"
        @mousedown="${(e: Event) => e.preventDefault()}"
        @click="${this._handleHeaderToggleNotificationsMute}"
        style="${headerButtonStyle}${this.notificationsMuted
          ? ""
          : ";opacity:0.7"}"
        @mouseover="${this._hoverBtnIn}"
        @mouseout="${this._hoverBtnOut}"
      >
        ${this.notificationsMuted ? faBellSlash : faBell}
      </button>
    `;
  }

  private _renderHeaderMenu() {
    const isDark = this._effectiveDark;
    return html`
      <div style="position:relative;display:flex;align-items:center;flex-shrink:0">
        <button
          data-testid="menu-button"
          type="button"
          @mousedown="${(e: Event) => e.preventDefault()}"
          @click="${(e: Event) => {
            e.stopPropagation();
            this._showMenu = !this._showMenu;
          }}"
          style="${headerButtonStyle}"
          title="Menu"
          @mouseover="${this._hoverBtnIn}"
          @mouseout="${this._hoverBtnOut}"
        >
          ${faEllipsisV}
        </button>
        ${this._showMenu
          ? html`
            <div
              data-testid="menu-container"
              style="position:absolute;top:calc(100% + 8px);right:0;background:${isDark
                ? "#2a2a2a"
                : "#ffffff"};color:${isDark
                ? "#ffffff"
                : "#000000"};border:1px solid ${isDark
                ? "#4b5563"
                : "#d1d5db"};border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:4px 0;z-index:100000;font-size:14px;min-width:160px;display:flex;flex-direction:column"
            >
              ${this._renderMenuContent()}
            </div>
          `
          : nothing}
      </div>
    `;
  }

  private _renderBottomMenu() {
    const isDark = this._effectiveDark;
    const customColors = this.customColors;
    return html`
      <div style="position:relative;display:flex">
        <button
          data-testid="menu-button"
          type="button"
          @mousedown="${(e: Event) => e.preventDefault()}"
          @click="${(e: Event) => {
            e.stopPropagation();
            this._showMenu = !this._showMenu;
          }}"
          style="${sendButtonStyle(
            isDark,
            customColors,
          )};touch-action:none;position:relative;overflow:hidden"
          title="Menu"
        >
          ${faEllipsisV}
        </button>
        ${this._showMenu
          ? html`
            <div
              data-testid="menu-container"
              style="position:absolute;bottom:calc(100% + 8px);right:0;background:${isDark
                ? "#2a2a2a"
                : "#ffffff"};color:${isDark
                ? "#ffffff"
                : "#000000"};border:1px solid ${isDark
                ? "#4b5563"
                : "#d1d5db"};border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:4px 0;z-index:100000;font-size:14px;min-width:160px;display:flex;flex-direction:column"
            >
              ${this._renderMenuContent()}
            </div>
          `
          : nothing}
      </div>
    `;
  }

  private _removeAttachOutside() {
    if (this._attachOutsideHandler) {
      document.removeEventListener("mousedown", this._attachOutsideHandler);
      this._attachOutsideHandler = null;
    }
  }

  private _cancelPendingAutoScroll() {
    this._pendingAutoScroll = false;
    this._pendingAnchorMessageId = null;
    this._preIncomingScrollTop = null;
    if (this._autoScrollRafId !== null) {
      cancelAnimationFrame(this._autoScrollRafId);
      this._autoScrollRafId = null;
    }
  }

  private _syncScrollDownButton(el: HTMLElement) {
    this._showScrollDownButton = this._anchoredIncomingUnread ||
      shouldShowScrollDownButton(
        el.scrollHeight,
        el.scrollTop,
        el.clientHeight,
      );
  }

  private _scrollToBottom() {
    const el = this._messagesContainerEl;
    if (!el) return;
    this._pendingAnchorMessageId = null;
    this._preIncomingScrollTop = null;
    this._anchoredIncomingUnread = false;
    el.scrollTop = el.scrollHeight;
    this._lastProgrammaticScrollTop = el.scrollTop;
    this._stuckToBottom = true;
    this._showScrollDownButton = false;
  }

  private _applyIncomingOrBottomScroll() {
    const el = this._messagesContainerEl;
    if (!el) return;
    const anchorId = this._pendingAnchorMessageId;
    if (!anchorId) {
      this._scrollToBottom();
      return;
    }
    const msgComp = this._findMessageComponent(anchorId);
    const rowEl = msgComp?.querySelector<HTMLElement>(
      '[data-testid="message"]',
    );
    if (!rowEl) return;
    const incomingMessageTop = rowEl.getBoundingClientRect().top -
      el.getBoundingClientRect().top + el.scrollTop;
    const { scrollTop, atBottom } = computeIncomingScrollTarget({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      currentScrollTop: this._preIncomingScrollTop ?? el.scrollTop,
      incomingMessageTop,
    });
    el.scrollTop = scrollTop;
    this._lastProgrammaticScrollTop = el.scrollTop;
    this._stuckToBottom = atBottom;
    this._anchoredIncomingUnread = !atBottom;
    this._syncScrollDownButton(el);
  }

  private _scheduleAutoScroll(
    forceInitial = false,
    anchorMessageId: string | null = null,
  ) {
    if (anchorMessageId && !forceInitial) {
      if (this._pendingAnchorMessageId !== anchorMessageId) {
        this._pendingAnchorMessageId = anchorMessageId;
        this._preIncomingScrollTop = this._messagesContainerEl?.scrollTop ?? 0;
      }
    } else {
      this._pendingAnchorMessageId = null;
      this._preIncomingScrollTop = null;
    }
    this._applyIncomingOrBottomScroll();
    this._pendingAutoScroll = true;
    const targetChild = this._pendingAnchorMessageId
      ? this._findMessageComponent(this._pendingAnchorMessageId)
      : lastLitChild(this._contentEl);
    targetChild?.updateComplete.then(() => {
      if (
        !this._userTouchingMessages &&
        (this._pendingAutoScroll || this._stuckToBottom || forceInitial)
      ) {
        this._applyIncomingOrBottomScroll();
      }
    }).catch(() => {});
    if (this._autoScrollRafId !== null) {
      cancelAnimationFrame(this._autoScrollRafId);
    }
    this._autoScrollRafId = requestAnimationFrame(() => {
      this._autoScrollRafId = null;
      if (
        !this._userTouchingMessages &&
        (this._pendingAutoScroll || this._stuckToBottom || forceInitial)
      ) {
        this._applyIncomingOrBottomScroll();
      }
      this._pendingAutoScroll = false;
      this._pendingAnchorMessageId = null;
      this._preIncomingScrollTop = null;
    });
  }

  private _onMessagesTouchStart = (e: TouchEvent) => {
    this._userTouchingMessages = true;
    this._cancelPendingAutoScroll();
    this._lastProgrammaticScrollTop = null;
    this._overscroll.onTouchStart(e);
  };

  private _onMessagesTouchMove = (e: TouchEvent) => {
    this._overscroll.onTouchMove(e);
  };

  private _onMessagesTouchEnd = (e: TouchEvent) => {
    if (e.touches.length === 0) this._userTouchingMessages = false;
    this._overscroll.onTouchEnd();
  };

  private _onMessagesTouchCancel = (e: TouchEvent) => {
    if (e.touches.length === 0) this._userTouchingMessages = false;
    this._overscroll.onTouchCancel();
  };

  private _onMessagesWheel = () => {
    this._cancelPendingAutoScroll();
    this._lastProgrammaticScrollTop = null;
  };

  private _onMessagesPointerDown = (e: PointerEvent) => {
    const el = this._messagesContainerEl;
    if (el && isPointerOnVerticalScrollbar(el, e.clientX)) {
      this._cancelPendingAutoScroll();
      this._lastProgrammaticScrollTop = null;
    }
  };

  private _handleScroll = () => {
    const el = this._messagesContainerEl;
    if (!el) return;
    if (this.isLoading) {
      this._lastProgrammaticScrollTop = null;
      return;
    }
    if (
      (this._pendingAutoScroll && !this._userTouchingMessages) ||
      isProgrammaticScrollEvent(el.scrollTop, this._lastProgrammaticScrollTop)
    ) {
      if (this._pendingAnchorMessageId && !this._userTouchingMessages) {
        this._applyIncomingOrBottomScroll();
      } else if (
        this._stuckToBottom &&
        !this._userTouchingMessages &&
        !isNearBottom(el.scrollHeight, el.scrollTop, el.clientHeight)
      ) {
        this._scrollToBottom();
      }
      return;
    }
    this._lastProgrammaticScrollTop = null;
    const nearBottom = isNearBottom(
      el.scrollHeight,
      el.scrollTop,
      el.clientHeight,
    );
    this._stuckToBottom = nearBottom;
    if (nearBottom) {
      this._anchoredIncomingUnread = false;
    } else {
      this._initialLoad = false;
    }
    this._syncScrollDownButton(el);
    if (
      !this._loadingMore &&
      !this._initialLoad &&
      !this.isLoading &&
      !this.isSyncing &&
      el.scrollTop === 0 &&
      this.canLoadMore
    ) {
      this._loadingMore = true;
      this._prevScrollHeight = el.scrollHeight;
      this._fetchingMore = true;
      this.loadMore();
    }
  };

  private _stopRecording(save: boolean) {
    if (this._recordingInterval) {
      clearInterval(this._recordingInterval);
      this._recordingInterval = null;
    }
    const recorder = this._mediaRecorder;
    if (recorder && recorder.state !== "inactive") {
      if (save) {
        recorder.requestData();
        recorder.stop();
      } else {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
        this._stream?.getTracks().forEach((t) => t.stop());
      }
    }
    this._isRecording = false;
    this._recordingDuration = 0;
    this._isRecordingLocked = false;
    this._swipeOffset = { x: 0, y: 0 };
    this._touchStart = null;
  }

  private async _startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this._stream = stream;
      const recorder = new MediaRecorder(stream, {
        mimeType: recordingMimeType,
      });
      this._mediaRecorder = recorder;
      this._audioChunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) this._audioChunks.push(e.data);
      };
      recorder.onstop = async () => {
        try {
          const capturedDuration = Math.round(
            (Date.now() - this._recordingStartTime) / 1000,
          );
          if (this._audioChunks.length === 0) {
            this._stream?.getTracks().forEach((t) => t.stop());
            return;
          }
          const blob = new Blob(this._audioChunks, { type: recordingMimeType });
          const file = new File(
            [blob],
            `recording-${Date.now()}.${recordingExtension}`,
            { type: recordingMimeType },
          );
          this._stream?.getTracks().forEach((t) => t.stop());
          this._recordingDuration = 0;
          if (this.onSendWithAttachments) {
            this._pendingAudioMessageCount = this.messages.length;
            await this._sendOptimisticAttachments(
              "",
              [file],
              capturedDuration > 0 ? capturedDuration : 1,
            );
          }
        } catch (err) {
          console.error("Failed to send audio recording", err);
        }
      };
      recorder.start(100);
      this._isRecording = true;
      this._recordingDuration = 0;
      this._recordingStartTime = Date.now();
      this._recordingInterval = globalThis.setInterval(() => {
        this._recordingDuration = this._recordingDuration + 1;
      }, 1000) as unknown as number;
    } catch {
      console.error("Could not access microphone");
    }
  }

  private _resizeTextarea(textarea: HTMLTextAreaElement) {
    textarea.style.height = "auto";
    const { height, overflow } = computeTextareaResize(textarea.scrollHeight);
    textarea.style.height = `${height}px`;
    this._textareaHeight = height;
    this._textareaOverflow = overflow;
  }

  private _enqueueOptimisticMessage = (
    text: string,
    options?: { replyTo?: ReplyQuote; attachments?: Attachment[] },
  ): string => {
    this._optimisticSeq += 1;
    const id = `optimistic-${Date.now()}-${this._optimisticSeq}`;
    this._optimisticMessages = [
      ...this._optimisticMessages,
      createPendingOptimisticMessage({
        id,
        userId: this.userId,
        text,
        replyTo: options?.replyTo,
        attachments: options?.attachments,
        messages: this.messages,
        streams: this.activeStreams,
        optimistic: this._optimisticMessages,
      }),
    ];
    return id;
  };

  private _removeOptimisticMessage = (id: string) => {
    const removed = this._optimisticMessages.find((o) => o.msg.id === id);
    if (!removed) return;
    this._revokeAttachments(removed.msg.attachments);
    this._optimisticMessages = this._optimisticMessages.filter(
      (o) => o.msg.id !== id,
    );
  };

  private _handleReact = (
    messageId: string,
    emoji: string,
    remove?: boolean,
  ) => {
    if (!this.onReact || messageId.startsWith("optimistic-")) return;
    this._optimisticSeq += 1;
    const id = `opt-react-${Date.now()}-${this._optimisticSeq}`;
    this._optimisticReactions = enqueueOptimisticReaction(
      this._optimisticReactions,
      { id, messageId, emoji, remove: Boolean(remove) },
    );
    Promise.resolve()
      .then(() => this.onReact?.(messageId, emoji, remove))
      .then(() => {
        this._optimisticReactions = pruneOptimisticReactions(
          this.messages,
          settleOptimisticReaction(this._optimisticReactions, messageId, emoji),
          this.userId,
        );
      })
      .catch(() => {
        this._optimisticReactions = rollbackOptimisticReactionForTarget(
          this._optimisticReactions,
          id,
          messageId,
          emoji,
        );
      });
  };

  private _handleEdit = (messageId: string, newText: string) => {
    if (!this.onEdit || messageId.startsWith("optimistic-")) return;
    const serverMsg = this.messages.find((m) => m.id === messageId);
    this._optimisticSeq += 1;
    const id = `opt-edit-${Date.now()}-${this._optimisticSeq}`;
    this._optimisticEdits = enqueueOptimisticEdit(this._optimisticEdits, {
      id,
      messageId,
      text: newText,
      timestamp: Date.now(),
      previousText: serverMsg?.text ?? "",
      previousEditCount: serverMsg?.editHistory?.length ?? 0,
    });
    Promise.resolve()
      .then(() => this.onEdit?.(messageId, newText))
      .then(() => {
        this._optimisticEdits = pruneOptimisticEdits(
          this.messages,
          settleOptimisticEdit(this._optimisticEdits, messageId),
        );
      })
      .catch(() => {
        this._optimisticEdits = rollbackOptimisticEditForMessage(
          this._optimisticEdits,
          id,
          messageId,
        );
      });
  };

  private _sendOptimisticAttachments = async (
    text: string,
    files: File[],
    audioDuration?: number,
    replyTo?: ReplyQuote,
  ) => {
    if (!this.onSendWithAttachments) return;
    const localAttachments = files.map((file) => {
      const att = createLocalAttachment(file, audioDuration);
      if (
        typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
      ) {
        this._localAttachmentUrls.set(att, URL.createObjectURL(file));
      }
      return att;
    });
    const optId = this._enqueueOptimisticMessage(text, {
      replyTo,
      attachments: localAttachments,
    });
    this._stuckToBottom = true;
    this._showScrollDownButton = false;
    this._scrollToBottom();
    await this.updateComplete;
    await nextFrame();
    this._scrollToBottom();
    Promise.resolve()
      .then(() =>
        this.onSendWithAttachments?.(text, files, audioDuration, replyTo?.id)
      )
      .catch(() => {
        this._removeOptimisticMessage(optId);
      });
  };

  private _sendOptimisticMessage = async (text: string) => {
    const optId = this._enqueueOptimisticMessage(text);
    this._scrollToBottom();
    await this.updateComplete;
    await nextFrame();
    Promise.resolve()
      .then(() => this.onSend(text))
      .catch(() => {
        this._removeOptimisticMessage(optId);
      });
    this._scheduleAutoScroll();
  };

  private _handleQuickReply = async (rawText: string, entryId?: string) => {
    if (entryId && this._consumedQuickReplyEntryIds.has(entryId)) return;
    const text = rawText.trim();
    if (!text || estimateSerializedLength(text) > maxTextLength) return;
    if (entryId) this._consumedQuickReplyEntryIds.add(entryId);
    await this._sendOptimisticMessage(text);
  };

  private _sendSuggestedMessage = async (rawText: string) => {
    if (!empty(this._optimisticMessages) || !empty(this.messages)) return;
    const text = rawText.trim();
    if (!text || estimateSerializedLength(text) > maxTextLength) return;
    await this._sendOptimisticMessage(text);
  };

  private _reactionTargetMessage(): AbstracChatMessage | null {
    if (this._replyingTo) {
      const replied = this.messages.find((m) => m.id === this._replyingTo?.id);
      if (replied) return replied;
    }
    return findLatestMessage(this.messages);
  }

  private _buildReplyQuote(): ReplyQuote | undefined {
    const replying = this._replyingTo;
    if (!replying) return undefined;
    const replyTarget = this._effectiveMessages().find(
      (m) => m.id === replying.id,
    );
    return {
      id: replying.id,
      authorId: replyTarget?.authorId ?? "",
      authorName: replying.authorName,
      text: replying.text,
    };
  }

  private _schedulePostSendFocusAndScroll() {
    setTimeout(() => {
      if (this._inputEl) {
        if (
          shouldAutoFocusInput({
            isMobile: this._isMobile || isMobileCheck(),
            disableAutoFocus: this.disableAutoFocus,
            isTouchDevice: isTouchOnlyDevice(),
          })
        ) {
          this._inputEl.focus();
        }
        if (this._input === "") {
          this._inputEl.style.height = `${minTextareaHeight}px`;
        }
      }
      this._scheduleAutoScroll();
    }, 0);
  }

  private _currentMessageOverhead(attachmentCount = this._pendingFiles.length) {
    return messageMetadataOverhead({
      attachmentCount,
      replyToId: this._replyingTo?.id,
    });
  }

  private _handleAttachOversizedAsTxt = (offer: OversizedTextOffer) => {
    const file = createTxtFileFromText(offer.text, offer.filename);
    this._pendingFiles = [...this._pendingFiles, file];
    this._confirmOversizedSend = false;
    this._input = "";
    this._textareaHeight = minTextareaHeight;
    this._textareaOverflow = "hidden";
    if (this._inputEl) {
      this._inputEl.style.height = `${minTextareaHeight}px`;
    }
    this.focusInput();
  };

  private _handleSendOversizedAsTxt = async (offer: OversizedTextOffer) => {
    if (!this.onSendWithAttachments || this._isSending) return;
    const txtFile = createTxtFileFromText(offer.text, offer.filename);
    const files = [...this._pendingFiles, txtFile];
    const replyQuote = this._buildReplyQuote();
    this._confirmOversizedSend = false;
    this._input = "";
    this._textareaHeight = minTextareaHeight;
    this._textareaOverflow = "hidden";
    this._pendingFiles = [];
    this._replyingTo = null;
    this._autocompleteState = null;
    this.onInputActivity?.();
    this._stuckToBottom = true;
    this._showScrollDownButton = false;
    await this._sendOptimisticAttachments("", files, undefined, replyQuote);
    this._schedulePostSendFocusAndScroll();
  };

  private async _sendPreparedMessage(text: string, files: File[]) {
    const replyTo = this._replyingTo?.id;
    const replyQuote = this._buildReplyQuote();
    this._confirmOversizedSend = false;
    this._input = "";
    this._textareaHeight = minTextareaHeight;
    this._textareaOverflow = "hidden";
    this._pendingFiles = [];
    this._replyingTo = null;
    this._autocompleteState = null;
    this.onInputActivity?.();

    this._stuckToBottom = true;
    this._showScrollDownButton = false;

    if (files.length > 0 && this.onSendWithAttachments) {
      await this._sendOptimisticAttachments(text, files, undefined, replyQuote);
    } else if (text) {
      const optId = this._enqueueOptimisticMessage(text, {
        replyTo: replyQuote,
      });
      await this.updateComplete;
      await nextFrame();
      Promise.resolve()
        .then(() => this.onSend(text, replyTo))
        .catch(() => {
          this._removeOptimisticMessage(optId);
        });
    }

    this._schedulePostSendFocusAndScroll();
  }

  private _handleCutAndSend = async () => {
    if (this._isSending) return;
    const files = [...this._pendingFiles];
    const text = replaceEmojiShortcodes(this._input.trim());
    const { text: cutText } = truncateTextToFit(
      text,
      this._currentMessageOverhead(files.length),
    );
    if (!cutText && files.length === 0) {
      this._confirmOversizedSend = false;
      return;
    }
    await this._sendPreparedMessage(cutText, files);
  };

  private async _handleSend() {
    const rawText = this._input.trim();
    const files = [...this._pendingFiles];
    if (!rawText && files.length === 0) return;

    if (files.length === 0 && this.onReact) {
      const reactionCmd = parseReactionCommand(rawText);
      const target = reactionCmd ? this._reactionTargetMessage() : null;
      if (reactionCmd && target) {
        this._confirmOversizedSend = false;
        this._input = "";
        this._textareaHeight = minTextareaHeight;
        this._textareaOverflow = "hidden";
        this._replyingTo = null;
        this._autocompleteState = null;
        this._handleReact(
          target.id,
          reactionCmd.emoji,
          reactionCmd.remove || undefined,
        );
        setTimeout(() => {
          if (this._inputEl) {
            this._inputEl.style.height = `${minTextareaHeight}px`;
            this.focusInput();
          }
        }, 0);
        return;
      }
    }

    const text = replaceEmojiShortcodes(rawText);
    const { removedChars } = truncateTextToFit(
      text,
      this._currentMessageOverhead(files.length),
    );
    if (removedChars > 0) {
      this._confirmOversizedSend = true;
      return;
    }
    await this._sendPreparedMessage(text, files);
  }

  private _handleReply = (msgId: string) => {
    const msg = this._effectiveMessages().find((m) => m.id === msgId);
    if (!msg) return;
    this._replyingTo = {
      id: msg.id,
      authorName: msg.authorName,
      text: msg.text,
    };
    this._inputEl?.focus();
    setTimeout(() => this._inputEl?.focus(), 0);
  };

  private _updateAutocomplete() {
    const textarea = this._inputEl;
    if (!textarea) {
      this._autocompleteState = null;
      return;
    }
    const emojiMatch = getEmojiAutocompleteState(
      textarea.value,
      textarea.selectionStart,
    );
    if (
      emojiMatch &&
      (!emojiMatch.reactionMode ||
        (Boolean(this.onReact) && Boolean(this._reactionTargetMessage())))
    ) {
      const items = searchEmojis(emojiMatch.filter);
      if (nonempty(items)) {
        const prevIndex = this._autocompleteState?.kind === "emoji" &&
            this._autocompleteState.triggerIndex === emojiMatch.triggerIndex
          ? this._autocompleteState.selectedIndex
          : 0;
        this._autocompleteState = {
          kind: "emoji",
          ...emojiMatch,
          items,
          selectedIndex: Math.min(prevIndex, items.length - 1),
        };
        return;
      }
    }
    const state = getAutocompleteState(textarea.value, textarea.selectionStart);
    if (!state) {
      this._autocompleteState = null;
      return;
    }
    const filtered = filterParticipants(this.participants, state.filter);
    if (empty(filtered)) {
      this._autocompleteState = null;
      return;
    }
    const prevIndex = this._autocompleteState?.kind === "mention" &&
        this._autocompleteState.triggerIndex === state.triggerIndex
      ? this._autocompleteState.selectedIndex
      : 0;
    this._autocompleteState = {
      kind: "mention",
      ...state,
      filtered,
      selectedIndex: Math.min(prevIndex, filtered.length - 1),
    };
  }

  private _onTextareaClick = () => {
    this._selectedMessageId = null;
    this._updateAutocomplete();
  };

  private _onTextareaKeyup = (e: KeyboardEvent) => {
    if (
      e.key === "Escape" || e.key === "ArrowUp" || e.key === "ArrowDown" ||
      e.key === "Enter" || e.key === "Tab"
    ) {
      return;
    }
    this._updateAutocomplete();
  };

  private _applyAutocompleteText(newText: string, newCursorIndex: number) {
    this._input = newText;
    this._autocompleteState = null;
    this.updateComplete
      .then(() => {
        if (this._inputEl) {
          this._inputEl.selectionStart = newCursorIndex;
          this._inputEl.selectionEnd = newCursorIndex;
          this._inputEl.focus();
          this._resizeTextarea(this._inputEl);
        }
      })
      .catch(() => {});
  }

  private _selectAutocompleteItem(participant: { name: string }) {
    const textarea = this._inputEl;
    if (!textarea || this._autocompleteState?.kind !== "mention") return;
    const { newText, newCursorIndex } = insertMention(
      textarea.value,
      this._autocompleteState.triggerIndex,
      textarea.selectionStart,
      participant.name,
    );
    this._applyAutocompleteText(newText, newCursorIndex);
  }

  private _selectEmojiAutocompleteItem(entry: EmojiEntry) {
    const textarea = this._inputEl;
    if (!textarea || this._autocompleteState?.kind !== "emoji") return;
    const { newText, newCursorIndex } = insertEmoji(
      textarea.value,
      this._autocompleteState.triggerIndex,
      textarea.selectionStart,
      entry.emoji,
      this._autocompleteState.reactionMode,
    );
    this._applyAutocompleteText(newText, newCursorIndex);
  }

  private _onTextareaInput = (e: InputEvent) => {
    const textarea = e.target;
    if (!(textarea instanceof HTMLTextAreaElement)) return;
    const converted = convertCompletedShortcodeAtCursor(
      textarea.value,
      textarea.selectionStart,
    );
    if (converted) {
      textarea.value = converted.text;
      textarea.selectionStart = converted.cursorIndex;
      textarea.selectionEnd = converted.cursorIndex;
      this._input = converted.text;
    } else {
      this._input = textarea.value;
    }
    this._confirmOversizedSend = false;
    this._selectedMessageId = null;
    this._pendingEditLastOwn = false;
    this._resizeTextarea(textarea);
    this.onInputActivity?.();
    this._updateAutocomplete();
  };

  private _onTextareaPaste = (e: ClipboardEvent) => {
    if (!this.onSendWithAttachments) return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageFiles = items
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);
    if (imageFiles.length > 0) {
      e.preventDefault();
      this._pendingFiles = [...this._pendingFiles, ...imageFiles];
    }
  };

  private _onTextareaKeydown = (e: KeyboardEvent) => {
    if (isGlobalChord(e)) return;
    if (
      e.key === "ArrowUp" && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey
    ) {
      if (this.messages.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        this._enterMessageSelection();
      }
      return;
    }
    if (this._autocompleteState) {
      e.stopPropagation();
      const state = this._autocompleteState;
      const listLen = state.kind === "mention"
        ? state.filtered.length
        : state.items.length;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.selectedIndex = (state.selectedIndex + 1) % listLen;
        this.requestUpdate();
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        state.selectedIndex = (state.selectedIndex - 1 + listLen) % listLen;
        this.requestUpdate();
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (state.kind === "mention") {
          this._selectAutocompleteItem(state.filtered[state.selectedIndex]);
        } else {
          this._selectEmojiAutocompleteItem(state.items[state.selectedIndex]);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        this._autocompleteState = null;
        return;
      }
    }
    if (e.key === "Escape") {
      this._pendingEditLastOwn = false;
      if (this._confirmOversizedSend) {
        e.preventDefault();
        e.stopPropagation();
        this._confirmOversizedSend = false;
        return;
      }
      if (this._replyingTo) {
        e.preventDefault();
        e.stopPropagation();
        this._replyingTo = null;
        return;
      }
      if (this._selectedMessageId) {
        e.preventDefault();
        e.stopPropagation();
        this._selectedMessageId = null;
        return;
      }
      if (this._input.length > 0) {
        e.stopPropagation();
      }
      return;
    }
    e.stopPropagation();
    if (
      e.key === "ArrowUp" && (e.ctrlKey || e.metaKey) && !e.altKey &&
      !e.shiftKey && this._input === "" && this.messages.length > 0
    ) {
      e.preventDefault();
      this._enterMessageSelection();
      return;
    }
    if (
      e.key === "ArrowUp" && !e.ctrlKey && !e.metaKey && !e.altKey &&
      !e.shiftKey && this._input === ""
    ) {
      const pendingOwn = pruneOptimisticMessages(
        this.messages,
        this._optimisticMessages,
        this.userId,
      );
      if (nonempty(pendingOwn)) {
        e.preventDefault();
        this._pendingEditLastOwn = true;
        return;
      }
      const editableId = findLastEditableMessageId(
        this.messages,
        this.userId,
        Date.now(),
      );
      if (editableId) {
        e.preventDefault();
        this._findMessageComponent(editableId)?.startEdit();
        return;
      }
    }
    if (
      (e.key === "PageUp" || e.key === "PageDown") && e.target
    ) {
      const ta = e.target as HTMLTextAreaElement;
      const canScrollUp = ta.scrollTop > 0;
      const canScrollDown = ta.scrollTop + ta.clientHeight < ta.scrollHeight;
      if (
        (e.key === "PageUp" && canScrollUp) ||
        (e.key === "PageDown" && canScrollDown)
      ) {
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey) {
      if (this._isMobile) return;
      const canSend = this._input.trim() || this._pendingFiles.length > 0;
      if (canSend && !this._isSending) this._handleSend();
      e.preventDefault();
    }
    this.onInputActivity?.();
  };

  private _onFileChange = (e: Event) => {
    const files = Array.from((e.target as HTMLInputElement).files ?? []);
    this._pendingFiles = [...this._pendingFiles, ...files];
    (e.target as HTMLInputElement).value = "";
  };

  private _toggleAttachMenu = () => {
    this._showAttachMenu = !this._showAttachMenu;
    if (this._showAttachMenu) {
      this._attachOutsideHandler = (e: MouseEvent) => {
        if (this._attachMenuEl && eventOutside(e, this._attachMenuEl)) {
          this._showAttachMenu = false;
          this._removeAttachOutside();
        }
      };
      document.addEventListener("mousedown", this._attachOutsideHandler);
    } else {
      this._removeAttachOutside();
    }
  };

  private _onAttachCamera = () => {
    this._cameraInputEl?.click();
    this._showAttachMenu = false;
    this._removeAttachOutside();
  };

  private _onAttachImage = () => {
    this._imageInputEl?.click();
    this._showAttachMenu = false;
    this._removeAttachOutside();
  };

  private _onAttachDocument = () => {
    this._fileInputEl?.click();
    this._showAttachMenu = false;
    this._removeAttachOutside();
  };

  private _onAttachLocation = () => {
    this._showAttachMenu = false;
    this._removeAttachOutside();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const optId = this._enqueueOptimisticMessage("", {
          attachments: [{
            type: "location",
            latitude: coords.latitude,
            longitude: coords.longitude,
          }],
        });
        this._stuckToBottom = true;
        this._showScrollDownButton = false;
        this._scrollToBottom();
        Promise.resolve()
          .then(() => this.onSendLocation?.(coords.latitude, coords.longitude))
          .catch(() => {
            this._removeOptimisticMessage(optId);
          });
      },
      () => alert("Could not get your location."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  private _hoverBtnIn = (e: Event) => {
    const headerIsLight = this.customColors?.headerBackground
      ? isLightColor(this.customColors.headerBackground, this._effectiveDark)
      : !this._effectiveDark;
    (e.currentTarget as HTMLElement).style.background = headerIsLight
      ? "rgba(24,23,21,0.06)"
      : "rgba(255,255,255,0.1)";
  };

  private _hoverBtnOut = (e: Event) => {
    (e.currentTarget as HTMLElement).style.background = "transparent";
  };

  private _hoverAttachIn = (e: Event) => {
    (e.currentTarget as HTMLElement).style.background = this._effectiveDark
      ? "#2a2a2a"
      : "#f3f4f6";
  };

  private _hoverAttachOut = (e: Event) => {
    (e.currentTarget as HTMLElement).style.background = "transparent";
  };

  private get _effectiveDark() {
    return this.darkModeOverride !== undefined
      ? this.darkModeOverride
      : this.isDark;
  }

  override willUpdate(changed: Map<string, unknown>) {
    if (
      changed.has("conversationId") &&
      changed.get("conversationId") !== undefined &&
      changed.get("conversationId") !== this.conversationId
    ) {
      this._initialLoad = true;
      this._stuckToBottom = true;
      this._anchoredIncomingUnread = false;
      this._showScrollDownButton = false;
      this._loadingMore = false;
      this._fetchingMore = false;
      this._userTouchingMessages = false;
      this._cancelPendingAutoScroll();
      this._overscroll.reset();
      if (
        this._messagesContainerEl &&
        this._messagesContainerEl.scrollTop > 0
      ) {
        this._messagesContainerEl.scrollTop = 0;
        this._lastProgrammaticScrollTop = 0;
      } else {
        this._lastProgrammaticScrollTop = null;
      }
      this._prevMessageCount = 0;
      this._prevLastMessageId = null;
      this._prevActiveSpinnerIds = new Set();
      this._isEditingTitle = false;
      this._selectedMessageId = null;
      this._pendingEditLastOwn = false;
      this._confirmOversizedSend = false;
      this._replyingTo = null;
      this._clearOptimisticState();
      this._consumedQuickReplyEntryIds.clear();
    }
    if (
      changed.has("initialInput") &&
      shouldApplyInitialInput({
        initialInput: this.initialInput,
        lastAppliedInitialInput: this._appliedInitialInput,
        currentInput: this._input,
      })
    ) {
      const nextInput = this.initialInput ?? "";
      this._input = nextInput;
      this._appliedInitialInput = nextInput;
    }
  }

  override updated(changed: Map<string, unknown>) {
    this._messagesContainerEl = this.querySelector<HTMLDivElement>(
      '[data-testid="message-list"]',
    );
    this._contentEl = this._messagesContainerEl?.querySelector<HTMLDivElement>(
      "[data-content-inner]",
    ) ?? null;
    this._inputEl = this.querySelector<HTMLTextAreaElement>(
      '[data-testid="message-input"]',
    );
    this._fileInputEl = this.querySelector<HTMLInputElement>(
      "[data-file-input]",
    );
    this._cameraInputEl = this.querySelector<HTMLInputElement>(
      "[data-camera-input]",
    );
    this._imageInputEl = this.querySelector<HTMLInputElement>(
      "[data-image-input]",
    );
    this._attachMenuEl = this.querySelector<HTMLDivElement>(
      "[data-attach-wrapper]",
    );
    this._inputAreaEl = this.querySelector<HTMLDivElement>(
      "[data-input-area]",
    );
    this._remoteAudioEl = this.querySelector<HTMLAudioElement>(
      "[data-remote-audio]",
    );

    if (changed.has("initialInput") && this._inputEl && this._input) {
      this._resizeTextarea(this._inputEl);
    }

    if (this._messagesContainerEl) {
      this._messagesContainerEl.onscroll = this._handleScroll;
    }

    if (this._contentEl && !this._resizeObserver) {
      this._resizeObserver = new ResizeObserver(() => {
        if (this._pendingAnchorMessageId && !this._userTouchingMessages) {
          this._applyIncomingOrBottomScroll();
        } else if (this._stuckToBottom && !this._userTouchingMessages) {
          this._scrollToBottom();
        } else if (this._messagesContainerEl) {
          this._syncScrollDownButton(this._messagesContainerEl);
        }
      });
      this._resizeObserver.observe(this._contentEl);
      if (this._messagesContainerEl) {
        this._resizeObserver.observe(this._messagesContainerEl);
      }
    }

    if (this._inputAreaEl && this._contentEl && !this._inputResizeObserver) {
      this._inputResizeObserver = new ResizeObserver(([entry]) => {
        this._inputAreaHeight = entry.contentRect.height + typingSlotPaddingPx;
        if (this._stuckToBottom && !this._userTouchingMessages) {
          this._scrollToBottom();
        }
      });
      this._inputResizeObserver.observe(this._inputAreaEl);
    }

    if (
      shouldAutoFocusInput({
        isMobile: this._isMobile || isMobileCheck(),
        disableAutoFocus: this.disableAutoFocus,
        isTouchDevice: isTouchOnlyDevice(),
      }) &&
      this._inputEl
    ) {
      if (changed.has("title")) this._inputEl.focus();
    }

    const prevTitle = changed.get("title");
    if (changed.has("title") && prevTitle !== undefined) {
      this._isEditingTitle = false;
      this._selectedMessageId = null;
      this._pendingEditLastOwn = false;
    }
    if (
      this._selectedMessageId &&
      !this.messages.some((m) => m.id === this._selectedMessageId)
    ) {
      this._selectedMessageId = null;
    }
    if (
      !this.conversationId &&
      changed.has("title") &&
      prevTitle !== undefined &&
      prevTitle !== "Chat"
    ) {
      this._clearOptimisticState();
      this._consumedQuickReplyEntryIds.clear();
    }

    if (this._remoteAudioEl && this.remoteStream) {
      this._remoteAudioEl.srcObject = this.remoteStream;
      this._remoteAudioEl.play().catch(console.error);
    }

    const pruned = pruneOptimisticMessages(
      this.messages,
      this._optimisticMessages,
      this.userId,
    );
    if (pruned !== this._optimisticMessages) {
      const keptIds = new Set(pruned.map((o) => o.msg.id));
      this._optimisticMessages
        .filter((o) => !keptIds.has(o.msg.id))
        .forEach((o) => this._revokeAttachments(o.msg.attachments));
      this._optimisticMessages = pruned;
    }
    const prunedReactions = pruneOptimisticReactions(
      this.messages,
      this._optimisticReactions,
      this.userId,
    );
    if (prunedReactions !== this._optimisticReactions) {
      this._optimisticReactions = prunedReactions;
    }
    const prunedEdits = pruneOptimisticEdits(
      this.messages,
      this._optimisticEdits,
    );
    if (prunedEdits !== this._optimisticEdits) {
      this._optimisticEdits = prunedEdits;
    }
    if (this._pendingEditLastOwn && empty(pruned)) {
      this._pendingEditLastOwn = false;
      if (this._input === "") {
        const editableId = findLastEditableMessageId(
          this.messages,
          this.userId,
          Date.now(),
        );
        if (editableId) this._findMessageComponent(editableId)?.startEdit();
      }
    }

    if (this._isSending) {
      const hasNewAudio = this.messages.some(
        (m) =>
          m.timestamp > this._sessionStart &&
          m.attachments?.some((a) => a.type === "audio"),
      );
      if (hasNewAudio) {
        this._pendingAudioMessageCount = null;
        this._isSending = false;
        this._sendingType = null;
      }
    }

    const isInitial = this._initialLoad || this.isLoading;
    const prevLastMessageId = this._prevLastMessageId;
    this._prevLastMessageId = lastMessageIdByTimestamp(this.messages);
    const incomingAnchorId = findFirstAppendedIncomingId({
      messages: this.messages,
      prevLastMessageId,
      userId: this.userId,
      skip: isInitial || this.isSyncing || this._loadingMore,
    });
    if (this._loadingMore && this._messagesContainerEl) {
      this._cancelPendingAutoScroll();
      this._messagesContainerEl.scrollTop =
        this._messagesContainerEl.scrollHeight - this._prevScrollHeight;
      this._lastProgrammaticScrollTop = this._messagesContainerEl.scrollTop;
      this._loadingMore = false;
      if (this._fetchingMore) this._fetchingMore = false;
    } else if (
      (this._stuckToBottom || this._initialLoad) && !this._userTouchingMessages
    ) {
      const wasInitialLoad = this._initialLoad;
      this._scheduleAutoScroll(wasInitialLoad, incomingAnchorId);
      if (this.messages.length > 0 && !this.isLoading && !this.isSyncing) {
        this._initialLoad = false;
      }
    } else if (this._messagesContainerEl) {
      this._syncScrollDownButton(this._messagesContainerEl);
    }

    const currentActive = getActiveSpinnerIds(
      this.activeSpinners,
      this.activeProgress,
    );
    const now = Date.now();
    const justCompleted = findCompletedSpinners({
      spinners: this.activeSpinners,
      progress: this.activeProgress,
      prevActiveIds: this._prevActiveSpinnerIds,
      now,
      isLoading: this.isLoading,
      isInitialLoad: isInitial,
    });
    if (this.enableNotificationSound && justCompleted.length > 0) {
      playNotificationSound();
    }
    this._prevActiveSpinnerIds = this.isLoading ? new Set() : currentActive;

    const prevCount = this._prevMessageCount;
    this._prevMessageCount = this.messages.length;
    const newIncoming = findNewIncomingMessages({
      messages: this.messages,
      prevCount,
      userId: this.userId,
      sessionStart: this._sessionStart,
      isLoading: this.isLoading,
      isInitialLoad: isInitial,
    });
    if (
      this.enableNotificationSound && document.hidden && newIncoming.length > 0
    ) {
      playNotificationSound();
    }
  }

  override render(): TemplateResult {
    const isDark = this._effectiveDark;
    const { customColors } = this;
    const allMsgs = this._effectiveMessages();
    const timeline = buildTimeline(
      allMsgs,
      this.activeSpinners,
      this.activeProgress,
      this.activeStreams,
    );
    const quickReplyEntryId = activeQuickReplyEntryId(
      timeline,
      this._isSending,
    );
    const unreadDivider = findUnreadDividerInfo(
      allMsgs,
      this.userId,
      this.unreadDividerAfterTimestamp,
    );

    const hasContent = !!this._input.trim() || this._pendingFiles.length > 0;
    const showMic = this.enableAudioRecording && !hasContent &&
      !this._isRecording;
    const showStop = this._isRecording && !this._isRecordingLocked;
    const showSendBtn = hasContent ||
      (this._isRecording && this._isRecordingLocked);
    const showActionBtn = showMic || showStop || showSendBtn;
    const inputBgColor = customColors?.inputBackground ??
      defaultInputBackground(isDark);
    const activePrimary = customColors?.primary ?? defaultPrimary(isDark);
    const headerIsLight = customColors?.headerBackground
      ? isLightColor(customColors.headerBackground, isDark)
      : !isDark;

    const handleButtonClick = () => {
      if (showMic) {
        if (!this._isMobile) this._startRecording();
      } else if (showStop) {
        if (!this._isMobile) this._stopRecording(true);
      } else if (this._isRecordingLocked) {
        this._stopRecording(true);
      } else {
        this._handleSend();
      }
    };

    const handleTouchStart = this._isMobile
      ? (e: TouchEvent) => {
        e.preventDefault();
        if (showSendBtn && !this._isRecordingLocked) return;
        if (this._isRecordingLocked) return;
        const touch = e.touches[0];
        this._touchStart = { x: touch.clientX, y: touch.clientY };
        this._swipeOffset = { x: 0, y: 0 };
        if (showMic) this._startRecording();
      }
      : undefined;

    const handleTouchMove = this._isMobile
      ? (e: TouchEvent) => {
        e.preventDefault();
        if (!this._touchStart || this._isRecordingLocked) return;
        const touch = e.touches[0];
        const dx = touch.clientX - this._touchStart.x;
        const dy = touch.clientY - this._touchStart.y;
        this._swipeOffset = { x: dx, y: dy };
        if (dx < -80) {
          this._stopRecording(false);
        } else if (dy < -60) {
          this._isRecordingLocked = true;
          this._swipeOffset = { x: 0, y: 0 };
        }
      }
      : undefined;

    const handleTouchEnd = this._isMobile
      ? (e: TouchEvent) => {
        e.preventDefault();
        if (showSendBtn && !this._isRecording) {
          this._handleSend();
          return;
        }
        if (this._isRecordingLocked) return;
        if (this._isRecording) this._stopRecording(true);
      }
      : undefined;

    const handleTouchCancel = this._isMobile
      ? (e: TouchEvent) => {
        e.preventDefault();
        if (this._isRecordingLocked) return;
        if (this._isRecording) this._stopRecording(false);
      }
      : undefined;

    const iconTransition = (active: boolean, reverse = false) =>
      `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transition:transform 0.2s ease,opacity 0.2s ease;transform:${
        active
          ? "scale(1) rotate(0deg)"
          : `scale(0) rotate(${reverse ? "-" : ""}90deg)`
      };opacity:${active ? 1 : 0}`;

    const reactionPreview = this.onReact && empty(this._pendingFiles)
      ? (() => {
        const cmd = parseReactionCommand(this._input);
        const target = cmd ? this._reactionTargetMessage() : null;
        return cmd && target ? { ...cmd, target } : null;
      })()
      : null;

    const overhead = this._currentMessageOverhead();
    const remaining = maxTextLength - overhead -
      estimateSerializedLength(this._input);
    const oversizedOffer = resolveOversizedTextOffer({
      input: this._input,
      enableAttachments: this.enableAttachments,
      hasAttachmentSender: Boolean(this.onSendWithAttachments),
      pendingFileNames: this._pendingFiles.map((f) => f.name),
      confirmingSend: this._confirmOversizedSend,
      overhead,
    });

    return html`
      <style>
      ${kebabHoverCss}${indeterminateKeyframes}${pulseKeyframes}
      .menu-item {
        padding: 10px 16px;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 8px;
        transition: background 0.15s;
      }
      .menu-item:hover {
        background: ${isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.04)"};
      }
      .title-editable {
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 2px 10px;
        border-radius: 6px;
        max-width: 100%;
        transition: background 0.15s;
      }
      .title-editable:hover {
        background: ${headerIsLight
          ? "rgba(24, 23, 21, 0.05)"
          : "rgba(255, 255, 255, 0.14)"};
      }
      .title-editable .title-edit-icon {
        opacity: 0;
        font-size: 12px;
        transition: opacity 0.15s;
        flex-shrink: 0;
      }
      .title-editable:hover .title-edit-icon {
        opacity: 0.8;
      }
      .scroll-down-btn {
        position: absolute;
        right: 20px;
        z-index: 30;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        cursor: pointer;
        transition: background 0.2s, color 0.2s, transform 0.2s, opacity 0.2s;
        border: 1px solid ${isDark ? "#3e3e3e" : "#e2e8f0"};
        background: ${isDark ? "#2a2a2a" : "#ffffff"};
        color: ${isDark ? "#cbd5e1" : "#475569"};
        box-shadow: 0 4px 12px rgba(0, 0, 0, ${isDark ? "0.4" : "0.15"});
        animation: fadeInUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .scroll-down-btn:hover {
        background: ${isDark ? "#3a3a3a" : "#f8fafc"};
        color: ${isDark ? "#ffffff" : "#1e293b"};
        transform: translateY(-2px);
      }
      .scroll-down-btn:active {
        transform: translateY(0);
      }
      [data-testid="message-input"]::placeholder {
        color: ${inputPlaceholderColor(isDark, customColors)};
        opacity: 1;
      }
      ${isTransparentInput(customColors)
        ? ""
        : `[data-testid="message-input"]:focus {
        border-color: ${inputFocusBorderColor(isDark, customColors)} !important;
        box-shadow: ${
          isDark
            ? "0 4px 18px rgba(0,0,0,0.48)"
            : "0 4px 16px rgba(24,23,21,0.09)"
        } !important;
      }`}
      [data-testid="attach-button"]:hover {
        color: ${inputTextColor(isDark, customColors)} !important;
        background: ${inputSurfaceIsLight(isDark, customColors)
          ? "rgba(24,23,21,0.05)"
          : "rgba(255,255,255,0.07)"} !important;
      }
      [data-testid="send-button"]:hover {
        transform: scale(1.04);
      }
      [data-testid="send-button"]:active {
        transform: scale(0.96);
      }
      [data-testid="header-invite-button"]:hover {
        background: ${headerIsLight
          ? "rgba(24,23,21,0.09)"
          : "rgba(255,255,255,0.14)"} !important;
      }
      @keyframes fadeInUp {
        from {
          opacity: 0;
          transform: translateY(10px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      </style>
      <div
        data-testid="chat-container"
        style="${chatContainerStyle(isDark, customColors)}"
      >
        ${!customColors?.hideTitle
          ? html`
            <div data-testid="title-bar" style="${titleStyle(
              isDark,
              customColors,
            )}">
              <div
                style="${contentMaxWidthStyle(customColors)
                  ? contentMaxWidthStyle(customColors) + ";"
                  : ""}width:100%;box-sizing:border-box;min-width:0;display:flex;align-items:center;padding:0 ${this
                    .onClose || this.onBack
                  ? "16px"
                  : "44px"} 0 16px"
              >
                ${this.onBack
                  ? html`
                    <button
                      type="button"
                      data-testid="back-to-chats-button"
                      @click="${this.onBack}"
                      title="All chats"
                      aria-label="All chats"
                      style="${headerButtonStyle}"
                      @mouseover="${this._hoverBtnIn}"
                      @mouseout="${this._hoverBtnOut}"
                    >
                      ${faArrowLeft}
                    </button>
                    ${this.otherUnreadCount > 0
                      ? html`
                        <button
                          type="button"
                          data-testid="back-unread-badge"
                          @click="${this.onBack}"
                          aria-label="${this.otherUnreadCount === 1
                            ? "1 unread chat"
                            : `${this.otherUnreadCount} unread chats`}"
                          style="${backUnreadBadgeStyle(isDark)}"
                        >
                          ${this.otherUnreadCount > 99
                            ? "99+"
                            : this.otherUnreadCount}
                        </button>
                      `
                      : nothing}
                  `
                  : nothing}
                <div style="flex:1;display:flex;justify-content:center;min-width:0;overflow:hidden">
                  ${this._isEditingTitle
                    ? html`
                      <input
                        type="text"
                        data-testid="rename-conversation-input"
                        maxlength="100"
                        aria-label="Rename chat"
                        .value="${this._titleDraft}"
                        style="${inlineTitleInputStyle(headerIsLight)}"
                        @input="${this._onTitleDraftInput}"
                        @keydown="${this._onTitleDraftKeydown}"
                        @blur="${this._commitEditingTitle}"
                      />
                    `
                    : html`
                      <div
                        data-testid="title-text"
                        class="${this.credentials ? "title-editable" : ""}"
                        title="${this.credentials ? "Click to rename" : ""}"
                        @click="${this.credentials
                          ? this._startEditingTitle
                          : undefined}"
                        style="text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"
                      >
                        <span style="overflow:hidden;text-overflow:ellipsis">${this
                          .title}</span>${this.credentials
                          ? html`<span class="title-edit-icon">${faPen}</span>`
                          : nothing}
                      </div>
                    `}
                </div>
                ${this._renderHeaderInviteButton(headerIsLight)} ${this
                  ._renderHeaderMuteButton()} ${this
                  ._renderHeaderMenu()} ${this
                    .onClose
                  ? html`
                    <button
                      type="button"
                      data-testid="widget-close-button"
                      @click="${this.onClose}"
                      title="Close chat"
                      style="${headerButtonStyle}"
                      @mouseover="${this._hoverBtnIn}"
                      @mouseout="${this._hoverBtnOut}"
                    >
                      ${faTimes}
                    </button>
                  `
                  : nothing}
              </div>
            </div>
          `
          : nothing} ${this.voiceCallState !== "idle"
          ? html`
            <div
              style="background:${isDark
                ? "#2a2a2a"
                : "#e2e8f0"};padding:12px 16px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid ${isDark
                ? "#1a1a1a"
                : "#cbd5e1"}"
            >
              <div style="color:${isDark
                ? "#fff"
                : "#000"};font-weight:bold">${voiceCallLabel(
                  this.voiceCallState,
                  this.voiceCallDuration,
                )}</div>
              <div style="display:flex;gap:8px">
                ${this.voiceCallState === "active" && this.onToggleMute
                  ? html`
                    <button
                      type="button"
                      @click="${this.onToggleMute}"
                      style="background:${this.voiceCallMuted
                        ? "#ef4444"
                        : isDark
                        ? "#4b5563"
                        : "#cbd5e1"};color:${this.voiceCallMuted
                        ? "#fff"
                        : isDark
                        ? "#fff"
                        : "#000"};border:none;padding:6px 12px;border-radius:16px;cursor:pointer;display:flex;align-items:center;gap:6px"
                    >
                      ${this.voiceCallMuted
                        ? faMicrophoneSlash
                        : faMicrophone} ${this.voiceCallMuted
                        ? "Unmute"
                        : "Mute"}
                    </button>
                  `
                  : nothing} ${this.voiceCallState === "ringing" &&
                    this.onAcceptCall
                  ? html`
                    <button
                      type="button"
                      @click="${this.onAcceptCall}"
                      style="background:#22c55e;color:#fff;border:none;padding:6px 12px;border-radius:16px;cursor:pointer"
                    >
                      Accept
                    </button>
                  `
                  : nothing} ${(this.voiceCallState === "ringing" ||
                      this.voiceCallState === "active" ||
                      this.voiceCallState === "calling" ||
                      this.voiceCallState === "connecting") &&
                    this.onEndCall && this.onRejectCall
                  ? html`
                    <button
                      type="button"
                      @click="${this.voiceCallState === "ringing"
                        ? this.onRejectCall
                        : this.onEndCall}"
                      style="background:#ef4444;color:#fff;border:none;padding:6px 12px;border-radius:16px;cursor:pointer"
                    >
                      ${this.voiceCallState === "ringing"
                        ? "Reject"
                        : "End Call"}
                    </button>
                  `
                  : nothing}
              </div>
            </div>
          `
          : nothing}

        <audio data-remote-audio autoplay style="display:none"></audio>

        <div style="${messageAreaWrapperStyle}">
          <div
            data-testid="message-list"
            data-scrollable
            data-overscroll-state="idle"
            @touchstart="${this._onMessagesTouchStart}"
            @touchmove="${this._onMessagesTouchMove}"
            @touchend="${this._onMessagesTouchEnd}"
            @touchcancel="${this._onMessagesTouchCancel}"
            @wheel="${this._onMessagesWheel}"
            @pointerdown="${this._onMessagesPointerDown}"
            style="${messageContainerStyle(isDark, customColors)}"
          >
          <div
            data-content-inner
            style="display:flex;flex-direction:column;gap:8px;padding:12px ${messageListHorizontalPadding(
              this._isMobile,
            )} ${this._inputAreaHeight}px ${messageListHorizontalPadding(
              this._isMobile,
            )};flex-grow:1;width:100%;max-width:100%;box-sizing:border-box;min-width:0;${contentMaxWidthStyle(
              customColors,
            )}"
          >
            ${this.roomBanner && this.roomBanner !== nothing
              ? html`
                <div data-testid="room-banner-slot" style="${roomBannerSlotStyle}">
                  ${this.roomBanner}
                </div>
              `
              : nothing}
            ${this.isLoading ||
                (this.isSyncing && allMsgs.length === 0 &&
                  this.activeSpinners.length === 0 &&
                  this.activeProgress.length === 0 &&
                  this.activeStreams.length === 0)
              ? this.roomBanner && this.roomBanner !== nothing ? nothing : html`
                <div style="${centerFillStyle(isDark)}">${spinnerEl(
                  isDark,
                  customColors?.text,
                )}</div>
              `
              : allMsgs.length === 0 && this.activeSpinners.length === 0 &&
                  this.activeProgress.length === 0 &&
                  this.activeStreams.length === 0
              ? this.roomBanner && this.roomBanner !== nothing ? nothing : html`
                <div style="${centerFillStyle(isDark)}">
                  ${nonempty(this.suggestedMessages ?? [])
                    ? html`
                      <div style="${emptySuggestionsWrapStyle}">
                        <span
                          data-testid="empty-state"
                          style="${emptyHeadingStyle(
                            isDark,
                            customColors?.text,
                          )}"
                        >${this.emptyMessage ||
                          "How can I help you today?"}</span>
                        <div
                          data-testid="suggested-messages"
                          style="${suggestedGridStyle}"
                        >
                          ${map((item: SuggestedMessage) => {
                            const { label, text } = resolveSuggestedMessage(
                              item,
                            );
                            return html`
                              <button
                                type="button"
                                class="suggested-message-btn"
                                data-testid="suggested-message"
                                dir="${textDirection(label)}"
                                style="${suggestedMessageButtonStyle(
                                  isDark,
                                  customColors,
                                )}"
                                @click="${() =>
                                  this._sendSuggestedMessage(text)}"
                              >
                                ${label}
                              </button>
                            `;
                          })(this.suggestedMessages ?? [])}
                        </div>
                      </div>
                    `
                    : this.emptyMessage
                    ? html`
                      <span data-testid="empty-state">${this
                        .emptyMessage}</span>
                    `
                    : html`
                      <span data-testid="empty-state">No messages yet. Start the conversation!</span>
                    `}
                </div>
              `
              : html`
                ${repeat(
                  timeline,
                  (entry) => {
                    if (entry.kind === "message") return entry.msg.id;
                    if (entry.kind === "spinner") {
                      return entry.spinner.elementId;
                    }
                    if (entry.kind === "progress") {
                      return entry.progress.elementId;
                    }
                    if (entry.kind === "stream") return entry.stream.elementId;
                    return "typing";
                  },
                  (entry) =>
                    this._renderTimelineEntry(
                      entry,
                      customColors,
                      isDark,
                      quickReplyEntryId,
                      unreadDivider,
                    ),
                )} ${this._isSending
                  ? sendingIndicator(
                    sendingStatusText(this._sendingType),
                    customColors?.primary ?? defaultPrimary(isDark),
                    isDark,
                  )
                  : nothing}
              `}
          </div>
          </div>
        </div>

        ${this._showScrollDownButton
          ? html`
            <button
              class="scroll-down-btn"
              style="bottom:${this._inputAreaHeight + 16}px"
              @click="${() => this._scrollToBottom()}"
              title="Scroll to bottom"
            >
              ${faChevronDown}
            </button>
          `
          : nothing}

        <div
          data-input-area
          style="position:absolute;bottom:0;left:0;right:0;z-index:10"
        >
          ${renderTypingIndicatorOverlay(
            this.typingUsers,
            isDark,
            Boolean(
              reactionPreview || this._replyingTo || oversizedOffer ||
                !empty(this._pendingFiles) || this._isRecording,
            ),
            customColors,
          )}
          ${reactionPreview
            ? renderReactionPreviewBar({
              emoji: reactionPreview.emoji,
              remove: reactionPreview.remove,
              target: reactionPreview.target,
              isDark,
              custom: customColors,
            })
            : this._replyingTo
            ? renderReplyBar(
              this._replyingTo,
              isDark,
              () => {
                this._replyingTo = null;
              },
              customColors,
            )
            : nothing} ${oversizedOffer
            ? renderOversizedTextOfferBar({
              offer: oversizedOffer,
              isDark,
              custom: customColors,
              isSending: this._isSending,
              onSendAsTxt: () => this._handleSendOversizedAsTxt(oversizedOffer),
              onAttachAsTxt: () =>
                this._handleAttachOversizedAsTxt(oversizedOffer),
              onCutAndSend: () => this._handleCutAndSend(),
              onDismiss: oversizedOffer.confirmingSend
                ? () => {
                  this._confirmOversizedSend = false;
                }
                : undefined,
            })
            : nothing} ${!empty(this._pendingFiles)
            ? html`
              <div style="background:${inputBgColor}">
                <div style="display:flex;gap:8px;padding:8px 12px;flex-wrap:wrap;${contentMaxWidthStyle(
                  customColors,
                )}">
                  ${this._pendingFiles.map(
                    (f, i) =>
                      html`
                        <div
                          style="display:flex;align-items:center;gap:4px;padding:4px 8px;background:${isDark
                            ? "#2a2a2a"
                            : "#cbd5e1"};border-radius:4px;font-size:12px"
                        >
                          <span>${f.name || "Photo"}</span>
                          <button
                            type="button"
                            @click="${() => {
                              this._pendingFiles = this._pendingFiles.filter(
                                (_, j) => j !== i,
                              );
                            }}"
                            style="background:none;border:none;cursor:pointer;color:${isDark
                              ? "#9ca3af"
                              : "#64748b"};padding:2px"
                          >
                            &times;
                          </button>
                        </div>
                      `,
                  )}
                </div>
              </div>
            `
            : nothing} ${this._isRecording
            ? html`
              <div style="${recordingIndicatorStyle(isDark)}">
                <div style="display:flex;align-items:center;gap:8px">
                  <span
                    style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#ef4444;animation:pulse 1s infinite"
                  ></span>
                  <span>Recording... ${formatDuration(
                    this._recordingDuration,
                  )}</span>
                </div>
                ${this._isMobile && !this._isRecordingLocked
                  ? html`
                    <div style="display:flex;align-items:center;gap:16px;font-size:12px">
                      <span
                        style="opacity:${0.6 +
                          Math.min(
                            0.4,
                            Math.abs(this._swipeOffset.x) / 50,
                          )};transform:translateX(${Math.min(
                            0,
                            this._swipeOffset.x / 3,
                          )}px);transition:opacity 0.15s"
                      >← slide to cancel</span>
                      <span
                        style="opacity:${0.4 +
                          Math.min(
                            0.6,
                            Math.abs(this._swipeOffset.y) / 30,
                          )};transform:translateY(${Math.min(
                            0,
                            this._swipeOffset.y / 3,
                          )}px);transition:opacity 0.15s"
                      >↑ lock</span>
                    </div>
                  `
                  : nothing} ${this._isMobile && this._isRecordingLocked
                  ? html`
                    <div style="display:flex;gap:8px">
                      <button
                        type="button"
                        @click="${() => this._stopRecording(false)}"
                        style="background:rgba(255,255,255,0.2);border:none;border-radius:4px;padding:6px 14px;color:#fff;font-size:14px;font-weight:500"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        @click="${() => this._stopRecording(true)}"
                        style="background:rgba(255,255,255,0.3);border:none;border-radius:4px;padding:6px 14px;color:#fff;font-size:14px;font-weight:500"
                      >
                        Send
                      </button>
                    </div>
                  `
                  : nothing} ${!this._isMobile
                  ? html`
                    <button
                      type="button"
                      @click="${() => this._stopRecording(false)}"
                      style="background:rgba(255,255,255,0.2);border:none;border-radius:4px;padding:4px 12px;color:#fff;cursor:pointer;font-size:13px"
                    >
                      Cancel
                    </button>
                  `
                  : nothing}
              </div>
            `
            : nothing}

          <div style="${isTransparentInput(customColors)
            ? ""
            : `background:linear-gradient(to top, ${
              customColors?.background ?? (isDark ? "#0c0c0b" : "#f6f4ee")
            } 62%, transparent)`}">
            <div style="display:flex;align-items:flex-end;padding:${isTransparentInput(
                customColors,
              )
              ? "0"
              : "10px 14px calc(14px + env(safe-area-inset-bottom, 0px))"};gap:${isTransparentInput(
                customColors,
              )
              ? "0px"
              : "8px"};${customColors
                ?.inputMaxWidth
              ? `max-width:${customColors.inputMaxWidth};margin:0 auto;width:100%;box-sizing:border-box`
              : contentMaxWidthStyle(customColors)}">
              <input
                data-file-input
                type="file"
                multiple
                style="display:none"
                @change="${this._onFileChange}"
              />
              <input
                data-camera-input
                type="file"
                accept="image/*"
                capture="environment"
                style="display:none"
                @change="${this._onFileChange}"
              />
              <input
                data-image-input
                type="file"
                accept="image/*, video/*"
                multiple
                style="display:none"
                @change="${this._onFileChange}"
              />
              <div
                style="position:relative;flex-grow:1;display:flex;align-items:flex-end"
              >
                ${this._autocompleteState?.kind === "mention"
                  ? html`
                    <div
                      class="autocomplete-dropdown"
                      data-testid="mention-autocomplete"
                      style="${autocompleteDropdownStyle(
                        isDark,
                        customColors,
                      )}"
                    >
                      ${repeat(
                        this._autocompleteState.filtered,
                        (p) => p.publicSignKey,
                        (p, index) => {
                          const isSelected =
                            this._autocompleteState!.selectedIndex === index;
                          return html`
                            <div
                              style="${autocompleteItemStyle(
                                isSelected,
                                isDark,
                                customColors,
                              )}"
                              @click="${() => this._selectAutocompleteItem(p)}"
                              @mouseenter="${() => {
                                this._autocompleteState!.selectedIndex = index;
                                this.requestUpdate();
                              }}"
                            >
                              <chat-avatar
                                .image="${p.avatar}"
                                .name="${p.name}"
                                .baseColor="${avatarColor(
                                  p.publicSignKey,
                                  isDark,
                                )}"
                                .isDark="${isDark}"
                              ></chat-avatar>
                              <div style="display:flex;flex-direction:column;min-width:0;flex:1">
                                <div style="${autocompleteItemNameStyle(
                                  isDark,
                                  customColors,
                                )}">${p.name}</div>
                                <div style="${autocompleteItemKeyStyle(
                                  isDark,
                                  customColors,
                                )}">${compactPublicKey(p.publicSignKey)}</div>
                              </div>
                            </div>
                          `;
                        },
                      )}
                    </div>
                  `
                  : this._autocompleteState?.kind === "emoji"
                  ? html`
                    <div
                      class="autocomplete-dropdown"
                      data-testid="emoji-autocomplete"
                      style="${autocompleteDropdownStyle(
                        isDark,
                        customColors,
                      )}"
                    >
                      ${this._autocompleteState.reactionMode
                        ? html`
                          <div style="${autocompleteHeaderStyle(
                            isDark,
                            customColors,
                          )}">
                            ${this._autocompleteState.reactionMode === "remove"
                              ? "Remove reaction from"
                              : "React to"} ${this._reactionTargetMessage()
                              ?.authorName || "previous message"}
                          </div>
                        `
                        : nothing} ${repeat(
                          this._autocompleteState.items,
                          (entry) => entry.shortcode,
                          (entry, index) => {
                            const isSelected =
                              this._autocompleteState!.selectedIndex === index;
                            return html`
                              <div
                                data-testid="emoji-autocomplete-item"
                                data-shortcode="${entry.shortcode}"
                                style="${autocompleteItemStyle(
                                  isSelected,
                                  isDark,
                                  customColors,
                                )}"
                                @mousedown="${(e: Event) => e.preventDefault()}"
                                @click="${() =>
                                  this._selectEmojiAutocompleteItem(entry)}"
                                @mouseenter="${() => {
                                  this._autocompleteState!.selectedIndex =
                                    index;
                                  this.requestUpdate();
                                }}"
                              >
                                <span style="${emojiAutocompleteGlyphStyle}"
                                >${entry.emoji}</span>
                                <div style="display:flex;align-items:baseline;gap:8px;min-width:0;flex:1">
                                  <span style="${autocompleteItemNameStyle(
                                    isDark,
                                    customColors,
                                  )}">:${entry.shortcode}:</span>
                                  ${entry.aliases && entry.aliases.length > 0
                                    ? html`
                                      <span style="${autocompleteItemKeyStyle(
                                        isDark,
                                        customColors,
                                      )}">${entry.aliases[0]}</span>
                                    `
                                    : nothing}
                                </div>
                              </div>
                            `;
                          },
                        )}
                    </div>
                  `
                  : nothing} ${this.enableAttachments
                  ? html`
                    <div
                      data-attach-wrapper
                      style="position:absolute;right:${isTransparentInput(
                          customColors,
                        )
                        ? "0px"
                        : "12px"};top:50%;transform:translateY(-50%);z-index:100"
                    >
                      <button
                        data-testid="attach-button"
                        type="button"
                        @click="${this._toggleAttachMenu}"
                        style="${attachButtonStyle(isDark, customColors)}"
                        title="Attach"
                      >
                        ${faPaperclip}
                      </button>
                      ${this._showAttachMenu
                        ? html`
                          <div data-testid="attach-menu" style="${attachMenuStyle(
                            isDark,
                          )}">
                            <button
                              type="button"
                              @click="${this._onAttachCamera}"
                              style="${attachMenuItemStyle(isDark)}"
                              @mouseenter="${this._hoverAttachIn}"
                              @mouseleave="${this._hoverAttachOut}"
                            >
                              ${faCamera} Camera
                            </button>
                            <button
                              type="button"
                              @click="${this._onAttachImage}"
                              style="${attachMenuItemStyle(isDark)}"
                              @mouseenter="${this._hoverAttachIn}"
                              @mouseleave="${this._hoverAttachOut}"
                            >
                              ${faImage} Photo & Video
                            </button>
                            <button
                              type="button"
                              @click="${this._onAttachDocument}"
                              style="${attachMenuItemStyle(isDark)}"
                              @mouseenter="${this._hoverAttachIn}"
                              @mouseleave="${this._hoverAttachOut}"
                            >
                              ${faFile} Document
                            </button>
                            ${this.onSendLocation
                              ? html`
                                <button
                                  type="button"
                                  @click="${this._onAttachLocation}"
                                  style="${attachMenuItemStyle(isDark)}"
                                  @mouseenter="${this._hoverAttachIn}"
                                  @mouseleave="${this._hoverAttachOut}"
                                >
                                  ${faMapMarkerAlt} Location
                                </button>
                              `
                              : nothing}
                          </div>
                        `
                        : nothing}
                    </div>
                  `
                  : nothing}
                <textarea
                  data-testid="message-input"
                  dir="auto"
                  rows="1"
                  placeholder="Type a message..."
                  .value="${this._input}"
                  @input="${this._onTextareaInput}"
                  @paste="${this._onTextareaPaste}"
                  @click="${this._onTextareaClick}"
                  @keyup="${this._onTextareaKeyup}"
                  @blur="${() => this.onInputActivity?.()}"
                  @keydown="${this._onTextareaKeydown}"
                  style="${textareaStyle(
                    isDark,
                    customColors,
                    this.enableAttachments,
                    this._textareaHeight,
                    this._textareaOverflow,
                  )}"
                ></textarea>
              </div>
              <button
                data-testid="send-button"
                type="button"
                @mousedown="${(e: Event) => e.preventDefault()}"
                @click="${this._isMobile ? undefined : handleButtonClick}"
                @touchstart="${handleTouchStart}"
                @touchmove="${handleTouchMove}"
                @touchend="${handleTouchEnd}"
                @touchcancel="${handleTouchCancel}"
                style="${sendButtonStyle(
                  isDark,
                  customColors,
                )};display:${showActionBtn
                  ? "flex"
                  : "none"};border:${showStop || showSendBtn ||
                    isTransparentInput(customColors)
                  ? "none"
                  : `1px solid ${
                    inputBorderColor(isDark, customColors)
                  }`};background:${showStop
                  ? "#dc2626"
                  : showSendBtn
                  ? activePrimary
                  : inputBgColor};color:${showStop
                  ? "#fff"
                  : showSendBtn
                  ? (isLightColor(activePrimary, isDark) ? "#222" : "#fff")
                  : inputTextColor(
                    isDark,
                    customColors,
                  )};touch-action:none;position:relative;overflow:hidden"
                title="${showMic
                  ? (this._isMobile ? "Hold to record" : "Record audio")
                  : showStop
                  ? "Stop recording"
                  : "Send"}"
              >
                <span style="${iconTransition(
                  showMic,
                  true,
                )}">${faMicrophone}</span>
                <span style="${iconTransition(showStop)}">${faStop}</span>
                <span style="${iconTransition(
                  showSendBtn,
                )}">${faPaperPlane}</span>
              </button>
              ${customColors?.hideTitle ? this._renderBottomMenu() : nothing}
            </div>
            ${remaining < charCountThreshold
              ? html`
                <div style="${charCountStyle(isDark, remaining < 0)}">
                  ${remaining < 0
                    ? `${-remaining} characters over limit`
                    : `${remaining} characters remaining`}
                </div>
              `
              : nothing}
          </div>
        </div>
        ${this._fetchingMore
          ? html`
            <div style="${loadingStyle}">Loading more...</div>
          `
          : nothing}
      </div>
    `;
  }

  private _renderMessageEntry(
    entry: { msg: AbstracChatMessage; prevMsg?: AbstracChatMessage },
    quickReplyEntryId: string | null,
    unreadDivider: { firstUnreadMessageId: string; count: number } | null,
  ) {
    const isDark = this._effectiveDark;
    const { customColors } = this;
    const showUnreadDivider = unreadDivider !== null &&
      entry.msg.id === unreadDivider.firstUnreadMessageId;
    return html`
      ${showUnreadDivider
        ? renderUnreadMessagesDivider(unreadDivider.count, isDark)
        : nothing}
      <chat-message
        .msg="${entry.msg}"
        .prev="${entry.prevMsg}"
        .isOwn="${entry.msg.authorId === this.userId}"
        .hideQuickReplies="${entry.msg.id !== quickReplyEntryId}"
        .onDecryptAttachment="${this.onDecryptAttachment}"
        .localAttachmentUrls="${this._localAttachmentUrls}"
        .sessionStart="${this._sessionStart}"
        .onEdit="${this.onEdit && !entry.msg.id.startsWith("optimistic-")
          ? (newText: string) => this._handleEdit(entry.msg.id, newText)
          : undefined}"
        .onReact="${this.onReact && !entry.msg.id.startsWith("optimistic-")
          ? (emoji: string, remove?: boolean) =>
            this._handleReact(entry.msg.id, emoji, remove)
          : undefined}"
        .onReply="${() => this._handleReply(entry.msg.id)}"
        .userId="${this.userId}"
        .isMobile="${this._isMobile}"
        .onAvatarClick="${this.onAvatarClick}"
        .customColors="${customColors}"
        .isDark="${isDark}"
        .isGroupChat="${this.isGroupChat}"
        .isKeyboardSelected="${this._selectedMessageId === entry.msg.id}"
        @quick-reply="${(e: CustomEvent<{ text: string }>) =>
          this._handleQuickReply(e.detail.text, entry.msg.id)}"
        @edit-finished="${this._handleEditFinished}"
      ></chat-message>
    `;
  }

  private _renderTimelineEntry(
    entry: TimelineEntry,
    customColors: CustomColors | undefined,
    isDark: boolean,
    quickReplyEntryId: string | null,
    unreadDivider: { firstUnreadMessageId: string; count: number } | null,
  ) {
    if (entry.kind === "message") {
      return this._renderMessageEntry(entry, quickReplyEntryId, unreadDivider);
    }
    if (entry.kind === "spinner") {
      return renderSpinnerIndicator(
        entry.spinner,
        isDark,
        customColors?.hideNames,
        this.isGroupChat,
        customColors?.text,
      );
    }
    if (entry.kind === "progress") {
      return renderProgressIndicator(
        entry.progress,
        isDark,
        customColors?.hideNames,
        this.isGroupChat,
        customColors?.text,
      );
    }
    if (entry.kind === "typing") {
      return nothing;
    }
    const streamMsg: AbstracChatMessage = {
      id: entry.stream.elementId,
      authorId: entry.stream.authorPublicKey ?? entry.stream.authorName,
      authorName: entry.stream.authorName,
      authorAvatar: entry.stream.authorAvatar,
      text: entry.stream.text,
      timestamp: entry.stream.timestamp,
    };
    return html`
      <chat-message
        .msg="${streamMsg}"
        .prev="${entry.prevMsg}"
        .isOwn="${streamMsg.authorId === this.userId}"
        .streamActive="${entry.stream.active}"
        .hideQuickReplies="${entry.stream.elementId !== quickReplyEntryId}"
        .onDecryptAttachment="${this.onDecryptAttachment}"
        .sessionStart="${this._sessionStart}"
        .onAvatarClick="${this.onAvatarClick}"
        .customColors="${customColors}"
        .isDark="${isDark}"
        .isMobile="${this._isMobile}"
        .isGroupChat="${this.isGroupChat}"
        @quick-reply="${(e: CustomEvent<{ text: string }>) =>
          this._handleQuickReply(e.detail.text, entry.stream.elementId)}"
      ></chat-message>
    `;
  }
}

if (!customElements.get("chat-box")) {
  customElements.define("chat-box", ChatBox);
}
