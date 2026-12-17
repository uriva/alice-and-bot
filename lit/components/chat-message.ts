import { html, LitElement, nothing } from "lit";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import type { Attachment } from "../../protocol/src/clientApi.ts";
import {
  attachmentPrimaryColor,
  groupAvatarOffsetPx,
  isLightColor,
  messageBubbleColor,
  messageBubblePadding,
  messageBubbleRadius,
  messageParticipantColor,
  messageWrapMaxWidth,
  quoteBarColor,
  shouldShowAvatar,
  shouldShowName,
} from "./design.ts";
import "./chat-attachment.ts";
import "./chat-avatar.ts";
import {
  faCopy,
  faDownload,
  faEllipsisV,
  faHistory,
  faImage,
  faPen,
  faPhoneAlt,
  faReply,
  faShare,
  faSmile,
} from "./icons.ts";
import {
  fencedCodeHoverCss,
  highlightCss,
  renderMarkdown,
  secretBlurCss,
  textDirection,
} from "./markdown.ts";
import type {
  AbstracChatMessage,
  CustomColors,
  DiffPart,
  EditHistoryEntry,
  Reaction,
  ReplyQuote,
} from "./types.ts";
import {
  computeTimeAgo,
  copyToClipboard,
  downloadMedia,
  editWindowMs,
  eventOutside,
  formatEditTime,
  formatFullTimestamp,
  mediaFileName,
  nextVisibleText,
  shareMedia,
  successorText,
  wordDiff,
} from "./utils.ts";
import { empty } from "@uri/gamla";
import {
  applyEmojiPickerShadowPolish,
  computeMobileContextLayout,
  computeQuickBarPosition,
  ensureEmojiPickerLoaded,
  reactionPickerCss,
  type RectLike,
  renderEmojiPickerPanel,
  renderQuickEmojiBar,
} from "./reaction-picker.ts";
import { createMessageSwipeReplyController } from "./message-swipe-reply.ts";

const clearSelection = () => globalThis.getSelection?.()?.removeAllRanges();

const kebabHoverCss =
  `.msg-bubble .msg-kebab{opacity:0;transition:opacity .15s}.msg-bubble:hover .msg-kebab,.msg-kebab[data-open]{opacity:.7}`;

const kebabMenuStyle = (textColor: string) =>
  `background:transparent;border:none;cursor:pointer;padding:2px 4px;color:${textColor};border-radius:4px;display:flex;align-items:center`;

const dropdownMenuStyle = (isDark: boolean, rect: DOMRect) =>
  `position:fixed;top:${rect.bottom + 2}px;right:${
    globalThis.innerWidth - rect.right
  }px;background:${isDark ? "#141414" : "#fff"};border-radius:8px;box-shadow:${
    isDark ? "0 4px 12px #0008" : "0 4px 12px #0003"
  };z-index:10000;min-width:120px;overflow:hidden`;

const dropdownItemStyle = (isDark: boolean) =>
  `display:flex;align-items:center;gap:8px;width:100%;padding:8px 12px;background:transparent;border:none;cursor:pointer;font-size:13px;color:${
    isDark ? "#e5e7eb" : "#1a1a1a"
  };white-space:nowrap`;

const overlayStyle =
  "position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000";

const historyPopupStyle = (isDark: boolean) =>
  `background:${
    isDark ? "#1a1a1a" : "#fff"
  };border-radius:12px;padding:16px;max-width:400px;max-height:80vh;overflow:auto;border:1px solid ${
    isDark ? "#2a2a2a" : "#e5e7eb"
  };color:${isDark ? "#eee" : "#222"}`;

const historyEntryStyle = (isDark: boolean) =>
  `margin-bottom:8px;padding:8px;background:${
    isDark ? "#1a1a1a" : "#f9fafb"
  };border-radius:8px;opacity:0.8`;

const historyCurrentStyle = (isDark: boolean) =>
  `margin-bottom:12px;padding:8px;background:${
    isDark ? "#2a2a2a" : "#f3f4f6"
  };border-radius:8px`;

const historyCloseButtonStyle = (isDark: boolean) =>
  `margin-top:8px;padding:6px 12px;background:${
    isDark ? "#2a2a2a" : "#e5e7eb"
  };border:none;border-radius:6px;cursor:pointer;color:${
    isDark ? "#eee" : "#222"
  }`;

const editTextareaStyle =
  "width:100%;padding:6px;border-radius:8px;border:none;font-size:14px;resize:vertical;min-height:40px";

const saveButtonStyle = (isDark: boolean) =>
  `padding:4px 8px;border-radius:6px;border:none;background:${
    isDark ? "#2a2a2a" : "#e5e7eb"
  };cursor:pointer;font-size:12px`;

const cancelButtonStyle =
  "padding:4px 8px;border-radius:6px;border:none;background:transparent;cursor:pointer;font-size:12px;opacity:0.7";

const keyboardSelectedRowStyle = (isDark: boolean) =>
  `;border-radius:14px;padding:4px 6px;margin:-4px -6px;background:${
    isDark ? "rgba(125,162,207,0.12)" : "rgba(57,88,127,0.08)"
  };outline:1.5px solid ${
    isDark ? "rgba(125,162,207,0.45)" : "rgba(57,88,127,0.38)"
  };outline-offset:1px;transition:background 0.15s,outline-color 0.15s`;

const keyboardHintBarStyle = (isDark: boolean) =>
  `display:inline-flex;align-items:center;gap:6px;margin-top:4px;padding:2px 8px;border-radius:999px;font-size:11px;background:${
    isDark ? "#1e1d1a" : "#f3f1ea"
  };border:1px solid ${isDark ? "#2e2d28" : "#dcd8cc"};color:${
    isDark ? "#b8b2a6" : "#5a564f"
  };user-select:none`;

const keyboardHintKeyStyle = (isDark: boolean) =>
  `font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;padding:0 4px;border-radius:4px;background:${
    isDark ? "#2c2b26" : "#e5e1d6"
  };color:${isDark ? "#f3f1ea" : "#181715"}`;

const longPressHighlightCss =
  `@keyframes msg-highlight-light{0%{box-shadow:0 1px 3px rgba(24,23,21,0.08);filter:brightness(1)}100%{box-shadow:0 0 0 1px rgba(24,23,21,0.10),0 10px 26px rgba(24,23,21,0.18),0 2px 8px rgba(24,23,21,0.10);filter:brightness(0.96)}}@keyframes msg-highlight-dark{0%{box-shadow:0 1px 2px rgba(0,0,0,0.28);filter:brightness(1)}100%{box-shadow:0 0 0 1px rgba(255,255,255,0.18),0 10px 28px rgba(0,0,0,0.55),0 2px 8px rgba(0,0,0,0.32);filter:brightness(1.10)}}`;

const longPressHighlightDelayMs = 120;
const longPressTriggerDelayMs = 420;
const longPressMoveSlopPx = 8;
const sheetDismissThresholdPx = 72;

const msgEntranceCss =
  `@keyframes msg-enter{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}`;

const swipeReplyCss =
  `.msg-swipe-content{display:flex;gap:6px;align-items:flex-start;flex-direction:row;min-width:0;width:100%}.msg-swipe-content-own{flex-direction:row-reverse}[data-swipe-reply-badge]{position:absolute;right:6px;top:50%;width:32px;height:32px;pointer-events:none;opacity:0;transform:translate3d(12px,-50%,0) scale(0.6);display:flex;align-items:center;justify-content:center}[data-swipe-reply-badge-inner]{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;box-sizing:border-box;transition:background-color 140ms ease,color 140ms ease,border-color 140ms ease}[data-swipe-reply-badge][data-armed="true"] [data-swipe-reply-badge-inner]{background:var(--swipe-reply-armed-bg) !important;color:var(--swipe-reply-armed-fg) !important;border-color:transparent !important}`;

const swipeReplyBadgeInnerStyle = (
  isDark: boolean,
  customColors: CustomColors | undefined,
) => {
  const armedBg = quoteBarColor(isDark, customColors);
  const armedFg = isLightColor(armedBg, isDark) ? "#181715" : "#ffffff";
  const bg = isDark ? "rgba(255,255,255,0.10)" : "rgba(24,23,21,0.08)";
  const border = isDark ? "rgba(255,255,255,0.10)" : "rgba(24,23,21,0.08)";
  const fg = isDark ? "#d6d3cb" : "#57534e";
  return `background:${bg};color:${fg};border:1px solid ${border};--swipe-reply-armed-bg:${armedBg};--swipe-reply-armed-fg:${armedFg}`;
};

const liveCursorCss =
  `@keyframes msg-live-cursor{0%,100%{opacity:.35;transform:scaleY(.9)}50%{opacity:1;transform:scaleY(1)}}`;

const streamTickMs = 20;

const liveCursorHtml = (isDark: boolean) =>
  `<span aria-hidden="true" style="display:inline-block;width:2px;height:1.05em;margin-inline-start:2px;border-radius:999px;vertical-align:-0.12em;background:${
    isDark ? "#ffffffcc" : "#111111aa"
  };animation:msg-live-cursor .9s ease-in-out infinite"></span>`;

const injectCursorAtEnd = (html: string, cursor: string) => {
  const i = html.lastIndexOf("</div>");
  return i === -1 ? html + cursor : html.slice(0, i) + cursor + html.slice(i);
};

const mobileContextOverlayStyle =
  "position:fixed;inset:0;background:rgba(0,0,0,0.38);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);z-index:999;animation:emoji-fade-in .16s ease-out;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent";

export const mobileContextMenuStyle = (
  isDark: boolean,
  top: number,
  left: number,
  width = 236,
) => {
  const bg = isDark ? "#1c1b19" : "#ffffff";
  const border = isDark ? "rgba(255,255,255,0.10)" : "rgba(24,23,21,0.09)";
  const shadow = isDark
    ? "0 14px 40px rgba(0,0,0,0.58),0 2px 10px rgba(0,0,0,0.32)"
    : "0 12px 36px rgba(24,23,21,0.18),0 2px 8px rgba(24,23,21,0.07)";
  return `position:fixed;top:${top}px;left:${left}px;width:${width}px;background:${bg};border:1px solid ${border};border-radius:16px;padding:4px 0;box-shadow:${shadow};overflow:hidden;z-index:10001;animation:emoji-popover-in .18s cubic-bezier(0.16, 1, 0.3, 1);user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent`;
};

export const mobileContextEmojiRowStyle = (isDark: boolean) =>
  `display:inline-flex;align-items:center;gap:3px;padding:5px 8px;border-radius:999px;background:${
    isDark ? "#1c1b19" : "#ffffff"
  };border:1px solid ${
    isDark ? "rgba(255,255,255,0.10)" : "rgba(24,23,21,0.09)"
  };user-select:none;-webkit-user-select:none;-webkit-touch-callout:none`;

const mobileContextActionStyle = (isDark: boolean, withDivider: boolean) =>
  `display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;height:46px;padding:0 16px;background:transparent;border:none;${
    withDivider
      ? `border-bottom:1px solid ${
        isDark ? "rgba(255,255,255,0.07)" : "rgba(24,23,21,0.06)"
      };`
      : ""
  }cursor:pointer;font-size:15px;font-weight:450;color:${
    isDark ? "#f3f1ea" : "#181715"
  };user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;outline:none`;

const mobileActionIconStyle = (isDark: boolean) =>
  `display:inline-flex;align-items:center;justify-content:center;font-size:15px;color:${
    isDark ? "#a8a29e" : "#6b665d"
  }`;

const smileyTriggerCss =
  `.msg-wrap .msg-smiley-trigger{opacity:0;transition:opacity .15s}.msg-wrap:hover .msg-smiley-trigger,.msg-smiley-trigger[data-open]{opacity:1}`;

const smileyTriggerStyle = (isDark: boolean, isOwn: boolean) =>
  `position:absolute;${
    isOwn ? "left:-36px" : "right:-36px"
  };top:calc(50% - 18px);transform:translateY(-50%);background:${
    isDark ? "#1c1b19" : "#fff"
  };border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;cursor:pointer;border:1px solid ${
    isDark ? "rgba(255,255,255,0.08)" : "rgba(24,23,21,0.07)"
  };box-shadow:${
    isDark ? "0 2px 6px rgba(0,0,0,0.4)" : "0 1px 4px rgba(24,23,21,0.08)"
  };color:${isDark ? "#a8a29e" : "#6b665d"};font-size:17px;padding:0`;

const spotlightBubbleStyle = (isDark: boolean) =>
  `;position:relative;z-index:1000;box-shadow:${
    isDark
      ? "0 0 0 1px rgba(255,255,255,0.14),0 14px 36px rgba(0,0,0,0.62)"
      : "0 0 0 1px rgba(24,23,21,0.08),0 12px 32px rgba(24,23,21,0.22)"
  }`;

export const reactionBtnStyle =
  "background:transparent;border:none;cursor:pointer;font-size:16px;padding:2px 3px;line-height:1;border-radius:4px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;outline:none";

const reactionPillStyle = (isDark: boolean, isActive: boolean) =>
  `display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:999px;font-size:12px;cursor:pointer;border:1px solid ${
    isActive
      ? (isDark ? "#4a4740" : "#c7c2b6")
      : (isDark ? "#292824" : "#e7e4dc")
  };background:${
    isActive
      ? (isDark ? "#262521" : "#ebe8df")
      : (isDark ? "#171614" : "#faf9f5")
  };color:${
    isDark ? "#f3f1ea" : "#181715"
  };user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;outline:none`;

const diffPartStyle = (kind: DiffPart["kind"], isDark: boolean) =>
  kind === "add"
    ? `background:${isDark ? "#16532e" : "#d4edda"};color:${
      isDark ? "#6ee7b7" : "#155724"
    }`
    : kind === "del"
    ? `background:${isDark ? "#5c1d1d" : "#f8d7da"};color:${
      isDark ? "#fca5a5" : "#721c24"
    };text-decoration:line-through`
    : "";

const renderDiff = (parts: DiffPart[], isDark: boolean) =>
  parts.map(
    (p) =>
      html`
        <span style="${diffPartStyle(p.kind, isDark)}">${p.text}</span>
      `,
  );

const renderEditHistory = (
  edits: EditHistoryEntry[],
  currentText: string,
  isDark: boolean,
  onClose: () => void,
) =>
  html`
    <div style="${overlayStyle}" @click="${onClose}">
      <div style="${historyPopupStyle(isDark)}" @click="${(e: Event) =>
        e.stopPropagation()}">
        <div style="font-weight:bold;margin-bottom:12px">Edit History</div>
        <div style="${historyCurrentStyle(isDark)}">
          <div style="font-size:10px;opacity:0.7">Current</div>
          <div>${currentText}</div>
        </div>
        ${edits.map(
          (edit, i) =>
            html`
              <div style="${historyEntryStyle(isDark)}">
                <div style="font-size:10px;opacity:0.7">${formatEditTime(
                  edit.timestamp,
                )}</div>
                <div>${renderDiff(
                  wordDiff(edit.text, successorText(edits, currentText, i)),
                  isDark,
                )}</div>
              </div>
            `,
        )}
        <button type="button" @click="${onClose}" style="${historyCloseButtonStyle(
          isDark,
        )}">
          Close
        </button>
      </div>
    </div>
  `;

const replyTriggerStyle = (isDark: boolean, isOwn: boolean) =>
  `position:absolute;${
    isOwn ? "left:-36px" : "right:-36px"
  };top:calc(50% + 20px);transform:translateY(-50%);background:${
    isDark ? "#1a1a1a" : "#fff"
  };border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;border:none;box-shadow:${
    isDark ? "0 1px 4px #0006" : "0 1px 4px #0002"
  };color:${isDark ? "#aaa" : "#666"};font-size:13px;padding:0`;

const renderQuotedMessage = (
  reply: ReplyQuote,
  isDark: boolean,
  customColors: CustomColors | undefined,
  bubbleTextColor: string,
) => {
  const barColor = quoteBarColor(isDark, customColors);
  return html`
    <div
      style="margin-bottom:4px;padding:6px 8px;border-radius:6px;border-left:3px solid ${barColor};background:${isDark
        ? "rgba(255,255,255,0.06)"
        : "rgba(0,0,0,0.05)"};cursor:pointer;user-select:none;-webkit-user-select:none"
    >
      <div
        style="font-size:11px;font-weight:600;color:${barColor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis"
      >
        ${reply.authorName}
      </div>
      <div
        style="font-size:12px;color:${bubbleTextColor};opacity:0.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:250px"
      >
        ${reply.text || "Attachment"}
      </div>
    </div>
  `;
};

type GroupedReaction = { emoji: string; count: number; hasOwn: boolean };

const groupReactions =
  (userId: string) => (reactions: Reaction[]): GroupedReaction[] => {
    const map = new Map<string, { count: number; hasOwn: boolean }>();
    reactions.forEach((r) => {
      const entry = map.get(r.emoji) ?? { count: 0, hasOwn: false };
      entry.count++;
      if (r.authorId === userId) entry.hasOwn = true;
      map.set(r.emoji, entry);
    });
    return Array.from(map.entries()).map(([emoji, { count, hasOwn }]) => ({
      emoji,
      count,
      hasOwn,
    }));
  };

const renderReactionPills = (
  groups: GroupedReaction[],
  isDark: boolean,
  onToggle: (emoji: string) => void,
) =>
  html`
    <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">
      ${groups.map(
        ({ emoji, count, hasOwn }) =>
          html`
            <button
              type="button"
              @click="${() => onToggle(emoji)}"
              style="${reactionPillStyle(isDark, hasOwn)}"
              title="${hasOwn ? "Remove reaction" : "React"}"
            >
              <span>${emoji}</span>
              <span style="font-size:11px">${count}</span>
            </button>
          `,
      )}
    </div>
  `;

type MobileActionItem = {
  icon: unknown;
  label: string;
  onClick: () => void;
};

const renderMobileContextCard = ({
  isDark,
  top,
  left,
  width,
  actions,
}: {
  isDark: boolean;
  top: number;
  left: number;
  width: number;
  actions: readonly MobileActionItem[];
}) =>
  html`
    <div
      data-testid="mobile-context-menu"
      style="${mobileContextMenuStyle(isDark, top, left, width)}"
      @click="${(e: Event) => e.stopPropagation()}"
    >
      ${actions.map(
        (item, idx) =>
          html`
            <button
              type="button"
              class="msg-mobile-action"
              @click="${item.onClick}"
              style="${mobileContextActionStyle(
                isDark,
                idx < actions.length - 1,
              )}"
            >
              <span>${item.label}</span>
              <span style="${mobileActionIconStyle(isDark)}">${item.icon}</span>
            </button>
          `,
      )}
    </div>
  `;

const resolveTargetMedia = (
  target: EventTarget | null,
  msg: AbstracChatMessage,
  host: HTMLElement,
) => {
  const el = target instanceof HTMLElement ? target : null;
  const imgEl = el?.closest("img");
  if (imgEl && imgEl.src) {
    return {
      type: "image" as const,
      src: imgEl.src,
      name: imgEl.alt || "image.png",
    };
  }
  const videoEl = el?.closest("video") ||
    el?.closest("chat-video-player")?.querySelector("video");
  const videoSrc = videoEl?.currentSrc || videoEl?.src ||
    videoEl?.querySelector("source")?.src;
  if (videoSrc) {
    return {
      type: "video" as const,
      src: videoSrc,
      name: mediaFileName(videoSrc),
    };
  }
  const videoAttachment = msg.attachments?.find((a) => a.type === "video");
  if (videoAttachment) {
    const player = host.querySelector("chat-video-player");
    const src = player?.getAttribute("src") ||
      player?.querySelector("video")?.currentSrc || "";
    if (src) return { type: "video" as const, src, name: videoAttachment.name };
  }
  return null;
};

export class ChatMessage extends LitElement {
  static override properties = {
    msg: { attribute: false },
    prev: { attribute: false },
    isOwn: { type: Boolean },
    onDecryptAttachment: { attribute: false },
    localAttachmentUrls: { attribute: false },
    sessionStart: { type: Number },
    onEdit: { attribute: false },
    onReact: { attribute: false },
    onReply: { attribute: false },
    userId: { attribute: false },
    onAvatarClick: { attribute: false },
    customColors: { attribute: false },
    isDark: { type: Boolean },
    isMobile: { type: Boolean },
    isGroupChat: { type: Boolean },
    streamActive: { type: Boolean },
    hideQuickReplies: { type: Boolean },
    isKeyboardSelected: { type: Boolean },
    _isEditing: { state: true },
    _editText: { state: true },
    _showHistory: { state: true },
    _menuOpen: { state: true },
    _timeAgo: { state: true },
    _showEmojiPicker: { state: true },
    _showQuickEmojis: { state: true },
    _showMobileContext: { state: true },
    _longPressActive: { state: true },
    _selectedMedia: { state: true },
    _touchY: { state: true },
    _touchX: { state: true },
    _anchorRect: { state: true },
    _sheetDragY: { state: true },
  };

  declare msg: AbstracChatMessage;
  declare prev: AbstracChatMessage | undefined;
  declare isOwn: boolean;
  declare onDecryptAttachment: ((url: string) => Promise<string>) | undefined;
  declare localAttachmentUrls: ReadonlyMap<Attachment, string> | undefined;
  declare sessionStart: number;
  declare onEdit: ((newText: string) => void) | undefined;
  declare onReact: ((emoji: string, remove?: boolean) => void) | undefined;
  declare onReply: (() => void) | undefined;
  declare userId: string;
  declare onAvatarClick: ((authorId: string) => void) | undefined;
  declare customColors: CustomColors | undefined;
  declare isDark: boolean;
  declare isMobile: boolean;
  declare isGroupChat: boolean;
  declare streamActive: boolean;
  declare hideQuickReplies: boolean;
  declare isKeyboardSelected: boolean;

  declare private _isEditing: boolean;
  declare private _editText: string;
  declare private _showHistory: boolean;
  declare private _menuOpen: boolean;
  declare private _timeAgo: string;
  declare private _showEmojiPicker: boolean;
  declare private _showQuickEmojis: boolean;
  declare private _showMobileContext: boolean;
  declare private _longPressActive: boolean;
  declare private _selectedMedia: {
    type: "image" | "video";
    src: string;
    name: string;
  } | null;
  declare private _touchY: number;
  declare private _touchX: number;
  declare private _anchorRect: RectLike;
  declare private _sheetDragY: number;
  declare private _visibleText: string;
  private _streamTimer = 0;
  private _timeInterval = 0;
  private _btnEl: HTMLButtonElement | null = null;
  private _menuEl: HTMLDivElement | null = null;
  private _outsideClickHandler: ((e: MouseEvent) => void) | null = null;
  private _longPressTimer = 0;
  private _longPressHighlightTimer = 0;
  private _sheetDragStartY = 0;
  private _emojiPickerFocused = false;
  private _swipeReply = createMessageSwipeReplyController({
    getElements: () => ({
      row: this.querySelector<HTMLElement>('[data-testid="message"]'),
      content: this.querySelector<HTMLElement>("[data-swipe-reply-content]"),
      badge: this.querySelector<HTMLElement>("[data-swipe-reply-badge]"),
    }),
    canSwipe: () =>
      this.isMobile &&
      Boolean(this.onReply) &&
      !this._isEditing &&
      !this._showMobileContext &&
      !this._showEmojiPicker &&
      !this._showHistory,
    onLockHorizontal: () => this._longPressEnd(),
    onCommitReply: () => this.onReply?.(),
  });

  constructor() {
    super();
    this.isOwn = false;
    this.sessionStart = 0;
    this.isDark = false;
    this.isMobile = false;
    this.isGroupChat = false;
    this.streamActive = false;
    this.hideQuickReplies = false;
    this.isKeyboardSelected = false;
    this.userId = "";
    this._isEditing = false;
    this._editText = "";
    this._showHistory = false;
    this._menuOpen = false;
    this._timeAgo = "";
    this._showEmojiPicker = false;
    this._showQuickEmojis = false;
    this._showMobileContext = false;
    this._longPressActive = false;
    this._selectedMedia = null;
    this._touchY = 0;
    this._touchX = 0;
    this._anchorRect = {
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      width: 0,
      height: 0,
    };
    this._sheetDragY = 0;
    this._visibleText = "";
  }

  override createRenderRoot() {
    return this;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.style.display = "block";
    this.style.width = "100%";
    this.style.minWidth = "0";
    this._updateTimeAgo();
    this._timeInterval = globalThis.setInterval(
      () => this._updateTimeAgo(),
      30000,
    ) as unknown as number;
    this.addEventListener("click", this._swipeReply.onClickCapture, true);
    this.addEventListener("click", this._handleCopyCode);
    this.addEventListener("click", this._handleQuickReplyClick);
    this.addEventListener("copy", this._handleCopy);
    this._syncVisibleText();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timeInterval);
    clearTimeout(this._streamTimer);
    clearTimeout(this._longPressTimer);
    clearTimeout(this._longPressHighlightTimer);
    this._swipeReply.reset();
    this._removeQuickEmojiListeners();
    this._removeOutsideClick();
    this.removeEventListener("click", this._swipeReply.onClickCapture, true);
    this.removeEventListener("click", this._handleCopyCode);
    this.removeEventListener("click", this._handleQuickReplyClick);
    this.removeEventListener("copy", this._handleCopy);
  }

  private _handleQuickReplyClick = (e: Event) => {
    const btn = (e.target as HTMLElement).closest?.(
      ".chat-quick-reply-btn",
    ) as HTMLElement | null;
    if (!btn) return;
    e.stopPropagation();
    const text = btn.textContent?.trim() || "";
    const id = btn.getAttribute("data-button-id") || text;
    this.dispatchEvent(
      new CustomEvent("quick-reply", {
        detail: { text, id },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _handleCopyCode = (e: Event) => {
    const btn = (e.target as HTMLElement).closest?.(
      '[data-testid="copy-code-button"]',
    );
    if (!btn) return;
    const codeEl = btn.closest(".fenced-code-wrap")?.querySelector("code");
    if (codeEl) copyToClipboard(codeEl.textContent ?? "");
  };

  private _handleCopy = (e: ClipboardEvent) => {
    const selection = globalThis.getSelection();
    if (!selection) return;
    const text = selection.toString();
    const cleaned = text
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/^\n+|\n+$/g, "");
    e.clipboardData?.setData("text/plain", cleaned);
    e.preventDefault();
  };

  private _updateTimeAgo() {
    this._timeAgo = computeTimeAgo(this.msg.timestamp);
  }

  private _scheduleStreamTick = () => {
    clearTimeout(this._streamTimer);
    const target = this.msg.text;
    if (this._visibleText === target) return;
    this._streamTimer = globalThis.setTimeout(() => {
      const next = nextVisibleText(target, this._visibleText);
      if (next !== this._visibleText) {
        this._visibleText = next;
        this.requestUpdate();
      }
      this._scheduleStreamTick();
    }, streamTickMs) as unknown as number;
  };

  private _syncVisibleText = () => {
    if (!this.streamActive) {
      if (
        this._visibleText &&
        this._visibleText !== this.msg.text &&
        this.msg.text.startsWith(this._visibleText)
      ) {
        this._scheduleStreamTick();
        return;
      }
      this._visibleText = this.msg.text;
      clearTimeout(this._streamTimer);
      return;
    }
    if (!this.msg.text.startsWith(this._visibleText)) {
      this._visibleText = "";
    }
    this._scheduleStreamTick();
  };

  override willUpdate(changed: Map<PropertyKey, unknown>) {
    if (changed.has("msg") || changed.has("streamActive")) {
      this._syncVisibleText();
    }
  }

  private _removeOutsideClick() {
    if (this._outsideClickHandler) {
      document.removeEventListener("mousedown", this._outsideClickHandler);
      this._outsideClickHandler = null;
    }
  }

  private _toggleMenu = () => {
    this._menuOpen = !this._menuOpen;
    if (this._menuOpen) {
      this._outsideClickHandler = (e: MouseEvent) => {
        if (
          this._menuEl && this._btnEl &&
          eventOutside(e, this._menuEl, this._btnEl)
        ) {
          this._menuOpen = false;
          this._removeOutsideClick();
        }
      };
      document.addEventListener("mousedown", this._outsideClickHandler);
    } else {
      this._removeOutsideClick();
    }
  };

  public startEdit = (): boolean => {
    if (
      !this.isOwn || !this.onEdit ||
      Date.now() - this.msg.timestamp >= editWindowMs
    ) {
      return false;
    }
    this._startEdit();
    return true;
  };

  private _readAnchorRect = (): RectLike => {
    const bubble = this.querySelector(".msg-bubble");
    if (bubble) {
      const r = bubble.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return {
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
        };
      }
    }
    return {
      top: this._touchY,
      bottom: this._touchY,
      left: this._touchX,
      right: this._touchX,
      width: 0,
      height: 0,
    };
  };

  private _removeQuickEmojiListeners = () => {
    document.removeEventListener("mousedown", this._dismissQuickEmojis);
    globalThis.removeEventListener(
      "scroll",
      this._dismissQuickEmojisOnScroll,
      true,
    );
    globalThis.removeEventListener("resize", this._dismissQuickEmojisOnScroll);
  };

  private _addQuickEmojiListeners = () => {
    requestAnimationFrame(() => {
      if (!this._showQuickEmojis) return;
      document.addEventListener("mousedown", this._dismissQuickEmojis);
      globalThis.addEventListener(
        "scroll",
        this._dismissQuickEmojisOnScroll,
        true,
      );
      globalThis.addEventListener("resize", this._dismissQuickEmojisOnScroll);
    });
  };

  private _openFullEmojiPicker = () => {
    this._anchorRect = this._readAnchorRect();
    this._showQuickEmojis = false;
    this._removeQuickEmojiListeners();
    this._showMobileContext = false;
    this._selectedMedia = null;
    this._sheetDragY = 0;
    this._emojiPickerFocused = false;
    this._showEmojiPicker = true;
    ensureEmojiPickerLoaded();
  };

  private _closeFullEmojiPicker = () => {
    this._showEmojiPicker = false;
    this._sheetDragY = 0;
    this._emojiPickerFocused = false;
  };

  private _toggleQuickEmojis = () => {
    if (this._showQuickEmojis) {
      this._showQuickEmojis = false;
      this._removeQuickEmojiListeners();
      return;
    }
    this._anchorRect = this._readAnchorRect();
    this._showQuickEmojis = true;
    ensureEmojiPickerLoaded();
    this._addQuickEmojiListeners();
  };

  public openReactionPicker = (): boolean => {
    if (!this.onReact) return false;
    this._openFullEmojiPicker();
    return true;
  };

  public toggleReaction = (emoji: string): void => {
    this._toggleReaction(emoji);
  };

  public dismissActivePopup = (): boolean => {
    if (this._showEmojiPicker) {
      this._closeFullEmojiPicker();
      return true;
    }
    if (this._showQuickEmojis) {
      this._showQuickEmojis = false;
      this._removeQuickEmojiListeners();
      return true;
    }
    if (this._showHistory) {
      this._showHistory = false;
      return true;
    }
    if (this._isEditing) {
      this._cancelEdit();
      return true;
    }
    if (this._menuOpen) {
      this._menuOpen = false;
      this._removeOutsideClick();
      return true;
    }
    if (this._showMobileContext) {
      this._closeMobileContext();
      return true;
    }
    return false;
  };

  private _dispatchEditFinished() {
    this.dispatchEvent(
      new CustomEvent("edit-finished", { bubbles: true, composed: true }),
    );
  }

  private _startEdit = () => {
    this._menuOpen = false;
    this._removeOutsideClick();
    this._editText = this.msg.text;
    this._isEditing = true;
    this.updateComplete.then(() => {
      const textarea = this.querySelector<HTMLTextAreaElement>(
        '[data-testid="edit-message-input"]',
      );
      if (textarea) {
        textarea.focus();
        textarea.selectionStart = textarea.value.length;
        textarea.selectionEnd = textarea.value.length;
      }
    }).catch(() => {});
  };

  private _cancelEdit = () => {
    this._isEditing = false;
    this._editText = this.msg.text;
    this._dispatchEditFinished();
  };

  private _submitEdit = () => {
    if (
      this._editText.trim() && this._editText !== this.msg.text && this.onEdit
    ) {
      this.onEdit(this._editText);
    }
    this._isEditing = false;
    this._dispatchEditFinished();
  };

  private _onEditKeydown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      this._cancelEdit();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !this.isMobile) {
      e.preventDefault();
      this._submitEdit();
    }
  };

  private _hoverIn = (e: Event) => {
    const bg = this.isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)";
    (e.currentTarget as HTMLElement).style.background = bg;
  };

  private _hoverOut = (e: Event) => {
    (e.currentTarget as HTMLElement).style.background = "transparent";
  };

  private _toggleReaction = (emoji: string) => {
    if (!this.onReact) return;
    const hasOwn = (this.msg.reactions ?? []).some(
      (r) => r.emoji === emoji && r.authorId === this.userId,
    );
    this.onReact(emoji, hasOwn || undefined);
    this._showQuickEmojis = false;
    this._removeQuickEmojiListeners();
  };

  private _longPressStart = (e: TouchEvent) => {
    if (!this.isMobile) return;
    const target = e.target;
    if (
      target instanceof HTMLElement &&
      target.closest("button, a, input, textarea")
    ) {
      return;
    }
    clearTimeout(this._longPressTimer);
    clearTimeout(this._longPressHighlightTimer);
    this._touchY = e.touches[0]?.clientY ?? 0;
    this._touchX = e.touches[0]?.clientX ?? 0;
    this._selectedMedia = resolveTargetMedia(target, this.msg, this);

    this._longPressHighlightTimer = globalThis.setTimeout(() => {
      this._longPressActive = true;
    }, longPressHighlightDelayMs) as unknown as number;

    this._longPressTimer = globalThis.setTimeout(() => {
      this._longPressActive = false;
      this._anchorRect = this._readAnchorRect();
      this._showMobileContext = true;
      clearSelection();
      globalThis.navigator?.vibrate?.(12);
      if (this.onReact) ensureEmojiPickerLoaded();
    }, longPressTriggerDelayMs) as unknown as number;
  };

  private _longPressMove = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) {
      this._longPressEnd();
      return;
    }
    if (
      Math.hypot(touch.clientX - this._touchX, touch.clientY - this._touchY) >
        longPressMoveSlopPx
    ) {
      this._longPressEnd();
    }
  };

  private _longPressEnd = () => {
    clearTimeout(this._longPressTimer);
    clearTimeout(this._longPressHighlightTimer);
    this._longPressActive = false;
    if (this._showMobileContext) {
      clearSelection();
    } else {
      this._selectedMedia = null;
    }
  };

  private _dismissQuickEmojis = (e: MouseEvent) => {
    const target = e.target;
    if (
      target instanceof Element &&
      (target.closest(".msg-quick-emojis") ||
        target.closest(".msg-smiley-trigger"))
    ) {
      return;
    }
    this._showQuickEmojis = false;
    this._removeQuickEmojiListeners();
  };

  private _dismissQuickEmojisOnScroll = () => {
    if (!this._showQuickEmojis) return;
    this._showQuickEmojis = false;
    this._removeQuickEmojiListeners();
  };

  private _sheetTouchStart = (e: TouchEvent) => {
    this._sheetDragStartY = e.touches[0]?.clientY ?? 0;
    this._sheetDragY = 0;
  };

  private _sheetTouchMove = (e: TouchEvent) => {
    const y = e.touches[0]?.clientY ?? this._sheetDragStartY;
    this._sheetDragY = Math.max(0, y - this._sheetDragStartY);
  };

  private _sheetTouchEnd = () => {
    if (this._sheetDragY >= sheetDismissThresholdPx) {
      this._closeFullEmojiPicker();
      return;
    }
    this._sheetDragY = 0;
  };

  private _closeMobileContext = () => {
    this._showMobileContext = false;
    this._selectedMedia = null;
    clearSelection();
  };

  private _shareSelectedMedia = async () => {
    if (!this._selectedMedia) return;
    const { src, name, type } = this._selectedMedia;
    this._closeMobileContext();
    await shareMedia({
      src,
      name,
      fallbackTitle: type === "video" ? "Video" : "Image",
    });
  };

  private _downloadSelectedMedia = async () => {
    if (!this._selectedMedia) return;
    const { src, name } = this._selectedMedia;
    this._closeMobileContext();
    await downloadMedia({ src, name });
  };

  private _copyText = () => {
    copyToClipboard(this.msg.text);
    this._closeMobileContext();
  };

  override render() {
    const {
      authorId,
      authorName,
      authorAvatar,
      text,
      timestamp,
      attachments,
      editHistory,
      callDetails,
    } = this.msg;
    const { isDark, isOwn, customColors } = this;
    const isStartOfSequence = !this.prev ||
      this.prev.authorId !== authorId;
    const baseColor = messageBubbleColor({ isOwn, isDark, customColors });
    const participantColor = messageParticipantColor({
      isGroupChat: this.isGroupChat,
      isDark,
      customColors,
      authorId,
    });
    const noBubble = Boolean(!isOwn && customColors?.hideOtherBubble);
    const showAvatar = shouldShowAvatar({
      isStartOfSequence,
      isOwn,
      isGroupChat: this.isGroupChat,
    });
    const textColor = noBubble
      ? (customColors?.text ?? (isDark ? "#f4f4f4" : "#222"))
      : isLightColor(baseColor, isDark)
      ? "#222"
      : "#fff";
    const avatarOffset = !isOwn && this.isGroupChat ? groupAvatarOffsetPx : 0;
    const canEdit = !!(isOwn && this.onEdit &&
      Date.now() - timestamp < editWindowMs);
    const hasEdits = !empty(editHistory ?? []);
    const showMenu = (canEdit || hasEdits) && !this._isEditing;
    const isRevealing = this._visibleText !== text &&
      text.startsWith(this._visibleText);
    const displayedText = this.streamActive || isRevealing
      ? this._visibleText
      : text;
    const primaryColor = attachmentPrimaryColor(isDark, customColors);
    const markdownHtml = renderMarkdown(
      displayedText,
      textColor,
      isDark,
      primaryColor,
      !this.hideQuickReplies,
    );
    const canSave = !!this._editText.trim() &&
      this._editText !== text;
    const ownReactions = new Set(
      (this.msg.reactions ?? [])
        .filter((r) => r.authorId === this.userId)
        .map((r) => r.emoji),
    );
    const quickBarPos = this._showQuickEmojis && this.onReact
      ? computeQuickBarPosition({
        anchor: this._anchorRect,
        isOwn,
        vpWidth: globalThis.innerWidth || 1024,
        vpHeight: globalThis.innerHeight || 768,
      })
      : null;
    const mobileActions: MobileActionItem[] = this._showMobileContext
      ? [
        ...(this.onReply
          ? [{
            icon: faReply,
            label: "Reply",
            onClick: () => {
              this.onReply?.();
              this._closeMobileContext();
            },
          }]
          : []),
        ...(this._selectedMedia
          ? [
            {
              icon: this._selectedMedia.type === "video" ? faShare : faImage,
              label: `Share ${
                this._selectedMedia.type === "video" ? "Video" : "Image"
              }`,
              onClick: this._shareSelectedMedia,
            },
            {
              icon: faDownload,
              label: `Download ${
                this._selectedMedia.type === "video" ? "Video" : "Image"
              }`,
              onClick: this._downloadSelectedMedia,
            },
          ]
          : []),
        {
          icon: faCopy,
          label: "Copy",
          onClick: this._copyText,
        },
        ...(canEdit
          ? [{
            icon: faPen,
            label: "Edit",
            onClick: () => {
              this._closeMobileContext();
              this._startEdit();
            },
          }]
          : []),
        ...(hasEdits
          ? [{
            icon: faHistory,
            label: "View history",
            onClick: () => {
              this._closeMobileContext();
              this._showHistory = true;
            },
          }]
          : []),
      ]
      : [];
    const mobileLayout = this._showMobileContext
      ? computeMobileContextLayout({
        anchor: this._anchorRect,
        isOwn,
        hasReactions: Boolean(this.onReact),
        actionCount: mobileActions.length,
        vpWidth: globalThis.innerWidth || 390,
        vpHeight: globalThis.innerHeight || 844,
      })
      : null;

    const isLiveNew = this.sessionStart > 0 && timestamp >= this.sessionStart;
    const bubbleDecoration = noBubble
      ? ""
      : isOwn
      ? `;box-shadow:${
        isDark ? "0 1px 2px rgba(0,0,0,0.28)" : "0 1px 3px rgba(24,23,21,0.08)"
      }`
      : `;border:1px solid ${
        isDark ? "rgba(255,255,255,0.07)" : "rgba(24,23,21,0.07)"
      };box-shadow:${
        isDark ? "0 1px 2px rgba(0,0,0,0.22)" : "0 1px 2px rgba(24,23,21,0.04)"
      }`;
    const longPressBubbleEffect = this._showMobileContext
      ? (this._selectedMedia
        ? ";position:relative;z-index:1000"
        : spotlightBubbleStyle(isDark))
      : this._longPressActive && !this._selectedMedia
      ? `;animation:${
        isDark ? "msg-highlight-dark" : "msg-highlight-light"
      } .28s cubic-bezier(0.2, 0.8, 0.2, 1) forwards`
      : "";

    return html`
      <style>
      ${kebabHoverCss}${fencedCodeHoverCss}${smileyTriggerCss}${longPressHighlightCss}${msgEntranceCss}${swipeReplyCss}${liveCursorCss}${highlightCss}${reactionPickerCss(
        isDark,
      )}${secretBlurCss(
        isDark,
      )}
      .msg-wrap .msg-reply-trigger{opacity:0;transition:opacity .15s}.msg-wrap:hover .msg-reply-trigger{opacity:1}
      .chat-quick-reply-btn:hover{filter:brightness(1.08)}
      [data-testid="message-text"]{unicode-bidi:plaintext;text-align:start}
      [data-testid="message-text"] span{unicode-bidi:plaintext;text-align:start}
      [data-testid="message-text"] > :last-child { margin-bottom: 0 !important; }
      </style>
      <div
        data-testid="message"
        data-message-id="${this.msg.id}"
        data-swipe-reply-state="idle"
        ?data-keyboard-selected="${this.isKeyboardSelected}"
        @touchstart="${this._swipeReply.onTouchStart}"
        @touchmove="${this._swipeReply.onTouchMove}"
        @touchend="${this._swipeReply.onTouchEnd}"
        @touchcancel="${this._swipeReply.onTouchCancel}"
        style="position:relative;width:100%;min-width:0${isLiveNew
          ? ";animation:msg-enter .22s cubic-bezier(0.16, 1, 0.3, 1)"
          : ""}${this.isKeyboardSelected
          ? keyboardSelectedRowStyle(isDark)
          : ""}"
      >
        <div
          data-swipe-reply-content
          class="msg-swipe-content${isOwn ? " msg-swipe-content-own" : ""}"
        >
        ${showAvatar
          ? html`
            <chat-avatar
              .image="${authorAvatar ?? ""}"
              .name="${authorName}"
              .baseColor="${participantColor}"
              .isDark="${isDark}"
              style="cursor:pointer"
              @click="${() => this.onAvatarClick?.(authorId)}"
            ></chat-avatar>
          `
          : nothing}
        <div
          class="msg-wrap"
          style="display:flex;flex-direction:column;min-width:0;align-items:${isOwn
            ? "flex-end"
            : "flex-start"};position:relative;max-width:${messageWrapMaxWidth(
              noBubble,
              this.isMobile,
              avatarOffset,
            )}${noBubble ? ";flex:1" : ""}${!showAvatar && avatarOffset
            ? `;margin-left:${avatarOffset}px`
            : ""}${this.isMobile
            ? ";user-select:none;-webkit-user-select:none;-webkit-touch-callout:none"
            : ""}"
          @contextmenu="${(e: Event) => {
            if (this.isMobile) e.preventDefault();
          }}"
          @touchstart="${this._longPressStart}"
          @touchend="${this._longPressEnd}"
          @touchmove="${this._longPressMove}"
          @touchcancel="${this._longPressEnd}"
        >
          <div
            class="msg-bubble"
            dir="${textDirection(displayedText)}"
            @click="${(e: Event) => {
              if (this._showMobileContext) {
                e.preventDefault();
                e.stopPropagation();
                this._closeMobileContext();
              }
            }}"
            style="display:${noBubble
              ? "block"
              : "inline-block"};min-width:0;max-width:100%;box-sizing:border-box;${noBubble
              ? "width:100%;"
              : ""}background:${noBubble
              ? "transparent"
              : baseColor};color:${textColor};align-self:${isOwn
              ? "flex-end"
              : "flex-start"};border-radius:${messageBubbleRadius({
                noBubble,
                isOwn,
                isStartOfSequence,
              })};padding:${messageBubblePadding(
                noBubble,
                this.isMobile,
              )};overflow-x:hidden;overflow-y:hidden;word-break:break-word;overflow-wrap:anywhere;transition:box-shadow .22s ease,filter .22s ease${bubbleDecoration}${longPressBubbleEffect}"
          >
            ${shouldShowName({
                isStartOfSequence,
                isOwn,
                isGroupChat: this.isGroupChat,
                hideNames: customColors?.hideNames,
              })
              ? html`
                <b
                  data-testid="author-name"
                  dir="auto"
                  style="font-size:11px;color:${participantColor};user-select:none;-webkit-user-select:none"
                >${authorName}</b>
              `
              : nothing}${this.msg.replyTo
              ? renderQuotedMessage(
                this.msg.replyTo,
                isDark,
                customColors,
                textColor,
              )
              : nothing}${this._isEditing
              ? html`
                <div style="margin-top:4px">
                  <textarea
                    data-testid="edit-message-input"
                    .value="${this._editText}"
                    @input="${(e: InputEvent) => {
                      this._editText = (e.target as HTMLTextAreaElement).value;
                    }}"
                    @keydown="${this._onEditKeydown}"
                    style="${editTextareaStyle}"
                  ></textarea>
                  <div style="display:flex;gap:4px;margin-top:4px">
                    <button
                      type="button"
                      @click="${this._submitEdit}"
                      ?disabled="${!canSave}"
                      style="${saveButtonStyle(isDark)}${canSave
                        ? ""
                        : ";opacity:0.4;cursor:default"}"
                    >
                      Save
                    </button>
                    <button type="button" @click="${this
                      ._cancelEdit}" style="${cancelButtonStyle}">
                      Cancel
                    </button>
                  </div>
                </div>
              `
              : displayedText || this.streamActive
              ? html`
                <span
                  data-testid="message-text"
                  dir="${textDirection(displayedText)}"
                  style="${callDetails
                    ? "display:flex;align-items:center;gap:8px;"
                    : "display:inline;"}user-select:${this.isMobile
                    ? "none"
                    : "text"};-webkit-user-select:${this.isMobile
                    ? "none"
                    : "text"};overflow-wrap:anywhere;word-break:break-word;min-width:0"
                >${callDetails ? faPhoneAlt : nothing}${unsafeHTML(
                  (this.streamActive || isRevealing) && displayedText.trim()
                    ? injectCursorAtEnd(markdownHtml, liveCursorHtml(isDark))
                    : markdownHtml,
                )}</span>
              `
              : nothing}${attachments && attachments.length > 0
              ? html`
                <div
                  style="display:flex;flex-direction:column;gap:6px;margin-top:6px;min-width:0;max-width:100%">
                  ${attachments.map(
                    (att: Attachment) =>
                      html`
                        <chat-attachment
                          .attachment="${att}"
                          .isDark="${isDark}"
                          .textColor="${textColor}"
                          .primaryColor="${primaryColor}"
                          .isOwn="${isOwn}"
                          .messageTimestamp="${timestamp}"
                          .sessionStart="${this.sessionStart}"
                          .onDecrypt="${this.onDecryptAttachment}"
                          .localPreviewUrl="${this.localAttachmentUrls?.get(
                            att,
                          )}"
                          .selectedImageSrc="${this._selectedMedia?.type ===
                              "image"
                            ? this._selectedMedia.src
                            : undefined}"
                          .longPressActive="${this._longPressActive}"
                        ></chat-attachment>
                      `,
                  )}
                </div>
              `
              : nothing}<div
              style="display:flex;justify-content:flex-end;align-items:center;gap:4px;margin-top:4px;user-select:none;-webkit-user-select:none"
            >
              ${showMenu
                ? html`
                  <div style="display:flex;align-items:center;gap:4px">
                    ${hasEdits
                      ? html`
                        <span dir="auto" style="font-size:10px;opacity:0.7">edited</span>
                      `
                      : nothing}
                    <button
                      type="button"
                      class="msg-kebab"
                      ?data-open="${this._menuOpen || undefined}"
                      @click="${this._toggleMenu}"
                      style="${kebabMenuStyle(textColor)}"
                      title="More options"
                    >
                      ${faEllipsisV}
                    </button>
                    ${this._menuOpen
                      ? html`
                        <div
                          style="${dropdownMenuStyle(
                            isDark,
                            this._btnEl?.getBoundingClientRect() ??
                              new DOMRect(),
                          )}"
                        >
                          ${canEdit
                            ? html`
                              <button
                                type="button"
                                @click="${this._startEdit}"
                                style="${dropdownItemStyle(isDark)}"
                                @mouseenter="${this._hoverIn}"
                                @mouseleave="${this._hoverOut}"
                              >
                                ${faPen} Edit
                              </button>
                            `
                            : nothing} ${hasEdits
                            ? html`
                              <button
                                type="button"
                                @click="${() => {
                                  this._menuOpen = false;
                                  this._removeOutsideClick();
                                  this._showHistory = true;
                                }}"
                                style="${dropdownItemStyle(isDark)}"
                                @mouseenter="${this._hoverIn}"
                                @mouseleave="${this._hoverOut}"
                              >
                                ${faHistory} View history
                              </button>
                            `
                            : nothing}
                        </div>
                      `
                      : nothing}
                  </div>
                `
                : html`
                  <div style="display:flex;align-items:center;gap:4px">
                    <button type="button" style="${kebabMenuStyle(
                      textColor,
                    )};visibility:hidden">
                      ${faEllipsisV}
                    </button>
                  </div>
                `}
              <span
                dir="auto"
                title="${formatFullTimestamp(timestamp)}"
                style="color:${textColor};opacity:0.7;font-size:10px"
              >${this._timeAgo}</span>
            </div>
          </div>
          ${this.onReact && !this.isMobile
            ? html`
              <button
                type="button"
                class="msg-smiley-trigger"
                ?data-open="${this._showQuickEmojis || this._showEmojiPicker ||
                  undefined}"
                style="${smileyTriggerStyle(isDark, isOwn)}"
                @click="${this._toggleQuickEmojis}"
                title="React"
              >
                ${faSmile}
              </button>
            `
            : nothing} ${this.onReply && !this.isMobile
            ? html`
              <button
                type="button"
                class="msg-reply-trigger"
                style="${replyTriggerStyle(isDark, isOwn)}"
                @click="${() => this.onReply?.()}"
                title="Reply"
              >
                ${faReply}
              </button>
            `
            : nothing} ${quickBarPos
            ? renderQuickEmojiBar({
              isDark,
              isMobile: false,
              top: quickBarPos.top,
              left: quickBarPos.left,
              placement: quickBarPos.placement,
              ownReactions,
              baseBtnStyle: reactionBtnStyle,
              onPick: (emoji) => this._toggleReaction(emoji),
              onExpand: this._openFullEmojiPicker,
            })
            : nothing} ${!empty(this.msg.reactions ?? [])
            ? renderReactionPills(
              groupReactions(this.userId)(this.msg.reactions!),
              isDark,
              (emoji: string) => this._toggleReaction(emoji),
            )
            : nothing} ${this.isKeyboardSelected && !this.isMobile &&
              !this._isEditing
            ? html`
              <div
                data-testid="message-keyboard-hint"
                style="${keyboardHintBarStyle(isDark)}"
              >
                ${this.onReact
                  ? html`
                    <span><kbd style="${keyboardHintKeyStyle(
                      isDark,
                    )}">1–5</kbd> react</span>
                    <span><kbd style="${keyboardHintKeyStyle(
                      isDark,
                    )}">+</kbd> emoji</span>
                  `
                  : nothing} ${this.onReply
                  ? html`
                    <span><kbd style="${keyboardHintKeyStyle(
                      isDark,
                    )}">r</kbd> reply</span>
                  `
                  : nothing} ${canEdit
                  ? html`
                    <span><kbd style="${keyboardHintKeyStyle(
                      isDark,
                    )}">e</kbd> edit</span>
                  `
                  : nothing}
                <span><kbd style="${keyboardHintKeyStyle(
                  isDark,
                )}">Esc</kbd> back</span>
              </div>
            `
            : nothing}
        </div>
        </div>
        ${this.isMobile && this.onReply
          ? html`
            <div
              data-testid="swipe-reply-badge"
              data-swipe-reply-badge
              data-armed="false"
              aria-hidden="true"
            >
              <span
                data-swipe-reply-badge-inner
                style="${swipeReplyBadgeInnerStyle(isDark, customColors)}"
              >${faReply}</span>
            </div>
          `
          : nothing}
        ${this._showMobileContext && mobileLayout
          ? html`
            <div
              data-testid="mobile-context-backdrop"
              style="${mobileContextOverlayStyle}"
              @click="${this._closeMobileContext}"
            ></div>
            ${this.onReact
              ? renderQuickEmojiBar({
                isDark,
                isMobile: true,
                top: mobileLayout.pillTop,
                left: mobileLayout.pillLeft,
                placement: mobileLayout.pillPlacement,
                ownReactions,
                baseBtnStyle: reactionBtnStyle,
                onPick: (emoji) => {
                  this._toggleReaction(emoji);
                  this._closeMobileContext();
                },
                onExpand: this._openFullEmojiPicker,
              })
              : nothing} ${renderMobileContextCard({
                isDark,
                top: mobileLayout.menuTop,
                left: mobileLayout.menuLeft,
                width: mobileLayout.menuWidth,
                actions: mobileActions,
              })}
          `
          : nothing} ${this._showEmojiPicker
          ? renderEmojiPickerPanel({
            isDark,
            isMobile: this.isMobile,
            accentColor: primaryColor,
            anchor: this._anchorRect,
            isOwn,
            sheetDragOffset: this._sheetDragY,
            onSheetTouchStart: this._sheetTouchStart,
            onSheetTouchMove: this._sheetTouchMove,
            onSheetTouchEnd: this._sheetTouchEnd,
            onPick: (emoji: string) => this._toggleReaction(emoji),
            onClose: this._closeFullEmojiPicker,
          })
          : nothing} ${this._showHistory && editHistory
          ? renderEditHistory(editHistory, text, isDark, () => {
            this._showHistory = false;
          })
          : nothing}
      </div>
    `;
  }

  private _polishMountedEmojiPicker = () => {
    const picker = this.querySelector("emoji-picker");
    if (!picker) return;
    const primaryColor = attachmentPrimaryColor(this.isDark, this.customColors);
    const applied = applyEmojiPickerShadowPolish(
      picker,
      this.isDark,
      this.isMobile,
      primaryColor,
      !this._emojiPickerFocused,
    );
    if (applied) {
      this._emojiPickerFocused = true;
      return;
    }
    customElements.whenDefined("emoji-picker").then(() => {
      if (!this._showEmojiPicker || !this.isConnected) return;
      const upgraded = this.querySelector("emoji-picker");
      if (!upgraded) return;
      const done = applyEmojiPickerShadowPolish(
        upgraded,
        this.isDark,
        this.isMobile,
        attachmentPrimaryColor(this.isDark, this.customColors),
        !this._emojiPickerFocused,
      );
      if (done) this._emojiPickerFocused = true;
    }).catch(() => {});
  };

  override updated() {
    if (!this._btnEl) {
      this._btnEl = this.querySelector<HTMLButtonElement>(".msg-kebab");
    }
    if (this._menuOpen && !this._menuEl) {
      const dropdown = this._btnEl?.parentElement?.querySelector<
        HTMLDivElement
      >(
        "[style*='position:fixed']",
      );
      if (dropdown) this._menuEl = dropdown;
    }
    if (!this._menuOpen) this._menuEl = null;
    if (this._showEmojiPicker) {
      this._polishMountedEmojiPicker();
    }
  }
}

if (!customElements.get("chat-message")) {
  customElements.define("chat-message", ChatMessage);
}
