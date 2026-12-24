import { html, LitElement, nothing, type TemplateResult } from "lit";
import { empty, sort, sortKey, unique } from "@uri/gamla";
import type {
  Attachment,
  Credentials,
  DecipheredCanvasEventMessage,
  DecipheredMessage,
  InternalMessage,
} from "../../protocol/src/clientApi.ts";
import {
  createConversation,
  downloadAttachment,
  generateTransferUrl,
  getProfile,
  parseChatWithUrl,
  renameConversation,
  resolveHandle,
  sendMessage,
  sendMessageWithKey,
  uploadAttachment,
} from "../../protocol/src/clientApi.ts";
import { importIdentity, saveCredentials } from "../core/credentials.ts";
import { registerCredentials } from "../../protocol/src/instantAuth.ts";
import {
  accessAdminDb,
  subscribeAuthedQuery,
  subscribeColdBootstrap,
} from "../core/instant-client.ts";
import {
  compactPublicKey,
  type Conversation,
  type ConversationMessagesStream,
  createTypingNotifier,
  isConversationPinned,
  nextConversationKey,
  sortConversations,
  subscribeConversationKey,
  subscribeConversationMessagesStream,
  subscribeConversations,
  subscribeIdentityDetailsMap,
  subscribeTypingStates,
  subscribeUserName,
} from "../core/subscriptions.ts";
import {
  activeTypingNamesForConversation,
  type ConversationPreviewMap,
  type ConversationPreviewsManager,
  type ConversationTypingMap,
  createConversationPreviewsManager,
  formatConversationPreviewLine,
  formatConversationTime,
  formatConversationTypingLabel,
  notifyConversationMessages,
  notifyOptimisticConversationPreview,
  subscribeAllTypingStates,
} from "../core/conversation-previews.ts";
import {
  computeConversationUnread,
  formatUnreadBadgeLabel,
  latestKnownConversationTimestamp,
  markConversationRead,
  readUnreadState,
  seedUnreadState,
  type StoredUnreadState,
  subscribeUnreadStateStorage,
  writeUnreadState,
} from "../core/unread-state.ts";
import { subscribeIsMobile } from "../core/responsive.ts";
import {
  type EphemeralStreamEvent,
  subscribeEphemeralStreams,
} from "../core/room.ts";
import {
  createVoiceCall,
  type VoiceCallController,
} from "../core/voice-call.ts";
import { ChatBox } from "./chat-box.ts";
import "./user-profile-popup.ts";
import "./chat-avatar.ts";
import { classifyGlobalShortcut, nextThreadId } from "./shortcuts.ts";
import {
  avatarColor,
  defaultInputBackground,
  defaultPrimary,
  inputBorderColor,
  inputTextColor,
} from "./design.ts";
import { faPen } from "./icons.ts";
import {
  collectIdentityKeys,
  copyToClipboard,
  extractInlineIdentityDetails,
  type IdentityDetails,
  isUnnamedConversation,
  mergeIdentityDetails,
  type Participant,
  resolveConversationDisplayName,
} from "./utils.ts";
import type {
  AbstracChatMessage,
  ActiveProgress,
  ActiveSpinner,
  ActiveStream,
  CustomColors,
  EditHistoryEntry,
  Reaction,
  SuggestedMessage,
} from "./types.ts";
import {
  isPast,
  latestTimestamp,
  standaloneProgressEntries,
  standaloneSpinnerEntries,
} from "./transient-elements.ts";
import { createLocalAttachment } from "./optimistic.ts";

type TextOrEditMessage = DecipheredMessage & { type: "text" | "edit" };

const isTextOrEdit = (m: DecipheredMessage): m is TextOrEditMessage =>
  m.type === "text" || m.type === "edit";

const isCanvasEvent = (
  m: DecipheredMessage,
): m is DecipheredCanvasEventMessage => m.type === "event";

const hasAttachments = (
  msg: DecipheredMessage,
): msg is DecipheredMessage & { attachments?: Attachment[] } =>
  msg.type === "text" || msg.type === "edit";

export const editsForMessage =
  (edits: TextOrEditMessage[]) => (original: TextOrEditMessage) =>
    sortKey((e: TextOrEditMessage) => e.timestamp)(
      edits.filter(
        (e) =>
          e.type === "edit" &&
          e.editOf === original.id &&
          e.publicSignKey === original.publicSignKey &&
          e.timestamp >= original.timestamp,
      ),
    );

const buildEditHistory = (
  msgEdits: TextOrEditMessage[],
  original: TextOrEditMessage,
): EditHistoryEntry[] => [
  ...msgEdits.slice(0, -1).map((e) => ({
    text: e.text,
    timestamp: e.timestamp,
    attachments: e.attachments,
  })),
  {
    text: original.text,
    timestamp: original.timestamp,
    attachments: original.attachments,
  },
];

export const foldEdits = (messages: DecipheredMessage[]) => {
  const edits = messages.filter((m): m is TextOrEditMessage =>
    m.type === "edit"
  );
  return messages
    .filter((m): m is TextOrEditMessage => m.type === "text")
    .map((original) => {
      const msgEdits = editsForMessage(edits)(original);
      if (msgEdits.length === 0) {
        return { msg: original, editHistory: undefined };
      }
      const latest = msgEdits[msgEdits.length - 1];
      return {
        msg: {
          ...original,
          text: latest.text,
          attachments: latest.attachments,
        },
        editHistory: buildEditHistory(msgEdits, original),
      };
    });
};

export const confirmPaidOutreach = async (
  targetPublicSignKey: string,
  myPublicSignKey: string,
  fetchProfile: (
    publicSignKey: string,
  ) => Promise<{
    profile: {
      priceTag?: number;
      incomingConversationsDisabled?: boolean;
    } | null;
  }> = getProfile,
  confirmFn: (message: string) => boolean = (msg) => globalThis.confirm(msg),
): Promise<boolean> => {
  if (!targetPublicSignKey || targetPublicSignKey === myPublicSignKey) {
    return true;
  }
  const { profile } = await fetchProfile(targetPublicSignKey);
  if (profile?.incomingConversationsDisabled) return false;
  const priceTag = profile?.priceTag ?? 0;
  if (priceTag <= 0) return true;
  const costInDollars = (priceTag / 100).toFixed(2);
  return confirmFn(`This outreach will cost $${costInDollars}. Proceed?`);
};

const resolveName = (details: IdentityDetails) => (key: string): string =>
  details[key]?.name ?? compactPublicKey(key);

const resolveParticipantName = (p: Participant, details: IdentityDetails) =>
  p.name || details[p.publicSignKey]?.name || compactPublicKey(p.publicSignKey);

const resolveParticipantAvatar = (p: Participant, details: IdentityDetails) =>
  p.avatar || details[p.publicSignKey]?.avatar || "";

const participantsOverlayStyle =
  "position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:1000";

const participantsPopupStyle = (isDark: boolean) =>
  `background:${
    isDark ? "#1a1a1a" : "#fff"
  };border-radius:16px;padding:24px;min-width:300px;max-width:400px;width:90%;max-height:80vh;border:1px solid ${
    isDark ? "#2a2a2a" : "#e5e7eb"
  };box-shadow:${
    isDark ? "0 8px 24px #0008" : "0 8px 24px #0002"
  };display:flex;flex-direction:column;gap:16px;box-sizing:border-box`;

const participantsListStyle =
  "display:flex;flex-direction:column;gap:12px;overflow-y:auto;width:100%";

const participantRowStyle = (isDark: boolean) =>
  `display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border-radius:12px;cursor:pointer;transition:background 0.2s;background:${
    isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.02)"
  }`;

const participantInfoStyle =
  "display:flex;align-items:center;gap:12px;flex:1;min-width:0";

const participantMetaStyle =
  "display:flex;flex-direction:column;min-width:0;flex:1";

const participantNameStyle = (isDark: boolean) =>
  `font-size:14px;font-weight:600;color:${
    isDark ? "#f4f4f4" : "#222"
  };white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;

const participantIdStyle = (isDark: boolean) =>
  `font-size:11px;font-family:monospace;color:${
    isDark ? "#9ca3af" : "#6b7280"
  };white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;

const copyButtonStyle = (isDark: boolean) =>
  `background:${
    isDark ? "#2a2a2a" : "#e5e7eb"
  };border:none;cursor:pointer;padding:6px 12px;border-radius:6px;font-size:12px;font-weight:500;color:${
    isDark ? "#f4f4f4" : "#222"
  };transition:background 0.15s;flex-shrink:0`;

const popupTitleStyle = (isDark: boolean) =>
  `font-size:18px;font-weight:700;color:${
    isDark ? "#f4f4f4" : "#222"
  };margin:0;text-align:center`;

const closeButtonStyle = (isDark: boolean) =>
  `padding:8px 16px;border-radius:8px;border:none;cursor:pointer;font-size:14px;font-weight:500;background:${
    isDark ? "#2a2a2a" : "#e5e7eb"
  };color:${
    isDark ? "#f4f4f4" : "#222"
  };transition:background 0.15s;align-self:center;margin-top:8px`;

const sidebarInlineRenameInputStyle = (isDark: boolean) =>
  `width:100%;box-sizing:border-box;padding:1px 6px;margin:0;border-radius:4px;border:1px solid ${
    isDark ? "rgba(255,255,255,0.24)" : "rgba(24,23,21,0.22)"
  };background:${
    isDark ? "rgba(255,255,255,0.08)" : "rgba(24,23,21,0.05)"
  };color:${
    isDark ? "#f3f1ea" : "#181715"
  };font-size:13px;font-weight:500;line-height:18px;outline:none`;

const sidebarRenameButtonStyle = (
  isDark: boolean,
  customColors?: CustomColors,
) =>
  `background:transparent;border:none;cursor:pointer;padding:6px;border-radius:6px;color:${
    customColors?.text ?? (isDark ? "#9ca3af" : "#6b7280")
  };display:flex;align-items:center;justify-content:center;font-size:12px;transition:opacity 0.15s,background 0.15s;flex-shrink:0`;

const sidebarItemBodyStyle =
  "flex:1;min-width:0;display:flex;flex-direction:column;gap:2px";

const sidebarItemTopRowStyle =
  "display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;min-height:18px";

const sidebarItemTimeStyle = (isDark: boolean) =>
  `font-size:11px;line-height:18px;flex-shrink:0;font-variant-numeric:tabular-nums;font-weight:400;color:${
    isDark ? "#9e988e" : "#625e56"
  }`;

const sidebarItemBottomRowStyle =
  "display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;min-height:19px";

const sidebarItemPreviewRowStyle =
  "font-size:12px;line-height:15px;min-height:15px;height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0";

const sidebarItemPreviewStyle = (isDark: boolean) =>
  `${sidebarItemPreviewRowStyle};font-weight:400;color:${
    isDark ? "#aba59b" : "#55514a"
  }`;

const sidebarItemTypingStyle = (isDark: boolean) =>
  `${sidebarItemPreviewRowStyle};font-weight:500;color:${
    isDark ? "#60a5fa" : "#1d4ed8"
  }`;

const sidebarUnreadBadgeStyle = (isDark: boolean) =>
  `display:inline-flex;align-items:center;justify-content:center;min-width:19px;height:19px;padding:0 5px;border-radius:9999px;font-size:11px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;flex-shrink:0;background:${
    isDark ? "#60a5fa" : "#2563eb"
  };color:${isDark ? "#0d1526" : "#ffffff"}`;

const sidebarUnreadDotStyle = (isDark: boolean) =>
  `display:inline-block;width:12px;height:12px;border-radius:9999px;flex-shrink:0;background:${
    isDark ? "#60a5fa" : "#2563eb"
  }`;

const sidebarPinnedIndicatorStyle = (isDark: boolean) =>
  `display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:${
    isDark ? "#9e988e" : "#625e56"
  }`;

const sidebarPinSvg = html`
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      d="M16 3a1 1 0 0 1 .707.293l4 4a1 1 0 0 1-.141 1.53l-2.34 1.56-.97 4.854a1 1 0 0 1-1.688.51l-2.861-2.861-4.5 4.5a1 1 0 0 1-1.414-1.414l4.5-4.5-2.86-2.861a1 1 0 0 1 .509-1.688l4.854-.97 1.56-2.34A1 1 0 0 1 16 3Z"
    />
  </svg>
`;

const sidebarHoverStyles = `
  .alice-sidebar-rename-btn { opacity: 0.6; }
  .alice-sidebar-desktop .alice-sidebar-item .alice-sidebar-rename-btn { opacity: 0; pointer-events: none; }
  .alice-sidebar-desktop .alice-sidebar-item:hover .alice-sidebar-rename-btn,
  .alice-sidebar-desktop .alice-sidebar-item:focus-within .alice-sidebar-rename-btn { opacity: 0.6; pointer-events: auto; }
  .alice-sidebar-desktop .alice-sidebar-item .alice-sidebar-rename-btn:hover { opacity: 1; }
`;

export const sameCredentials = (
  a: Credentials | null,
  b: Credentials | null,
): boolean =>
  a === b || !!a && !!b && a.publicSignKey === b.publicSignKey &&
    a.privateSignKey === b.privateSignKey &&
    a.privateEncryptKey === b.privateEncryptKey &&
    a.privatePqEncryptKey === b.privatePqEncryptKey;

type ReactionMsg = DecipheredMessage & {
  type: "reaction";
  reactTo: string;
  emoji: string;
  remove?: boolean;
};

const isReaction = (m: DecipheredMessage): m is ReactionMsg =>
  m.type === "reaction";

const aggregateReactions = (
  reactions: ReactionMsg[],
  details: IdentityDetails,
) =>
(msgId: string): Reaction[] => {
  const active = new Map<string, ReactionMsg>();
  sortKey((r: ReactionMsg) => r.timestamp)(
    reactions.filter((r) => r.reactTo === msgId),
  ).forEach((r) => {
    const key = `${r.publicSignKey}:${r.emoji}`;
    if (r.remove) active.delete(key);
    else active.set(key, r);
  });
  return Array.from(active.values()).map((r) => ({
    emoji: r.emoji,
    authorId: r.publicSignKey,
    authorName: resolveName(details)(r.publicSignKey),
  }));
};

const msgToUIMessage =
  (details: IdentityDetails) =>
  (msg: DecipheredMessage): AbstracChatMessage & { _replyToId?: string } => ({
    id: msg.id,
    authorId: msg.publicSignKey,
    authorName: resolveName(details)(msg.publicSignKey),
    authorAvatar: details[msg.publicSignKey]?.avatar,
    text: msg.text,
    timestamp: msg.timestamp,
    attachments: hasAttachments(msg) ? msg.attachments : undefined,
    _replyToId: msg.type === "text" ? msg.replyTo : undefined,
  });

const msgToUIMessageWithHistory = (details: IdentityDetails) =>
(
  { msg, editHistory }: {
    msg: DecipheredMessage;
    editHistory?: EditHistoryEntry[];
  },
): AbstracChatMessage => ({
  ...msgToUIMessage(details)(msg),
  editHistory,
});

const resolveReplyTo =
  (msgMap: Map<string, AbstracChatMessage>) =>
  (msg: AbstracChatMessage & { _replyToId?: string }): AbstracChatMessage => {
    const { _replyToId, ...rest } = msg;
    if (!_replyToId) return rest;
    const target = msgMap.get(_replyToId);
    if (!target) {
      return {
        ...rest,
        replyTo: {
          id: _replyToId,
          authorId: "",
          authorName: "Unknown",
          text: "",
        },
      };
    }
    return {
      ...rest,
      replyTo: {
        id: target.id,
        authorId: target.authorId,
        authorName: target.authorName,
        text: target.text,
      },
    };
  };

type UiOverride = {
  active?: boolean;
  percentage?: number;
  text?: string;
  type?: string;
};

const latestSpinners = (
  messages: DecipheredMessage[],
  details: IdentityDetails,
  uiOverrides: Map<string, UiOverride>,
): ActiveSpinner[] => {
  const byElement = new Map<string, DecipheredMessage>();
  sortKey((x: DecipheredMessage) => x.timestamp)(
    messages.filter((m) => m.type === "spinner"),
  ).forEach((m) => {
    if (m.type === "spinner") byElement.set(m.elementId, m);
  });
  return Array.from(byElement.values())
    .filter((m) => m.type === "spinner")
    .map((m) => {
      if (m.type !== "spinner") throw new Error("unreachable");
      const override = uiOverrides.get(m.elementId);
      return {
        authorName: resolveName(details)(m.publicSignKey),
        text: m.text,
        elementId: m.elementId,
        timestamp: m.timestamp,
        active: isPast(m.timestamp, messages)
          ? false
          : (override?.active ?? m.active),
      };
    });
};

const latestProgress = (
  messages: DecipheredMessage[],
  details: IdentityDetails,
  uiOverrides: Map<string, UiOverride>,
): ActiveProgress[] => {
  const byElement = new Map<string, DecipheredMessage>();
  sortKey((x: DecipheredMessage) => x.timestamp)(
    messages.filter((m) => m.type === "progress"),
  ).forEach((m) => {
    if (m.type === "progress") byElement.set(m.elementId, m);
  });
  return Array.from(byElement.values())
    .filter((m) => m.type === "progress")
    .map((m) => {
      if (m.type !== "progress") throw new Error("unreachable");
      const override = uiOverrides.get(m.elementId);
      return {
        authorName: resolveName(details)(m.publicSignKey),
        text: m.text,
        percentage: isPast(m.timestamp, messages)
          ? 1
          : (override?.percentage ?? m.percentage),
        elementId: m.elementId,
        timestamp: m.timestamp,
      };
    });
};

const enforceMonotonic = (
  maxMap: Map<string, number>,
  entries: ActiveProgress[],
): ActiveProgress[] =>
  entries.map((entry) => {
    const monotonic = Math.max(
      maxMap.get(entry.elementId) ?? 0,
      entry.percentage,
    );
    maxMap.set(entry.elementId, monotonic);
    return { ...entry, percentage: monotonic };
  });

const messageElementIds = (messages: DecipheredMessage[]) =>
  new Set(
    messages
      .filter((m): m is DecipheredMessage & { elementId: string } =>
        "elementId" in m
      )
      .map((m) => m.elementId),
  );

type UiElement = {
  elementId: string;
  active?: boolean;
  percentage?: number;
  text?: string;
  type?: string;
  updatedAt: number;
};

const standaloneStreamEntries = (
  streams: EphemeralStreamEvent[],
  knownIds: Set<string>,
  persistedTexts: Set<string>,
  details: IdentityDetails,
): ActiveStream[] =>
  streams
    .filter((el) => {
      if (knownIds.has(el.elementId)) return false;
      const trimmed = el.text?.trim() ?? "";
      if (trimmed !== "" && persistedTexts.has(el.text ?? "")) return false;
      return el.active !== false || trimmed !== "";
    })
    .map((el) => ({
      authorName: el.authorId ? resolveName(details)(el.authorId) : "",
      authorAvatar: el.authorId ? details[el.authorId]?.avatar : undefined,
      authorPublicKey: el.authorId,
      text: el.text ?? "",
      elementId: el.elementId,
      timestamp: el.updatedAt,
      active: el.active !== false,
    }));

const uiOverridesMap = (uiElements: UiElement[]) =>
  new Map(
    uiElements.map((el) => [el.elementId, {
      active: el.active,
      percentage: el.percentage,
      text: el.text,
      type: el.type,
    }]),
  );

const chatSwitcherContainerStyle =
  "display:flex;flex-direction:row;width:100%;height:100%;min-height:0;min-width:0;overflow:hidden;position:relative";

const sidebarContainerStyle = (isDark: boolean, customColors?: CustomColors) =>
  `width:clamp(280px, 24vw, 420px);min-width:240px;max-width:420px;flex-shrink:0;display:flex;flex-direction:column;height:100%;min-height:0;background:${
    customColors?.background ?? (isDark ? "#111110" : "#f6f4ee")
  };border-right:1px solid ${
    isDark ? "#252420" : "#e7e4dc"
  };font-family:sans-serif;box-sizing:border-box`;

const sidebarHeaderStyle = (isDark: boolean) =>
  `padding:12px 14px;border-bottom:1px solid ${
    isDark ? "#222222" : "#eeeeee"
  };display:flex;flex-direction:column;gap:8px;flex-shrink:0`;

const sidebarSearchInputStyle = (
  isDark: boolean,
  customColors?: CustomColors,
) =>
  `width:100%;padding:8px 12px;border-radius:8px;font-size:13px;outline:none;border:1px solid ${
    inputBorderColor(isDark, customColors)
  };background:${
    customColors?.inputBackground ?? defaultInputBackground(isDark)
  };color:${
    customColors?.inputBackground
      ? inputTextColor(isDark, customColors)
      : (customColors?.text ?? (isDark ? "#f4f4f4" : "#111827"))
  };box-sizing:border-box`;

const sidebarListStyle = (scrollbarColor?: string) =>
  `flex:1;min-height:0;overflow-y:auto;padding:6px 8px;display:flex;flex-direction:column;gap:2px;${
    scrollbarColor ? `scrollbar-color:${scrollbarColor};` : ""
  }`;

const sidebarItemStyle = (
  isSelected: boolean,
  isDark: boolean,
  customColors?: CustomColors,
) =>
  `display:flex;align-items:center;gap:10px;padding:8px 10px;width:100%;text-align:left;background:${
    isSelected
      ? (isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)")
      : "transparent"
  };border:none;border-left:3px solid ${
    isSelected
      ? (customColors?.primary ?? defaultPrimary(isDark))
      : "transparent"
  };border-radius:8px;cursor:pointer;transition:background 0.15s;box-sizing:border-box;outline:none`;

const sidebarItemTitleStyle = (
  isDark: boolean,
  isSelected: boolean,
  customColors?: CustomColors,
) =>
  `font-size:13px;line-height:18px;font-weight:${
    isSelected ? "600" : "500"
  };color:${
    customColors?.text ?? (isDark ? "#f3f1ea" : "#181715")
  };white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0`;

const mobileBackButtonStyle = (isDark: boolean, customColors?: CustomColors) =>
  `position:absolute;top:10px;left:10px;z-index:90;display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:18px;background:${
    isDark ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.9)"
  };color:${
    customColors?.text ?? (isDark ? "#f4f4f4" : "#111827")
  };border:1px solid ${
    isDark ? "#444" : "#e5e7eb"
  };box-shadow:0 2px 8px rgba(0,0,0,0.15);cursor:pointer;font-size:12px;font-weight:600;backdrop-filter:blur(4px)`;

const mobileFullListStyle = (isDark: boolean, customColors?: CustomColors) =>
  `display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:${
    customColors?.background ?? (isDark ? "#111110" : "#f6f4ee")
  };font-family:sans-serif;box-sizing:border-box`;

const mainChatContainerStyle =
  "display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;overflow:hidden;position:relative";

const chatsIconSvg = html`
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
`;

const notFoundHtml = (customColors?: CustomColors, isDark?: boolean) =>
  html`
    <div
      style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;width:100%;color:${customColors
        ?.text ?? "#6b7280"};background:${customColors?.background ??
        (isDark ? "#111" : "#f9fafb")};font-family:sans-serif"
    >
      <div style="font-size:3rem;margin-bottom:1rem">?</div>
      <div style="font-size:1.25rem;font-weight:600;margin-bottom:0.5rem">
        Chat Not Found
      </div>
      <div style="font-size:0.9rem">This conversation does not exist.</div>
    </div>
  `;

const missingPqKeyErrorMarker = "Missing PQ private key";

export const isMissingPqKeyError = (error: unknown): boolean =>
  error instanceof Error && error.message.includes(missingPqKeyErrorMarker);

const keyDecryptErrorContainerStyle = (
  customColors?: CustomColors,
  isDark?: boolean,
) =>
  `display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;width:100%;padding:24px;box-sizing:border-box;text-align:center;color:${
    customColors?.text ?? (isDark ? "#d4d4d8" : "#4b5563")
  };background:${
    customColors?.background ?? (isDark ? "#111" : "#f9fafb")
  };font-family:sans-serif`;

const keyDecryptErrorActionsStyle =
  "display:flex;gap:0.75rem;margin-top:1.5rem;flex-wrap:wrap;justify-content:center";

const keyDecryptPrimaryButtonStyle = (
  customColors?: CustomColors,
  isDark?: boolean,
) =>
  `padding:0.55rem 1.1rem;background:${
    customColors?.primary ?? (isDark ? "#f3f1ea" : "#1a1a1a")
  };color:${
    customColors?.primary ? "#ffffff" : isDark ? "#181715" : "#ffffff"
  };border-radius:0.5rem;border:none;cursor:pointer;font-weight:500;font-size:0.9rem`;

const keyDecryptSecondaryButtonStyle = (isDark?: boolean) =>
  `padding:0.55rem 1.1rem;background:transparent;color:${
    isDark ? "#d4d4d8" : "#374151"
  };border-radius:0.5rem;border:1px solid ${
    isDark ? "#3f3f46" : "#d1d5db"
  };cursor:pointer;font-weight:500;font-size:0.9rem`;

const keyDecryptErrorHtml = (
  error: Error,
  onImportIdentity: () => void,
  onClose: (() => void) | undefined,
  customColors?: CustomColors,
  isDark?: boolean,
) => {
  const missingPq = isMissingPqKeyError(error);
  const title = missingPq
    ? "Missing Encryption Key on This Device"
    : "Unable to Decrypt Conversation";
  const body = missingPq
    ? "This conversation uses post-quantum encryption enabled on another device. Import your updated identity from that device to read it."
    : "The encryption key for this conversation could not be decrypted with the credentials on this device.";
  return html`
    <div
      data-testid="conversation-key-decrypt-error"
      style="${keyDecryptErrorContainerStyle(customColors, isDark)}"
    >
      <div style="font-size:2.75rem;margin-bottom:0.85rem">&#128274;</div>
      <div style="font-size:1.15rem;font-weight:600;margin-bottom:0.5rem">
        ${title}
      </div>
      <div style="font-size:0.9rem;max-width:420px;line-height:1.5;opacity:0.85">
        ${body}
      </div>
      <div style="${keyDecryptErrorActionsStyle}">
        <button
          type="button"
          @click="${onImportIdentity}"
          style="${keyDecryptPrimaryButtonStyle(customColors, isDark)}"
        >
          Import Updated Identity
        </button>
        ${onClose
          ? html`
            <button
              type="button"
              @click="${onClose}"
              style="${keyDecryptSecondaryButtonStyle(isDark)}"
            >
              Go Back
            </button>
          `
          : nothing}
      </div>
    </div>
  `;
};

const accessDeniedHtml = (
  onClose: (() => void) | undefined,
  customColors?: CustomColors,
  isDark?: boolean,
) =>
  html`
    <div
      style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;width:100%;color:${customColors
        ?.text ?? "#6b7280"};background:${customColors?.background ??
        (isDark ? "#111" : "#f9fafb")};font-family:sans-serif"
    >
      <div style="font-size:3rem;margin-bottom:1rem">&#128274;</div>
      <div style="font-size:1.25rem;font-weight:600;margin-bottom:0.5rem">
        Access Denied
      </div>
      <div style="font-size:0.9rem">
        You do not have the encryption keys for this conversation.
      </div>
      ${onClose
        ? html`
          <button
            type="button"
            @click="${onClose}"
            style="margin-top:1.5rem;padding:0.5rem 1rem;background:${customColors
              ?.primary ??
              "#1a1a1a"};color:white;border-radius:0.375rem;border:none;cursor:pointer;font-weight:500"
          >
            Go Back
          </button>
        `
        : nothing}
    </div>
  `;

export const processChatState = ({
  messages,
  details,
  uiElements,
  ephemeralStreams,
  progressMax,
  allowedParticipantKeys,
}: {
  messages: DecipheredMessage[] | null;
  details: IdentityDetails;
  uiElements: UiElement[];
  ephemeralStreams: EphemeralStreamEvent[];
  progressMax: Map<string, number>;
  allowedParticipantKeys?: ReadonlySet<string>;
}) => {
  if (!messages) {
    return {
      chatMessages: [],
      canvasEvents: [],
      activeSpinners: [],
      activeProgress: [],
      activeStreams: [],
    };
  }
  const verifiedMessages =
    allowedParticipantKeys && allowedParticipantKeys.size > 0
      ? messages.filter((m) => allowedParticipantKeys.has(m.publicSignKey))
      : messages;
  const overrides = uiOverridesMap(uiElements);
  const knownIds = messageElementIds(verifiedMessages);
  const messageTimestampFloor = latestTimestamp(verifiedMessages);
  const reactions = verifiedMessages.filter(isReaction);
  const addReactions = aggregateReactions(reactions, details);
  const withReactions = foldEdits(verifiedMessages.filter(isTextOrEdit)).map(
    msgToUIMessageWithHistory(details),
  ).map((m) => {
    const r = addReactions(m.id);
    return r.length ? { ...m, reactions: r } : m;
  });
  const msgMap = new Map(withReactions.map((m) => [m.id, m]));
  const persistedTexts = new Set(withReactions.map((m) => m.text));
  const verifiedStreams =
    allowedParticipantKeys && allowedParticipantKeys.size > 0
      ? ephemeralStreams.filter(
        (s) => !s.authorId || allowedParticipantKeys.has(s.authorId),
      )
      : ephemeralStreams;
  return {
    chatMessages: sortKey((m: AbstracChatMessage) => m.timestamp)(
      withReactions.map(resolveReplyTo(msgMap)),
    ),
    // Canvas events reach every participant but are never part of the chat
    // transcript; `chatMessages` above is already narrowed to text and edits.
    canvasEvents: verifiedMessages.filter(isCanvasEvent),
    activeSpinners: [
      ...latestSpinners(verifiedMessages, details, overrides),
      ...standaloneSpinnerEntries(
        uiElements,
        knownIds,
        messageTimestampFloor,
      ),
    ],
    activeProgress: enforceMonotonic(progressMax, [
      ...latestProgress(verifiedMessages, details, overrides),
      ...standaloneProgressEntries(
        uiElements,
        knownIds,
        messageTimestampFloor,
      ),
    ]),
    activeStreams: standaloneStreamEntries(
      verifiedStreams,
      knownIds,
      persistedTexts,
      details,
    ),
  };
};

export class ConnectedChat extends LitElement {
  static override properties = {
    credentials: { attribute: false },
    conversationId: { attribute: false },
    initialConversation: { attribute: false },
    onBack: { attribute: false },
    onClose: { attribute: false },
    disableAutoFocus: { type: Boolean },
    darkModeOverride: { type: Boolean },
    customColors: { attribute: false },
    enableAttachments: { type: Boolean },
    enableAudioRecording: { type: Boolean },
    enableVoiceCall: { type: Boolean },
    enableNotificationSound: { type: Boolean },
    notificationsMuted: { type: Boolean },
    onToggleNotificationsMute: { attribute: false },
    onOpenRoomInvite: { attribute: false },
    roomBanner: { attribute: false },
    enableChatSwitching: { type: Boolean },
    isDark: { type: Boolean },
    emptyMessage: { attribute: false },
    initialInput: { type: String },
    suggestedMessages: { attribute: false },
    onChatWith: { attribute: false },
    onNewThread: { attribute: false },
    onConversationChange: { attribute: false },
    unreadDividerAfterTimestamp: { attribute: false },
    otherUnreadCount: { type: Number },
  };

  declare credentials: Credentials | null;
  declare conversationId: string;
  declare initialConversation: Conversation | null | undefined;
  declare onBack: (() => void) | undefined;
  declare onClose: (() => void) | undefined;
  declare disableAutoFocus: boolean;
  declare darkModeOverride: boolean | undefined;
  declare customColors: CustomColors | undefined;
  declare enableAttachments: boolean;
  declare enableAudioRecording: boolean;
  declare enableVoiceCall: boolean;
  declare enableNotificationSound: boolean;
  declare notificationsMuted: boolean;
  declare onToggleNotificationsMute: (() => void) | undefined;
  declare onOpenRoomInvite: (() => void) | undefined;
  declare roomBanner: TemplateResult | typeof nothing | undefined;
  declare enableChatSwitching: boolean;
  declare isDark: boolean;
  declare emptyMessage: string | undefined;
  declare initialInput: string | undefined;
  declare suggestedMessages: SuggestedMessage[] | undefined;
  declare onChatWith: ((publicSignKey: string) => void) | undefined;
  declare onNewThread: ((conversationId: string) => void) | undefined;
  declare onConversationChange: ((conversationId: string) => void) | undefined;
  declare unreadDividerAfterTimestamp: number | undefined;
  declare otherUnreadCount: number;

  constructor() {
    super();
    this.credentials = null;
    this.conversationId = "";
    this.enableAttachments = true;
    this.enableAudioRecording = true;
    this.enableVoiceCall = false;
    this.enableNotificationSound = true;
    this.notificationsMuted = false;
    this.enableChatSwitching = false;
    this.disableAutoFocus = false;
    this.isDark = false;
    this.otherUnreadCount = 0;
  }

  private _activeConversationId = "";
  private _subscribedConversationId = "";
  private _subscribedCredentials: Credentials | null = null;
  private _chatListCredentials: Credentials | null = null;
  private _conversations: Conversation[] | null = null;
  private _conversationPreviews: ConversationPreviewMap = {};
  private _typingByConversation: ConversationTypingMap = {};
  private _unreadState: StoredUnreadState | null = null;
  private _unreadStorageUnsub: (() => void) | null = null;
  private _internalUnreadDividerAfterTimestamp: number | undefined = undefined;
  private _searchQuery = "";
  private _nameCache = new Map<string, string | null>();
  private _nameUnsubs = new Map<string, () => void>();
  private _conversationsUnsub: (() => void) | null = null;
  private _previewsManager: ConversationPreviewsManager | null = null;
  private _allTypingUnsub: (() => void) | null = null;
  private _mobileShowList = false;
  private _isMobile = false;
  private _responsiveUnsub: (() => void) | null = null;

  private _conversationKey: string | null = null;
  private _messages: DecipheredMessage[] | null = null;
  private _isSyncingMessages = false;
  private _hasFreshMessages = false;
  private _hadMessages = false;
  private _lastMessageSubscriptionKey: string | null | undefined = undefined;
  private _lastMessageCount = 0;
  private _canLoadMore = false;
  private _loadMore: () => void = () => {};
  private _typingNames: string[] = [];
  private _identityDetails: IdentityDetails = {};
  private _ephemeralStreams: EphemeralStreamEvent[] = [];
  private _uiElements: UiElement[] = [];
  private _hasAccess = true;
  private _keyDecryptError: Error | null = null;
  private _convNotFound = false;
  private _conversationTitle = "";
  private _isGroupChat = false;
  private _progressMax = new Map<string, number>();
  private _profileAuthorId: string | null = null;
  private _participants: Participant[] = [];
  private _showParticipantsPopup = false;
  private _copiedParticipantId: string | null = null;
  private _showSecretIdentityPopup = false;
  private _showImportIdentityPopup = false;
  private _editingSidebarConvId: string | null = null;
  private _sidebarRenameInput = "";
  private _sidebarRenameOriginal = "";
  private _renaming = false;
  private _qrCodeDataUrl = "";
  private _transferUrl = "";
  private _copiedTransferUrl = false;
  private _importing = false;

  private _unsubs: (() => void)[] = [];
  private _typingNotifier: ReturnType<typeof createTypingNotifier> | null =
    null;
  private _suppressTypingAuthor: ((publicSignKey: string) => void) | null =
    null;
  private _voiceCall: VoiceCallController | null = null;

  public focusInput = (): void => {
    this.updateComplete.then(() => {
      const box = this.querySelector("chat-box");
      if (box instanceof ChatBox) box.focusInput();
    }).catch(() => {});
  };

  public scrollToBottom = (): void => {
    this.updateComplete.then(() => {
      const box = this.querySelector("chat-box");
      if (box instanceof ChatBox) box.scrollToBottom();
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
    this._activeConversationId = this.conversationId;
    this.addEventListener("click", this._handleClick);
    globalThis.addEventListener("keydown", this._handleGlobalKeydown);
    globalThis.addEventListener("focus", this._handleVisibilityOrFocus);
    globalThis.document?.addEventListener(
      "visibilitychange",
      this._handleVisibilityOrFocus,
    );
    if (this.enableChatSwitching) {
      this._responsiveUnsub = subscribeIsMobile((m) => {
        this._isMobile = m;
        this.requestUpdate();
      });
    }
    this._setupSubscriptions();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("click", this._handleClick);
    globalThis.removeEventListener("keydown", this._handleGlobalKeydown);
    globalThis.removeEventListener("focus", this._handleVisibilityOrFocus);
    globalThis.document?.removeEventListener(
      "visibilitychange",
      this._handleVisibilityOrFocus,
    );
    this._teardown();
  }

  private get _effectiveDark() {
    return this.darkModeOverride !== undefined
      ? this.darkModeOverride
      : this.isDark;
  }

  override willUpdate(changed: Map<PropertyKey, unknown>) {
    const conversationIdChanged = changed.has("conversationId") &&
      changed.get("conversationId") !== this.conversationId;
    if (conversationIdChanged) {
      if (this.conversationId || !this.enableChatSwitching) {
        this._activeConversationId = this.conversationId;
      }
    }
    const targetId = this._activeConversationId || this.conversationId;
    const conversationCredentialsChanged = !sameCredentials(
      this._subscribedCredentials,
      this.credentials,
    );
    const needsConversationReset = Boolean(this._subscribedConversationId) &&
      (conversationCredentialsChanged ||
        targetId !== this._subscribedConversationId);
    if (needsConversationReset) {
      this._teardownConversation();
    }
  }

  override updated(changed: Map<string, unknown>) {
    const chatSwitchingChanged = changed.has("enableChatSwitching") &&
      changed.get("enableChatSwitching") !== this.enableChatSwitching;
    if (chatSwitchingChanged) {
      if (this.enableChatSwitching) {
        if (!this._responsiveUnsub) {
          this._responsiveUnsub = subscribeIsMobile((m) => {
            this._isMobile = m;
            this.requestUpdate();
          });
        }
      } else {
        this._responsiveUnsub?.();
        this._responsiveUnsub = null;
        this._teardownChatListSubscriptions();
        this._resubscribeIdentities();
      }
    }

    if (!this.credentials) {
      this._teardownChatListSubscriptions();
      this._subscribedCredentials = null;
      return;
    }

    const chatListNeedsSetup = this.enableChatSwitching &&
      (!this._conversationsUnsub ||
        !sameCredentials(this._chatListCredentials, this.credentials));
    if (chatListNeedsSetup) {
      registerCredentials(this.credentials);
      this._setupChatListSubscriptions();
    }

    const targetId = this._activeConversationId || this.conversationId;
    const conversationNeedsSetup = Boolean(targetId) &&
      (targetId !== this._subscribedConversationId ||
        !sameCredentials(this._subscribedCredentials, this.credentials));
    if (conversationNeedsSetup) {
      this._setupConversationSubscriptions();
      if (!this.disableAutoFocus && !this._isMobile) {
        this.focusInput();
      }
    } else if (
      changed.has("initialConversation") &&
      this._participants.length === 0
    ) {
      this._applyInitialConversation(targetId);
    }
  }

  private _teardownConversation() {
    this._unsubs.forEach((u) => u());
    this._unsubs = [];
    this._typingNotifier?.stop();
    this._typingNotifier = null;
    this._suppressTypingAuthor = null;
    this._voiceCall?.cleanup();
    this._voiceCall = null;
    this._messagesStream?.unsubscribe();
    this._messagesStream = null;
    this._progressMax.clear();
    this._hadMessages = false;
    this._lastMessageSubscriptionKey = undefined;
    this._lastMessageCount = 0;
    this._participants = [];
    this._showParticipantsPopup = false;
    this._copiedParticipantId = null;
    this._messages = null;
    this._isSyncingMessages = false;
    this._hasFreshMessages = false;
    this._conversationKey = null;
    this._ephemeralStreams = [];
    this._uiElements = [];
    this._typingNames = [];
    this._hasAccess = true;
    this._keyDecryptError = null;
    this._convNotFound = false;
    this._conversationTitle = "";
    this._subscribedConversationId = "";
  }

  private _teardownChatListSubscriptions() {
    this._conversationsUnsub?.();
    this._conversationsUnsub = null;
    this._previewsManager?.unsubscribe();
    this._previewsManager = null;
    this._allTypingUnsub?.();
    this._allTypingUnsub = null;
    this._unreadStorageUnsub?.();
    this._unreadStorageUnsub = null;
    this._unreadState = null;
    this._internalUnreadDividerAfterTimestamp = undefined;
    this._conversationPreviews = {};
    this._typingByConversation = {};
    this._chatListCredentials = null;
  }

  private _teardown() {
    this._teardownConversation();
    this._teardownChatListSubscriptions();
    this._subscribedCredentials = null;
    this._identityUnsub?.();
    this._identityUnsub = null;
    this._lastIdentityKeys = "";
    this._identityDetails = {};
    this._nameUnsubs.forEach((u) => u());
    this._nameUnsubs.clear();
    this._nameCache.clear();
    this._responsiveUnsub?.();
    this._responsiveUnsub = null;
  }

  private _setupSubscriptions() {
    if (!this.credentials) return;
    registerCredentials(this.credentials);
    if (this.enableChatSwitching) {
      this._setupChatListSubscriptions();
    }
    this._setupConversationSubscriptions();
  }

  private _isConversationVisiblyOpen(conversationId: string): boolean {
    if (!this.enableChatSwitching) return false;
    if (this._isMobile && this._mobileShowList) return false;
    if (globalThis.document?.visibilityState === "hidden") return false;
    const currentId = this._activeConversationId || this.conversationId;
    return currentId === conversationId;
  }

  private _markConversationReadIfNeeded(conversationId: string): boolean {
    if (!this._unreadState || !conversationId) return false;
    const conv = this._conversations?.find((c) => c.id === conversationId);
    const preview = this._conversationPreviews[conversationId];
    const readTs = latestKnownConversationTimestamp(conv, preview);
    const next = markConversationRead(
      this._unreadState,
      conversationId,
      readTs,
    );
    if (next === this._unreadState) return false;
    this._unreadState = next;
    writeUnreadState(next);
    return true;
  }

  private _handleVisibilityOrFocus = () => {
    if (globalThis.document?.visibilityState === "hidden") return;
    const currentId = this._activeConversationId || this.conversationId;
    if (
      currentId &&
      this._isConversationVisiblyOpen(currentId) &&
      this._markConversationReadIfNeeded(currentId)
    ) {
      this.requestUpdate();
    }
  };

  private _setupChatListSubscriptions() {
    if (!this.credentials) return;
    if (
      this._conversationsUnsub &&
      sameCredentials(this._chatListCredentials, this.credentials)
    ) {
      return;
    }
    this._teardownChatListSubscriptions();
    this._chatListCredentials = this.credentials;
    const { publicSignKey } = this.credentials;
    this._unreadState = readUnreadState(publicSignKey);
    this._unreadStorageUnsub = subscribeUnreadStateStorage(
      publicSignKey,
      (next) => {
        this._unreadState = next;
        this.requestUpdate();
      },
    );
    this._previewsManager = createConversationPreviewsManager(
      this.credentials,
      (map) => {
        this._conversationPreviews = map;
        const currentId = this._activeConversationId || this.conversationId;
        if (currentId && this._isConversationVisiblyOpen(currentId)) {
          this._markConversationReadIfNeeded(currentId);
        }
        this.requestUpdate();
      },
    );
    this._allTypingUnsub = subscribeAllTypingStates(
      this.credentials,
      (map) => {
        this._typingByConversation = map;
        this.requestUpdate();
      },
    );
    this._conversationsUnsub = subscribeConversations(
      this.credentials,
      (convs) => {
        this._conversations = convs;
        if (convs) {
          if (!this._unreadState) {
            this._unreadState = seedUnreadState(null, publicSignKey, convs);
            writeUnreadState(this._unreadState);
          }
          this._previewsManager?.setConversations(convs);
        }
        convs?.forEach((conv) => {
          if (!isUnnamedConversation(conv.title)) return;
          conv.participants.forEach((p) => {
            if (
              p.publicSignKey !== this.credentials!.publicSignKey && !p.name
            ) {
              this._subscribeName(p.publicSignKey);
            }
          });
        });
        this._identityDetails = mergeIdentityDetails(
          this._identityDetails,
          extractInlineIdentityDetails(this._participants, convs),
        );
        this._resubscribeIdentities();
        const currentId = this._activeConversationId || this.conversationId;
        if (currentId && this._isConversationVisiblyOpen(currentId)) {
          this._markConversationReadIfNeeded(currentId);
        }
        if (
          !this._activeConversationId && convs && convs.length > 0 &&
          this.enableChatSwitching
        ) {
          this._selectConversation(convs[0].id);
        }
        this.requestUpdate();
      },
    );
  }

  private _subscribeName(publicSignKey: string) {
    if (this._nameUnsubs.has(publicSignKey)) return;
    const unsub = subscribeUserName(publicSignKey, (name) => {
      this._nameCache.set(publicSignKey, name);
      this.requestUpdate();
    });
    this._nameUnsubs.set(publicSignKey, unsub);
  }

  private _selectConversation(id: string) {
    if (this._activeConversationId === id && !this._mobileShowList) {
      this.scrollToBottom();
      return;
    }
    if (this.enableChatSwitching && this.credentials && this._unreadState) {
      const status = computeConversationUnread({
        conversationId: id,
        preview: this._conversationPreviews[id],
        selfPublicSignKey: this.credentials.publicSignKey,
        state: this._unreadState,
        isActivelyViewing: false,
      });
      this._internalUnreadDividerAfterTimestamp = status.count > 0
        ? status.effectiveReadAt
        : undefined;
      this._markConversationReadIfNeeded(id);
    } else {
      this._internalUnreadDividerAfterTimestamp = undefined;
    }
    this._activeConversationId = id;
    this._mobileShowList = false;
    if (
      this._subscribedConversationId !== id ||
      !sameCredentials(this._subscribedCredentials, this.credentials)
    ) {
      this._teardownConversation();
      this._setupConversationSubscriptions();
    }
    this.onConversationChange?.(id);
    this.dispatchEvent(
      new CustomEvent("conversation-change", {
        bubbles: true,
        composed: true,
        detail: { conversationId: id },
      }),
    );
    this.requestUpdate();
    if (!this.disableAutoFocus && !this._isMobile) {
      this.focusInput();
    }
  }

  private _applyInitialConversation(targetId: string) {
    const seed = this.initialConversation;
    if (!seed || seed.id !== targetId || this._participants.length > 0) return;
    this._conversationTitle = seed.title || "";
    this._isGroupChat = seed.participants.length > 2;
    this._participants = seed.participants;
    this._identityDetails = mergeIdentityDetails(
      this._identityDetails,
      extractInlineIdentityDetails(
        this._participants,
        this.enableChatSwitching ? this._conversations : null,
      ),
    );
  }

  private _setupConversationSubscriptions() {
    const targetId = this._activeConversationId || this.conversationId;
    if (!this.credentials || !targetId) return;
    this._subscribedConversationId = targetId;
    this._subscribedCredentials = this.credentials;
    registerCredentials(this.credentials);
    this._applyInitialConversation(targetId);

    const { publicSignKey } = this.credentials;

    this._typingNotifier = createTypingNotifier(
      targetId,
      publicSignKey,
    );

    this._voiceCall = createVoiceCall({
      conversationId: targetId,
      credentials: this.credentials,
      getConversationKey: () => this._conversationKey,
      getMessages: () => this._messages ?? [],
      onChange: () => this.requestUpdate(),
    });

    this._unsubs.push(
      subscribeColdBootstrap(publicSignKey, ({ conversationBootstrap }) => {
        if (
          conversationBootstrap?.conversationId !== targetId ||
          this._participants.length > 0 ||
          !conversationBootstrap.participants
        ) {
          return;
        }
        this._conversationTitle = conversationBootstrap.title || "";
        this._isGroupChat = conversationBootstrap.participants.length > 2;
        this._participants = conversationBootstrap.participants;
        this._identityDetails = mergeIdentityDetails(
          this._identityDetails,
          extractInlineIdentityDetails(
            this._participants,
            this.enableChatSwitching ? this._conversations : null,
          ),
        );
        this.requestUpdate();
      }),
    );

    this._unsubs.push(
      subscribeAuthedQuery(
        this.credentials,
        {
          conversations: {
            participants: {},
            $: { where: { id: targetId } },
          },
        },
        ({ data }) => {
          if (!data) return;
          const conv = data.conversations[0];
          this._convNotFound = !conv;
          this._conversationTitle = conv?.title || "";
          this._isGroupChat = (conv?.participants.length ?? 0) > 2;
          this._participants = conv?.participants ?? [];
          this._identityDetails = mergeIdentityDetails(
            this._identityDetails,
            extractInlineIdentityDetails(
              this._participants,
              this.enableChatSwitching ? this._conversations : null,
            ),
          );
          this._resubscribeIdentities();
          this.requestUpdate();
        },
      ),
    );

    this._messagesStream = subscribeConversationMessagesStream(
      targetId,
      this.credentials,
      ({ messages, canLoadMore, loadMore, isSyncing, hasFreshData }) => {
        const nextIsSyncing = Boolean(isSyncing);
        const nextHasFresh = hasFreshData ?? true;
        const syncChanged = this._isSyncingMessages !== nextIsSyncing ||
          this._hasFreshMessages !== nextHasFresh;
        this._isSyncingMessages = nextIsSyncing;
        this._hasFreshMessages = nextHasFresh;
        if (!messages) {
          if (syncChanged) this.requestUpdate();
          return;
        }
        if (messages.length === 0 && this._hadMessages) {
          if (syncChanged) this.requestUpdate();
          return;
        }
        const messagesChanged = !this._messages ||
          this._messages.length !== messages.length ||
          this._messages.some((m, i) => m.id !== messages[i].id);
        const canLoadMoreChanged = this._canLoadMore !== canLoadMore;
        if (!messagesChanged && !canLoadMoreChanged && !syncChanged) return;
        if (messages.length > this._lastMessageCount) {
          const latestMessage = messages[0];
          if (latestMessage) {
            this._suppressTypingAuthor?.(latestMessage.publicSignKey);
          }
        }
        this._messages = messages;
        notifyConversationMessages(targetId, messages);
        this._lastMessageCount = messages.length;
        this._hadMessages = this._hadMessages || messages.length > 0;
        this._canLoadMore = canLoadMore;
        this._loadMore = loadMore;
        this._resubscribeIdentities();
        this._voiceCall?.handleMessages();
        this.requestUpdate();
      },
      this._conversationKey,
    );

    this._unsubs.push(
      subscribeConversationKey(
        targetId,
        this.credentials,
        (key) => {
          const resolved = nextConversationKey(this._conversationKey, key);
          if (resolved) this._keyDecryptError = null;
          if (resolved === this._lastMessageSubscriptionKey) return;
          this._lastMessageSubscriptionKey = resolved;
          this._conversationKey = resolved;
          this._messagesStream?.setConversationKey(resolved);
          this.requestUpdate();
        },
        (hasAccess) => {
          if (this._hasAccess !== hasAccess) {
            this._hasAccess = hasAccess;
            this.requestUpdate();
          }
        },
        (error) => {
          if (this._conversationKey) return;
          this._keyDecryptError = error instanceof Error
            ? error
            : new Error(String(error));
          this.requestUpdate();
        },
      ),
    );

    const typingSub = subscribeTypingStates(
      targetId,
      publicSignKey,
      (names) => {
        this._typingNames = names;
        this.requestUpdate();
      },
    );
    this._unsubs.push(typingSub.unsub);
    this._suppressTypingAuthor = typingSub.suppressAuthor;

    this._unsubs.push(
      subscribeEphemeralStreams(targetId, (streams) => {
        this._ephemeralStreams = streams;
        this._resubscribeIdentities();
        this.requestUpdate();
      }),
    );

    this._unsubs.push(
      subscribeAuthedQuery(
        this.credentials,
        {
          uiElements: {
            $: { where: { conversation: targetId } },
          },
        },
        ({ data }) => {
          this._uiElements = (data?.uiElements ?? []) as UiElement[];
          this.requestUpdate();
        },
      ),
    );
  }

  private _identityUnsub: (() => void) | null = null;
  private _lastIdentityKeys = "";
  private _messagesStream: ConversationMessagesStream | null = null;

  private _resubscribeIdentities() {
    const keys = collectIdentityKeys({
      messages: this._messages,
      participants: this._participants,
      ephemeralStreams: this._ephemeralStreams,
      conversations: this._conversations,
      enableChatSwitching: this.enableChatSwitching,
      knownDetails: this._identityDetails,
    });
    const sorted = [...new Set(keys)].sort().join(",");
    if (sorted === this._lastIdentityKeys) return;
    this._lastIdentityKeys = sorted;
    this._identityUnsub?.();
    if (empty(keys)) {
      this._identityUnsub = null;
      return;
    }
    this._identityUnsub = subscribeIdentityDetailsMap(keys, (details) => {
      this._identityDetails = mergeIdentityDetails(
        this._identityDetails,
        details,
      );
      this.requestUpdate();
    });
  }

  private _processMessages() {
    const allowedParticipantKeys = this._participants.length > 0
      ? new Set(this._participants.map((p) => p.publicSignKey))
      : undefined;
    return processChatState({
      messages: this._messages,
      details: this._identityDetails,
      uiElements: this._uiElements,
      ephemeralStreams: this._ephemeralStreams,
      progressMax: this._progressMax,
      allowedParticipantKeys,
    });
  }

  private _bumpConversationUpdatedAt(
    conversationId: string,
    timestamp: number,
  ) {
    if (!this._conversations) return;
    this._conversations = sortConversations(
      this._conversations.map((c) =>
        c.id === conversationId
          ? { ...c, updatedAt: Math.max(c.updatedAt ?? 0, timestamp) }
          : c
      ),
    );
    this.requestUpdate();
  }

  private _handleSend = (text: string, replyTo?: string) => {
    const targetId = this._activeConversationId || this.conversationId;
    if (!this.credentials || !targetId) return;
    const now = Date.now();
    this._internalUnreadDividerAfterTimestamp = undefined;
    this._markConversationReadIfNeeded(targetId);
    this._bumpConversationUpdatedAt(targetId, now);
    notifyOptimisticConversationPreview(targetId, {
      id: `optimistic-${now}`,
      type: "text",
      text,
      publicSignKey: this.credentials.publicSignKey,
      timestamp: now,
    });
    this.dispatchEvent(
      new CustomEvent("message-sent", {
        bubbles: true,
        composed: true,
        detail: { conversationId: targetId, timestamp: now },
      }),
    );
    const message: InternalMessage = { type: "text", text, replyTo };
    const sendPromise = this._conversationKey
      ? sendMessageWithKey({
        conversationKey: this._conversationKey,
        credentials: this.credentials,
        message,
        conversation: targetId,
      })
      : sendMessage({
        credentials: this.credentials,
        conversation: targetId,
        message,
      });
    this._typingNotifier?.onBlurOrSend();
    return sendPromise
      .then(() => {
        if ((this._activeConversationId || this.conversationId) === targetId) {
          this._messagesStream?.reconcileAfterSend?.();
        }
      })
      .catch((err) => {
        console.error("Failed to send message", err);
        throw err;
      });
  };

  private _handleSendWithAttachments = async (
    text: string,
    files: File[],
    audioDuration?: number,
    replyTo?: string,
  ) => {
    const targetId = this._activeConversationId || this.conversationId;
    if (!this._conversationKey || !this.credentials || !targetId) return;
    const now = Date.now();
    this._internalUnreadDividerAfterTimestamp = undefined;
    this._markConversationReadIfNeeded(targetId);
    this._bumpConversationUpdatedAt(targetId, now);
    notifyOptimisticConversationPreview(targetId, {
      id: `optimistic-${now}`,
      type: "text",
      text,
      attachments: files.map((f) => createLocalAttachment(f, audioDuration)),
      publicSignKey: this.credentials.publicSignKey,
      timestamp: now,
    });
    this.dispatchEvent(
      new CustomEvent("message-sent", {
        bubbles: true,
        composed: true,
        detail: { conversationId: targetId, timestamp: now },
      }),
    );
    const uploaded = await Promise.all(
      files.map((file) =>
        uploadAttachment({
          credentials: this.credentials!,
          conversationId: targetId,
          conversationKey: this._conversationKey!,
          file,
          durationOverride: audioDuration,
        })
      ),
    ).catch((err) => {
      console.error("Failed to upload attachments", err);
      alert(
        `Failed to send message: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw err;
    });
    const failed = uploaded.find((res): res is { error: string } =>
      "error" in res
    );
    if (failed) {
      const failedIdx = uploaded.indexOf(failed);
      const fileName = files[failedIdx]?.name || "file";
      alert(`Failed to upload ${fileName}: ${failed.error}`);
      throw new Error(failed.error);
    }
    const attachments = uploaded.filter(
      (res): res is Attachment => !("error" in res),
    );
    await sendMessageWithKey({
      conversationKey: this._conversationKey,
      credentials: this.credentials,
      message: { type: "text", text, attachments, replyTo },
      conversation: targetId,
    }).catch((err) => {
      console.error("Failed to send message with attachments", err);
      alert(
        `Failed to send message: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw err;
    });
    if ((this._activeConversationId || this.conversationId) === targetId) {
      this._messagesStream?.reconcileAfterSend?.();
    }
    this._typingNotifier?.onBlurOrSend();
  };

  private _handleDecryptAttachment = async (url: string) => {
    if (!this._conversationKey) throw new Error("No conversation key");
    const arrayBuffer = await downloadAttachment({
      url,
      conversationKey: this._conversationKey,
    });
    return URL.createObjectURL(new Blob([arrayBuffer]));
  };

  private _handleEdit = (messageId: string, newText: string) => {
    const targetId = this._activeConversationId || this.conversationId;
    if (!this._conversationKey || !this.credentials || !targetId) return;
    const now = Date.now();
    const latestTextMsg = (this._messages ?? []).find((m) => m.type === "text");
    if (latestTextMsg && latestTextMsg.id === messageId) {
      notifyOptimisticConversationPreview(targetId, {
        id: `optimistic-edit-${now}`,
        type: "edit",
        editOf: messageId,
        text: newText,
        publicSignKey: this.credentials.publicSignKey,
        timestamp: now,
      });
    }
    return sendMessageWithKey({
      conversationKey: this._conversationKey,
      credentials: this.credentials,
      message: { type: "edit", editOf: messageId, text: newText },
      conversation: targetId,
    })
      .then(() => {
        if ((this._activeConversationId || this.conversationId) === targetId) {
          this._messagesStream?.reconcileAfterSend?.();
        }
      })
      .catch((err) => {
        console.error("Failed to edit message", err);
        throw err;
      });
  };

  private _handleReact = (
    messageId: string,
    emoji: string,
    remove?: boolean,
  ) => {
    const targetId = this._activeConversationId || this.conversationId;
    if (!this._conversationKey || !this.credentials || !targetId) return;
    if (!remove) {
      const now = Date.now();
      notifyOptimisticConversationPreview(targetId, {
        id: `optimistic-react-${now}`,
        type: "reaction",
        reactTo: messageId,
        emoji,
        text: "",
        publicSignKey: this.credentials.publicSignKey,
        timestamp: now,
      });
    }
    return sendMessageWithKey({
      conversationKey: this._conversationKey,
      credentials: this.credentials,
      message: { type: "reaction", reactTo: messageId, emoji, remove },
      conversation: targetId,
    })
      .then(() => {
        if ((this._activeConversationId || this.conversationId) === targetId) {
          this._messagesStream?.reconcileAfterSend?.();
        }
      })
      .catch((err) => {
        console.error("Failed to send reaction", err);
        throw err;
      });
  };

  private _handleSendLocation = (
    latitude: number,
    longitude: number,
    label?: string,
  ) => {
    const targetId = this._activeConversationId || this.conversationId;
    if (!this._conversationKey || !this.credentials || !targetId) return;
    const now = Date.now();
    this._internalUnreadDividerAfterTimestamp = undefined;
    this._markConversationReadIfNeeded(targetId);
    this._bumpConversationUpdatedAt(targetId, now);
    notifyOptimisticConversationPreview(targetId, {
      id: `optimistic-loc-${now}`,
      type: "text",
      text: "",
      attachments: [{ type: "location", latitude, longitude, label }],
      publicSignKey: this.credentials.publicSignKey,
      timestamp: now,
    });
    this.dispatchEvent(
      new CustomEvent("message-sent", {
        bubbles: true,
        composed: true,
        detail: { conversationId: targetId, timestamp: now },
      }),
    );
    return sendMessageWithKey({
      conversationKey: this._conversationKey,
      credentials: this.credentials,
      message: {
        type: "text",
        text: "",
        attachments: [{ type: "location", latitude, longitude, label }],
      },
      conversation: targetId,
    })
      .then(() => {
        if ((this._activeConversationId || this.conversationId) === targetId) {
          this._messagesStream?.reconcileAfterSend?.();
        }
      })
      .catch((err) => {
        console.error("Failed to send location", err);
        throw err;
      });
  };

  private _handleInputActivity = () => {
    this._typingNotifier?.onInput();
  };

  private _handleAvatarClick = (authorId: string) => {
    this._profileAuthorId = authorId;
    this.requestUpdate();
  };

  private _handleShowParticipants = () => {
    this._showParticipantsPopup = true;
    this.requestUpdate();
  };

  private _handleNewThread = async () => {
    if (!this.credentials || empty(this._participants)) return;
    const participantKeys = sort(
      unique([
        this.credentials.publicSignKey,
        ...this._participants.map((p) => p.publicSignKey),
      ]),
    );
    try {
      const res = await createConversation(accessAdminDb)(
        participantKeys,
        "",
        this.credentials,
      );
      if ("error" in res) {
        console.error("Failed to create new thread", res.error);
        return;
      }
      this._selectConversation(res.conversationId);
      this.onNewThread?.(res.conversationId);
      this.dispatchEvent(
        new CustomEvent("new-thread", {
          bubbles: true,
          composed: true,
          detail: { conversationId: res.conversationId },
        }),
      );
    } catch (err) {
      console.error("Failed to create new thread", err);
    }
  };

  private _handleCloseParticipants = () => {
    this._showParticipantsPopup = false;
    this.requestUpdate();
  };

  private _currentDisplayTitle() {
    const targetId = this._activeConversationId || this.conversationId;
    return resolveConversationDisplayName(
      {
        id: targetId,
        title: this._conversationTitle,
        participants: this._participants,
      },
      this.credentials?.publicSignKey ?? "",
      this._nameCache,
      this._identityDetails,
    );
  }

  private _startSidebarRename = (convId: string, currentTitle: string) => {
    if (!this.credentials || !convId) return;
    this._editingSidebarConvId = convId;
    this._sidebarRenameInput = currentTitle;
    this._sidebarRenameOriginal = currentTitle;
    this.performUpdate();
    const input = this.querySelector<HTMLInputElement>(
      '[data-testid="sidebar-rename-input"]',
    );
    input?.focus();
    input?.select();
  };

  private _onSidebarRenameInput = (e: Event) => {
    if (e.target instanceof HTMLInputElement) {
      this._sidebarRenameInput = e.target.value;
    }
  };

  private _cancelSidebarRename = () => {
    this._editingSidebarConvId = null;
    this._sidebarRenameInput = "";
    this._sidebarRenameOriginal = "";
    this.requestUpdate();
  };

  private _commitSidebarRename = () => {
    const convId = this._editingSidebarConvId;
    if (!convId) return;
    const trimmed = this._sidebarRenameInput.trim();
    const original = this._sidebarRenameOriginal;
    this._editingSidebarConvId = null;
    this._sidebarRenameInput = "";
    this._sidebarRenameOriginal = "";
    this.requestUpdate();
    if (trimmed && trimmed !== original) this._submitRename(convId, trimmed);
  };

  private _onSidebarRenameKeydown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      this._commitSidebarRename();
    } else if (e.key === "Escape") {
      e.preventDefault();
      this._cancelSidebarRename();
    }
  };

  private _handleRenameConversation = (
    e: CustomEvent<{ title?: string }>,
  ) => {
    const trimmed = e.detail?.title?.trim();
    const convId = this._activeConversationId || this.conversationId;
    if (trimmed && convId) this._submitRename(convId, trimmed);
  };

  private _submitRename = async (convId: string, trimmed: string) => {
    if (!trimmed || !this.credentials || !convId || this._renaming) return;
    this._renaming = true;
    const prevTitle = this._conversationTitle;
    const prevConversations = this._conversations;
    const activeId = this._activeConversationId || this.conversationId;
    if (convId === activeId) {
      this._conversationTitle = trimmed;
    }
    if (this._conversations) {
      this._conversations = this._conversations.map((c) =>
        c.id === convId ? { ...c, title: trimmed } : c
      );
    }
    this.requestUpdate();
    this.dispatchEvent(
      new CustomEvent("conversation-renamed", {
        bubbles: true,
        composed: true,
        detail: { conversationId: convId, title: trimmed },
      }),
    );
    const rollback = () => {
      if (convId === activeId) this._conversationTitle = prevTitle;
      this._conversations = prevConversations;
      this.dispatchEvent(
        new CustomEvent("conversation-renamed", {
          bubbles: true,
          composed: true,
          detail: { conversationId: convId, title: prevTitle },
        }),
      );
    };
    try {
      const res = await renameConversation({
        conversationId: convId,
        title: trimmed,
        credentials: this.credentials,
      });
      if (!res.success) {
        rollback();
        console.error("Failed to rename conversation", res.error);
      }
    } catch (err) {
      rollback();
      console.error("Failed to rename conversation", err);
    } finally {
      this._renaming = false;
      this.requestUpdate();
    }
  };

  private _handleSecretIdentity = () => {
    if (!this.credentials) return;
    this._showSecretIdentityPopup = true;
    this._qrCodeDataUrl = "";
    this._transferUrl = "";
    this._copiedTransferUrl = false;
    this.requestUpdate();

    generateTransferUrl(this.credentials)
      .then(async (url) => {
        this._transferUrl = url;
        try {
          const QRCode = (await import("qrcode")).default;
          this._qrCodeDataUrl = await QRCode.toDataURL(url, {
            width: 184,
            margin: 1,
          });
        } catch (err) {
          console.error("Failed to generate QR code", err);
        }
        this.requestUpdate();
      })
      .catch((err) => {
        console.error("Failed to generate transfer URL", err);
      });
  };

  private _chatWithInFlight = false;

  private _handleClick = (e: MouseEvent) => {
    if (
      !this.enableChatSwitching || !this.credentials || e.button !== 0 ||
      e.ctrlKey || e.metaKey || e.shiftKey || e.altKey
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest("a");
    if (!anchor) return;
    const href = anchor.getAttribute("href") || anchor.href;
    if (!href) return;
    const parsed = parseChatWithUrl(href);
    if (!parsed) return;
    e.preventDefault();
    e.stopPropagation();
    this._handleChatWith(parsed.chatWith, parsed.topic);
  };

  private _handleChatWith = async (chatWith: string, topic?: string) => {
    if (!this.credentials || this._chatWithInFlight) return;
    if (this.onChatWith) {
      this.onChatWith(chatWith);
      return;
    }
    this._chatWithInFlight = true;
    try {
      let resolvedKey = chatWith;
      try {
        const res = await resolveHandle(chatWith);
        if (res && "publicSignKey" in res) {
          resolvedKey = res.publicSignKey;
        }
      } catch (_) {
        // fallback to chatWith
      }
      const myKey = this.credentials.publicSignKey;
      const participantKeys = sort(
        unique([myKey, resolvedKey]),
      );
      const existing = (this._conversations ?? []).find((c) => {
        const keys = sort(c.participants.map((p) => p.publicSignKey));
        return keys.length === participantKeys.length &&
          keys.every((k, i) => k === participantKeys[i]) &&
          (!topic || c.title === topic);
      });
      if (existing) {
        this._selectConversation(existing.id);
        return;
      }
      if (!(await confirmPaidOutreach(resolvedKey, myKey))) {
        return;
      }
      const title = topic || "";
      const res = await createConversation(accessAdminDb)(
        participantKeys,
        title,
        this.credentials,
      );
      if ("error" in res) {
        console.error("Failed to create conversation", res.error);
        return;
      }
      this._selectConversation(res.conversationId);
      this.onNewThread?.(res.conversationId);
      this.dispatchEvent(
        new CustomEvent("new-thread", {
          bubbles: true,
          composed: true,
          detail: { conversationId: res.conversationId },
        }),
      );
    } catch (err) {
      console.error("Failed to start chat with", err);
    } finally {
      this._chatWithInFlight = false;
    }
  };

  private _handleImportIdentity = () => {
    this._showImportIdentityPopup = true;
    this._importing = false;
    this.requestUpdate();
  };

  private _handleCopyTransferUrl = async () => {
    try {
      if (!this._transferUrl || !(await copyToClipboard(this._transferUrl))) {
        return;
      }
      this._copiedTransferUrl = true;
      this.requestUpdate();
      setTimeout(() => {
        this._copiedTransferUrl = false;
        this.requestUpdate();
      }, 2000);
    } catch (err) {
      console.error("Failed to copy transfer URL", err);
    }
  };

  private _handleImportKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      this._handleImportSubmit();
    }
  };

  private _handleImportSubmit = async () => {
    const input = this.querySelector("#import-identity-input") as
      | HTMLInputElement
      | null;
    const v = input?.value?.trim();
    if (!v) {
      alert("Please paste your secret key or transfer URL");
      return;
    }
    this._importing = true;
    this.requestUpdate();
    try {
      const creds = await importIdentity(v);
      if (creds) {
        saveCredentials("aliceAndBotCredentials", creds);
        this.credentials = creds;
        this._showImportIdentityPopup = false;
        this.dispatchEvent(
          new CustomEvent("import-identity-success", {
            bubbles: true,
            composed: true,
            detail: { credentials: creds },
          }),
        );
        this._teardown();
        this._setupSubscriptions();
      } else {
        alert("Invalid secret key or transfer URL");
      }
    } catch (err) {
      console.error(err);
      alert("Failed to import identity");
    } finally {
      this._importing = false;
      this.requestUpdate();
    }
  };

  private _handleParticipantClick = (authorId: string) => {
    this._showParticipantsPopup = false;
    this._profileAuthorId = authorId;
    this.requestUpdate();
  };

  private _handleCopyParticipant = async (e: Event, key: string) => {
    e.stopPropagation();
    try {
      await copyToClipboard(key);
      this._copiedParticipantId = key;
      this.requestUpdate();
      setTimeout(() => {
        this._copiedParticipantId = null;
        this.requestUpdate();
      }, 1500);
    } catch (err) {
      console.error("Failed to copy participant key", err);
    }
  };

  private _handleStartCall = () => {
    this._voiceCall?.startCall();
  };
  private _handleAcceptCall = () => {
    this._voiceCall?.acceptCall();
  };
  private _handleRejectCall = () => {
    this._voiceCall?.rejectCall();
  };
  private _handleEndCall = () => {
    this._voiceCall?.endCall();
  };
  private _handleToggleMute = () => {
    this._voiceCall?.toggleMute();
  };

  private _closeProfile = () => {
    this._profileAuthorId = null;
    this.requestUpdate();
  };

  private _filteredConversations(): Conversation[] {
    if (!this._conversations) return [];
    const myKey = this.credentials?.publicSignKey ?? "";
    const query = this._searchQuery.trim().toLowerCase();
    return query
      ? this._conversations.filter((c) =>
        resolveConversationDisplayName(
          c,
          myKey,
          this._nameCache,
          this._identityDetails,
        ).toLowerCase().includes(query)
      )
      : this._conversations;
  }

  private _handleGlobalKeydown = (e: KeyboardEvent) => {
    if (!this.enableChatSwitching || !this.credentials || e.defaultPrevented) {
      return;
    }
    const action = classifyGlobalShortcut(e);
    if (!action) return;
    if (action.type === "prev-thread" || action.type === "next-thread") {
      const ids = this._filteredConversations().map((c) => c.id);
      const currentId = this._activeConversationId || this.conversationId ||
        null;
      const nextId = nextThreadId(
        ids,
        currentId,
        action.type === "prev-thread" ? "prev" : "next",
      );
      if (nextId) {
        e.preventDefault();
        this._selectConversation(nextId);
      }
      return;
    }
    if (action.type === "focus-search") {
      const input = this.querySelector<HTMLInputElement>(
        '[data-testid="sidebar-search-input"]',
      );
      if (input) {
        e.preventDefault();
        input.focus();
        input.select();
      }
    }
  };

  private _handleSearchInput = (e: Event) => {
    this._searchQuery = (e.target as HTMLInputElement).value;
    this.requestUpdate();
  };

  private _handleSearchKeydown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      const first = this._filteredConversations()[0];
      if (first) {
        e.preventDefault();
        this._searchQuery = "";
        this._selectConversation(first.id);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this._searchQuery = "";
      this.requestUpdate();
      this.focusInput();
    }
  };

  private _renderConversationList(isDark: boolean) {
    if (!this._conversations) {
      return html`
        <div style="font-size:12px;color:${isDark
          ? "#888"
          : "#999"};padding:16px;text-align:center">
          Loading chats...
        </div>
      `;
    }
    const myKey = this.credentials?.publicSignKey ?? "";
    const filtered = this._filteredConversations();

    if (empty(filtered)) {
      return html`
        <div style="font-size:12px;color:${isDark
          ? "#888"
          : "#999"};padding:16px;text-align:center">
          No chats found
        </div>
      `;
    }

    const currentId = this._activeConversationId || this.conversationId;

    return filtered.map((conv) => {
      const isSelected = conv.id === currentId;
      const displayName = resolveConversationDisplayName(
        conv,
        myKey,
        this._nameCache,
        this._identityDetails,
      );
      const otherParticipant = conv.participants.find(
        (p) => p.publicSignKey !== myKey,
      );
      const otherKey = otherParticipant?.publicSignKey ?? conv.id;
      const baseColor = avatarColor(otherKey, isDark);
      const avatar = otherParticipant
        ? resolveParticipantAvatar(otherParticipant, this._identityDetails)
        : undefined;

      const preview = this._conversationPreviews[conv.id];
      const unread = computeConversationUnread({
        conversationId: conv.id,
        preview,
        selfPublicSignKey: myKey,
        state: this._unreadState,
        isActivelyViewing: this._isConversationVisiblyOpen(conv.id),
      });
      const unreadLabel = formatUnreadBadgeLabel(unread.count, unread.overflow);
      const typingNames = activeTypingNamesForConversation(
        this._typingByConversation[conv.id],
        preview,
      );
      const typingLabel = formatConversationTypingLabel(
        typingNames,
        conv.participants.length > 2,
      );
      const previewLine = preview
        ? formatConversationPreviewLine({
          preview,
          selfPublicSignKey: myKey,
          participants: conv.participants,
          nameCache: this._nameCache,
        })
        : null;
      const timeLabel = preview?.empty
        ? ""
        : formatConversationTime(preview?.timestamp || conv.updatedAt);
      const isPinned = isConversationPinned(conv);

      return html`
        <div
          class="alice-sidebar-item"
          data-conversation-id="${conv.id}"
          data-unread="${unread.isUnread ? "true" : "false"}"
          data-pinned="${isPinned ? "true" : "false"}"
          style="${sidebarItemStyle(
            isSelected,
            isDark,
            this.customColors,
          )}"
          @click="${() => this._selectConversation(conv.id)}"
        >
          <chat-avatar
            .image="${avatar}"
            .name="${displayName}"
            .baseColor="${baseColor}"
            .isDark="${isDark}"
          ></chat-avatar>
          <div style="${sidebarItemBodyStyle}">
            <div style="${sidebarItemTopRowStyle}">
              ${this._editingSidebarConvId === conv.id
                ? html`
                  <input
                    type="text"
                    data-testid="sidebar-rename-input"
                    maxlength="100"
                    aria-label="Rename chat"
                    .value="${this._sidebarRenameInput}"
                    style="${sidebarInlineRenameInputStyle(isDark)}"
                    @click="${(e: Event) => e.stopPropagation()}"
                    @input="${this._onSidebarRenameInput}"
                    @keydown="${this._onSidebarRenameKeydown}"
                    @blur="${this._commitSidebarRename}"
                  />
                `
                : html`
                  <div style="${sidebarItemTitleStyle(
                    isDark,
                    isSelected,
                    this.customColors,
                  )}">
                    ${displayName}
                  </div>
                `} ${timeLabel && this._editingSidebarConvId !== conv.id
                ? html`
                  <span style="${sidebarItemTimeStyle(
                    isDark,
                  )}">${timeLabel}</span>
                `
                : nothing}
            </div>
            <div style="${sidebarItemBottomRowStyle}">
              <div
                data-testid="conversation-preview-slot"
                style="${typingLabel
                  ? sidebarItemTypingStyle(isDark)
                  : sidebarItemPreviewStyle(isDark)}"
              >
                ${typingLabel || previewLine || nothing}
              </div>
              <span
                style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0">
                ${isPinned
                  ? html`
                    <span
                      data-testid="conversation-pin-indicator"
                      aria-label="Pinned"
                      style="${sidebarPinnedIndicatorStyle(isDark)}"
                    >${sidebarPinSvg}</span>
                  `
                  : nothing}
                ${unread.isUnread
                  ? unreadLabel
                    ? html`
                      <span
                        data-testid="conversation-unread-badge"
                        aria-label="${unread.count === 1
                          ? "1 unread message"
                          : `${unreadLabel} unread messages`}"
                        style="${sidebarUnreadBadgeStyle(isDark)}"
                      >${unreadLabel}</span>
                    `
                    : html`
                      <span
                        data-testid="conversation-unread-badge"
                        data-unread-dot
                        aria-label="Unread"
                        style="${sidebarUnreadDotStyle(isDark)}"
                      ></span>
                    `
                  : nothing}
              </span>
            </div>
          </div>
          <button
            type="button"
            title="Rename chat"
            class="alice-sidebar-rename-btn"
            style="${sidebarRenameButtonStyle(isDark, this.customColors)}"
            @click="${(e: Event) => {
              e.stopPropagation();
              this._startSidebarRename(conv.id, displayName);
            }}"
          >
            ${faPen}
          </button>
        </div>
      `;
    });
  }

  private _renderChatContent(isDark: boolean) {
    const targetId = this._activeConversationId || this.conversationId;
    if (!targetId) {
      return html`
        <div
          style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;width:100%;color:${this
            .customColors?.text ??
            (isDark ? "#888" : "#999")};background:${this.customColors
            ?.background ??
            (isDark ? "#111" : "#f9fafb")};font-family:sans-serif"
        >
          Select a chat to view messages
        </div>
      `;
    }
    if (this._convNotFound) {
      return notFoundHtml(this.customColors, isDark);
    }
    if (!this._hasAccess) {
      return accessDeniedHtml(
        this.onClose ?? this.onBack,
        this.customColors,
        isDark,
      );
    }
    if (this._keyDecryptError && !this._conversationKey) {
      return keyDecryptErrorHtml(
        this._keyDecryptError,
        this._handleImportIdentity,
        this.onClose ?? this.onBack,
        this.customColors,
        isDark,
      );
    }

    const { chatMessages, activeSpinners, activeProgress, activeStreams } = this
      ._processMessages();
    const isLoadingMessages = !this._messages ||
      (!this._hasFreshMessages && this._isSyncingMessages);

    return html`
      <chat-box
        .conversationId="${targetId}"
        .messages="${chatMessages}"
        .participants="${this._participants.map((p) => ({
          publicSignKey: p.publicSignKey,
          name: resolveParticipantName(p, this._identityDetails),
          avatar: resolveParticipantAvatar(p, this._identityDetails),
        }))}"
        .canLoadMore="${this._canLoadMore}"
        .loadMore="${this._loadMore}"
        .userId="${this.credentials?.publicSignKey ?? ""}"
        .credentials="${this.credentials}"
        .onSend="${this._handleSend}"
        .onSendWithAttachments="${this._handleSendWithAttachments}"
        .onBack="${this.onBack}"
        .onClose="${this.onClose}"
        .disableAutoFocus="${this.disableAutoFocus}"
        .title="${this._currentDisplayTitle()}"
        .typingUsers="${this._typingNames}"
        .isLoading="${isLoadingMessages}"
        .isSyncing="${!isLoadingMessages && this._isSyncingMessages}"
        .darkModeOverride="${this.darkModeOverride}"
        .customColors="${this.customColors}"
        .onDecryptAttachment="${this._handleDecryptAttachment}"
        .enableAttachments="${this.enableAttachments}"
        .enableAudioRecording="${this.enableAudioRecording}"
        .enableVoiceCall="${this.enableVoiceCall}"
        .enableNotificationSound="${this.enableNotificationSound}"
        .notificationsMuted="${this.notificationsMuted}"
        .onToggleNotificationsMute="${this.onToggleNotificationsMute}"
        .onOpenRoomInvite="${this.onOpenRoomInvite}"
        .roomBanner="${this.roomBanner}"
        .voiceCallState="${this._voiceCall?.getState() ?? "idle"}"
        .voiceCallDuration="${this._voiceCall?.getDuration() ?? 0}"
        .voiceCallMuted="${this._voiceCall?.getMuted() ?? false}"
        .remoteStream="${this._voiceCall?.getRemoteStream() ?? null}"
        .onStartCall="${this._handleStartCall}"
        .onAcceptCall="${this._handleAcceptCall}"
        .onRejectCall="${this._handleRejectCall}"
        .onEndCall="${this._handleEndCall}"
        .onToggleMute="${this._handleToggleMute}"
        .onEdit="${this._handleEdit}"
        .onReact="${this._handleReact}"
        .onSendLocation="${this._handleSendLocation}"
        .onInputActivity="${this._handleInputActivity}"
        .onAvatarClick="${this._handleAvatarClick}"
        .activeSpinners="${activeSpinners}"
        .activeProgress="${activeProgress}"
        .activeStreams="${activeStreams}"
        .isGroupChat="${this._isGroupChat}"
        .isDark="${isDark}"
        .emptyMessage="${this.emptyMessage}"
        .initialInput="${this.initialInput}"
        .suggestedMessages="${this.suggestedMessages}"
        .unreadDividerAfterTimestamp="${this.unreadDividerAfterTimestamp ??
          this._internalUnreadDividerAfterTimestamp}"
        .otherUnreadCount="${this.otherUnreadCount}"
        @new-thread="${this._handleNewThread}"
        @rename-conversation="${this._handleRenameConversation}"
        @show-participants="${this._handleShowParticipants}"
        @secret-identity="${this._handleSecretIdentity}"
        @import-identity="${this._handleImportIdentity}"
      ></chat-box>
    `;
  }

  override render(): TemplateResult | typeof nothing {
    if (
      !this.credentials ||
      (!this.conversationId && !this._activeConversationId &&
        !this.enableChatSwitching)
    ) {
      return nothing;
    }
    const isDark = this._effectiveDark;

    const renderPopups = () =>
      html`
        ${this._profileAuthorId
          ? html`
            <user-profile-popup
              .authorId="${this._profileAuthorId}"
              .authorName="${resolveName(this._identityDetails)(
                this._profileAuthorId,
              )}"
              .authorAvatar="${this._identityDetails[this._profileAuthorId]
                ?.avatar ?? ""}"
              .isDark="${isDark}"
              .onClose="${this._closeProfile}"
              .onChatWith="${this.onChatWith ??
                (this.enableChatSwitching ? this._handleChatWith : undefined)}"
            ></user-profile-popup>
          `
          : nothing} ${this._showParticipantsPopup
          ? html`
            <div style="${participantsOverlayStyle}" @click="${this
              ._handleCloseParticipants}">
              <div style="${participantsPopupStyle(isDark)}" @click="${(
                e: Event,
              ) => e.stopPropagation()}">
                <h3 style="${popupTitleStyle(isDark)}">Participants</h3>
                <div style="${participantsListStyle}">
                  ${this._participants.map((p) => {
                    const name = resolveParticipantName(
                      p,
                      this._identityDetails,
                    );
                    const avatar = resolveParticipantAvatar(
                      p,
                      this._identityDetails,
                    );
                    const baseColor = avatarColor(p.publicSignKey, isDark);
                    const isCopied =
                      this._copiedParticipantId === p.publicSignKey;
                    return html`
                      <div
                        style="${participantRowStyle(isDark)}"
                        @click="${() =>
                          this._handleParticipantClick(p.publicSignKey)}"
                        @mouseover="${(e: MouseEvent) => {
                          const target = e.currentTarget as HTMLElement;
                          target.style.background = isDark
                            ? "rgba(255,255,255,0.06)"
                            : "rgba(0,0,0,0.05)";
                        }}"
                        @mouseout="${(e: MouseEvent) => {
                          const target = e.currentTarget as HTMLElement;
                          target.style.background = isDark
                            ? "rgba(255,255,255,0.02)"
                            : "rgba(0,0,0,0.02)";
                        }}"
                      >
                        <div style="${participantInfoStyle}">
                          <chat-avatar
                            .image="${avatar}"
                            .name="${name}"
                            .baseColor="${baseColor}"
                            .isDark="${isDark}"
                          ></chat-avatar>
                          <div style="${participantMetaStyle}">
                            <div style="${participantNameStyle(
                              isDark,
                            )}">${name}</div>
                            <div style="${participantIdStyle(
                              isDark,
                            )}">${compactPublicKey(p.publicSignKey)}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          style="${copyButtonStyle(isDark)}"
                          @click="${(e: Event) =>
                            this._handleCopyParticipant(e, p.publicSignKey)}"
                        >
                          ${isCopied ? "Copied!" : "Copy ID"}
                        </button>
                      </div>
                    `;
                  })}
                </div>
                <button
                  type="button"
                  style="${closeButtonStyle(isDark)}"
                  @click="${this._handleCloseParticipants}"
                >
                  Close
                </button>
              </div>
            </div>
          `
          : nothing} ${this._showSecretIdentityPopup && this.credentials
          ? html`
            <div style="${participantsOverlayStyle}" @click="${() => {
              this._showSecretIdentityPopup = false;
              this.requestUpdate();
            }}">
              <div style="${participantsPopupStyle(isDark)}" @click="${(
                e: Event,
              ) => e.stopPropagation()}">
                <h3 style="${popupTitleStyle(isDark)}">Export Identity</h3>
                <p style="font-size:13px;opacity:0.9;text-align:center;line-height:1.4">
                  Scan this QR code with your mobile device to open Alice&Bot with your
                  export identity.
                </p>
                <div
                  style="display:flex;justify-content:center;align-items:center;width:200px;height:200px;background:#ffffff;border-radius:8px;padding:8px;margin: 0 auto;"
                >
                  ${this._qrCodeDataUrl
                    ? html`
                      <img
                        src="${this._qrCodeDataUrl}"
                        alt="Export Identity QR Code"
                        style="width:100%;height:100%"
                      />
                    `
                    : html`
                      <div style="color:#000000;font-size:14px">Generating...</div>
                    `}
                </div>
                <div
                  style="display:flex;flex-direction:column;gap:8px;width:100%;align-items:center"
                >
                  <button
                    type="button"
                    style="${copyButtonStyle(
                      isDark,
                    )};width:100%;padding:10px;border-radius:8px;cursor:pointer"
                    ?disabled="${!this._transferUrl}"
                    @click="${this._handleCopyTransferUrl}"
                  >
                    ${this._copiedTransferUrl
                      ? "Copied!"
                      : "Continue on another device"}
                  </button>
                  <button
                    type="button"
                    style="${closeButtonStyle(
                      isDark,
                    )};width:100%;padding:10px;border-radius:8px;cursor:pointer"
                    @click="${() => {
                      this._showSecretIdentityPopup = false;
                      this.requestUpdate();
                    }}"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          `
          : nothing} ${this._showImportIdentityPopup
          ? html`
            <div style="${participantsOverlayStyle}" @click="${() => {
              this._showImportIdentityPopup = false;
              this.requestUpdate();
            }}">
              <div style="${participantsPopupStyle(isDark)}" @click="${(
                e: Event,
              ) => e.stopPropagation()}">
                <h3 style="${popupTitleStyle(isDark)}">Import Identity</h3>
                <p style="font-size:13px;opacity:0.9;text-align:center;line-height:1.4">
                  Paste your secret key, credentials JSON, or transfer URL to import your
                  identity.
                </p>
                <input
                  type="text"
                  id="import-identity-input"
                  placeholder="Paste secret key or URL here"
                  style="width:100%;padding:10px;border-radius:8px;border:1px solid ${isDark
                    ? "#4b5563"
                    : "#d1d5db"};background:${isDark
                    ? "#2a2a2a"
                    : "#ffffff"};color:${isDark
                    ? "#ffffff"
                    : "#000000"};font-size:14px"
                  @keydown="${this._handleImportKeyDown}"
                />
                <div style="display:flex;gap:8px;justify-content:center;width:100%">
                  <button
                    type="button"
                    style="${closeButtonStyle(
                      isDark,
                    )};flex:1;padding:10px;border-radius:8px;cursor:pointer"
                    @click="${() => {
                      this._showImportIdentityPopup = false;
                      this.requestUpdate();
                    }}"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    id="import-identity-submit-btn"
                    style="${copyButtonStyle(
                      isDark,
                    )};flex:1;padding:10px;border-radius:8px;background:${isDark
                      ? "#3b82f6"
                      : "#2563eb"};color:#ffffff;cursor:pointer"
                    ?disabled="${this._importing}"
                    @click="${this._handleImportSubmit}"
                  >
                    ${this._importing ? "Importing..." : "Import"}
                  </button>
                </div>
              </div>
            </div>
          `
          : nothing}
      `;

    if (!this.enableChatSwitching) {
      return html`
        ${this._renderChatContent(isDark)} ${renderPopups()}
      `;
    }

    if (this._isMobile && this._mobileShowList) {
      return html`
        <style>${sidebarHoverStyles}</style>
        <div style="${mobileFullListStyle(isDark, this.customColors)}">
          <div style="${sidebarHeaderStyle(isDark)}">
            <div style="font-size:16px;font-weight:700;color:${this.customColors
              ?.text ?? (isDark ? "#fff" : "#111")}">Chats</div>
            <input
              type="text"
              data-testid="sidebar-search-input"
              placeholder="Search chats..."
              .value="${this._searchQuery}"
              @input="${this._handleSearchInput}"
              @keydown="${this._handleSearchKeydown}"
              style="${sidebarSearchInputStyle(isDark, this.customColors)}"
            />
          </div>
          <div style="${sidebarListStyle(this.customColors?.scrollbarColor)}">
            ${this._renderConversationList(isDark)}
          </div>
        </div>
        ${renderPopups()}
      `;
    }

    if (this._isMobile && !this._mobileShowList) {
      return html`
        <div style="${mainChatContainerStyle}">
          <button
            type="button"
            style="${mobileBackButtonStyle(isDark, this.customColors)}"
            @click="${() => {
              this._mobileShowList = true;
              this.requestUpdate();
            }}"
            title="All Chats"
          >
            ${chatsIconSvg}
            <span>Chats</span>
          </button>
          ${this._renderChatContent(isDark)}
        </div>
        ${renderPopups()}
      `;
    }

    return html`
      <style>${sidebarHoverStyles}</style>
      <div style="${chatSwitcherContainerStyle}">
        <div
          class="alice-sidebar-desktop"
          style="${sidebarContainerStyle(isDark, this.customColors)}"
        >
          <div style="${sidebarHeaderStyle(isDark)}">
            <input
              type="text"
              data-testid="sidebar-search-input"
              placeholder="Search chats..."
              .value="${this._searchQuery}"
              @input="${this._handleSearchInput}"
              @keydown="${this._handleSearchKeydown}"
              style="${sidebarSearchInputStyle(isDark, this.customColors)}"
            />
          </div>
          <div style="${sidebarListStyle(this.customColors?.scrollbarColor)}">
            ${this._renderConversationList(isDark)}
          </div>
        </div>
        <div style="${mainChatContainerStyle}">
          ${this._renderChatContent(isDark)}
        </div>
      </div>
      ${renderPopups()}
    `;
  }
}

if (!customElements.get("alice-connected-chat")) {
  customElements.define("alice-connected-chat", ConnectedChat);
}
