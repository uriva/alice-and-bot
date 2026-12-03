import type { Page, Route } from "@playwright/test";
import type { ExtraConversation } from "./instant-ws.ts";
import type { TestData } from "./test-data.ts";
import { randomUUID } from "node:crypto";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown): string => (typeof v === "string" ? v : "");

const emptyPayload: Record<string, unknown> = {};
const emptyBody = { endpoint: "", payload: emptyPayload };

const parseBody = (
  raw: string | null,
): { endpoint: string; payload: Record<string, unknown> } => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (!isRecord(parsed)) return emptyBody;
    return {
      endpoint: str(parsed.endpoint),
      payload: isRecord(parsed.payload) ? parsed.payload : {},
    };
  } catch {
    return emptyBody;
  }
};

export type SentMessage = { conversation: string; encryptedMessage: string };

const instantEmailFor = async (publicSignKey: string): Promise<string> => {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(publicSignKey),
  );
  const hex = Array.from(
    new Uint8Array(digest),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex}@identity.aliceandbot.internal`;
};

export const setupBackendApiMock = async (
  page: Page,
  data: TestData,
  extraConversations: readonly ExtraConversation[] = [],
  options: {
    onSetConversationMuted?: (conversationId: string, muted: boolean) => void;
  } = {},
) => {
  const sentMessages: SentMessage[] = [];
  const mutedCalls: Array<{ conversationId: string; muted: boolean }> = [];
  const defaultInstantEmail = await instantEmailFor(data.alice.publicSignKey);
  const emailByToken = new Map<string, string>([
    ["mock-instant-refresh-token", defaultInstantEmail],
  ]);

  await page.route("**/api.aliceandbot.com/**", async (route: Route) => {
    const { endpoint, payload } = parseBody(route.request().postData());

    if (endpoint === "issueNonce") {
      await delay(50);
      return route.fulfill(json({ nonce: randomUUID() }));
    }
    if (endpoint === "conversationKey") {
      await delay(100);
      return route.fulfill(json({ conversationKey: data.aliceEncryptedKey }));
    }
    if (endpoint === "sendMessage") {
      await delay(150);
      const conversation = str(payload.conversation);
      const encryptedMessage = str(payload.encryptedMessage);
      if (!conversation || !encryptedMessage) {
        return route.fulfill(
          json({ error: "missing conversation or encryptedMessage" }, 400),
        );
      }
      sentMessages.push({ conversation, encryptedMessage });
      return route.fulfill(json({ messageId: randomUUID() }));
    }
    if (endpoint === "createAnonymousIdentity") {
      await delay(100);
      return route.fulfill(json({}));
    }
    if (endpoint === "getProfile") {
      await delay(50);
      return route.fulfill(
        json({ profile: { name: "Alice", alias: "alice" } }),
      );
    }
    if (endpoint === "aliasToPublicSignKey") {
      await delay(50);
      return route.fulfill(json({ publicSignKey: data.bob.publicSignKey }));
    }
    if (endpoint === "resolveHandle") {
      await delay(50);
      return route.fulfill(json({ publicSignKey: data.bob.publicSignKey }));
    }
    if (endpoint === "createConversation") {
      await delay(200);
      return route.fulfill(json({ conversationId: data.conversationId }));
    }
    if (endpoint === "renameConversation") {
      await delay(50);
      return route.fulfill(json({ success: true }));
    }
    if (endpoint === "getConversationInfo") {
      await delay(50);
      return route.fulfill(json({
        conversationInfo: {
          participants: [
            { publicSignKey: data.alice.publicSignKey, name: "Alice" },
            { publicSignKey: data.bob.publicSignKey, name: "Bob" },
          ],
          isPartial: false,
        },
      }));
    }
    if (endpoint === "sendTyping") {
      return route.fulfill(json({ success: true }));
    }
    if (endpoint === "getUploadUrl") {
      await delay(100);
      return route.fulfill(json({
        uploadUrl:
          "https://storage.googleapis.com/alice-and-bot-attachments/test-upload",
        fileUrl:
          "https://storage.googleapis.com/alice-and-bot-attachments/test-file.bin",
        maxSize: 10_000_000,
      }));
    }
    if (endpoint === "getConversations") {
      await delay(100);
      return route.fulfill(json({
        conversations: [{
          id: data.conversationId,
          title: "Test Conversation",
          participants: [
            { publicSignKey: data.alice.publicSignKey },
            { publicSignKey: data.bob.publicSignKey },
          ],
        }],
      }));
    }
    if (endpoint === "publicSignKeyToAlias") {
      await delay(50);
      return route.fulfill(json({ alias: "alice" }));
    }
    if (endpoint === "retrieveTransferPayload") {
      const relayId = str(payload.relayId);
      if (relayId === "delayed-relay") {
        await delay(1000);
      }
      return route.fulfill(json({ error: "not-found" }));
    }
    if (endpoint === "mintInstantToken") {
      const publicSignKey = str(payload.publicSignKey) ||
        data.alice.publicSignKey;
      const instantEmail = await instantEmailFor(publicSignKey);
      const token = `mock-instant-refresh-token:${instantEmail}`;
      emailByToken.set(token, instantEmail);
      return route.fulfill(json({
        token,
        instantEmail,
      }));
    }
    if (endpoint === "getCanvasRow") {
      return route.fulfill(json({ row: null }));
    }
    if (endpoint === "getMessages") {
      const conversationId = str(payload.conversationId);
      const matchedExtra = extraConversations.find((c) =>
        c.id === conversationId && c.messages !== undefined
      );
      const source = matchedExtra?.messages ??
        (conversationId === data.conversationId ? data.messages : []);
      const msgs = [...source]
        .sort((a, b) => b.timestamp - a.timestamp)
        .map(({ id, payload: p, timestamp }) => ({
          id,
          payload: p,
          timestamp,
        }));
      return route.fulfill(json({ messages: msgs, hasMore: false }));
    }
    if (endpoint === "setConversationMuted") {
      const inner = isRecord(payload.payload) ? payload.payload : payload;
      const conversationId = str(inner.conversationId);
      const muted = Boolean(inner.muted);
      if (conversationId) {
        mutedCalls.push({ conversationId, muted });
        options.onSetConversationMuted?.(conversationId, muted);
      }
      return route.fulfill(json({ success: true }));
    }
    if (
      endpoint === "dismissNotifications" ||
      endpoint === "heartbeat" ||
      endpoint === "registerPushSubscription" ||
      endpoint === "unregisterPushSubscription"
    ) {
      return route.fulfill(json({ success: true }));
    }
    if (endpoint === "getVapidPublicKey") {
      return route.fulfill(json({ publicKey: "" }));
    }

    return route.fulfill(json({ error: "unknown-endpoint" }, 404));
  });

  await page.route(
    "**/runtime/auth/verify_refresh_token",
    (route: Route) => {
      const body = (() => {
        try {
          const parsed: unknown = JSON.parse(
            route.request().postData() ?? "{}",
          );
          return isRecord(parsed) ? parsed : {};
        } catch {
          return {};
        }
      })();
      const refreshToken = str(body["refresh-token"]) ||
        "mock-instant-refresh-token";
      const email = emailByToken.get(refreshToken) ?? defaultInstantEmail;
      return route.fulfill(json({
        user: {
          id: randomUUID(),
          email,
          refresh_token: refreshToken,
        },
      }));
    },
  );

  return { sentMessages, mutedCalls };
};
