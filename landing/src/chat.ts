import { html, nothing, render, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { ConnectedChat } from "../../lit/components/connected-chat.ts";
import { createOverscrollStretchController } from "../../lit/components/overscroll-stretch.ts";
import {
  classifyGlobalShortcut,
  isMacPlatform,
  nextThreadId,
  shortcutHelpGroups,
} from "../../lit/components/shortcuts.ts";
import { retentionSummary } from "../../protocol/src/retention.ts";
import { buttonClass } from "./components.ts";
import { avatarColor, chatAvatar, spinner } from "./design-components.ts";
import { createMobileSwipeBackController } from "./mobileSwipeBack.ts";
import { createRowSwipeController } from "./swipe.ts";
import {
  chatWithMeLink,
  checkCryptoPaymentSigned,
  createConversation,
  createIdentity,
  type Credentials,
  getBalanceAndTransactionsSigned,
  getConversationKey,
  getProfile,
  prepareCryptoPaymentSigned,
  renameConversation,
  resolveHandle,
  sendMessage,
  setAlias,
  setIncomingConversationsDisabled,
  setName,
  setPriceTagSigned,
} from "../../protocol/src/clientApi.ts";
import {
  base64ToBase64Url,
  base64UrlToBase64,
  decryptSymmetric,
  type EncryptedSymmetric,
  encryptSymmetric,
  generateSymmetricKey,
} from "../../protocol/src/crypto.ts";
import {
  retrieveTransferPayload,
  storeTransferPayload,
} from "../../backend/src/api.ts";
import {
  closeLocalNotificationsForConversation,
  disablePush,
  dismissConversationNotifications,
  getPushSubscriptionStatus,
  type PushSubscriptionStatus,
  registerPush,
  sendTestNotification,
  setConversationPushMuted,
  unregisterPush,
} from "../../protocol/src/pushClient.ts";
import {
  clearPushKeyStore,
  loadNotificationPreferences,
  normalizeNotificationPreferences,
  type NotificationPreferences,
  saveNotificationPreferences,
  savePushCredentials,
} from "../../protocol/src/pushKeyStore.ts";
import { planRemoteNotificationDismiss } from "./notificationAck.ts";
import {
  isValidCredentials,
  shouldOverwriteCredentials,
} from "../../lit/core/credentials.ts";
import {
  canInstallPwa,
  isIosDevice,
  isStandaloneApp,
  subscribePwaInstall,
  triggerPwaInstall,
} from "./pwaInstall.ts";
import {
  copyToClipboard,
  isUnnamedConversation,
  resolveConversationDisplayName,
} from "../../lit/components/utils.ts";
import {
  fetchStarterAgentAvatars,
  inviteContextLabel,
  resolveStarterAgentAvatar,
  roomJoinContextLabel,
  shareOrCopyInviteLink,
  type StarterAgent,
  starterAgents,
} from "./starter-agents.ts";
import {
  buildAgentRoomInstructions,
  createRoomInviteLink,
  joinRoomWithInvite,
  type RoomInvitePayload,
} from "../../protocol/src/roomInvite.ts";
import {
  type AgentSetupTab,
  buildNodeSdkRoomSnippet,
  type RoomInviteEntry,
  roomSetupCard,
  roomSetupModal,
  shouldAutoShowRoomSetup,
} from "./roomSetup.ts";
import {
  chatPath,
  docsPath,
  homePath,
  mcpGuidePath,
  privacyPath,
  retentionPolicyPath,
  termsPath,
  widgetPath,
} from "./paths.ts";
import { currentQuery, navigate, onRouteLeave } from "./router.ts";
import { setActiveConversationGetter } from "./activeConversationBridge.ts";
import { subscribeDarkMode } from "../../lit/core/dark-mode.ts";
import { getCredentialsToCopy } from "../../lit/core/credentials.ts";
import { setDarkModeOverride } from "../../lit/core/dark-mode.ts";
import { registerCredentials } from "../../protocol/src/instantAuth.ts";
import {
  blurActiveInput,
  isTouchOnlyDevice,
  subscribeIsMobile,
} from "../../lit/core/responsive.ts";
import {
  accessAdminDb,
  accessDb,
  ensureInstantAuth,
  hintColdBootstrap,
} from "../../lit/core/instant-client.ts";
import { tx } from "@instantdb/core";
import {
  type Conversation,
  isConversationArchived,
  isConversationMutedByServer,
  isConversationPinned,
  sortConversations,
  subscribeConversations,
  subscribeIdentityProfile,
  subscribeUserName,
} from "../../lit/core/subscriptions.ts";
import {
  activeTypingNamesForConversation,
  type ConversationPreviewMap,
  conversationPreviewsCacheKey,
  type ConversationPreviewsManager,
  type ConversationTypingMap,
  createConversationPreviewsManager,
  formatConversationPreviewLine,
  formatConversationTime,
  formatConversationTypingLabel,
  subscribeAllTypingStates,
} from "../../lit/core/conversation-previews.ts";
import {
  computeConversationUnread,
  formatDocumentTitle,
  formatUnreadBadgeLabel,
  latestKnownConversationTimestamp,
  markConversationRead,
  markConversationUnread,
  readUnreadState,
  seedUnreadState,
  type StoredUnreadState,
  subscribeUnreadStateStorage,
  summarizeUnreadCounts,
  syncFaviconDot,
  syncNavigatorAppBadge,
  unreadStateStorageKey,
  writeUnreadState,
} from "../../lit/core/unread-state.ts";
import {
  addConversationsToFolderList,
  type ChatFolder,
  chatFoldersCacheKey,
  countUnreadInFolder,
  createChatFolderInDb,
  deleteChatFolderInDb,
  diffConversationIds,
  filterConversationsByFolder,
  filterUnfolderedConversations,
  generateFolderId,
  isConversationInFolder,
  maxFolderNameLength,
  normalizeFolderName,
  readCachedChatFolders,
  setConversationFolderMembershipInDb,
  sortChatFolders,
  subscribeChatFolders,
  toggleConversationInFolderList,
  updateChatFolderInDb,
  writeCachedChatFolders,
} from "../../lit/core/chat-folders.ts";
import {
  buildPaletteItems,
  clampPaletteIndex,
  type CommandPaletteAction,
  type CommandPaletteActionId,
  type CommandPaletteConversationItem,
  type CommandPaletteFolderItem,
  type CommandPaletteItem,
  filterFoldersByQuery,
  highlightMatchSegments,
  resolveFolderAfterConversationJump,
  stepPaletteIndex,
} from "../../lit/core/command-palette.ts";

import {
  buildChatUrl,
  chatConversationHistoryState,
  type ChatView,
  hasChatListBackState,
  parseChatUrlState,
  parseJoinFragment,
  parsePairFragment,
  planInitialConversationHistory,
} from "./chatUrlState.ts";

// --- Styles ---

const textColorStyle = "text-[#181715] dark:text-[#f3f1ea]";
const sectionSpacing = "mb-5";
const labelStyle =
  "block mb-2 text-sm font-medium text-[#181715] dark:text-[#e7e5df]";
const labelSmallStyle = "block text-xs text-[#66625b] dark:text-[#9c968c]";
const inputRowStyle = "flex gap-2 mb-2";
const inputStyle =
  "border px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#252420] border-[#cfc9bc] dark:border-[#3e3c36] text-[#181715] dark:text-[#f3f1ea] placeholder-[#59554d] dark:placeholder-[#a8a298] focus:outline-none focus:ring-2 focus:ring-[#39587f]/35 focus:border-[#39587f] dark:focus:border-[#6b93c4] transition-colors max-w-md";
const chatsSearchInputClass = (extra = "") =>
  `w-full pl-10 py-2.5 rounded-full bg-[#eae6dc] dark:bg-[#282723] border border-[#d5d0c3] dark:border-[#3d3b35] text-[#181715] dark:text-[#f3f1ea] placeholder-[#59554d] dark:placeholder-[#b5afa5] focus:outline-none focus:bg-white dark:focus:bg-[#2f2e29] focus:border-[#9c968a] dark:focus:border-[#5a574f] focus:ring-2 focus:ring-[#39587f]/25 text-[15px] leading-snug transition-colors ${extra}`;
const settingsCardClass =
  "bg-white dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#252420] rounded-2xl p-5 space-y-4";
const sidebarNewRoomButtonClass =
  "inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold bg-[#181715] hover:bg-[#2b2926] dark:bg-[#f3f1ea] dark:hover:bg-white text-[#faf9f5] dark:text-[#181715] transition-colors shrink-0 cursor-pointer disabled:opacity-50";
const hintStyle = "text-xs text-[#78736a] dark:text-[#8c867c] mt-1";
const storeCredentialsLabel = "Remember on this device";

const notificationPrefsStorageKey = "alicebot_notification_prefs";

const readLocalNotificationPrefs = (): NotificationPreferences => {
  try {
    const raw = globalThis.localStorage?.getItem(notificationPrefsStorageKey);
    return normalizeNotificationPreferences(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeNotificationPreferences(null);
  }
};

const writeLocalNotificationPrefs = (prefs: NotificationPreferences) => {
  try {
    globalThis.localStorage?.setItem(
      notificationPrefsStorageKey,
      JSON.stringify(prefs),
    );
  } catch {
    // ignore storage errors
  }
};

const notificationPrefsState: {
  prefs: NotificationPreferences;
  pushStatus: PushSubscriptionStatus;
  busy: boolean;
} = {
  prefs: readLocalNotificationPrefs(),
  pushStatus: {
    supported: false,
    permission: "unsupported",
    subscribed: false,
  },
  busy: false,
};

const refreshPushStatus = () =>
  getPushSubscriptionStatus()
    .then((status) => {
      notificationPrefsState.pushStatus = status;
      if (chatInitialized) rerenderChat();
    })
    .catch(() => {});

const syncNotificationPrefsFromStore = () =>
  Promise.all([loadNotificationPreferences(), getPushSubscriptionStatus()])
    .then(([stored, status]) => {
      const localRaw = (() => {
        try {
          return globalThis.localStorage?.getItem(notificationPrefsStorageKey);
        } catch {
          return null;
        }
      })();
      if (localRaw !== null) {
        const localPrefs = readLocalNotificationPrefs();
        notificationPrefsState.prefs = localPrefs;
        saveNotificationPreferences(localPrefs).catch(() => {});
      } else {
        notificationPrefsState.prefs = stored;
        writeLocalNotificationPrefs(stored);
      }
      notificationPrefsState.pushStatus = status;
      if (chatInitialized) rerenderChat();
    })
    .catch(() => {});

const updateNotificationPrefs = (patch: Partial<NotificationPreferences>) => {
  const next = normalizeNotificationPreferences({
    ...notificationPrefsState.prefs,
    ...patch,
  });
  notificationPrefsState.prefs = next;
  writeLocalNotificationPrefs(next);
  saveNotificationPreferences(next).catch(() => {});
  rerenderChat();
};

const pendingMuteChanges = new Map<string, boolean>();

const mutedSyncStorageKey = (publicSignKey: string) =>
  `alicebot_muted_synced_v1:${publicSignKey}`;

const sameStringSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item) => b.includes(item));

const isConversationMuted = (conversationId: string) => {
  const pending = pendingMuteChanges.get(conversationId);
  if (pending !== undefined) return pending;
  const conv = conversations?.find((c) => c.id === conversationId);
  if (conv && conv.mutedBy !== undefined) {
    return isConversationMutedByServer(conv);
  }
  return notificationPrefsState.prefs.mutedConversations.includes(
    conversationId,
  );
};

const applyConversationMuteLocally = (
  conversationId: string,
  muted: boolean,
  publicSignKey?: string,
) => {
  const nextMuted = muted
    ? Array.from(
      new Set([
        ...notificationPrefsState.prefs.mutedConversations,
        conversationId,
      ]),
    )
    : notificationPrefsState.prefs.mutedConversations.filter(
      (id) => id !== conversationId,
    );
  const nextPrefs = normalizeNotificationPreferences({
    ...notificationPrefsState.prefs,
    mutedConversations: nextMuted,
  });
  notificationPrefsState.prefs = nextPrefs;
  writeLocalNotificationPrefs(nextPrefs);
  saveNotificationPreferences(nextPrefs).catch(() => {});
  if (conversations && publicSignKey) {
    conversations = conversations.map((c) =>
      c.id === conversationId
        ? { ...c, mutedBy: muted ? [{ publicSignKey }] : [] }
        : c
    );
    writeCachedConversations(publicSignKey, conversations);
  }
};

const setConversationMuteState = (
  conversationId: string,
  muted: boolean,
  { silentToast = false }: { silentToast?: boolean } = {},
) => {
  const prevMuted = isConversationMuted(conversationId);
  const creds = credentials;
  pendingMuteChanges.set(conversationId, muted);
  applyConversationMuteLocally(conversationId, muted, creds?.publicSignKey);
  if (muted) {
    closeLocalNotificationsForConversation(conversationId).catch(() => {});
  }
  if (!silentToast) {
    showToast(
      muted
        ? "Notifications muted for this chat"
        : "Notifications unmuted for this chat",
      "success",
    );
  }
  rerenderChat();
  if (!creds) {
    pendingMuteChanges.delete(conversationId);
    return;
  }
  setConversationPushMuted(creds, conversationId, muted)
    .then(() => {
      if (pendingMuteChanges.get(conversationId) === muted) {
        pendingMuteChanges.delete(conversationId);
      }
    })
    .catch((err) => {
      console.error("Failed to update conversation mute state:", err);
      if (pendingMuteChanges.get(conversationId) === muted) {
        pendingMuteChanges.delete(conversationId);
        applyConversationMuteLocally(
          conversationId,
          prevMuted,
          creds.publicSignKey,
        );
        showToast("Failed to update notification mute", "error");
        rerenderChat();
      }
    });
};

const toggleConversationMute = (conversationId: string) =>
  setConversationMuteState(
    conversationId,
    !isConversationMuted(conversationId),
  );

const unmuteAllConversations = () => {
  const mutedIds = Array.from(
    new Set([
      ...notificationPrefsState.prefs.mutedConversations,
      ...(conversations ?? [])
        .filter((c) => isConversationMuted(c.id))
        .map((c) => c.id),
    ]),
  );
  mutedIds.forEach((id) =>
    setConversationMuteState(id, false, { silentToast: true })
  );
  showToast("All chats unmuted", "success");
};

const applyPendingMuteOverrides = (
  convs: Conversation[],
  publicSignKey: string,
): Conversation[] =>
  pendingMuteChanges.size === 0 ? convs : convs.map((c) => {
    const pending = pendingMuteChanges.get(c.id);
    if (pending === undefined) return c;
    return {
      ...c,
      mutedBy: pending ? [{ publicSignKey }] : [],
    };
  });

const syncMutedConversationsFromServer = (
  activeCredentials: Credentials,
  convs: Conversation[],
) => {
  const serverMutedSet = new Set(
    convs.filter(isConversationMutedByServer).map((c) => c.id),
  );
  const convIdSet = new Set(convs.map((c) => c.id));
  const migKey = mutedSyncStorageKey(activeCredentials.publicSignKey);
  const alreadyMigrated = (() => {
    try {
      return globalThis.localStorage?.getItem(migKey) === "1";
    } catch {
      return true;
    }
  })();
  if (!alreadyMigrated) {
    try {
      globalThis.localStorage?.setItem(migKey, "1");
    } catch {
      // ignore storage errors
    }
    const legacyToUpload = notificationPrefsState.prefs.mutedConversations
      .filter((id) => convIdSet.has(id) && !serverMutedSet.has(id));
    legacyToUpload.forEach((id) => {
      pendingMuteChanges.set(id, true);
      setConversationPushMuted(activeCredentials, id, true)
        .then(() => {
          if (pendingMuteChanges.get(id) === true) {
            pendingMuteChanges.delete(id);
          }
        })
        .catch(() => {
          if (pendingMuteChanges.get(id) === true) {
            pendingMuteChanges.delete(id);
          }
        });
    });
  }
  const effectiveMuted = convs
    .filter((c) => {
      const pending = pendingMuteChanges.get(c.id);
      return pending !== undefined ? pending : serverMutedSet.has(c.id);
    })
    .map((c) => c.id);
  if (
    !sameStringSet(
      effectiveMuted,
      notificationPrefsState.prefs.mutedConversations,
    )
  ) {
    const next = normalizeNotificationPreferences({
      ...notificationPrefsState.prefs,
      mutedConversations: effectiveMuted,
    });
    notificationPrefsState.prefs = next;
    writeLocalNotificationPrefs(next);
    saveNotificationPreferences(next).catch(() => {});
  }
};

const togglePushNotifications = () => {
  if (!credentials || notificationPrefsState.busy) return;
  const creds = credentials;
  const isCurrentlyActive = notificationPrefsState.pushStatus.subscribed &&
    notificationPrefsState.prefs.enabled;
  if (isCurrentlyActive) {
    updateNotificationPrefs({ enabled: false });
    showToast("Notifications disabled", "success");
    disablePush(creds)
      .catch((err) => {
        updateNotificationPrefs({ enabled: true });
        showToast(formatPushError(err), "error");
      })
      .finally(() => {
        refreshPushStatus();
        rerenderChat();
      });
    return;
  }
  notificationPrefsState.busy = true;
  rerenderChat();
  toastPromise(registerPush(creds), {
    loading: "Enabling notifications\u2026",
    success: "Notifications enabled",
    error: formatPushError,
  })
    .then(() => {
      pushNudgeState.triggered = false;
      updateNotificationPrefs({ enabled: true });
    })
    .catch(() => {})
    .finally(() => {
      notificationPrefsState.busy = false;
      refreshPushStatus();
      rerenderChat();
    });
};

const triggerTestNotification = () => {
  toastPromise(sendTestNotification(notificationPrefsState.prefs), {
    loading: "Sending test notification\u2026",
    success: "Test notification sent",
    error: formatPushError,
  }).catch(() => {});
};

// --- Module-level reactive state ---

let currentDark = false;
let currentIsMobile = false;
let chatInitialized = false;

type CloseWatcherLike = {
  addEventListener: (type: "close", listener: () => void) => void;
  destroy: () => void;
};

const isCloseWatcherLike = (value: unknown): value is CloseWatcherLike =>
  typeof value === "object" &&
  value !== null &&
  "addEventListener" in value &&
  typeof value.addEventListener === "function" &&
  "destroy" in value &&
  typeof value.destroy === "function";

const createCloseWatcher = (): CloseWatcherLike | null => {
  const ctor: unknown = Reflect.get(globalThis, "CloseWatcher");
  if (typeof ctor !== "function") return null;
  try {
    const instance: unknown = Reflect.construct(ctor, []);
    return isCloseWatcherLike(instance) ? instance : null;
  } catch {
    return null;
  }
};

let initialChatCloseWatcher: CloseWatcherLike | null = null;

const destroyInitialChatCloseWatcher = () => {
  if (!initialChatCloseWatcher) return;
  const watcher = initialChatCloseWatcher;
  initialChatCloseWatcher = null;
  watcher.destroy();
};

subscribeDarkMode((d) => {
  currentDark = d;
  if (chatInitialized) rerenderChat();
});
subscribeIsMobile((m) => {
  currentIsMobile = m;
  if (!m) destroyInitialChatCloseWatcher();
  if (chatInitialized) rerenderChat();
});
subscribePwaInstall(() => {
  if (chatInitialized) rerenderChat();
});

type View = ChatView;

let credentials: Credentials | null = null;
let credentialsChecked = false;
let selectedConversation: string | null = null;
let view: View = "chats";
let conversations: Conversation[] | null = null;
let conversationPreviews: ConversationPreviewMap = {};
let typingByConversation: ConversationTypingMap = {};
let unreadState: StoredUnreadState | null = null;
let openChatUnreadBanner:
  | { conversationId: string; readAtBeforeOpen: number }
  | null = null;
let searchQuery = "";
let initializedFromQuery = false;
let handledChatWith: string | null = null;
let chatWithInFlight = false;
let transferImportInFlight = false;
const pendingMcpPair: {
  code: string | null;
  conversationId: string | null;
  sending: boolean;
} = {
  code: null,
  conversationId: null,
  sending: false,
};

const roomInviteCache = new Map<string, RoomInviteEntry>();
const roomInviteLoadingIds = new Set<string>();
const roomInviteErrors = new Map<string, string>();
const dismissedRoomBannerIds = new Set<string>();

const roomInviteState: {
  modalConvId: string | null;
  agentTab: AgentSetupTab;
  copiedField: "link" | "instructions" | "sdk" | null;
  copiedTimer: ReturnType<typeof setTimeout> | null;
  pendingJoin: { rawInvite: string; payload: RoomInvitePayload } | null;
  joinInFlight: boolean;
  newRoomInFlight: boolean;
  handledNewRoomSearch: string | null;
} = {
  modalConvId: null,
  agentTab: "mcp",
  copiedField: null,
  copiedTimer: null,
  pendingJoin: null,
  joinInFlight: false,
  newRoomInFlight: false,
  handledNewRoomSearch: null,
};

const resetRoomInviteState = () => {
  roomInviteCache.clear();
  roomInviteLoadingIds.clear();
  roomInviteErrors.clear();
  dismissedRoomBannerIds.clear();
  if (roomInviteState.copiedTimer !== null) {
    clearTimeout(roomInviteState.copiedTimer);
    roomInviteState.copiedTimer = null;
  }
  roomInviteState.modalConvId = null;
  roomInviteState.agentTab = "mcp";
  roomInviteState.copiedField = null;
  roomInviteState.pendingJoin = null;
  roomInviteState.joinInFlight = false;
  roomInviteState.newRoomInFlight = false;
  roomInviteState.handledNewRoomSearch = null;
};

let chatContainer: HTMLElement | null = null;
let viewportCleanup: (() => void) | null = null;
let overflowCleanup: (() => void) | null = null;
let conversationsUnsub: (() => void) | null = null;
let previewsManager: ConversationPreviewsManager | null = null;
let allTypingUnsub: (() => void) | null = null;
let unreadStorageUnsub: (() => void) | null = null;

const chatRouteBaseTitle = "Messenger - Alice&Bot";

const conversationsCacheKey = "alicebot_conversations_cache";
const lastConversationStorageKey = () =>
  credentials
    ? `alicebot_last_conversation:${credentials.publicSignKey}`
    : null;

const readLastConversation = () => {
  try {
    const key = lastConversationStorageKey();
    return key ? globalThis.localStorage?.getItem(key) ?? null : null;
  } catch {
    return null;
  }
};

const setSelectedConversation = (id: string) => {
  selectedConversation = id;
  try {
    const key = lastConversationStorageKey();
    if (key) globalThis.localStorage?.setItem(key, id);
  } catch {
    // ignore storage errors
  }
};

const readCachedConversations = (
  publicSignKey: string,
): Conversation[] | null => {
  try {
    const raw = globalThis.localStorage?.getItem(conversationsCacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      parsed.publicSignKey === publicSignKey &&
      Array.isArray(parsed.conversations)
    ) {
      return parsed.conversations;
    }
  } catch {
    // ignore corrupted cache
  }
  return null;
};

const writeCachedConversations = (
  publicSignKey: string,
  convs: Conversation[] | null,
) => {
  if (!convs) return;
  try {
    if (!globalThis.localStorage?.getItem("alicebot_credentials")) return;
    globalThis.localStorage.setItem(
      conversationsCacheKey,
      JSON.stringify({ publicSignKey, conversations: convs }),
    );
  } catch {
    // ignore quota errors
  }
};

// Sub-component mutable state
let loginShowForm: null | "existing" = null;
let loginDisplayName = "";
let loginCreatingIdentity = false;
let loginStoreInBrowser = true;
let loginExistingInput = "";
let loginIsScanningQr = false;
let qrScanVideoElement: HTMLVideoElement | null = null;
let qrScanStream: MediaStream | null = null;
let qrScanAnimationId: number | null = null;

let newChatInput = "";

let showArchived = false;

let renameModalConvId: string | null = null;
let renameModalInput = "";
let shortcutsModalOpen = false;
let searchHighlightIndex = 0;
let searchInputFocused = false;

type CommandPaletteState = {
  open: boolean;
  query: string;
  drilledFolderId: string | null;
  highlightedIndex: number;
  lastPointerX: number;
  lastPointerY: number;
};

const initialCommandPaletteState = (): CommandPaletteState => ({
  open: false,
  query: "",
  drilledFolderId: null,
  highlightedIndex: 0,
  lastPointerX: -1,
  lastPointerY: -1,
});

let commandPalette = initialCommandPaletteState();

type FolderModalState = {
  mode: "create" | "edit";
  folderId: string | null;
  name: string;
  selectedConvIds: Set<string>;
  filterQuery: string;
  saving: boolean;
};

type ChatActionMenuState = {
  convId: string;
  x: number;
  y: number;
};

let chatFolders: ChatFolder[] = [];
let chatFoldersUnsub: (() => void) | null = null;
let activeFolderId: string | null = null;
let folderModal: FolderModalState | null = null;
let chatActionMenu: ChatActionMenuState | null = null;
let selectionFolderPickerOpen = false;

const activeFolder = (): ChatFolder | null =>
  activeFolderId
    ? chatFolders.find((f) => f.id === activeFolderId) ?? null
    : null;

const selectFolder = (folderId: string | null) => {
  selectedChatIds.clear();
  chatActionMenu = null;
  selectionFolderPickerOpen = false;
  activeFolderId = folderId;
  searchHighlightIndex = 0;
  syncPreviewTargets();
  rerenderChat();
};

const closeChatActionMenu = () => {
  if (!chatActionMenu) return;
  chatActionMenu = null;
  rerenderChat();
};

const openChatActionMenuAt = (convId: string, x: number, y: number) => {
  chatActionMenu = { convId, x, y };
  rerenderChat();
};

const openCreateFolderModal = (preselectedConvIds: readonly string[] = []) => {
  chatActionMenu = null;
  selectionFolderPickerOpen = false;
  folderModal = {
    mode: "create",
    folderId: null,
    name: "",
    selectedConvIds: new Set(preselectedConvIds),
    filterQuery: "",
    saving: false,
  };
  rerenderChat();
  const input = document.getElementById("folder-name-input");
  if (input instanceof HTMLInputElement) input.focus();
};

const openEditFolderModal = (folder: ChatFolder) => {
  chatActionMenu = null;
  selectionFolderPickerOpen = false;
  folderModal = {
    mode: "edit",
    folderId: folder.id,
    name: folder.name,
    selectedConvIds: new Set(folder.conversationIds),
    filterQuery: "",
    saving: false,
  };
  rerenderChat();
  const input = document.getElementById("folder-name-input");
  if (input instanceof HTMLInputElement) {
    input.focus();
    input.select();
  }
};

const closeFolderModal = () => {
  if (!folderModal) return;
  folderModal = null;
  rerenderChat();
};

const closeSelectionFolderPicker = () => {
  if (!selectionFolderPickerOpen) return;
  selectionFolderPickerOpen = false;
  rerenderChat();
};

const persistCachedFolders = () => {
  if (credentials) {
    writeCachedChatFolders(credentials.publicSignKey, chatFolders);
  }
};

const submitFolderModal = () => {
  if (!folderModal || !credentials || folderModal.saving) return;
  const creds = credentials;
  const name = normalizeFolderName(folderModal.name);
  if (!name) return;
  const selectedIds = Array.from(folderModal.selectedConvIds);
  const prevFolders = chatFolders;
  const prevActiveFolderId = activeFolderId;
  if (folderModal.mode === "create") {
    const folderId = generateFolderId();
    const createdAt = Date.now();
    const order = chatFolders.length;
    const newFolder: ChatFolder = {
      id: folderId,
      name,
      order,
      createdAt,
      conversationIds: selectedIds,
    };
    chatFolders = sortChatFolders([...chatFolders, newFolder]);
    activeFolderId = folderId;
    folderModal = null;
    persistCachedFolders();
    syncPreviewTargets();
    showToast(`Folder "${name}" created`, "success");
    rerenderChat();
    createChatFolderInDb({
      folderId,
      name,
      order,
      createdAt,
      conversationIds: selectedIds,
      profileId: yourKeyProfile?.id,
      credentials: creds,
    }).catch((error) => {
      console.error("Failed to save chat folder:", error);
      chatFolders = prevFolders;
      activeFolderId = prevActiveFolderId;
      persistCachedFolders();
      syncPreviewTargets();
      showToast("Failed to create folder", "error");
      rerenderChat();
    });
    return;
  }
  const existing = chatFolders.find((f) => f.id === folderModal?.folderId);
  if (!existing) {
    folderModal = null;
    rerenderChat();
    return;
  }
  const { toAdd, toRemove } = diffConversationIds(
    existing.conversationIds,
    selectedIds,
  );
  chatFolders = chatFolders.map((f) =>
    f.id === existing.id ? { ...f, name, conversationIds: selectedIds } : f
  );
  folderModal = null;
  persistCachedFolders();
  syncPreviewTargets();
  showToast(`Folder "${name}" updated`, "success");
  rerenderChat();
  updateChatFolderInDb({
    folderId: existing.id,
    name,
    toAdd,
    toRemove,
    credentials: creds,
  }).catch((error) => {
    console.error("Failed to update chat folder:", error);
    chatFolders = prevFolders;
    persistCachedFolders();
    syncPreviewTargets();
    showToast("Failed to update folder", "error");
    rerenderChat();
  });
};

const deleteFolder = (folderId: string) => {
  if (!credentials) return;
  const creds = credentials;
  const prevFolders = chatFolders;
  const prevActiveFolderId = activeFolderId;
  const target = chatFolders.find((f) => f.id === folderId);
  chatFolders = chatFolders.filter((f) => f.id !== folderId);
  if (activeFolderId === folderId) activeFolderId = null;
  if (commandPalette.drilledFolderId === folderId) {
    commandPalette = {
      ...commandPalette,
      drilledFolderId: null,
      highlightedIndex: 0,
    };
  }
  folderModal = null;
  persistCachedFolders();
  syncPreviewTargets();
  showToast(
    target ? `Folder "${target.name}" deleted` : "Folder deleted",
    "success",
  );
  rerenderChat();
  deleteChatFolderInDb({ folderId, credentials: creds }).catch((error) => {
    console.error("Failed to delete chat folder:", error);
    chatFolders = prevFolders;
    activeFolderId = prevActiveFolderId;
    persistCachedFolders();
    syncPreviewTargets();
    showToast("Failed to delete folder", "error");
    rerenderChat();
  });
};

const toggleConversationFolder = (folderId: string, conversationId: string) => {
  if (!credentials) return;
  const creds = credentials;
  const prevFolders = chatFolders;
  const target = chatFolders.find((f) => f.id === folderId);
  if (!target) return;
  const currentlyIn = isConversationInFolder(target, conversationId);
  chatFolders = toggleConversationInFolderList(
    chatFolders,
    folderId,
    conversationId,
  );
  persistCachedFolders();
  syncPreviewTargets();
  showToast(
    currentlyIn ? `Removed from "${target.name}"` : `Added to "${target.name}"`,
    "success",
  );
  rerenderChat();
  setConversationFolderMembershipInDb({
    folderId,
    conversationId,
    member: !currentlyIn,
    credentials: creds,
  }).catch((error) => {
    console.error("Failed to update folder membership:", error);
    chatFolders = prevFolders;
    persistCachedFolders();
    syncPreviewTargets();
    showToast("Failed to update folder", "error");
    rerenderChat();
  });
};

const addSelectedChatsToFolder = (folderId: string) => {
  if (!credentials) return;
  const creds = credentials;
  const prevFolders = chatFolders;
  const target = chatFolders.find((f) => f.id === folderId);
  const selected = selectedVisibleConversations();
  if (!target || selected.length === 0) {
    selectionFolderPickerOpen = false;
    clearChatSelection();
    return;
  }
  const toAdd = selected
    .map((c) => c.id)
    .filter((cid) => !isConversationInFolder(target, cid));
  chatFolders = addConversationsToFolderList(
    chatFolders,
    folderId,
    selected.map((c) => c.id),
  );
  selectedChatIds.clear();
  selectionFolderPickerOpen = false;
  persistCachedFolders();
  syncPreviewTargets();
  showToast(
    selected.length === 1
      ? `Added to "${target.name}"`
      : `Added ${selected.length} chats to "${target.name}"`,
    "success",
  );
  rerenderChat();
  Promise.all(
    toAdd.map((conversationId) =>
      setConversationFolderMembershipInDb({
        folderId,
        conversationId,
        member: true,
        credentials: creds,
      })
    ),
  ).catch((error) => {
    console.error("Failed to add chat to folder:", error);
    chatFolders = prevFolders;
    persistCachedFolders();
    syncPreviewTargets();
    showToast("Failed to add to folder", "error");
    rerenderChat();
  });
};

const isArchived = isConversationArchived;
const isPinned = isConversationPinned;

const selectedChatIds = new Set<string>();

const isInSelectionMode = () => selectedChatIds.size > 0;

const selectedVisibleConversations = () =>
  (conversations ?? []).filter((c) => selectedChatIds.has(c.id));

const clearChatSelection = () => {
  if (selectedChatIds.size === 0) return;
  selectedChatIds.clear();
  rerenderChat();
};

const enterChatSelection = (convId: string) => {
  selectedChatIds.add(convId);
  rerenderChat();
};

const toggleChatSelection = (convId: string) => {
  if (selectedChatIds.has(convId)) {
    selectedChatIds.delete(convId);
  } else {
    selectedChatIds.add(convId);
  }
  rerenderChat();
};

const toggleUnreadForSelectedChats = () => {
  const selected = selectedVisibleConversations();
  if (selected.length === 0) {
    clearChatSelection();
    return;
  }
  const allUnread = selected.every((c) => unreadStatusFor(c).isUnread);
  selectedChatIds.clear();
  if (allUnread) {
    selected.forEach((c) => {
      markConversationAsRead(c.id);
      if (credentials) {
        dismissConversationNotifications(credentials, c.id).catch(() => {});
      }
      if (openChatUnreadBanner?.conversationId === c.id) {
        openChatUnreadBanner = null;
      }
    });
    showToast(
      selected.length === 1
        ? "Marked as read"
        : `${selected.length} chats marked as read`,
      "success",
    );
    rerenderChat();
    return;
  }
  selected.forEach((c) => markConversationAsUnread(c.id));
  showToast(
    selected.length === 1
      ? "Marked as unread"
      : `${selected.length} chats marked as unread`,
    "success",
  );
};

const toggleArchiveForSelectedChats = () => {
  const selected = selectedVisibleConversations();
  if (selected.length === 0) {
    clearChatSelection();
    return;
  }
  selectedChatIds.clear();
  if (showArchived) {
    selected.forEach((c) => unarchiveConversation(c.id));
    showToast(
      selected.length === 1
        ? "Chat unarchived"
        : `${selected.length} chats unarchived`,
      "success",
    );
    return;
  }
  archiveConversationsWithUndo(selected.map((c) => c.id));
};

const togglePinForSelectedChats = () => {
  const selected = selectedVisibleConversations().filter((c) => !isArchived(c));
  if (selected.length === 0) {
    clearChatSelection();
    return;
  }
  const allPinned = selected.every(isPinned);
  selectedChatIds.clear();
  if (allPinned) {
    selected.forEach((c) => unpinConversation(c.id));
    showToast(
      selected.length === 1
        ? "Chat unpinned"
        : `${selected.length} chats unpinned`,
      "success",
    );
    return;
  }
  selected.forEach((c) => {
    if (!isPinned(c)) pinConversation(c.id);
  });
  showToast(
    selected.length === 1 ? "Chat pinned" : `${selected.length} chats pinned`,
    "success",
  );
};

const toggleMuteForSelectedChats = () => {
  const selected = selectedVisibleConversations();
  if (selected.length === 0) {
    clearChatSelection();
    return;
  }
  const allMuted = selected.every((c) => isConversationMuted(c.id));
  selectedChatIds.clear();
  if (allMuted) {
    selected.forEach((c) =>
      setConversationMuteState(c.id, false, { silentToast: true })
    );
    showToast(
      selected.length === 1
        ? "Notifications unmuted"
        : `${selected.length} chats unmuted`,
      "success",
    );
    return;
  }
  selected.forEach((c) => {
    if (!isConversationMuted(c.id)) {
      setConversationMuteState(c.id, true, { silentToast: true });
    }
  });
  showToast(
    selected.length === 1
      ? "Notifications muted"
      : `${selected.length} chats muted`,
    "success",
  );
};

const mobileSwipeBackState = { skipUrlSync: false };

const clearConversationFromUrl = () => {
  if (!initializedFromQuery) return;
  const newUrl = buildChatUrl({
    basePath: chatPath,
    currentSearch: globalThis.location.search,
    view: "chats",
    conversationId: null,
    showArchived,
  });
  const currentUrl =
    `${globalThis.location.pathname}${globalThis.location.search}`;
  if (currentUrl !== newUrl) navigate(newUrl, true);
};

const chatsListOverscroll = createOverscrollStretchController({
  getElement: () =>
    document.querySelector<HTMLElement>('[data-testid="chats-list-scroll"]'),
  canOverscroll: () =>
    !chatActionMenu &&
    !folderModal &&
    !renameModalConvId &&
    !selectionFolderPickerOpen &&
    !commandPalette.open,
});

const mobileSwipeBack = createMobileSwipeBackController({
  getElements: () => ({
    listPanel: document.getElementById("mobile-chats-list-layer"),
    scrim: document.getElementById("mobile-chat-scrim"),
    chatPanel: document.getElementById("mobile-chat-panel"),
  }),
  isDark: () => currentDark,
  canSwipeBack: () =>
    currentIsMobile &&
    view === "chats" &&
    Boolean(selectedConversation) &&
    !chatActionMenu &&
    !folderModal &&
    !renameModalConvId &&
    !selectionFolderPickerOpen,
  onStartClosing: () => {
    destroyInitialChatCloseWatcher();
    blurActiveInputOnMobile();
    if (!mobileSwipeBackState.skipUrlSync) {
      clearConversationFromUrl();
    }
  },
  onFinishClosing: () => {
    mobileSwipeBackState.skipUrlSync = false;
    view = "chats";
    selectedConversation = null;
    openChatUnreadBanner = null;
    rerenderChat();
  },
});

const rowSwipe = createRowSwipeController({
  canPin: (convId) => {
    const conv = conversations?.find((c) => c.id === convId);
    return conv ? !isArchived(conv) : false;
  },
  isSelectionMode: isInSelectionMode,
  onLongPress: enterChatSelection,
  onPinToggle: (convId) => {
    const conv = conversations?.find((c) => c.id === convId);
    if (!conv || isArchived(conv)) return;
    if (isPinned(conv)) {
      unpinConversation(convId);
      showToast("Chat unpinned", "success");
    } else {
      pinConversation(convId);
      showToast("Chat pinned", "success");
    }
  },
  onArchiveToggle: (convId) => {
    const conv = conversations?.find((c) => c.id === convId);
    if (conv && isArchived(conv)) {
      unarchiveConversation(convId);
      showToast("Chat unarchived", "success");
    } else {
      archiveConversationsWithUndo([convId]);
    }
  },
});

const archiveConversation = (conversationId: string) => {
  const profileId = yourKeyProfile?.id;
  if (!profileId) return;
  const creds = credentials ?? undefined;
  const prevConversations = conversations;
  const prevSelected = selectedConversation;
  const conv = conversations?.find((c) => c.id === conversationId);
  const wasPinned = conv ? isPinned(conv) : false;
  if (conversations && creds) {
    conversations = conversations.map((c) =>
      c.id === conversationId
        ? {
          ...c,
          archivedBy: [{ publicSignKey: creds.publicSignKey }],
          pinnedBy: [],
        }
        : c
    );
    writeCachedConversations(creds.publicSignKey, conversations);
  }
  if (selectedConversation === conversationId) {
    destroyInitialChatCloseWatcher();
    selectedConversation = null;
  }
  syncPreviewTargets();
  rerenderChat();
  ensureInstantAuth(creds).then(() =>
    accessDb().transact([
      tx.identities[profileId].link({
        archivedConversations: conversationId,
      }),
      ...(wasPinned
        ? [
          tx.identities[profileId].unlink({
            pinnedConversations: conversationId,
          }),
        ]
        : []),
    ])
  ).catch((error) => {
    console.error("Failed to archive conversation:", error);
    conversations = prevConversations;
    selectedConversation = prevSelected;
    if (creds) writeCachedConversations(creds.publicSignKey, conversations);
    syncPreviewTargets();
    showToast("Failed to archive chat", "error");
    rerenderChat();
  });
};

const unarchiveConversation = (conversationId: string) => {
  const profileId = yourKeyProfile?.id;
  if (!profileId) return;
  const creds = credentials ?? undefined;
  const prevConversations = conversations;
  if (conversations && creds) {
    conversations = sortConversations(
      conversations.map((c) =>
        c.id === conversationId ? { ...c, archivedBy: [] } : c
      ),
    );
    writeCachedConversations(creds.publicSignKey, conversations);
  }
  syncPreviewTargets();
  rerenderChat();
  ensureInstantAuth(creds).then(() =>
    accessDb().transact(
      tx.identities[profileId].unlink({
        archivedConversations: conversationId,
      }),
    )
  ).catch((error) => {
    console.error("Failed to unarchive conversation:", error);
    conversations = prevConversations;
    if (creds) writeCachedConversations(creds.publicSignKey, conversations);
    syncPreviewTargets();
    showToast("Failed to unarchive chat", "error");
    rerenderChat();
  });
};

const pinConversation = (conversationId: string) => {
  const profileId = yourKeyProfile?.id;
  const creds = credentials;
  if (!profileId || !creds) return;
  const prevConversations = conversations;
  if (conversations) {
    conversations = sortConversations(
      conversations.map((c) =>
        c.id === conversationId
          ? { ...c, pinnedBy: [{ publicSignKey: creds.publicSignKey }] }
          : c
      ),
    );
    writeCachedConversations(creds.publicSignKey, conversations);
  }
  syncPreviewTargets();
  rerenderChat();
  ensureInstantAuth(creds)
    .then(() =>
      accessDb().transact(
        tx.identities[profileId].link({
          pinnedConversations: conversationId,
        }),
      )
    )
    .catch((error) => {
      console.error("Failed to pin conversation:", error);
      conversations = prevConversations;
      syncPreviewTargets();
      showToast("Failed to pin chat", "error");
      rerenderChat();
    });
};

const unpinConversation = (conversationId: string) => {
  const profileId = yourKeyProfile?.id;
  const creds = credentials;
  if (!profileId || !creds) return;
  const prevConversations = conversations;
  if (conversations) {
    conversations = sortConversations(
      conversations.map((c) =>
        c.id === conversationId ? { ...c, pinnedBy: [] } : c
      ),
    );
    writeCachedConversations(creds.publicSignKey, conversations);
  }
  syncPreviewTargets();
  rerenderChat();
  ensureInstantAuth(creds)
    .then(() =>
      accessDb().transact(
        tx.identities[profileId].unlink({
          pinnedConversations: conversationId,
        }),
      )
    )
    .catch((error) => {
      console.error("Failed to unpin conversation:", error);
      conversations = prevConversations;
      syncPreviewTargets();
      showToast("Failed to unpin chat", "error");
      rerenderChat();
    });
};

// Name cache for conversation list items
const nameCache = new Map<string, string | null>();
const nameUnsubs = new Map<string, () => void>();

const subscribeName = (publicSignKey: string) => {
  if (nameUnsubs.has(publicSignKey)) return;
  const unsub = subscribeUserName(publicSignKey, (name) => {
    nameCache.set(publicSignKey, name);
    rerenderChat();
  });
  nameUnsubs.set(publicSignKey, unsub);
};

// Profile cache for YourKey section
let yourKeyProfile: {
  id?: string;
  name?: string;
  avatar?: string;
  alias?: string;
  priceTag?: number;
  incomingConversationsDisabled?: boolean;
} | null = null;
let yourKeyProfileUnsub: (() => void) | null = null;
let yourKeyNameInput = "";
let yourKeyAliasInput = "";
let yourKeyNameStatus: { type: "success" | "error"; message: string } | null =
  null;
let yourKeyAliasStatus: { type: "success" | "error"; message: string } | null =
  null;
let yourKeyPriceTagInput = "0";
let yourKeyPriceStatus: { type: "success" | "error"; message: string } | null =
  null;
let yourKeyIncomingSaving = false;
let yourKeyIncomingStatus:
  | { type: "success" | "error"; message: string }
  | null = null;
let yourKeyBalanceData: {
  balance: number;
  transactions: unknown[];
} | null = null;
let yourKeyDepositData: {
  address: string;
  btcAmount: number;
  usdAmount: number;
  qrUrl: string;
} | null = null;
let yourKeyDepositInterval: number | null = null;
let paidInboxOpen = false;
let dangerZoneOpen = false;
let copiedCredentials = false;
let copiedPublicKey = false;
let qrDataUrl: string | null = null;
let qrTransferUrl: string | null = null;
let qrLoading = false;
let qrError: string | null = null;
let qrCopied = false;

const archiveConversationsWithUndo = (conversationIds: readonly string[]) => {
  if (conversationIds.length === 0) return;
  const entries = conversationIds.map((id) => {
    const conv = conversations?.find((c) => c.id === id);
    return { id, wasPinned: conv ? isPinned(conv) : false };
  });
  entries.forEach(({ id }) => archiveConversation(id));
  showToast(
    entries.length === 1 ? "Chat archived" : `${entries.length} chats archived`,
    "success",
    {
      label: "Undo",
      onClick: () => {
        entries.forEach(({ id, wasPinned }) => {
          unarchiveConversation(id);
          if (wasPinned) pinConversation(id);
        });
      },
    },
  );
};

// --- Toast ---

type ToastAction = {
  label: string;
  onClick: () => void;
};

let activeActionToastDismiss: (() => void) | null = null;

const showToast = (
  message: string,
  variant: "default" | "success" | "error" = "default",
  action?: ToastAction,
) => {
  if (action && activeActionToastDismiss) {
    activeActionToastDismiss();
  }
  const bg = variant === "error"
    ? "#dc2626"
    : variant === "success"
    ? "#39587f"
    : "#181715";
  const el = document.createElement("div");
  el.setAttribute("role", "status");
  if (action) el.dataset.testid = "action-toast";
  const positionCss = action && currentIsMobile
    ? "bottom:calc(74px + env(safe-area-inset-bottom, 0px))"
    : "top:16px";
  el.style.cssText =
    `position:fixed;${positionCss};left:50%;transform:translateX(-50%);background:${bg};color:#fff;padding:${
      action ? "8px 12px 8px 18px" : "8px 20px"
    };border-radius:999px;z-index:9999;font-size:13px;font-weight:500;box-shadow:0 6px 20px rgba(0,0,0,0.22);transition:opacity 0.25s;display:inline-flex;align-items:center;gap:12px;white-space:nowrap;max-width:calc(100vw - 24px)`;
  const textSpan = document.createElement("span");
  textSpan.textContent = message;
  el.appendChild(textSpan);

  const dismissed = { value: false };
  const dismiss = () => {
    if (dismissed.value) return;
    dismissed.value = true;
    clearTimeout(timer);
    if (activeActionToastDismiss === dismiss) activeActionToastDismiss = null;
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 250);
  };

  if (action) {
    activeActionToastDismiss = dismiss;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = action.label;
    btn.dataset.testid = "toast-undo-button";
    btn.style.cssText =
      "background:rgba(255,255,255,0.18);color:#fff;border:none;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:600;cursor:pointer;line-height:1.3";
    btn.addEventListener("click", () => {
      dismiss();
      action.onClick();
    });
    el.appendChild(btn);
  }

  document.body.appendChild(el);
  const timer = setTimeout(dismiss, action ? 5000 : 2000);
};

const toastPromise = <T>(
  promise: Promise<T>,
  msgs: {
    loading: string;
    success: string;
    error: string | ((e: unknown) => string);
  },
): Promise<T> => {
  showToast(msgs.loading);
  return promise.then(
    (v) => {
      showToast(msgs.success, "success");
      return v;
    },
    (e) => {
      showToast(
        typeof msgs.error === "function" ? msgs.error(e) : msgs.error,
        "error",
      );
      throw e;
    },
  );
};

// --- Viewport height ---

let lastAppliedViewportHeight = "";

const setViewportHeightVar = () => {
  if (typeof document === "undefined") return;
  if (document.visibilityState === "hidden") return;
  const viewport = globalThis.visualViewport;
  const height = viewport
    ? Math.min(viewport.height, globalThis.innerHeight) -
      (viewport.offsetTop ?? 0)
    : globalThis.innerHeight;
  const h = `${Math.max(height, 320)}px`;
  if (h === lastAppliedViewportHeight) return;
  lastAppliedViewportHeight = h;
  const root = document.getElementById("root");
  const targets = [document.documentElement, document.body, root].filter(
    Boolean,
  ) as HTMLElement[];
  targets.forEach((el) => {
    el.style.setProperty("--app-height", h);
    el.style.height = h;
    el.style.maxHeight = h;
    el.style.minHeight = h;
    el.style.overflow = "hidden";
  });
};

const initViewportHeightListener = () => {
  if (typeof document === "undefined") return () => {};
  const root = document.getElementById("root");
  const targets = [document.documentElement, document.body, root].filter(
    Boolean,
  ) as HTMLElement[];
  const originalStyles = targets.map((el) => ({
    height: el.style.height,
    maxHeight: el.style.maxHeight,
    minHeight: el.style.minHeight,
    overflow: el.style.overflow,
    appHeight: el.style.getPropertyValue("--app-height"),
  }));
  const rafState: { id: number | null } = { id: null };
  const handler = () => setViewportHeightVar();
  const onVisible = () => {
    if (document.visibilityState === "hidden") return;
    if (rafState.id !== null) cancelAnimationFrame(rafState.id);
    rafState.id = requestAnimationFrame(() => {
      rafState.id = null;
      setViewportHeightVar();
    });
  };
  lastAppliedViewportHeight = "";
  setViewportHeightVar();
  const vp = globalThis.visualViewport;
  vp?.addEventListener("resize", handler);
  vp?.addEventListener("scroll", handler);
  globalThis.addEventListener("resize", handler);
  globalThis.addEventListener("orientationchange", handler);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    if (rafState.id !== null) {
      cancelAnimationFrame(rafState.id);
      rafState.id = null;
    }
    vp?.removeEventListener("resize", handler);
    vp?.removeEventListener("scroll", handler);
    globalThis.removeEventListener("resize", handler);
    globalThis.removeEventListener("orientationchange", handler);
    document.removeEventListener("visibilitychange", onVisible);
    lastAppliedViewportHeight = "";
    targets.forEach((el, i) => {
      const orig = originalStyles[i];
      el.style.height = orig.height;
      el.style.maxHeight = orig.maxHeight;
      el.style.minHeight = orig.minHeight;
      el.style.overflow = orig.overflow;
      if (orig.appHeight) el.style.setProperty("--app-height", orig.appHeight);
      else el.style.removeProperty("--app-height");
    });
  };
};

// --- Overflow lock ---

const lockOverflow = () => {
  if (typeof document === "undefined") return () => {};
  const { body, documentElement } = document;
  const prevBodyOverflow = body.style.overflow;
  const prevBodyOverscroll = body.style.overscrollBehaviorY;
  const prevHtmlOverflow = documentElement.style.overflow;
  body.style.overflow = "hidden";
  body.style.overscrollBehaviorY = "contain";
  documentElement.style.overflow = "hidden";
  return () => {
    body.style.overflow = prevBodyOverflow;
    body.style.overscrollBehaviorY = prevBodyOverscroll;
    documentElement.style.overflow = prevHtmlOverflow;
  };
};

// --- Conversation logic ---

const isMatch =
  (myKey: string, chatWithKey: string, topic?: string) =>
  ({ participants, title }: Conversation) => {
    const keys = participants.map(({ publicSignKey }) => publicSignKey);
    const keysMatch = keys.length === 2 && keys.includes(myKey) &&
      keys.includes(chatWithKey);
    if (!keysMatch) return false;
    if (topic) return title === topic;
    return true;
  };

const startConversation = async (
  creds: Credentials,
  rawInput: string,
  topic?: string,
): Promise<string | null> => {
  const tokens = rawInput.split(",").map((t) => t.trim().replace(/^@/, ""))
    .filter(Boolean);
  if (tokens.length === 0) {
    showToast("Enter at least one @alias or public key", "error");
    return null;
  }
  const resolved = await Promise.all(tokens.map(async (token) => {
    try {
      const res = await resolveHandle(token);
      if ("publicSignKey" in res) return res.publicSignKey;
    } catch (_) {
      // network / other errors fall through
    }
    return token;
  }));
  const participantKeys = Array.from(
    new Set([
      creds.publicSignKey,
      ...resolved.filter((k) => k !== creds.publicSignKey),
    ]),
  );
  if (participantKeys.length < 2) {
    showToast("Need at least one other participant", "error");
    return null;
  }
  const title = topic || "";

  let totalCost = 0;
  for (const key of participantKeys) {
    if (key === creds.publicSignKey) continue;
    const { profile } = await getProfile(key);
    if (profile?.incomingConversationsDisabled) {
      showToast(
        participantKeys.length > 2
          ? "One or more recipients have disabled incoming conversations"
          : "This account has disabled incoming conversations",
        "error",
      );
      return null;
    }
    if (profile?.priceTag) totalCost += profile.priceTag;
  }
  if (totalCost > 0) {
    const costInDollars = (totalCost / 100).toFixed(2);
    if (
      !globalThis.confirm(`This outreach will cost ${costInDollars}. Proceed?`)
    ) return null;
  }

  const response = await toastPromise(
    (async () => {
      const res = await createConversation(accessAdminDb)(
        participantKeys,
        title,
        creds,
        totalCost,
      );
      if ("error" in res) throw new Error(res.error);
      return res;
    })(),
    {
      loading: "Creating conversation\u2026",
      success: "Conversation created",
      error: (e) => {
        const msg = (e as Error)?.message;
        return msg === "incoming-conversations-disabled"
          ? "This account has disabled incoming conversations"
          : `Failed to create conversation: ${msg ?? "error"}`;
      },
    },
  );
  setSelectedConversation(response.conversationId);
  return response.conversationId;
};

// --- Transfer ---

const parseTransferFragment = (hash: string) => {
  const decoded = decodeURIComponent(hash);
  const match = decoded.match(/^#?transfer=([^:]+):(.+)$/);
  if (!match) return null;
  return { relayId: match[1], aesKey: base64UrlToBase64(match[2]) };
};

const handleTransferImport = async () => {
  if (typeof globalThis.location === "undefined") return;
  if (globalThis.document) {
    const state: unknown = globalThis.document.visibilityState;
    if (state === "prerender") {
      const onVisibilityChange = () => {
        const currentState: unknown = globalThis.document.visibilityState;
        if (currentState !== "prerender") {
          globalThis.document.removeEventListener(
            "visibilitychange",
            onVisibilityChange,
          );
          handleTransferImport();
        }
      };
      globalThis.document.addEventListener(
        "visibilitychange",
        onVisibilityChange,
      );
      return;
    }
  }
  const parsed = parseTransferFragment(globalThis.location.hash);
  if (!parsed) return;
  if (transferImportInFlight) return;
  transferImportInFlight = true;
  globalThis.location.hash = "";
  try {
    let result = await retrieveTransferPayload(parsed.relayId);
    if ("error" in result) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      result = await retrieveTransferPayload(parsed.relayId);
    }
    if ("error" in result) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      result = await retrieveTransferPayload(parsed.relayId);
    }
    if ("error" in result) {
      showToast("Transfer link expired or already used", "error");
      transferImportInFlight = false;
      credentialsChecked = true;
      rerenderChat();
      return;
    }
    const creds = await decryptSymmetric<unknown>(
      parsed.aesKey,
      result.encryptedPayload as EncryptedSymmetric<unknown>,
    );
    if (!isValidCredentials(creds)) {
      throw new Error("Invalid transfer credentials");
    }
    const existingStored = localStorage.getItem("alicebot_credentials");
    if (
      !shouldOverwriteCredentials(
        existingStored,
        undefined,
        creds.publicSignKey,
      )
    ) {
      transferImportInFlight = false;
      credentialsChecked = true;
      showToast("Identity import cancelled");
      rerenderChat();
      return;
    }
    localStorage.setItem("alicebot_credentials", JSON.stringify(creds));
    transferImportInFlight = false;
    credentialsChecked = true;
    setCredentials_(creds);
    syncStateFromUrl();
    showToast("Credentials imported", "success");
  } catch (e) {
    console.error("Error importing transfer credentials", e);
    showToast("Failed to import credentials", "error");
    transferImportInFlight = false;
    credentialsChecked = true;
    rerenderChat();
  }
};

const generateTransferUrl = async (creds: Credentials) => {
  const aesKey = await generateSymmetricKey();
  const encrypted = await encryptSymmetric(aesKey, creds);
  const { relayId } = await storeTransferPayload(encrypted);
  const fragment = `transfer=${relayId}:${base64ToBase64Url(aesKey)}`;
  return `https://aliceandbot.com${chatPath}#${fragment}`;
};

const generateQrDataUrl = async (url: string) => {
  const QRCode = (await import("qrcode")).default;
  return QRCode.toDataURL(url, {
    width: 256,
    margin: 2,
    errorCorrectionLevel: "M",
  });
};

// --- Room invites & one-click rooms ---

const resolveRoomTitle = (conversationId: string): string =>
  conversations?.find((c) => c.id === conversationId)?.title?.trim() ?? "";

const ensureRoomInvite = async (
  conversationId: string,
  explicitTitle?: string,
  force = false,
): Promise<RoomInviteEntry | null> => {
  if (!credentials) return null;
  const creds = credentials;
  const roomTitle = (explicitTitle ?? resolveRoomTitle(conversationId)).trim();
  const cached = roomInviteCache.get(conversationId);
  if (!force && cached && cached.roomTitle === roomTitle) return cached;
  if (roomInviteLoadingIds.has(conversationId)) return null;

  roomInviteLoadingIds.add(conversationId);
  roomInviteErrors.delete(conversationId);
  rerenderChat();

  try {
    const conversationKey = await getConversationKey(creds, conversationId);
    const inviteUrl = await createRoomInviteLink({
      conversationId,
      conversationKey,
      credentials: creds,
      title: roomTitle || undefined,
      baseUrl: typeof globalThis.location !== "undefined"
        ? globalThis.location.origin
        : undefined,
    });
    const qrDataUrl = await generateQrDataUrl(inviteUrl);
    const entry: RoomInviteEntry = {
      inviteUrl,
      qrDataUrl,
      roomTitle,
      instructions: buildAgentRoomInstructions({
        inviteUrl,
        roomTitle: roomTitle || undefined,
      }),
    };
    if (credentials?.publicSignKey === creds.publicSignKey) {
      roomInviteCache.set(conversationId, entry);
    }
    return entry;
  } catch (e) {
    console.error("Failed to generate room invite", e);
    roomInviteErrors.set(
      conversationId,
      e instanceof Error ? e.message : "Failed to generate room invite",
    );
    return null;
  } finally {
    roomInviteLoadingIds.delete(conversationId);
    rerenderChat();
  }
};

const markRoomInviteCopied = (field: "link" | "instructions" | "sdk") => {
  roomInviteState.copiedField = field;
  if (roomInviteState.copiedTimer !== null) {
    clearTimeout(roomInviteState.copiedTimer);
  }
  roomInviteState.copiedTimer = setTimeout(() => {
    roomInviteState.copiedField = null;
    roomInviteState.copiedTimer = null;
    rerenderChat();
  }, 2000);
  rerenderChat();
};

const copyRoomInviteLink = async (conversationId: string) => {
  const entry = roomInviteCache.get(conversationId);
  if (!entry) return;
  if (await copyToClipboard(entry.inviteUrl)) {
    markRoomInviteCopied("link");
    showToast("Room link copied", "success");
  } else {
    showToast("Failed to copy room link", "error");
  }
};

const copyRoomAgentInstructions = async (conversationId: string) => {
  const entry = roomInviteCache.get(conversationId);
  if (!entry) return;
  if (await copyToClipboard(entry.instructions)) {
    markRoomInviteCopied("instructions");
    showToast("Agent instructions copied", "success");
  } else {
    showToast("Failed to copy instructions", "error");
  }
};

const copyRoomSdkSnippet = async (conversationId: string) => {
  const entry = roomInviteCache.get(conversationId);
  if (!entry) return;
  const snippet = buildNodeSdkRoomSnippet({
    inviteUrl: entry.inviteUrl,
    roomTitle: entry.roomTitle,
  });
  if (await copyToClipboard(snippet)) {
    markRoomInviteCopied("sdk");
    showToast("Node.js snippet copied", "success");
  } else {
    showToast("Failed to copy Node.js snippet", "error");
  }
};

const setRoomAgentTab = (tab: AgentSetupTab) => {
  if (roomInviteState.agentTab === tab) return;
  roomInviteState.agentTab = tab;
  rerenderChat();
};

const openRoomInviteModal = (conversationId: string) => {
  roomInviteState.modalConvId = conversationId;
  roomInviteState.copiedField = null;
  rerenderChat();
  ensureRoomInvite(conversationId);
};

const closeRoomInviteModal = () => {
  if (!roomInviteState.modalConvId) return;
  roomInviteState.modalConvId = null;
  roomInviteState.copiedField = null;
  rerenderChat();
};

const dismissInlineRoomSetup = (conversationId: string) => {
  dismissedRoomBannerIds.add(conversationId);
  rerenderChat();
};

const createNewRoom = async (
  title = "New Room",
  options?: { fromQuery?: boolean },
): Promise<string | null> => {
  if (!credentials || roomInviteState.newRoomInFlight) return null;
  const creds = credentials;
  const resolvedTitle = title.trim() || "New Room";
  roomInviteState.newRoomInFlight = true;
  rerenderChat();

  try {
    const response = await toastPromise(
      (async () => {
        const res = await createConversation(accessAdminDb)(
          [creds.publicSignKey],
          resolvedTitle,
          creds,
          0,
        );
        if ("error" in res) throw new Error(res.error);
        return res;
      })(),
      {
        loading: "Creating room\u2026",
        success: "Room created",
        error: (e) =>
          `Failed to create room: ${e instanceof Error ? e.message : "error"}`,
      },
    );
    const conversationId = response.conversationId;
    const optimisticRoom: Conversation = {
      id: conversationId,
      title: resolvedTitle,
      participants: [{ publicSignKey: creds.publicSignKey }],
      updatedAt: Date.now(),
    };
    const existingList = conversations ?? [];
    if (!existingList.some((c) => c.id === conversationId)) {
      conversations = sortConversations([optimisticRoom, ...existingList]);
      writeCachedConversations(creds.publicSignKey, conversations);
    }
    dismissedRoomBannerIds.delete(conversationId);
    selectedChatIds.clear();
    showArchived = false;
    activeFolderId = null;
    view = "chats";
    if (options?.fromQuery) {
      setSelectedConversation(conversationId);
      syncInitialConversationHistory(conversationId, false);
      initializedFromQuery = true;
      acknowledgeActiveConversation(true);
      rerenderChat();
    } else {
      selectConversation(conversationId);
    }
    ensureRoomInvite(conversationId, resolvedTitle);
    return conversationId;
  } catch (e) {
    console.error("Failed to create room", e);
    if (options?.fromQuery && !initializedFromQuery) {
      syncStateFromUrl();
    }
    return null;
  } finally {
    roomInviteState.newRoomInFlight = false;
    rerenderChat();
  }
};

const handleNewRoomFromQuery = () => {
  if (
    !credentials ||
    roomInviteState.newRoomInFlight ||
    roomInviteState.pendingJoin ||
    roomInviteState.joinInFlight
  ) {
    return;
  }
  const q = currentQuery();
  if (q["newRoom"] !== "1") return;
  const searchKey = globalThis.location.search;
  if (roomInviteState.handledNewRoomSearch === searchKey) return;
  roomInviteState.handledNewRoomSearch = searchKey;
  const roomTitle = q["roomTitle"]?.trim() || "New Room";
  createNewRoom(roomTitle, { fromQuery: true });
};

const captureJoinFragmentFromLocation = (): boolean => {
  if (typeof globalThis.location === "undefined") return false;
  const rawHash = globalThis.location.hash;
  const parsed = parseJoinFragment(rawHash);
  if (!parsed) return false;
  roomInviteState.pendingJoin = { rawInvite: rawHash.trim(), payload: parsed };
  globalThis.history.replaceState(
    null,
    "",
    `${globalThis.location.pathname}${globalThis.location.search}`,
  );
  return true;
};

const handlePendingRoomJoin = async () => {
  if (
    !credentials ||
    !roomInviteState.pendingJoin ||
    roomInviteState.joinInFlight
  ) {
    return;
  }
  const pending = roomInviteState.pendingJoin;
  const creds = credentials;
  roomInviteState.joinInFlight = true;
  rerenderChat();

  try {
    const result = await joinRoomWithInvite({
      invite: pending.rawInvite,
      credentials: creds,
    });
    roomInviteState.pendingJoin = null;
    roomInviteState.joinInFlight = false;
    if (!result.success) {
      showToast(
        result.error === "invite-expired"
          ? "This room invite link has expired"
          : "Invalid or unavailable room invite link",
        "error",
      );
      if (!initializedFromQuery) syncStateFromUrl();
      rerenderChat();
      return;
    }
    selectedChatIds.clear();
    showArchived = false;
    activeFolderId = null;
    view = "chats";
    if (!initializedFromQuery) {
      setSelectedConversation(result.conversationId);
      syncInitialConversationHistory(result.conversationId, false);
      initializedFromQuery = true;
      acknowledgeActiveConversation(true);
      rerenderChat();
      scrollActiveChatToBottom();
    } else {
      selectConversation(result.conversationId);
    }
    showToast("Joined encrypted room", "success");
  } catch (e) {
    console.error("Failed to join encrypted room", e);
    roomInviteState.pendingJoin = null;
    roomInviteState.joinInFlight = false;
    showToast("Failed to join encrypted room", "error");
    if (!initializedFromQuery) syncStateFromUrl();
    rerenderChat();
  }
};

const onHashchange = () => {
  if (!captureJoinFragmentFromLocation()) return;
  if (credentials) {
    handlePendingRoomJoin();
  } else {
    rerenderChat();
  }
};

const roomSetupPropsFor = (
  convId: string,
  onClose: () => void,
) => ({
  loading: roomInviteLoadingIds.has(convId) ||
    (!roomInviteCache.has(convId) && !roomInviteErrors.has(convId)),
  error: roomInviteErrors.get(convId) ?? null,
  entry: roomInviteCache.get(convId) ?? null,
  agentTab: roomInviteState.agentTab,
  copiedLink: roomInviteState.copiedField === "link",
  copiedInstructions: roomInviteState.copiedField === "instructions",
  copiedSdkSnippet: roomInviteState.copiedField === "sdk",
  onCopyLink: () => copyRoomInviteLink(convId),
  onCopyInstructions: () => copyRoomAgentInstructions(convId),
  onCopySdkSnippet: () => copyRoomSdkSnippet(convId),
  onSelectAgentTab: setRoomAgentTab,
  onRetry: () => ensureRoomInvite(convId, undefined, true),
  onClose,
});

const roomSetupModalTemplate = () => {
  const convId = roomInviteState.modalConvId;
  if (!convId || !credentials) return nothing;
  return roomSetupModal(roomSetupPropsFor(convId, closeRoomInviteModal));
};

// --- Active reporting ---

// --- URL sync ---

const handleInitialChatCloseRequest = (watcher: CloseWatcherLike) => () => {
  if (initialChatCloseWatcher !== watcher) return;
  initialChatCloseWatcher = null;
  if (!currentIsMobile || !selectedConversation || view !== "chats") return;
  if (hasChatListBackState(globalThis.history.state)) {
    globalThis.history.back();
    return;
  }
  closeConversation();
};

const armInitialChatCloseWatcher = () => {
  destroyInitialChatCloseWatcher();
  const watcher = createCloseWatcher();
  if (!watcher) return;
  initialChatCloseWatcher = watcher;
  watcher.addEventListener("close", handleInitialChatCloseRequest(watcher));
};

const syncInitialConversationHistory = (
  conversationId: string,
  archived: boolean,
) => {
  const plan = planInitialConversationHistory({
    basePath: chatPath,
    currentUrl: `${globalThis.location.pathname}${globalThis.location.search}`,
    currentSearch: globalThis.location.search,
    conversationId,
    showArchived: archived,
    historyState: globalThis.history.state,
  });
  if (plan.kind === "push") {
    globalThis.history.pushState(
      chatConversationHistoryState,
      "",
      plan.chatUrl,
    );
  } else if (plan.kind === "replace_then_push") {
    globalThis.history.replaceState(null, "", plan.listUrl);
    globalThis.history.pushState(
      chatConversationHistoryState,
      "",
      plan.chatUrl,
    );
  }
  if (currentIsMobile) {
    armInitialChatCloseWatcher();
  }
};

const syncUrlFromState = (push = false) => {
  if (!credentials) return;
  if (!initializedFromQuery) return;
  const newUrl = buildChatUrl({
    basePath: chatPath,
    currentSearch: globalThis.location.search,
    view,
    conversationId: selectedConversation,
    showArchived,
  });
  const currentUrl =
    `${globalThis.location.pathname}${globalThis.location.search}`;
  if (currentUrl !== newUrl) navigate(newUrl, !push);
};

const setShowArchived = (next: boolean) => {
  selectedChatIds.clear();
  if (showArchived === next) return;
  showArchived = next;
  if (next && view !== "chats") view = "chats";
  syncUrlFromState(next);
  syncPreviewTargets();
  rerenderChat();
};

const syncStateFromUrl = () => {
  if (!credentials) return;
  const q = currentQuery();
  if (
    q["chatWith"] ||
    q["newRoom"] === "1" ||
    roomInviteState.pendingJoin ||
    roomInviteState.joinInFlight
  ) {
    return;
  }
  const isInitialSync = !initializedFromQuery;
  if (!isInitialSync) destroyInitialChatCloseWatcher();
  const parsed = parseChatUrlState(
    q,
    isInitialSync ? readLastConversation() : null,
  );
  if (parsed.view === "identity" || parsed.view === "new_chat") {
    if (selectedConversation !== null) selectedConversation = null;
    if (showArchived) {
      showArchived = false;
      selectedChatIds.clear();
    }
    if (view !== parsed.view) view = parsed.view;
    if (parsed.view === "identity") {
      if (!yourKeyBalanceData) fetchBalance();
      refreshPushStatus();
    }
    if (isInitialSync) initializedFromQuery = true;
    rerenderChat();
    return;
  }
  if (showArchived !== parsed.showArchived) {
    showArchived = parsed.showArchived;
    selectedChatIds.clear();
    syncPreviewTargets();
  }
  if (parsed.conversationId) {
    mobileSwipeBack.cancelTransitions();
    mobileSwipeBackState.skipUrlSync = false;
    if (view !== "chats") view = "chats";
    if (selectedConversation !== parsed.conversationId) {
      openChatUnreadBanner = null;
      setSelectedConversation(parsed.conversationId);
    }
    if (isInitialSync) {
      syncInitialConversationHistory(
        parsed.conversationId,
        parsed.showArchived,
      );
    }
    acknowledgeActiveConversation(true);
  } else {
    if (view !== "chats") view = "chats";
    if (selectedConversation !== null) {
      if (currentIsMobile && initializedFromQuery) {
        if (!mobileSwipeBack.isClosing()) {
          mobileSwipeBackState.skipUrlSync = true;
          mobileSwipeBack.animateClose();
        }
        return;
      }
      openChatUnreadBanner = null;
      selectedConversation = null;
    }
  }
  if (isInitialSync) initializedFromQuery = true;
  rerenderChat();
  if (parsed.conversationId) {
    scrollActiveChatToBottom();
  }
};

const handleChatWithInvite = async () => {
  if (!credentials || conversations === null) return;
  const q = currentQuery();
  const cw = q["chatWith"];
  const topic = q["topic"];
  if (!cw) return;
  const handledKey = topic ? `${cw}-${topic}` : cw;
  if (handledChatWith === handledKey) return;
  if (chatWithInFlight) return;
  chatWithInFlight = true;

  let resolvedKey = cw;
  try {
    const res = await resolveHandle(cw);
    if ("publicSignKey" in res) resolvedKey = res.publicSignKey;
  } catch (_) {
    // assume it's already a public sign key
  }

  const existing = (conversations ?? []).find(
    isMatch(credentials.publicSignKey, resolvedKey, topic),
  );
  let conversationId: string | null = null;
  if (existing) {
    setSelectedConversation(existing.id);
    conversationId = existing.id;
  } else {
    try {
      conversationId = await startConversation(credentials, cw, topic);
    } catch (e) {
      console.error("Failed to start conversation invite", e);
    }
  }
  if (!conversationId) {
    chatWithInFlight = false;
    return;
  }
  if (pendingMcpPair.code) {
    pendingMcpPair.conversationId = conversationId;
  }
  syncInitialConversationHistory(conversationId, showArchived);
  initializedFromQuery = true;
  handledChatWith = handledKey;
  chatWithInFlight = false;
  rerenderChat();
};

// --- popstate handler ---

const onPopstate = () => {
  syncStateFromUrl();
  rerenderChat();
};

// --- YourKey profile subscription ---

const subscribeYourKeyProfile = (publicSignKey: string) => {
  if (yourKeyProfileUnsub) yourKeyProfileUnsub();
  yourKeyProfileUnsub = subscribeIdentityProfile(publicSignKey, (profile) => {
    yourKeyProfile = profile;
    if (profile?.priceTag !== undefined) {
      yourKeyPriceTagInput = profile.priceTag
        ? (profile.priceTag / 100).toString()
        : "0";
    }
    if (profile?.alias !== undefined && yourKeyAliasInput === "") {
      yourKeyAliasInput = profile.alias ?? "";
    }
    const shortName = profile?.name?.split("@")[0] ?? null;
    if (shortName !== null && yourKeyNameInput === "") {
      yourKeyNameInput = shortName;
    }
    rerenderChat();
  });
};

const fetchBalance = () => {
  if (!credentials) return;
  getBalanceAndTransactionsSigned(credentials)
    .then((res) => {
      if (!("error" in res)) {
        yourKeyBalanceData = res;
        rerenderChat();
      }
    })
    .catch(() => {});
};

const maxDepositPollDurationMs = 15 * 60 * 1000;

const startDepositPolling = () => {
  stopDepositPolling();
  if (!yourKeyDepositData || !credentials) return;
  const creds = credentials;
  const address = yourKeyDepositData.address;
  const startedAt = Date.now();
  yourKeyDepositInterval = setInterval(() => {
    if (Date.now() - startedAt >= maxDepositPollDurationMs) {
      stopDepositPolling();
      return;
    }
    if (globalThis.document?.hidden) return;
    checkCryptoPaymentSigned({
      paymentAddress: address,
      credentials: creds,
    })
      .then((res) => {
        if (!("error" in res)) {
          showToast(res.message, "success");
          yourKeyDepositData = null;
          stopDepositPolling();
          fetchBalance();
          rerenderChat();
        }
      })
      .catch(() => {});
  }, 10000) as unknown as number;
};

const stopDepositPolling = () => {
  if (yourKeyDepositInterval !== null) {
    clearInterval(yourKeyDepositInterval);
    yourKeyDepositInterval = null;
  }
};

// --- Rerender ---

const mountChatPanels = () => {
  const desktopPanel = document.getElementById("desktop-chat-panel");
  const mobilePanel = document.getElementById("mobile-chat-panel");
  if (desktopPanel) renderChatPanel(desktopPanel);
  if (mobilePanel) renderChatPanel(mobilePanel);
};

const isConversationVisiblyOpen = (conversationId: string): boolean =>
  view === "chats" &&
  selectedConversation === conversationId &&
  globalThis.document?.visibilityState !== "hidden";

const ensureUnreadState = (): StoredUnreadState | null => {
  if (!credentials) return null;
  if (unreadState && unreadState.publicSignKey === credentials.publicSignKey) {
    return unreadState;
  }
  if (conversations === null) return null;
  const seeded = seedUnreadState(
    unreadState,
    credentials.publicSignKey,
    conversations,
  );
  unreadState = seeded;
  writeUnreadState(seeded);
  return seeded;
};

const unreadStatusFor = (conv: Conversation) =>
  computeConversationUnread({
    conversationId: conv.id,
    preview: conversationPreviews[conv.id],
    selfPublicSignKey: credentials?.publicSignKey ?? "",
    state: unreadState,
    isActivelyViewing: isConversationVisiblyOpen(conv.id),
  });

const unreadSummary = () =>
  summarizeUnreadCounts(conversations, unreadStatusFor, isArchived);

const syncBrowserUnreadIndicators = () => {
  if (!credentials) {
    syncFaviconDot(false);
    return;
  }
  const summary = unreadSummary();
  if (typeof document !== "undefined") {
    document.title = formatDocumentTitle(
      chatRouteBaseTitle,
      summary.activeUnreadChats,
    );
  }
  syncFaviconDot(summary.activeUnreadChats > 0);
  syncNavigatorAppBadge(summary.activeUnreadMessages);
};

const markConversationAsRead = (
  conversationId: string,
  explicitTimestamp?: number,
) => {
  const current = ensureUnreadState();
  if (!current) return;
  const conv = conversations?.find((c) => c.id === conversationId);
  const preview = conversationPreviews[conversationId];
  const readTs = Math.max(
    explicitTimestamp ?? 0,
    latestKnownConversationTimestamp(conv, preview),
  );
  const next = markConversationRead(current, conversationId, readTs);
  if (next === current) return;
  unreadState = next;
  writeUnreadState(next);
  syncBrowserUnreadIndicators();
};

const markConversationAsUnread = (conversationId: string) => {
  const current = ensureUnreadState();
  if (!current) return;
  const next = markConversationUnread(current, conversationId);
  if (next === current) return;
  unreadState = next;
  writeUnreadState(next);
  if (openChatUnreadBanner?.conversationId === conversationId) {
    openChatUnreadBanner = null;
  }
  rerenderChat();
};

const rerenderChat = () => {
  if (!chatContainer?.isConnected) return;
  render(chatTemplate(), chatContainer);
  mountChatPanels();
  syncBrowserUnreadIndicators();
};

// --- Chevron SVG ---

const chevron = (up: boolean) =>
  html`
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      style="${up ? "transform:rotate(180deg)" : ""}"
    >
      <path d="M2 4l4 4 4-4" />
    </svg>
  `;

// --- Logo ---

const logoTemplate = (onClick?: () => void) => {
  const content = html`
    <div class="flex items-center gap-2">
      <img src="/icon-alice.png" alt="Alice&Bot" class="w-8 h-8 object-contain" />
      <span
        class="text-base font-bold tracking-tight text-[#181715] dark:text-[#f3f1ea]"
      >Alice&Bot</span>
    </div>
  `;
  return onClick
    ? html`
      <button
        type="button"
        @click="${onClick}"
        class="hover:opacity-80 transition-opacity cursor-pointer"
      >
        ${content}
      </button>
    `
    : content;
};

// --- Icons ---

const chatIcon = html`
  <svg
    width="24"
    height="24"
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
const chatIconFilled = html`
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="currentColor"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
`;
const settingsIcon = html`
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="3" />
    <path
      d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
    />
  </svg>
`;
const newRoomIcon = html`
  <svg
    width="15"
    height="15"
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
const newChatIcon = html`
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 8.5-8.5 8.38 8.38 0 0 1 3.8.9"
    />
    <line x1="12" y1="9" x2="12" y2="15" />
    <line x1="9" y1="12" x2="15" y2="12" />
  </svg>
`;
const sunSvg = html`
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="5" />
    <line x1="12" y1="1" x2="12" y2="3" />
    <line x1="12" y1="21" x2="12" y2="23" />
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
    <line x1="1" y1="12" x2="3" y2="12" />
    <line x1="21" y1="12" x2="23" y2="12" />
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
  </svg>
`;
const moonSvg = html`
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
`;
const keyboardSvg = html`
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <rect x="2" y="4" width="20" height="16" rx="2" ry="2" />
    <path
      d="M6 8h.001M10 8h.001M14 8h.001M18 8h.001M8 12h.001M12 12h.001M16 12h.001M7 16h10" />
  </svg>
`;

const archiveRowSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-5 h-5"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
    />
  </svg>
`;

const archiveSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
    />
  </svg>
`;

const unarchiveSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M9 8.25H7.5a2.25 2.25 0 00-2.25 2.25v9a2.25 2.25 0 002.25 2.25h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25H15M9 12l3-3m0 0l3 3m-3-3V15"
    />
  </svg>
`;

const renameSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125"
    />
  </svg>
`;

const markUnreadSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75"
    />
  </svg>
`;

const markReadSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M21.75 9v.906a2.25 2.25 0 0 1-1.183 1.981l-6.478 3.488M2.25 9v.906a2.25 2.25 0 0 0 1.183 1.981l6.478 3.488m8.839 2.51-4.66-2.51m0 0-1.023-.55a2.25 2.25 0 0 0-2.134 0l-1.022.55m0 0-4.661 2.51m16.5 1.615a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V8.844a2.25 2.25 0 0 1 1.183-1.981l7.5-4.039a2.25 2.25 0 0 1 2.134 0l7.5 4.039a2.25 2.25 0 0 1 1.183 1.98V19.5Z"
    />
  </svg>
`;

const pinSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
    />
  </svg>
`;

const unpinSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    class="w-4 h-4"
  >
    <path
      d="M16 3a1 1 0 0 1 .707.293l4 4a1 1 0 0 1-.141 1.53l-2.34 1.56-.97 4.854a1 1 0 0 1-1.688.51l-2.861-2.861-4.5 4.5a1 1 0 0 1-1.414-1.414l4.5-4.5-2.86-2.861a1 1 0 0 1 .509-1.688l4.854-.97 1.56-2.34A1 1 0 0 1 16 3Z"
    />
  </svg>
`;

const pinnedIndicatorSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    class="w-4 h-4"
    aria-hidden="true"
  >
    <path
      d="M16 3a1 1 0 0 1 .707.293l4 4a1 1 0 0 1-.141 1.53l-2.34 1.56-.97 4.854a1 1 0 0 1-1.688.51l-2.861-2.861-4.5 4.5a1 1 0 0 1-1.414-1.414l4.5-4.5-2.86-2.861a1 1 0 0 1 .509-1.688l4.854-.97 1.56-2.34A1 1 0 0 1 16 3Z"
    />
  </svg>
`;

const bellSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
    />
  </svg>
`;

const bellSlashSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M9.143 17.082a24.248 24.248 0 0 0 3.844.148m-3.844-.148a23.856 23.856 0 0 1-5.455-1.31 8.964 8.964 0 0 0 2.3-5.542m3.155 6.852a3 3 0 0 0 5.667 1.97m1.965-2.277L21 21m-4.225-4.225a23.81 23.81 0 0 0 3.536-1.003A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6.53 6.53m10.245 10.245L6.53 6.53M3 3l3.53 3.53"
    />
  </svg>
`;

const mutedIndicatorSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M9.143 17.082a24.248 24.248 0 0 0 3.844.148m-3.844-.148a23.856 23.856 0 0 1-5.455-1.31 8.964 8.964 0 0 0 2.3-5.542m3.155 6.852a3 3 0 0 0 5.667 1.97m1.965-2.277L21 21m-4.225-4.225a23.81 23.81 0 0 0 3.536-1.003A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6.53 6.53m10.245 10.245L6.53 6.53M3 3l3.53 3.53"
    />
  </svg>
`;

const swipePinSvg = html`
  <svg
    class="w-[18px] h-[18px]"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      d="M16 3a1 1 0 0 1 .707.293l4 4a1 1 0 0 1-.141 1.53l-2.34 1.56-.97 4.854a1 1 0 0 1-1.688.51l-2.861-2.861-4.5 4.5a1 1 0 0 1-1.414-1.414l4.5-4.5-2.86-2.861a1 1 0 0 1 .509-1.688l4.854-.97 1.56-2.34A1 1 0 0 1 16 3Z"
    />
  </svg>
`;

const swipeArchiveSvg = html`
  <svg
    class="w-[18px] h-[18px]"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"
    />
  </svg>
`;

const swipeUnarchiveSvg = html`
  <svg
    class="w-[18px] h-[18px]"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M9 8.25H7.5a2.25 2.25 0 00-2.25 2.25v9a2.25 2.25 0 002.25 2.25h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25H15M9 12l3-3m0 0l3 3m-3-3V15"
    />
  </svg>
`;

const moreHorizontalSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    class="w-4 h-4"
    aria-hidden="true"
  >
    <circle cx="5" cy="12" r="1.75" />
    <circle cx="12" cy="12" r="1.75" />
    <circle cx="19" cy="12" r="1.75" />
  </svg>
`;

const folderRowSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-5 h-5"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z"
    />
  </svg>
`;

const folderSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z"
    />
  </svg>
`;

const folderPlusSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M12 10.5v6m3-3H9m4.06-7.19-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z"
    />
  </svg>
`;

const plusSmallSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2.2"
    stroke="currentColor"
    class="w-3.5 h-3.5"
    aria-hidden="true"
  >
    <path stroke-linecap="round" stroke-linejoin="round"
      d="M12 4.5v15m7.5-7.5h-15" />
  </svg>
`;

const editSmallSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-3 h-3"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Z"
    />
  </svg>
`;

const checkSmallSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2.5"
    stroke="currentColor"
    class="w-3.5 h-3.5"
    aria-hidden="true"
  >
    <path stroke-linecap="round" stroke-linejoin="round"
      d="m4.5 12.75 6 6 9-13.5" />
  </svg>
`;

const chevronRightSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-4 h-4"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="m8.25 4.5 7.5 7.5-7.5 7.5"
    />
  </svg>
`;

const searchSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2"
    stroke="currentColor"
    class="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.05 6.05a7.5 7.5 0 0 0 10.6 10.6Z"
    />
  </svg>
`;

const arrowLeftSmallSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2.2"
    stroke="currentColor"
    class="w-3.5 h-3.5"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
    />
  </svg>
`;

const closeSmallSvg = html`
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke-width="2.2"
    stroke="currentColor"
    class="w-3.5 h-3.5"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M6 18 18 6M6 6l12 12"
    />
  </svg>
`;

const openRenameModal = (convId: string, currentTitle: string) => {
  renameModalConvId = convId;
  renameModalInput = currentTitle;
  rerenderChat();
  const input = document.getElementById("landing-rename-input");
  if (input instanceof HTMLInputElement) {
    input.focus();
    input.select();
  }
};

const closeRenameModal = () => {
  renameModalConvId = null;
  rerenderChat();
};

const submitRenameModal = () => {
  const trimmed = renameModalInput.trim();
  const convId = renameModalConvId;
  const creds = credentials;
  if (!trimmed || !convId || !creds) return;
  const prevConversations = conversations;
  if (conversations) {
    conversations = conversations.map((c) =>
      c.id === convId ? { ...c, title: trimmed } : c
    );
    writeCachedConversations(creds.publicSignKey, conversations);
  }
  roomInviteCache.delete(convId);
  renameModalConvId = null;
  showToast("Chat renamed", "success");
  rerenderChat();
  renameConversation({
    conversationId: convId,
    title: trimmed,
    credentials: creds,
  })
    .then((res) => {
      if (res.success) return;
      conversations = prevConversations;
      writeCachedConversations(creds.publicSignKey, conversations);
      showToast("Failed to rename chat", "error");
      rerenderChat();
    })
    .catch((err) => {
      console.error("Failed to rename chat:", err);
      conversations = prevConversations;
      writeCachedConversations(creds.publicSignKey, conversations);
      showToast("Failed to rename chat", "error");
      rerenderChat();
    });
};

const closeShortcutsModal = () => {
  shortcutsModalOpen = false;
  rerenderChat();
};

const shortcutsModalTemplate = () => {
  if (!shortcutsModalOpen) return nothing;
  const groups = shortcutHelpGroups(isMacPlatform());
  return html`
    <div
      data-testid="shortcuts-modal"
      class="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      @click="${closeShortcutsModal}"
    >
      <div
        class="anim-rise bg-white dark:bg-[#171614] border border-[#e7e4dc] dark:border-[#292824] rounded-2xl p-6 w-full max-w-md max-h-[82vh] overflow-y-auto shadow-xl flex flex-col gap-5"
        @click="${(e: Event) => e.stopPropagation()}"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-[#181715] dark:text-[#f3f1ea]">
            Keyboard Shortcuts
          </h3>
          <button
            type="button"
            class="w-7 h-7 rounded-full flex items-center justify-center text-[#78736a] hover:bg-black/6 dark:hover:bg-white/10 hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors"
            aria-label="Close keyboard shortcuts"
            @click="${closeShortcutsModal}"
          >
            ✕
          </button>
        </div>
        ${groups.map(
          (group) =>
            html`
              <div class="flex flex-col gap-2">
                <div
                  class="text-[11px] font-semibold uppercase tracking-wider text-[#78736a] dark:text-[#8c867c]"
                >
                  ${group.title}
                </div>
                <div class="divide-y divide-[#efede6] dark:divide-[#24231f]">
                  ${group.items.map(
                    (item) =>
                      html`
                        <div class="flex items-center justify-between gap-3 py-1.5 text-sm">
                          <span class="text-[#3d3a35] dark:text-[#d8d4ca]">${item
                            .label}</span>
                          <span class="flex items-center gap-1 shrink-0">
                            ${item.keys.map(
                              (k) =>
                                html`
                                  <kbd
                                    class="px-1.5 py-0.5 text-xs font-mono rounded-md bg-[#f2efe8] dark:bg-[#24231f] border border-[#dcd8cc] dark:border-[#34322d] text-[#181715] dark:text-[#f3f1ea]"
                                  >${k}</kbd>
                                `,
                            )}
                          </span>
                        </div>
                      `,
                  )}
                </div>
              </div>
            `,
        )}
      </div>
    </div>
  `;
};

// --- Command Palette (Desktop Ctrl+K / ⌘K) ---

const paletteBackdropClass =
  "anim-palette-backdrop fixed inset-0 z-50 bg-[#181715]/35 dark:bg-black/60 backdrop-blur-[3px] flex items-start justify-center pt-[min(14vh,120px)] px-4";

const paletteDialogClass =
  "anim-palette-in w-full max-w-[560px] rounded-2xl overflow-hidden bg-[#faf9f5] dark:bg-[#161513] ring-1 ring-[#181715]/[0.08] dark:ring-white/[0.09] shadow-[0_24px_60px_-12px_rgba(24,23,21,0.22),0_4px_16px_-4px_rgba(24,23,21,0.08)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.72),0_4px_20px_-4px_rgba(0,0,0,0.45)] flex flex-col";

const paletteHeaderClass =
  "px-4 py-3.5 border-b border-[#e8e4da] dark:border-[#252420] flex items-center gap-2.5";

const paletteInputClass =
  "flex-1 min-w-0 bg-transparent text-[15px] leading-snug text-[#181715] dark:text-[#f3f1ea] placeholder-[#78736a] dark:placeholder-[#8c867c] focus:outline-none";

const paletteFolderChipClass =
  "inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-lg bg-[#ece8de] hover:bg-[#e2ddd1] dark:bg-[#252420] dark:hover:bg-[#2f2e29] text-[#181715] dark:text-[#f3f1ea] text-xs font-medium transition-colors shrink-0 max-w-[180px]";

const paletteSidebarBtnClass =
  "inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#55514a] dark:text-[#aba59b] hover:bg-[#ece8de] dark:hover:bg-[#252420] hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors shrink-0";

const paletteSectionHeaderClass =
  "px-3 pt-2.5 pb-1 text-[11px] font-semibold tracking-wide text-[#78736a] dark:text-[#8c867c] flex items-center justify-between";

const paletteRowClass = (highlighted: boolean) =>
  `w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-3 transition-colors ${
    highlighted
      ? "bg-[#ebe7dc] dark:bg-[#252420] text-[#181715] dark:text-[#f3f1ea]"
      : "text-[#181715] dark:text-[#f3f1ea] hover:bg-[#f2efe8] dark:hover:bg-[#1e1d1a]"
  }`;

const paletteIconBoxClass = (highlighted: boolean) =>
  `w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
    highlighted
      ? "bg-[#dfd9cc] dark:bg-[#312f2a] text-[#181715] dark:text-[#f3f1ea]"
      : "bg-[#efede6] dark:bg-[#21201c] text-[#55514a] dark:text-[#aba59b]"
  }`;

const paletteKbdClass =
  "inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-mono leading-none rounded bg-[#ece8de] dark:bg-[#262521] text-[#55514a] dark:text-[#aba59b] border border-[#ddd8cb] dark:border-[#34322d]";

const paletteFooterClass =
  "px-3.5 py-2 border-t border-[#e8e4da] dark:border-[#252420] bg-[#f3f0e8]/80 dark:bg-[#12110f]/90 flex items-center justify-between gap-3 text-[11px] text-[#66625b] dark:text-[#9c968c]";

const paletteMatchHighlightClass =
  "font-semibold text-[#1d4ed8] dark:text-[#7db4ff]";

const paletteActions = (): CommandPaletteAction[] => {
  const mod = isMacPlatform() ? "⌘" : "Ctrl";
  return [
    {
      id: "new-room",
      label: "New room",
      keywords: ["room", "invite", "qr", "agent", "mcp", "create", "group"],
    },
    {
      id: "new-chat",
      label: "New chat",
      keywords: ["compose", "start", "create", "message", "conversation"],
    },
    {
      id: "new-folder",
      label: "New folder",
      keywords: ["create", "group", "organize", "directory"],
    },
    ...(selectedConversation
      ? [{
        id: "toggle-mute-active" as const,
        label: isConversationMuted(selectedConversation)
          ? "Unmute notifications for current chat"
          : "Mute notifications for current chat",
        keywords: [
          "mute",
          "unmute",
          "notifications",
          "push",
          "silence",
          "bell",
        ],
      }]
      : []),
    {
      id: "toggle-archived",
      label: showArchived ? "Show active chats" : "View archived chats",
      keywords: ["archive", "archived", "inbox", "active"],
    },
    {
      id: "settings",
      label: "Open settings",
      keywords: ["identity", "profile", "account", "key", "notifications"],
    },
    {
      id: "toggle-dark",
      label: currentDark ? "Switch to light mode" : "Switch to dark mode",
      keywords: ["theme", "appearance", "dark", "light", "color"],
    },
    {
      id: "shortcuts",
      label: "Keyboard shortcuts",
      keywords: ["help", "keys", "hotkeys", "commands"],
      shortcutKeys: [mod, "/"],
    },
  ];
};

const paletteDrilledFolder = (): ChatFolder | null =>
  commandPalette.drilledFolderId
    ? chatFolders.find((f) => f.id === commandPalette.drilledFolderId) ?? null
    : null;

const currentPaletteItems = (): CommandPaletteItem[] =>
  buildPaletteItems({
    query: commandPalette.query,
    drilledFolder: paletteDrilledFolder(),
    folders: chatFolders,
    conversations: conversations ?? [],
    selfPublicSignKey: credentials?.publicSignKey ?? "",
    nameCache,
    isArchivedFn: isArchived,
    isPinnedFn: isPinned,
    getUnreadCountFn: (conv) => unreadStatusFor(conv).count,
    actions: paletteActions(),
  });

const focusPaletteInput = () => {
  const el = document.getElementById("command-palette-input");
  if (el instanceof HTMLInputElement) el.focus();
};

const scrollPaletteItemIntoView = (index: number) => {
  const el = document.querySelector(`[data-palette-index="${index}"]`);
  el?.scrollIntoView({ block: "nearest" });
};

const openCommandPalette = (initialFolderId: string | null = null) => {
  shortcutsModalOpen = false;
  chatActionMenu = null;
  folderModal = null;
  selectionFolderPickerOpen = false;
  commandPalette = {
    open: true,
    query: "",
    drilledFolderId: initialFolderId,
    highlightedIndex: 0,
    lastPointerX: -1,
    lastPointerY: -1,
  };
  rerenderChat();
  focusPaletteInput();
  requestAnimationFrame(focusPaletteInput);
};

const closeCommandPalette = (restoreComposerFocus = false) => {
  if (!commandPalette.open) return;
  commandPalette = initialCommandPaletteState();
  rerenderChat();
  if (restoreComposerFocus) requestAnimationFrame(focusActiveComposer);
};

const drillIntoPaletteFolder = (folderId: string) => {
  commandPalette = {
    ...commandPalette,
    query: "",
    drilledFolderId: folderId,
    highlightedIndex: 0,
  };
  rerenderChat();
  focusPaletteInput();
  const listEl = document.getElementById("command-palette-list");
  if (listEl) listEl.scrollTop = 0;
};

const exitPaletteFolder = () => {
  const prevFolderId = commandPalette.drilledFolderId;
  commandPalette = {
    ...commandPalette,
    query: "",
    drilledFolderId: null,
    highlightedIndex: 0,
  };
  const rootItems = currentPaletteItems();
  const folderIdx = prevFolderId
    ? rootItems.findIndex(
      (item) => item.kind === "folder" && item.folder.id === prevFolderId,
    )
    : -1;
  if (folderIdx >= 0) {
    commandPalette = { ...commandPalette, highlightedIndex: folderIdx };
  }
  rerenderChat();
  focusPaletteInput();
  requestAnimationFrame(() =>
    scrollPaletteItemIntoView(commandPalette.highlightedIndex)
  );
};

const openFolderInSidebarFromPalette = (folderId: string) => {
  commandPalette = initialCommandPaletteState();
  searchQuery = "";
  const wasArchived = showArchived;
  showArchived = false;
  if (view !== "chats" || wasArchived) {
    view = "chats";
    syncUrlFromState();
  }
  selectFolder(folderId);
};

const runPaletteAction = (actionId: CommandPaletteActionId) => {
  commandPalette = initialCommandPaletteState();
  if (actionId === "new-room") {
    createNewRoom();
    return;
  }
  if (actionId === "new-chat") {
    setView_("new_chat");
    return;
  }
  if (actionId === "new-folder") {
    openCreateFolderModal();
    return;
  }
  if (actionId === "toggle-mute-active") {
    if (selectedConversation) toggleConversationMute(selectedConversation);
    return;
  }
  if (actionId === "toggle-archived") {
    setShowArchived(!showArchived);
    return;
  }
  if (actionId === "settings") {
    setView_("identity");
    return;
  }
  if (actionId === "toggle-dark") {
    toggleDark();
    rerenderChat();
    return;
  }
  if (actionId === "shortcuts") {
    shortcutsModalOpen = true;
    rerenderChat();
  }
};

const activatePaletteItem = (
  item: CommandPaletteItem,
  openFolderInSidebar = false,
) => {
  if (item.kind === "folder") {
    if (openFolderInSidebar) {
      openFolderInSidebarFromPalette(item.folder.id);
    } else {
      drillIntoPaletteFolder(item.folder.id);
    }
    return;
  }
  if (item.kind === "action") {
    runPaletteAction(item.action.id);
    return;
  }
  const drilled = paletteDrilledFolder();
  const nextSidebarScope = drilled
    ? { showArchived: false, activeFolderId: drilled.id }
    : resolveFolderAfterConversationJump({
      conversationId: item.conversation.id,
      isArchived: item.archived,
      currentActiveFolderId: activeFolderId,
      folders: chatFolders,
    });
  commandPalette = initialCommandPaletteState();
  searchQuery = "";
  searchHighlightIndex = 0;
  searchInputFocused = false;
  showArchived = nextSidebarScope.showArchived;
  activeFolderId = nextSidebarScope.activeFolderId;
  if (view !== "chats") view = "chats";
  syncPreviewTargets();
  selectConversation(item.conversation.id);
  requestAnimationFrame(() => {
    scrollConversationItemIntoView(item.conversation.id);
    focusActiveComposer();
  });
};

const handlePaletteKeydown = (e: KeyboardEvent) => {
  const items = currentPaletteItems();
  const drilled = paletteDrilledFolder();
  const clampedIdx = clampPaletteIndex(
    commandPalette.highlightedIndex,
    items.length,
  );
  const keyLower = e.key.toLowerCase();
  const isNext = e.key === "ArrowDown" ||
    (e.ctrlKey && !e.metaKey && !e.altKey && keyLower === "n");
  const isPrev = e.key === "ArrowUp" ||
    (e.ctrlKey && !e.metaKey && !e.altKey && keyLower === "p");

  if (isNext) {
    if (items.length > 0) {
      e.preventDefault();
      const next = stepPaletteIndex(clampedIdx, 1, items.length);
      commandPalette = { ...commandPalette, highlightedIndex: next };
      rerenderChat();
      scrollPaletteItemIntoView(next);
    }
    return;
  }
  if (isPrev) {
    if (items.length > 0) {
      e.preventDefault();
      const next = stepPaletteIndex(clampedIdx, -1, items.length);
      commandPalette = { ...commandPalette, highlightedIndex: next };
      rerenderChat();
      scrollPaletteItemIntoView(next);
    }
    return;
  }
  if (e.key === "Enter") {
    e.preventDefault();
    if (e.shiftKey && drilled) {
      openFolderInSidebarFromPalette(drilled.id);
      return;
    }
    const target = items[clampedIdx] ?? items[0];
    if (target) activatePaletteItem(target, e.shiftKey);
    return;
  }
  if (e.key === "Backspace" && commandPalette.query === "" && drilled) {
    e.preventDefault();
    exitPaletteFolder();
    return;
  }
  if (e.key === "ArrowLeft" && commandPalette.query === "" && drilled) {
    e.preventDefault();
    exitPaletteFolder();
    return;
  }
  if (e.key === "ArrowRight" && commandPalette.query === "" && !drilled) {
    const target = items[clampedIdx];
    if (target?.kind === "folder") {
      e.preventDefault();
      drillIntoPaletteFolder(target.folder.id);
    }
    return;
  }
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    if (drilled) {
      exitPaletteFolder();
    } else {
      closeCommandPalette(true);
    }
  }
};

const renderHighlightedText = (text: string, query: string) =>
  highlightMatchSegments(text, query).map((seg) =>
    seg.matched
      ? html`<span class="${paletteMatchHighlightClass}">${seg.text}</span>`
      : seg.text
  );

const paletteActionIcon = (actionId: CommandPaletteActionId) =>
  actionId === "new-room"
    ? newRoomIcon
    : actionId === "new-chat"
    ? newChatIcon
    : actionId === "new-folder"
    ? folderPlusSvg
    : actionId === "toggle-mute-active"
    ? (selectedConversation && isConversationMuted(selectedConversation)
      ? bellSvg
      : bellSlashSvg)
    : actionId === "toggle-archived"
    ? archiveSvg
    : actionId === "settings"
    ? settingsIcon
    : actionId === "toggle-dark"
    ? currentDark ? sunSvg : moonSvg
    : keyboardSvg;

const handlePaletteRowPointerMove = (index: number, e: MouseEvent) => {
  if (
    e.clientX === commandPalette.lastPointerX &&
    e.clientY === commandPalette.lastPointerY
  ) {
    return;
  }
  commandPalette = {
    ...commandPalette,
    lastPointerX: e.clientX,
    lastPointerY: e.clientY,
    highlightedIndex: index,
  };
  rerenderChat();
};

const paletteFolderRow = (
  item: CommandPaletteFolderItem,
  index: number,
  highlighted: boolean,
) => {
  const countLabel = item.chatCount === 0
    ? "No chats"
    : item.chatCount === 1
    ? "1 chat"
    : `${item.chatCount} chats`;
  return html`
    <button
      id="${`command-palette-option-${index}`}"
      type="button"
      role="option"
      aria-selected="${highlighted ? "true" : "false"}"
      data-testid="command-palette-item"
      data-palette-kind="folder"
      data-folder-id="${item.folder.id}"
      data-palette-index="${index}"
      data-highlighted="${highlighted ? "true" : "false"}"
      class="${paletteRowClass(highlighted)}"
      @mousemove="${(e: MouseEvent) => handlePaletteRowPointerMove(index, e)}"
      @click="${() => activatePaletteItem(item)}"
    >
      <span class="${paletteIconBoxClass(highlighted)}">
        ${folderSvg}
      </span>
      <div class="flex-1 min-w-0">
        <div class="text-sm font-medium truncate">
          ${renderHighlightedText(item.folder.name, commandPalette.query)}
        </div>
        <div
          class="text-xs text-[#66625b] dark:text-[#9c968c] truncate tabular-nums">
          ${countLabel}${item.unreadCount > 0
            ? ` · ${item.unreadCount} unread`
            : ""}
        </div>
      </div>
      <span class="inline-flex items-center gap-2 shrink-0">
        ${item.unreadCount > 0
          ? html`
            <span
              class="inline-flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526] text-[10px] font-bold leading-none tabular-nums"
            >${formatUnreadBadgeLabel(item.unreadCount)}</span>
          `
          : nothing}
        ${highlighted
          ? html`
            <kbd class="${paletteKbdClass}">↵</kbd>
          `
          : nothing}
        <span class="text-[#8c867c] dark:text-[#78736a]">
          ${chevronRightSvg}
        </span>
      </span>
    </button>
  `;
};

const paletteConversationRow = (
  item: CommandPaletteConversationItem,
  index: number,
  highlighted: boolean,
  showFolderBadges: boolean,
) => {
  const conv = item.conversation;
  const selfKey = credentials?.publicSignKey ?? "";
  const otherParticipant = conv.participants.find(
    (p) => p.publicSignKey !== selfKey,
  );
  const otherKey = otherParticipant?.publicSignKey ?? "";
  const preview = conversationPreviews[conv.id];
  const typingNames = activeTypingNamesForConversation(
    typingByConversation[conv.id],
    preview,
  );
  const typingLabel = formatConversationTypingLabel(
    typingNames,
    conv.participants.length > 2,
  );
  const previewLine = preview
    ? formatConversationPreviewLine({
      preview,
      selfPublicSignKey: selfKey,
      participants: conv.participants,
      nameCache,
    })
    : null;
  const timeLabel = preview?.empty
    ? ""
    : formatConversationTime(preview?.timestamp || conv.updatedAt);

  return html`
    <button
      id="${`command-palette-option-${index}`}"
      type="button"
      role="option"
      aria-selected="${highlighted ? "true" : "false"}"
      data-testid="command-palette-item"
      data-palette-kind="conversation"
      data-conversation-id="${conv.id}"
      data-palette-index="${index}"
      data-highlighted="${highlighted ? "true" : "false"}"
      class="${paletteRowClass(highlighted)}"
      @mousemove="${(e: MouseEvent) => handlePaletteRowPointerMove(index, e)}"
      @click="${() => activatePaletteItem(item)}"
    >
      <span class="shrink-0 inline-flex">
        ${chatAvatar({
          image: otherParticipant?.avatar,
          name: item.displayName,
          baseColor: avatarColor(otherKey, currentDark),
          size: 32,
        })}
      </span>
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="text-sm font-medium truncate">
            ${renderHighlightedText(item.displayName, commandPalette.query)}
          </span>
          ${item.pinned && !item.archived
            ? html`
              <span
                class="inline-flex items-center text-[#78736a] dark:text-[#8c867c] shrink-0"
                title="Pinned"
              >${pinnedIndicatorSvg}</span>
            `
            : nothing}
          ${showFolderBadges && item.folderNames.length > 0
            ? html`
              <span
                data-testid="command-palette-folder-tag"
                class="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-[#e8e4da] dark:bg-[#2a2925] text-[#55514a] dark:text-[#aba59b] truncate max-w-[110px] shrink-0"
              >${item.folderNames[0]}</span>
            `
            : nothing}
          ${item.archived
            ? html`
              <span
                class="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-[#e8e4da] dark:bg-[#2a2925] text-[#55514a] dark:text-[#aba59b] shrink-0"
              >Archived</span>
            `
            : nothing}
        </div>
        <div class="text-xs text-[#66625b] dark:text-[#9c968c] truncate mt-0.5">
          ${typingLabel
            ? html`
              <span class="font-medium text-[#1d4ed8] dark:text-[#60a5fa]">${typingLabel}</span>
            `
            : previewLine
            ? previewLine
            : "No messages yet"}
        </div>
      </div>
      <span class="inline-flex items-center gap-2 shrink-0">
        ${item.unreadCount > 0
          ? html`
            <span
              class="inline-flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526] text-[10px] font-bold leading-none tabular-nums"
            >${formatUnreadBadgeLabel(item.unreadCount)}</span>
          `
          : nothing}
        ${timeLabel
          ? html`
            <span class="text-[11px] tabular-nums text-[#78736a] dark:text-[#8c867c]"
            >${timeLabel}</span>
          `
          : nothing}
        ${highlighted
          ? html`
            <kbd class="${paletteKbdClass}">↵</kbd>
          `
          : nothing}
      </span>
    </button>
  `;
};

const paletteActionRow = (
  item: Extract<CommandPaletteItem, { kind: "action" }>,
  index: number,
  highlighted: boolean,
) =>
  html`
    <button
      id="${`command-palette-option-${index}`}"
      type="button"
      role="option"
      aria-selected="${highlighted ? "true" : "false"}"
      data-testid="command-palette-item"
      data-palette-kind="action"
      data-action-id="${item.action.id}"
      data-palette-index="${index}"
      data-highlighted="${highlighted ? "true" : "false"}"
      class="${paletteRowClass(highlighted)}"
      @mousemove="${(e: MouseEvent) => handlePaletteRowPointerMove(index, e)}"
      @click="${() => activatePaletteItem(item)}"
    >
      <span class="${paletteIconBoxClass(highlighted)}">
        ${paletteActionIcon(item.action.id)}
      </span>
      <span class="flex-1 min-w-0 text-sm font-medium truncate">
        ${renderHighlightedText(item.action.label, commandPalette.query)}
      </span>
      ${item.action.shortcutKeys
        ? html`
          <span class="inline-flex items-center gap-1 shrink-0">
            ${item.action.shortcutKeys.map((k) =>
              html`
                <kbd class="${paletteKbdClass}">${k}</kbd>
              `
            )}
          </span>
        `
        : highlighted
        ? html`
          <kbd class="${paletteKbdClass}">↵</kbd>
        `
        : nothing}
    </button>
  `;

const paletteSectionLabel = (
  item: CommandPaletteItem,
  drilled: ChatFolder | null,
): string =>
  drilled
    ? "Chats"
    : item.kind === "folder"
    ? "Folders"
    : item.kind === "action"
    ? "Actions"
    : item.archived
    ? "Archived"
    : "Chats";

const commandPaletteTemplate = () => {
  if (!commandPalette.open || !credentials || currentIsMobile) return nothing;
  const drilled = paletteDrilledFolder();
  const items = currentPaletteItems();
  const clampedIdx = clampPaletteIndex(
    commandPalette.highlightedIndex,
    items.length,
  );
  const highlightedItem = items[clampedIdx] ?? null;
  const enterLabel = highlightedItem?.kind === "folder"
    ? "drill in"
    : highlightedItem?.kind === "action"
    ? "run"
    : "open";

  return html`
    <div
      data-testid="command-palette"
      class="${paletteBackdropClass}"
      @click="${() => closeCommandPalette(true)}"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="${drilled
          ? `Search in ${drilled.name}`
          : "Search chats and folders"}"
        class="${paletteDialogClass}"
        @click="${(e: Event) => e.stopPropagation()}"
        @keydown="${handlePaletteKeydown}"
      >
        <div class="${paletteHeaderClass}">
          ${drilled
            ? html`
              <button
                type="button"
                data-testid="command-palette-folder-chip"
                title="Back to all folders and chats (Backspace)"
                class="${paletteFolderChipClass}"
                @click="${exitPaletteFolder}"
              >
                <span class="text-[#66625b] dark:text-[#9c968c] shrink-0">${arrowLeftSmallSvg}</span>
                <span class="text-[#55514a] dark:text-[#aba59b] shrink-0">${folderSvg}</span>
                <span class="truncate">${drilled.name}</span>
              </button>
            `
            : html`
              <span class="text-[#78736a] dark:text-[#8c867c] shrink-0">${searchSvg}</span>
            `}
          <input
            id="command-palette-input"
            data-testid="command-palette-input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            aria-activedescendant="${items.length > 0
              ? `command-palette-option-${clampedIdx}`
              : ""}"
            autocomplete="off"
            spellcheck="false"
            placeholder="${drilled
              ? `Search in ${drilled.name}…`
              : "Search chats and folders…"}"
            .value="${commandPalette.query}"
            @input="${(e: Event) => {
              if (!(e.target instanceof HTMLInputElement)) return;
              commandPalette = {
                ...commandPalette,
                query: e.target.value,
                highlightedIndex: 0,
              };
              rerenderChat();
            }}"
            class="${paletteInputClass}"
          />
          ${commandPalette.query
            ? html`
              <button
                type="button"
                aria-label="Clear search"
                class="w-6 h-6 rounded-full flex items-center justify-center text-[#78736a] dark:text-[#8c867c] hover:bg-[#ece8de] dark:hover:bg-[#252420] hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors shrink-0"
                @click="${() => {
                  commandPalette = {
                    ...commandPalette,
                    query: "",
                    highlightedIndex: 0,
                  };
                  rerenderChat();
                  focusPaletteInput();
                }}"
              >
                ${closeSmallSvg}
              </button>
            `
            : nothing}
          ${drilled
            ? html`
              <button
                type="button"
                data-testid="command-palette-open-sidebar"
                title="Open folder in sidebar (Shift+Enter)"
                class="${paletteSidebarBtnClass}"
                @click="${() => openFolderInSidebarFromPalette(drilled.id)}"
              >
                <span>Open folder</span>
              </button>
            `
            : nothing}
        </div>

        <div
          id="command-palette-list"
          data-testid="command-palette-list"
          role="listbox"
          class="max-h-[min(52vh,400px)] overflow-y-auto px-2 py-2 flex flex-col gap-0.5"
          style="${scrollbarStyle()}"
        >
          ${items.length === 0
            ? html`
              <div
                data-testid="command-palette-empty"
                class="py-10 px-4 text-center flex flex-col items-center gap-2"
              >
                <div class="text-sm font-medium text-[#55514a] dark:text-[#aba59b]">
                  ${drilled
                    ? commandPalette.query.trim()
                      ? `No matching chats in "${drilled.name}"`
                      : `No chats in "${drilled.name}" yet`
                    : "No matching chats or folders"}
                </div>
                ${drilled
                  ? html`
                    <div class="flex items-center gap-2 mt-1">
                      <button
                        type="button"
                        class="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#ece8de] hover:bg-[#e2ddd1] dark:bg-[#252420] dark:hover:bg-[#2f2e29] text-[#181715] dark:text-[#f3f1ea] transition-colors"
                        @click="${exitPaletteFolder}"
                      >
                        Back to all
                      </button>
                      <button
                        type="button"
                        class="px-3 py-1.5 rounded-lg text-xs font-medium text-[#55514a] dark:text-[#aba59b] hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors"
                        @click="${() => {
                          commandPalette = initialCommandPaletteState();
                          openEditFolderModal(drilled);
                        }}"
                      >
                        Edit folder
                      </button>
                    </div>
                  `
                  : nothing}
              </div>
            `
            : items.map((item, index) => {
              const section = paletteSectionLabel(item, drilled);
              const prevSection = index > 0
                ? paletteSectionLabel(items[index - 1], drilled)
                : null;
              const showSection = section !== prevSection;
              const isHighlighted = index === clampedIdx;
              const row = item.kind === "folder"
                ? paletteFolderRow(item, index, isHighlighted)
                : item.kind === "conversation"
                ? paletteConversationRow(item, index, isHighlighted, !drilled)
                : paletteActionRow(item, index, isHighlighted);
              return html`
                ${showSection
                  ? html`
                    <div class="${paletteSectionHeaderClass}">
                      <span>${section}</span>
                      ${drilled
                        ? html`
                          <span class="font-normal tabular-nums">${items
                              .length === 1
                            ? "1 chat"
                            : `${items.length} chats`}</span>
                        `
                        : nothing}
                    </div>
                  `
                  : nothing}
                ${row}
              `;
            })}
        </div>

        <div class="${paletteFooterClass}">
          <div class="flex items-center flex-wrap gap-x-3 gap-y-1">
            <span class="inline-flex items-center gap-1">
              <kbd class="${paletteKbdClass}">↑↓</kbd>
              <span>navigate</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="${paletteKbdClass}">↵</kbd>
              <span>${enterLabel}</span>
            </span>
            ${drilled
              ? html`
                <span class="inline-flex items-center gap-1">
                  <kbd class="${paletteKbdClass}">⌫</kbd>
                  <span>back</span>
                </span>
                <span class="inline-flex items-center gap-1">
                  <kbd class="${paletteKbdClass}">⇧↵</kbd>
                  <span>sidebar</span>
                </span>
              `
              : nothing}
          </div>
          <span class="inline-flex items-center gap-1 shrink-0">
            <kbd class="${paletteKbdClass}">Esc</kbd>
            <span>${drilled ? "back" : "close"}</span>
          </span>
        </div>
      </div>
    </div>
  `;
};

const chatActionMenuItemClass =
  "w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 text-[#181715] dark:text-[#f3f1ea] hover:bg-[#f2efe8] dark:hover:bg-[#262521] transition-colors";

const chatActionMenuDividerClass =
  "my-1 border-t border-[#ece8df] dark:border-[#2a2925]";

const chatActionMenuStyle = (x: number, y: number) => {
  const menuWidth = 208;
  const menuEstimatedHeight = 320;
  const vw = typeof globalThis.innerWidth === "number"
    ? globalThis.innerWidth
    : 1280;
  const vh = typeof globalThis.innerHeight === "number"
    ? globalThis.innerHeight
    : 800;
  const left = Math.max(8, Math.min(x - menuWidth, vw - menuWidth - 8));
  const clampedLeft = x < menuWidth + 16
    ? Math.max(8, Math.min(x, vw - menuWidth - 8))
    : left;
  const top = y + menuEstimatedHeight > vh - 12
    ? Math.max(8, y - menuEstimatedHeight)
    : Math.max(8, y);
  return `left:${clampedLeft}px;top:${top}px;width:${menuWidth}px`;
};

const chatActionMenuTemplate = () => {
  if (!chatActionMenu || !credentials) return nothing;
  const menu = chatActionMenu;
  const conv = conversations?.find((c) => c.id === menu.convId);
  if (!conv) return nothing;
  const displayName = resolveConversationDisplayName(
    conv,
    credentials.publicSignKey,
    nameCache,
  );
  const isCurrentlyArchived = isArchived(conv);
  const isCurrentlyPinned = !isCurrentlyArchived && isPinned(conv);
  const isCurrentlyMuted = isConversationMuted(conv.id);
  const unread = unreadStatusFor(conv);

  return html`
    <div
      class="fixed inset-0 z-40"
      data-testid="chat-actions-backdrop"
      @click="${closeChatActionMenu}"
      @contextmenu="${(e: Event) => {
        e.preventDefault();
        closeChatActionMenu();
      }}"
    ></div>
    <div
      role="menu"
      data-testid="chat-actions-menu"
      style="${chatActionMenuStyle(menu.x, menu.y)}"
      class="fixed z-50 max-h-[75vh] overflow-y-auto bg-white dark:bg-[#191815] border border-[#e5e1d6] dark:border-[#2e2d28] rounded-xl shadow-xl py-1"
      @click="${(e: Event) => e.stopPropagation()}"
    >
      ${!isCurrentlyArchived
        ? html`
          <button
            type="button"
            role="menuitem"
            data-testid="toggle-pin-button"
            aria-pressed="${isCurrentlyPinned ? "true" : "false"}"
            class="${chatActionMenuItemClass}"
            @click="${() => {
              closeChatActionMenu();
              if (isCurrentlyPinned) unpinConversation(conv.id);
              else pinConversation(conv.id);
            }}"
          >
            <span class="${isCurrentlyPinned
              ? "text-[#1d4ed8] dark:text-[#60a5fa]"
              : "text-[#625e56] dark:text-[#9e988e]"}">${isCurrentlyPinned
              ? unpinSvg
              : pinSvg}</span>
            <span>${isCurrentlyPinned ? "Unpin chat" : "Pin chat"}</span>
          </button>
        `
        : nothing}
      <button
        type="button"
        role="menuitem"
        data-testid="toggle-mute-button"
        aria-pressed="${isCurrentlyMuted ? "true" : "false"}"
        class="${chatActionMenuItemClass}"
        @click="${() => {
          closeChatActionMenu();
          toggleConversationMute(conv.id);
        }}"
      >
        <span class="${isCurrentlyMuted
          ? "text-[#1d4ed8] dark:text-[#60a5fa]"
          : "text-[#625e56] dark:text-[#9e988e]"}">${isCurrentlyMuted
          ? bellSlashSvg
          : bellSvg}</span>
        <span>${isCurrentlyMuted
          ? "Unmute notifications"
          : "Mute notifications"}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        data-testid="toggle-unread-button"
        class="${chatActionMenuItemClass}"
        @click="${() => {
          closeChatActionMenu();
          if (unread.isUnread) {
            markConversationAsRead(conv.id);
            if (credentials) {
              dismissConversationNotifications(credentials, conv.id).catch(
                () => {},
              );
            }
            if (openChatUnreadBanner?.conversationId === conv.id) {
              openChatUnreadBanner = null;
            }
            rerenderChat();
          } else {
            markConversationAsUnread(conv.id);
          }
        }}"
      >
        <span class="text-[#625e56] dark:text-[#9e988e]">${unread.isUnread
          ? markReadSvg
          : markUnreadSvg}</span>
        <span>${unread.isUnread ? "Mark as read" : "Mark as unread"}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        data-testid="rename-chat-button"
        class="${chatActionMenuItemClass}"
        @click="${() => {
          closeChatActionMenu();
          openRenameModal(conv.id, displayName);
        }}"
      >
        <span class="text-[#625e56] dark:text-[#9e988e]">${renameSvg}</span>
        <span>Rename chat</span>
      </button>
      ${!isCurrentlyArchived
        ? html`
          <div class="${chatActionMenuDividerClass}"></div>
          <div data-testid="chat-folders-menu-section">
            <div
              class="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#78736a] dark:text-[#8c867c]"
            >
              Folders
            </div>
            ${chatFolders.map((folder) => {
              const member = isConversationInFolder(folder, conv.id);
              return html`
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked="${member ? "true" : "false"}"
                  data-testid="menu-folder-toggle"
                  data-folder-id="${folder.id}"
                  class="${chatActionMenuItemClass}"
                  @click="${() => toggleConversationFolder(folder.id, conv.id)}"
                >
                  <span class="text-[#625e56] dark:text-[#9e988e] shrink-0">${folderSvg}</span>
                  <span class="truncate flex-1">${folder.name}</span>
                  ${member
                    ? html`
                      <span class="text-[#2563eb] dark:text-[#60a5fa] shrink-0">${checkSmallSvg}</span>
                    `
                    : nothing}
                </button>
              `;
            })}
            <button
              type="button"
              role="menuitem"
              data-testid="menu-new-folder-button"
              class="${chatActionMenuItemClass}"
              @click="${() => openCreateFolderModal([conv.id])}"
            >
              <span class="text-[#625e56] dark:text-[#9e988e]">${folderPlusSvg}</span>
              <span>New folder…</span>
            </button>
          </div>
        `
        : nothing}
      <div class="${chatActionMenuDividerClass}"></div>
      <button
        type="button"
        role="menuitem"
        data-testid="toggle-archive-button"
        class="${chatActionMenuItemClass}"
        @click="${() => {
          closeChatActionMenu();
          if (isCurrentlyArchived) unarchiveConversation(conv.id);
          else archiveConversationsWithUndo([conv.id]);
        }}"
      >
        <span class="text-[#625e56] dark:text-[#9e988e]">${isCurrentlyArchived
          ? unarchiveSvg
          : archiveSvg}</span>
        <span>${isCurrentlyArchived ? "Unarchive chat" : "Archive chat"}</span>
      </button>
    </div>
  `;
};

const folderModalTemplate = () => {
  if (!folderModal || !credentials) return nothing;
  const modal = folderModal;
  const myKey = credentials.publicSignKey;
  const filterQ = modal.filterQuery.trim().toLowerCase();
  const activeConvs = sortConversations(
    (conversations ?? []).filter((c) => !isArchived(c)),
  );
  const matchingConvs = filterQ
    ? activeConvs.filter((c) =>
      resolveConversationDisplayName(c, myKey, nameCache)
        .toLowerCase()
        .includes(filterQ)
    )
    : activeConvs;
  const normalizedName = normalizeFolderName(modal.name);
  const selectedCount = modal.selectedConvIds.size;

  return html`
    <div
      data-testid="folder-modal"
      class="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      @click="${closeFolderModal}"
    >
      <div
        class="anim-rise bg-white dark:bg-[#171614] border border-[#e7e4dc] dark:border-[#292824] rounded-2xl p-5 w-full max-w-sm max-h-[85vh] shadow-xl flex flex-col gap-4"
        @click="${(e: Event) => e.stopPropagation()}"
      >
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-base font-bold text-[#181715] dark:text-[#f3f1ea]">
            ${modal.mode === "create" ? "New Folder" : "Edit Folder"}
          </h3>
          <button
            type="button"
            class="w-7 h-7 rounded-full flex items-center justify-center text-[#78736a] hover:bg-black/6 dark:hover:bg-white/10 hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors"
            aria-label="Close folder modal"
            @click="${closeFolderModal}"
          >
            ✕
          </button>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="folder-name-input" class="${labelSmallStyle}">
            Folder name
          </label>
          <input
            id="folder-name-input"
            data-testid="folder-name-input"
            type="text"
            maxlength="${maxFolderNameLength}"
            class="${inputStyle + " w-full max-w-none"}"
            placeholder="e.g. Work, Agents, Friends"
            .value="${modal.name}"
            @input="${(e: Event) => {
              if (!folderModal || !(e.target instanceof HTMLInputElement)) {
                return;
              }
              folderModal = { ...folderModal, name: e.target.value };
              rerenderChat();
            }}"
            @keydown="${(e: KeyboardEvent) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitFolderModal();
              } else if (e.key === "Escape") {
                e.preventDefault();
                closeFolderModal();
              }
            }}"
          />
        </div>
        ${activeConvs.length > 0
          ? html`
            <div class="flex flex-col gap-2 min-h-0 flex-1">
              <div class="flex items-center justify-between">
                <span class="${labelSmallStyle}">
                  Chats (${selectedCount} selected)
                </span>
              </div>
              ${activeConvs.length > 6
                ? html`
                  <input
                    type="text"
                    placeholder="Filter chats..."
                    .value="${modal.filterQuery}"
                    @input="${(e: Event) => {
                      if (
                        !folderModal || !(e.target instanceof HTMLInputElement)
                      ) return;
                      folderModal = {
                        ...folderModal,
                        filterQuery: e.target.value,
                      };
                      rerenderChat();
                    }}"
                    class="w-full px-3 py-1.5 rounded-lg bg-[#efede6] dark:bg-[#1e1d1a] text-xs text-[#181715] dark:text-[#f3f1ea] placeholder-[#625e56] dark:placeholder-[#9e988e] focus:outline-none focus:ring-2 focus:ring-[#39587f]/30"
                  />
                `
                : nothing}
              <div
                class="overflow-y-auto max-h-56 divide-y divide-[#efede6] dark:divide-[#24231f] border border-[#e7e4dc] dark:border-[#262521] rounded-xl"
                style="${scrollbarStyle()}"
              >
                ${matchingConvs.map((conv) => {
                  const name = resolveConversationDisplayName(
                    conv,
                    myKey,
                    nameCache,
                  );
                  const other = conv.participants.find(
                    (p) => p.publicSignKey !== myKey,
                  );
                  const checked = modal.selectedConvIds.has(conv.id);
                  return html`
                    <button
                      type="button"
                      data-testid="folder-chat-option"
                      data-conversation-id="${conv.id}"
                      aria-pressed="${checked ? "true" : "false"}"
                      class="${`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors ${
                        checked
                          ? "bg-[#e6eefb]/70 dark:bg-[#1c293d]/70"
                          : "hover:bg-[#f6f4ee] dark:hover:bg-[#1e1d1a]"
                      }`}"
                      @click="${() => {
                        if (!folderModal) return;
                        const next = new Set(folderModal.selectedConvIds);
                        if (next.has(conv.id)) next.delete(conv.id);
                        else next.add(conv.id);
                        folderModal = { ...folderModal, selectedConvIds: next };
                        rerenderChat();
                      }}"
                    >
                      ${chatAvatar({
                        image: other?.avatar,
                        name,
                        baseColor: avatarColor(
                          other?.publicSignKey ?? "",
                          currentDark,
                        ),
                        size: 28,
                      })}
                      <span
                        class="text-xs font-medium text-[#181715] dark:text-[#f3f1ea] truncate flex-1"
                      >${name}</span>
                      <span
                        class="${`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? "bg-[#2563eb] border-[#2563eb] text-white dark:bg-[#60a5fa] dark:border-[#60a5fa] dark:text-[#0d1526]"
                            : "border-[#cbc6b9] dark:border-[#3c3a34]"
                        }`}"
                      >
                        ${checked ? selectionCheckSvg : nothing}
                      </span>
                    </button>
                  `;
                })}
              </div>
            </div>
          `
          : nothing}
        <div class="flex items-center justify-between gap-2 pt-1">
          ${modal.mode === "edit" && modal.folderId
            ? html`
              <button
                type="button"
                data-testid="delete-folder-button"
                class="${buttonClass("destructive", "sm")}"
                @click="${() => {
                  if (modal.folderId) deleteFolder(modal.folderId);
                }}"
              >
                Delete
              </button>
            `
            : html`<span></span>`}
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="${buttonClass("secondary", "sm")}"
              @click="${closeFolderModal}"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="save-folder-button"
              class="${buttonClass("default", "sm")}"
              ?disabled="${modal.saving || !normalizedName}"
              @click="${submitFolderModal}"
            >
              ${modal.mode === "create" ? "Create" : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
};

const selectionFolderPickerTemplate = () => {
  if (!selectionFolderPickerOpen || !isInSelectionMode()) return nothing;
  const selectedIds = selectedVisibleConversations().map((c) => c.id);
  return html`
    <div
      data-testid="selection-folder-modal"
      class="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      @click="${closeSelectionFolderPicker}"
    >
      <div
        class="anim-rise bg-white dark:bg-[#171614] border border-[#e7e4dc] dark:border-[#292824] rounded-2xl p-5 w-full max-w-xs shadow-xl flex flex-col gap-3"
        @click="${(e: Event) => e.stopPropagation()}"
      >
        <h3 class="text-base font-bold text-[#181715] dark:text-[#f3f1ea]">
          Add ${selectedIds.length === 1
            ? "chat"
            : `${selectedIds.length} chats`} to folder
        </h3>
        <div class="flex flex-col gap-1 max-h-60 overflow-y-auto">
          ${chatFolders.map((folder) =>
            html`
              <button
                type="button"
                data-testid="selection-folder-option"
                data-folder-id="${folder.id}"
                class="w-full px-3 py-2 rounded-xl text-left text-sm font-medium flex items-center gap-2.5 text-[#181715] dark:text-[#f3f1ea] hover:bg-[#f2efe8] dark:hover:bg-[#24231f] transition-colors"
                @click="${() => addSelectedChatsToFolder(folder.id)}"
              >
                <span class="text-[#625e56] dark:text-[#9e988e]">${folderSvg}</span>
                <span class="truncate flex-1">${folder.name}</span>
              </button>
            `
          )}
          <button
            type="button"
            data-testid="selection-new-folder-button"
            class="w-full px-3 py-2 rounded-xl text-left text-sm font-medium flex items-center gap-2.5 text-[#1d4ed8] dark:text-[#60a5fa] hover:bg-[#f2efe8] dark:hover:bg-[#24231f] transition-colors"
            @click="${() => {
              selectedChatIds.clear();
              openCreateFolderModal(selectedIds);
            }}"
          >
            ${folderPlusSvg}
            <span>New folder…</span>
          </button>
        </div>
        <button
          type="button"
          class="${buttonClass("secondary", "sm", "w-full")}"
          @click="${closeSelectionFolderPicker}"
        >
          Cancel
        </button>
      </div>
    </div>
  `;
};

const folderTabPillClass = (isActive: boolean) =>
  `inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
    isActive
      ? "bg-[#181715] text-[#faf9f5] dark:bg-[#f3f1ea] dark:text-[#181715]"
      : "bg-[#efede6] text-[#55514a] hover:bg-[#e5e1d6] dark:bg-[#1e1d1a] dark:text-[#aba59b] dark:hover:bg-[#282723]"
  }`;

const folderTabsBar = () => {
  if (showArchived) return nothing;
  const activeId = activeFolder()?.id ?? null;
  const totalUnread = unreadSummary().activeUnreadChats;
  return html`
    <div
      data-testid="folder-tabs-bar"
      class="px-3 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar flex-shrink-0"
    >
      <button
        type="button"
        data-testid="folder-tab-all"
        aria-pressed="${activeId === null ? "true" : "false"}"
        class="${folderTabPillClass(activeId === null)}"
        @click="${() => selectFolder(null)}"
      >
        <span>All</span>
        ${totalUnread > 0
          ? html`
            <span
              class="${`inline-flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 rounded-full text-[11px] font-bold leading-none tabular-nums ${
                activeId === null
                  ? "bg-[#faf9f5]/20 text-[#faf9f5] dark:bg-[#181715]/15 dark:text-[#181715]"
                  : "bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526]"
              }`}"
            >${formatUnreadBadgeLabel(totalUnread)}</span>
          `
          : nothing}
      </button>
      ${chatFolders.map((folder) => {
        const isActive = activeId === folder.id;
        const unreadInFolder = countUnreadInFolder(
          folder,
          conversations,
          isArchived,
          (c) => unreadStatusFor(c).isUnread,
        );
        return html`
          <div
            class="${`inline-flex items-center rounded-full shrink-0 transition-colors ${
              isActive
                ? "bg-[#181715] text-[#faf9f5] dark:bg-[#f3f1ea] dark:text-[#181715]"
                : "bg-[#efede6] text-[#55514a] hover:bg-[#e5e1d6] dark:bg-[#1e1d1a] dark:text-[#aba59b] dark:hover:bg-[#282723]"
            }`}"
            @contextmenu="${(e: MouseEvent) => {
              e.preventDefault();
              openEditFolderModal(folder);
            }}"
          >
            <button
              type="button"
              data-testid="folder-tab"
              data-folder-id="${folder.id}"
              aria-pressed="${isActive ? "true" : "false"}"
              class="inline-flex items-center gap-1.5 pl-3.5 pr-3 py-1.5 text-sm font-medium whitespace-nowrap"
              @click="${() => selectFolder(folder.id)}"
            >
              <span class="max-w-[120px] truncate">${folder.name}</span>
              ${unreadInFolder > 0
                ? html`
                  <span
                    data-testid="folder-unread-badge"
                    class="${`inline-flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 rounded-full text-[11px] font-bold leading-none tabular-nums ${
                      isActive
                        ? "bg-[#faf9f5]/20 text-[#faf9f5] dark:bg-[#181715]/15 dark:text-[#181715]"
                        : "bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526]"
                    }`}"
                  >${formatUnreadBadgeLabel(unreadInFolder)}</span>
                `
                : nothing}
            </button>
            ${isActive
              ? html`
                <button
                  type="button"
                  data-testid="edit-active-folder-button"
                  title="Edit folder"
                  aria-label="${`Edit folder ${folder.name}`}"
                  class="pr-2.5 pl-0.5 py-1.5 opacity-75 hover:opacity-100 transition-opacity inline-flex items-center"
                  @click="${(e: Event) => {
                    e.stopPropagation();
                    openEditFolderModal(folder);
                  }}"
                >
                  ${editSmallSvg}
                </button>
              `
              : nothing}
          </div>
        `;
      })}
      <button
        type="button"
        data-testid="new-folder-button"
        title="New folder"
        aria-label="New folder"
        class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 text-[#625e56] dark:text-[#9e988e] hover:bg-[#efede6] dark:hover:bg-[#1e1d1a] hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors"
        @click="${() => openCreateFolderModal()}"
      >
        ${plusSmallSvg}
        ${chatFolders.length === 0 ? html`<span>Folder</span>` : nothing}
      </button>
    </div>
  `;
};

const renameModalTemplate = () =>
  renameModalConvId
    ? html`
      <div
        class="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        @click="${closeRenameModal}"
      >
        <div
          class="anim-rise bg-white dark:bg-[#171614] border border-[#e7e4dc] dark:border-[#292824] rounded-2xl p-6 w-full max-w-sm shadow-xl flex flex-col gap-4"
          @click="${(e: Event) => e.stopPropagation()}"
        >
          <h3
            class="text-lg font-bold text-center text-[#181715] dark:text-[#f3f1ea]"
          >
            Rename Chat
          </h3>
          <input
            id="landing-rename-input"
            type="text"
            maxlength="100"
            class="${inputStyle + " w-full"}"
            placeholder="Chat name"
            .value="${renameModalInput}"
            @input="${(e: Event) => {
              renameModalInput = (e.target as HTMLInputElement).value;
              rerenderChat();
            }}"
            @keydown="${(e: KeyboardEvent) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitRenameModal();
              } else if (e.key === "Escape") {
                e.preventDefault();
                closeRenameModal();
              }
            }}"
          />
          <div class="flex gap-2 justify-end">
            <button
              type="button"
              class="${buttonClass("secondary", "default", "flex-1")}"
              @click="${closeRenameModal}"
            >
              Cancel
            </button>
            <button
              type="button"
              class="${buttonClass("default", "default", "flex-1")}"
              ?disabled="${!renameModalInput.trim()}"
              @click="${submitRenameModal}"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    `
    : nothing;

// --- Sub-templates ---

const isMobileOrTouch = () => currentIsMobile || isTouchOnlyDevice();

const blurActiveInputOnMobile = () => {
  if (isMobileOrTouch()) blurActiveInput();
};

const setView_ = (v: View) => {
  destroyInitialChatCloseWatcher();
  blurActiveInputOnMobile();
  selectedChatIds.clear();
  if (v === "chats" && showArchived) {
    showArchived = false;
    syncPreviewTargets();
  }
  view = v;
  if (v === "identity") {
    if (!yourKeyBalanceData) fetchBalance();
    refreshPushStatus();
  }
  if (v === "chats" && selectedConversation) {
    acknowledgeActiveConversation(true);
  }
  syncUrlFromState();
  rerenderChat();
};

const scrollActiveChatToBottom = () => {
  document.querySelectorAll("alice-connected-chat").forEach((el) => {
    if (el instanceof ConnectedChat) el.scrollToBottom();
  });
};

const selectConversation = (id: string) => {
  destroyInitialChatCloseWatcher();
  blurActiveInputOnMobile();
  const wasMobileListVisible = currentIsMobile &&
    (!selectedConversation || mobileSwipeBack.isClosing());
  mobileSwipeBack.cancelTransitions();
  mobileSwipeBackState.skipUrlSync = false;
  const prevConv = conversations?.find((c) => c.id === id);
  const prevStatus = prevConv
    ? computeConversationUnread({
      conversationId: id,
      preview: conversationPreviews[id],
      selfPublicSignKey: credentials?.publicSignKey ?? "",
      state: unreadState,
      isActivelyViewing: false,
    })
    : null;
  openChatUnreadBanner = prevStatus && prevStatus.count > 0
    ? { conversationId: id, readAtBeforeOpen: prevStatus.effectiveReadAt }
    : null;
  setSelectedConversation(id);
  const nextUrl = buildChatUrl({
    basePath: chatPath,
    currentSearch: globalThis.location.search,
    view: "chats",
    conversationId: id,
    showArchived,
  });
  const currentUrl =
    `${globalThis.location.pathname}${globalThis.location.search}`;
  if (
    currentUrl !== nextUrl || !hasChatListBackState(globalThis.history.state)
  ) {
    globalThis.history.pushState(chatConversationHistoryState, "", nextUrl);
  }
  acknowledgeActiveConversation(true);
  rerenderChat();
  if (wasMobileListVisible) {
    mobileSwipeBack.animateOpen();
  } else if (currentIsMobile) {
    mobileSwipeBack.settleOpen();
  }
  scrollActiveChatToBottom();
};

const goHome = () => navigate(homePath);

const toggleDark = () => {
  const dark = !currentDark;
  const root = document.documentElement;
  if (dark) root.classList.add("dark");
  else root.classList.remove("dark");
  localStorage.setItem("theme", dark ? "dark" : "light");
  setDarkModeOverride(dark ? "dark" : "light");
};

const scrollbarStyle = () =>
  `scrollbar-color:${currentDark ? "#292824 #141412" : "#d6d2c7 #faf9f5"}`;

const visibleConversations = (sq?: string) => {
  if (!conversations) return [];
  const query = sq?.trim().toLowerCase();
  const myKey = credentials?.publicSignKey ?? "";
  const filtered = query
    ? conversations.filter((conv) =>
      resolveConversationDisplayName(conv, myKey, nameCache)
        .toLowerCase()
        .includes(query)
    )
    : conversations;
  const scoped = filtered.filter((conv) =>
    showArchived ? isArchived(conv) : !isArchived(conv)
  );
  if (showArchived) return scoped;
  const folder = activeFolder();
  if (folder) {
    return sortConversations(filterConversationsByFolder(scoped, folder));
  }
  if (query) return sortConversations(scoped);
  return sortConversations(filterUnfolderedConversations(scoped, chatFolders));
};

const syncPreviewTargets = () => {
  if (!previewsManager || !conversations) return;
  const visible = visibleConversations(searchQuery);
  const seen = new Set(visible.map((c) => c.id));
  const rest = conversations.filter((c) => !seen.has(c.id));
  previewsManager.setConversations([...visible, ...rest]);
};

// --- Conversation list item ---

const selectionCheckSvg = html`
  <svg
    class="w-3 h-3"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="3"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M5 13l4 4L19 7"
    />
  </svg>
`;

const selectionCloseSvg = html`
  <svg
    class="w-5 h-5"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    aria-hidden="true"
  >
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      d="M6 18L18 6M6 6l12 12"
    />
  </svg>
`;

const selectionBarClass =
  "px-3 py-2.5 bg-[#f2efe8] dark:bg-[#1b1a17] border-b border-[#e5e1d6] dark:border-[#292824] flex items-center justify-between gap-2 flex-shrink-0";

const selectionBarActionBtnClass =
  "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-[#181715] dark:text-[#f3f1ea] hover:bg-black/6 dark:hover:bg-white/10 active:scale-95 transition-all";

const selectionBarIconBtnClass =
  "p-2 rounded-full text-[#181715] dark:text-[#f3f1ea] hover:bg-black/6 dark:hover:bg-white/10 active:scale-95 transition-all";

const chatSelectionHeader = () => {
  const selected = selectedVisibleConversations();
  const count = selected.length;
  const allUnread = count > 0 &&
    selected.every((c) => unreadStatusFor(c).isUnread);
  const allPinned = count > 0 && selected.every(isPinned);
  const allMuted = count > 0 &&
    selected.every((c) => isConversationMuted(c.id));
  return html`
    <div data-testid="chat-selection-bar" class="${selectionBarClass}">
      <div class="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          data-testid="selection-cancel-button"
          aria-label="Cancel selection"
          title="Cancel selection"
          class="${selectionBarIconBtnClass}"
          @click="${clearChatSelection}"
        >
          ${selectionCloseSvg}
        </button>
        <span
          data-testid="selection-count"
          class="text-sm font-semibold tabular-nums text-[#181715] dark:text-[#f3f1ea]"
        >${count}</span>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        ${!showArchived
          ? html`
            <button
              type="button"
              data-testid="selection-folder-button"
              aria-label="Add to folder"
              title="Add to folder"
              class="${selectionBarIconBtnClass}"
              @click="${() => {
                selectionFolderPickerOpen = true;
                rerenderChat();
              }}"
            >
              ${folderSvg}
            </button>
            <button
              type="button"
              data-testid="selection-pin-button"
              aria-label="${allPinned ? "Unpin chats" : "Pin chats"}"
              title="${allPinned ? "Unpin" : "Pin"}"
              class="${selectionBarIconBtnClass}"
              @click="${togglePinForSelectedChats}"
            >
              ${allPinned ? unpinSvg : pinSvg}
            </button>
          `
          : nothing}
        <button
          type="button"
          data-testid="selection-mute-button"
          aria-label="${allMuted
            ? "Unmute notifications"
            : "Mute notifications"}"
          title="${allMuted ? "Unmute" : "Mute"}"
          class="${selectionBarIconBtnClass}"
          @click="${toggleMuteForSelectedChats}"
        >
          ${allMuted ? bellSvg : bellSlashSvg}
        </button>
        <button
          type="button"
          data-testid="selection-toggle-unread-button"
          aria-label="${allUnread ? "Mark as read" : "Mark as unread"}"
          title="${allUnread ? "Mark as read" : "Mark as unread"}"
          class="${selectionBarActionBtnClass}"
          @click="${toggleUnreadForSelectedChats}"
        >
          ${allUnread ? markReadSvg : markUnreadSvg}
          <span>${allUnread ? "Read" : "Unread"}</span>
        </button>
        <button
          type="button"
          data-testid="selection-archive-button"
          aria-label="${showArchived ? "Unarchive chats" : "Archive chats"}"
          title="${showArchived ? "Unarchive" : "Archive"}"
          class="${selectionBarActionBtnClass}"
          @click="${toggleArchiveForSelectedChats}"
        >
          ${showArchived ? unarchiveSvg : archiveSvg}
          <span>${showArchived ? "Unarchive" : "Archive"}</span>
        </button>
      </div>
    </div>
  `;
};

const conversationRowButtonClass = (
  isSelected: boolean,
  isMultiSelected: boolean,
  isSearchHighlighted: boolean,
) =>
  `relative overflow-hidden w-full min-w-0 text-left px-3 py-3 flex items-center gap-3.5 rounded-xl transition-colors ${
    isMultiSelected
      ? "bg-[#e6eefb] dark:bg-[#1c293d]"
      : isSelected
      ? "bg-[#ebe7dc] dark:bg-[#24231f]"
      : "bg-[#faf9f5] hover:bg-[#f0ede4] dark:bg-[#141412] dark:hover:bg-[#1c1b18]"
  }${
    isSearchHighlighted
      ? " ring-2 ring-[#2563eb]/50 dark:ring-[#60a5fa]/50"
      : ""
  }`;

const conversationRowTitleClass = (isSelected: boolean) =>
  `${
    isSelected ? "font-semibold" : "font-medium"
  } text-[#181715] dark:text-[#f3f1ea] text-[16px] leading-[1.35] truncate min-w-0`;

const conversationRowPreviewClass =
  "block truncate font-normal text-[#55514a] dark:text-[#aba59b]";

const conversationRowEmptyPreviewClass =
  "block truncate italic text-[#625e56] dark:text-[#9e988e]";

const conversationRowTimeClass = (hideOnHover: boolean, forceHidden = false) =>
  `text-xs shrink-0 tabular-nums font-normal text-[#625e56] dark:text-[#9e988e]${
    forceHidden
      ? " opacity-0"
      : hideOnHover
      ? " group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity"
      : ""
  }`;

const conversationRowActionsBgClass = (isSelected: boolean) =>
  isSelected
    ? "bg-[#ebe7dc] dark:bg-[#24231f]"
    : "bg-[#f0ede4] dark:bg-[#1c1b18]";

const conversationMetaIconClass =
  "inline-flex items-center text-[#625e56] dark:text-[#9e988e]";

const pinnedSectionDividerClass =
  "mx-4 my-1 border-t border-[#e5e1d6] dark:border-[#24231f]";

const conversationListItem = (conv: Conversation, index: number) => {
  if (!credentials) {
    return html`
    `;
  }
  const otherParticipant = conv.participants.find(
    (p) => p.publicSignKey !== credentials!.publicSignKey,
  );
  const otherKey = otherParticipant?.publicSignKey ?? "";
  const displayName = resolveConversationDisplayName(
    conv,
    credentials.publicSignKey,
    nameCache,
  );
  const isSelected = selectedConversation === conv.id;
  const isMultiSelected = selectedChatIds.has(conv.id);
  const inSelection = isInSelectionMode();
  const isSearchHighlighted = !currentIsMobile && searchInputFocused &&
    index === searchHighlightIndex;
  const isCurrentlyArchived = isArchived(conv);
  const isCurrentlyPinned = !isCurrentlyArchived && isPinned(conv);
  const isGroupChat = conv.participants.length > 2;
  const preview = conversationPreviews[conv.id];
  const unread = unreadStatusFor(conv);
  const unreadLabel = formatUnreadBadgeLabel(unread.count, unread.overflow);
  const typingNames = activeTypingNamesForConversation(
    typingByConversation[conv.id],
    preview,
  );
  const typingLabel = formatConversationTypingLabel(typingNames, isGroupChat);
  const previewLine = preview
    ? formatConversationPreviewLine({
      preview,
      selfPublicSignKey: credentials.publicSignKey,
      participants: conv.participants,
      nameCache,
    })
    : null;
  const timeLabel = preview?.empty
    ? ""
    : formatConversationTime(preview?.timestamp || conv.updatedAt);

  const isCurrentlyMuted = isConversationMuted(conv.id);
  const isMenuOpen = chatActionMenu?.convId === conv.id;
  const showDesktopHoverActions = !currentIsMobile && !inSelection;
  const hideOnDesktopHoverClass = isMenuOpen
    ? " opacity-0"
    : showDesktopHoverActions
    ? " group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity"
    : "";

  return html`
    <li
      data-conversation-id="${conv.id}"
      data-unread="${unread.isUnread ? "true" : "false"}"
      data-pinned="${isCurrentlyPinned ? "true" : "false"}"
      data-muted="${isCurrentlyMuted ? "true" : "false"}"
      data-selected="${isMultiSelected ? "true" : "false"}"
      class="relative group overflow-hidden min-w-0 w-full px-2 py-0.5"
    >
      <div
        class="swipe-row-wrapper relative overflow-hidden rounded-xl w-full min-w-0"
        @touchstart="${(e: TouchEvent) => rowSwipe.onTouchStart(e, conv.id)}"
        @touchmove="${(e: TouchEvent) => rowSwipe.onTouchMove(e, conv.id)}"
        @touchend="${(e: TouchEvent) => rowSwipe.onTouchEnd(e, conv.id)}"
        @touchcancel="${(e: TouchEvent) => rowSwipe.onTouchCancel(e, conv.id)}"
        @contextmenu="${(e: MouseEvent) => {
          if (isMobileOrTouch()) {
            e.preventDefault();
            return;
          }
          if (!inSelection) {
            e.preventDefault();
            openChatActionMenuAt(conv.id, e.clientX, e.clientY);
          }
        }}"
      >
        ${!isCurrentlyArchived
          ? html`
            <div
              data-swipe-tray="right"
              data-active="false"
              data-armed="false"
              aria-hidden="true"
              class="swipe-row-tray flex items-center justify-start pl-4 rounded-xl"
            >
              <div
                data-swipe-badge
                class="swipe-row-badge flex flex-col items-center justify-center gap-0.5 w-11"
              >
                ${swipePinSvg}
                <span class="text-[11px] font-semibold tracking-tight leading-none"
                >${isCurrentlyPinned ? "Unpin" : "Pin"}</span>
              </div>
            </div>
          `
          : nothing}

        <div
          data-swipe-tray="left"
          data-active="false"
          data-armed="false"
          aria-hidden="true"
          class="swipe-row-tray flex items-center justify-end pr-4 rounded-xl"
        >
          <div
            data-swipe-badge
            class="swipe-row-badge flex flex-col items-center justify-center gap-0.5 w-14"
          >
            ${isCurrentlyArchived ? swipeUnarchiveSvg : swipeArchiveSvg}
            <span class="text-[11px] font-semibold tracking-tight leading-none"
            >${isCurrentlyArchived ? "Unarchive" : "Archive"}</span>
          </div>
        </div>

        <div
          data-swipe-card
          data-swipe-state="idle"
          class="swipe-row-card w-full min-w-0 rounded-xl"
        >
          <button
            type="button"
            class="${conversationRowButtonClass(
              isSelected,
              isMultiSelected,
              isSearchHighlighted,
            )}"
            @click="${() => {
              if (rowSwipe.shouldSuppressClick()) return;
              if (isInSelectionMode()) {
                toggleChatSelection(conv.id);
                return;
              }
              selectConversation(conv.id);
            }}"
          >
            <span class="relative shrink-0 inline-flex">
              ${chatAvatar({
                image: otherParticipant?.avatar,
                name: displayName,
                baseColor: avatarColor(otherKey, currentDark),
                size: 48,
              })}
              ${isMultiSelected
                ? html`
                  <span
                    data-testid="conversation-selected-check"
                    aria-hidden="true"
                    class="anim-pop-in absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526] ring-2 ring-[#e6eefb] dark:ring-[#1c293d] inline-flex items-center justify-center"
                  >${selectionCheckSvg}</span>
                `
                : nothing}
            </span>
            <div class="flex-grow overflow-hidden min-w-0">
              <div class="flex items-baseline justify-between gap-2">
                <div
                  data-testid="conversation-title"
                  class="${conversationRowTitleClass(isSelected)}"
                >
                  ${displayName}
                </div>
                ${timeLabel
                  ? html`
                    <span
                      data-testid="conversation-time"
                      class="${conversationRowTimeClass(
                        showDesktopHoverActions,
                        isMenuOpen,
                      )}"
                    >${timeLabel}</span>
                  `
                  : nothing}
              </div>
              <div class="mt-0.5 flex items-center justify-between gap-2 min-h-[1.375rem]">
                <div class="text-sm truncate leading-[1.35] min-w-0 flex-1">
                  ${typingLabel
                    ? html`
                      <span
                        data-testid="conversation-typing-indicator"
                        class="inline-flex items-center gap-1.5 font-medium text-[#1d4ed8] dark:text-[#60a5fa] max-w-full"
                      >
                        <span class="typing-dots-inline" aria-hidden="true">
                          <span></span><span></span><span></span>
                        </span>
                        <span class="truncate">${typingLabel}</span>
                      </span>
                    `
                    : previewLine
                    ? html`
                      <span
                        data-testid="conversation-last-message"
                        class="${conversationRowPreviewClass}"
                      >${previewLine}</span>
                    `
                    : preview?.empty
                    ? html`
                      <span class="${conversationRowEmptyPreviewClass}"
                      >No messages yet</span>
                    `
                    : nothing}
                </div>
                ${isCurrentlyPinned || isCurrentlyMuted || unread.isUnread
                  ? html`
                    <span
                      class="${`inline-flex items-center gap-1.5 shrink-0${hideOnDesktopHoverClass}`}"
                    >
                      ${isCurrentlyMuted
                        ? html`
                          <span
                            data-testid="conversation-muted-indicator"
                            aria-label="Muted"
                            title="Notifications muted"
                            class="${conversationMetaIconClass}"
                          >${mutedIndicatorSvg}</span>
                        `
                        : nothing}
                      ${isCurrentlyPinned
                        ? html`
                          <span
                            data-testid="conversation-pin-indicator"
                            aria-label="Pinned"
                            title="Pinned"
                            class="${conversationMetaIconClass}"
                          >${pinnedIndicatorSvg}</span>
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
                              class="inline-flex items-center justify-center min-w-[1.375rem] h-[1.375rem] px-1.5 rounded-full bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526] text-xs font-bold leading-none tabular-nums shadow-2xs shrink-0"
                            >${unreadLabel}</span>
                          `
                          : html`
                            <span
                              data-testid="conversation-unread-badge"
                              data-unread-dot
                              aria-label="Unread"
                              class="w-3 h-3 rounded-full bg-[#2563eb] dark:bg-[#60a5fa] shrink-0"
                            ></span>
                          `
                        : nothing}
                    </span>
                  `
                  : nothing}
              </div>
            </div>
          </button>
          ${showDesktopHoverActions
            ? html`
              <button
                type="button"
                data-testid="chat-actions-menu-button"
                aria-haspopup="menu"
                aria-expanded="${isMenuOpen ? "true" : "false"}"
                title="Chat actions"
                aria-label="Chat actions"
                class="${`absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg transition-opacity text-[#55514a] dark:text-[#aba59b] hover:bg-black/8 dark:hover:bg-white/12 hover:text-[#181715] dark:hover:text-[#f3f1ea] ${
                  conversationRowActionsBgClass(isSelected)
                } ${
                  isMenuOpen
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto"
                }`}"
                @click="${(e: MouseEvent) => {
                  e.stopPropagation();
                  if (isMenuOpen) {
                    closeChatActionMenu();
                    return;
                  }
                  const target = e.currentTarget;
                  if (target instanceof HTMLElement) {
                    const rect = target.getBoundingClientRect();
                    openChatActionMenuAt(conv.id, rect.right, rect.bottom + 4);
                  }
                }}"
              >
                ${moreHorizontalSvg}
              </button>
            `
            : nothing}
        </div>
      </div>
    </li>
  `;
};

// --- Empty chats ---

const emptyStateLinkClass =
  "text-xs font-medium text-[#57534e] dark:text-[#a8a298] hover:text-[#181715] dark:hover:text-[#f3f1ea] underline underline-offset-4 decoration-[#d2cec3] dark:decoration-[#3a3832] transition-colors cursor-pointer";

const starterAgentRowClass =
  "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/90 dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#262521] hover:border-[#cfc9bc] dark:hover:border-[#3c3a34] hover:bg-[#faf8f3] dark:hover:bg-[#1c1b18] transition-colors text-left cursor-pointer disabled:opacity-60";

let startingAgentAlias: string | null = null;

const shareFriendInviteLink = () => {
  if (!credentials) return;
  const shareFn = typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ? (data: { title: string; text: string; url: string }) =>
      navigator.share(data)
    : undefined;
  chatWithMeLink(credentials.publicSignKey)
    .then((link) =>
      shareOrCopyInviteLink(link, { shareFn, copyFn: copyToClipboard })
    )
    .then((result) => {
      if (result === "copied") {
        showToast("Invite link copied — send it to a friend!", "success");
      } else if (result === "failed") {
        showToast("Failed to copy invite link", "error");
      }
    })
    .catch(() => showToast("Failed to create invite link", "error"));
};

const openStarterAgentChat = (alias: string, onDone?: () => void) => {
  if (!credentials || startingAgentAlias) return;
  const creds = credentials;
  startingAgentAlias = alias;
  rerenderChat();
  resolveHandle(alias)
    .then((res) => {
      const resolvedKey = "publicSignKey" in res ? res.publicSignKey : alias;
      const existing = (conversations ?? []).find(
        isMatch(creds.publicSignKey, resolvedKey),
      );
      if (existing) {
        selectConversation(existing.id);
        onDone?.();
        return;
      }
      return startConversation(creds, alias).then((id) => {
        if (id) onDone?.();
      });
    })
    .catch((error) => {
      console.error("Failed to open starter agent chat:", error);
      showToast("Failed to start conversation", "error");
    })
    .finally(() => {
      startingAgentAlias = null;
      rerenderChat();
    });
};

const starterAgentAvatarImgClass =
  "w-8 h-8 rounded-full object-cover shrink-0 bg-white dark:bg-[#1e1d1a] ring-1 ring-black/5 dark:ring-white/10";
const starterAgentAvatarFallbackClass =
  "w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0";

const starterAgentAvatars = new Map<string, string>();
const failedStarterAvatarUrls = new Set<string>();
let starterAvatarsPromise: Promise<void> | null = null;

const loadStarterAgentAvatars = () => {
  if (starterAvatarsPromise) return;
  starterAvatarsPromise = fetchStarterAgentAvatars(starterAgents, {
    resolveHandle,
    getProfile,
  }).then((avatars) => {
    avatars.forEach((url, alias) => starterAgentAvatars.set(alias, url));
    if (avatars.size > 0) rerenderChat();
  });
};

const handleStarterAvatarError = (url: string) => () => {
  failedStarterAvatarUrls.add(url);
  rerenderChat();
};

const starterAgentAvatar = (agent: StarterAgent) => {
  const avatarUrl = resolveStarterAgentAvatar(
    agent,
    starterAgentAvatars,
    failedStarterAvatarUrls,
  );
  return avatarUrl
    ? html`
      <img
        src="${avatarUrl}"
        alt="${agent.name}"
        class="${starterAgentAvatarImgClass}"
        @error="${handleStarterAvatarError(avatarUrl)}"
      />
    `
    : html`
      <span class="${starterAgentAvatarFallbackClass} ${agent.avatarBg}"
      >${agent.initials}</span>
    `;
};

const starterAgentRow = (onDone?: () => void) => (agent: StarterAgent) => {
  loadStarterAgentAvatars();
  return html`
    <button
      type="button"
      class="${starterAgentRowClass}"
      ?disabled="${startingAgentAlias !== null}"
      @click="${() => openStarterAgentChat(agent.alias, onDone)}"
    >
      ${starterAgentAvatar(agent)}
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-1.5">
          <span
            class="text-xs font-semibold text-[#181715] dark:text-[#f3f1ea] truncate"
          >${agent.name}</span>
          <span class="text-[11px] font-mono text-[#78736a] dark:text-[#8c867c]"
          >@${agent.alias}</span>
        </span>
        <span
          class="block text-[11px] text-[#66625b] dark:text-[#9c968c] truncate"
        >${startingAgentAlias === agent.alias
          ? "Starting encrypted chat..."
          : agent.tagline}</span>
      </span>
      <span
        class="text-xs text-[#78736a] dark:text-[#8c867c] shrink-0"
        aria-hidden="true"
      >&rarr;</span>
    </button>
  `;
};

const starterAgentsSection = (onDone?: () => void) =>
  html`
    <div class="w-full max-w-sm mt-5">
      <div
        class="text-[11px] font-medium uppercase tracking-wider text-[#78736a] dark:text-[#8c867c] mb-2 text-left px-1"
      >
        Try a live agent
      </div>
      <div class="flex flex-col gap-2">
        ${starterAgents.map(starterAgentRow(onDone))}
      </div>
    </div>
  `;

const emptyChatsView = (
  sq?: string,
  onNewChat?: () => void,
  forFolder: ChatFolder | null = null,
) => {
  const isEmpty = !sq?.trim();
  if (forFolder) {
    return html`
      <div
        class="anim-rise"
        style="display:flex;flex-direction:column;flex-grow:1;align-items:center;justify-content:center;padding:24px;gap:12px"
      >
        <div
          class="w-11 h-11 rounded-2xl bg-[#efede6] dark:bg-[#1e1d1a] text-[#625e56] dark:text-[#9e988e] flex items-center justify-center"
        >
          ${folderSvg}
        </div>
        <div class="text-sm text-[#625e56] dark:text-[#9e988e] text-center">
          ${isEmpty
            ? `No chats in "${forFolder.name}" yet`
            : `No matching chats in "${forFolder.name}"`}
        </div>
        <div class="flex flex-wrap items-center justify-center gap-2">
          ${isEmpty
            ? html`
              <button
                type="button"
                data-testid="empty-folder-add-chats"
                class="${buttonClass("default", "sm")}"
                @click="${() => openEditFolderModal(forFolder)}"
              >
                Add chats
              </button>
            `
            : nothing}
          <button
            type="button"
            class="${buttonClass("secondary", "sm")}"
            @click="${() => selectFolder(null)}"
          >
            ${isEmpty ? "All chats" : "Search all chats"}
          </button>
        </div>
      </div>
    `;
  }
  return html`
    <div
      class="anim-rise"
      style="display:flex;flex-direction:column;flex-grow:1;align-items:center;justify-content:center;padding:24px"
    >
      ${isEmpty
        ? html`
          <img
            src="/icon.png"
            alt="Alice&Bot"
            class="block dark:hidden w-14 h-14 mb-3 anim-float opacity-95 object-contain"
          />
          <img
            src="/icon-dark.png"
            alt="Alice&Bot"
            class="hidden dark:block w-14 h-14 mb-3 anim-float opacity-95 object-contain"
          />
          <p class="text-sm text-[#78736a] dark:text-[#8c867c] mb-4 text-center">
            Try talking to a live agent or invite a friend
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2">
            ${credentials
              ? html`
                <button
                  type="button"
                  data-testid="empty-new-room-button"
                  class="${buttonClass("default", "default", "px-5")}"
                  ?disabled="${roomInviteState.newRoomInFlight}"
                  @click="${() => createNewRoom()}"
                >
                  + New Room
                </button>
              `
              : nothing}
            <button
              type="button"
              class="${buttonClass(
                credentials ? "secondary" : "default",
                "default",
                "px-4",
              )}"
              @click="${onNewChat}"
            >
              + New Chat
            </button>
            ${credentials
              ? html`
                <button
                  type="button"
                  class="${buttonClass("secondary", "default", "px-4")}"
                  @click="${shareFriendInviteLink}"
                >
                  Invite a friend
                </button>
              `
              : nothing}
          </div>
          ${credentials ? starterAgentsSection() : nothing}
          <div
            data-testid="empty-chats-builder-links"
            class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2"
          >
            <a href="${mcpGuidePath}" class="${emptyStateLinkClass}">
              Connect an agent (MCP)
            </a>
            <a href="${widgetPath}" class="${emptyStateLinkClass}">
              Website chat widget
            </a>
            <a href="${docsPath}" class="${emptyStateLinkClass}">
              Node.js SDK &amp; Docs
            </a>
          </div>
        `
        : html`
          <div class="text-sm text-[#78736a] dark:text-[#8c867c]">
            No matching chats
          </div>
        `}
    </div>
  `;
};

// --- Open chats ---

type OpenChatsEntry =
  | { kind: "conv"; conv: Conversation; index: number }
  | { kind: "divider" };

const openChatsEntries = (
  displayList: Conversation[],
  pinnedCount: number,
  showPinnedDivider: boolean,
): OpenChatsEntry[] =>
  displayList.flatMap((conv, index): OpenChatsEntry[] =>
    showPinnedDivider && index === pinnedCount - 1
      ? [{ kind: "conv", conv, index }, { kind: "divider" }]
      : [{ kind: "conv", conv, index }]
  );

const openChatsEntryKey = (entry: OpenChatsEntry) =>
  entry.kind === "divider" ? "__pinned_divider__" : entry.conv.id;

const renderOpenChatsEntry = (entry: OpenChatsEntry) =>
  entry.kind === "divider"
    ? html`
      <li
        role="separator"
        data-testid="pinned-chats-divider"
        aria-hidden="true"
        class="${pinnedSectionDividerClass}"
      ></li>
    `
    : conversationListItem(entry.conv, entry.index);

const visibleSidebarFolders = (sq?: string): ChatFolder[] => {
  if (showArchived || activeFolder()) return [];
  return sq?.trim() ? filterFoldersByQuery(chatFolders, sq) : chatFolders;
};

const folderListRowButtonClass = (isSearchHighlighted: boolean) =>
  `w-full min-w-0 text-left px-3 py-3 flex items-center gap-3.5 rounded-xl transition-colors bg-[#faf9f5] hover:bg-[#f0ede4] dark:bg-[#141412] dark:hover:bg-[#1c1b18]${
    isSearchHighlighted
      ? " ring-2 ring-[#2563eb]/50 dark:ring-[#60a5fa]/50"
      : ""
  }`;

const folderListItem = (folder: ChatFolder, index: number) => {
  const activeConvs = (conversations ?? []).filter((c) => !isArchived(c));
  const convIdSet = new Set(folder.conversationIds);
  const chatCount = activeConvs.filter((c) => convIdSet.has(c.id)).length;
  const unreadInFolder = countUnreadInFolder(
    folder,
    conversations,
    isArchived,
    (c) => unreadStatusFor(c).isUnread,
  );
  const hasUnread = unreadInFolder > 0;
  const isSearchHighlighted = !currentIsMobile && searchInputFocused &&
    index === searchHighlightIndex;
  const countLabel = chatCount === 0
    ? "No chats"
    : chatCount === 1
    ? "1 chat"
    : `${chatCount} chats`;

  return html`
    <li
      data-testid="folder-list-item"
      data-folder-id="${folder.id}"
      data-unread="${hasUnread ? "true" : "false"}"
      class="min-w-0 w-full px-2 py-0.5"
    >
      <button
        type="button"
        class="${folderListRowButtonClass(isSearchHighlighted)}"
        @click="${() => {
          searchQuery = "";
          selectFolder(folder.id);
        }}"
        @contextmenu="${(e: MouseEvent) => {
          if (isMobileOrTouch()) return;
          e.preventDefault();
          openEditFolderModal(folder);
        }}"
      >
        <span
          class="w-12 h-12 rounded-full bg-[#efede6] dark:bg-[#22211d] text-[#55514a] dark:text-[#aba59b] flex items-center justify-center shrink-0"
        >
          ${folderRowSvg}
        </span>
        <div class="flex-grow overflow-hidden min-w-0">
          <div
            data-testid="folder-row-name"
            class="font-medium text-[#181715] dark:text-[#f3f1ea] text-[16px] leading-[1.35] truncate min-w-0"
          >
            ${folder.name}
          </div>
          <div
            class="text-sm leading-[1.35] text-[#55514a] dark:text-[#aba59b] truncate mt-0.5">
            ${countLabel}
          </div>
        </div>
        <span class="inline-flex items-center gap-2 shrink-0">
          ${hasUnread
            ? html`
              <span
                data-testid="folder-row-unread-dot"
                aria-label="${unreadInFolder === 1
                  ? "1 unread chat"
                  : `${unreadInFolder} unread chats`}"
                class="w-2.5 h-2.5 rounded-full bg-[#2563eb] dark:bg-[#60a5fa] shrink-0"
              ></span>
            `
            : nothing}
          <span class="text-[#8c867c] dark:text-[#6e6a62]">
            ${chevronRightSvg}
          </span>
        </span>
      </button>
    </li>
  `;
};

const allViewFoldersSection = (
  folders: readonly ChatFolder[],
  hasConversationsBelow: boolean,
) =>
  html`
    <ul
      data-testid="all-view-folders-list"
      class="flex flex-col min-w-0 w-full"
    >
      ${folders.map((folder, index) => folderListItem(folder, index))}
    </ul>
    ${hasConversationsBelow
      ? html`
        <div
          role="separator"
          aria-hidden="true"
          class="${pinnedSectionDividerClass}"
        ></div>
      `
      : nothing}
  `;

const openChats = (sq?: string, onNewChat?: () => void) => {
  if (conversations === null) {
    return html`
      <div
        style="display:flex;flex-direction:column;flex-grow:1;align-items:center;justify-content:center"
      >
        ${spinner()}
      </div>
    `;
  }
  const displayList = visibleConversations(sq);
  const pinnedCount = showArchived ? 0 : displayList.filter(isPinned).length;
  const showPinnedDivider = pinnedCount > 0 && pinnedCount < displayList.length;
  const currentFolder = showArchived ? null : activeFolder();
  const folderList = visibleSidebarFolders(sq);
  const showAllViewFolders = folderList.length > 0;
  const entries = openChatsEntries(
    displayList,
    pinnedCount,
    showPinnedDivider,
  ).map((entry) =>
    entry.kind === "conv"
      ? { ...entry, index: entry.index + folderList.length }
      : entry
  );

  return html`
    <div
      style="display:flex;flex-direction:column;flex-grow:1;min-width:0;width:100%">
      ${showAllViewFolders
        ? allViewFoldersSection(folderList, displayList.length > 0)
        : nothing}
      ${displayList.length === 0
        ? showAllViewFolders
          ? nothing
          : emptyChatsView(sq, onNewChat, currentFolder)
        : html`
          <ul class="flex flex-col min-w-0 w-full">
            ${repeat(entries, openChatsEntryKey, renderOpenChatsEntry)}
          </ul>
        `}
    </div>
  `;
};

// --- New chat screen ---

const newChatScreen = (onChatCreated?: () => void) => {
  if (!credentials) {
    return html`
    `;
  }
  const creds = credentials;
  const onStart = () =>
    startConversation(creds, newChatInput)
      .then(() => {
        newChatInput = "";
        onChatCreated?.();
        rerenderChat();
      })
      .catch((error) => {
        console.error("Failed to start conversation:", error);
        showToast("Failed to start conversation", "error");
      });
  return html`
    <div class="anim-rise flex flex-col items-center px-4 py-8">
      <div class="${settingsCardClass + " w-full max-w-md"}">
        <div class="flex flex-col gap-3">
          <input
            id="newChatInput"
            class="${inputStyle + " w-full"}"
            placeholder="@alias or public key"
            .value="${newChatInput}"
            aria-label="Recipient alias or public key"
            @input="${(e: Event) => {
              newChatInput = (e.target as HTMLInputElement).value;
            }}"
            @keydown="${(e: KeyboardEvent) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onStart();
              }
            }}"
          />
          <div class="${hintStyle}">
            Separate multiple handles with commas. Building an agent or site
            chat?
            <a
              href="${mcpGuidePath}"
              class="underline underline-offset-2 hover:text-[#181715] dark:hover:text-[#f3f1ea]"
            >MCP</a>
            ·
            <a
              href="${widgetPath}"
              class="underline underline-offset-2 hover:text-[#181715] dark:hover:text-[#f3f1ea]"
            >Website widget</a>
            ·
            <a
              href="${docsPath}"
              class="underline underline-offset-2 hover:text-[#181715] dark:hover:text-[#f3f1ea]"
            >Docs</a>
          </div>
          <button
            type="button"
            class="${buttonClass("default", "default", "w-full")}"
            @click="${onStart}"
          >
            Start Chat
          </button>
          <div
            class="pt-3 mt-1 border-t border-[#ece8df] dark:border-[#24231f] flex flex-col gap-3"
          >
            <button
              type="button"
              class="${buttonClass("secondary", "default", "w-full")}"
              @click="${shareFriendInviteLink}"
            >
              Share invite link with a friend
            </button>
            <div>
              <div
                class="text-[11px] font-medium uppercase tracking-wider text-[#78736a] dark:text-[#8c867c] mb-2"
              >
                Or try a live agent
              </div>
              <div class="flex flex-col gap-2">
                ${starterAgents.map(starterAgentRow(onChatCreated))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
};

// --- Settings helpers ---

const settingsSwitchTrackClass = (checked: boolean, disabled: boolean) =>
  `relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39587f]/50 ${
    checked
      ? "bg-[#181715] dark:bg-[#f3f1ea]"
      : "bg-[#d8d4ca] dark:bg-[#34322d]"
  } ${disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`;

const settingsSwitchKnobClass = (checked: boolean) =>
  `inline-block h-4 w-4 rounded-full transition-transform bg-white dark:bg-[#151513] shadow-xs ${
    checked ? "translate-x-6" : "translate-x-1"
  }`;

const settingsSwitch = ({
  checked,
  disabled = false,
  label,
  testId,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  testId: string;
  onToggle: () => void;
}) =>
  html`
    <button
      type="button"
      role="switch"
      aria-checked="${checked ? "true" : "false"}"
      aria-label="${label}"
      data-testid="${testId}"
      ?disabled="${disabled}"
      class="${settingsSwitchTrackClass(checked, disabled)}"
      @click="${onToggle}"
    >
      <span class="${settingsSwitchKnobClass(checked)}"></span>
    </button>
  `;

const pushStatusSubtitle = (
  status: PushSubscriptionStatus,
  prefs: NotificationPreferences,
) => {
  if (status.permission === "denied") {
    return "Blocked — allow notifications in App Info \u2192 Notifications";
  }
  if (!status.supported) {
    return isIosDevice() && !isStandaloneApp()
      ? "Add to Home Screen to enable push notifications"
      : "Push notifications are not supported in this browser";
  }
  return status.subscribed && prefs.enabled
    ? "Enabled on this device"
    : "Alerts when agents or people reply";
};

const notificationsSettingsCard = () => {
  const { prefs, pushStatus, busy } = notificationPrefsState;
  const isPushActive = pushStatus.subscribed && prefs.enabled;
  const pushToggleDisabled = busy || !pushStatus.supported ||
    pushStatus.permission === "denied";
  const subControlsDisabled = !isPushActive;
  const vibrateDisabled = subControlsDisabled || !prefs.sound;
  const mutedCount = prefs.mutedConversations.length;

  return html`
    <div
      data-testid="notifications-settings-card"
      class="bg-white dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#252420] rounded-2xl px-5 py-4 divide-y divide-[#ece8df] dark:divide-[#24231f]"
    >
      <div class="${settingsRowClass}">
        <div class="min-w-0">
          <div class="text-sm font-medium">Push notifications</div>
          <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
            ${pushStatusSubtitle(pushStatus, prefs)}
          </div>
        </div>
        ${settingsSwitch({
          checked: isPushActive,
          disabled: pushToggleDisabled,
          label: "Push notifications",
          testId: "toggle-push-notifications",
          onToggle: togglePushNotifications,
        })}
      </div>

      <div class="${settingsRowClass}">
        <div class="min-w-0">
          <div class="text-sm font-medium">Notification sound</div>
          <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
            Uses your device's notification sound
          </div>
        </div>
        ${settingsSwitch({
          checked: prefs.sound,
          disabled: subControlsDisabled,
          label: "Notification sound",
          testId: "toggle-notification-sound",
          onToggle: () => updateNotificationPrefs({ sound: !prefs.sound }),
        })}
      </div>

      <div class="${settingsRowClass}">
        <div class="min-w-0">
          <div class="text-sm font-medium">Vibrate</div>
          <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
            ${prefs.sound
              ? "Gentle vibration with notifications"
              : "Turn on notification sound to enable vibration"}
          </div>
        </div>
        ${settingsSwitch({
          checked: prefs.sound && prefs.vibrate,
          disabled: vibrateDisabled,
          label: "Vibrate",
          testId: "toggle-notification-vibrate",
          onToggle: () => updateNotificationPrefs({ vibrate: !prefs.vibrate }),
        })}
      </div>

      <div class="${settingsRowClass}">
        <div class="min-w-0">
          <div class="text-sm font-medium">Message previews</div>
          <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
            Show message text in notifications
          </div>
        </div>
        ${settingsSwitch({
          checked: prefs.showPreview,
          disabled: subControlsDisabled,
          label: "Message previews",
          testId: "toggle-notification-preview",
          onToggle: () =>
            updateNotificationPrefs({ showPreview: !prefs.showPreview }),
        })}
      </div>

      ${isPushActive
        ? html`
          <div class="${settingsRowClass}">
            <div class="min-w-0">
              <div class="text-sm font-medium">Test notification</div>
              <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
                Preview your device's notification sound &amp; settings
              </div>
            </div>
            <button
              type="button"
              data-testid="test-notification-button"
              class="${buttonClass("secondary", "sm", "shrink-0")}"
              @click="${triggerTestNotification}"
            >
              Test
            </button>
          </div>
        `
        : nothing}

      ${mutedCount > 0
        ? html`
          <div class="py-3.5 last:pb-0 space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-sm font-medium">Muted chats</div>
                <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
                  ${mutedCount === 1
                    ? "1 chat is muted across your devices"
                    : `${mutedCount} chats are muted across your devices`}
                </div>
              </div>
              <button
                type="button"
                data-testid="unmute-all-chats-button"
                class="${buttonClass("secondary", "sm", "shrink-0")}"
                @click="${unmuteAllConversations}"
              >
                Unmute all
              </button>
            </div>
            <ul
              data-testid="muted-chats-list"
              class="space-y-1.5"
            >
              ${prefs.mutedConversations.map((convId) => {
                const conv = conversations?.find((c) => c.id === convId);
                const label = conv && credentials
                  ? resolveConversationDisplayName(
                    conv,
                    credentials.publicSignKey,
                    nameCache,
                  )
                  : convId;
                return html`
                  <li
                    data-muted-conversation-id="${convId}"
                    class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#f5f3ec] dark:bg-[#1e1d1a] text-sm"
                  >
                    <span class="truncate text-[#181715] dark:text-[#f3f1ea]">${label}</span>
                    <button
                      type="button"
                      data-testid="unmute-chat-button"
                      class="text-xs font-medium text-[#1d4ed8] dark:text-[#60a5fa] hover:underline shrink-0"
                      @click="${() => setConversationMuteState(convId, false)}"
                    >
                      Unmute
                    </button>
                  </li>
                `;
              })}
            </ul>
          </div>
        `
        : nothing}
    </div>
  `;
};

const settingsRowClass =
  "flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0";

const copyInvitePill = (publicSignKey: string) => {
  const onClick = async () => {
    try {
      const link = await chatWithMeLink(publicSignKey);
      if (await copyToClipboard(link)) {
        showToast("Invite link copied!", "success");
      } else showToast("Failed to copy invite link", "error");
    } catch (_e) {
      showToast("Failed to copy invite link", "error");
    }
  };
  return html`
    <button
      type="button"
      class="${buttonClass("default", "sm", "px-4")}"
      @click="${onClick}"
    >
      Copy Invite Link
    </button>
  `;
};

const copyPublicKeyPill = (publicSignKey: string) => {
  const onClick = async () => {
    try {
      if (!(await copyToClipboard(publicSignKey))) return;
      copiedPublicKey = true;
      rerenderChat();
      setTimeout(() => {
        copiedPublicKey = false;
        rerenderChat();
      }, 2000);
    } catch (e) {
      console.error("Failed to copy public key", e);
    }
  };
  return html`
    <button
      type="button"
      class="${buttonClass("secondary", "sm", "px-4")}"
      title="Copy public key"
      @click="${onClick}"
    >
      ${copiedPublicKey ? "Copied!" : "Copy Public Key"}
    </button>
  `;
};

const copyCredentialsRow = () => {
  const onClick = async () => {
    try {
      const creds = getCredentialsToCopy("alicebot_credentials", credentials);
      if (!creds || !(await copyToClipboard(creds))) return;
      copiedCredentials = true;
      rerenderChat();
      setTimeout(() => {
        copiedCredentials = false;
        rerenderChat();
      }, 2000);
    } catch (e) {
      console.error("Failed to copy credentials", e);
    }
  };
  return html`
    <div class="${settingsRowClass}">
      <div>
        <div class="text-sm font-medium">Secret recovery key</div>
        <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
          Save offline to restore your account anywhere
        </div>
      </div>
      <button
        type="button"
        class="${buttonClass("secondary", "sm", "shrink-0")}"
        @click="${onClick}"
      >
        ${copiedCredentials ? "Copied!" : "Copy Key"}
      </button>
    </div>
  `;
};

const legalLinkClass =
  "underline hover:text-[#181715] dark:hover:text-[#f3f1ea] transition-colors";

const handleSignOut = async () => {
  if (
    !confirm(
      "Sign out and delete your key from this browser? Make sure you backed up your secret key first.",
    )
  ) return;
  const activeCredentials = credentials;
  if (activeCredentials) {
    await unregisterPush(activeCredentials).catch(() => {});
  }
  localStorage.removeItem("alicebot_credentials");
  localStorage.removeItem(conversationsCacheKey);
  localStorage.removeItem(conversationPreviewsCacheKey);
  localStorage.removeItem(unreadStateStorageKey);
  localStorage.removeItem(notificationPrefsStorageKey);
  localStorage.removeItem(chatFoldersCacheKey);
  syncFaviconDot(false);
  syncNavigatorAppBadge(0);
  await Promise.all([
    clearPushKeyStore().catch(() => {}),
    closeLocalNotificationsForConversation().catch(() => {}),
  ]).finally(() => {
    globalThis.location.reload();
  });
};

const deleteCredentialsRow = () =>
  html`
    <div class="${settingsRowClass}">
      <div>
        <div class="text-sm font-medium">Sign out</div>
        <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
          Removes stored credentials from this browser
        </div>
      </div>
      <button
        type="button"
        class="${buttonClass("destructive", "sm", "shrink-0")}"
        @click="${handleSignOut}"
      >
        Sign Out
      </button>
    </div>
  `;

const dangerZone = () =>
  html`
    <div
      class="bg-white dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#252420] rounded-2xl overflow-hidden"
    >
      <button
        type="button"
        class="w-full flex justify-between items-center px-5 py-4 text-left hover:bg-[#faf9f5] dark:hover:bg-[#1b1a17] transition-colors cursor-pointer"
        @click="${() => {
          dangerZoneOpen = !dangerZoneOpen;
          rerenderChat();
        }}"
      >
        <span class="text-sm font-semibold">Backup key & sign out</span>
        <span class="text-[#78736a] dark:text-[#8c867c]">${chevron(
          dangerZoneOpen,
        )}</span>
      </button>
      ${dangerZoneOpen
        ? html`
          <div
            class="px-5 pb-4 pt-2 border-t border-[#ece8df] dark:border-[#24231f] divide-y divide-[#ece8df] dark:divide-[#24231f]"
          >
            ${copyCredentialsRow()}${deleteCredentialsRow()}
          </div>
        `
        : nothing}
    </div>
  `;

const qrCodeTransferRow = () => {
  if (!credentials) {
    return html`
    `;
  }
  const creds = credentials;
  const onGenerate = async () => {
    qrLoading = true;
    qrError = null;
    qrDataUrl = null;
    qrTransferUrl = null;
    qrCopied = false;
    rerenderChat();
    try {
      const url = await generateTransferUrl(creds);
      qrTransferUrl = url;
      qrDataUrl = await generateQrDataUrl(url);
    } catch (e) {
      qrError = e instanceof Error ? e.message : "Failed to generate QR code";
    }
    qrLoading = false;
    rerenderChat();
  };
  const onCopy = async () => {
    try {
      if (!qrTransferUrl || !(await copyToClipboard(qrTransferUrl))) return;
      qrCopied = true;
      rerenderChat();
    } catch (e) {
      console.error("Failed to copy transfer URL", e);
    }
  };
  return html`
    <div class="py-3.5 first:pt-0 last:pb-0">
      <div class="flex items-center justify-between gap-3">
        <div>
          <div class="text-sm font-medium">Connect another device</div>
          <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
            One-time QR code · valid 5 min
          </div>
        </div>
        <button
          type="button"
          class="${buttonClass("secondary", "sm", "shrink-0")}"
          ?disabled="${qrLoading}"
          @click="${onGenerate}"
        >
          ${qrLoading ? "Generating..." : qrDataUrl ? "New QR" : "Show QR"}
        </button>
      </div>
      ${qrError
        ? html`
          <div class="text-xs text-red-600 dark:text-red-400 mt-2">${qrError}</div>
        `
        : nothing} ${qrDataUrl
        ? html`
          <div class="mt-3 flex flex-col items-center gap-2">
            <div class="p-3 bg-white rounded-2xl border border-[#e7e4dc]">
              <img
                src="${qrDataUrl}"
                alt="Transfer QR code"
                width="200"
                height="200"
              />
            </div>
            ${qrTransferUrl
              ? html`
                <button
                  type="button"
                  class="${buttonClass("link", "sm", "px-0 h-auto text-xs")}"
                  @click="${onCopy}"
                >
                  ${qrCopied ? "Copied!" : "Copy transfer link instead"}
                </button>
              `
              : nothing}
          </div>
        `
        : nothing}
    </div>
  `;
};

// --- YourKey (account settings) ---

const retentionNotice = (extraClass = "") =>
  html`
    <p
      class="text-center text-[#78736a] dark:text-[#8c867c] leading-relaxed ${extraClass}"
    >
      ${retentionSummary}
      <a
        href="${retentionPolicyPath}"
        target="_blank"
        rel="noopener noreferrer"
        class="${legalLinkClass}"
      >Details</a>
    </p>
  `;

const yourKey = () => {
  if (!credentials) {
    return html`
    `;
  }
  const publicSignKey = credentials.publicSignKey;

  const onSaveName = () => {
    const trimmed = yourKeyNameInput.trim();
    const creds = credentials;
    if (!creds) return;
    if (!trimmed) {
      yourKeyNameStatus = { type: "error", message: "Name can't be empty" };
      rerenderChat();
      return;
    }
    const prevProfile = yourKeyProfile;
    const prevCachedName = nameCache.get(publicSignKey);
    yourKeyProfile = yourKeyProfile
      ? { ...yourKeyProfile, name: trimmed }
      : { name: trimmed };
    nameCache.set(publicSignKey, trimmed.split("@")[0]);
    yourKeyNameStatus = { type: "success", message: "Name saved" };
    rerenderChat();
    setTimeout(() => {
      if (yourKeyNameStatus?.type === "success") {
        yourKeyNameStatus = null;
        rerenderChat();
      }
    }, 2000);
    setName({ name: trimmed, credentials: creds })
      .then((res) => {
        if (res.success) return;
        yourKeyProfile = prevProfile;
        if (prevCachedName !== undefined) {
          nameCache.set(publicSignKey, prevCachedName);
        }
        const message = res.error === "invalid-name"
          ? "Invalid name (max 50 characters)"
          : res.error === "not-found"
          ? "Identity not found"
          : "Authentication failed";
        yourKeyNameStatus = { type: "error", message };
        rerenderChat();
      })
      .catch(() => {
        yourKeyProfile = prevProfile;
        if (prevCachedName !== undefined) {
          nameCache.set(publicSignKey, prevCachedName);
        }
        yourKeyNameStatus = { type: "error", message: "Failed to save name" };
        rerenderChat();
      });
  };

  const onSaveAlias = () => {
    const trimmed = yourKeyAliasInput.trim();
    const creds = credentials;
    if (!creds) return;
    if (!trimmed) {
      yourKeyAliasStatus = { type: "error", message: "Alias can't be empty" };
      rerenderChat();
      return;
    }
    const normalized = trimmed.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(
      0,
      15,
    );
    const prevProfile = yourKeyProfile;
    yourKeyProfile = yourKeyProfile
      ? { ...yourKeyProfile, alias: normalized }
      : { alias: normalized };
    yourKeyAliasInput = normalized;
    yourKeyAliasStatus = { type: "success", message: "Alias saved" };
    rerenderChat();
    setTimeout(() => {
      if (yourKeyAliasStatus?.type === "success") {
        yourKeyAliasStatus = null;
        rerenderChat();
      }
    }, 2000);
    setAlias({ alias: trimmed, credentials: creds })
      .then((res) => {
        if (res.success) return;
        yourKeyProfile = prevProfile;
        const message = res.error === "alias-taken"
          ? "Alias already taken"
          : res.error === "invalid-alias"
          ? "Invalid alias"
          : res.error === "not-found"
          ? "Identity not found"
          : res.error === "invalid-auth"
          ? "Authentication failed"
          : "Failed to set alias";
        yourKeyAliasStatus = { type: "error", message };
        rerenderChat();
      })
      .catch(() => {
        yourKeyProfile = prevProfile;
        yourKeyAliasStatus = { type: "error", message: "Failed to set alias" };
        rerenderChat();
      });
  };

  const onToggleIncomingConversations = () => {
    const creds = credentials;
    if (!creds || yourKeyIncomingSaving) return;
    const nextDisabled = !yourKeyProfile?.incomingConversationsDisabled;
    const prevProfile = yourKeyProfile;
    yourKeyIncomingSaving = true;
    yourKeyProfile = yourKeyProfile
      ? { ...yourKeyProfile, incomingConversationsDisabled: nextDisabled }
      : { incomingConversationsDisabled: nextDisabled };
    yourKeyIncomingStatus = null;
    rerenderChat();
    setIncomingConversationsDisabled({
      disabled: nextDisabled,
      credentials: creds,
    })
      .then((res) => {
        yourKeyIncomingSaving = false;
        if (res.success) {
          yourKeyIncomingStatus = {
            type: "success",
            message: nextDisabled
              ? "Incoming conversations disabled"
              : "Incoming conversations enabled",
          };
          rerenderChat();
          setTimeout(() => {
            if (yourKeyIncomingStatus?.type === "success") {
              yourKeyIncomingStatus = null;
              rerenderChat();
            }
          }, 2000);
          return;
        }
        yourKeyProfile = prevProfile;
        yourKeyIncomingStatus = {
          type: "error",
          message: "Failed to update setting",
        };
        rerenderChat();
      })
      .catch(() => {
        yourKeyIncomingSaving = false;
        yourKeyProfile = prevProfile;
        yourKeyIncomingStatus = {
          type: "error",
          message: "Failed to update setting",
        };
        rerenderChat();
      });
  };

  const onSavePrice = () => {
    const creds = credentials;
    if (!creds) return;
    const val = parseFloat(yourKeyPriceTagInput);
    if (isNaN(val) || val < 0) {
      yourKeyPriceStatus = { type: "error", message: "Invalid price" };
      rerenderChat();
      return;
    }
    const priceTagCents = Math.round(val * 100);
    const prevProfile = yourKeyProfile;
    yourKeyProfile = yourKeyProfile
      ? { ...yourKeyProfile, priceTag: priceTagCents }
      : { priceTag: priceTagCents };
    yourKeyPriceStatus = { type: "success", message: "Price saved" };
    rerenderChat();
    setTimeout(() => {
      if (yourKeyPriceStatus?.type === "success") {
        yourKeyPriceStatus = null;
        rerenderChat();
      }
    }, 2000);
    setPriceTagSigned({
      priceTag: priceTagCents,
      credentials: creds,
    })
      .then((res) => {
        if (res.success) return;
        yourKeyProfile = prevProfile;
        yourKeyPriceStatus = { type: "error", message: "Failed to save price" };
        rerenderChat();
      })
      .catch(() => {
        yourKeyProfile = prevProfile;
        yourKeyPriceStatus = { type: "error", message: "Failed to save price" };
        rerenderChat();
      });
  };

  const onDeposit = async () => {
    const amountStr = globalThis.prompt("Enter amount to deposit (USD)", "10");
    if (!amountStr) return;
    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0) {
      showToast("Invalid amount");
      return;
    }
    showToast("Generating deposit address...");
    try {
      const res = await prepareCryptoPaymentSigned({
        amount,
        credentials: credentials!,
      });
      if ("error" in res) {
        showToast(`Failed: ${res.error}`, "error");
      } else {
        yourKeyDepositData = res;
        startDepositPolling();
        rerenderChat();
      }
    } catch (_e) {
      showToast("Failed to generate deposit address", "error");
    }
  };

  const onCheckPayment = async () => {
    if (!yourKeyDepositData) return;
    showToast("Checking payment...");
    try {
      const res = await checkCryptoPaymentSigned({
        paymentAddress: yourKeyDepositData.address,
        credentials: credentials!,
      });
      if ("error" in res) {
        showToast(
          res.error === "not-paid"
            ? "Payment not found yet. We are checking automatically."
            : `Failed: ${res.error}`,
          "error",
        );
      } else {
        showToast(res.message, "success");
        yourKeyDepositData = null;
        stopDepositPolling();
        fetchBalance();
        rerenderChat();
      }
    } catch (_e) {
      showToast("Failed to check payment", "error");
    }
  };

  const statusBadge = (
    status: { type: "success" | "error"; message: string } | null,
  ) =>
    status
      ? html`
        <div class="${`text-xs ${
          status.type === "success"
            ? "text-[#39587f] dark:text-[#7da2cf]"
            : "text-red-600 dark:text-red-400"
        }`}">${status.message}</div>
      `
      : html`
      `;

  const displayTitle = yourKeyNameInput.trim() || "Anonymous";
  const currentPriceNum = parseFloat(yourKeyPriceTagInput);
  const priceBadgeText = !isNaN(currentPriceNum) && currentPriceNum > 0
    ? `$${currentPriceNum.toFixed(2)} / chat`
    : "Free";
  const showPaidDetails = paidInboxOpen || Boolean(yourKeyDepositData);

  return html`
    <div style="display:flex;flex-direction:column" class="${textColorStyle} mb-2 gap-4">
      <!-- Profile & Quick Share -->
      <div class="${settingsCardClass}">
        <div class="flex flex-col items-center text-center gap-2.5 pb-2">
          <div class="scale-125 my-1">
            ${chatAvatar({
              image: yourKeyProfile?.avatar,
              name: displayTitle,
              baseColor: avatarColor(publicSignKey, currentDark),
            })}
          </div>
          <div>
            <div class="text-base font-bold tracking-tight">${displayTitle}</div>
            ${yourKeyProfile?.alias
              ? html`
                <div class="text-xs font-mono text-[#78736a] dark:text-[#8c867c]">
                  @${yourKeyProfile.alias}
                </div>
              `
              : nothing}
          </div>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
            ${copyInvitePill(publicSignKey)} ${copyPublicKeyPill(publicSignKey)}
          </div>
        </div>

        <div class="border-t border-[#ece8df] dark:border-[#24231f] pt-4 space-y-3">
          <div class="flex flex-col gap-1">
            <label class="${labelSmallStyle}">Display name</label>
            <div class="flex gap-2 items-center">
              <input
                class="${inputStyle + " flex-1 max-w-none py-2 text-sm"}"
                placeholder="Your name"
                .value="${yourKeyNameInput}"
                @input="${(e: Event) => {
                  yourKeyNameInput = (e.target as HTMLInputElement).value.slice(
                    0,
                    50,
                  );
                }}"
                @keydown="${(e: KeyboardEvent) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onSaveName();
                  }
                }}"
              />
              <button
                type="button"
                class="${buttonClass("secondary", "sm", "px-4 shrink-0")}"
                @click="${onSaveName}"
              >
                Save
              </button>
            </div>
            ${statusBadge(yourKeyNameStatus)}
          </div>

          <div class="flex flex-col gap-1">
            <label class="${labelSmallStyle}">Public handle</label>
            <div class="flex gap-2 items-center">
              <div class="relative flex-1">
                <span
                  class="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-[#8c867c] select-none"
                >@</span>
                <input
                  class="${inputStyle +
                    " w-full max-w-none pl-8 py-2 text-sm font-mono"}"
                  placeholder="handle"
                  .value="${yourKeyAliasInput}"
                  @input="${(e: Event) => {
                    yourKeyAliasInput = (e.target as HTMLInputElement).value
                      .toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 15);
                  }}"
                  @keydown="${(e: KeyboardEvent) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onSaveAlias();
                    }
                  }}"
                />
              </div>
              <button
                type="button"
                class="${buttonClass("secondary", "sm", "px-4 shrink-0")}"
                @click="${onSaveAlias}"
              >
                ${yourKeyProfile?.alias ? "Update" : "Set"}
              </button>
            </div>
            ${statusBadge(yourKeyAliasStatus)}
          </div>
        </div>
      </div>

      <!-- Notifications & Sounds -->
      ${notificationsSettingsCard()}

      <!-- Privacy -->
      <div
        data-testid="privacy-settings-card"
        class="bg-white dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#252420] rounded-2xl px-5 py-4"
      >
        <div class="${settingsRowClass}">
          <div class="min-w-0">
            <div class="text-sm font-medium">Allow incoming conversations</div>
            <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
              ${yourKeyProfile?.incomingConversationsDisabled
                ? "Disabled \u2014 no one can start a new chat with you. Existing conversations work normally."
                : "Anyone with your handle or link can start a new chat with you"}
            </div>
          </div>
          ${settingsSwitch({
            checked: !yourKeyProfile?.incomingConversationsDisabled,
            disabled: yourKeyIncomingSaving,
            label: "Allow incoming conversations",
            testId: "toggle-incoming-conversations",
            onToggle: onToggleIncomingConversations,
          })}
        </div>
        ${statusBadge(yourKeyIncomingStatus)}
      </div>

      <!-- Devices -->
      <div
        class="bg-white dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#252420] rounded-2xl px-5 py-4 divide-y divide-[#ece8df] dark:divide-[#24231f]"
      >
        ${qrCodeTransferRow()}
        ${!isStandaloneApp()
          ? html`
            <div class="${settingsRowClass}">
              <div>
                <div class="text-sm font-medium">Install app</div>
                <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
                  Add Alice&Bot to your home screen
                </div>
              </div>
              <button
                type="button"
                class="${buttonClass("default", "sm", "shrink-0")}"
                @click="${handleChatInstallClick}"
              >
                Install
              </button>
            </div>
          `
          : nothing}
      </div>

      <!-- Paid Inbox & Wallet (Collapsible) -->
      <div
        class="bg-white dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#252420] rounded-2xl overflow-hidden"
      >
        <button
          type="button"
          class="w-full flex justify-between items-center px-5 py-4 text-left hover:bg-[#faf9f5] dark:hover:bg-[#1b1a17] transition-colors cursor-pointer"
          @click="${() => {
            paidInboxOpen = !paidInboxOpen;
            rerenderChat();
          }}"
        >
          <span class="text-sm font-semibold">Paid inbox & wallet</span>
          <span class="flex items-center gap-2 text-xs text-[#78736a] dark:text-[#8c867c]">
            <span class="px-2 py-0.5 rounded-full bg-[#efede6] dark:bg-[#22211d]"
            >${priceBadgeText}</span>
            ${chevron(showPaidDetails)}
          </span>
        </button>
        ${showPaidDetails
          ? html`
            <div
              class="px-5 pb-5 pt-3 border-t border-[#ece8df] dark:border-[#24231f] space-y-4"
            >
              <div class="flex flex-col gap-1.5">
                <label class="${labelSmallStyle}"
                >Price for strangers to message you (USD)</label>
                <div class="flex gap-2 items-center">
                  <span class="text-sm text-[#78736a]">$</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    .value="${yourKeyPriceTagInput}"
                    @input="${(e: Event) => {
                      yourKeyPriceTagInput =
                        (e.target as HTMLInputElement).value;
                    }}"
                    class="${inputStyle + " flex-1 max-w-none py-2 text-sm"}"
                    placeholder="0.00"
                  />
                  <button
                    type="button"
                    class="${buttonClass("secondary", "sm", "px-4 shrink-0")}"
                    @click="${onSavePrice}"
                  >
                    Save
                  </button>
                </div>
                ${statusBadge(yourKeyPriceStatus)}
              </div>

              ${yourKeyBalanceData
                ? html`
                  <div
                    class="flex items-center justify-between p-3.5 bg-[#f6f4ee] dark:bg-[#1c1b18] rounded-xl"
                  >
                    <div>
                      <div class="text-xs text-[#78736a] dark:text-[#8c867c]">
                        Balance
                      </div>
                      <div class="text-lg font-bold">$${(yourKeyBalanceData
                        .balance / 100).toFixed(2)}</div>
                    </div>
                    <div class="flex gap-2">
                      <button
                        type="button"
                        class="${buttonClass("default", "sm")}"
                        @click="${onDeposit}"
                      >
                        Deposit
                      </button>
                      ${yourKeyBalanceData.balance > 0
                        ? html`
                          <button
                            type="button"
                            class="${buttonClass("secondary", "sm")}"
                            @click="${() =>
                              showToast(
                                "Please email support@aliceandbot.com to withdraw your funds.",
                              )}"
                          >
                            Withdraw
                          </button>
                        `
                        : nothing}
                    </div>
                  </div>
                `
                : nothing} ${yourKeyDepositData
                ? html`
                  <div
                    class="flex flex-col gap-2 p-4 bg-[#f6f4ee] dark:bg-[#1c1b18] rounded-xl"
                  >
                    <div class="font-semibold text-sm">Deposit Bitcoin</div>
                    <div class="text-xs text-[#66625b] dark:text-[#9c968c]">
                      Send <b>${yourKeyDepositData
                        .btcAmount} BTC</b> ($${yourKeyDepositData
                        .usdAmount}) to:
                    </div>
                    <div
                      class="font-mono text-xs break-all bg-white dark:bg-[#141412] p-2.5 rounded-lg border border-[#e7e4dc] dark:border-[#262521]"
                    >
                      ${yourKeyDepositData.address}
                    </div>
                    <img
                      src="${yourKeyDepositData.qrUrl}"
                      alt="Bitcoin QR Code"
                      class="w-40 h-40 mx-auto rounded-lg"
                    />
                    <button
                      type="button"
                      class="${buttonClass("secondary", "sm")}"
                      @click="${onCheckPayment}"
                    >
                      I've Paid
                    </button>
                    <button
                      type="button"
                      class="${buttonClass(
                        "link",
                        "sm",
                        "px-0 h-auto text-xs",
                      )}"
                      @click="${() => {
                        yourKeyDepositData = null;
                        stopDepositPolling();
                        rerenderChat();
                      }}"
                    >
                      Cancel
                    </button>
                  </div>
                `
                : nothing}
              <p class="text-[11px] text-[#78736a] dark:text-[#8c867c] leading-relaxed">
                Non-bank custodial credits; Bitcoin deposits are irreversible.
                See
                <a
                  href="${termsPath}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="${legalLinkClass}"
                >Terms of Service</a>
                and
                <a
                  href="${privacyPath}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="${legalLinkClass}"
                >Privacy Policy</a>.
              </p>
            </div>
          `
          : nothing}
      </div>

      <!-- Build with Alice&Bot -->
      <div
        data-testid="settings-builder-card"
        class="bg-white dark:bg-[#151513] border border-[#e7e4dc] dark:border-[#252420] rounded-2xl px-5 py-4 space-y-2"
      >
        <div class="text-sm font-medium">Build with Alice&amp;Bot</div>
        <p class="text-xs text-[#78736a] dark:text-[#8c867c] leading-relaxed">
          Build an encrypted agent with the
          <a href="${docsPath}" class="${legalLinkClass}">Node.js SDK &amp; Docs</a>
          or
          <a href="${mcpGuidePath}" class="${legalLinkClass}">MCP server</a>,
          or add a 1-line encrypted
          <a href="${widgetPath}" class="${legalLinkClass}">website chat widget</a>
          to your site.
        </p>
      </div>

      ${dangerZone()}

      ${retentionNotice("text-xs pt-1")}

      <div
        class="flex items-center justify-center gap-3 pt-1 text-xs text-[#78736a] dark:text-[#8c867c]"
      >
        <a
          href="${privacyPath}"
          target="_blank"
          rel="noopener noreferrer"
          class="${legalLinkClass}"
        >Privacy Policy</a>
        <span>·</span>
        <a
          href="${termsPath}"
          target="_blank"
          rel="noopener noreferrer"
          class="${legalLinkClass}"
        >Terms of Service</a>
      </div>
    </div>
  `;
};

// --- Existing user form ---

// --- Existing user form ---

const stopQrScan = () => {
  loginIsScanningQr = false;
  if (qrScanAnimationId !== null) {
    cancelAnimationFrame(qrScanAnimationId);
    qrScanAnimationId = null;
  }
  if (qrScanStream) {
    qrScanStream.getTracks().forEach((track) => track.stop());
  }
  qrLoading = false;
  rerenderChat();
};

const scanQrFrame = () => {
  if (!loginIsScanningQr || !qrScanVideoElement) return;
  if (qrScanVideoElement.readyState === qrScanVideoElement.HAVE_ENOUGH_DATA) {
    const canvas = document.createElement("canvas");
    canvas.width = qrScanVideoElement.videoWidth;
    canvas.height = qrScanVideoElement.videoHeight;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(qrScanVideoElement, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      (async () => {
        try {
          const jsqrDefault = (await import("jsqr")).default;
          const jsQR = typeof jsqrDefault === "function"
            ? jsqrDefault
            : jsqrDefault.default;
          const code = jsQR(
            imageData.data,
            imageData.width,
            imageData.height,
          );
          if (code) {
            const url = code.data;
            const match = url.match(/#transfer=([^:]+):(.+)$/);
            if (match) {
              stopQrScan();
              globalThis.location.hash = `transfer=${match[1]}:${match[2]}`;
              handleTransferImport().catch((e) =>
                console.error("Transfer import error", e)
              );
              return;
            }
          }
        } catch (e) {
          console.error("QR decoding error", e);
        }
      })();
    }
  }
  if (loginIsScanningQr) {
    qrScanAnimationId = requestAnimationFrame(scanQrFrame);
  }
};

const startQrScan = async () => {
  loginIsScanningQr = true;
  rerenderChat();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
    });
    qrScanStream = stream;
    setTimeout(() => {
      qrScanVideoElement = document.getElementById(
        "qr-video",
      ) as HTMLVideoElement;
      qrScanPreviewActive();
      rerenderChat();
    }, 100);
  } catch (e) {
    console.error("Error creating identity", e);
    showToast(
      "Failed to access camera. Please allow camera access or scan with your phone's built-in camera.",
      "error",
    );
    loginIsScanningQr = false;
    rerenderChat();
  }
};

const qrScanPreviewActive = () => {
  if (qrScanStream && qrScanVideoElement) {
    qrScanVideoElement.srcObject = qrScanStream;
    qrScanVideoElement.setAttribute("playsinline", "true");
    qrScanVideoElement.play().catch((_) => {});
    qrScanAnimationId = requestAnimationFrame(scanQrFrame);
    return true;
  }
  return false;
};

const existingUserForm = () => {
  const identify = () => {
    try {
      const creds = JSON.parse(loginExistingInput);
      setCredentials_(creds);
      if (loginStoreInBrowser) {
        try {
          localStorage.setItem("alicebot_credentials", loginExistingInput);
        } catch (e) {
          console.error("failed storing credentials in localStorage", e);
        }
      }
    } catch {
      showToast("Invalid credentials string", "error");
    }
  };
  // Autoplay handler for Lit element mounting
  setTimeout(qrScanPreviewActive, 150);

  return html`
    <div class="${sectionSpacing}">
      ${loginIsScanningQr
        ? html`
          <div class="flex flex-col gap-2">
            <div
              class="flex justify-center p-4 bg-white rounded-lg border border-gray-200 dark:border-gray-800"
            >
              <video
                id="qr-video"
                class="w-full max-w-sm aspect-square bg-black rounded-lg overflow-hidden object-cover"
                autoplay
                playsinline
              ></video>
            </div>
            <button type="button" class="${buttonClass(
              "secondary",
              "default",
              "w-full",
            )}" @click="${stopQrScan}">
              Cancel Scan
            </button>
            <div
              class="text-xs text-gray-500 dark:text-gray-400 text-center max-w-sm mt-2"
            >
              Point your camera at the QR code displayed on your other device.
            </div>
          </div>
        `
        : html`
          <label class="${labelStyle}">Paste your credentials</label>
          <div class="${inputRowStyle}">
            <input
              class="${inputStyle + " flex-1"}"
              placeholder="Paste credentials JSON"
              .value="${loginExistingInput}"
              @input="${(e: Event) => {
                loginExistingInput = (e.target as HTMLInputElement).value;
              }}"
            />
            <button type="button" class="${buttonClass(
              "default",
            )}" @click="${identify}">
              Sign in
            </button>
          </div>
          <div class="flex items-center mt-2">
            <input
              id="storeInBrowser2"
              type="checkbox"
              .checked="${loginStoreInBrowser}"
              @change="${(e: Event) => {
                loginStoreInBrowser = (e.target as HTMLInputElement).checked;
              }}"
              class="mr-2 accent-[#181715] dark:accent-[#f3f1ea]"
            />
            <label for="storeInBrowser2" class="${labelSmallStyle}">${storeCredentialsLabel}</label>
          </div>

          ${currentIsMobile
            ? html`
              <div class="w-full border-t border-[#e7e4dc] dark:border-[#262521] my-4"></div>
              <div class="flex flex-col gap-2">
                <button type="button" class="${buttonClass(
                  "secondary",
                  "default",
                  "w-full flex items-center justify-center gap-2",
                )}" @click="${startQrScan}">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke-width="2"
                    stroke="currentColor"
                    class="w-4 h-4"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"
                    />
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z"
                    />
                  </svg>
                  Scan Transfer QR
                </button>
                <p class="text-xs text-center text-[#78736a] dark:text-[#8c867c]">
                  On your other device: Settings → Connect another device
                </p>
              </div>
            `
            : html`
            `}
        `}
    </div>
  `;
};

// --- Messenger Login ---

const setCredentials_ = (creds: Credentials) => {
  credentials = creds;
  initLoggedInState();
  const params = new URLSearchParams(globalThis.location.search);
  params.delete("login");
  navigate(
    `${chatPath}${params.toString() ? `?${params.toString()}` : ""}`,
    true,
  );
  if (roomInviteState.pendingJoin) {
    handlePendingRoomJoin();
  } else {
    handleNewRoomFromQuery();
  }
  rerenderChat();
};

const messengerLogin = () => {
  const createIdentityWithName = async (name: string) => {
    if (!name.trim()) {
      showToast("Please enter a display name", "error");
      return;
    }
    loginCreatingIdentity = true;
    rerenderChat();
    try {
      const creds = await createIdentity(name.trim(), undefined, "person");
      if (loginStoreInBrowser) {
        try {
          localStorage.setItem("alicebot_credentials", JSON.stringify(creds));
        } catch (e) {
          console.error("failed storing credentials in localStorage", e);
        }
      }
      setCredentials_(creds);
    } catch (e) {
      console.error("Error creating identity", e);
      showToast("Unexpected error creating identity", "error");
    } finally {
      loginCreatingIdentity = false;
      rerenderChat();
    }
  };

  const goToExisting = () => {
    const params = new URLSearchParams(globalThis.location.search);
    params.set("login", "existing");
    navigate(`${chatPath}?${params.toString()}`);
    loginShowForm = "existing";
    rerenderChat();
  };

  // Sync login form from URL
  const q = currentQuery();
  const loginQ = q["login"] ?? "";
  if (loginQ === "existing" && loginShowForm !== "existing") {
    loginShowForm = "existing";
  }
  if (loginQ !== "existing" && loginShowForm === "existing") {
    loginShowForm = null;
  }

  const goToNewIdentity = () => {
    const params = new URLSearchParams(globalThis.location.search);
    params.delete("login");
    navigate(
      `${chatPath}${params.toString() ? `?${params.toString()}` : ""}`,
    );
    loginShowForm = null;
    rerenderChat();
  };

  return html`
    <div class="surface-dots flex flex-col flex-grow relative overflow-y-auto">
      <div class="flex items-center justify-between px-5 py-4">
        ${logoTemplate(goHome)}
        <button
          type="button"
          class="${buttonClass("ghost", "icon", "w-9 h-9")}"
          title="${currentDark
            ? "Switch to light mode"
            : "Switch to dark mode"}"
          @click="${toggleDark}"
        >
          ${currentDark ? sunSvg : moonSvg}
        </button>
      </div>
      ${loginShowForm === null
        ? html`
          <div
            class="flex flex-col items-center flex-grow justify-center text-center px-4 pb-12"
          >
            <div
              class="anim-rise w-full max-w-sm bg-white/90 dark:bg-[#151513]/95 backdrop-blur-xs border border-[#e7e4dc] dark:border-[#262521] rounded-3xl p-7 sm:p-8 shadow-[0_18px_45px_rgba(24,23,21,0.06)] dark:shadow-[0_18px_45px_rgba(0,0,0,0.45)] flex flex-col items-center gap-4"
            >
              <img
                src="/icon.png"
                alt="Alice&Bot"
                class="block dark:hidden w-12 h-12 anim-float object-contain"
              />
              <img
                src="/icon-dark.png"
                alt="Alice&Bot"
                class="hidden dark:block w-12 h-12 anim-float object-contain"
              />
              <div>
                <h1 class="text-xl font-bold tracking-tight">
                  What's your name?
                </h1>
                <p class="text-xs text-[#78736a] dark:text-[#8c867c] mt-1">
                  ${roomInviteState.pendingJoin
                    ? roomJoinContextLabel(
                      roomInviteState.pendingJoin.payload.title,
                    )
                    : (inviteContextLabel(q["chatWith"], q["topic"]) ??
                      "Local keypair · No email or phone")}
                </p>
              </div>
              <div class="w-full flex flex-col gap-3 mt-1">
                <input
                  class="${inputStyle + " w-full text-center"}"
                  placeholder="Display name"
                  .value="${loginDisplayName}"
                  @input="${(e: Event) => {
                    loginDisplayName = (e.target as HTMLInputElement).value;
                  }}"
                  @keydown="${(e: KeyboardEvent) => {
                    if (
                      e.key === "Enter" && loginDisplayName.trim()
                    ) createIdentityWithName(loginDisplayName);
                  }}"
                />
                <button
                  type="button"
                  class="${buttonClass("default", "default", "w-full h-11")}"
                  ?disabled="${loginCreatingIdentity}"
                  @click="${() => createIdentityWithName(loginDisplayName)}"
                >
                  ${loginCreatingIdentity ? "Creating..." : "Continue"}
                </button>
                <div class="flex items-center justify-center pt-0.5">
                  <input
                    id="storeInBrowser0"
                    type="checkbox"
                    .checked="${loginStoreInBrowser}"
                    @change="${(e: Event) => {
                      loginStoreInBrowser =
                        (e.target as HTMLInputElement).checked;
                    }}"
                    class="mr-2 accent-[#181715] dark:accent-[#f3f1ea]"
                  />
                  <label for="storeInBrowser0" class="${labelSmallStyle}">${storeCredentialsLabel}</label>
                </div>
              </div>
              <button type="button" class="${buttonClass(
                "link",
                "sm",
                "h-auto py-0 text-xs",
              )}" @click="${goToExisting}">
                I already have an account
              </button>
            </div>
            <p
              class="text-[11px] text-[#78736a] dark:text-[#8c867c] text-center mt-4 max-w-xs">
              By continuing, you agree to the
              <a
                href="${termsPath}"
                target="_blank"
                rel="noopener noreferrer"
                class="${legalLinkClass}"
              >Terms of Service</a>
              and
              <a
                href="${privacyPath}"
                target="_blank"
                rel="noopener noreferrer"
                class="${legalLinkClass}"
              >Privacy Policy</a>.
            </p>
            ${retentionNotice("text-[11px] mt-1.5 max-w-xs")}
          </div>
        `
        : html`
        `} ${loginShowForm === "existing"
        ? html`
          <div class="flex flex-col items-center flex-grow justify-center px-4 pb-12">
            <div
              class="anim-rise w-full max-w-md bg-white/90 dark:bg-[#151513]/95 backdrop-blur-xs border border-[#e7e4dc] dark:border-[#262521] rounded-3xl p-6 sm:p-7 shadow-[0_18px_45px_rgba(24,23,21,0.06)] dark:shadow-[0_18px_45px_rgba(0,0,0,0.45)]"
            >
              ${existingUserForm()}
              <div class="text-center">
                <button type="button" class="${buttonClass(
                  "link",
                  "sm",
                  "h-auto py-0 text-xs",
                )}" @click="${goToNewIdentity}">
                  ← Create new identity
                </button>
              </div>
            </div>
            <p
              class="text-[11px] text-[#78736a] dark:text-[#8c867c] text-center mt-4 max-w-xs">
              <a
                href="${privacyPath}"
                target="_blank"
                rel="noopener noreferrer"
                class="${legalLinkClass}"
              >Privacy Policy</a>
              ·
              <a
                href="${termsPath}"
                target="_blank"
                rel="noopener noreferrer"
                class="${legalLinkClass}"
              >Terms of Service</a>
            </p>
          </div>
        `
        : html`
        `}
    </div>
  `;
};

// --- Desktop sidebar ---

const desktopSidebar = () => {
  const { activeUnreadChats } = unreadSummary();
  const sidebarButtonClass = (v: View) =>
    `relative w-12 h-12 rounded-2xl font-bold transition-all duration-150 flex items-center justify-center ${
      view === v
        ? "bg-white text-[#181715] dark:bg-[#24231f] dark:text-[#f3f1ea] shadow-2xs"
        : "text-[#66625b] dark:text-[#9c968c] hover:bg-[#e9e5dc]/80 dark:hover:bg-[#1c1b18] hover:text-[#181715] dark:hover:text-[#f3f1ea]"
    }`;
  return html`
    <div
      class="w-16 border-r border-[#e5e1d6] dark:border-[#24231f] bg-[#f2efe8] dark:bg-[#111110] flex flex-col items-center py-5 gap-2.5 shrink-0 overflow-hidden"
    >
      <button
        type="button"
        class="${sidebarButtonClass("chats")}"
        @click="${() => setView_("chats")}"
        title="Messages"
      >
        ${view === "chats" ? chatIconFilled : chatIcon}
        ${activeUnreadChats > 0
          ? html`
            <span
              data-testid="nav-unread-badge"
              aria-label="${activeUnreadChats === 1
                ? "1 unread chat"
                : `${activeUnreadChats} unread chats`}"
              class="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526] text-[11px] font-bold leading-none tabular-nums ring-2 ring-[#f2efe8] dark:ring-[#111110]"
            >${formatUnreadBadgeLabel(activeUnreadChats)}</span>
          `
          : nothing}
      </button>
      <button
        type="button"
        class="${sidebarButtonClass("identity")}"
        @click="${() => setView_("identity")}"
        title="Settings"
      >
        ${settingsIcon}
      </button>
      <div class="flex-grow"></div>
      <button
        type="button"
        data-testid="shortcuts-button"
        class="${buttonClass("ghost", "icon", "w-12 h-12")}"
        title="${`Keyboard shortcuts (${
          isMacPlatform() ? "⌘/" : "Ctrl+/"
        } or ?)`}"
        aria-label="Keyboard shortcuts"
        @click="${() => {
          shortcutsModalOpen = !shortcutsModalOpen;
          rerenderChat();
        }}"
      >
        ${keyboardSvg}
      </button>
      <button
        type="button"
        class="${buttonClass("ghost", "icon", "w-12 h-12")}"
        title="${currentDark ? "Switch to light mode" : "Switch to dark mode"}"
        @click="${toggleDark}"
      >
        ${currentDark ? sunSvg : moonSvg}
      </button>
    </div>
  `;
};

// --- Chat panel (renders connected-chat custom element) ---

const closeConversation = () => {
  const canPopInitialChat = currentIsMobile &&
    initialChatCloseWatcher !== null &&
    selectedConversation !== null &&
    view === "chats" &&
    hasChatListBackState(globalThis.history.state);
  destroyInitialChatCloseWatcher();
  blurActiveInputOnMobile();
  if (canPopInitialChat) {
    if (mobileSwipeBack.isClosing()) return;
    globalThis.history.back();
    return;
  }
  if (currentIsMobile && selectedConversation && view === "chats") {
    if (mobileSwipeBack.isClosing()) return;
    mobileSwipeBackState.skipUrlSync = false;
    mobileSwipeBack.animateClose();
    return;
  }
  view = "chats";
  selectedConversation = null;
  openChatUnreadBanner = null;
  syncUrlFromState();
  rerenderChat();
};

const handleNewThread = (newConversationId: string) => {
  selectConversation(newConversationId);
};

const handleChatWith = async (publicSignKey: string) => {
  if (!credentials || !conversations) return;
  const existing = conversations.find(
    isMatch(credentials.publicSignKey, publicSignKey),
  );
  if (existing) {
    selectConversation(existing.id);
    return;
  }
  try {
    const conversationId = await startConversation(credentials, publicSignKey);
    if (conversationId) {
      view = "chats";
      rerenderChat();
    }
  } catch (e) {
    console.error("Failed to start conversation with user", e);
  }
};

const installHeaderPillStyle =
  "px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[#181715] text-[#faf9f5] hover:bg-[#2c2a26] dark:bg-[#f3f1ea] dark:text-[#181715] dark:hover:bg-white transition-colors";

const handleChatInstallClick = () => {
  triggerPwaInstall({ stayOnPage: true }).then((res) => {
    if (res === "ios-instructions") {
      showToast(
        "Tap Share → Add to Home Screen to install Alice&Bot",
        "success",
      );
    } else if (res === "browser-menu") {
      showToast(
        "Tap browser menu (⋮) → Install app / Add to Home screen",
        "success",
      );
    }
  });
};

const pushBannerContainerStyle =
  "flex items-center justify-between gap-2 px-3.5 py-2 text-xs border-b bg-[#efede6] text-[#181715] border-[#e2ded3] dark:bg-[#1b1a17] dark:text-[#f3f1ea] dark:border-[#292824] flex-shrink-0";
const pushBannerEnableBtnStyle =
  "px-3 py-1 rounded-full font-semibold bg-[#181715] text-[#faf9f5] hover:bg-[#2c2a26] dark:bg-[#f3f1ea] dark:text-[#181715] dark:hover:bg-white transition-colors";
const pushBannerDismissBtnStyle =
  "px-1.5 py-0.5 rounded-full text-[#66625b] hover:bg-black/6 dark:text-[#9c968c] dark:hover:bg-white/10 transition-colors";
const pushDismissStorageKey = "alicebot_push_dismissed";
const pushNudgeState = { triggered: false };

const isPushBannerDismissed = () => {
  try {
    return globalThis.localStorage?.getItem(pushDismissStorageKey) === "1";
  } catch {
    return false;
  }
};

const dismissPushBanner = () => {
  pushNudgeState.triggered = false;
  try {
    globalThis.localStorage?.setItem(pushDismissStorageKey, "1");
  } catch {
    // ignore storage errors
  }
  rerenderChat();
};

const formatPushError = (e: unknown) =>
  e instanceof Error && e.message
    ? e.message
    : "Failed to enable notifications";

const enablePushFromBanner = () => {
  if (!credentials) return;
  toastPromise(registerPush(credentials), {
    loading: "Enabling notifications\u2026",
    success: "Notifications enabled",
    error: formatPushError,
  }).then(() => {
    pushNudgeState.triggered = false;
    updateNotificationPrefs({ enabled: true });
    refreshPushStatus();
  }).catch(() => {
    refreshPushStatus();
    rerenderChat();
  });
};

const sendPendingMcpPair = async () => {
  if (
    !credentials ||
    !selectedConversation ||
    !pendingMcpPair.code ||
    pendingMcpPair.sending
  ) {
    return;
  }
  const code = pendingMcpPair.code;
  const conversation = selectedConversation;
  pendingMcpPair.sending = true;
  rerenderChat();
  try {
    await sendMessage({
      credentials,
      conversation,
      message: { type: "text", text: code },
    });
    pendingMcpPair.code = null;
    pendingMcpPair.conversationId = null;
    showToast("Pairing code sent", "success");
  } catch (e) {
    console.error("Failed to send MCP pairing code", e);
    showToast("Failed to send pairing code", "error");
  } finally {
    pendingMcpPair.sending = false;
    rerenderChat();
  }
};

const dismissMcpPairBanner = () => {
  pendingMcpPair.code = null;
  pendingMcpPair.conversationId = null;
  pendingMcpPair.sending = false;
  resetRoomInviteState();
  rerenderChat();
};

const mcpPairBanner = () => {
  if (
    !credentials ||
    !pendingMcpPair.code ||
    pendingMcpPair.conversationId !== selectedConversation
  ) {
    return nothing;
  }
  return html`
    <div class="${pushBannerContainerStyle}" data-testid="mcp-pair-banner">
      <span>Pair this device with your MCP session</span>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <button
          type="button"
          class="${pushBannerEnableBtnStyle}"
          ?disabled="${pendingMcpPair.sending}"
          @click="${sendPendingMcpPair}"
        >
          ${pendingMcpPair.sending ? "Pairing..." : "Pair Device"}
        </button>
        <button
          type="button"
          class="${pushBannerDismissBtnStyle}"
          aria-label="Dismiss MCP pairing prompt"
          @click="${dismissMcpPairBanner}"
        >
          ✕
        </button>
      </div>
    </div>
  `;
};

const pushPromptBanner = () => {
  if (!pushNudgeState.triggered || !credentials || isPushBannerDismissed()) {
    return nothing;
  }
  const canWebPush = "serviceWorker" in navigator &&
    "PushManager" in globalThis && "Notification" in globalThis;
  if (canWebPush && globalThis.Notification.permission === "default") {
    return html`
      <div class="${pushBannerContainerStyle}" data-testid="push-prompt-banner">
        <span>Get notified when replies arrive</span>
        <div class="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            class="${pushBannerEnableBtnStyle}"
            @click="${enablePushFromBanner}"
          >
            Enable
          </button>
          <button
            type="button"
            class="${pushBannerDismissBtnStyle}"
            aria-label="Dismiss notification prompt"
            @click="${dismissPushBanner}"
          >
            ✕
          </button>
        </div>
      </div>
    `;
  }
  if (isIosDevice() && !isStandaloneApp() && !canWebPush) {
    return html`
      <div class="${pushBannerContainerStyle}" data-testid="ios-push-hint-banner">
        <span>Tap Share → Add to Home Screen to enable push notifications</span>
        <button
          type="button"
          class="${pushBannerDismissBtnStyle}"
          aria-label="Dismiss notification hint"
          @click="${dismissPushBanner}"
        >
          ✕
        </button>
      </div>
    `;
  }
  return nothing;
};

const toggleActiveConversationMute = () => {
  if (selectedConversation) toggleConversationMute(selectedConversation);
};

const chatPanelTemplate = () => {
  if (!credentials || !selectedConversation) {
    return html`
      <div class="surface-dots flex flex-col flex-grow min-h-0">
        ${emptyChatsView(undefined, () => setView_("new_chat"))}
      </div>
    `;
  }
  const activeConvId = selectedConversation;
  const activeConv = conversations?.find((c) => c.id === activeConvId) ?? null;
  const showInlineRoomSetup = shouldAutoShowRoomSetup({
    conversation: activeConv,
    dismissedConversationIds: dismissedRoomBannerIds,
    modalOpen: roomInviteState.modalConvId === activeConvId,
  });
  if (showInlineRoomSetup && activeConv) {
    const targetTitle = activeConv.title.trim();
    const cached = roomInviteCache.get(activeConvId);
    if (
      (!cached || cached.roomTitle !== targetTitle) &&
      !roomInviteLoadingIds.has(activeConvId) &&
      !roomInviteErrors.has(activeConvId)
    ) {
      queueMicrotask(() => ensureRoomInvite(activeConvId, targetTitle));
    }
  }
  const inlineRoomBanner = showInlineRoomSetup
    ? roomSetupCard({
      mode: "inline",
      ...roomSetupPropsFor(
        activeConvId,
        () => dismissInlineRoomSetup(activeConvId),
      ),
    })
    : nothing;
  const otherUnreadCount = currentIsMobile
    ? (conversations ?? []).filter(
      (c) =>
        c.id !== activeConvId && !isArchived(c) && unreadStatusFor(c).isUnread,
    ).length
    : 0;
  return html`
    ${mcpPairBanner()}
    ${pushPromptBanner()}
    <alice-connected-chat
      style="${"display:flex;flex-direction:column;flex:1 1 0%;min-height:0;min-width:0;max-width:100%;width:100%;overflow:hidden"}"
      .credentials="${credentials}"
      .conversationId="${selectedConversation}"
      .initialConversation="${activeConv}"
      .darkModeOverride="${currentDark}"
      .disableAutoFocus="${isMobileOrTouch()}"
      .onBack="${currentIsMobile ? closeConversation : undefined}"
      .onClose="${currentIsMobile ? undefined : closeConversation}"
      .onChatWith="${handleChatWith}"
      .onNewThread="${handleNewThread}"
      .enableVoiceCall="${true}"
      .enableNotificationSound="${false}"
      .notificationsMuted="${isConversationMuted(activeConvId)}"
      .onToggleNotificationsMute="${toggleActiveConversationMute}"
      .onOpenRoomInvite="${() => openRoomInviteModal(activeConvId)}"
      .roomBanner="${inlineRoomBanner}"
      .unreadDividerAfterTimestamp="${openChatUnreadBanner?.conversationId ===
          selectedConversation
        ? openChatUnreadBanner.readAtBeforeOpen
        : undefined}"
      .otherUnreadCount="${otherUnreadCount}"
      @message-sent="${(e: Event) => {
        const detail = e instanceof CustomEvent ? e.detail : undefined;
        const sentConvId = typeof detail?.conversationId === "string"
          ? detail.conversationId
          : selectedConversation;
        const sentTs = typeof detail?.timestamp === "number"
          ? detail.timestamp
          : Date.now();
        if (sentConvId) {
          if (conversations) {
            conversations = sortConversations(
              conversations.map((c) =>
                c.id === sentConvId
                  ? { ...c, updatedAt: Math.max(c.updatedAt ?? 0, sentTs) }
                  : c
              ),
            );
          }
          markConversationAsRead(sentConvId, sentTs);
          if (openChatUnreadBanner?.conversationId === sentConvId) {
            openChatUnreadBanner = null;
          }
        }
        if (!pushNudgeState.triggered && !isPushBannerDismissed()) {
          pushNudgeState.triggered = true;
        }
        rerenderChat();
      }}"
      @conversation-renamed="${(e: Event) => {
        const detail = e instanceof CustomEvent ? e.detail : undefined;
        if (
          typeof detail?.conversationId === "string" &&
          typeof detail?.title === "string" &&
          conversations
        ) {
          const convId = detail.conversationId;
          const nextTitle = detail.title;
          conversations = conversations.map((c) =>
            c.id === convId ? { ...c, title: nextTitle } : c
          );
          if (credentials) {
            writeCachedConversations(credentials.publicSignKey, conversations);
          }
          roomInviteCache.delete(convId);
          if (roomInviteState.modalConvId === convId) {
            ensureRoomInvite(convId, nextTitle, true);
          }
          rerenderChat();
        }
      }}"
      @import-identity-success="${(e: Event) => {
        const detail = e instanceof CustomEvent ? e.detail : undefined;
        const imported = detail?.credentials;
        if (isValidCredentials(imported)) {
          localStorage.setItem(
            "alicebot_credentials",
            JSON.stringify(imported),
          );
          setCredentials_(imported);
          showToast("Credentials imported", "success");
        }
      }}"
    ></alice-connected-chat>
  `;
};

const renderChatPanel = (container: HTMLElement) => {
  if (container.id !== "mobile-chat-panel") {
    container.style.cssText =
      "display:flex;flex-direction:column;flex:1 1 0%;min-height:0;min-width:0;max-width:100%;width:100%;overflow:hidden";
  }
  render(chatPanelTemplate(), container);
};

// --- Mobile view ---

const mobileNavTabClass =
  "group flex-1 min-h-[56px] py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors select-none active:opacity-80";

const mobileNavPillClass = (active: boolean) =>
  `relative w-16 h-8 rounded-full flex items-center justify-center transition-colors ${
    active
      ? "bg-[#e4dfd2] text-[#181715] dark:bg-[#2a2924] dark:text-[#f3f1ea]"
      : "text-[#59554d] dark:text-[#a8a298] group-hover:bg-[#efede6] dark:group-hover:bg-[#1f1e1b]"
  }`;

const mobileNavLabelClass = (active: boolean) =>
  `text-xs leading-tight tracking-[0.01em] ${
    active
      ? "font-semibold text-[#181715] dark:text-[#f3f1ea]"
      : "font-medium text-[#59554d] dark:text-[#a8a298]"
  }`;

const archivedToggleBar = () => {
  const archivedUnread = unreadSummary().archivedUnreadChats;
  return html`
    <div
      class="border-t border-[#ece8df] dark:border-[#22211d] bg-[#faf9f5] dark:bg-[#141412] flex-shrink-0"
    >
      <button
        type="button"
        class="w-full px-4 py-3 min-h-[48px] text-[15px] font-medium text-[#181715] dark:text-[#f3f1ea] hover:bg-[#efede6] dark:hover:bg-[#1c1b18] active:bg-[#e5e1d6] dark:active:bg-[#24231f] transition-colors flex items-center justify-between gap-3"
        @click="${() => setShowArchived(!showArchived)}"
      >
        <span class="inline-flex items-center gap-3 min-w-0">
          ${!showArchived
            ? html`
              <span class="text-[#59554d] dark:text-[#a8a298] shrink-0">
                ${archiveRowSvg}
              </span>
            `
            : nothing}
          <span class="truncate">${showArchived
            ? "← Active Chats"
            : "Archived"}</span>
        </span>
        ${!showArchived && archivedUnread > 0
          ? html`
            <span
              data-testid="archived-unread-badge"
              class="inline-flex items-center justify-center min-w-[1.375rem] h-[1.375rem] px-1.5 rounded-full bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526] text-xs font-bold leading-none tabular-nums shrink-0"
            >${formatUnreadBadgeLabel(archivedUnread)}</span>
          `
          : nothing}
      </button>
    </div>
  `;
};

const mobileBottomNav = () => {
  const { activeUnreadChats } = unreadSummary();
  const isChatsActive = view === "chats";
  const isNewActive = view === "new_chat";
  const isSettingsActive = view === "identity";
  return html`
    <nav
      aria-label="Primary navigation"
      data-testid="mobile-bottom-nav"
      class="border-t border-[#e5e1d6] dark:border-[#24231f] px-2 pt-2 bg-[#faf9f5] dark:bg-[#141412] flex items-stretch gap-1 flex-shrink-0"
      style="padding-bottom:calc(0.5rem + env(safe-area-inset-bottom, 0px))"
    >
      <button
        type="button"
        aria-current="${isChatsActive ? "page" : "false"}"
        class="${mobileNavTabClass}"
        @click="${() => setView_("chats")}"
      >
        <span class="${mobileNavPillClass(isChatsActive)}">
          ${isChatsActive ? chatIconFilled : chatIcon}
          ${activeUnreadChats > 0
            ? html`
              <span
                data-testid="nav-unread-badge"
                aria-label="${activeUnreadChats === 1
                  ? "1 unread chat"
                  : `${activeUnreadChats} unread chats`}"
                class="${`absolute -top-0.5 right-2.5 inline-flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 rounded-full text-[11px] font-bold leading-none tabular-nums bg-[#2563eb] text-white dark:bg-[#60a5fa] dark:text-[#0d1526] ring-2 ${
                  isChatsActive
                    ? "ring-[#e4dfd2] dark:ring-[#2a2924]"
                    : "ring-[#faf9f5] dark:ring-[#141412]"
                }`}"
              >${formatUnreadBadgeLabel(activeUnreadChats)}</span>
            `
            : nothing}
        </span>
        <span class="${mobileNavLabelClass(isChatsActive)}">Chats</span>
      </button>
      <button
        type="button"
        aria-current="${isNewActive ? "page" : "false"}"
        class="${mobileNavTabClass}"
        @click="${() => setView_("new_chat")}"
      >
        <span class="${mobileNavPillClass(isNewActive)}">
          ${newChatIcon}
        </span>
        <span class="${mobileNavLabelClass(isNewActive)}">New</span>
      </button>
      <button
        type="button"
        aria-current="${isSettingsActive ? "page" : "false"}"
        class="${mobileNavTabClass}"
        @click="${() => setView_("identity")}"
      >
        <span class="${mobileNavPillClass(isSettingsActive)}">
          ${settingsIcon}
        </span>
        <span class="${mobileNavLabelClass(isSettingsActive)}">Settings</span>
      </button>
      <button
        type="button"
        class="${mobileNavTabClass}"
        aria-label="${currentDark
          ? "Switch to light mode"
          : "Switch to dark mode"}"
        title="${currentDark ? "Switch to light mode" : "Switch to dark mode"}"
        @click="${toggleDark}"
      >
        <span class="${mobileNavPillClass(false)}">
          ${currentDark ? sunSvg : moonSvg}
        </span>
        <span class="${mobileNavLabelClass(false)}">${currentDark
          ? "Light"
          : "Dark"}</span>
      </button>
    </nav>
  `;
};

const mobileChatsListView = () =>
  html`
    <div
      class="flex flex-col w-full h-full overflow-hidden bg-[#faf9f5] dark:bg-[#141412]">
      ${view === "chats"
        ? isInSelectionMode() ? chatSelectionHeader() : html`
          <div
            class="px-4 pt-4 pb-2 bg-[#faf9f5] dark:bg-[#141412] flex items-center justify-between gap-2 flex-shrink-0"
          >
            ${logoTemplate(goHome)}
            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="mobile-new-room-button"
                class="${sidebarNewRoomButtonClass}"
                ?disabled="${roomInviteState.newRoomInFlight}"
                @click="${() => createNewRoom()}"
                title="New Room"
              >
                ${newRoomIcon}
                <span>New Room</span>
              </button>
              ${canInstallPwa()
                ? html`
                  <button
                    type="button"
                    class="${installHeaderPillStyle}"
                    @click="${handleChatInstallClick}"
                  >
                    Install App
                  </button>
                `
                : nothing}
            </div>
          </div>
        `
        : html`
        `} ${view === "new_chat"
        ? html`
          <div
            class="px-4 py-3.5 border-b border-[#e5e1d6] dark:border-[#24231f] bg-[#faf9f5] dark:bg-[#141412] flex-shrink-0"
          >
            <h2 class="text-base font-semibold tracking-tight">New Chat</h2>
          </div>
        `
        : html`
        `} ${view === "identity"
        ? html`
          <div
            class="px-4 py-3.5 border-b border-[#e5e1d6] dark:border-[#24231f] bg-[#faf9f5] dark:bg-[#141412] flex-shrink-0"
          >
            <h2 class="text-base font-semibold tracking-tight">Settings</h2>
          </div>
        `
        : html`
        `} ${view === "chats"
        ? html`
          <div class="px-3 py-2 bg-[#faf9f5] dark:bg-[#141412] flex-shrink-0">
            <div class="relative">
              <span
                class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#59554d] dark:text-[#b5afa5]"
              >${searchSvg}</span>
              <input
                type="text"
                placeholder="Search chats..."
                .value="${searchQuery}"
                @input="${(e: Event) => {
                  searchQuery = (e.target as HTMLInputElement).value;
                  syncPreviewTargets();
                  rerenderChat();
                }}"
                class="${chatsSearchInputClass("pr-4")}"
              />
            </div>
          </div>
          ${folderTabsBar()}
        `
        : html`
        `}
      <div
        class="flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col ${view ===
            "chats"
          ? "bg-[#faf9f5] dark:bg-[#141412]"
          : "surface-dots"}"
      >
        <div
          data-testid="chats-list-scroll"
          data-overscroll-state="idle"
          class="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain min-h-0 min-w-0 ${view ===
              "chats"
            ? "bg-[#faf9f5] dark:bg-[#141412]"
            : "surface-dots"}"
          style="${scrollbarStyle()}"
          @touchstart="${chatsListOverscroll.onTouchStart}"
          @touchmove="${chatsListOverscroll.onTouchMove}"
          @touchend="${chatsListOverscroll.onTouchEnd}"
          @touchcancel="${chatsListOverscroll.onTouchCancel}"
        >
          ${view === "chats"
            ? openChats(searchQuery, () => setView_("new_chat"))
            : html`
            `} ${view === "new_chat"
            ? newChatScreen(() => setView_("chats"))
            : html`
            `} ${view === "identity"
            ? html`
              <div class="p-4">${yourKey()}</div>
            `
            : html`
            `}
        </div>
      </div>
      ${view === "chats" ? archivedToggleBar() : nothing} ${mobileBottomNav()}
    </div>
  `;

const mobileChatView = () => {
  if (!selectedConversation || view !== "chats") {
    return nothing;
  }
  return html`
    <div
      id="mobile-chat-scrim"
      class="mobile-chat-scrim"
      aria-hidden="true"
    ></div>
    <div
      id="mobile-chat-panel"
      class="mobile-chat-panel"
      data-swipe-back-state="idle"
      @touchstart="${mobileSwipeBack.onTouchStart}"
      @touchmove="${mobileSwipeBack.onTouchMove}"
      @touchend="${mobileSwipeBack.onTouchEnd}"
      @touchcancel="${mobileSwipeBack.onTouchCancel}"
    ></div>
  `;
};

// --- Desktop view ---

const focusActiveComposer = () => {
  const el = document.querySelector("#desktop-chat-panel alice-connected-chat");
  if (el instanceof ConnectedChat) el.focusInput();
};

const scrollConversationItemIntoView = (convId: string) => {
  const item = document.querySelector(`[data-conversation-id="${convId}"]`);
  item?.scrollIntoView({ block: "nearest" });
};

type SidebarSearchTarget =
  | { kind: "folder"; id: string }
  | { kind: "conv"; id: string };

const scrollSidebarSearchTargetIntoView = (target: SidebarSearchTarget) => {
  const selector = target.kind === "folder"
    ? `[data-testid="folder-list-item"][data-folder-id="${target.id}"]`
    : `[data-conversation-id="${target.id}"]`;
  document.querySelector(selector)?.scrollIntoView({ block: "nearest" });
};

const handleDesktopSearchKeydown = (e: KeyboardEvent) => {
  const folderTargets: SidebarSearchTarget[] = visibleSidebarFolders(
    searchQuery,
  ).map((folder) => ({ kind: "folder", id: folder.id }));
  const convTargets: SidebarSearchTarget[] = visibleConversations(searchQuery)
    .map((conv) => ({ kind: "conv", id: conv.id }));
  const list = [...folderTargets, ...convTargets];
  if (e.key === "ArrowDown") {
    if (list.length > 0) {
      e.preventDefault();
      searchHighlightIndex = (searchHighlightIndex + 1) % list.length;
      rerenderChat();
      scrollSidebarSearchTargetIntoView(list[searchHighlightIndex]);
    }
    return;
  }
  if (e.key === "ArrowUp") {
    if (list.length > 0) {
      e.preventDefault();
      searchHighlightIndex = (searchHighlightIndex - 1 + list.length) %
        list.length;
      rerenderChat();
      scrollSidebarSearchTargetIntoView(list[searchHighlightIndex]);
    }
    return;
  }
  if (e.key === "Enter") {
    const target = list[searchHighlightIndex] ?? list[0];
    if (target) {
      e.preventDefault();
      searchQuery = "";
      searchHighlightIndex = 0;
      if (target.kind === "folder") {
        selectFolder(target.id);
        return;
      }
      searchInputFocused = false;
      syncPreviewTargets();
      selectConversation(target.id);
      requestAnimationFrame(() => {
        scrollConversationItemIntoView(target.id);
        focusActiveComposer();
      });
    }
    return;
  }
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    searchQuery = "";
    searchHighlightIndex = 0;
    searchInputFocused = false;
    syncPreviewTargets();
    if (e.target instanceof HTMLElement) e.target.blur();
    rerenderChat();
    focusActiveComposer();
  }
};

const desktopChatsPanelStyle =
  "display:flex;flex:0 0 clamp(320px, 24vw, 460px);flex-direction:column;overflow:hidden";

const desktopChatsView = () => {
  const searchHint = isMacPlatform() ? "⌘K" : "Ctrl K";
  return html`
    <div
      style="${desktopChatsPanelStyle}"
      class="border-r border-[#e5e1d6] dark:border-[#24231f] bg-[#faf9f5] dark:bg-[#141412]"
    >
      ${isInSelectionMode() ? chatSelectionHeader() : html`
        <div class="px-4 pt-4 pb-2">
          <div
            style="display:flex;align-items:center;gap:8px;justify-content:space-between"
          >
            <div style="display:flex;align-items:center">${logoTemplate(
              goHome,
            )}</div>
            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="sidebar-new-room-button"
                class="${sidebarNewRoomButtonClass}"
                ?disabled="${roomInviteState.newRoomInFlight}"
                @click="${() => createNewRoom()}"
                title="New Room"
              >
                ${newRoomIcon}
                <span>New Room</span>
              </button>
              <button
                type="button"
                class="w-10 h-10 flex items-center justify-center bg-[#eae7de] hover:bg-[#dfd9cc] dark:bg-[#24231f] dark:hover:bg-[#2e2d28] text-[#181715] dark:text-[#f3f1ea] rounded-full transition-colors flex-shrink-0"
                @click="${() => setView_("new_chat")}"
                title="New Chat"
              >
                ${newChatIcon}
              </button>
            </div>
          </div>
        </div>
      `}
      <div class="px-3 py-2">
        <div class="relative">
          <span
            class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#59554d] dark:text-[#b5afa5]"
          >${searchSvg}</span>
          <input
            id="desktop-chat-search"
            data-testid="chat-search-input"
            type="text"
            placeholder="Search chats..."
            .value="${searchQuery}"
            @focus="${() => {
              searchInputFocused = true;
              searchHighlightIndex = 0;
              rerenderChat();
            }}"
            @blur="${() => {
              searchInputFocused = false;
              rerenderChat();
            }}"
            @input="${(e: Event) => {
              searchQuery = (e.target as HTMLInputElement).value;
              searchHighlightIndex = 0;
              syncPreviewTargets();
              rerenderChat();
            }}"
            @keydown="${handleDesktopSearchKeydown}"
            class="${chatsSearchInputClass("pr-14")}"
          />
          ${!searchQuery
            ? html`
              <button
                type="button"
                data-testid="open-command-palette-button"
                title="${`Quick switcher (${searchHint})`}"
                aria-label="${`Open quick switcher (${searchHint})`}"
                @click="${() => openCommandPalette()}"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#ddd8ca] hover:bg-[#d2ccbc] dark:bg-[#35332d] dark:hover:bg-[#413f38] text-[#45413b] dark:text-[#cbc5bb] transition-colors"
              >${searchHint}</button>
            `
            : nothing}
        </div>
      </div>
      ${folderTabsBar()}
      <div
        style="display:flex;flex-grow:1;flex-direction:column;min-height:0;min-width:0;overflow:hidden"
      >
        <div
          data-testid="chats-list-scroll"
          data-overscroll-state="idle"
          style="display:flex;flex-grow:1;flex-direction:column;overflow-y:auto;overflow-x:hidden;overscroll-behavior-y:contain;min-height:0;min-width:0;padding-top:4px;${scrollbarStyle()}"
          @touchstart="${chatsListOverscroll.onTouchStart}"
          @touchmove="${chatsListOverscroll.onTouchMove}"
          @touchend="${chatsListOverscroll.onTouchEnd}"
          @touchcancel="${chatsListOverscroll.onTouchCancel}"
        >
          ${openChats(searchQuery, () => setView_("new_chat"))}
        </div>
      </div>
      ${archivedToggleBar()}
    </div>
  `;
};

const desktopContentArea = () => {
  if (view === "chats") {
    return html`
      ${desktopChatsView()}
      <div
        style="display:flex;flex:1 1 0;flex-direction:column;min-width:0;overflow:hidden"
        id="desktop-chat-panel"
      ></div>
    `;
  }
  if (view === "new_chat") {
    return html`
      <div style="display:flex;flex-grow:1;flex-direction:column"
        class="surface-dots">
        <div
          class="px-5 py-3.5 border-b border-[#e5e1d6] dark:border-[#24231f] bg-[#faf9f5] dark:bg-[#141412]"
        >
          <h2 class="text-base font-semibold tracking-tight">New Chat</h2>
        </div>
        <div
          class="p-4"
          style="display:flex;flex-grow:1;flex-direction:column;align-items:center;justify-content:center"
        >
          <div style="max-width:460px;width:100%">${newChatScreen(() =>
            setView_("chats")
          )}</div>
        </div>
      </div>
    `;
  }
  return html`
    <div style="display:flex;flex-grow:1;flex-direction:column"
      class="surface-dots">
      <div
        class="px-5 py-3.5 border-b border-[#e5e1d6] dark:border-[#24231f] bg-[#faf9f5] dark:bg-[#141412]"
      >
        <h2 class="text-base font-semibold tracking-tight">Settings</h2>
      </div>
      <div
        class="p-6 sm:p-8 overflow-y-auto"
        style="display:flex;flex-grow:1;flex-direction:column;align-items:center;justify-content:flex-start;${scrollbarStyle()}"
      >
        <div class="anim-rise" style="max-width:560px;width:100%">${yourKey()}</div>
      </div>
    </div>
  `;
};

// --- Logged-in messenger ---

const mobileMessengerStack = () => {
  const hasMobileChat = Boolean(selectedConversation) && view === "chats";
  const listObscured = hasMobileChat && !mobileSwipeBack.isClosing();
  return html`
    <div class="mobile-messenger-stack">
      <div
        id="mobile-chats-list-layer"
        class="mobile-chats-list-layer"
        data-chat-open="${listObscured ? "true" : "false"}"
        ?inert="${listObscured}"
      >
        ${mobileChatsListView()}
      </div>
      ${mobileChatView()}
    </div>
  `;
};

const loggedInMessenger = () =>
  html`
    <div
      class="flex flex-row h-full w-full overflow-hidden"
      style="min-height:0;min-width:0"
    >
      ${!currentIsMobile ? desktopSidebar() : html`
      `} ${currentIsMobile ? mobileMessengerStack() : html`
      `} ${!currentIsMobile
        ? html`
          <div
            style="display:flex;flex-grow:1;flex-direction:row;min-width:0;overflow:hidden"
          >
            ${desktopContentArea()}
          </div>
        `
        : html`
        `}
    </div>
  `;

// --- Main template ---

const messengerSplash = () =>
  html`
    <div class="app-splash" data-testid="app-splash" aria-label="Loading Alice&Bot">
      <img
        src="/icon.png"
        alt="Alice&Bot"
        width="104"
        height="104"
        class="app-splash-logo app-splash-logo-light"
      />
      <img
        src="/icon-dark.png"
        alt="Alice&Bot"
        width="104"
        height="104"
        class="app-splash-logo app-splash-logo-dark"
      />
      <span class="app-splash-wordmark">Alice&Bot</span>
      <div class="app-splash-track" aria-hidden="true">
        <div class="app-splash-bar"></div>
      </div>
    </div>
  `;

const chatTemplate = (): TemplateResult =>
  html`
    <div class="${`flex flex-col w-full overflow-hidden ${textColorStyle}`}" style="height:var(--app-height, 100dvh)">
      ${!credentialsChecked ? messengerSplash() : html`
      `} ${credentialsChecked && !credentials ? messengerLogin() : html`
      `} ${credentialsChecked && credentials ? loggedInMessenger() : html`
      `} ${renameModalTemplate()} ${shortcutsModalTemplate()} ${roomSetupModalTemplate()} ${commandPaletteTemplate()} ${folderModalTemplate()} ${selectionFolderPickerTemplate()} ${chatActionMenuTemplate()}
    </div>
  `;

const notificationAckState: {
  lastRemoteAckKey: string;
  timers: ReturnType<typeof setTimeout>[];
} = {
  lastRemoteAckKey: "",
  timers: [],
};

const clearRemoteDismissTimer = () => {
  notificationAckState.timers.forEach((timer) => clearTimeout(timer));
  notificationAckState.timers = [];
};

const acknowledgeActiveConversation = (
  forceClearManual = false,
  forceRemote = false,
) => {
  if (!credentials || view !== "chats" || !selectedConversation) return;
  if (globalThis.document?.visibilityState === "hidden") return;
  const creds = credentials;
  const convId = selectedConversation;
  if (forceClearManual || !unreadState?.markedUnread[convId]) {
    markConversationAsRead(convId);
  }
  closeLocalNotificationsForConversation(convId).catch(() => {});
  const conv = conversations?.find((c) => c.id === convId);
  const preview = conversationPreviews[convId];
  const latestTimestamp = latestKnownConversationTimestamp(conv, preview);
  const plan = planRemoteNotificationDismiss({
    conversationId: convId,
    latestTimestamp,
    now: Date.now(),
    lastRemoteAckKey: notificationAckState.lastRemoteAckKey,
    forceRemote,
  });
  if (!plan.shouldDismiss) return;
  notificationAckState.lastRemoteAckKey = plan.ackKey;
  clearRemoteDismissTimer();
  const runDismiss = () => {
    if (
      credentials?.publicSignKey !== creds.publicSignKey ||
      selectedConversation !== convId ||
      globalThis.document?.visibilityState === "hidden"
    ) {
      return;
    }
    dismissConversationNotifications(creds, convId).catch(() => {});
  };
  plan.delaysMs.forEach((delayMs) => {
    if (delayMs <= 0) {
      runDismiss();
      return;
    }
    const timer = setTimeout(() => {
      notificationAckState.timers = notificationAckState.timers.filter(
        (t) => t !== timer,
      );
      runDismiss();
    }, delayMs);
    notificationAckState.timers = [...notificationAckState.timers, timer];
  });
};

const pendingNotificationScroll = { active: false };

const onWindowFocusOrVisible = () => {
  if (globalThis.document?.visibilityState === "hidden") return;
  const prevUnreadState = unreadState;
  acknowledgeActiveConversation(true, true);
  if (unreadState !== prevUnreadState) {
    rerenderChat();
  }
  if (pendingNotificationScroll.active) {
    pendingNotificationScroll.active = false;
    scrollActiveChatToBottom();
  }
};

const onMessengerKeydown = (e: KeyboardEvent) => {
  if (e.defaultPrevented) return;
  if (e.key === "Escape") {
    if (chatActionMenu) {
      e.preventDefault();
      closeChatActionMenu();
      return;
    }
    if (commandPalette.open) {
      e.preventDefault();
      if (paletteDrilledFolder()) {
        exitPaletteFolder();
      } else {
        closeCommandPalette(true);
      }
      return;
    }
    if (selectionFolderPickerOpen) {
      e.preventDefault();
      closeSelectionFolderPicker();
      return;
    }
    if (folderModal) {
      e.preventDefault();
      closeFolderModal();
      return;
    }
    if (roomInviteState.modalConvId) {
      e.preventDefault();
      closeRoomInviteModal();
      return;
    }
    if (shortcutsModalOpen) {
      e.preventDefault();
      closeShortcutsModal();
      return;
    }
    if (renameModalConvId) {
      e.preventDefault();
      closeRenameModal();
      return;
    }
    if (isInSelectionMode()) {
      e.preventDefault();
      clearChatSelection();
      return;
    }
    return;
  }
  if (!credentials || currentIsMobile) return;
  const action = classifyGlobalShortcut(e);
  if (!action) return;
  if (action.type === "toggle-shortcuts-help") {
    e.preventDefault();
    if (commandPalette.open) commandPalette = initialCommandPaletteState();
    shortcutsModalOpen = !shortcutsModalOpen;
    rerenderChat();
    return;
  }
  if (action.type === "focus-search") {
    e.preventDefault();
    if (commandPalette.open) {
      closeCommandPalette(true);
      return;
    }
    openCommandPalette();
    return;
  }
  if (action.type === "prev-thread" || action.type === "next-thread") {
    if (
      commandPalette.open || shortcutsModalOpen || renameModalConvId ||
      folderModal || roomInviteState.modalConvId
    ) {
      return;
    }
    if (view !== "chats") {
      view = "chats";
      syncUrlFromState();
    }
    const list = visibleConversations(searchQuery);
    const nextId = nextThreadId(
      list.map((c) => c.id),
      selectedConversation,
      action.type === "prev-thread" ? "prev" : "next",
    );
    if (nextId) {
      e.preventDefault();
      selectConversation(nextId);
      requestAnimationFrame(() => {
        scrollConversationItemIntoView(nextId);
        focusActiveComposer();
      });
    }
  }
};

const onServiceWorkerMessage = (event: MessageEvent) => {
  const data: unknown = event.data;
  if (typeof data !== "object" || data === null || !("type" in data)) return;
  if (
    data.type === "alice:select-conversation" &&
    "conversationId" in data &&
    typeof data.conversationId === "string"
  ) {
    if (globalThis.document?.visibilityState === "hidden") {
      pendingNotificationScroll.active = true;
    }
    view = "chats";
    selectConversation(data.conversationId);
    return;
  }
  if (
    data.type === "alice:mark-read" &&
    "conversationId" in data &&
    typeof data.conversationId === "string"
  ) {
    const readAt = "readAt" in data && typeof data.readAt === "number"
      ? data.readAt
      : Date.now();
    markConversationAsRead(data.conversationId, readAt);
    rerenderChat();
  }
};

// --- Init / teardown ---

const initLoggedInState = () => {
  if (!credentials) return;
  const activeCredentials = credentials;
  registerCredentials(activeCredentials);
  if (globalThis.localStorage?.getItem("alicebot_credentials")) {
    savePushCredentials(activeCredentials).catch(() => {});
  }
  unreadState = readUnreadState(activeCredentials.publicSignKey);
  if (unreadStorageUnsub) unreadStorageUnsub();
  unreadStorageUnsub = subscribeUnreadStateStorage(
    activeCredentials.publicSignKey,
    (next) => {
      unreadState = next;
      rerenderChat();
    },
  );
  const initialQueryConv = currentQuery()["c"];
  hintColdBootstrap(activeCredentials.publicSignKey, {
    includeConversations: true,
    ...(initialQueryConv ? { conversationId: initialQueryConv } : {}),
  });
  ensureInstantAuth(activeCredentials).catch(() => {});
  if (conversations === null) {
    conversations = readCachedConversations(activeCredentials.publicSignKey);
    if (conversations && !unreadState) {
      unreadState = seedUnreadState(
        null,
        activeCredentials.publicSignKey,
        conversations,
      );
      writeUnreadState(unreadState);
    }
  }
  if (previewsManager) previewsManager.unsubscribe();
  previewsManager = createConversationPreviewsManager(
    activeCredentials,
    (map) => {
      conversationPreviews = map;
      acknowledgeActiveConversation();
      rerenderChat();
    },
  );
  if (allTypingUnsub) allTypingUnsub();
  allTypingUnsub = subscribeAllTypingStates(
    activeCredentials,
    (map) => {
      typingByConversation = map;
      rerenderChat();
    },
  );
  syncPreviewTargets();
  if (conversationsUnsub) conversationsUnsub();
  conversationsUnsub = subscribeConversations(
    activeCredentials,
    (convs) => {
      if (convs === null && conversations !== null) return;
      if (convs) {
        syncMutedConversationsFromServer(activeCredentials, convs);
      }
      const nextConvs = convs
        ? applyPendingMuteOverrides(convs, activeCredentials.publicSignKey)
        : null;
      conversations = nextConvs;
      if (nextConvs && !unreadState) {
        unreadState = seedUnreadState(
          null,
          activeCredentials.publicSignKey,
          nextConvs,
        );
        writeUnreadState(unreadState);
      }
      writeCachedConversations(activeCredentials.publicSignKey, nextConvs);
      nextConvs?.forEach((conv) => {
        if (!isUnnamedConversation(conv.title)) return;
        conv.participants.forEach((p) => {
          if (p.publicSignKey !== activeCredentials.publicSignKey && !p.name) {
            subscribeName(p.publicSignKey);
          }
        });
      });
      syncPreviewTargets();
      acknowledgeActiveConversation();
      rerenderChat();
      handleChatWithInvite();
    },
  );
  subscribeYourKeyProfile(activeCredentials.publicSignKey);
  chatFolders = readCachedChatFolders(activeCredentials.publicSignKey);
  if (chatFoldersUnsub) chatFoldersUnsub();
  chatFoldersUnsub = subscribeChatFolders(activeCredentials, (folders) => {
    chatFolders = folders;
    if (activeFolderId && !folders.some((f) => f.id === activeFolderId)) {
      activeFolderId = null;
    }
    writeCachedChatFolders(activeCredentials.publicSignKey, folders);
    syncPreviewTargets();
    rerenderChat();
  });
  syncNotificationPrefsFromStore().then(() => {
    if (
      globalThis.Notification?.permission === "granted" &&
      notificationPrefsState.prefs.enabled
    ) {
      registerPush(activeCredentials)
        .then(() => refreshPushStatus())
        .catch(() => {});
    }
  });
};

const cleanup = () => {
  chatsListOverscroll.reset();
  rowSwipe.reset();
  mobileSwipeBack.reset();
  mobileSwipeBackState.skipUrlSync = false;
  pendingNotificationScroll.active = false;
  selectedChatIds.clear();
  pendingMuteChanges.clear();
  setActiveConversationGetter(null);
  syncFaviconDot(false);
  chatInitialized = false;
  chatContainer = null;
  if (viewportCleanup) {
    viewportCleanup();
    viewportCleanup = null;
  }
  if (overflowCleanup) {
    overflowCleanup();
    overflowCleanup = null;
  }
  if (conversationsUnsub) {
    conversationsUnsub();
    conversationsUnsub = null;
  }
  if (previewsManager) {
    previewsManager.unsubscribe();
    previewsManager = null;
  }
  if (allTypingUnsub) {
    allTypingUnsub();
    allTypingUnsub = null;
  }
  if (unreadStorageUnsub) {
    unreadStorageUnsub();
    unreadStorageUnsub = null;
  }
  conversationPreviews = {};
  typingByConversation = {};
  unreadState = null;
  openChatUnreadBanner = null;
  if (yourKeyProfileUnsub) {
    yourKeyProfileUnsub();
    yourKeyProfileUnsub = null;
  }
  if (chatFoldersUnsub) {
    chatFoldersUnsub();
    chatFoldersUnsub = null;
  }
  chatFolders = [];
  activeFolderId = null;
  showArchived = false;
  folderModal = null;
  chatActionMenu = null;
  selectionFolderPickerOpen = false;
  stopDepositPolling();
  nameUnsubs.forEach((unsub) => unsub());
  nameUnsubs.clear();
  nameCache.clear();
  notificationAckState.lastRemoteAckKey = "";
  clearRemoteDismissTimer();
  activeActionToastDismiss?.();
  destroyInitialChatCloseWatcher();
  resetRoomInviteState();
  globalThis.removeEventListener("popstate", onPopstate);
  globalThis.removeEventListener("hashchange", onHashchange);
  globalThis.removeEventListener("keydown", onMessengerKeydown);
  globalThis.removeEventListener("focus", onWindowFocusOrVisible);
  globalThis.document?.removeEventListener(
    "visibilitychange",
    onWindowFocusOrVisible,
  );
  globalThis.navigator?.serviceWorker?.removeEventListener(
    "message",
    onServiceWorkerMessage,
  );
};

export const chat = (): TemplateResult => {
  cleanup();
  onRouteLeave(cleanup);

  // Reset state for fresh render
  credentialsChecked = false;
  credentials = null;
  selectedConversation = null;
  view = "chats";
  conversations = null;
  conversationPreviews = {};
  typingByConversation = {};
  searchQuery = "";
  shortcutsModalOpen = false;
  commandPalette = initialCommandPaletteState();
  chatFolders = [];
  activeFolderId = null;
  showArchived = false;
  folderModal = null;
  chatActionMenu = null;
  selectionFolderPickerOpen = false;
  searchHighlightIndex = 0;
  searchInputFocused = false;
  initializedFromQuery = false;
  handledChatWith = null;
  chatWithInFlight = false;
  loginShowForm = null;
  loginDisplayName = "";
  loginCreatingIdentity = false;
  loginStoreInBrowser = true;
  loginExistingInput = "";
  newChatInput = "";
  paidInboxOpen = false;
  dangerZoneOpen = false;
  copiedPublicKey = false;
  qrDataUrl = null;
  qrTransferUrl = null;
  qrLoading = false;
  qrError = null;
  qrCopied = false;
  yourKeyProfile = null;
  yourKeyNameInput = "";
  yourKeyAliasInput = "";
  yourKeyBalanceData = null;
  yourKeyDepositData = null;
  yourKeyPriceTagInput = "0";
  yourKeyIncomingSaving = false;
  yourKeyIncomingStatus = null;
  transferImportInFlight = false;
  pendingMcpPair.code = null;
  pendingMcpPair.conversationId = null;
  pendingMcpPair.sending = false;
  resetRoomInviteState();

  const id = "chat-mount";

  setTimeout(() => {
    chatContainer = document.getElementById(id);
    rerenderChat();

    if (typeof globalThis.location !== "undefined") {
      const pairCode = parsePairFragment(globalThis.location.hash);
      if (pairCode) {
        pendingMcpPair.code = pairCode;
        globalThis.history.replaceState(
          null,
          "",
          `${globalThis.location.pathname}${globalThis.location.search}`,
        );
      }
      captureJoinFragmentFromLocation();
    }

    // Load stored credentials
    try {
      const stored = localStorage.getItem("alicebot_credentials");
      if (stored) credentials = JSON.parse(stored);
    } catch (e) {
      console.error("Failed to parse stored credentials", e);
    }
    const hasTransfer = typeof globalThis.location !== "undefined" &&
      parseTransferFragment(globalThis.location.hash) !== null;
    if (!hasTransfer) {
      credentialsChecked = true;
    }

    // Init viewport + overflow
    viewportCleanup = initViewportHeightListener();
    overflowCleanup = lockOverflow();

    // Transfer import
    handleTransferImport().catch((e) =>
      console.error("Failed transfer import", e)
    );

    // URL popstate & notification focus/message sync
    setActiveConversationGetter(() =>
      view === "chats" ? selectedConversation : null
    );
    globalThis.addEventListener("popstate", onPopstate);
    globalThis.addEventListener("hashchange", onHashchange);
    globalThis.addEventListener("keydown", onMessengerKeydown);
    globalThis.addEventListener("focus", onWindowFocusOrVisible);
    globalThis.document?.addEventListener(
      "visibilitychange",
      onWindowFocusOrVisible,
    );
    globalThis.navigator?.serviceWorker?.addEventListener(
      "message",
      onServiceWorkerMessage,
    );

    // Init logged-in state if we have credentials
    if (credentials) {
      initLoggedInState();
      syncStateFromUrl();
      if (roomInviteState.pendingJoin) {
        handlePendingRoomJoin();
      } else {
        handleNewRoomFromQuery();
      }
    }

    chatInitialized = true;
    rerenderChat();
  });

  return html`
    <div id="${id}"></div>
  `;
};
