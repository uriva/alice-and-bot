import { empty, nonempty } from "@uri/gamla";
import {
  dismissNotificationsSigned,
  getMessagesSigned,
} from "../../backend/src/api.ts";
import {
  type Attachment,
  type Credentials,
  decryptMessagePayload,
  type EncryptedConversationKey,
  type EncryptedMessage,
  getConversationKey,
  type InternalMessage,
  isSilentMessage,
  sendMessageWithKey,
} from "./clientApi.ts";
import { decryptAsymmetric } from "./crypto.ts";
import {
  defaultPushKeyStore,
  type NotificationPreferences,
  type PushKeyStore,
  type StoredPushMessage,
} from "./pushKeyStore.ts";

export const notificationBadgePath = "/badge-96.png";
export const defaultNotificationIconPath = "/icon-192.png";

const maxStackedLines = 5;
const maxPreviewLength = 160;
const avatarSizePx = 192;
const avatarHues = [215, 16, 36, 258, 342, 198, 28, 236];
const dmAlertCooldownsMs = [15_000, 60_000, 180_000];
const groupAlertCooldownsMs = [30_000, 120_000, 300_000];
const globalBurstCooldownMs = 4_000;
const gentleMessageVibratePattern = [70];
const incomingCallVibratePattern = [250, 150, 250, 150, 250];

export type PushPayloadData = {
  type?: string;
  messageId?: string;
  conversationId?: string;
  conversationTitle?: string;
  senderName?: string;
  senderAvatar?: string;
  senderPublicSignKey?: string;
  isGroupChat?: boolean;
  conversationKey?: string;
  encryptedMessage?: string;
  timestamp?: number;
  lines?: string[];
  unreadCount?: number;
  lastAlertedAt?: number;
  alertCount?: number;
};

export type NotificationAlertDecision = {
  shouldAlert: boolean;
  silent: boolean;
  renotify: boolean;
  vibrate?: number[];
};

export type NotificationActionDef = {
  action: string;
  title: string;
  type?: "button" | "text";
  placeholder?: string;
};

export type ShownNotificationRecord = {
  title: string;
  tag: string;
  body: string;
  icon: string;
  badge: string;
  silent: boolean;
  renotify: boolean;
  vibrate?: number[];
  data: Record<string, unknown>;
  actions: NotificationActionDef[];
  close: () => void;
};

export type NotificationRegistrationLike = {
  showNotification: (
    title: string,
    options: Record<string, unknown>,
  ) => Promise<void>;
  getNotifications: (filter?: {
    tag?: string;
  }) => Promise<readonly { tag?: string; data?: unknown; close: () => void }[]>;
};

export type WindowClientLike = {
  url: string;
  focused?: boolean;
  visibilityState?: string;
  focus?: () => Promise<unknown>;
  navigate?: (url: string) => Promise<unknown>;
  postMessage?: (message: unknown, transfer?: Transferable[]) => void;
};

export type ClientsLike = {
  matchAll: (options?: {
    type?: "window";
    includeUncontrolled?: boolean;
  }) => Promise<readonly WindowClientLike[]>;
  openWindow?: (url: string) => Promise<unknown>;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isEncryptedConversationKey = (
  value: unknown,
): value is EncryptedConversationKey =>
  typeof value === "string" && value.length > 0;

const isEncryptedMessage = (value: unknown): value is EncryptedMessage =>
  typeof value === "string" && value.length > 0;

const hashSeed = (str: string) =>
  Array.from(str).reduce(
    (hash, ch) => ch.charCodeAt(0) + ((hash << 5) - hash),
    0,
  );

const senderAvatarHsl = (seed: string) => {
  const hue = avatarHues[Math.abs(hashSeed(seed)) % avatarHues.length];
  return `hsl(${hue}, 44%, 42%)`;
};

const extractInitials = (label: string) => {
  const trimmed = label.trim();
  if (!trimmed) return "AB";
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length >= 2
    ? `${words[0][0]}${words[1][0]}`.toUpperCase()
    : trimmed.slice(0, 2).toUpperCase();
};

const escapeXml = (str: string) =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const utf8ToBase64 = (text: string) =>
  btoa(
    Array.from(
      new TextEncoder().encode(text),
      (byte) => String.fromCharCode(byte),
    ).join(""),
  );

const bytesToBase64 = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));

const blobToDataUrl = async (blob: Blob, mimeType: string) =>
  `data:${mimeType};base64,${
    bytesToBase64(new Uint8Array(await blob.arrayBuffer()))
  }`;

export const buildSvgInitialsAvatarDataUrl = (seed: string, label: string) => {
  const bg = senderAvatarHsl(seed || label || "Alice");
  const initials = escapeXml(extractInitials(label));
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${avatarSizePx}" height="${avatarSizePx}" viewBox="0 0 ${avatarSizePx} ${avatarSizePx}">` +
    `<circle cx="96" cy="96" r="96" fill="${bg}"/>` +
    `<text x="96" y="96" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="system-ui,-apple-system,sans-serif" font-weight="700" font-size="74">${initials}</text>` +
    `</svg>`;
  return `data:image/svg+xml;base64,${utf8ToBase64(svg)}`;
};

const renderOffscreenInitialsPng = async (
  seed: string,
  label: string,
): Promise<string | null> => {
  if (typeof globalThis.OffscreenCanvas === "undefined") return null;
  const canvas = new OffscreenCanvas(avatarSizePx, avatarSizePx);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.beginPath();
  ctx.arc(96, 96, 96, 0, Math.PI * 2);
  ctx.fillStyle = senderAvatarHsl(seed || label || "Alice");
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 74px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(extractInitials(label), 96, 100);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  return blobToDataUrl(blob, "image/png");
};

type RemoteAvatarRenderResult =
  | { kind: "rendered"; icon: string }
  | { kind: "raw" }
  | { kind: "broken" };

const avatarFetchTimeoutMs = 2500;

const buildAvatarFetchInit = (): RequestInit =>
  typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
    ? { signal: AbortSignal.timeout(avatarFetchTimeoutMs) }
    : {};

const isNonImageContentType = (contentType: string) => {
  const normalized = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return Boolean(normalized) && !normalized.startsWith("image/");
};

const renderOffscreenRemoteAvatarPng = async (
  avatarUrl: string,
  fetchFn: typeof fetch,
): Promise<RemoteAvatarRenderResult> => {
  if (
    typeof globalThis.OffscreenCanvas === "undefined" ||
    typeof globalThis.createImageBitmap === "undefined"
  ) {
    return { kind: "raw" };
  }
  const canvas = new OffscreenCanvas(avatarSizePx, avatarSizePx);
  const ctx = canvas.getContext("2d");
  if (!ctx) return { kind: "raw" };
  const res = await fetchFn(avatarUrl, buildAvatarFetchInit()).catch(
    () => null,
  );
  if (!res) return { kind: "raw" };
  if (!res.ok) return { kind: "broken" };
  if (isNonImageContentType(res.headers?.get("content-type") ?? "")) {
    return { kind: "broken" };
  }
  const blob = await res.blob().catch(() => null);
  if (!blob) return { kind: "raw" };
  if (isNonImageContentType(blob.type)) return { kind: "broken" };
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (!bitmap) return { kind: "raw" };
  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;
  ctx.beginPath();
  ctx.arc(96, 96, 96, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(
    bitmap,
    sx,
    sy,
    minSide,
    minSide,
    0,
    0,
    avatarSizePx,
    avatarSizePx,
  );
  bitmap.close();
  const outBlob = await canvas.convertToBlob({ type: "image/png" }).catch(
    () => null,
  );
  if (!outBlob) return { kind: "raw" };
  return {
    kind: "rendered",
    icon: await blobToDataUrl(outBlob, "image/png"),
  };
};

const isReservedAvatarIpv4 = (host: string): boolean => {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  return (
    a === 0 ||
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
};

export const isSafeRemoteAvatarUrl = (rawUrl: string): boolean => {
  if (!rawUrl || /\p{Cc}/u.test(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "metadata" ||
      host === "instance-data" ||
      host.startsWith("[") ||
      /^\d+$/.test(host) ||
      /^0x[0-9a-f]+$/i.test(host) ||
      isReservedAvatarIpv4(host)
    ) {
      return false;
    }
    return host.includes(".");
  } catch {
    return false;
  }
};

export const resolveSenderAvatarIcon = async ({
  senderAvatar,
  senderPublicSignKey,
  label,
  fetchFn = globalThis.fetch,
}: {
  senderAvatar?: string;
  senderPublicSignKey?: string;
  label: string;
  fetchFn?: typeof fetch;
}): Promise<string> => {
  if (senderAvatar && isSafeRemoteAvatarUrl(senderAvatar)) {
    const remote = await renderOffscreenRemoteAvatarPng(senderAvatar, fetchFn);
    if (remote.kind === "rendered") return remote.icon;
    if (remote.kind === "raw") return senderAvatar;
  }
  const seed = senderPublicSignKey || label;
  const renderedPng = await renderOffscreenInitialsPng(seed, label);
  return renderedPng ?? buildSvgInitialsAvatarDataUrl(seed, label);
};

const parseUrlSafe = (rawUrl: string): URL | null => {
  try {
    return new URL(rawUrl, "https://aliceandbot.com");
  } catch {
    return null;
  }
};

const activeConversationQueryTimeoutMs = 250;

const isWindowClientVisible = (client: {
  focused?: boolean;
  visibilityState?: string;
}) => Boolean(client.focused || client.visibilityState === "visible");

const isClientUrlMatchingConversation = (
  url: string,
  conversationId: string,
) => {
  const parsed = parseUrlSafe(url);
  return Boolean(
    parsed &&
      parsed.pathname === "/chat" &&
      parsed.searchParams.get("c") === conversationId,
  );
};

export const isConversationFocused = (
  clients: readonly {
    focused?: boolean;
    visibilityState?: string;
    url: string;
  }[],
  conversationId?: string,
): boolean => {
  if (!conversationId) return false;
  return clients.some(
    (client) =>
      isWindowClientVisible(client) &&
      isClientUrlMatchingConversation(client.url, conversationId),
  );
};

const queryClientActiveConversation = (
  client: WindowClientLike,
  timeoutMs = activeConversationQueryTimeoutMs,
): Promise<string | null | undefined> => {
  const postMessage = client.postMessage;
  if (
    !postMessage ||
    typeof globalThis.MessageChannel === "undefined"
  ) {
    return Promise.resolve(undefined);
  }
  const channel = new MessageChannel();
  return new Promise((resolve) => {
    const finish = (
      result: string | null | undefined,
      closePort2: boolean,
    ) => {
      clearTimeout(timer);
      channel.port1.onmessage = null;
      channel.port1.close();
      if (closePort2) channel.port2.close();
      resolve(result);
    };
    const timer = setTimeout(() => finish(undefined, true), timeoutMs);
    channel.port1.onmessage = (event: MessageEvent) => {
      const payload: unknown = event.data;
      if (!isPlainObject(payload) || !("conversationId" in payload)) {
        finish(undefined, false);
        return;
      }
      finish(
        typeof payload.conversationId === "string"
          ? payload.conversationId
          : null,
        false,
      );
    };
    try {
      postMessage.call(client, { type: "alice:query-active-conversation" }, [
        channel.port2,
      ]);
    } catch {
      finish(undefined, true);
    }
  });
};

const resolveIsConversationFocused = async (
  clients: readonly WindowClientLike[],
  conversationId?: string,
): Promise<boolean> => {
  if (!conversationId) return false;
  const visibleClients = clients.filter(isWindowClientVisible);
  if (empty(visibleClients)) return false;
  const responses = await Promise.all(
    visibleClients.map((client) => queryClientActiveConversation(client)),
  );
  return visibleClients.some((client, index) => {
    const activeId = responses[index];
    if (activeId !== undefined) return activeId === conversationId;
    return isClientUrlMatchingConversation(client.url, conversationId);
  });
};

const truncatePreview = (text: string) =>
  text.length <= maxPreviewLength
    ? text
    : `${text.slice(0, maxPreviewLength - 1).trimEnd()}…`;

export const stripMarkdownForPreview = (markdown: string): string =>
  truncatePreview(
    markdown
      .replace(/```[\w-]*\n?([\s\S]*?)```/g, "$1")
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/^>\s?/gm, "")
      .replace(/(\*\*|__)(.*?)\1/g, "$2")
      .replace(/(\*|_)(.*?)\1/g, "$2")
      .replace(/~~(.*?)~~/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\s+/g, " ")
      .trim(),
  );

const formatAudioDuration = (seconds?: number) => {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = String(total % 60).padStart(2, "0");
  return ` (${mins}:${secs})`;
};

const formatAttachmentSummary = (attachment: Attachment, cleanText: string) => {
  if (attachment.type === "image") {
    return cleanText ? `📷 ${cleanText}` : "📷 Photo";
  }
  if (attachment.type === "audio") {
    return cleanText
      ? `🎤 ${cleanText}`
      : `🎤 Voice message${formatAudioDuration(attachment.duration)}`;
  }
  if (attachment.type === "video") {
    return cleanText ? `🎥 ${cleanText}` : "🎥 Video";
  }
  if (attachment.type === "location") {
    return cleanText
      ? `📍 ${cleanText}`
      : `📍 ${attachment.label || "Location"}`;
  }
  return cleanText ? `📎 ${cleanText}` : `📎 ${attachment.name || "File"}`;
};

export const formatMessagePreview = <
  M extends {
    type: InternalMessage["type"];
    text?: string;
    attachments?: Attachment[];
    emoji?: string;
    remove?: boolean;
    action?: string;
  },
>(
  message: M,
): string | null => {
  if (isSilentMessage(message)) return null;
  if (message.type === "reaction") {
    return `Reacted ${message.emoji ?? ""} to a message`.trim();
  }
  if (message.type === "call") {
    return "📞 Incoming voice call";
  }
  const cleanText = stripMarkdownForPreview(message.text ?? "");
  if (message.attachments && nonempty(message.attachments)) {
    return formatAttachmentSummary(message.attachments[0], cleanText);
  }
  return cleanText || "New message";
};

const resolveConversationSymmetricKey = async ({
  conversationId,
  encryptedConversationKey,
  credentials,
  keyStore,
}: {
  conversationId: string;
  encryptedConversationKey?: string;
  credentials: Credentials;
  keyStore: PushKeyStore;
}): Promise<string | null> => {
  const cached = await keyStore.getConversationKey(conversationId);
  if (cached) return cached;
  if (isEncryptedConversationKey(encryptedConversationKey)) {
    const decrypted = await decryptAsymmetric<string>(
      credentials.privateEncryptKey,
      encryptedConversationKey,
    ).catch(() => null);
    if (decrypted) {
      await keyStore.setConversationKey(conversationId, decrypted);
      return decrypted;
    }
  }
  const fetched = await getConversationKey(credentials, conversationId).catch(
    () => null,
  );
  if (fetched) {
    await keyStore.setConversationKey(conversationId, fetched);
  }
  return fetched;
};

const defaultFetchLatestCiphertext = async ({
  conversationId,
  messageId,
  credentials,
}: {
  conversationId: string;
  messageId?: string;
  credentials: Credentials;
}): Promise<string | null> => {
  const res = await getMessagesSigned({
    conversationId,
    limit: 5,
    credentials,
  }).catch(() => null);
  if (!res || "error" in res || empty(res.messages)) return null;
  const matched = messageId
    ? res.messages.find((m) => m.id === messageId)
    : res.messages[0];
  const candidate = (matched ?? res.messages[0])?.payload;
  return typeof candidate === "string" ? candidate : null;
};

const readStoredLines = (existingData: unknown): string[] => {
  if (!isPlainObject(existingData) || !Array.isArray(existingData.lines)) {
    return [];
  }
  return existingData.lines.filter((line): line is string =>
    typeof line === "string"
  );
};

const readStoredPositiveNumber = (
  existingData: unknown,
  key: string,
): number => {
  if (!isPlainObject(existingData)) return 0;
  const value = existingData[key];
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
};

const readStoredUnreadCount = (existingData: unknown): number =>
  readStoredPositiveNumber(existingData, "unreadCount");

const findLastGlobalAlertedAt = (
  notifications: readonly { data?: unknown }[],
): number =>
  notifications.reduce(
    (latest, n) =>
      Math.max(latest, readStoredPositiveNumber(n.data, "lastAlertedAt")),
    0,
  );

const isAnyChatWindowVisible = (
  clients: readonly WindowClientLike[],
): boolean =>
  clients.some(
    (client) =>
      isWindowClientVisible(client) &&
      parseUrlSafe(client.url)?.pathname === "/chat",
  );

const silentAlertDecision: NotificationAlertDecision = {
  shouldAlert: false,
  silent: true,
  renotify: false,
};

export const decideNotificationAlert = ({
  messageType,
  isGroupChat,
  anyChatWindowVisible,
  hasExistingConversationNotification,
  prevAlertCount,
  prevLastAlertedAt,
  lastGlobalAlertedAt,
  now,
  soundEnabled = true,
  vibrateEnabled = true,
}: {
  messageType?: InternalMessage["type"];
  isGroupChat?: boolean;
  anyChatWindowVisible: boolean;
  hasExistingConversationNotification: boolean;
  prevAlertCount: number;
  prevLastAlertedAt: number;
  lastGlobalAlertedAt: number;
  now: number;
  soundEnabled?: boolean;
  vibrateEnabled?: boolean;
}): NotificationAlertDecision => {
  if (!soundEnabled) {
    return silentAlertDecision;
  }
  if (messageType === "call") {
    return {
      shouldAlert: true,
      silent: false,
      renotify: true,
      ...(vibrateEnabled ? { vibrate: incomingCallVibratePattern } : {}),
    };
  }
  if (messageType === "edit" || messageType === "reaction") {
    return silentAlertDecision;
  }
  if (anyChatWindowVisible) {
    return silentAlertDecision;
  }
  if (
    hasExistingConversationNotification &&
    prevAlertCount > 0 &&
    prevLastAlertedAt > 0
  ) {
    const schedule = isGroupChat ? groupAlertCooldownsMs : dmAlertCooldownsMs;
    const cooldownMs =
      schedule[Math.min(prevAlertCount - 1, schedule.length - 1)];
    const elapsed = now - prevLastAlertedAt;
    if (elapsed >= 0 && elapsed < cooldownMs) {
      return silentAlertDecision;
    }
  }
  if (lastGlobalAlertedAt > 0) {
    const globalElapsed = now - lastGlobalAlertedAt;
    if (globalElapsed >= 0 && globalElapsed < globalBurstCooldownMs) {
      return silentAlertDecision;
    }
  }
  return {
    shouldAlert: true,
    silent: false,
    renotify: true,
    ...(vibrateEnabled ? { vibrate: gentleMessageVibratePattern } : {}),
  };
};

export const buildTestNotificationOptions = (
  prefs: Pick<NotificationPreferences, "sound" | "vibrate">,
): Record<string, unknown> => ({
  body: prefs.sound
    ? "Using your device's notification sound"
    : "Silent notification (sound is off)",
  icon: defaultNotificationIconPath,
  badge: notificationBadgePath,
  tag: "alice-test-notification",
  renotify: prefs.sound,
  silent: !prefs.sound,
  ...(prefs.sound && prefs.vibrate
    ? { vibrate: gentleMessageVibratePattern }
    : {}),
});

export const syncAppBadgeFromNotifications = async ({
  registration,
  setAppBadge,
  clearAppBadge,
}: {
  registration: NotificationRegistrationLike;
  setAppBadge?: (count: number) => Promise<unknown>;
  clearAppBadge?: () => Promise<unknown>;
}) => {
  const all = await registration.getNotifications();
  const totalUnread = all.reduce(
    (sum, n) => sum + Math.max(1, readStoredUnreadCount(n.data)),
    0,
  );
  if (totalUnread > 0) {
    await setAppBadge?.(totalUnread)?.catch(() => {});
    return;
  }
  await clearAppBadge?.()?.catch(() => {});
};

const closeMatchingNotifications = async (
  registration: NotificationRegistrationLike,
  tag: string,
) => {
  const matching = await registration.getNotifications({ tag });
  matching.forEach((n) => n.close());
  return matching.length;
};

const defaultNotificationActions: NotificationActionDef[] = [
  {
    action: "reply",
    type: "text",
    title: "Reply",
    placeholder: "Type a reply…",
  },
  {
    action: "mark-read",
    title: "Mark as read",
  },
];

const resolveBaseTitle = (data: PushPayloadData) =>
  data.isGroupChat && data.conversationTitle
    ? data.conversationTitle
    : data.senderName || data.conversationTitle || "Alice&Bot";

const formatLineForStack = (data: PushPayloadData, preview: string) =>
  data.isGroupChat &&
    data.senderName &&
    data.conversationTitle &&
    data.senderName !== data.conversationTitle
    ? `${data.senderName}: ${preview}`
    : preview;

const fallbackPreviewBody = (data: PushPayloadData) =>
  data.senderName &&
    data.conversationTitle &&
    data.senderName !== data.conversationTitle
    ? `New message in ${data.conversationTitle}`
    : "New message";

const notifyBackgroundChatWindows = (
  windowClients: readonly WindowClientLike[],
  conversationId: string,
  conversationKey: string,
  message: StoredPushMessage,
) => {
  windowClients.forEach((client) => {
    if (parseUrlSafe(client.url)?.pathname !== "/chat") return;
    client.postMessage?.({
      type: "alice:push-message",
      conversationId,
      conversationKey,
      message,
    });
  });
};

const notifyChatWindowsMarkRead = (
  windowClients: readonly WindowClientLike[],
  conversationId: string | undefined,
  readAt: number,
) => {
  if (!conversationId) return;
  windowClients.forEach((client) => {
    if (parseUrlSafe(client.url)?.pathname !== "/chat") return;
    client.postMessage?.({
      type: "alice:mark-read",
      conversationId,
      readAt,
    });
  });
};

const decryptPushPayloadMessage = async ({
  data,
  credentials,
  keyStore,
  windowClients,
  fetchLatestCiphertext,
}: {
  data: PushPayloadData;
  credentials: Credentials | null;
  keyStore: PushKeyStore;
  windowClients: readonly WindowClientLike[];
  fetchLatestCiphertext: typeof defaultFetchLatestCiphertext;
}) => {
  if (!credentials || !data.conversationId) return undefined;
  const symKey = await resolveConversationSymmetricKey({
    conversationId: data.conversationId,
    encryptedConversationKey: data.conversationKey,
    credentials,
    keyStore,
  });
  if (!symKey) return undefined;
  const rawCiphertext = data.encryptedMessage ??
    (await fetchLatestCiphertext({
      conversationId: data.conversationId,
      messageId: data.messageId,
      credentials,
    }));
  if (!isEncryptedMessage(rawCiphertext)) return undefined;
  const timestamp = data.timestamp ?? Date.now();
  if (data.messageId) {
    const storedMessage: StoredPushMessage = {
      id: data.messageId,
      payload: rawCiphertext,
      timestamp,
    };
    await keyStore.appendConversationMessage(
      data.conversationId,
      storedMessage,
    );
    notifyBackgroundChatWindows(
      windowClients,
      data.conversationId,
      symKey,
      storedMessage,
    );
  }
  return decryptMessagePayload(symKey, {
    conversationId: data.conversationId,
  })({
    payload: rawCiphertext,
    timestamp,
  });
};

const suppressPushSilently = async ({
  registration,
  tag,
  windowClients,
}: {
  registration: NotificationRegistrationLike;
  tag: string;
  windowClients: readonly WindowClientLike[];
}) => {
  if (!windowClients.some(isWindowClientVisible)) {
    await registration
      .showNotification("Alice&Bot", {
        body: "",
        tag,
        silent: true,
        renotify: false,
        badge: notificationBadgePath,
      })
      .catch(() => {});
  }
  await closeMatchingNotifications(registration, tag);
};

export const handleServiceWorkerPush = async ({
  data,
  registration,
  clients,
  keyStore = defaultPushKeyStore,
  setAppBadge,
  clearAppBadge,
  fetchLatestCiphertext = defaultFetchLatestCiphertext,
  fetchFn = globalThis.fetch,
  now = Date.now,
}: {
  data: PushPayloadData;
  registration: NotificationRegistrationLike;
  clients: ClientsLike;
  keyStore?: PushKeyStore;
  setAppBadge?: (count: number) => Promise<unknown>;
  clearAppBadge?: () => Promise<unknown>;
  fetchLatestCiphertext?: typeof defaultFetchLatestCiphertext;
  fetchFn?: typeof fetch;
  now?: () => number;
}): Promise<void> => {
  const tag = data.conversationId || "alice-chat";
  const windowClients = await clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });

  if (data.type === "dismiss") {
    const dismissedAt = data.timestamp ?? now();
    if (data.conversationId) {
      await keyStore.setConversationDismissedAt(
        data.conversationId,
        dismissedAt,
      );
    }
    await suppressPushSilently({ registration, tag, windowClients });
    notifyChatWindowsMarkRead(
      windowClients,
      data.conversationId,
      dismissedAt,
    );
    await syncAppBadgeFromNotifications({
      registration,
      setAppBadge,
      clearAppBadge,
    });
    return;
  }

  if (await resolveIsConversationFocused(windowClients, data.conversationId)) {
    await closeMatchingNotifications(registration, tag);
    await syncAppBadgeFromNotifications({
      registration,
      setAppBadge,
      clearAppBadge,
    });
    return;
  }

  const [credentials, prefs, initialDismissedAt] = await Promise.all([
    keyStore.getCredentials(),
    keyStore.getNotificationPreferences(),
    data.conversationId
      ? keyStore.getConversationDismissedAt(data.conversationId)
      : Promise.resolve(0),
  ]);
  const decrypted = await decryptPushPayloadMessage({
    data,
    credentials,
    keyStore,
    windowClients,
    fetchLatestCiphertext,
  });

  if (
    data.conversationId &&
    typeof data.timestamp === "number" &&
    initialDismissedAt >= data.timestamp
  ) {
    await suppressPushSilently({ registration, tag, windowClients });
    await syncAppBadgeFromNotifications({
      registration,
      setAppBadge,
      clearAppBadge,
    });
    return;
  }

  const isConversationMuted = Boolean(
    data.conversationId &&
      prefs.mutedConversations.includes(data.conversationId),
  );
  if (!prefs.enabled || isConversationMuted) {
    await suppressPushSilently({ registration, tag, windowClients });
    await syncAppBadgeFromNotifications({
      registration,
      setAppBadge,
      clearAppBadge,
    });
    return;
  }

  if (decrypted && isSilentMessage(decrypted)) {
    return;
  }

  const rawPreview = decrypted
    ? formatMessagePreview(decrypted)
    : fallbackPreviewBody(data);
  if (rawPreview === null) return;
  const preview = prefs.showPreview ? rawPreview : fallbackPreviewBody(data);

  const baseTitle = resolveBaseTitle(data);
  const icon = await resolveSenderAvatarIcon({
    senderAvatar: data.senderAvatar,
    senderPublicSignKey: data.senderPublicSignKey,
    label: data.senderName || baseTitle,
    fetchFn,
  }).catch(() => defaultNotificationIconPath);

  const [latestWindowClients, latestDismissedAt] = await Promise.all([
    clients.matchAll({ type: "window", includeUncontrolled: true }),
    data.conversationId
      ? keyStore.getConversationDismissedAt(data.conversationId)
      : Promise.resolve(0),
  ]);
  if (
    await resolveIsConversationFocused(latestWindowClients, data.conversationId)
  ) {
    await closeMatchingNotifications(registration, tag);
    await syncAppBadgeFromNotifications({
      registration,
      setAppBadge,
      clearAppBadge,
    });
    return;
  }
  if (
    data.conversationId &&
    typeof data.timestamp === "number" &&
    latestDismissedAt >= data.timestamp
  ) {
    await suppressPushSilently({
      registration,
      tag,
      windowClients: latestWindowClients,
    });
    await syncAppBadgeFromNotifications({
      registration,
      setAppBadge,
      clearAppBadge,
    });
    return;
  }

  const currentNow = now();
  const allExisting = await registration.getNotifications();
  const existing = allExisting.filter((n) => n.tag === tag);
  const prevData = existing[0]?.data;
  const prevLines = readStoredLines(prevData);
  const prevCount = readStoredUnreadCount(prevData);
  const prevAlertCount = readStoredPositiveNumber(prevData, "alertCount");
  const prevLastAlertedAt = readStoredPositiveNumber(prevData, "lastAlertedAt");
  const lastGlobalAlertedAt = findLastGlobalAlertedAt(allExisting);
  const nextLine = formatLineForStack(data, preview);
  const isEdit = decrypted?.type === "edit" && nonempty(prevLines);
  const lines = isEdit
    ? [...prevLines.slice(0, -1), nextLine]
    : [...prevLines, nextLine].slice(-maxStackedLines);
  const unreadCount = isEdit ? prevCount : prevCount + 1;
  const title = unreadCount > 1
    ? `${baseTitle} (${unreadCount} messages)`
    : baseTitle;

  const alertDecision = decideNotificationAlert({
    messageType: decrypted?.type,
    isGroupChat: data.isGroupChat,
    anyChatWindowVisible: isAnyChatWindowVisible(latestWindowClients),
    hasExistingConversationNotification: nonempty(existing),
    prevAlertCount,
    prevLastAlertedAt,
    lastGlobalAlertedAt,
    now: currentNow,
    soundEnabled: prefs.sound,
    vibrateEnabled: prefs.vibrate,
  });
  const nextAlertCount = alertDecision.shouldAlert
    ? prevAlertCount + 1
    : prevAlertCount;
  const nextLastAlertedAt = alertDecision.shouldAlert
    ? currentNow
    : prevLastAlertedAt;

  await registration.showNotification(title, {
    body: lines.join("\n"),
    icon,
    badge: notificationBadgePath,
    tag,
    renotify: alertDecision.renotify,
    silent: alertDecision.silent,
    ...(alertDecision.vibrate ? { vibrate: alertDecision.vibrate } : {}),
    timestamp: data.timestamp ?? currentNow,
    actions: defaultNotificationActions,
    data: {
      ...data,
      lines,
      unreadCount,
      lastAlertedAt: nextLastAlertedAt,
      alertCount: nextAlertCount,
    },
  });

  await syncAppBadgeFromNotifications({
    registration,
    setAppBadge,
    clearAppBadge,
  });
};

const extractConversationIdFromData = (data: unknown): string | undefined =>
  isPlainObject(data) && typeof data.conversationId === "string"
    ? data.conversationId
    : undefined;

const extractConversationKeyFromData = (data: unknown): string | undefined =>
  isPlainObject(data) && typeof data.conversationKey === "string"
    ? data.conversationKey
    : undefined;

const focusOrOpenChatWindow = async (
  clients: ClientsLike,
  conversationId?: string,
) => {
  const targetUrl = conversationId
    ? `/chat?c=${encodeURIComponent(conversationId)}`
    : "/chat";
  const windowClients = await clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const existingChatWindow = windowClients.find((w) => {
    const parsed = parseUrlSafe(w.url);
    return parsed?.pathname === "/chat";
  });
  if (existingChatWindow) {
    if (conversationId && existingChatWindow.postMessage) {
      existingChatWindow.postMessage({
        type: "alice:select-conversation",
        conversationId,
      });
    } else if (existingChatWindow.navigate) {
      await existingChatWindow.navigate(targetUrl);
    }
    await existingChatWindow.focus?.();
    return;
  }
  await clients.openWindow?.(targetUrl);
};

const dismissClickNotifications = async ({
  conversationId,
  registration,
  keyStore,
  setAppBadge,
  clearAppBadge,
  dismissRemoteFn,
}: {
  conversationId?: string;
  registration: NotificationRegistrationLike;
  keyStore: PushKeyStore;
  setAppBadge?: (count: number) => Promise<unknown>;
  clearAppBadge?: () => Promise<unknown>;
  dismissRemoteFn: typeof dismissNotificationsSigned;
}) => {
  if (conversationId) {
    await closeMatchingNotifications(registration, conversationId);
  }
  await syncAppBadgeFromNotifications({
    registration,
    setAppBadge,
    clearAppBadge,
  });
  const [credentials, pushEndpoint] = await Promise.all([
    keyStore.getCredentials(),
    keyStore.getPushEndpoint(),
  ]);
  if (credentials && conversationId) {
    dismissRemoteFn(credentials, {
      conversationId,
      ...(pushEndpoint ? { excludeEndpoint: pushEndpoint } : {}),
    }).catch(() => {});
  }
  return credentials;
};

export const handleServiceWorkerNotificationClick = async ({
  action,
  reply,
  notification,
  registration,
  clients,
  keyStore = defaultPushKeyStore,
  setAppBadge,
  clearAppBadge,
  sendReplyFn = sendMessageWithKey,
  dismissRemoteFn = dismissNotificationsSigned,
}: {
  action: string;
  reply?: string;
  notification: { tag?: string; data?: unknown; close: () => void };
  registration: NotificationRegistrationLike;
  clients: ClientsLike;
  keyStore?: PushKeyStore;
  setAppBadge?: (count: number) => Promise<unknown>;
  clearAppBadge?: () => Promise<unknown>;
  sendReplyFn?: typeof sendMessageWithKey;
  dismissRemoteFn?: typeof dismissNotificationsSigned;
}): Promise<void> => {
  notification.close();
  const conversationId = extractConversationIdFromData(notification.data);

  if (action !== "mark-read" && action !== "reply") {
    await Promise.all([
      focusOrOpenChatWindow(clients, conversationId),
      dismissClickNotifications({
        conversationId,
        registration,
        keyStore,
        setAppBadge,
        clearAppBadge,
        dismissRemoteFn,
      }),
    ]);
    return;
  }

  const credentials = await dismissClickNotifications({
    conversationId,
    registration,
    keyStore,
    setAppBadge,
    clearAppBadge,
    dismissRemoteFn,
  });

  if (conversationId) {
    const windowClients = await clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    notifyChatWindowsMarkRead(windowClients, conversationId, Date.now());
  }

  if (action === "mark-read") {
    return;
  }

  const trimmedReply = reply?.trim() ?? "";
  if (trimmedReply && credentials && conversationId) {
    const symKey = await resolveConversationSymmetricKey({
      conversationId,
      encryptedConversationKey: extractConversationKeyFromData(
        notification.data,
      ),
      credentials,
      keyStore,
    });
    if (symKey) {
      await sendReplyFn({
        conversationKey: symKey,
        conversation: conversationId,
        credentials,
        message: { type: "text", text: trimmedReply },
      });
      return;
    }
  }

  await focusOrOpenChatWindow(clients, conversationId);
};
