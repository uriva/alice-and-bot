import { joinConversationWithInviteSigned } from "../../backend/src/api.ts";
import { chatPath } from "../../landing/src/paths.ts";
import {
  baseUrl as defaultBaseUrl,
  type Credentials,
  wrapConversationKey,
} from "./clientApi.ts";
import { base64ToBase64Url, base64UrlToBase64, sign } from "./crypto.ts";
import {
  registerConversationKeyCredentials,
  registerCredentials,
} from "./instantAuth.ts";
import {
  derivePqPublicKey,
  isPqPrivateKey,
  isPqPublicKey,
} from "./pqCrypto.ts";

export type RoomInvitePayload = {
  conversationId: string;
  inviterPublicSignKey: string;
  expiresAt: number;
  inviteSignature: string;
  conversationKey: string;
  title?: string;
};

export type JoinRoomWithInviteResult =
  | {
    success: true;
    conversationId: string;
    conversationKey: string;
    title: string;
    alreadyJoined?: boolean;
  }
  | {
    success: false;
    error:
      | "invalid-invite"
      | "invite-expired"
      | "invalid-auth"
      | "invalid-key"
      | "not-found"
      | "not-authorized";
  };

const defaultRoomInviteExpiresInMs = 7 * 24 * 60 * 60 * 1000;
const base64UrlTokenPattern = /^[A-Za-z0-9_-]+$/;
const joinFragmentPattern = /#join=([A-Za-z0-9_-]+)/;
const rsaEncryptAlgo = { name: "RSA-OAEP", hash: "SHA-256" };

export const roomInviteSigningString = (
  conversationId: string,
  expiresAt: number,
): string => `room-invite:${conversationId}:${expiresAt}`;

const bytesToBase64Url = (bytes: Uint8Array): string =>
  base64ToBase64Url(
    btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")),
  );

const base64UrlToBytes = (b64url: string): Uint8Array =>
  Uint8Array.from(atob(base64UrlToBase64(b64url)), (ch) => ch.charCodeAt(0));

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const extractInviteToken = (input: string): string | null => {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const fragmentMatch = trimmed.match(joinFragmentPattern);
  if (fragmentMatch?.[1]) return fragmentMatch[1];
  const bare = trimmed.startsWith("join=")
    ? trimmed.slice("join=".length).trim()
    : trimmed;
  return base64UrlTokenPattern.test(bare) ? bare : null;
};

const parseDecodedInviteObject = (raw: unknown): RoomInvitePayload | null => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const c = Reflect.get(raw, "c");
  const by = Reflect.get(raw, "by");
  const exp = Reflect.get(raw, "exp");
  const sig = Reflect.get(raw, "sig");
  const k = Reflect.get(raw, "k");
  const t = Reflect.get(raw, "t");
  if (
    !isNonEmptyString(c) ||
    !isNonEmptyString(by) ||
    typeof exp !== "number" ||
    !Number.isFinite(exp) ||
    exp <= 0 ||
    !isNonEmptyString(sig) ||
    !isNonEmptyString(k)
  ) {
    return null;
  }
  if (t !== undefined && typeof t !== "string") return null;
  const title = typeof t === "string" ? t.trim() : "";
  return {
    conversationId: c,
    inviterPublicSignKey: by,
    expiresAt: exp,
    inviteSignature: sig,
    conversationKey: k,
    ...(title ? { title } : {}),
  };
};

export const createRoomInviteLink = async ({
  conversationId,
  conversationKey,
  credentials,
  title,
  expiresInMs = defaultRoomInviteExpiresInMs,
  baseUrl = defaultBaseUrl,
}: {
  conversationId: string;
  conversationKey: string;
  credentials: Pick<Credentials, "publicSignKey" | "privateSignKey">;
  title?: string;
  expiresInMs?: number;
  baseUrl?: string;
}): Promise<string> => {
  if (!isNonEmptyString(conversationId) || !isNonEmptyString(conversationKey)) {
    throw new Error("conversationId and conversationKey are required");
  }
  if (!Number.isFinite(expiresInMs)) {
    throw new Error("expiresInMs must be a finite number");
  }
  const expiresAt = Date.now() + expiresInMs;
  const inviteSignature = await sign(
    credentials.privateSignKey,
    roomInviteSigningString(conversationId, expiresAt),
  );
  const trimmedTitle = title?.trim();
  const compact = {
    c: conversationId,
    by: credentials.publicSignKey,
    exp: expiresAt,
    sig: inviteSignature,
    k: conversationKey,
    ...(trimmedTitle ? { t: trimmedTitle } : {}),
  };
  const encoded = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify(compact)),
  );
  return `${baseUrl.replace(/\/+$/, "")}${chatPath}#join=${encoded}`;
};

export const parseRoomInvite = (input: string): RoomInvitePayload | null => {
  const token = extractInviteToken(input);
  if (!token) return null;
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(token));
    return parseDecodedInviteObject(JSON.parse(json));
  } catch {
    return null;
  }
};

export const buildAgentRoomInstructions = ({
  inviteUrl,
  roomTitle,
}: {
  inviteUrl: string;
  roomTitle?: string;
}): string => {
  const trimmedTitle = roomTitle?.trim();
  const target = trimmedTitle
    ? `the encrypted Alice&Bot room "${trimmedTitle}"`
    : "this encrypted Alice&Bot room";
  return [
    `Join ${target} using the aliceandbot_join_room MCP tool:`,
    `invite: ${inviteUrl}`,
    `Pass a short display name (e.g. your agent name) as "name", then use aliceandbot_read to read messages and aliceandbot_reply to respond.`,
  ].join("\n");
};

const deriveRsaPublicKeyFromPrivate = async (
  privateEncryptKey: string,
): Promise<string> => {
  const raw = Uint8Array.from(
    atob(privateEncryptKey),
    (ch) => ch.charCodeAt(0),
  );
  const privKey = await crypto.subtle.importKey(
    "pkcs8",
    raw,
    rsaEncryptAlgo,
    true,
    ["decrypt"],
  );
  const { kty, n, e } = await crypto.subtle.exportKey("jwk", privKey);
  const pubKey = await crypto.subtle.importKey(
    "jwk",
    { kty, n, e, alg: "RSA-OAEP-256", ext: true },
    rsaEncryptAlgo,
    true,
    ["encrypt"],
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pubKey));
  return btoa(Array.from(spki, (b) => String.fromCharCode(b)).join(""));
};

export const resolveJoinerEncryptionKeys = async (
  credentials: Credentials,
  publicEncryptKey?: string,
  publicPqEncryptKey?: string,
): Promise<{ publicEncryptKey: string; publicPqEncryptKey?: string }> => {
  if (isPqPublicKey(publicPqEncryptKey)) {
    return { publicEncryptKey: publicEncryptKey ?? "", publicPqEncryptKey };
  }
  const pqPrivate = isPqPrivateKey(credentials.privatePqEncryptKey)
    ? credentials.privatePqEncryptKey
    : isPqPrivateKey(credentials.privateEncryptKey)
    ? credentials.privateEncryptKey
    : undefined;
  if (pqPrivate) {
    return {
      publicEncryptKey: publicEncryptKey ?? "",
      publicPqEncryptKey: derivePqPublicKey(pqPrivate),
    };
  }
  return {
    publicEncryptKey: publicEncryptKey ??
      await deriveRsaPublicKeyFromPrivate(credentials.privateEncryptKey),
  };
};

export const joinRoomWithInvite = async ({
  invite,
  credentials,
  publicEncryptKey,
  publicPqEncryptKey,
}: {
  invite: string | RoomInvitePayload;
  credentials: Credentials;
  publicEncryptKey?: string;
  publicPqEncryptKey?: string;
}): Promise<JoinRoomWithInviteResult> => {
  const parsed = typeof invite === "string" ? parseRoomInvite(invite) : invite;
  if (
    !parsed ||
    !isNonEmptyString(parsed.conversationId) ||
    !isNonEmptyString(parsed.inviterPublicSignKey) ||
    !isNonEmptyString(parsed.inviteSignature) ||
    !isNonEmptyString(parsed.conversationKey) ||
    !Number.isFinite(parsed.expiresAt) ||
    parsed.expiresAt <= 0
  ) {
    return { success: false, error: "invalid-invite" };
  }
  if (Date.now() > parsed.expiresAt) {
    return { success: false, error: "invite-expired" };
  }
  registerCredentials(credentials);
  const wrapTarget = await resolveJoinerEncryptionKeys(
    credentials,
    publicEncryptKey,
    publicPqEncryptKey,
  );
  const encryptedConversationKey = await wrapConversationKey(
    wrapTarget,
    parsed.conversationKey,
  );
  const res = await joinConversationWithInviteSigned({
    conversationId: parsed.conversationId,
    inviterPublicSignKey: parsed.inviterPublicSignKey,
    expiresAt: parsed.expiresAt,
    inviteSignature: parsed.inviteSignature,
    encryptedConversationKey,
    credentials,
  });
  if (!res.success) return res;
  registerConversationKeyCredentials(parsed.conversationKey, credentials);
  return {
    success: true,
    conversationId: res.conversationId,
    conversationKey: parsed.conversationKey,
    title: res.title || parsed.title || "",
    ...(res.alreadyJoined ? { alreadyJoined: true } : {}),
  };
};
