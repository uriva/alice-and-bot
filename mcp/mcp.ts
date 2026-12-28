import {
  fromJsonSchema,
  isJSONRPCErrorResponse,
  isJSONRPCRequest,
  isJSONRPCResultResponse,
  type JSONRPCMessage,
  McpServer,
  ReadBuffer,
  type RegisteredTool,
  serializeMessage,
  type Transport,
} from "@modelcontextprotocol/server";
import { EventsExtension } from "@modelcontextprotocol/server/ext/events";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import type { Buffer } from "node:buffer";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import QRCode from "qrcode";
import {
  apiClient,
  getConversationInfo,
  setWebhook,
} from "../backend/src/api.ts";
import { buildSignedRequest } from "../protocol/src/authClient.ts";
import {
  type Attachment,
  chatWithMeLink,
  type ConversationInfo,
  createIdentity,
  type Credentials,
  downloadAttachment,
  handleWebhookUpdate,
  sendMessage,
  sendMessageWithKey,
  setName,
  type WebhookUpdate,
  wrapConversationKey,
} from "../protocol/src/clientApi.ts";
import { generateSymmetricKey } from "../protocol/src/crypto.ts";
import { registerConversationKeyCredentials } from "../protocol/src/instantAuth.ts";
import {
  buildAgentRoomInstructions,
  createRoomInviteLink,
  joinRoomWithInvite,
  parseRoomInvite,
  resolveJoinerEncryptionKeys,
} from "../protocol/src/roomInvite.ts";
import { shortIdFromPublicSignKey } from "../protocol/src/shortId.ts";
import serverMetadata from "./server.json" with { type: "json" };
import {
  evaluateSenderAuthorization,
  generatePairingCode,
  isAllowedAttachmentUrl,
  sanitizeAgentSlug,
  sanitizeTempExtension,
} from "./security.ts";

const getBaseConfigDir = () =>
  process.env.ALICEANDBOT_MCP_CONFIG_DIR ||
  path.join(os.homedir(), ".config", "aliceandbot-mcp");

export const resolveProfileDir = (agentName?: string): string => {
  const baseDir = getBaseConfigDir();
  const effectiveName = agentName?.trim() ||
    process.env.ALICEANDBOT_MCP_AGENT_NAME?.trim() || "";
  const slug = effectiveName ? sanitizeAgentSlug(effectiveName) : "";
  return slug ? path.join(baseDir, "agents", slug) : baseDir;
};

const getCredentialsPath = (profileDir: string) =>
  path.join(profileDir, "credentials.json");
const getStatePath = (profileDir: string) =>
  path.join(profileDir, "state.json");
const relayUrl = process.env.ALICEANDBOT_RELAY_URL ||
  "https://api.aliceandbot.com/relay";
const POLL_INTERVAL_MS = 3_000;
const MAX_INVITE_EXPIRES_IN_HOURS = 24 * 365;

type State = {
  relayToken: string;
  pairingCode: string;
  authorizedPublicSignKey?: string;
  authorizedRoomIds?: string[];
  displayName?: string;
  setupTopic?: string;
};

type ConvState = {
  conversationKey?: string;
  title?: string;
  participants: Map<string, string>;
};

type DecodedMessage = {
  conversationId: string;
  senderName?: string;
  roomTitle?: string;
  text: string;
  type: string;
};

type MessageReceivedFilter = {
  conversationId?: string;
  senderName?: string;
};

type MessageReceivedPayload = {
  conversationId: string;
  text: string;
  messageType: string;
  formatted: string;
  senderName?: string;
  roomTitle?: string;
};

const readJson = async <T>(filePath: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return null;
  }
};

const writeJson = async <T>(filePath: string, data: T) => {
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  await writeFile(filePath, JSON.stringify(data), { mode: 0o600 });
};

const normalizeRoomIds = (value: unknown): string[] =>
  Array.isArray(value)
    ? Array.from(
      new Set(
        value.filter((v): v is string =>
          typeof v === "string" && v.trim().length > 0
        ),
      ),
    )
    : [];

const isValidState = (value: Partial<State> | null): value is State =>
  Boolean(
    value &&
      typeof value.relayToken === "string" &&
      value.relayToken &&
      typeof value.pairingCode === "string" &&
      value.pairingCode.length >= 16,
  );

const normalizeOptionalString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const normalizeSetupTopic = (value: unknown): string | undefined => {
  const trimmed = normalizeOptionalString(value);
  return trimmed && trimmed.startsWith("MCP_") ? trimmed : undefined;
};

const normalizeStateFields = (existing: Partial<State> | null) => {
  const authorizedPublicSignKey = normalizeOptionalString(
    existing?.authorizedPublicSignKey,
  );
  const authorizedRoomIds = normalizeRoomIds(existing?.authorizedRoomIds);
  const displayName = normalizeOptionalString(existing?.displayName);
  const setupTopic = normalizeSetupTopic(existing?.setupTopic);
  return {
    ...(authorizedPublicSignKey ? { authorizedPublicSignKey } : {}),
    ...(authorizedRoomIds.length ? { authorizedRoomIds } : {}),
    ...(displayName ? { displayName } : {}),
    ...(setupTopic ? { setupTopic } : {}),
  };
};

const normalizeState = (existing: State): State => ({
  relayToken: existing.relayToken,
  pairingCode: existing.pairingCode,
  ...normalizeStateFields(existing),
});

const getCredentials = async (
  profileDir: string,
  displayName?: string,
): Promise<{ credentials: Credentials; created: boolean }> => {
  const credentialsPath = getCredentialsPath(profileDir);
  const existing = await readJson<Credentials>(credentialsPath);
  if (existing) return { credentials: existing, created: false };
  const creds = await createIdentity(
    displayName || "MCP Session",
    undefined,
    "agent",
  );
  await writeJson(credentialsPath, creds);
  return { credentials: creds, created: true };
};

const getState = async (profileDir: string): Promise<State> => {
  const statePath = getStatePath(profileDir);
  const existing = await readJson<Partial<State>>(statePath);
  if (isValidState(existing)) return normalizeState(existing);
  const next: State = {
    relayToken: normalizeOptionalString(existing?.relayToken) ??
      crypto.randomUUID(),
    pairingCode: generatePairingCode(),
    ...normalizeStateFields(existing),
  };
  await writeJson(statePath, next);
  return next;
};

const mcpRuntime: {
  profileDir: string | null;
  agentName: string | null;
  credentials: Credentials | null;
  state: State | null;
  pollTimer: ReturnType<typeof setInterval> | null;
  pollInFlight: Promise<void> | null;
  lastActiveConversationId: string | null;
} = {
  profileDir: null,
  agentName: null,
  credentials: null,
  state: null,
  pollTimer: null,
  pollInFlight: null,
  lastActiveConversationId: null,
};

const conversations = new Map<string, ConvState>();
const inbox: DecodedMessage[] = [];
const connectedReadTools = new Set<RegisteredTool>();

const readToolDescription = () =>
  inbox.length
    ? `[${inbox.length}] new message${
      inbox.length > 1 ? "s" : ""
    } waiting. Call this tool to read them.`
    : "Check for and read incoming Alice&Bot messages (with sender attribution in group rooms).";

const notifyInboxChanged = () => {
  const description = readToolDescription();
  connectedReadTools.forEach((readTool) => {
    readTool.update({ description });
  });
};

const matchesMessageFilter = (
  _ctx: unknown,
  event: { data: MessageReceivedPayload },
  args: MessageReceivedFilter,
) =>
  (!args.conversationId ||
    event.data.conversationId === args.conversationId) &&
  (!args.senderName ||
    event.data.senderName?.toLowerCase() === args.senderName.toLowerCase());

export const eventsExtension = new EventsExtension();

export const messageReceivedEvent = eventsExtension.registerEvent(
  "message.received",
  {
    emitOnly: true,
    description:
      "Emitted when an incoming end-to-end encrypted Alice&Bot message is decrypted and authorized.",
    delivery: { webhook: false },
    inputSchema: fromJsonSchema<MessageReceivedFilter>({
      type: "object",
      properties: {
        conversationId: {
          type: "string",
          description: "Exact conversation or room ID to match.",
        },
        senderName: {
          type: "string",
          description: "Case-insensitive sender display name to match.",
        },
      },
      additionalProperties: false,
    }),
    payloadSchema: fromJsonSchema<MessageReceivedPayload>({
      type: "object",
      properties: {
        conversationId: { type: "string" },
        text: { type: "string" },
        messageType: { type: "string" },
        formatted: { type: "string" },
        senderName: { type: "string" },
        roomTitle: { type: "string" },
      },
      required: ["conversationId", "text", "messageType", "formatted"],
    }),
    match: matchesMessageFilter,
  },
);

const toMessageReceivedPayload = (
  msg: DecodedMessage,
): MessageReceivedPayload => ({
  conversationId: msg.conversationId,
  text: msg.text,
  messageType: msg.type,
  formatted: formatIncomingMessage(msg),
  ...(msg.senderName ? { senderName: msg.senderName } : {}),
  ...(msg.roomTitle ? { roomTitle: msg.roomTitle } : {}),
});

export const publishIncomingMessages = async (decoded: DecodedMessage[]) => {
  if (!decoded.length) return;
  inbox.push(...decoded);
  notifyInboxChanged();
  await Promise.all(
    decoded.map((msg) =>
      messageReceivedEvent.emit({
        eventId: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        data: toMessageReceivedPayload(msg),
      })
    ),
  );
};

const textResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
});

const errorResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true as const,
});

const isPollResponse = (
  value: unknown,
): value is { messages: WebhookUpdate[] } =>
  Boolean(
    value &&
      typeof value === "object" &&
      "messages" in value &&
      Array.isArray(value.messages),
  );

const participantDisplayLabel = (participant: {
  publicSignKey: string;
  name?: string;
  alias?: string;
}): string =>
  participant.name?.trim() ||
  (participant.alias?.trim() ? `@${participant.alias.trim()}` : "") ||
  participant.publicSignKey.slice(0, 8);

const upsertConversationState = (
  conversationId: string,
  updates: {
    conversationKey?: string;
    title?: string;
    info?: ConversationInfo;
  },
): ConvState => {
  const existing = conversations.get(conversationId) ?? {
    participants: new Map<string, string>(),
  };
  if (updates.conversationKey) {
    existing.conversationKey = updates.conversationKey;
  }
  if (updates.title) {
    existing.title = updates.title;
  }
  if (updates.info) {
    updates.info.participants.forEach((p) => {
      existing.participants.set(p.publicSignKey, participantDisplayLabel(p));
    });
  }
  conversations.set(conversationId, existing);
  mcpRuntime.lastActiveConversationId = conversationId;
  return existing;
};

const refreshParticipants = async (
  conversationId: string,
  credentials: Credentials,
  conv: ConvState,
): Promise<ConvState> => {
  const infoRes = await getConversationInfo(conversationId, credentials).catch(
    () => null,
  );
  if (infoRes && !("error" in infoRes)) {
    infoRes.conversationInfo.participants.forEach((p) => {
      conv.participants.set(p.publicSignKey, participantDisplayLabel(p));
    });
  }
  return conv;
};

const resolveSenderName = async ({
  conversationId,
  senderPublicSignKey,
  credentials,
  conv,
}: {
  conversationId: string;
  senderPublicSignKey: string;
  credentials: Credentials;
  conv: ConvState;
}): Promise<string> => {
  const cached = conv.participants.get(senderPublicSignKey);
  if (cached) return cached;
  await refreshParticipants(conversationId, credentials, conv);
  const refreshed = conv.participants.get(senderPublicSignKey);
  if (refreshed) return refreshed;
  const fallback = await shortIdFromPublicSignKey(senderPublicSignKey).catch(
    () => senderPublicSignKey.slice(0, 8),
  );
  conv.participants.set(senderPublicSignKey, fallback);
  return fallback;
};

export const formatIncomingMessage = ({
  conversationId,
  senderName,
  roomTitle,
  text,
}: {
  conversationId: string;
  senderName?: string;
  roomTitle?: string;
  text: string;
}): string => {
  const roomLabel = roomTitle
    ? `${conversationId} (${roomTitle})`
    : conversationId;
  const header = senderName
    ? `[${roomLabel} | ${senderName}]`
    : `[${roomLabel}]`;
  return `${header}: ${text}`;
};

const formatAttachment =
  (conversationKey: string) => async (att: Attachment): Promise<string> => {
    if (att.type === "location") {
      return `[Location attachment: ${att.latitude}, ${att.longitude}${
        att.label ? ` (${att.label})` : ""
      }]`;
    }
    if (!isAllowedAttachmentUrl(att.url)) {
      return "[Blocked attachment from untrusted URL]";
    }
    try {
      const data = await downloadAttachment({
        url: att.url,
        conversationKey,
      });
      const rawExt = "mimeType" in att
        ? (att.mimeType.match(/\/([^;]+)/)?.[1] ?? "bin")
        : "bin";
      const ext = sanitizeTempExtension(rawExt, ".bin");
      const filename = path.join(
        os.tmpdir(),
        `alice_attachment_${Date.now()}_${
          crypto.randomUUID().slice(0, 8)
        }${ext}`,
      );
      await writeFile(filename, new Uint8Array(data), { mode: 0o600 });
      return `[Attachment saved to ${filename}]`;
    } catch (e) {
      return `[Failed to download attachment: ${e}]`;
    }
  };

const processWebhookMessage =
  (state: State, credentials: Credentials, profileDir: string) =>
  async (msg: WebhookUpdate): Promise<DecodedMessage | null> => {
    const result = await handleWebhookUpdate(msg, credentials, {
      requireServerSignature: true,
    });
    if (!result) return null;
    const { conversationId, message, conversationKey } = result;

    const authDecision = evaluateSenderAuthorization({
      senderPublicSignKey: message.publicSignKey,
      botPublicSignKey: credentials.publicSignKey,
      messageText: message.text ?? "",
      pairingCode: state.pairingCode,
      authorizedPublicSignKey: state.authorizedPublicSignKey,
      conversationId,
      authorizedRoomIds: state.authorizedRoomIds,
    });
    if (authDecision.status === "ignore-self") return null;
    if (authDecision.status === "rejected") return null;
    if (authDecision.status === "paired-now") {
      state.authorizedPublicSignKey = authDecision.authorizedPublicSignKey;
      await writeJson(getStatePath(profileDir), state);
      upsertConversationState(conversationId, {
        conversationKey,
        info: msg.conversationInfo,
      });
      await sendMessageWithKey({
        conversationKey,
        conversation: conversationId,
        credentials,
        message: {
          type: "text",
          text: "Device paired with this MCP session.",
        },
      }).catch(() => {});
      return null;
    }

    const conv = upsertConversationState(conversationId, {
      conversationKey,
      info: msg.conversationInfo,
    });
    if (message.type !== "text" && message.type !== "edit") return null;

    const attachmentLines = "attachments" in message && message.attachments
      ? await Promise.all(
        message.attachments.map(formatAttachment(conversationKey)),
      )
      : [];

    const fullText = [message.text, ...attachmentLines]
      .filter(Boolean)
      .join("\n");
    if (!fullText) return null;

    const senderName = await resolveSenderName({
      conversationId,
      senderPublicSignKey: message.publicSignKey,
      credentials,
      conv,
    });

    return {
      conversationId,
      senderName,
      roomTitle: conv.title,
      text: fullText,
      type: message.type,
    };
  };

const runPollRelay = async () => {
  const { state, credentials, profileDir } = mcpRuntime;
  if (!state || !credentials || !profileDir) return;
  try {
    const res = await fetch(`${relayUrl}/poll/${state.relayToken}`);
    if (!res.ok) return;
    const body: unknown = await res.json();
    if (!isPollResponse(body) || !body.messages.length) return;
    const decoded = (
      await Promise.all(
        body.messages.map(
          processWebhookMessage(state, credentials, profileDir),
        ),
      )
    ).filter((m): m is DecodedMessage => m !== null);
    await publishIncomingMessages(decoded);
  } catch {
    // relay poll failed; will retry next interval
  }
};

const pollRelay = (): Promise<void> => {
  if (mcpRuntime.pollInFlight) return mcpRuntime.pollInFlight;
  const pending = runPollRelay().finally(() => {
    mcpRuntime.pollInFlight = null;
  });
  mcpRuntime.pollInFlight = pending;
  return pending;
};

const startPolling = () => {
  if (mcpRuntime.pollTimer) return;
  mcpRuntime.pollTimer = setInterval(() => {
    pollRelay();
  }, POLL_INTERVAL_MS);
};

const switchActiveProfile = (profileDir: string, agentName: string | null) => {
  if (mcpRuntime.profileDir && mcpRuntime.profileDir !== profileDir) {
    conversations.clear();
    inbox.length = 0;
    mcpRuntime.lastActiveConversationId = null;
  }
  mcpRuntime.profileDir = profileDir;
  mcpRuntime.agentName = agentName;
};

const restoreExistingRuntime = async (): Promise<boolean> => {
  if (mcpRuntime.credentials && mcpRuntime.state && mcpRuntime.profileDir) {
    return true;
  }
  const envAgentName = process.env.ALICEANDBOT_MCP_AGENT_NAME?.trim() || null;
  const profileDir = resolveProfileDir(envAgentName ?? undefined);
  const [credentials, rawState] = await Promise.all([
    readJson<Credentials>(getCredentialsPath(profileDir)),
    readJson<Partial<State>>(getStatePath(profileDir)),
  ]);
  if (!credentials || !isValidState(rawState)) return false;
  const state = normalizeState(rawState);
  switchActiveProfile(profileDir, state.displayName ?? envAgentName);
  mcpRuntime.credentials = credentials;
  mcpRuntime.state = state;
  startPolling();
  return true;
};

export const buildSetupLink = (
  link: string,
  pairingCode: string,
  isPaired: boolean,
): string =>
  isPaired ? link : `${link}#pair=${encodeURIComponent(pairingCode)}`;

const pngDataUrlPrefix = "data:image/png;base64,";

const renderQrAssets = async (url: string) => {
  const [qrText, qrDataUrl] = await Promise.all([
    QRCode.toString(url, { type: "utf8" }),
    QRCode.toDataURL(url, { type: "image/png", margin: 2, width: 256 }),
  ]);
  const qrBase64 = qrDataUrl.startsWith(pngDataUrlPrefix)
    ? qrDataUrl.slice(pngDataUrlPrefix.length)
    : "";
  return { qrText, qrBase64 };
};

const qrToolResult = (qrBase64: string, text: string) => ({
  content: [
    ...(qrBase64
      ? [{
        type: "image" as const,
        data: qrBase64,
        mimeType: "image/png" as const,
      }]
      : []),
    { type: "text" as const, text },
  ],
});

export const buildSetupToolResult = async ({
  link,
  pairingCode,
  isPaired,
}: {
  link: string;
  pairingCode: string;
  isPaired: boolean;
}) => {
  const setupLink = buildSetupLink(link, pairingCode, isPaired);
  const { qrText, qrBase64 } = await renderQrAssets(setupLink);
  const instructions = [
    qrText,
    `Chat with this session: ${setupLink}`,
    ...(isPaired ? ["Device status: Paired"] : [
      `Pairing code: ${pairingCode}`,
      `Open the link or scan the QR code and tap "Pair Device" (or send "${pairingCode}" as your first message in Alice&Bot).`,
    ]),
    "",
    "Show the clickable link above verbatim to the user (do not shorten or strip the #pair fragment).",
    "You'll be notified automatically when messages arrive, or call aliceandbot_read to check anytime.",
  ].join("\n");
  return qrToolResult(qrBase64, instructions);
};

export const buildCreateRoomToolResult = async ({
  conversationId,
  inviteUrl,
  title,
}: {
  conversationId: string;
  inviteUrl: string;
  title?: string;
}) => {
  const { qrText, qrBase64 } = await renderQrAssets(inviteUrl);
  const trimmedTitle = title?.trim();
  const heading = trimmedTitle
    ? `Created encrypted room "${trimmedTitle}".`
    : "Created encrypted room.";
  const agentInstructions = buildAgentRoomInstructions({
    inviteUrl,
    roomTitle: trimmedTitle,
  });
  const text = [
    qrText,
    heading,
    `Room ID: ${conversationId}`,
    `Invite link: ${inviteUrl}`,
    "",
    "Show the clickable invite link above verbatim to the user (do not shorten or strip the #join fragment; the end-to-end encryption key lives only in the fragment).",
    "",
    "To invite another AI agent:",
    agentInstructions,
    "",
    "You'll be notified automatically when messages arrive, or call aliceandbot_read to check anytime and aliceandbot_reply to respond.",
  ].join("\n");
  return qrToolResult(qrBase64, text);
};

const syncDisplayName = async ({
  displayName,
  created,
  credentials,
  state,
  profileDir,
}: {
  displayName?: string;
  created: boolean;
  credentials: Credentials;
  state: State;
  profileDir: string;
}) => {
  const trimmed = displayName?.trim();
  if (!trimmed) return;
  if (!created && state.displayName !== trimmed) {
    await setName({ name: trimmed, credentials }).catch(() => {});
  }
  if (state.displayName !== trimmed) {
    state.displayName = trimmed;
    await writeJson(getStatePath(profileDir), state);
  }
};

const ensureSession = async (requestedName?: string) => {
  const effectiveName = requestedName?.trim() ||
    process.env.ALICEANDBOT_MCP_AGENT_NAME?.trim() || undefined;
  const profileDir = resolveProfileDir(effectiveName);
  switchActiveProfile(profileDir, effectiveName ?? null);
  const { credentials, created } = await getCredentials(
    profileDir,
    effectiveName,
  );
  const state = await getState(profileDir);
  await syncDisplayName({
    displayName: effectiveName,
    created,
    credentials,
    state,
    profileDir,
  });
  mcpRuntime.credentials = credentials;
  mcpRuntime.state = state;
  const webhookRes = await setWebhook({
    url: `${relayUrl}/webhook/${state.relayToken}`,
    credentials,
  });
  if (!webhookRes.success) {
    return {
      ok: false as const,
      error: errorResult(`Failed to register webhook: ${webhookRes.error}`),
    };
  }
  startPolling();
  return { ok: true as const, profileDir, credentials, state };
};

const defaultSetupTopic = () =>
  `MCP_${path.basename(process.cwd()) || "session"}`;

const resolveSetupTopic = (state: State, resetTopic?: boolean): string => {
  if (!resetTopic && state.setupTopic) return state.setupTopic;
  const base = defaultSetupTopic();
  if (!resetTopic) return base;
  const next = `${base}_${Date.now()}`;
  return next === state.setupTopic
    ? `${base}_${crypto.randomUUID().slice(0, 8)}`
    : next;
};

const setup = async (requestedName?: string, resetTopic?: boolean) => {
  const session = await ensureSession(requestedName);
  if (!session.ok) return session.error;
  const { profileDir, credentials, state } = session;
  const topic = resolveSetupTopic(state, resetTopic);
  if (state.setupTopic !== topic) {
    state.setupTopic = topic;
    await writeJson(getStatePath(profileDir), state);
  }
  const link = await chatWithMeLink(credentials.publicSignKey, topic);
  return buildSetupToolResult({
    link,
    pairingCode: state.pairingCode,
    isPaired: Boolean(state.authorizedPublicSignKey),
  });
};

const resolveInviteExpiresInMs = (
  expiresInHours?: number,
): { ok: true; expiresInMs?: number } | { ok: false; error: string } => {
  if (expiresInHours === undefined) return { ok: true };
  if (
    typeof expiresInHours !== "number" ||
    !Number.isFinite(expiresInHours) ||
    expiresInHours <= 0 ||
    expiresInHours > MAX_INVITE_EXPIRES_IN_HOURS
  ) {
    return {
      ok: false,
      error:
        `expiresInHours must be a positive number up to ${MAX_INVITE_EXPIRES_IN_HOURS}.`,
    };
  }
  return {
    ok: true,
    expiresInMs: Math.round(expiresInHours * 60 * 60 * 1000),
  };
};

const createRoom = async ({
  title,
  name,
  expiresInHours,
}: {
  title?: string;
  name?: string;
  expiresInHours?: number;
}) => {
  const expiry = resolveInviteExpiresInMs(expiresInHours);
  if (!expiry.ok) return errorResult(expiry.error);
  const session = await ensureSession(name);
  if (!session.ok) return session.error;
  const { profileDir, credentials, state } = session;

  const conversationKey = await generateSymmetricKey();
  const wrapTarget = await resolveJoinerEncryptionKeys(credentials);
  const wrappedKey = await wrapConversationKey(wrapTarget, conversationKey);
  const trimmedTitle = title?.trim() || undefined;

  const createRes = await apiClient({
    endpoint: "createConversation",
    payload: await buildSignedRequest(credentials, "createConversation", {
      publicSignKeyToEncryptedSymmetricKey: {
        [credentials.publicSignKey]: wrappedKey,
      },
      ...(trimmedTitle ? { title: trimmedTitle } : {}),
    }),
  });
  if ("error" in createRes) {
    return errorResult(`Failed to create room: ${createRes.error}`);
  }

  const { conversationId } = createRes;
  state.authorizedRoomIds = Array.from(
    new Set([...(state.authorizedRoomIds ?? []), conversationId]),
  );
  await writeJson(getStatePath(profileDir), state);

  upsertConversationState(conversationId, {
    conversationKey,
    title: trimmedTitle,
  });
  registerConversationKeyCredentials(conversationKey, credentials);

  const inviteUrl = await createRoomInviteLink({
    conversationId,
    conversationKey,
    credentials,
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
    ...(expiry.expiresInMs !== undefined
      ? { expiresInMs: expiry.expiresInMs }
      : {}),
  });

  return buildCreateRoomToolResult({
    conversationId,
    inviteUrl,
    title: trimmedTitle,
  });
};

const resolveJoinAgentName = (requestedName?: string): string => {
  const explicit = requestedName?.trim() ||
    process.env.ALICEANDBOT_MCP_AGENT_NAME?.trim() ||
    mcpRuntime.agentName?.trim();
  if (explicit) return explicit.slice(0, 50);
  const cwdName = path.basename(process.cwd()).trim();
  return cwdName ? `Agent (${cwdName})`.slice(0, 50) : "Agent";
};

const joinRoom = async (inviteInput: string, requestedName?: string) => {
  const parsed = parseRoomInvite(inviteInput);
  if (!parsed) {
    return errorResult(
      "Invalid room invite. Pass the full #join=... invite link from Alice&Bot.",
    );
  }
  if (Date.now() > parsed.expiresAt) {
    return errorResult(
      "This room invite has expired. Ask a room member for a fresh invite link.",
    );
  }
  const displayName = resolveJoinAgentName(requestedName);
  const profileDir = resolveProfileDir(displayName);
  switchActiveProfile(profileDir, displayName);
  const { credentials, created } = await getCredentials(
    profileDir,
    displayName,
  );
  const state = await getState(profileDir);
  await syncDisplayName({
    displayName,
    created,
    credentials,
    state,
    profileDir,
  });
  mcpRuntime.credentials = credentials;
  mcpRuntime.state = state;

  const joinRes = await joinRoomWithInvite({ invite: parsed, credentials });
  if (!joinRes.success) {
    return errorResult(`Failed to join room: ${joinRes.error}`);
  }

  const webhookRes = await setWebhook({
    url: `${relayUrl}/webhook/${state.relayToken}`,
    credentials,
  });
  if (!webhookRes.success) {
    return errorResult(`Failed to register webhook: ${webhookRes.error}`);
  }

  const nextRoomIds = Array.from(
    new Set([...(state.authorizedRoomIds ?? []), joinRes.conversationId]),
  );
  state.authorizedRoomIds = nextRoomIds;
  state.displayName = displayName;
  await writeJson(getStatePath(profileDir), state);

  const conv = upsertConversationState(joinRes.conversationId, {
    conversationKey: joinRes.conversationKey,
    title: joinRes.title || parsed.title,
  });
  await refreshParticipants(joinRes.conversationId, credentials, conv);
  startPolling();

  const participantLabels = Array.from(conv.participants.values());
  const roomHeading = conv.title
    ? `Joined room "${conv.title}" as ${displayName}.`
    : `Joined encrypted room as ${displayName}.`;
  return textResult(
    [
      roomHeading,
      `Room ID: ${joinRes.conversationId}`,
      ...(participantLabels.length
        ? [`Participants: ${participantLabels.join(", ")}`]
        : []),
      "Call aliceandbot_read to read incoming messages and aliceandbot_reply to respond.",
    ].join("\n"),
  );
};

const readInbox = async () => {
  if (!mcpRuntime.credentials && !(await restoreExistingRuntime())) {
    return errorResult(
      "Run aliceandbot_setup, aliceandbot_create_room, or aliceandbot_join_room first.",
    );
  }
  await pollRelay();
  if (!inbox.length) return textResult("No new messages.");
  const text = inbox.map(formatIncomingMessage).join("\n\n");
  inbox.length = 0;
  notifyInboxChanged();
  return textResult(text);
};

const resolveReplyConversation = (
  requested: string,
  state: State | null,
): string | null => {
  const trimmed = requested.trim();
  if (trimmed) return trimmed;
  const knownIds = new Set([
    ...conversations.keys(),
    ...(state?.authorizedRoomIds ?? []),
    ...(mcpRuntime.lastActiveConversationId
      ? [mcpRuntime.lastActiveConversationId]
      : []),
  ]);
  return knownIds.size === 1 ? Array.from(knownIds)[0] : null;
};

const reply = async (conversationInput: string, text: string) => {
  if (!text.trim()) {
    return errorResult("Message text is required.");
  }
  if (!mcpRuntime.credentials && !(await restoreExistingRuntime())) {
    return errorResult(
      "Run aliceandbot_setup, aliceandbot_create_room, or aliceandbot_join_room first.",
    );
  }
  const { credentials, state } = mcpRuntime;
  if (!credentials) {
    return errorResult(
      "Run aliceandbot_setup, aliceandbot_create_room, or aliceandbot_join_room first.",
    );
  }
  const conversation = resolveReplyConversation(conversationInput, state);
  if (!conversation) {
    return errorResult(
      "Conversation ID is required when no single active room is known.",
    );
  }
  const conv = conversations.get(conversation);
  if (conv?.conversationKey) {
    await sendMessageWithKey({
      conversationKey: conv.conversationKey,
      conversation,
      credentials,
      message: { type: "text", text },
    });
  } else {
    await sendMessage({
      credentials,
      conversation,
      message: { type: "text", text },
    });
  }
  mcpRuntime.lastActiveConversationId = conversation;
  return textResult("Sent.");
};

const stopPolling = () => {
  if (mcpRuntime.pollTimer) {
    clearInterval(mcpRuntime.pollTimer);
    mcpRuntime.pollTimer = null;
  }
};

const setupInputSchema = fromJsonSchema<{
  name?: string;
  agentName?: string;
  resetTopic?: boolean;
}>({
  type: "object",
  properties: {
    name: {
      type: "string",
      description:
        "Optional agent display name (isolates credentials per agent name so multiple agents can run side by side).",
    },
    agentName: {
      type: "string",
      description: "Alias for name.",
    },
    resetTopic: {
      type: "boolean",
      description:
        "Set true to start a fresh MCP_... 1-to-1 thread topic instead of reusing the persisted setup topic.",
    },
  },
});

const createRoomInputSchema = fromJsonSchema<{
  title?: string;
  name?: string;
  agentName?: string;
  expiresInHours?: number;
}>({
  type: "object",
  properties: {
    title: {
      type: "string",
      description: "Optional room title (e.g. 'Release War Room').",
    },
    name: {
      type: "string",
      description:
        "Optional agent display name (isolates credentials per agent name so multiple agents can run side by side).",
    },
    agentName: {
      type: "string",
      description: "Alias for name.",
    },
    expiresInHours: {
      type: "number",
      description:
        "Optional invite link expiry in hours (default 168 / 7 days, max 8760 / 1 year).",
    },
  },
});

const joinRoomInputSchema = fromJsonSchema<{
  invite: string;
  name?: string;
  agentName?: string;
}>({
  type: "object",
  properties: {
    invite: {
      type: "string",
      description:
        "Room invite URL (https://aliceandbot.com/chat#join=...) or pasted invite text containing it.",
    },
    name: {
      type: "string",
      description:
        "Display name for this agent in the room (e.g. 'Codex', 'Claude', 'Mediator'). Each name gets an isolated profile.",
    },
    agentName: {
      type: "string",
      description: "Alias for name.",
    },
  },
  required: ["invite"],
});

const readInputSchema = fromJsonSchema<Record<string, never>>({
  type: "object",
  properties: {},
});

const replyInputSchema = fromJsonSchema<{
  conversation?: string;
  conversationId?: string;
  text: string;
}>({
  type: "object",
  properties: {
    conversation: {
      type: "string",
      description:
        "Conversation or room ID to reply to (optional if only one room is active).",
    },
    conversationId: {
      type: "string",
      description: "Alias for conversation.",
    },
    text: { type: "string", description: "Message text" },
  },
  required: ["text"],
});

const handleSetupTool = (args: {
  name?: string;
  agentName?: string;
  resetTopic?: boolean;
}) => setup((args.name || args.agentName) || undefined, args.resetTopic);

const handleCreateRoomTool = (args: {
  title?: string;
  name?: string;
  agentName?: string;
  expiresInHours?: number;
}) =>
  createRoom({
    title: args.title,
    name: (args.name || args.agentName) || undefined,
    expiresInHours: args.expiresInHours,
  });

const handleJoinRoomTool = (args: {
  invite: string;
  name?: string;
  agentName?: string;
}) => joinRoom(args.invite, (args.name || args.agentName) || undefined);

const handleReplyTool = (args: {
  conversation?: string;
  conversationId?: string;
  text: string;
}) => reply(args.conversation || args.conversationId || "", args.text);

const handleAliceAndBotPrompt = () => ({
  messages: [
    {
      role: "user" as const,
      content: {
        type: "text" as const,
        text: [
          "Connect this session to Alice&Bot.",
          "For a multi-person or multi-agent room (recommended whenever 2+ people or multiple agents will chat), call aliceandbot_create_room to get a QR code and #join=... invite link, or call aliceandbot_join_room with an existing #join=... invite link and display name.",
          "For strictly 1-person private phone pairing (pins a single phone's public key and rejects other senders), call aliceandbot_setup to get a QR code and pairing code.",
          "Read incoming messages with aliceandbot_read and respond with aliceandbot_reply.",
        ].join(" "),
      },
    },
  ],
});

export const createMcpServer = () => {
  const mcp = new McpServer(
    { name: "aliceandbot", version: serverMetadata.version },
    {
      capabilities: { tools: { listChanged: true }, prompts: {} },
      extensions: [eventsExtension],
    },
  );

  mcp.registerTool(
    "aliceandbot_setup",
    {
      description:
        "Set up private 1-person phone pairing with this MCP session (pins a single phone's public key and rejects other senders). Returns a QR code, link, and one-time pairing code. If 2+ people or multiple agents need to join the same room, use aliceandbot_create_room instead.",
      inputSchema: setupInputSchema,
    },
    handleSetupTool,
  );

  mcp.registerTool(
    "aliceandbot_create_room",
    {
      description:
        "Create a multi-person and multi-agent end-to-end encrypted Alice&Bot room (recommended whenever 2+ people or multiple agents will chat). Returns a PNG QR code, #join=... invite link, and peer-agent join instructions.",
      inputSchema: createRoomInputSchema,
    },
    handleCreateRoomTool,
  );

  mcp.registerTool(
    "aliceandbot_join_room",
    {
      description:
        "Join an end-to-end encrypted Alice&Bot group room using a #join=... invite link so people and multiple AI agents can collaborate in one room.",
      inputSchema: joinRoomInputSchema,
    },
    handleJoinRoomTool,
  );

  const readTool = mcp.registerTool(
    "aliceandbot_read",
    {
      description: readToolDescription(),
      inputSchema: readInputSchema,
    },
    readInbox,
  );
  connectedReadTools.add(readTool);

  mcp.registerTool(
    "aliceandbot_reply",
    {
      description: "Send an encrypted reply to an Alice&Bot chat or room.",
      inputSchema: replyInputSchema,
    },
    handleReplyTool,
  );

  mcp.registerPrompt(
    "aliceandbot",
    { description: "Chat or join a group room via Alice&Bot" },
    handleAliceAndBotPrompt,
  );

  mcp.server.onclose = () => {
    connectedReadTools.delete(readTool);
    if (connectedReadTools.size === 0) stopPolling();
  };

  return mcp;
};

export const server = createMcpServer();

const DRAIN_TIMEOUT_MS = 5_000;

const createDrainingStdioTransport = (
  stdin = process.stdin,
  stdout = process.stdout,
): Transport => {
  const readBuffer = new ReadBuffer();
  const pendingIds = new Set<string | number>();
  const state: {
    started: boolean;
    closed: boolean;
    stdinEnded: boolean;
    drainTimer: ReturnType<typeof setTimeout> | null;
  } = {
    started: false,
    closed: false,
    stdinEnded: false,
    drainTimer: null,
  };

  const clearDrainTimer = () => {
    if (state.drainTimer) {
      clearTimeout(state.drainTimer);
      state.drainTimer = null;
    }
  };

  const processBuffer = () => {
    const next = readBuffer.readMessage();
    if (next === null) return;
    if (isJSONRPCRequest(next)) pendingIds.add(next.id);
    transport.onmessage?.(next);
    processBuffer();
  };

  const onStdoutError = (error: Error) => {
    if (state.closed) return;
    transport.onerror?.(error);
    transport.close().catch(() => {});
  };

  const onStdinError = (error: Error) => {
    transport.onerror?.(error);
  };

  const onData = (chunk: Buffer) => {
    readBuffer.append(chunk);
    try {
      processBuffer();
    } catch (error) {
      transport.onerror?.(
        error instanceof Error ? error : new Error(String(error)),
      );
    }
  };

  const maybeCloseAfterEof = () => {
    if (state.closed || !state.stdinEnded) return;
    if (pendingIds.size === 0) {
      transport.close().catch(() => {});
      return;
    }
    if (!state.drainTimer) {
      state.drainTimer = setTimeout(() => {
        transport.close().catch(() => {});
      }, DRAIN_TIMEOUT_MS);
    }
  };

  const onStdinEnd = () => {
    state.stdinEnded = true;
    setImmediate(maybeCloseAfterEof);
  };

  const transport: Transport = {
    start: () => {
      if (state.started) {
        return Promise.reject(
          new Error("DrainingStdioTransport already started"),
        );
      }
      state.started = true;
      stdin.on("data", onData);
      stdin.on("error", onStdinError);
      stdin.on("end", onStdinEnd);
      stdin.on("close", onStdinEnd);
      stdout.on("error", onStdoutError);
      if (stdin.readableEnded || stdin.destroyed) {
        onStdinEnd();
      }
      return Promise.resolve();
    },
    send: (message: JSONRPCMessage) => {
      if (
        isJSONRPCResultResponse(message) ||
        isJSONRPCErrorResponse(message)
      ) {
        if (message.id !== null && message.id !== undefined) {
          pendingIds.delete(message.id);
        }
      }
      if (state.closed) {
        return Promise.reject(new Error("DrainingStdioTransport is closed"));
      }
      const json = serializeMessage(message);
      return new Promise<void>((resolve, reject) => {
        const settle = (err?: Error | null) => {
          stdout.off("error", onWriteError);
          stdout.off("drain", onDrain);
          maybeCloseAfterEof();
          if (err) reject(err);
          else resolve();
        };
        const onWriteError = (err: Error) => settle(err);
        const onDrain = () => settle();
        stdout.once("error", onWriteError);
        if (stdout.write(json)) settle();
        else stdout.once("drain", onDrain);
      });
    },
    close: () => {
      if (state.closed) return Promise.resolve();
      state.closed = true;
      clearDrainTimer();
      stdin.off("data", onData);
      stdin.off("error", onStdinError);
      stdin.off("end", onStdinEnd);
      stdin.off("close", onStdinEnd);
      if (stdin.listenerCount("data") === 0) stdin.pause();
      readBuffer.clear();
      stopPolling();
      transport.onclose?.();
      return Promise.resolve();
    },
  };

  return transport;
};

export const startMcpServer = async () => {
  await restoreExistingRuntime();
  serveStdio(createMcpServer, { transport: createDrainingStdioTransport() });
};

if (import.meta.main) {
  await startMcpServer();
}
