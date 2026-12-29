import type { InstantAdminDatabase } from "@instantdb/admin";
import type { InstaQLEntity } from "@instantdb/core";
import { map, pipe } from "@uri/gamla";
import stringify from "safe-stable-stringify";
import {
  apiClient,
  getUploadUrl,
  storeTransferPayload,
} from "../../backend/src/api.ts";
import type schema from "../../instant.schema.ts";
import { chatPath } from "../../landing/src/paths.ts";
import {
  encryptAsymmetric,
  generateKeyPair,
  generateSymmetricKey,
} from "../../protocol/src/crypto.ts";
import { normalizeAlias } from "./alias.ts";
import { buildSignedRequest } from "./authClient.ts";
import { shortIdFromPublicSignKey } from "./shortId.ts";
import {
  base64ToBase64Url,
  canSignWithPrivateKey,
  decryptAsymmetric,
  decryptBinary,
  decryptSymmetric,
  encryptBinary,
  type EncryptedAsymmetric,
  type EncryptedSymmetric,
  encryptSymmetric,
  sign,
  verify,
} from "./crypto.ts";
import {
  registerConversationKeyCredentials,
  registerCredentials,
} from "./instantAuth.ts";
import {
  decryptPq,
  derivePqPublicKey,
  encryptPq,
  generatePqKeyPair,
  isPqCiphertext,
  isPqPrivateKey,
  isPqPublicKey,
  pqRefPrefix,
} from "./pqCrypto.ts";
import { claimWebhookMessageOnce, verifyWebhookOrigin } from "./webhookAuth.ts";

export const instantAppId = "8f3bebac-da7b-44ab-9cf5-46a6cc11557e";
export const instantApiUri = "https://db.aliceandbot.com";
export const instantWebsocketUri = "wss://db.aliceandbot.com/runtime/session";

type AttachmentBase = {
  url: string;
  name: string;
  size: number;
};

export type ImageAttachment = AttachmentBase & {
  type: "image";
  mimeType: `image/${string}`;
  width?: number;
  height?: number;
};

export type AudioAttachment = AttachmentBase & {
  type: "audio";
  mimeType: `audio/${string}`;
  duration?: number;
};

export type VideoAttachment = AttachmentBase & {
  type: "video";
  mimeType: `video/${string}`;
  duration?: number;
  width?: number;
  height?: number;
};

export type FileAttachment = AttachmentBase & {
  type: "file";
  mimeType: string;
};

export type LocationAttachment = {
  type: "location";
  latitude: number;
  longitude: number;
  label?: string;
};

export type Attachment =
  | ImageAttachment
  | AudioAttachment
  | VideoAttachment
  | FileAttachment
  | LocationAttachment;

import {
  assertTextLengthOk,
  fileSizeLimits,
  getFileSizeLimitByMimeType,
  maxTextLength,
  MB,
} from "./attachmentLimits.ts";
import { createAttachmentExpiredError } from "./retention.ts";
export { fileSizeLimits, getFileSizeLimitByMimeType, maxTextLength, MB };

type TextMessage = {
  type: "text";
  text: string;
  attachments?: Attachment[];
  elementId?: string;
  replyTo?: string;
};

type EditMessage = {
  type: "edit";
  editOf: string;
  text: string;
  attachments?: Attachment[];
};

type SpinnerMessage = {
  type: "spinner";
  text: string;
  active: boolean;
  elementId: string;
};

type ProgressMessage = {
  type: "progress";
  text: string;
  percentage: number;
  elementId: string;
};

type ReactionMessage = {
  type: "reaction";
  reactTo: string;
  emoji: string;
  remove?: boolean;
};

export type CallAction = "offer" | "answer" | "reject" | "end";

export type CallMessage = {
  type: "call";
  callId: string;
  action: CallAction;
  sdp?: string;
  duration?: number;
};

export type Json =
  | string
  | number
  | boolean
  | null
  | readonly Json[]
  | { readonly [key: string]: Json };

// A canvas event: something happened on the conversation's canvas. It is
// delivered to every participant but never rendered as a chat message.
type CanvasEventMessage = {
  type: "event";
  action: string;
  data: Json;
};

export type InternalMessage =
  | TextMessage
  | EditMessage
  | SpinnerMessage
  | ProgressMessage
  | CallMessage
  | ReactionMessage
  | CanvasEventMessage;

export type Profile = {
  publicSignKey: string;
  name?: string;
  avatar?: string;
  alias?: string;
};

export type ConversationInfoPayload = {
  participants: Profile[]; // first N participants (capped)
  isPartial: boolean; // true if there are more participants not included
};

export type ConversationInfo = {
  participants: {
    publicSignKey: string;
    name?: string;
    avatar?: string;
    alias?: string;
  }[];
  isPartial: boolean;
  hasCanvas: boolean;
};

export type WebhookUpdate = {
  payload: EncryptedMessage;
  timestamp: number;
  conversationId: string;
  messageId: string;
  conversationKey?: EncryptedConversationKey;
  conversationInfo?: ConversationInfo;
  serverSignature?: string;
};

type SignedPayload<T> = {
  publicSignKey: string;
  signature: string;
  payload: T;
};

type EnvelopeMetadata = {
  conversationId?: string;
  sentAt?: number;
};

type SignedMessagePayload = InternalMessage & EnvelopeMetadata;

export type EncryptedMessage = EncryptedSymmetric<
  SignedPayload<SignedMessagePayload>
>;

// Canonical serialization: signatures are computed over this, so any code
// constructing a message has to sign the same bytes.
export const msgToStr = stringify;

export type EncryptedConversationKey = EncryptedAsymmetric<string>;

export const wrapConversationKey = (
  participant: {
    publicEncryptKey: string;
    publicPqEncryptKey?: string | null;
  },
  symmetricKey: string,
): Promise<EncryptedConversationKey> =>
  isPqPublicKey(participant.publicPqEncryptKey)
    ? encryptPq(participant.publicPqEncryptKey, symmetricKey)
    : isPqPublicKey(participant.publicEncryptKey)
    ? encryptPq(participant.publicEncryptKey, symmetricKey)
    : encryptAsymmetric(participant.publicEncryptKey, symmetricKey);

const getPqPrivateKey = (
  credentials: Pick<Credentials, "privateEncryptKey" | "privatePqEncryptKey">,
): string | undefined =>
  isPqPrivateKey(credentials.privatePqEncryptKey)
    ? credentials.privatePqEncryptKey
    : isPqPrivateKey(credentials.privateEncryptKey)
    ? credentials.privateEncryptKey
    : undefined;

export const unwrapConversationKey = (
  credentials: Pick<Credentials, "privateEncryptKey" | "privatePqEncryptKey">,
  encryptedKey: EncryptedConversationKey,
): Promise<string> => {
  if (!isPqCiphertext(encryptedKey)) {
    if (
      !credentials.privateEncryptKey ||
      isPqPrivateKey(credentials.privateEncryptKey)
    ) {
      return Promise.reject(
        new Error(
          "Missing legacy RSA private key for non-PQ conversation key",
        ),
      );
    }
    return decryptAsymmetric<string>(
      credentials.privateEncryptKey,
      encryptedKey,
    );
  }
  const pqPrivateKey = getPqPrivateKey(credentials);
  if (!pqPrivateKey) {
    return Promise.reject(
      new Error("Missing PQ private key for PQ-encrypted conversation key"),
    );
  }
  return decryptPq<string>(pqPrivateKey, encryptedKey);
};

type SendMessageParams = {
  conversationKey: string;
  credentials: Credentials;
  message: InternalMessage;
  conversation: string;
};

export const sendMessage = async (params: {
  credentials: Credentials;
  conversation: string;
  message: InternalMessage;
}): Promise<{ messageId: string }> =>
  sendMessageWithKey({
    ...params,
    conversationKey: await getConversationKey(
      params.credentials,
      params.conversation,
    ),
  });

const encryptAndSign = async (
  conversationKey: string,
  { privateSignKey, publicSignKey }: Pick<
    Credentials,
    "privateSignKey" | "publicSignKey"
  >,
  message: InternalMessage,
  conversation?: string,
) => {
  assertTextLengthOk(msgToStr(message));
  const payloadWithContext: SignedMessagePayload = {
    ...message,
    ...(conversation ? { conversationId: conversation } : {}),
    sentAt: Date.now(),
  };
  const serialized = msgToStr(payloadWithContext);
  return encryptSymmetric(conversationKey, {
    payload: payloadWithContext,
    publicSignKey,
    signature: await sign(privateSignKey, serialized),
  });
};

export const isSilentMessage = <
  M extends {
    type: InternalMessage["type"];
    remove?: boolean;
    action?: string;
  },
>(
  message: M,
): boolean =>
  message.type === "event" ||
  message.type === "spinner" ||
  message.type === "progress" ||
  (message.type === "reaction" && Boolean(message.remove)) ||
  (message.type === "call" && message.action !== "offer");

export const sendMessageWithKey = async ({
  conversationKey,
  conversation,
  credentials,
  message,
}: SendMessageParams): Promise<{ messageId: string }> => {
  const encryptedMessage = await encryptAndSign(
    conversationKey,
    credentials,
    message,
    conversation,
  );
  const signed = (await canSignWithPrivateKey(credentials.privateSignKey))
    ? await buildSignedRequest(credentials, "sendMessage", {
      conversation,
      encryptedMessage,
    })
    : undefined;
  return apiClient({
    endpoint: "sendMessage",
    payload: {
      conversation,
      silent: isSilentMessage(message) ? true : undefined,
      senderPublicSignKey: credentials.publicSignKey,
      encryptedMessage,
      ...(signed
        ? { auth: { nonce: signed.nonce, authToken: signed.authToken } }
        : {}),
    },
  });
};

// Deliver a canvas event to every participant without adding it to the
// conversation transcript that chat interfaces render.
export const sendCanvasEvent = (params: {
  credentials: Credentials;
  conversation: string;
  action: string;
  data: Json;
}): Promise<{ messageId: string }> =>
  sendMessage({
    ...params,
    message: { type: "event", action: params.action, data: params.data },
  });

type DbMessage = InstaQLEntity<typeof schema, "messages">;

const isEncryptedConversationKey = (
  value: unknown,
): value is EncryptedConversationKey => typeof value === "string";

const fetchEncryptedConversationKey = async (
  creds: Credentials,
  convo: string,
): Promise<EncryptedConversationKey | null> => {
  registerCredentials(creds);
  const signed = (await canSignWithPrivateKey(creds.privateSignKey))
    ? await buildSignedRequest(creds, "conversationKey", {
      conversationId: convo,
    })
    : undefined;
  const result = await apiClient({
    endpoint: "conversationKey",
    payload: {
      conversationId: convo,
      publicSignKey: creds.publicSignKey,
      ...(signed
        ? { auth: { nonce: signed.nonce, authToken: signed.authToken } }
        : {}),
    },
  });
  return "error" in result ||
      !isEncryptedConversationKey(result.conversationKey)
    ? null
    : result.conversationKey;
};

export const getConversationKey = async (
  creds: Credentials,
  convo: string,
): Promise<string> => {
  const encryptedKey = await fetchEncryptedConversationKey(creds, convo);
  if (!encryptedKey) {
    throw new Error("No keys found for conversation");
  }
  const decryptedKey = await unwrapConversationKey(creds, encryptedKey);
  registerConversationKeyCredentials(decryptedKey, creds);
  return decryptedKey;
};

export const handleWebhookUpdate = async (
  whUpdate: WebhookUpdate,
  credentials: Credentials,
  options?: {
    requireServerSignature?: boolean;
    webhookServerPublicKey?: string;
    maxWebhookOriginSkewMs?: number;
    allowReplay?: boolean;
    now?: number;
  },
): Promise<
  | {
    conversationId: string;
    message: DistributeOmit<DecipheredMessage, "id">;
    conversationKey: string;
    messageId: string;
  }
  | undefined
> => {
  registerCredentials(credentials);
  if (
    whUpdate.serverSignature !== undefined || options?.requireServerSignature
  ) {
    const originOk = await verifyWebhookOrigin(whUpdate, {
      publicKey: options?.webhookServerPublicKey,
      maxSkewMs: options?.maxWebhookOriginSkewMs,
      now: options?.now,
    });
    if (!originOk) return undefined;
  }
  const key = whUpdate.conversationKey
    ? await unwrapConversationKey(credentials, whUpdate.conversationKey)
    : await getConversationKey(credentials, whUpdate.conversationId);
  registerConversationKeyCredentials(key, credentials);
  const allowedParticipantKeys =
    whUpdate.conversationInfo && !whUpdate.conversationInfo.isPartial
      ? new Set(
        whUpdate.conversationInfo.participants.map((p) => p.publicSignKey),
      )
      : undefined;
  const message = await decryptMessagePayload(key, {
    conversationId: whUpdate.conversationId,
    allowedParticipantKeys,
  })(whUpdate);
  if (!message) return undefined;
  if (
    !options?.allowReplay &&
    !claimWebhookMessageOnce(credentials.publicSignKey, whUpdate.messageId)
  ) {
    return undefined;
  }
  return {
    conversationId: whUpdate.conversationId,
    message,
    conversationKey: key,
    messageId: whUpdate.messageId,
  };
};

type DecipheredMessageBase = {
  id: string;
  publicSignKey: string;
  timestamp: number;
  text: string;
};

type DecipheredTextMessage = DecipheredMessageBase & {
  type: "text";
  attachments?: Attachment[];
  elementId?: string;
  replyTo?: string;
};

type DecipheredEditMessage = DecipheredMessageBase & {
  type: "edit";
  editOf: string;
  attachments?: Attachment[];
};

type DecipheredSpinnerMessage = DecipheredMessageBase & {
  type: "spinner";
  active: boolean;
  elementId: string;
};

type DecipheredProgressMessage = DecipheredMessageBase & {
  type: "progress";
  percentage: number;
  elementId: string;
};

type DecipheredCallMessage = DecipheredMessageBase & {
  type: "call";
  callId: string;
  action: CallAction;
  sdp?: string;
  duration?: number;
};

type DecipheredReactionMessage = DecipheredMessageBase & {
  type: "reaction";
  reactTo: string;
  emoji: string;
  remove?: boolean;
};

export type DecipheredCanvasEventMessage = DecipheredMessageBase & {
  type: "event";
  action: string;
  data: Json;
};

export type DecipheredMessage =
  | DecipheredTextMessage
  | DecipheredEditMessage
  | DecipheredSpinnerMessage
  | DecipheredProgressMessage
  | DecipheredCallMessage
  | DecipheredReactionMessage
  | DecipheredCanvasEventMessage;

type DistributeOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K>
  : never;

export type WebhookMessage = DistributeOmit<DecipheredMessage, "id">;

const decryptedPayloadToMessage = (
  publicSignKey: string,
  timestamp: number,
  decryptedPayload: InternalMessage,
): DistributeOmit<DecipheredMessage, "id"> => {
  const base = {
    publicSignKey,
    timestamp,
    text: "text" in decryptedPayload ? decryptedPayload.text : "",
  };
  if (decryptedPayload.type === "call") {
    return {
      ...base,
      type: "call",
      callId: decryptedPayload.callId,
      action: decryptedPayload.action,
      sdp: decryptedPayload.sdp,
      duration: decryptedPayload.duration,
    };
  }
  if (decryptedPayload.type === "spinner") {
    return {
      ...base,
      type: "spinner",
      active: decryptedPayload.active,
      elementId: decryptedPayload.elementId,
    };
  }
  if (decryptedPayload.type === "progress") {
    return {
      ...base,
      type: "progress",
      percentage: decryptedPayload.percentage,
      elementId: decryptedPayload.elementId,
    };
  }
  if (decryptedPayload.type === "edit") {
    return {
      ...base,
      type: "edit",
      editOf: decryptedPayload.editOf,
      attachments: decryptedPayload.attachments,
    };
  }
  if (decryptedPayload.type === "reaction") {
    return {
      ...base,
      type: "reaction",
      reactTo: decryptedPayload.reactTo,
      emoji: decryptedPayload.emoji,
      remove: decryptedPayload.remove,
    };
  }
  // Must come before the text fallthrough below, or an event would be
  // rendered as an empty chat bubble.
  if (decryptedPayload.type === "event") {
    return {
      ...base,
      type: "event",
      action: decryptedPayload.action,
      data: decryptedPayload.data,
    };
  }
  return {
    ...base,
    type: "text",
    attachments: decryptedPayload.attachments,
    elementId: "elementId" in decryptedPayload
      ? decryptedPayload.elementId
      : undefined,
    replyTo: decryptedPayload.replyTo,
  };
};

export type DecryptMessageOptions = {
  conversationId?: string;
  allowedParticipantKeys?: ReadonlySet<string>;
};

export const decryptMessagePayload = (
  conversationSymmetricKey: string,
  options?: DecryptMessageOptions,
) =>
async (
  { payload, timestamp }: Omit<DbMessage, "id">,
) => {
  try {
    const { signature, payload: decryptedPayload, publicSignKey } =
      await decryptSymmetric<SignedPayload<SignedMessagePayload>>(
        conversationSymmetricKey,
        payload,
      );
    if (
      options?.allowedParticipantKeys &&
      !options.allowedParticipantKeys.has(publicSignKey)
    ) {
      return undefined;
    }
    if (!(await verify(signature, publicSignKey, msgToStr(decryptedPayload)))) {
      return undefined;
    }
    if (
      options?.conversationId &&
      decryptedPayload.conversationId !== undefined &&
      decryptedPayload.conversationId !== options.conversationId
    ) {
      return undefined;
    }
    if (
      decryptedPayload.sentAt !== undefined &&
      (typeof decryptedPayload.sentAt !== "number" ||
        !Number.isFinite(decryptedPayload.sentAt) ||
        decryptedPayload.sentAt <= 0)
    ) {
      return undefined;
    }
    return decryptedPayloadToMessage(
      publicSignKey,
      timestamp,
      decryptedPayload,
    );
  } catch {
    return undefined;
  }
};

export const decryptMessage = (
  conversationSymmetricKey: string,
  options?: DecryptMessageOptions,
) =>
async (
  { id, payload, timestamp }: DbMessage,
): Promise<DecipheredMessage | undefined> => {
  const base = await decryptMessagePayload(conversationSymmetricKey, options)({
    payload,
    timestamp,
  });
  if (!base) return undefined;
  return { id, ...base } as DecipheredMessage;
};

type Identity = InstaQLEntity<typeof schema, "identities">;

export const createConversation = (
  db: () => InstantAdminDatabase<typeof schema>,
) =>
async (
  publicSignKeys: string[],
  conversationTitle: string | undefined,
  credentials: Credentials,
  maxTotalCost?: number,
) => {
  registerCredentials(credentials);
  const { identities } = await db().query({
    identities: {
      $: { where: { publicSignKey: { $in: publicSignKeys } } },
    },
  });
  if (identities.length !== publicSignKeys.length) {
    return { error: "invalid-participants" };
  }
  const signKeyToIdentity = pipe(
    map((identity: Identity) => [identity.publicSignKey, identity] as const),
    Object.fromEntries<Identity>,
  )(identities);
  const symmetricKey = await generateSymmetricKey();
  return pipe(
    map(async (publicSignKey: string) =>
      [
        publicSignKey,
        await wrapConversationKey(
          signKeyToIdentity[publicSignKey],
          symmetricKey,
        ),
      ] as const
    ),
    Object.fromEntries<EncryptedConversationKey>,
    async (publicSignKeyToEncryptedSymmetricKey) =>
      apiClient({
        endpoint: "createConversation",
        payload: await buildSignedRequest(credentials, "createConversation", {
          publicSignKeyToEncryptedSymmetricKey,
          title: conversationTitle ?? "",
          ...(maxTotalCost !== undefined ? { maxTotalCost } : {}),
        }),
      }),
  )(publicSignKeys);
};

export type Credentials = {
  publicSignKey: string;
  privateSignKey: string;
  privateEncryptKey: string;
  privatePqEncryptKey?: string;
};

export const createIdentity = async (
  name: string,
  alias?: string,
  kind: "person" | "agent" = "agent",
): Promise<Credentials> => {
  const { publicKey, privateKey } = await generateKeyPair("sign");
  const pqKey = generatePqKeyPair();
  await apiClient({
    endpoint: "createAnonymousIdentity",
    payload: {
      name,
      publicSignKey: publicKey,
      publicEncryptKey: `${pqRefPrefix}${crypto.randomUUID()}`,
      publicPqEncryptKey: pqKey.publicKey,
      ...(alias ? { alias } : {}),
      kind,
    },
  });
  return registerCredentials({
    publicSignKey: publicKey,
    privateSignKey: privateKey,
    privateEncryptKey: pqKey.privateKey,
    privatePqEncryptKey: pqKey.privateKey,
  });
};

export const baseUrl = "https://aliceandbot.com";

export const chatWithMeLink = async (
  publicSignKey: string,
  topic?: string,
): Promise<string> => {
  const url = `${baseUrl}${chatPath}?chatWith=${await shortIdFromPublicSignKey(
    publicSignKey,
  )}`;
  return topic ? `${url}&topic=${encodeURIComponent(topic)}` : url;
};

export const parseChatWithUrl = (
  href: string,
): { chatWith: string; topic?: string } | null => {
  const trimmed = href.trim();
  if (
    !trimmed ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.startsWith("\\")
  ) {
    return null;
  }
  try {
    const url = new URL(trimmed, baseUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const isAliceAndBotHost = url.hostname === "aliceandbot.com" ||
      url.hostname === "www.aliceandbot.com" ||
      url.hostname === "alice-and-bot.com" ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1";
    const chatWith = url.searchParams.get("chatWith");
    if (!chatWith || !isAliceAndBotHost) return null;
    const topic = url.searchParams.get("topic") || undefined;
    return { chatWith, topic };
  } catch (_) {
    return null;
  }
};

export const resolveHandle = (
  handle: string,
): Promise<
  { publicSignKey: string } | { error: "no-such-handle" }
> => apiClient({ endpoint: "resolveHandle", payload: { handle } });

export const generateTransferUrl = async (
  creds: Credentials,
  chatWithPubKey?: string,
): Promise<string> => {
  const aesKey = await generateSymmetricKey();
  const encrypted = await encryptSymmetric(aesKey, creds);
  const { relayId } = await storeTransferPayload(encrypted);
  const fragment = `transfer=${relayId}:${base64ToBase64Url(aesKey)}`;
  const url = `${baseUrl}${chatPath}`;
  return chatWithPubKey
    ? `${url}?chatWith=${await shortIdFromPublicSignKey(
      chatWithPubKey,
    )}#${fragment}`
    : `${url}#${fragment}`;
};

export const setAlias = async ({
  alias,
  credentials,
}: { alias: string; credentials: Credentials }): Promise<
  | { success: true }
  | {
    success: false;
    error: "alias-taken" | "invalid-alias" | "not-found" | "invalid-auth";
  }
> =>
  apiClient({
    endpoint: "setAlias",
    payload: await buildSignedRequest(credentials, "setAlias", {
      alias: normalizeAlias(alias),
    }),
  });

export const setName = async ({
  name,
  credentials,
}: { name: string; credentials: Credentials }): Promise<
  | { success: true }
  | {
    success: false;
    error: "not-found" | "invalid-auth" | "invalid-name";
  }
> =>
  apiClient({
    endpoint: "setName",
    payload: await buildSignedRequest(credentials, "setName", {
      name: name.trim(),
    }),
  });

export const setAvatar = async ({
  avatar,
  credentials,
}: { avatar?: string; credentials: Credentials }): Promise<
  | { success: true }
  | {
    success: false;
    error: "not-found" | "invalid-auth" | "invalid-avatar";
  }
> =>
  apiClient({
    endpoint: "setAvatar",
    payload: await buildSignedRequest(credentials, "setAvatar", {
      avatar: avatar?.trim() || undefined,
    }),
  });

export const setIncomingConversationsDisabled = async ({
  disabled,
  credentials,
}: { disabled: boolean; credentials: Credentials }): Promise<
  | { success: true }
  | {
    success: false;
    error: "not-found" | "invalid-auth";
  }
> =>
  apiClient({
    endpoint: "setIncomingConversationsDisabled",
    payload: await buildSignedRequest(
      credentials,
      "setIncomingConversationsDisabled",
      { disabled },
    ),
  });

export const setPqEncryptKey = async ({
  publicPqEncryptKey,
  credentials,
  retireLegacyRsaKey,
}: {
  publicPqEncryptKey: string;
  credentials: Credentials;
  retireLegacyRsaKey?: boolean;
}): Promise<
  | { success: true }
  | {
    success: false;
    error: "not-found" | "invalid-auth" | "invalid-key";
  }
> =>
  apiClient({
    endpoint: "setPqEncryptKey",
    payload: await buildSignedRequest(credentials, "setPqEncryptKey", {
      publicPqEncryptKey,
      ...(retireLegacyRsaKey !== undefined ? { retireLegacyRsaKey } : {}),
    }),
  });

export const upgradeCredentialsToPq = async (
  credentials: Credentials,
): Promise<
  | {
    success: true;
    credentials: Credentials & { privatePqEncryptKey: string };
    publicPqEncryptKey: string;
  }
  | {
    success: false;
    error: "not-found" | "invalid-auth" | "invalid-key";
  }
> => {
  const existingPqPrivate = getPqPrivateKey(credentials);
  const pair = existingPqPrivate
    ? {
      privateKey: existingPqPrivate,
      publicKey: derivePqPublicKey(existingPqPrivate),
    }
    : generatePqKeyPair();
  const res = await setPqEncryptKey({
    publicPqEncryptKey: pair.publicKey,
    credentials,
  });
  if (!res.success) return res;
  const updated = registerCredentials({
    ...credentials,
    privatePqEncryptKey: pair.privateKey,
  });
  return {
    success: true,
    credentials: { ...updated, privatePqEncryptKey: pair.privateKey },
    publicPqEncryptKey: pair.publicKey,
  };
};

export const rewrapConversationKey = async ({
  conversationId,
  credentials,
  currentEncryptedKey,
}: {
  conversationId: string;
  credentials: Credentials;
  currentEncryptedKey?: EncryptedConversationKey;
}): Promise<
  | { success: true; alreadyPq: boolean }
  | {
    success: false;
    error: "missing-pq-key" | "not-found" | "invalid-auth" | "invalid-key";
  }
> => {
  const pqPrivateKey = getPqPrivateKey(credentials);
  if (!pqPrivateKey) {
    return { success: false, error: "missing-pq-key" };
  }
  const existingKey = currentEncryptedKey ??
    await fetchEncryptedConversationKey(credentials, conversationId);
  if (!existingKey) {
    return { success: false, error: "not-found" };
  }
  if (isPqCiphertext(existingKey)) {
    return { success: true, alreadyPq: true };
  }
  const symmetricKey = await unwrapConversationKey(credentials, existingKey);
  const encryptedConversationKey = await encryptPq(
    derivePqPublicKey(pqPrivateKey),
    symmetricKey,
  );
  const res = await apiClient({
    endpoint: "rewrapConversationKey",
    payload: await buildSignedRequest(credentials, "rewrapConversationKey", {
      conversationId,
      encryptedConversationKey,
    }),
  });
  return res.success ? { success: true, alreadyPq: false } : res;
};

export const renameConversation = async ({
  conversationId,
  title,
  credentials,
}: {
  conversationId: string;
  title: string;
  credentials: Credentials;
}): Promise<
  | { success: true }
  | {
    success: false;
    error: "not-found" | "invalid-auth" | "not-admin" | "invalid-title";
  }
> =>
  apiClient({
    endpoint: "renameConversation",
    payload: await buildSignedRequest(credentials, "renameConversation", {
      conversationId,
      title,
    }),
  });

export const publicSignKeyToAlias = (
  publicSignKey: string,
): Promise<{ alias: string } | { error: "no-such-identity" | "no-alias" }> =>
  apiClient({
    endpoint: "publicSignKeyToAlias",
    payload: { publicSignKey },
  });

const arrayBufferToHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const computeHash = async (data: ArrayBuffer): Promise<string> => {
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return arrayBufferToHex(hashBuffer);
};

const getAudioDuration = (file: File): Promise<number | undefined> =>
  new Promise((resolve) => {
    if (
      !file.type.startsWith("audio/") ||
      typeof globalThis.window === "undefined" ||
      // @ts-ignore: Audio is a DOM API not available in backend
      typeof Audio === "undefined"
    ) {
      resolve(undefined);
      return;
    }
    // @ts-ignore: Audio is a DOM API not available in backend
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const dur = audio.duration;
      URL.revokeObjectURL(audio.src);
      if (!isFinite(dur) || isNaN(dur)) {
        resolve(undefined);
        return;
      }
      resolve(Math.round(dur));
    };
    audio.onerror = () => resolve(undefined);
    audio.src = URL.createObjectURL(file);
  });

const normalizeFileDetails = (file: File) => {
  let mimeType = file.type;
  let fileName = file.name ? file.name.trim() : "";

  if (!mimeType) {
    const dot = fileName.lastIndexOf(".");
    const ext = dot === -1 ? "" : fileName.slice(dot).toLowerCase();
    if (ext === ".jpg" || ext === ".jpeg") mimeType = "image/jpeg";
    else if (ext === ".png") mimeType = "image/png";
    else if (ext === ".webp") mimeType = "image/webp";
    else if (ext === ".gif") mimeType = "image/gif";
    else if (ext === ".heic") mimeType = "image/heic";
    else if (ext === ".heif") mimeType = "image/heif";
    else mimeType = "image/jpeg";
  }

  if (!fileName) {
    fileName = mimeType.startsWith("image/") ? "image.jpg" : "attachment";
  }

  const dot = fileName.lastIndexOf(".");
  if (dot === -1 && mimeType.startsWith("image/")) {
    const sub = mimeType.split("/")[1] || "jpeg";
    const ext = sub === "jpeg" || sub === "pjpeg" ? ".jpg" : `.${sub}`;
    fileName = `${fileName}${ext}`;
  }

  return { fileName, mimeType };
};

export const uploadAttachment = async ({
  credentials,
  conversationId,
  conversationKey,
  file,
  durationOverride,
}: {
  credentials: Credentials;
  conversationId: string;
  conversationKey: string;
  file: File;
  durationOverride?: number;
}): Promise<Attachment | { error: string }> => {
  try {
    const { fileName, mimeType } = normalizeFileDetails(file);
    const limit = getFileSizeLimitByMimeType(mimeType);
    if (file.size > limit) {
      return { error: `file-too-large:${Math.round(limit / MB)}MB` };
    }
    const arrayBuffer = await file.arrayBuffer();
    const encrypted = await encryptBinary(conversationKey, arrayBuffer);
    const contentHash = await computeHash(encrypted);

    const result = await getUploadUrl(credentials, {
      conversationId,
      contentHash,
      fileName,
      contentType: "application/octet-stream",
    });
    if ("error" in result) return { error: result.error };

    const { uploadUrl, fileUrl, maxSize } = result;

    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "application/octet-stream",
        "x-goog-content-length-range": `0,${maxSize}`,
      },
      body: encrypted,
    });
    if (!response.ok) {
      return {
        error: `upload-failed:${response.status}:${await response.text()}`,
      };
    }

    const base: { url: string; name: string; size: number } = {
      url: fileUrl,
      name: fileName,
      size: file.size,
    };

    if (mimeType.startsWith("image/")) {
      return {
        ...base,
        type: "image",
        mimeType: mimeType as `image/${string}`,
      };
    }
    if (mimeType.startsWith("audio/")) {
      const duration = durationOverride ?? await getAudioDuration(file);
      return {
        ...base,
        type: "audio",
        mimeType: mimeType as `audio/${string}`,
        duration,
      };
    }
    if (mimeType.startsWith("video/")) {
      return {
        ...base,
        type: "video",
        mimeType: mimeType as `video/${string}`,
      };
    }
    return { ...base, type: "file", mimeType };
  } catch (err) {
    console.error("uploadAttachment error:", err);
    return {
      error: `upload-failed:${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
};

const allowedAttachmentPrefix = "/alice-and-bot-attachments/";

export const isSafeAttachmentUrl = (rawUrl: string): boolean => {
  if (!rawUrl || /[\p{Cc}\\]/u.test(rawUrl)) return false;
  try {
    if (decodeURIComponent(rawUrl).includes("..")) return false;
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname !== "storage.googleapis.com") return false;
    return (
      parsed.pathname.startsWith(allowedAttachmentPrefix) &&
      parsed.pathname.length > allowedAttachmentPrefix.length
    );
  } catch {
    return false;
  }
};

export const downloadAttachment = async ({
  url,
  conversationKey,
}: {
  url: string;
  conversationKey: string;
}): Promise<ArrayBuffer> => {
  if (!isSafeAttachmentUrl(url)) {
    throw new Error("Untrusted attachment URL");
  }
  const response = await fetch(url);
  if (response.status === 404 || response.status === 410) {
    throw createAttachmentExpiredError(response.status);
  }
  if (!response.ok) {
    throw new Error(
      `Download failed: ${response.status} ${await response.text()}`,
    );
  }
  const encrypted = await response.arrayBuffer();
  return decryptBinary(conversationKey, encrypted);
};

import { serverBaseUrl } from "./serverUrl.ts";

export const uiUpdateUrl: string = `${serverBaseUrl}/ui-update`;

export const buildUiUpdateUrl = (elementId: string): string =>
  `${uiUpdateUrl}?elementId=${encodeURIComponent(elementId)}`;

export {
  checkCryptoPaymentSigned,
  getBalanceAndTransactionsSigned,
  getProfile,
  prepareCryptoPaymentSigned,
  setIncomingConversationsDisabledSigned,
  setPriceTagSigned,
} from "../../backend/src/api.ts";
