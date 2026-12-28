import { assertEquals, assertRejects } from "@std/assert";
import {
  type Credentials,
  type InternalMessage,
  msgToStr,
  type WebhookUpdate,
} from "./clientApi.ts";
import {
  encryptSymmetric,
  generateKeyPair,
  generateSymmetricKey,
  sign,
} from "./crypto.ts";
import { type IncomingMessage, listen } from "./listen.ts";
import { encryptPq, generatePqKeyPair } from "./pqCrypto.ts";
import {
  resetSeenWebhookMessages,
  signWebhookOrigin,
  verifyWebhookOrigin,
} from "./webhookAuth.ts";

const bytesToBase64 = (buffer: ArrayBuffer): string =>
  btoa(
    Array.from(new Uint8Array(buffer), (b) => String.fromCharCode(b)).join(""),
  );

const generateEd25519KeyPair = async () => {
  const kp = await crypto.subtle.generateKey(
    { name: "Ed25519" },
    true,
    ["sign", "verify"],
  );
  if (!("publicKey" in kp)) {
    throw new Error("Expected asymmetric Ed25519 keypair");
  }
  return {
    publicKey: bytesToBase64(
      await crypto.subtle.exportKey("spki", kp.publicKey),
    ),
    privateKey: bytesToBase64(
      await crypto.subtle.exportKey("pkcs8", kp.privateKey),
    ),
  };
};

const makePqIdentity = async () => {
  const [signKeys, encryptKeys] = await Promise.all([
    generateKeyPair("sign"),
    generateKeyPair("encrypt"),
  ]);
  const pqKeys = generatePqKeyPair();
  const credentials: Credentials = {
    publicSignKey: signKeys.publicKey,
    privateSignKey: signKeys.privateKey,
    privateEncryptKey: encryptKeys.privateKey,
    privatePqEncryptKey: pqKeys.privateKey,
  };
  return { credentials, publicPqEncryptKey: pqKeys.publicKey };
};

const makeSignedUpdate = async ({
  serverPrivateKey,
  sender,
  recipientPublicPqEncryptKey,
  conversationId,
  messageId,
  symmetricKey,
  message,
  includeSignature = true,
  timestamp = Date.now(),
}: {
  serverPrivateKey: string;
  sender: Credentials;
  recipientPublicPqEncryptKey: string;
  conversationId: string;
  messageId: string;
  symmetricKey: string;
  message: InternalMessage;
  includeSignature?: boolean;
  timestamp?: number;
}): Promise<WebhookUpdate> => {
  const payloadWithContext = {
    ...message,
    conversationId,
    sentAt: timestamp,
  };
  const encryptedMessage = await encryptSymmetric(symmetricKey, {
    payload: payloadWithContext,
    publicSignKey: sender.publicSignKey,
    signature: await sign(sender.privateSignKey, msgToStr(payloadWithContext)),
  });
  const conversationKey = await encryptPq(
    recipientPublicPqEncryptKey,
    symmetricKey,
  );
  const serverSignature = includeSignature
    ? await signWebhookOrigin(serverPrivateKey, {
      messageId,
      conversationId,
      timestamp,
      payload: encryptedMessage,
    })
    : undefined;
  return {
    conversationId,
    messageId,
    timestamp,
    payload: encryptedMessage,
    conversationKey,
    ...(serverSignature ? { serverSignature } : {}),
  };
};

Deno.test("listen registers relay webhook, verifies Ed25519, decrypts X-Wing messages, skips self, and replies with conversationKey", async () => {
  resetSeenWebhookMessages();
  const [serverKeys, alice, bot] = await Promise.all([
    generateEd25519KeyPair(),
    makePqIdentity(),
    makePqIdentity(),
  ]);
  const symmetricKey = await generateSymmetricKey();
  const conversationId = "conv-listen-1";

  const [fromAlice, fromBotSelf, unsignedSpoof] = await Promise.all([
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: alice.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId,
      messageId: "msg-alice-1",
      symmetricKey,
      message: { type: "text", text: "Hello local bot!" },
    }),
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: bot.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId,
      messageId: "msg-bot-self",
      symmetricKey,
      message: { type: "text", text: "Own echo should be skipped" },
    }),
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: alice.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId,
      messageId: "msg-spoof-unsigned",
      symmetricKey,
      message: { type: "text", text: "Unsigned spoofed payload" },
      includeSignature: false,
    }),
  ]);

  const registeredWebhooks: string[] = [];
  const polledUrls: string[] = [];
  const sentReplies: {
    conversationKey: string;
    conversation: string;
    message: InternalMessage;
  }[] = [];
  const received: IncomingMessage[] = [];
  const queue: WebhookUpdate[] = [unsignedSpoof, fromBotSelf, fromAlice];

  const listener = await listen({
    credentials: bot.credentials,
    relayToken: "tok-fixed-123",
    relayBaseUrl: "https://relay.example.test/relay/",
    pollIntervalMs: 60_000,
    webhookServerPublicKey: serverKeys.publicKey,
    setWebhookFn: ({ url }) => {
      registeredWebhooks.push(url);
      return Promise.resolve({ success: true });
    },
    fetchFn: (input) => {
      polledUrls.push(String(input));
      const batch = queue.splice(0);
      return Promise.resolve(
        new Response(JSON.stringify({ messages: batch }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    },
    sendMessageWithKeyFn: ({ conversationKey, conversation, message }) => {
      sentReplies.push({ conversationKey, conversation, message });
      return Promise.resolve({ messageId: "reply-1" });
    },
    onMessage: async (event) => {
      received.push(event);
      await event.reply(`Echo: ${event.message.text}`);
    },
  });

  const delivered = await listener.pollOnce();
  listener.stop();

  assertEquals(listener.relayToken, "tok-fixed-123");
  assertEquals(registeredWebhooks, [
    "https://relay.example.test/relay/webhook/tok-fixed-123",
  ]);
  assertEquals(polledUrls, [
    "https://relay.example.test/relay/poll/tok-fixed-123",
  ]);
  assertEquals(delivered, 1);
  assertEquals(received.length, 1);
  assertEquals(received[0].conversationId, conversationId);
  assertEquals(received[0].messageId, "msg-alice-1");
  assertEquals(received[0].message.text, "Hello local bot!");
  assertEquals(sentReplies, [
    {
      conversationKey: symmetricKey,
      conversation: conversationId,
      message: { type: "text", text: "Echo: Hello local bot!" },
    },
  ]);
});

Deno.test("listen isolates onMessage errors, forwards to onError, and delivers remaining messages", async () => {
  resetSeenWebhookMessages();
  const [serverKeys, alice, bot] = await Promise.all([
    generateEd25519KeyPair(),
    makePqIdentity(),
    makePqIdentity(),
  ]);
  const symmetricKey = await generateSymmetricKey();
  const [first, second] = await Promise.all([
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: alice.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId: "conv-err",
      messageId: "msg-err-1",
      symmetricKey,
      message: { type: "text", text: "explode" },
    }),
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: alice.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId: "conv-err",
      messageId: "msg-err-2",
      symmetricKey,
      message: { type: "text", text: "survive" },
    }),
  ]);

  const errors: unknown[] = [];
  const handledTexts: string[] = [];
  const controller = new AbortController();
  const queue = [first, second];

  const listener = await listen({
    credentials: bot.credentials,
    pollIntervalMs: 60_000,
    signal: controller.signal,
    webhookServerPublicKey: serverKeys.publicKey,
    setWebhookFn: () => Promise.resolve({ success: true }),
    fetchFn: () =>
      Promise.resolve(
        new Response(JSON.stringify({ messages: queue.splice(0) }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    onError: (err) => {
      errors.push(err);
    },
    onMessage: ({ message }) => {
      if (message.text === "explode") throw new Error("boom");
      handledTexts.push(message.text);
    },
  });

  const count = await listener.pollOnce();
  controller.abort();

  assertEquals(count, 1);
  assertEquals(handledTexts, ["survive"]);
  assertEquals(errors.length, 1);
  assertEquals(errors[0] instanceof Error && errors[0].message, "boom");
});

Deno.test("listen accepts relay updates aged ~30 minutes while rejecting >65-minute stale and >10-minute future timestamps", async () => {
  resetSeenWebhookMessages();
  const [serverKeys, alice, bot] = await Promise.all([
    generateEd25519KeyPair(),
    makePqIdentity(),
    makePqIdentity(),
  ]);
  const symmetricKey = await generateSymmetricKey();
  const conversationId = "conv-relay-skew";
  const now = Date.now();
  const minute = 60 * 1000;

  const [aged30m, stale66m, future11m] = await Promise.all([
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: alice.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId,
      messageId: "msg-aged-30m",
      symmetricKey,
      message: { type: "text", text: "sent while offline" },
      timestamp: now - 30 * minute,
    }),
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: alice.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId,
      messageId: "msg-stale-66m",
      symmetricKey,
      message: { type: "text", text: "too old" },
      timestamp: now - 66 * minute,
    }),
    makeSignedUpdate({
      serverPrivateKey: serverKeys.privateKey,
      sender: alice.credentials,
      recipientPublicPqEncryptKey: bot.publicPqEncryptKey,
      conversationId,
      messageId: "msg-future-11m",
      symmetricKey,
      message: { type: "text", text: "too far in future" },
      timestamp: now + 11 * minute,
    }),
  ]);

  assertEquals(
    await verifyWebhookOrigin(aged30m, {
      publicKey: serverKeys.publicKey,
      now,
    }),
    false,
  );

  const received: IncomingMessage[] = [];
  const queue: WebhookUpdate[] = [stale66m, future11m, aged30m];

  const listener = await listen({
    credentials: bot.credentials,
    pollIntervalMs: 60_000,
    webhookServerPublicKey: serverKeys.publicKey,
    setWebhookFn: () => Promise.resolve({ success: true }),
    fetchFn: () =>
      Promise.resolve(
        new Response(JSON.stringify({ messages: queue.splice(0) }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    onMessage: (event) => {
      received.push(event);
    },
  });

  const delivered = await listener.pollOnce();
  listener.stop();

  assertEquals(delivered, 1);
  assertEquals(received.length, 1);
  assertEquals(received[0].messageId, "msg-aged-30m");
  assertEquals(received[0].message.text, "sent while offline");
});

Deno.test("listen rejects when relay webhook registration fails", async () => {
  const bot = await makePqIdentity();
  await assertRejects(
    () =>
      listen({
        credentials: bot.credentials,
        setWebhookFn: () =>
          Promise.resolve({ success: false, error: "invalid-auth" }),
        onMessage: () => {},
      }),
    Error,
    "Failed to register relay webhook: invalid-auth",
  );
});
