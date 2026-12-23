import { empty, sortKey, unique } from "@uri/gamla";
import {
  fileSizeLimits,
  maxTextLength,
} from "../../protocol/src/attachmentLimits.ts";
import type {
  Attachment,
  DecipheredMessage,
} from "../../protocol/src/clientApi.ts";
import type { Conversation } from "../core/subscriptions.ts";
import { compactPublicKey } from "../core/subscriptions.ts";
import type { EphemeralStreamEvent } from "../core/room.ts";
import { attachmentsMatch } from "./optimistic.ts";
import type {
  AbstracChatMessage,
  ActiveProgress,
  ActiveSpinner,
  ActiveStream,
  DiffPart,
  EditHistoryEntry,
  ReplyQuote,
  SuggestedMessage,
  TimelineEntry,
} from "./types.ts";

export const resolveSuggestedMessage = (
  item: SuggestedMessage,
): { label: string; text: string } =>
  typeof item === "string" ? { label: item, text: item } : item;

export const shouldAutoFocusInput = ({
  isMobile,
  disableAutoFocus,
  isTouchDevice,
}: {
  isMobile: boolean;
  disableAutoFocus: boolean;
  isTouchDevice: boolean;
}): boolean => !isMobile && !disableAutoFocus && !isTouchDevice;

export type IdentityDetails = Record<string, { name: string; avatar?: string }>;

export type Participant = {
  publicSignKey: string;
  name?: string;
  avatar?: string;
  alias?: string;
};

export const extractInlineIdentityDetails = (
  participants: Participant[],
  conversations: Conversation[] | null,
): IdentityDetails =>
  Object.fromEntries(
    [
      ...(conversations ?? []).flatMap((c) => c.participants),
      ...participants,
    ]
      .filter((p): p is Participant & { name: string } => Boolean(p.name))
      .map((p) => [
        p.publicSignKey,
        {
          name: p.name,
          ...(p.avatar !== undefined ? { avatar: p.avatar } : {}),
        },
      ]),
  );

export const collectIdentityKeys = ({
  messages,
  participants,
  ephemeralStreams,
  conversations,
  enableChatSwitching,
  knownDetails,
}: {
  messages: DecipheredMessage[] | null;
  participants: Participant[];
  ephemeralStreams: EphemeralStreamEvent[];
  conversations: Conversation[] | null;
  enableChatSwitching: boolean;
  knownDetails?: IdentityDetails;
}): string[] =>
  unique([
    ...(enableChatSwitching && conversations
      ? conversations.flatMap((c) => c.participants.map((p) => p.publicSignKey))
      : []),
    ...(messages ?? []).map((m) => m.publicSignKey),
    ...participants.map((p) => p.publicSignKey),
    ...ephemeralStreams
      .map((e) => e.authorId)
      .filter((x): x is string => Boolean(x)),
  ].filter((k) => Boolean(k) && !knownDetails?.[k]));

export const mergeIdentityDetails = (
  current: IdentityDetails,
  incoming: IdentityDetails,
): IdentityDetails => ({
  ...current,
  ...incoming,
});

export const isUnnamedConversation = (title?: string): boolean => {
  const trimmed = title?.trim() ?? "";
  return trimmed === "" || trimmed === "Chat";
};

const resolveParticipantName = (
  participant: Participant,
  nameCache: Map<string, string | null>,
  identityDetails?: IdentityDetails,
) =>
  participant.name?.split("@")[0] ||
  nameCache.get(participant.publicSignKey) ||
  identityDetails?.[participant.publicSignKey]?.name?.split("@")[0] ||
  compactPublicKey(participant.publicSignKey);

export const resolveConversationDisplayName = (
  conv: Conversation,
  myKey: string,
  nameCache: Map<string, string | null>,
  identityDetails?: IdentityDetails,
) => {
  if (!isUnnamedConversation(conv.title)) return conv.title;
  const others = conv.participants.filter((p) => p.publicSignKey !== myKey);
  if (empty(others)) return conv.title.trim() || "Chat";
  return others
    .map((other) => resolveParticipantName(other, nameCache, identityDetails))
    .sort((a, b) => a.localeCompare(b))
    .join(", ");
};

export const recordingMimeType = typeof MediaRecorder !== "undefined" &&
    MediaRecorder.isTypeSupported("audio/webm")
  ? "audio/webm"
  : "audio/mp4";

export const recordingExtension = recordingMimeType === "audio/webm"
  ? "webm"
  : "m4a";

export const isVideoUrl = (href?: string) =>
  !!href && /\.(mp4|webm|ogg|m4v|mov)(\?.*)?$/i.test(href);

export const isAudioUrl = (href?: string) =>
  !!href && /\.(mp3|wav|ogg|m4a|flac)(\?.*)?$/i.test(href);

export const isHttpUrl = (src: string) => /^https?:\/\//i.test(src);

export const eventOutside = (
  e: Event,
  ...nodes: (Node | null | undefined)[]
) => {
  const path = e.composedPath();
  return nodes.every((node) => !node || !path.includes(node));
};

const extractMediaSrc = (tag: string) =>
  /\ssrc=["']([^"']+)["']/i.exec(tag)?.[1] ?? "";

const htmlImgToMarkdown = (text: string) =>
  text.replace(/<img\s+[^>]*>/gi, (tag) => {
    const src = /\ssrc=["']([^"']+)["']/i.exec(tag)?.[1] ?? "";
    if (!isHttpUrl(src)) return tag;
    const alt = /\salt=["']([^"']*)["']/i.exec(tag)?.[1] ?? "";
    return `![${alt}](${src})`;
  });

const htmlVideoToMarkdown = (text: string) =>
  text.replace(
    /<video[^>]*>[\s\S]*?<\/video>/gi,
    (block) => {
      const src = extractMediaSrc(block) ||
        (/\ssrc=["']([^"']+)["']/i.exec(
          /<source[^>]*>/i.exec(block)?.[0] ?? "",
        )?.[1] ?? "");
      return isHttpUrl(src) ? `![video](${src})` : block;
    },
  );

const htmlAudioToMarkdown = (text: string) =>
  text.replace(/<audio\s+[^>]*>/gi, (tag) => {
    const src = extractMediaSrc(tag);
    return isHttpUrl(src) ? `![audio](${src})` : tag;
  });

const htmlMediaToMarkdown = (text: string) =>
  htmlAudioToMarkdown(htmlVideoToMarkdown(text))
    .replace(/<source\s+[^>]*>/gi, "")
    .replace(/<\/video>/gi, "")
    .replace(/<\/audio>/gi, "");

const stripIncompleteTrailingTag = (text: string) =>
  text.replace(/<[a-zA-Z\/][^>]*$/, "");

const htmlAnchorToMarkdown = (text: string) =>
  text
    .replace(
      /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_, href, label) => `[${label}](${href})`,
    )
    .replace(
      /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*)$/gi,
      (_, href, label) => `[${label}](${href})`,
    );

const htmlStyledToMd = (tag: string, md: string) => (text: string) =>
  text
    .replace(
      new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "gi"),
      `${md}$1${md}`,
    )
    .replace(
      new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]+)$`, "gi"),
      `${md}$1${md}`,
    );

export const htmlInlineToMarkdown = (text: string) =>
  [
    { tag: "b", md: "**" },
    { tag: "strong", md: "**" },
    { tag: "i", md: "*" },
    { tag: "em", md: "*" },
  ].reduce((r, { tag, md }) => htmlStyledToMd(tag, md)(r), text);

const hrPattern = /^\s*([-*_])\s*\1\s*\1\s*$/;

export const htmlCodeToMarkdown = (text: string) =>
  text
    .replace(
      /<pre>\s*<code(?:\s[^>]*)?>([\s\S]*?)<\/code>\s*<\/pre>/gi,
      (_, content) => `\`\`\`\n${content.trim()}\n\`\`\``,
    )
    .replace(
      /<code(?:\s[^>]*)?>([\s\S]*?)<\/code>/gi,
      (_, content) => {
        const trimmed = content
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/&lt;br\s*\/?&gt;/gi, "\n")
          .trim();
        if (hrPattern.test(trimmed)) return `\n${trimmed}\n`;
        const isBlock = /\n/.test(trimmed);
        return isBlock ? `\`\`\`\n${trimmed}\n\`\`\`` : `\`${trimmed}\``;
      },
    );

export const decodeHtmlEntities = (text: string) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&amp;/g, "&");

export const htmlListToMarkdown = (text: string) =>
  text
    .replace(/<\/?ul[^>]*>/gi, "")
    .replace(/<\/?ol[^>]*>/gi, "")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<\/li>/gi, "\n");

export const asteriskToBullet = (text: string): string => {
  let inCodeBlock = false;
  return text
    .split("\n")
    .map((line) => {
      if (line.trim().startsWith("```")) {
        inCodeBlock = !inCodeBlock;
        return line;
      }
      if (inCodeBlock) return line;
      return line.replace(
        /^(\s*)(?:\*|•|\u2022)\s*(?!\*)/,
        (_, spaces) => spaces + "* ",
      );
    })
    .join("\n");
};

export const preprocessText = (text: string) =>
  decodeHtmlEntities(
    htmlCodeToMarkdown(
      htmlListToMarkdown(
        htmlAnchorToMarkdown(
          htmlImgToMarkdown(
            htmlMediaToMarkdown(
              htmlInlineToMarkdown(
                asteriskToBullet(stripIncompleteTrailingTag(text)),
              ),
            ),
          ),
        ),
      ),
    ),
  );

export const copyToClipboard = async (text: string) => {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    // fallback below
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch (_) {
    return false;
  }
};

export const mediaFileName = (src: string, defaultName = "video.mp4") => {
  try {
    const pathname = new URL(src, "http://localhost").pathname;
    const base = pathname.split("/").pop() || "";
    return base.includes(".") ? base : defaultName;
  } catch (_) {
    return defaultName;
  }
};

const triggerAnchorDownload = (
  url: string,
  name: string,
  openInNewTab = false,
) => {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  if (openInNewTab) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  a.addEventListener("click", (e) => e.stopPropagation());
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

export const isMobileDevice = () => {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (
    /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)
  ) {
    return true;
  }
  return Boolean(
    navigator.maxTouchPoints &&
      navigator.maxTouchPoints > 1 &&
      typeof globalThis.matchMedia === "function" &&
      globalThis.matchMedia("(max-width: 768px)").matches,
  );
};

export const withDownloadParam = (url: string, name?: string) => {
  try {
    if (!url.startsWith("http://") && !url.startsWith("https://")) return url;
    const parsed = new URL(url);
    if (!parsed.searchParams.has("download")) {
      parsed.searchParams.set("download", "1");
      if (name && !parsed.searchParams.has("filename")) {
        parsed.searchParams.set("filename", name);
      }
      return parsed.toString();
    }
  } catch (_) {
    return url;
  }
  return url;
};

export const downloadMedia = async ({
  src,
  name,
}: {
  src: string;
  name: string;
}) => {
  if (typeof document === "undefined") return;
  const downloadUrl = withDownloadParam(src, name);
  try {
    if (downloadUrl.startsWith("blob:") || downloadUrl.startsWith("data:")) {
      triggerAnchorDownload(downloadUrl, name);
      return;
    }
    if (isMobileDevice()) {
      globalThis.open(downloadUrl, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const res = await fetch(downloadUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      triggerAnchorDownload(url, name);
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 10000);
      return;
    } catch (_) {
      triggerAnchorDownload(downloadUrl, name, true);
    }
  } catch (err) {
    console.error("Failed to download media", err);
  }
};

export const shareMedia = async ({
  src,
  name,
  fallbackTitle,
}: {
  src: string;
  name: string;
  fallbackTitle?: string;
}) => {
  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      if (
        isMobileDevice() &&
        (src.startsWith("http://") || src.startsWith("https://"))
      ) {
        await navigator.share({
          url: src,
          title: fallbackTitle || name,
        });
        return;
      }
      if (navigator.canShare) {
        try {
          const res = await fetch(src);
          if (res.ok) {
            const blob = await res.blob();
            const file = new File([blob], name, {
              type: blob.type || "video/mp4",
            });
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({
                files: [file],
                title: fallbackTitle || name,
              });
              return;
            }
          }
        } catch (_) {
          // If fetching file fails, fallback to sharing url
        }
      }
      if (src.startsWith("http://") || src.startsWith("https://")) {
        await navigator.share({
          url: src,
          title: fallbackTitle || name,
        });
        return;
      }
    }
    await downloadMedia({ src, name });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") return;
    console.error("Failed to share media", err);
    await downloadMedia({ src, name });
  }
};

export const formatDuration = (seconds: number) => {
  if (!isFinite(seconds) || isNaN(seconds)) return "--:--";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

export const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatEditTime = (ts: number) =>
  new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const editWindowMs = 5 * 60 * 1000;

export const showAuthorName = (hideNames?: boolean, isGroupChat?: boolean) =>
  !hideNames && isGroupChat;

export const estimateSerializedLength = (text: string) =>
  JSON.stringify({ text, type: "text" }).length;

export const charCountThreshold = 500;

export type OversizedTextOffer = {
  text: string;
  removedChars: number;
  truncatedText: string;
  canSendAsTxt: boolean;
  filename: string;
  byteSize: number;
  confirmingSend: boolean;
};

const attachmentMetadataBudget = 300;

export const textByteSize = (text: string) =>
  new TextEncoder().encode(text).byteLength;

export const messageMetadataOverhead = ({
  attachmentCount = 0,
  replyToId,
}: {
  attachmentCount?: number;
  replyToId?: string;
} = {}) =>
  attachmentCount * attachmentMetadataBudget +
  (replyToId ? JSON.stringify({ replyTo: replyToId }).length : 0);

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

const avoidSplitSurrogate = (text: string, index: number) =>
  index > 0 && isHighSurrogate(text.charCodeAt(index - 1)) ? index - 1 : index;

const findMaxFittingLength = (
  text: string,
  budget: number,
  low: number,
  high: number,
): number => {
  if (low >= high) return avoidSplitSurrogate(text, low);
  const mid = Math.ceil((low + high) / 2);
  return estimateSerializedLength(text.slice(0, mid)) <= budget
    ? findMaxFittingLength(text, budget, mid, high)
    : findMaxFittingLength(text, budget, low, mid - 1);
};

export const truncateTextToFit = (
  text: string,
  overhead = 0,
): { text: string; removedChars: number } => {
  const budget = Math.max(0, maxTextLength - overhead);
  if (estimateSerializedLength(text) <= budget) {
    return { text, removedChars: 0 };
  }
  const cutIdx = findMaxFittingLength(text, budget, 0, text.length);
  const trimmed = text.slice(0, cutIdx);
  return { text: trimmed, removedChars: text.length - trimmed.length };
};

export const canConvertTextToTxtFile = (text: string) =>
  Boolean(text.trim()) &&
  estimateSerializedLength(text) > maxTextLength &&
  textByteSize(text) <= fileSizeLimits.file;

export const captionFitsWithAttachments = (
  caption: string,
  attachmentCount: number,
) =>
  estimateSerializedLength(caption) +
      attachmentCount * attachmentMetadataBudget <= maxTextLength;

export const nextTextAttachmentName = (
  base: string,
  existingNames: readonly string[],
) => {
  const taken = new Set(existingNames);
  const first = `${base}.txt`;
  if (!taken.has(first)) return first;
  const candidate = Array.from(
    { length: taken.size + 1 },
    (_, idx) => `${base}-${idx + 2}.txt`,
  ).find((name) => !taken.has(name));
  return candidate ?? `${base}-${taken.size + 2}.txt`;
};

export const createTxtFileFromText = (
  text: string,
  filename = "pasted-text.txt",
) => new File([text], filename, { type: "text/plain" });

export const resolveOversizedTextOffer = ({
  input,
  enableAttachments,
  hasAttachmentSender,
  pendingFileNames,
  confirmingSend,
  overhead = 0,
}: {
  input: string;
  enableAttachments: boolean;
  hasAttachmentSender: boolean;
  pendingFileNames: readonly string[];
  confirmingSend: boolean;
  overhead?: number;
}): OversizedTextOffer | null => {
  if (!input.trim()) return null;
  const { text: truncatedText, removedChars } = truncateTextToFit(
    input,
    overhead,
  );
  if (removedChars === 0) return null;
  const byteSize = textByteSize(input);
  const canSendAsTxt = enableAttachments && hasAttachmentSender &&
    byteSize <= fileSizeLimits.file;
  if (!canSendAsTxt && !confirmingSend) return null;
  return {
    text: input,
    removedChars,
    truncatedText,
    canSendAsTxt,
    filename: nextTextAttachmentName("message", pendingFileNames),
    byteSize,
    confirmingSend,
  };
};

export const minTextareaHeight = 44;
export const maxTextareaHeight = 200;

export const computeTextareaResize = (scrollHeight: number) => ({
  height: Math.min(
    Math.max(scrollHeight, minTextareaHeight),
    maxTextareaHeight,
  ),
  overflow: scrollHeight > maxTextareaHeight ? "auto" : "hidden",
});

export const nearBottomThresholdPx = 40;

export const isNearBottom = (
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number,
) => scrollHeight - scrollTop - clientHeight < nearBottomThresholdPx;

export const isProgrammaticScrollEvent = (
  scrollTop: number,
  lastProgrammaticScrollTop: number | null,
) =>
  lastProgrammaticScrollTop !== null &&
  Math.abs(scrollTop - lastProgrammaticScrollTop) <= 1;

export const shouldShowScrollDownButton = (
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number,
) => scrollHeight - scrollTop - clientHeight > 400;

export const computeIncomingScrollTarget = ({
  scrollHeight,
  clientHeight,
  currentScrollTop,
  incomingMessageTop,
}: {
  scrollHeight: number;
  clientHeight: number;
  currentScrollTop: number;
  incomingMessageTop: number;
}): { scrollTop: number; atBottom: boolean } => {
  const maxScrollTop = Math.max(0, scrollHeight - clientHeight);
  const topContextMargin = Math.min(72, Math.round(clientHeight * 0.12));
  const anchoredTop = Math.max(
    currentScrollTop,
    incomingMessageTop - topContextMargin,
  );
  if (anchoredTop < maxScrollTop) {
    const alreadyWellVisible =
      incomingMessageTop <= currentScrollTop + Math.round(clientHeight * 0.45);
    return {
      scrollTop: alreadyWellVisible ? currentScrollTop : anchoredTop,
      atBottom: false,
    };
  }
  return { scrollTop: maxScrollTop, atBottom: true };
};

export const lastMessageIdByTimestamp = (
  messages: readonly AbstracChatMessage[],
): string | null => {
  if (messages.length === 0) return null;
  const sorted = sortKey((m: AbstracChatMessage) => m.timestamp)([...messages]);
  return sorted[sorted.length - 1].id;
};

export const findFirstAppendedIncomingId = ({
  messages,
  prevLastMessageId,
  userId,
  skip,
}: {
  messages: readonly AbstracChatMessage[];
  prevLastMessageId: string | null;
  userId: string;
  skip: boolean;
}): string | null => {
  if (skip || messages.length === 0) return null;
  const sorted = sortKey((m: AbstracChatMessage) => m.timestamp)([...messages]);
  const prevIdx = prevLastMessageId
    ? sorted.findIndex((m) => m.id === prevLastMessageId)
    : -1;
  const appended = prevLastMessageId
    ? (prevIdx >= 0 ? sorted.slice(prevIdx + 1) : [])
    : sorted;
  return appended.find((m) => m.authorId !== userId)?.id ?? null;
};

const locationZoom = 15;
const tileSize = 256;
export const locationCardWidth = 256;
export const locationCardHeight = 200;

export const latLngToTileFraction = (lat: number, lng: number) => {
  const n = Math.pow(2, locationZoom);
  const latRad = (lat * Math.PI) / 180;
  return {
    x: ((lng + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) /
      2) * n,
  };
};

export const cartoTileUrl = (x: number, y: number) =>
  `https://basemaps.cartocdn.com/rastertiles/voyager/${locationZoom}/${x}/${y}.png`;

export const locationTileGrid = (lat: number, lng: number) => {
  const { x, y } = latLngToTileFraction(lat, lng);
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const px = (x - tx) * tileSize;
  const py = (y - ty) * tileSize;
  const col0 = px >= tileSize / 2 ? tx : tx - 1;
  const row0 = py >= tileSize / 2 ? ty : ty - 1;
  const offsetX = locationCardWidth / 2 - ((x - col0) * tileSize);
  const offsetY = locationCardHeight / 2 - ((y - row0) * tileSize);
  return {
    tiles: [
      { x: col0, y: row0 },
      { x: col0 + 1, y: row0 },
      { x: col0, y: row0 + 1 },
      { x: col0 + 1, y: row0 + 1 },
    ],
    offsetX,
    offsetY,
  };
};

export const googleMapsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps?q=${lat},${lng}`;

const playNote =
  (ctx: AudioContext) =>
  (frequency: number, startTime: number, duration: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.15, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration);
  };

export const playNotificationSound = () => {
  const ctx = new AudioContext();
  const now = ctx.currentTime;
  const note = playNote(ctx);
  note(523.25, now, 0.15);
  note(659.25, now + 0.12, 0.15);
  note(783.99, now + 0.24, 0.25);
};

const tsOf = (e: TimelineEntry): number =>
  e.kind === "message"
    ? e.msg.timestamp
    : e.kind === "stream"
    ? e.stream.timestamp
    : e.kind === "spinner"
    ? e.spinner.timestamp
    : e.kind === "typing"
    ? e.timestamp
    : e.progress.timestamp;

export const buildTimeline = (
  messages: AbstracChatMessage[],
  spinners: ActiveSpinner[],
  progress: ActiveProgress[],
  streams: ActiveStream[],
): TimelineEntry[] => {
  const sorted = sortKey((x: AbstracChatMessage) => x.timestamp)(messages);
  const msgEntries: TimelineEntry[] = sorted.map((msg, i) => ({
    kind: "message",
    msg,
    prevMsg: sorted[i - 1],
  }));
  const spinnerEntries: TimelineEntry[] = spinners.map((s) => ({
    kind: "spinner",
    spinner: s,
  }));
  const progressEntries: TimelineEntry[] = progress.map((p) => ({
    kind: "progress",
    progress: p,
  }));
  const streamEntries: TimelineEntry[] = streams
    .filter((s) => s.text.trim() !== "")
    .map((s) => ({
      kind: "stream",
      stream: s,
      prevMsg: sorted.filter((m) => m.timestamp <= s.timestamp).pop(),
    }));
  return sortKey(tsOf)([
    ...msgEntries,
    ...spinnerEntries,
    ...progressEntries,
    ...streamEntries,
  ]);
};

const splitWords = (s: string) => s.split(/(\s+)/).filter(Boolean);

const buildLcsRow = (prev: number[], a_i: string, b: string[]) =>
  b.reduce<number[]>(
    (row, bj, j) => {
      row[j + 1] = a_i === bj ? prev[j] + 1 : Math.max(prev[j + 1], row[j]);
      return row;
    },
    [0, ...Array<number>(b.length).fill(0)],
  );

const buildLcsTable = (a: string[], b: string[]) =>
  a.reduce<number[][]>(
    (table, ai) => [...table, buildLcsRow(table[table.length - 1], ai, b)],
    [Array<number>(b.length + 1).fill(0)],
  );

const backtrackDiff = (
  table: number[][],
  a: string[],
  b: string[],
  i: number,
  j: number,
): DiffPart[] => {
  if (i === 0 && j === 0) return [];
  if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
    return [...backtrackDiff(table, a, b, i - 1, j - 1), {
      text: a[i - 1],
      kind: "same",
    }];
  }
  if (j > 0 && (i === 0 || table[i][j - 1] >= table[i - 1][j])) {
    return [...backtrackDiff(table, a, b, i, j - 1), {
      text: b[j - 1],
      kind: "add",
    }];
  }
  return [...backtrackDiff(table, a, b, i - 1, j), {
    text: a[i - 1],
    kind: "del",
  }];
};

const mergeDiffParts = (parts: DiffPart[]) =>
  parts.reduce<DiffPart[]>(
    (acc, part) =>
      !empty(acc) && acc[acc.length - 1].kind === part.kind
        ? [...acc.slice(0, -1), {
          text: acc[acc.length - 1].text + part.text,
          kind: part.kind,
        }]
        : [...acc, part],
    [],
  );

export const wordDiff = (oldText: string, newText: string) => {
  const a = splitWords(oldText);
  const b = splitWords(newText);
  return mergeDiffParts(
    backtrackDiff(buildLcsTable(a, b), a, b, a.length, b.length),
  );
};

export const successorText = (
  edits: EditHistoryEntry[],
  currentText: string,
  i: number,
) =>
  i === edits.length - 1
    ? edits.length > 1 ? edits[0].text : currentText
    : i === edits.length - 2
    ? currentText
    : edits[i + 1].text;

export const submitEdit =
  (onEdit: (text: string) => void, text: string, originalText: string) =>
  (setIsEditing: (v: boolean) => void) => {
    if (text.trim() && text !== originalText) onEdit(text);
    setIsEditing(false);
  };

export const computeTimeAgo = (timestamp: number) => {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - timestamp;
  if (diff < 60000) return "just now";
  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000);
    return `${minutes} minute${minutes !== 1 ? "s" : ""} ago`;
  }
  if (date.toDateString() === now.toDateString()) {
    const hours = Math.floor(diff / 3600000);
    return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
  }
  const showYear = date.getFullYear() !== now.getFullYear();
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(showYear ? { year: "numeric" } : {}),
  });
};

export const formatFullTimestamp = (timestamp: number) =>
  new Date(timestamp).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

export const getAutocompleteState = (text: string, cursorIndex: number) => {
  const textBeforeCursor = text.slice(0, cursorIndex);
  const lastAtSymbolIndex = textBeforeCursor.lastIndexOf("@");
  if (lastAtSymbolIndex === -1) return null;
  if (
    lastAtSymbolIndex > 0 && !/\s/.test(textBeforeCursor[lastAtSymbolIndex - 1])
  ) return null;
  const searchQuery = textBeforeCursor.slice(lastAtSymbolIndex + 1);
  if (/\s/.test(searchQuery)) return null;
  return { triggerIndex: lastAtSymbolIndex, filter: searchQuery };
};

export const filterParticipants = (
  participants: { publicSignKey: string; name: string; avatar: string }[],
  filter: string,
) => {
  const query = filter.toLowerCase();
  return participants.filter(
    ({ name, publicSignKey }) =>
      name.toLowerCase().includes(query) ||
      publicSignKey.toLowerCase().includes(query),
  );
};

export const insertMention = (
  text: string,
  triggerIndex: number,
  cursorIndex: number,
  participantName: string,
) => {
  const mention = `@${participantName} `;
  return {
    newText: text.slice(0, triggerIndex) + mention + text.slice(cursorIndex),
    newCursorIndex: triggerIndex + mention.length,
  };
};

const staleTimeoutMs = 3600000;

export const isStale = (timestamp: number) =>
  Date.now() - timestamp > staleTimeoutMs;

export const nextVisibleText = (target: string, visible: string) => {
  if (visible === target) return visible;
  if (!target.startsWith(visible)) return target;
  const remaining = target.slice(visible.length);
  const tagMatch = remaining.match(/^<[a-zA-Z\/][^>]*>/);
  if (tagMatch) return visible + tagMatch[0];
  return target.slice(0, visible.length + 1);
};

export const sendingStatusText = (
  sendingType?: "audio" | "image" | "file" | null,
) => {
  if (sendingType === "image") return "Uploading image...";
  if (sendingType === "file") return "Sending file...";
  return "Sending audio...";
};

export const oneMinuteMs = 60_000;

export const getActiveSpinnerIds = (
  spinners: ActiveSpinner[],
  progress: ActiveProgress[],
): Set<string> =>
  new Set([
    ...spinners.filter((s) => s.active && !isStale(s.timestamp)).map((s) =>
      s.elementId
    ),
    ...progress.filter((p) => p.percentage < 1 && !isStale(p.timestamp)).map(
      (p) => p.elementId,
    ),
  ]);

export const findCompletedSpinners = ({
  spinners,
  progress,
  prevActiveIds,
  now,
  isLoading,
  isInitialLoad,
}: {
  spinners: ActiveSpinner[];
  progress: ActiveProgress[];
  prevActiveIds: Set<string>;
  now: number;
  isLoading?: boolean;
  isInitialLoad?: boolean;
}): (ActiveSpinner | ActiveProgress)[] =>
  isLoading || isInitialLoad ? [] : [
    ...spinners.filter(
      (s) =>
        !s.active && !isStale(s.timestamp) &&
        prevActiveIds.has(s.elementId) &&
        now - s.timestamp > oneMinuteMs,
    ),
    ...progress.filter(
      (p) =>
        p.percentage >= 1 && !isStale(p.timestamp) &&
        prevActiveIds.has(p.elementId) &&
        now - p.timestamp > oneMinuteMs,
    ),
  ];

export const findNewIncomingMessages = ({
  messages,
  prevCount,
  userId,
  sessionStart,
  isLoading,
  isInitialLoad,
}: {
  messages: AbstracChatMessage[];
  prevCount: number;
  userId: string;
  sessionStart: number;
  isLoading?: boolean;
  isInitialLoad?: boolean;
}): AbstracChatMessage[] =>
  isLoading || isInitialLoad || prevCount <= 0 || messages.length <= prevCount
    ? []
    : sortKey((m: AbstracChatMessage) => m.timestamp)(messages)
      .slice(prevCount)
      .filter((m) => m.authorId !== userId && m.timestamp > sessionStart);

export type PendingOptimisticMessage = {
  msg: AbstracChatMessage;
  knownRealIds: ReadonlySet<string>;
  minTimestamp: number;
};

export const nextOptimisticTimestamp = (
  messages: AbstracChatMessage[],
  streams: ActiveStream[],
  optimistic: PendingOptimisticMessage[],
  now = Date.now(),
) =>
  [
    ...messages.map((m) => m.timestamp + 1),
    ...streams.map((s) => s.timestamp + 1),
    ...optimistic.map((o) => o.msg.timestamp + 1),
  ].reduce((max, ts) => Math.max(max, ts), now);

export const createPendingOptimisticMessage = ({
  id,
  userId,
  text,
  replyTo,
  attachments,
  messages,
  streams,
  optimistic,
  now = Date.now(),
}: {
  id: string;
  userId: string;
  text: string;
  replyTo?: ReplyQuote;
  attachments?: Attachment[];
  messages: AbstracChatMessage[];
  streams: ActiveStream[];
  optimistic: PendingOptimisticMessage[];
  now?: number;
}): PendingOptimisticMessage => ({
  msg: {
    id,
    authorId: userId,
    authorName: "",
    text,
    timestamp: nextOptimisticTimestamp(messages, streams, optimistic, now),
    ...(replyTo ? { replyTo } : {}),
    ...(attachments && !empty(attachments) ? { attachments } : {}),
  },
  knownRealIds: new Set(
    messages
      .filter(
        (m) =>
          m.authorId === userId &&
          m.text === text &&
          attachmentsMatch(attachments, m.attachments),
      )
      .map((m) => m.id),
  ),
  minTimestamp: empty(messages)
    ? -Infinity
    : messages.reduce((min, m) => Math.min(min, m.timestamp), Infinity),
});

export const pruneOptimisticMessages = (
  messages: AbstracChatMessage[],
  optimistic: PendingOptimisticMessage[],
  userId: string,
): PendingOptimisticMessage[] => {
  if (empty(optimistic)) return optimistic;
  const ownReal = messages.filter((m) => m.authorId === userId);
  const { remaining } = optimistic.reduce<{
    consumedIds: ReadonlySet<string>;
    remaining: PendingOptimisticMessage[];
  }>(
    ({ consumedIds, remaining }, entry) => {
      const matched = ownReal.find(
        (m) =>
          m.text === entry.msg.text &&
          attachmentsMatch(entry.msg.attachments, m.attachments) &&
          !entry.knownRealIds.has(m.id) &&
          !consumedIds.has(m.id) &&
          m.timestamp >= entry.minTimestamp,
      );
      return matched
        ? { consumedIds: new Set([...consumedIds, matched.id]), remaining }
        : { consumedIds, remaining: [...remaining, entry] };
    },
    { consumedIds: new Set(), remaining: [] },
  );
  return remaining.length === optimistic.length ? optimistic : remaining;
};

export const mergeOptimisticMessages = (
  messages: AbstracChatMessage[],
  optimistic: PendingOptimisticMessage[],
  userId: string,
): AbstracChatMessage[] => {
  if (empty(optimistic)) return messages;
  const remaining = pruneOptimisticMessages(messages, optimistic, userId);
  return empty(remaining)
    ? messages
    : [...messages, ...remaining.map((entry) => entry.msg)];
};

export const shouldApplyInitialInput = ({
  initialInput,
  lastAppliedInitialInput,
  currentInput,
}: {
  initialInput?: string;
  lastAppliedInitialInput: string;
  currentInput: string;
}) =>
  Boolean(initialInput) &&
  initialInput !== lastAppliedInitialInput &&
  currentInput === "";
