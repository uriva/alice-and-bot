import { empty } from "@uri/gamla";
import type { Attachment } from "../../protocol/src/clientApi.ts";
import type { AbstracChatMessage, EditHistoryEntry } from "./types.ts";

export type PendingOptimisticReaction = {
  id: string;
  messageId: string;
  emoji: string;
  remove: boolean;
  inFlight: number;
};

export type PendingOptimisticEdit = {
  id: string;
  messageId: string;
  text: string;
  timestamp: number;
  previousText: string;
  previousEditCount: number;
  inFlight: number;
};

const sameReactionTarget =
  (messageId: string, emoji: string) => (entry: PendingOptimisticReaction) =>
    entry.messageId === messageId && entry.emoji === emoji;

export const enqueueOptimisticReaction = (
  pending: readonly PendingOptimisticReaction[],
  next: Omit<PendingOptimisticReaction, "inFlight">,
): PendingOptimisticReaction[] => {
  const existing = pending.find(sameReactionTarget(next.messageId, next.emoji));
  const entry: PendingOptimisticReaction = {
    ...next,
    inFlight: (existing?.inFlight ?? 0) + 1,
  };
  return existing
    ? pending.map((item) =>
      sameReactionTarget(next.messageId, next.emoji)(item) ? entry : item
    )
    : [...pending, entry];
};

export const settleOptimisticReaction = (
  pending: readonly PendingOptimisticReaction[],
  messageId: string,
  emoji: string,
): PendingOptimisticReaction[] =>
  pending.map((item) =>
    sameReactionTarget(messageId, emoji)(item)
      ? { ...item, inFlight: Math.max(0, item.inFlight - 1) }
      : item
  );

export const rollbackOptimisticReaction = (
  pending: readonly PendingOptimisticReaction[],
  id: string,
): PendingOptimisticReaction[] => {
  const exact = pending.find((item) => item.id === id);
  if (exact) return pending.filter((item) => item.id !== id);
  // Request was superseded by a newer toggle for the same reaction; decrement its in-flight counter.
  const firstInFlight = pending.find((item) => item.inFlight > 1);
  if (!firstInFlight) return [...pending];
  return pending.map((item) =>
    item === firstInFlight
      ? { ...item, inFlight: Math.max(0, item.inFlight - 1) }
      : item
  );
};

export const rollbackOptimisticReactionForTarget = (
  pending: readonly PendingOptimisticReaction[],
  id: string,
  messageId: string,
  emoji: string,
): PendingOptimisticReaction[] => {
  const existing = pending.find(sameReactionTarget(messageId, emoji));
  if (!existing) return [...pending];
  if (existing.id === id) {
    return pending.filter((item) => item.id !== id);
  }
  return pending.map((item) =>
    sameReactionTarget(messageId, emoji)(item)
      ? { ...item, inFlight: Math.max(0, item.inFlight - 1) }
      : item
  );
};

export const pruneOptimisticReactions = (
  messages: readonly AbstracChatMessage[],
  pending: PendingOptimisticReaction[],
  userId: string,
): PendingOptimisticReaction[] => {
  if (empty(pending)) return pending;
  const byId = new Map(messages.map((m) => [m.id, m]));
  const remaining = pending.filter((entry) => {
    if (entry.inFlight > 0) return true;
    const msg = byId.get(entry.messageId);
    if (!msg) return false;
    const serverHasOwn = (msg.reactions ?? []).some(
      (r) => r.emoji === entry.emoji && r.authorId === userId,
    );
    return serverHasOwn !== !entry.remove;
  });
  return remaining.length === pending.length ? pending : remaining;
};

export const applyOptimisticReactions = (
  messages: AbstracChatMessage[],
  pending: PendingOptimisticReaction[],
  userId: string,
  authorName: string,
): AbstracChatMessage[] => {
  if (empty(pending)) return messages;
  const byMessage = pending.reduce<Map<string, PendingOptimisticReaction[]>>(
    (acc, entry) => {
      acc.set(entry.messageId, [...(acc.get(entry.messageId) ?? []), entry]);
      return acc;
    },
    new Map(),
  );
  return messages.map((msg) => {
    const entries = byMessage.get(msg.id);
    if (!entries || empty(entries)) return msg;
    const nextReactions = entries.reduce(
      (reactions, entry) => {
        const filtered = reactions.filter(
          (r) => !(r.emoji === entry.emoji && r.authorId === userId),
        );
        return entry.remove
          ? filtered
          : [...filtered, { emoji: entry.emoji, authorId: userId, authorName }];
      },
      msg.reactions ?? [],
    );
    return {
      ...msg,
      reactions: empty(nextReactions) ? undefined : nextReactions,
    };
  });
};

export const enqueueOptimisticEdit = (
  pending: readonly PendingOptimisticEdit[],
  next: Omit<PendingOptimisticEdit, "inFlight">,
): PendingOptimisticEdit[] => {
  const existing = pending.find((item) => item.messageId === next.messageId);
  const entry: PendingOptimisticEdit = {
    ...next,
    previousText: existing?.previousText ?? next.previousText,
    previousEditCount: existing?.previousEditCount ?? next.previousEditCount,
    inFlight: (existing?.inFlight ?? 0) + 1,
  };
  return existing
    ? pending.map((item) => item.messageId === next.messageId ? entry : item)
    : [...pending, entry];
};

export const settleOptimisticEdit = (
  pending: readonly PendingOptimisticEdit[],
  messageId: string,
): PendingOptimisticEdit[] =>
  pending.map((item) =>
    item.messageId === messageId
      ? { ...item, inFlight: Math.max(0, item.inFlight - 1) }
      : item
  );

export const rollbackOptimisticEdit = (
  pending: readonly PendingOptimisticEdit[],
  id: string,
): PendingOptimisticEdit[] => {
  const exact = pending.find((item) => item.id === id);
  if (exact) return pending.filter((item) => item.id !== id);
  const firstInFlight = pending.find((item) => item.inFlight > 1);
  if (!firstInFlight) return [...pending];
  return pending.map((item) =>
    item === firstInFlight
      ? { ...item, inFlight: Math.max(0, item.inFlight - 1) }
      : item
  );
};

export const rollbackOptimisticEditForMessage = (
  pending: readonly PendingOptimisticEdit[],
  id: string,
  messageId: string,
): PendingOptimisticEdit[] => {
  const existing = pending.find((item) => item.messageId === messageId);
  if (!existing) return [...pending];
  if (existing.id === id) {
    return pending.filter((item) => item.id !== id);
  }
  return pending.map((item) =>
    item.messageId === messageId
      ? { ...item, inFlight: Math.max(0, item.inFlight - 1) }
      : item
  );
};

const serverMatchesEdit = (
  msg: AbstracChatMessage,
  entry: PendingOptimisticEdit,
): boolean =>
  msg.text === entry.text &&
  (msg.text !== entry.previousText ||
    (msg.editHistory?.length ?? 0) > entry.previousEditCount);

export const pruneOptimisticEdits = (
  messages: readonly AbstracChatMessage[],
  pending: PendingOptimisticEdit[],
): PendingOptimisticEdit[] => {
  if (empty(pending)) return pending;
  const byId = new Map(messages.map((m) => [m.id, m]));
  const remaining = pending.filter((entry) => {
    if (entry.inFlight > 0) return true;
    const msg = byId.get(entry.messageId);
    if (!msg) return false;
    return !serverMatchesEdit(msg, entry);
  });
  return remaining.length === pending.length ? pending : remaining;
};

const nextOptimisticEditHistory = (
  msg: AbstracChatMessage,
  entry: PendingOptimisticEdit,
): EditHistoryEntry[] | undefined => {
  if (msg.text === entry.text) return msg.editHistory;
  const existing = msg.editHistory ?? [];
  if (empty(existing)) {
    return [{
      text: msg.text,
      timestamp: msg.timestamp,
      attachments: msg.attachments,
    }];
  }
  return [
    ...existing.slice(0, -1),
    {
      text: msg.text,
      timestamp: entry.timestamp,
      attachments: msg.attachments,
    },
    existing[existing.length - 1],
  ];
};

export const applyOptimisticEdits = (
  messages: AbstracChatMessage[],
  pending: PendingOptimisticEdit[],
): AbstracChatMessage[] => {
  if (empty(pending)) return messages;
  const byMessage = new Map(pending.map((entry) => [entry.messageId, entry]));
  return messages.map((msg) => {
    const entry = byMessage.get(msg.id);
    if (!entry) return msg;
    return {
      ...msg,
      text: entry.text,
      editHistory: nextOptimisticEditHistory(msg, entry),
    };
  });
};

const isImageMime = (m: string): m is `image/${string}` =>
  m.startsWith("image/");
const isAudioMime = (m: string): m is `audio/${string}` =>
  m.startsWith("audio/");
const isVideoMime = (m: string): m is `video/${string}` =>
  m.startsWith("video/");

const inferMimeFromName = (name: string): string => {
  const lower = name.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".heic")) return "image/heic";
  if (lower.endsWith(".heif")) return "image/heif";
  return "";
};

const normalizeLocalFileName = (rawName: string, mime: string): string => {
  const base = rawName || (isImageMime(mime) ? "image.jpg" : "attachment");
  if (base.lastIndexOf(".") !== -1 || !isImageMime(mime)) return base;
  const sub = mime.split("/")[1] || "jpeg";
  const ext = sub === "jpeg" || sub === "pjpeg" ? ".jpg" : `.${sub}`;
  return `${base}${ext}`;
};

export const createLocalAttachment = (
  file: File,
  duration?: number,
): Exclude<Attachment, { type: "location" }> => {
  const rawName = file.name ? file.name.trim() : "";
  const mime = file.type || inferMimeFromName(rawName);
  const name = normalizeLocalFileName(rawName, mime);
  const base = { url: "", name, size: file.size };
  if (isImageMime(mime)) return { ...base, type: "image", mimeType: mime };
  if (isAudioMime(mime)) {
    return {
      ...base,
      type: "audio",
      mimeType: mime,
      ...(duration !== undefined ? { duration } : {}),
    };
  }
  if (isVideoMime(mime)) return { ...base, type: "video", mimeType: mime };
  return {
    ...base,
    type: "file",
    mimeType: mime || "application/octet-stream",
  };
};

const singleAttachmentMatches = (a: Attachment, b: Attachment): boolean => {
  if (a.type !== b.type) return false;
  if (a.type === "location" && b.type === "location") {
    return Math.abs(a.latitude - b.latitude) < 1e-6 &&
      Math.abs(a.longitude - b.longitude) < 1e-6;
  }
  if (a.type === "location" || b.type === "location") return false;
  return a.size === b.size && a.name === b.name;
};

export const attachmentsMatch = (
  optimistic?: readonly Attachment[],
  server?: readonly Attachment[],
): boolean => {
  const optList = optimistic ?? [];
  const srvList = server ?? [];
  if (optList.length !== srvList.length) return false;
  return optList.every((att, idx) =>
    singleAttachmentMatches(att, srvList[idx])
  );
};
