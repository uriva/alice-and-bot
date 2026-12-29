import { id } from "@instantdb/admin";
import { dbTest } from "./dbTest.ts";
import {
  assert,
  assertEquals,
  assertExists,
  assertFalse,
  assertMatch,
  assertRejects,
} from "@std/assert";
import rules from "../../instant.perms.ts";
import {
  type Credentials,
  handleWebhookUpdate,
  type InternalMessage,
  msgToStr,
  unwrapConversationKey,
  type WebhookUpdate,
} from "../../protocol/src/clientApi.ts";
import {
  encryptAsymmetric,
  encryptSymmetric,
  generateKeyPair,
  generateSymmetricKey,
  sign,
} from "../../protocol/src/crypto.ts";
import {
  encryptPq,
  generatePqKeyPair,
  isPqCiphertext,
} from "../../protocol/src/pqCrypto.ts";
import {
  instantEmailFromPublicSignKey,
  registerCredentials,
} from "../../protocol/src/instantAuth.ts";
import { resetSeenWebhookMessages } from "../../protocol/src/webhookAuth.ts";
import {
  backendApiSchema,
  canonicalStringForAuthSign,
  canonicalStringForAuthSignV2,
  sendTyping,
} from "./api.ts";
import {
  getActiveNoncesCount,
  issueNonceHelper,
  MAX_NONCES,
  verifyAuthToken,
} from "./auth.ts";
import { auth, query, transact, tx } from "./db.ts";
import {
  endpoints,
  handleRequest,
  relayStoreMessage,
  setRequestWaitUntil,
} from "./main.ts";
import {
  buildSafeAttachmentPath,
  generateUploadUrl,
  sanitizeUploadContentType,
} from "./storage.ts";
import { getActiveTestDb } from "./testDb.ts";

const makeTestIdentity = async (
  name: string,
  extra?: { priceTag?: number; balance?: number },
) => {
  const signKp = await generateKeyPair("sign");
  const encKp = await generateKeyPair("encrypt");
  const identityId = id();
  const walletId = extra?.balance !== undefined ? id() : undefined;
  const creds: Credentials = {
    publicSignKey: signKp.publicKey,
    privateSignKey: signKp.privateKey,
    privateEncryptKey: encKp.privateKey,
  };
  await transact([
    tx.identities[identityId].update({
      name,
      publicSignKey: signKp.publicKey,
      publicEncryptKey: encKp.publicKey,
      ...(extra?.priceTag !== undefined ? { priceTag: extra.priceTag } : {}),
    }),
    ...(walletId !== undefined
      ? [
        tx.wallets[walletId]
          .update({ balance: extra?.balance ?? 0 })
          .link({ identity: identityId }),
      ]
      : []),
  ]);
  return {
    identityId,
    walletId,
    creds,
    publicEncryptKey: encKp.publicKey,
  };
};

const signAuthPayload = async <T>(
  creds: Credentials,
  action: string,
  payload: T,
) => {
  const nonce = await issueNonceHelper(creds.publicSignKey);
  const authToken = await sign(
    creds.privateSignKey,
    canonicalStringForAuthSign({
      action,
      publicSignKey: creds.publicSignKey,
      payload,
      nonce,
    }),
  );
  return {
    payload,
    publicSignKey: creds.publicSignKey,
    nonce,
    authToken,
  };
};

Deno.test("instant.perms.ts locks down sensitive entities, default attrs, writes, and identities.webhook field", () => {
  const permsRecord: Record<string, unknown> = rules;
  assertEquals(permsRecord.$default, { allow: { $default: "false" } });
  assertEquals(permsRecord.attrs, {
    allow: { $default: "false", create: "false" },
  });

  const lockedEntities = [
    "cryptoPayments",
    "wallets",
    "transactions",
    "accounts",
    "$users",
    "pushSubscriptions",
    "$files",
    "conversationStats",
  ] as const;
  lockedEntities.forEach((entity) => {
    assertEquals(
      permsRecord[entity],
      {
        allow: {
          view: "false",
          create: "false",
          update: "false",
          delete: "false",
        },
      },
      `Expected ${entity} to be completely locked`,
    );
  });

  assertEquals(permsRecord.identities, {
    allow: {
      view: "true",
      create: "false",
      update: "false",
      delete: "false",
      link: {
        archivedConversations:
          "auth.email != null && auth.email == data.instantEmail",
        pinnedConversations:
          "auth.email != null && auth.email == data.instantEmail",
        mutedConversations:
          "auth.email != null && auth.email == data.instantEmail",
      },
      unlink: {
        archivedConversations:
          "auth.email != null && auth.email == data.instantEmail",
        pinnedConversations:
          "auth.email != null && auth.email == data.instantEmail",
        mutedConversations:
          "auth.email != null && auth.email == data.instantEmail",
      },
    },
    fields: {
      webhook: "false",
    },
  });

  assertEquals(permsRecord.conversations, {
    allow: {
      view:
        "auth.email != null && auth.email in data.ref('participants.instantEmail')",
      create: "false",
      update: "false",
      delete: "false",
    },
  });
  assertEquals(permsRecord.keys, {
    allow: {
      view:
        "auth.email != null && auth.email in data.ref('owner.instantEmail')",
      create: "false",
      update: "false",
      delete: "false",
    },
  });

  const participantScopedChatEntities = [
    "messages",
    "canvases",
    "typingStates",
    "uiElements",
  ] as const;
  participantScopedChatEntities.forEach((entity) => {
    assertEquals(
      permsRecord[entity],
      {
        allow: {
          view:
            "auth.email != null && auth.email in data.ref('conversation.participants.instantEmail')",
          create: "false",
          update: "false",
          delete: "false",
        },
      },
      `Expected ${entity} to restrict view to conversation participants`,
    );
  });

  assertEquals(permsRecord.chatFolders, {
    allow: {
      view: "auth.email != null && auth.email == data.ownerEmail",
      create: "auth.email != null && auth.email == newData.ownerEmail",
      update:
        "auth.email != null && auth.email == data.ownerEmail && auth.email == newData.ownerEmail",
      delete: "auth.email != null && auth.email == data.ownerEmail",
      link: {
        owner: "auth.email != null && auth.email == data.ownerEmail",
        conversations: "auth.email != null && auth.email == data.ownerEmail",
      },
      unlink: {
        owner: "auth.email != null && auth.email == data.ownerEmail",
        conversations: "auth.email != null && auth.email == data.ownerEmail",
      },
    },
  });
});

// deno-fmt-ignore
dbTest("[CRITICAL-02] requestPayout and prepareCryptoPayment schemas and handlers reject non-positive or non-finite amounts", async () => {
  const badAmounts = [0, -1, -1000, Number.NaN, Number.POSITIVE_INFINITY];
  badAmounts.forEach((amount) => {
    assertEquals(
      backendApiSchema.requestPayout.input.safeParse({
        payload: { amount, walletAddress: "bc1qtest" },
        publicSignKey: "pk",
        nonce: "n",
        authToken: "sig",
      }).success,
      false,
    );
    assertEquals(
      backendApiSchema.prepareCryptoPayment.input.safeParse({
        payload: { amount },
        publicSignKey: "pk",
        nonce: "n",
        authToken: "sig",
      }).success,
      false,
    );
  });

  const user = await makeTestIdentity("PayoutNegative", { balance: 100 });
  const signedNegative = await signAuthPayload(user.creds, "requestPayout", {
    amount: -500,
    walletAddress: "bc1qattacker",
  });
  await assertRejects(() => endpoints.handlers.requestPayout(signedNegative));

  const { wallets } = await query({
    wallets: { $: { where: { id: user.walletId! } } },
  });
  assertEquals(wallets[0]?.balance, 100);

  await transact([
    tx.wallets[user.walletId!].delete(),
    tx.identities[user.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("[CRITICAL-02] concurrent requestPayout calls are serialized per identity to prevent double-spend", async () => {
  const user = await makeTestIdentity("PayoutRace", { balance: 500 });
  const [req1, req2] = await Promise.all([
    signAuthPayload(user.creds, "requestPayout", {
      amount: 500,
      walletAddress: "bc1qrace1",
    }),
    signAuthPayload(user.creds, "requestPayout", {
      amount: 500,
      walletAddress: "bc1qrace2",
    }),
  ]);

  const [res1, res2] = await Promise.all([
    endpoints.handlers.requestPayout(req1),
    endpoints.handlers.requestPayout(req2),
  ]);

  const successes = [res1, res2].filter((r) => r.success).length;
  assertEquals(
    successes,
    1,
    "Only one concurrent full-balance payout may succeed",
  );

  const { identities } = await query({
    identities: {
      wallet: {},
      sentTransactions: {},
      $: { where: { id: user.identityId } },
    },
  });
  assertEquals(identities[0]?.wallet?.balance, 0);

  const txDeletes = (identities[0]?.sentTransactions ?? []).map(
    (t: { id: string }) => tx.transactions[t.id].delete(),
  );
  await transact([
    ...txDeletes,
    tx.wallets[user.walletId!].delete(),
    tx.identities[user.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("[MEDIUM-03] createConversation does NOT waive priceTag when sender and recipient only share a group chat", async () => {
  const sender = await makeTestIdentity("GroupBypassSender", { balance: 0 });
  const paidRecipient = await makeTestIdentity("PaidVIP", { priceTag: 250 });
  const bystander = await makeTestIdentity("Bystander");
  const groupConvoId = id();

  await transact(
    tx.conversations[groupConvoId]
      .update({ title: "Public Group", updatedAt: Date.now() })
      .link({
        participants: [
          sender.identityId,
          paidRecipient.identityId,
          bystander.identityId,
        ],
      }),
  );

  const symKey = await generateSymmetricKey();
  const keyMap = {
    [sender.creds.publicSignKey]: await encryptAsymmetric(
      sender.publicEncryptKey,
      symKey,
    ),
    [paidRecipient.creds.publicSignKey]: await encryptAsymmetric(
      paidRecipient.publicEncryptKey,
      symKey,
    ),
  };

  const signedCreate = await signAuthPayload(
    sender.creds,
    "createConversation",
    {
      title: "1:1 DM Attempt",
      publicSignKeyToEncryptedSymmetricKey: keyMap,
    },
  );
  const res = await endpoints.handlers.createConversation(signedCreate);
  assertEquals(res, { error: "insufficient-balance" });

  await transact([
    tx.conversations[groupConvoId].delete(),
    tx.wallets[sender.walletId!].delete(),
    tx.identities[sender.identityId].delete(),
    tx.identities[paidRecipient.identityId].delete(),
    tx.identities[bystander.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("[CRITICAL-03] setWebhook blocks SSRF URLs and requires signed auth even for first-time registration", async () => {
  const bot = await makeTestIdentity("WebhookBot");

  const ssrfUrls = [
    "http://169.254.169.254/latest/meta-data/",
    "https://169.254.169.254/latest/meta-data/",
    "https://127.0.0.1/webhook",
    "https://localhost/webhook",
    "https://10.0.0.1/webhook",
    "https://172.16.5.4/webhook",
    "https://192.168.1.10/webhook",
    "https://100.64.0.1/webhook",
    "https://[::1]/webhook",
    "https://[fe80::1]/webhook",
    "https://[::ffff:169.254.169.254]/webhook",
    "http://example.com/webhook",
  ];

  await Promise.all(
    ssrfUrls.map(async (badUrl) => {
      const signed = await signAuthPayload(bot.creds, "setWebhook", {
        url: badUrl,
      });
      const res = await endpoints.handlers.setWebhook({
        url: badUrl,
        publicSignKey: bot.creds.publicSignKey,
        auth: { nonce: signed.nonce, authToken: signed.authToken },
      });
      assertEquals(
        res.success,
        false,
        `Expected SSRF URL ${badUrl} to be rejected`,
      );
    }),
  );

  const initialUrl = "https://legit-bot.example.com/webhook";
  const unauthFirstSet = await endpoints.handlers.setWebhook({
    url: initialUrl,
    publicSignKey: bot.creds.publicSignKey,
  });
  assertEquals(unauthFirstSet, { success: false, error: "invalid-auth" });

  const signedInitial = await signAuthPayload(bot.creds, "setWebhook", {
    url: initialUrl,
  });
  const firstSet = await endpoints.handlers.setWebhook({
    url: initialUrl,
    publicSignKey: bot.creds.publicSignKey,
    auth: { nonce: signedInitial.nonce, authToken: signedInitial.authToken },
  });
  assertEquals(firstSet, { success: true });

  const unauthHijack = await endpoints.handlers.setWebhook({
    url: "https://attacker.example.com/steal",
    publicSignKey: bot.creds.publicSignKey,
  });
  assertEquals(unauthHijack.success, false);

  const unauthClear = await endpoints.handlers.setWebhook({
    url: "",
    publicSignKey: bot.creds.publicSignKey,
  });
  assertEquals(unauthClear.success, false);

  const rotatedUrl = "https://legit-bot-v2.example.com/webhook";
  const signedRotate = await signAuthPayload(bot.creds, "setWebhook", {
    url: rotatedUrl,
  });
  const authedUpdate = await endpoints.handlers.setWebhook({
    url: rotatedUrl,
    publicSignKey: bot.creds.publicSignKey,
    auth: {
      nonce: signedRotate.nonce,
      authToken: signedRotate.authToken,
    },
  });
  assertEquals(authedUpdate, { success: true });

  const signedClear = await signAuthPayload(bot.creds, "setWebhook", {
    url: "",
  });
  const authedClear = await endpoints.handlers.setWebhook({
    url: "",
    publicSignKey: bot.creds.publicSignKey,
    auth: {
      nonce: signedClear.nonce,
      authToken: signedClear.authToken,
    },
  });
  assertEquals(authedClear, { success: true });

  await transact(tx.identities[bot.identityId].delete());
});

// deno-fmt-ignore
dbTest("[CRITICAL-03] registerPushSubscription rejects private and non-HTTPS endpoints", async () => {
  const user = await makeTestIdentity("PushUser");
  const badSub = {
    subscription: {
      endpoint: "http://169.254.169.254/push",
      expirationTime: null,
      keys: { p256dh: "k1", auth: "k2" },
    },
  };
  const signed = await signAuthPayload(
    user.creds,
    "registerPushSubscription",
    badSub,
  );
  await assertRejects(() =>
    endpoints.handlers.registerPushSubscription(signed)
  );
  await transact(tx.identities[user.identityId].delete());
});

// deno-fmt-ignore
dbTest("[HIGH-03] sendMessage rejects non-participants and handleWebhookUpdate rejects non-participant signatures", async () => {
  const alice = await makeTestIdentity("Alice");
  const bob = await makeTestIdentity("Bob");
  const outsider = await makeTestIdentity("Outsider");
  const convoId = id();

  await transact(
    tx.conversations[convoId]
      .update({ title: "Private Chat", updatedAt: Date.now() })
      .link({ participants: [alice.identityId, bob.identityId] }),
  );

  const outsiderMsgAuth = await signAuthPayload(outsider.creds, "sendMessage", {
    conversation: convoId,
    encryptedMessage: "ciphertext",
  });
  await assertRejects(() =>
    endpoints.handlers.sendMessage({
      conversation: convoId,
      encryptedMessage: "ciphertext",
      senderPublicSignKey: outsider.creds.publicSignKey,
      auth: {
        nonce: outsiderMsgAuth.nonce,
        authToken: outsiderMsgAuth.authToken,
      },
    })
  );

  const symKey = await generateSymmetricKey();
  const encKey = await encryptAsymmetric(alice.publicEncryptKey, symKey);
  const forgedMsg = { type: "text" as const, text: "Forged by outsider" };
  const forgedCipher = await encryptSymmetric(symKey, {
    payload: forgedMsg,
    publicSignKey: outsider.creds.publicSignKey,
    signature: await sign(outsider.creds.privateSignKey, msgToStr(forgedMsg)),
  });

  const whResult = await handleWebhookUpdate(
    {
      conversationId: convoId,
      messageId: "m-forged",
      timestamp: Date.now(),
      payload: forgedCipher,
      conversationKey: encKey,
      conversationInfo: {
        participants: [
          { publicSignKey: alice.creds.publicSignKey, name: "Alice" },
          { publicSignKey: bob.creds.publicSignKey, name: "Bob" },
        ],
        isPartial: false,
        hasCanvas: false,
      },
    },
    alice.creds,
  );
  assertEquals(whResult, undefined);

  await endpoints.handlers.sendTyping({
    conversation: convoId,
    isTyping: true,
    publicSignKey: outsider.creds.publicSignKey,
  });
  const { typingStates: outsiderTyping } = await query({
    typingStates: {
      $: {
        where: {
          "owner.publicSignKey": outsider.creds.publicSignKey,
          conversation: convoId,
        },
      },
    },
  });
  assertEquals(outsiderTyping.length, 0);

  const crossConvMsg = {
    type: "text" as const,
    text: "Message bound to other conversation",
    conversationId: "different-conversation-id",
    sentAt: Date.now(),
  };
  const crossConvCipher = await encryptSymmetric(symKey, {
    payload: crossConvMsg,
    publicSignKey: bob.creds.publicSignKey,
    signature: await sign(bob.creds.privateSignKey, msgToStr(crossConvMsg)),
  });
  const replayedResult = await handleWebhookUpdate(
    {
      conversationId: convoId,
      messageId: "m-replayed",
      timestamp: Date.now(),
      payload: crossConvCipher,
      conversationKey: encKey,
      conversationInfo: {
        participants: [
          { publicSignKey: alice.creds.publicSignKey, name: "Alice" },
          { publicSignKey: bob.creds.publicSignKey, name: "Bob" },
        ],
        isPartial: false,
        hasCanvas: false,
      },
    },
    alice.creds,
  );
  assertEquals(replayedResult, undefined);

  await transact([
    tx.conversations[convoId].delete(),
    tx.identities[alice.identityId].delete(),
    tx.identities[bob.identityId].delete(),
    tx.identities[outsider.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("renameConversation allows any participant even when admins exist and rejects outsiders", async () => {
  const admin = await makeTestIdentity("AdminUser");
  const member = await makeTestIdentity("RegularMember");
  const outsider = await makeTestIdentity("Outsider");
  const convoId = id();

  await transact(
    tx.conversations[convoId]
      .update({ title: "Original Title", updatedAt: Date.now() })
      .link({
        participants: [admin.identityId, member.identityId],
        admins: [admin.identityId],
      }),
  );

  const outsiderAttempt = await signAuthPayload(
    outsider.creds,
    "renameConversation",
    { conversationId: convoId, title: "Hijacked Title" },
  );
  const outsiderRes = await endpoints.handlers.renameConversation(
    outsiderAttempt,
  );
  assertEquals(outsiderRes, { success: false, error: "not-admin" });

  const memberAttempt = await signAuthPayload(
    member.creds,
    "renameConversation",
    { conversationId: convoId, title: "Member Title" },
  );
  const memberRes = await endpoints.handlers.renameConversation(memberAttempt);
  assertEquals(memberRes, { success: true });

  const adminAttempt = await signAuthPayload(
    admin.creds,
    "renameConversation",
    { conversationId: convoId, title: "Approved Title" },
  );
  const adminRes = await endpoints.handlers.renameConversation(adminAttempt);
  assertEquals(adminRes, { success: true });

  await transact([
    tx.conversations[convoId].delete(),
    tx.identities[admin.identityId].delete(),
    tx.identities[member.identityId].delete(),
    tx.identities[outsider.identityId].delete(),
  ]);
});

Deno.test("[HIGH-02] & [HIGH-08] external POST /relay/webhook/:token is blocked and /ui-update enforces text length and auth", async () => {
  const token = crypto.randomUUID();
  const spoofRes = await handleRequest(
    new Request(`http://localhost/relay/webhook/${token}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        conversationId: "c1",
        messageId: "m1",
        payload: "x",
      }),
    }),
  );
  assertEquals(spoofRes.status, 403);

  const pollRes = await handleRequest(
    new Request(`http://localhost/relay/poll/${token}`, { method: "GET" }),
  );
  const pollBody = await pollRes.json();
  assertEquals(pollBody, { messages: [] });

  const oversizedUi = await handleRequest(
    new Request("http://localhost/ui-update", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        elementId: "el-1",
        conversationId: "c-1",
        type: "stream",
        text: "x".repeat(40_000),
      }),
    }),
  );
  const oversizedJson = await oversizedUi.json();
  assert("error" in oversizedJson);

  const forgedAuthUi = await handleRequest(
    new Request("http://localhost/ui-update", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        elementId: "el-2",
        conversationId: "c-1",
        type: "stream",
        text: "hi",
        auth: {
          publicSignKey: "forged-key",
          nonce: "forged-nonce",
          authToken: "forged-sig",
        },
      }),
    }),
  );
  assertEquals(forgedAuthUi.status, 401);
});

Deno.test("[HIGH-04] generateUploadUrl rejects traversal in contentHash/ext and neutralizes scriptable contentTypes", async () => {
  await assertRejects(
    () =>
      generateUploadUrl({
        conversationId: "convo-1",
        contentHash: "../../widget/dist/widget.iife",
        fileName: "evil.js",
        contentType: "application/octet-stream",
      }),
    Error,
    "Invalid contentHash",
  );

  await assertRejects(
    () =>
      generateUploadUrl({
        conversationId: "convo-1",
        contentHash: "a".repeat(64),
        fileName: "evil.a/../../b",
        contentType: "application/octet-stream",
      }),
    Error,
    "Invalid file extension",
  );

  assertEquals(
    buildSafeAttachmentPath({
      conversationId: "convo-1",
      contentHash: "A".repeat(64),
      fileName: "photo.PNG",
    }),
    `attachments/convo-1/${"a".repeat(64)}.png`,
  );

  [
    "text/html",
    "text/html; charset=utf-8",
    "application/xhtml+xml",
    "image/svg+xml",
    "text/javascript",
    "application/javascript",
    "text/xml",
  ].forEach((dangerous) => {
    assertEquals(
      sanitizeUploadContentType(dangerous),
      "application/octet-stream",
    );
  });
  assertEquals(sanitizeUploadContentType("image/png"), "image/png");
});

Deno.test("scripts/buildWorker.ts has no sequential UUID or Math.random crypto fallbacks", async () => {
  const code = await Deno.readTextFile("./scripts/buildWorker.ts");
  assertFalse(code.includes("00000000-0000-4000-8000-"));
  assertFalse(code.includes("Math.random()"));
});

Deno.test("[HIGH-06] & [MEDIUM-02] verifyAuthToken supports V2 64-hex SHA-256 and V1 fallback, prevents replay, and bounds nonces Map", async () => {
  const kp = await generateKeyPair("sign");
  const payload = { alias: "alice" };

  const nonceV2 = await issueNonceHelper(kp.publicKey);
  const digestV2 = await canonicalStringForAuthSignV2({
    action: "setAlias",
    publicSignKey: kp.publicKey,
    payload,
    nonce: nonceV2,
  });
  assertMatch(digestV2, /^[0-9a-f]{64}$/);
  const sigV2 = await sign(kp.privateKey, digestV2);
  assertEquals(
    await verifyAuthToken({
      action: "setAlias",
      publicSignKey: kp.publicKey,
      payload,
      nonce: nonceV2,
      authToken: sigV2,
    }),
    true,
  );
  assertEquals(
    await verifyAuthToken({
      action: "setAlias",
      publicSignKey: kp.publicKey,
      payload,
      nonce: nonceV2,
      authToken: sigV2,
    }),
    false,
  );

  const nonceV1 = await issueNonceHelper(kp.publicKey);
  const sigV1 = await sign(
    kp.privateKey,
    canonicalStringForAuthSign({
      action: "setAlias",
      publicSignKey: kp.publicKey,
      payload,
      nonce: nonceV1,
    }),
  );
  assertEquals(
    await verifyAuthToken({
      action: "setAlias",
      publicSignKey: kp.publicKey,
      payload,
      nonce: nonceV1,
      authToken: sigV1,
    }),
    true,
  );

  await Promise.all(
    Array.from(
      { length: MAX_NONCES + 50 },
      (_, idx) => issueNonceHelper(`flood-pk-${idx}`),
    ),
  );
  assert(getActiveNoncesCount() <= MAX_NONCES);
});

Deno.test("[CRITICAL-06] & [HIGH-02] storeTransferPayload and relayStoreMessage enforce size and queue bounds", async () => {
  await assertRejects(
    () =>
      endpoints.handlers.storeTransferPayload({
        encryptedPayload: "x".repeat(32_769),
      }),
    Error,
    "Transfer payload exceeds maximum size",
  );

  const first = await endpoints.handlers.storeTransferPayload({
    encryptedPayload: "first-entry",
  });
  await Promise.all(
    Array.from(
      { length: 1_005 },
      (_, i) =>
        endpoints.handlers.storeTransferPayload({
          encryptedPayload: `entry-${i}`,
        }),
    ),
  );
  const evicted = await endpoints.handlers.retrieveTransferPayload({
    relayId: first.relayId,
  });
  assertEquals(evicted, { error: "not-found" });

  await assertRejects(
    () =>
      Promise.resolve().then(() =>
        relayStoreMessage("tok-big", "y".repeat(300_000))
      ),
    Error,
    "Relay message exceeds maximum size",
  );
});

const exportBytesBase64 = (buffer: ArrayBuffer): string =>
  btoa(
    Array.from(new Uint8Array(buffer), (b) => String.fromCharCode(b)).join(""),
  );

const makeEd25519SigningPair = async () => {
  const kp = await crypto.subtle.generateKey(
    { name: "Ed25519" },
    true,
    ["sign", "verify"],
  );
  if (!("publicKey" in kp)) {
    throw new Error("Expected Ed25519 keypair");
  }
  return {
    publicKey: exportBytesBase64(
      await crypto.subtle.exportKey("spki", kp.publicKey),
    ),
    privateKey: exportBytesBase64(
      await crypto.subtle.exportKey("pkcs8", kp.privateKey),
    ),
  };
};

// deno-fmt-ignore
dbTest("callWebhooks signs HTTP and local-relay webhook updates with Ed25519 origin signature and headers", async () => {
  resetSeenWebhookMessages();
  const edKeys = await makeEd25519SigningPair();
  Deno.env.set("WEBHOOK_SIGNING_PRIVATE_KEY", edKeys.privateKey);
  Deno.env.set("ALLOW_LOCAL_WEBHOOKS", "1");

  const receivedHttp: {
    headers: Record<string, string | null>;
    body: WebhookUpdate;
  }[] = [];
  const server = Deno.serve({ port: 0, onListen: () => {} }, async (req) => {
    const body: WebhookUpdate = await req.json();
    receivedHttp.push({
      headers: {
        timestamp: req.headers.get("x-alice-timestamp"),
        messageId: req.headers.get("x-alice-message-id"),
        signature: req.headers.get("x-alice-signature"),
      },
      body,
    });
    return new Response("ok", { status: 200 });
  });

  const sender = await makeTestIdentity("WebhookOriginSender");
  const httpBot = await makeTestIdentity("HttpSignedBot");
  const relayBot = await makeTestIdentity("RelaySignedBot");
  const convoId = id();
  const symKey = await generateSymmetricKey();
  const httpKeyId = id();
  const relayKeyId = id();
  const relayToken = crypto.randomUUID();

  const [httpEncKey, relayEncKey] = await Promise.all([
    encryptAsymmetric(httpBot.publicEncryptKey, symKey),
    encryptAsymmetric(relayBot.publicEncryptKey, symKey),
  ]);

  await transact([
    tx.identities[httpBot.identityId].update({
      webhook: `http://127.0.0.1:${server.addr.port}/wh`,
    }),
    tx.identities[relayBot.identityId].update({
      webhook: `https://api.aliceandbot.com/relay/webhook/${relayToken}`,
    }),
    tx.conversations[convoId]
      .update({ title: "Signed Webhook Convo", updatedAt: Date.now() })
      .link({
        participants: [
          sender.identityId,
          httpBot.identityId,
          relayBot.identityId,
        ],
      }),
    tx.keys[httpKeyId]
      .update({ key: httpEncKey })
      .link({ owner: httpBot.identityId, conversation: convoId }),
    tx.keys[relayKeyId]
      .update({ key: relayEncKey })
      .link({ owner: relayBot.identityId, conversation: convoId }),
  ]);

  const msgPayload: InternalMessage & {
    conversationId: string;
    sentAt: number;
  } = {
    type: "text",
    text: "verified server origin",
    conversationId: convoId,
    sentAt: Date.now(),
  };
  const encryptedMessage = await encryptSymmetric(symKey, {
    payload: msgPayload,
    publicSignKey: sender.creds.publicSignKey,
    signature: await sign(sender.creds.privateSignKey, msgToStr(msgPayload)),
  });

  const senderMsgAuth = await signAuthPayload(sender.creds, "sendMessage", {
    conversation: convoId,
    encryptedMessage,
  });
  const bgTasks: Promise<unknown>[] = [];
  setRequestWaitUntil((p) => bgTasks.push(p));
  const { messageId } = await endpoints.handlers.sendMessage({
    conversation: convoId,
    encryptedMessage,
    senderPublicSignKey: sender.creds.publicSignKey,
    silent: true,
    auth: { nonce: senderMsgAuth.nonce, authToken: senderMsgAuth.authToken },
  });
  await Promise.all(bgTasks);
  setRequestWaitUntil(undefined);

  const pollRes = await handleRequest(
    new Request(`http://localhost/relay/poll/${relayToken}`, { method: "GET" }),
  );
  const pollJson: { messages: WebhookUpdate[] } = await pollRes.json();

  Deno.env.delete("WEBHOOK_SIGNING_PRIVATE_KEY");
  Deno.env.delete("ALLOW_LOCAL_WEBHOOKS");
  await server.shutdown();

  await transact([
    tx.messages[messageId].delete(),
    tx.keys[httpKeyId].delete(),
    tx.keys[relayKeyId].delete(),
    tx.conversations[convoId].delete(),
    tx.identities[sender.identityId].delete(),
    tx.identities[httpBot.identityId].delete(),
    tx.identities[relayBot.identityId].delete(),
  ]);

  assertEquals(receivedHttp.length, 1);
  assertEquals(receivedHttp[0].headers.messageId, messageId);
  assertExists(receivedHttp[0].headers.timestamp);
  assertExists(receivedHttp[0].headers.signature);
  assertEquals(
    receivedHttp[0].body.serverSignature,
    receivedHttp[0].headers.signature,
  );

  const verifiedHttp = await handleWebhookUpdate(
    receivedHttp[0].body,
    httpBot.creds,
    {
      requireServerSignature: true,
      webhookServerPublicKey: edKeys.publicKey,
    },
  );
  assertExists(verifiedHttp);
  assertEquals(verifiedHttp.message.text, "verified server origin");

  assertEquals(pollJson.messages.length, 1);
  assertExists(pollJson.messages[0].serverSignature);
  const verifiedRelay = await handleWebhookUpdate(
    pollJson.messages[0],
    relayBot.creds,
    {
      requireServerSignature: true,
      webhookServerPublicKey: edKeys.publicKey,
    },
  );
  assertExists(verifiedRelay);
  assertEquals(verifiedRelay.message.text, "verified server origin");
});

// deno-fmt-ignore
dbTest("mintInstantToken verifies auth, backfills instantEmail on legacy identities, and mints a working InstantDB user token", async () => {
  const legacyUser = await makeTestIdentity("LegacyNoInstantEmail");
  const anonSign = await generateKeyPair("sign");
  const anonEnc = await generateKeyPair("encrypt");
  await endpoints.handlers.createAnonymousIdentity({
    name: "FreshAnonWithInstantEmail",
    publicSignKey: anonSign.publicKey,
    publicEncryptKey: anonEnc.publicKey,
  });

  const expectedAnonEmail = await instantEmailFromPublicSignKey(
    anonSign.publicKey,
  );
  const { identities: anonRows } = await query({
    identities: { $: { where: { publicSignKey: anonSign.publicKey } } },
  });
  assertExists(anonRows[0]);
  if (anonRows[0].instantEmail !== undefined) {
    assertEquals(anonRows[0].instantEmail, expectedAnonEmail);
  }

  const badSigRes = await endpoints.handlers.mintInstantToken({
    payload: {},
    publicSignKey: legacyUser.creds.publicSignKey,
    nonce: "bad-nonce",
    authToken: "bad-sig",
  });
  assertEquals(badSigRes, { error: "invalid-auth" });

  const ghostSign = await generateKeyPair("sign");
  const ghostEnc = await generateKeyPair("encrypt");
  const ghostSigned = await signAuthPayload(
    {
      publicSignKey: ghostSign.publicKey,
      privateSignKey: ghostSign.privateKey,
      privateEncryptKey: ghostEnc.privateKey,
    },
    "mintInstantToken",
    {},
  );
  const notFoundRes = await endpoints.handlers.mintInstantToken(ghostSigned);
  assertEquals(notFoundRes, { error: "not-found" });

  const validSigned = await signAuthPayload(
    legacyUser.creds,
    "mintInstantToken",
    {},
  );
  const expectedLegacyEmail = await instantEmailFromPublicSignKey(
    legacyUser.creds.publicSignKey,
  );
  const startTransactBodies = getActiveTestDb().counts.transactBodies.length;
  const minted = await endpoints.handlers.mintInstantToken(validSigned);
  const transactBodies = getActiveTestDb().counts.transactBodies.slice(
    startTransactBodies,
  );
  assert("token" in minted);
  assertEquals(minted.instantEmail, expectedLegacyEmail);
  assert(
    transactBodies.some(
      (b) =>
        b.includes(legacyUser.identityId) &&
        b.includes("instantEmail") &&
        b.includes(expectedLegacyEmail),
    ),
    "Expected mintInstantToken to transact instantEmail backfill onto identity",
  );

  const { identities: updatedLegacy } = await query({
    identities: { $: { where: { id: legacyUser.identityId } } },
  });
  if (updatedLegacy[0]?.instantEmail !== undefined) {
    assertEquals(updatedLegacy[0].instantEmail, expectedLegacyEmail);
  }

  const verifiedUser = await auth.verifyToken(minted.token);
  assertEquals(verifiedUser.email, expectedLegacyEmail);

  const userScopedDb = getActiveTestDb().asUser({
    token: minted.token,
  });
  const scopedResult = await userScopedDb.query({
    identities: { $: { where: { id: legacyUser.identityId } } },
  });
  assertEquals(scopedResult.identities[0]?.id, legacyUser.identityId);

  const { $users } = await query({
    $users: { $: { where: { email: expectedLegacyEmail } } },
  });
  await transact([
    ...$users.map((u: { id: string }) => tx.$users[u.id].delete()),
    tx.identities[legacyUser.identityId].delete(),
    ...(anonRows[0] ? [tx.identities[anonRows[0].id].delete()] : []),
  ]);
});

// deno-fmt-ignore
dbTest("getConversations, getConversationInfo, conversationKey, and getCanvasRow enforce participant auth unconditionally", async () => {
  const alice = await makeTestIdentity("MetaAlice");
  const bob = await makeTestIdentity("MetaBob");
  const outsider = await makeTestIdentity("MetaOutsider");
  const convoId = id();
  const aliceKeyId = id();
  const symKey = await generateSymmetricKey();
  const aliceEncKey = await encryptAsymmetric(alice.publicEncryptKey, symKey);

  await transact([
    tx.conversations[convoId]
      .update({ title: "Protected Metadata Chat", updatedAt: Date.now() })
      .link({ participants: [alice.identityId, bob.identityId] }),
    tx.keys[aliceKeyId]
      .update({ key: aliceEncKey })
      .link({ owner: alice.identityId, conversation: convoId }),
  ]);

  const encryptedCanvas = await encryptSymmetric(
    symKey,
    "view = () => div([])",
  );
  const saveCanvasReq = await signAuthPayload(alice.creds, "saveCanvas", {
    conversationId: convoId,
    encrypted: encryptedCanvas,
    expectedVersion: 0,
  });
  const savedCanvas = await endpoints.handlers.saveCanvas(saveCanvasReq);
  assertEquals(savedCanvas, { ok: true, version: 1 });

  const pairKeys = [alice.creds.publicSignKey, bob.creds.publicSignKey];

  const outsiderConvosSigned = await signAuthPayload(
    outsider.creds,
    "getConversations",
    { publicSignKeys: pairKeys },
  );
  assertEquals(
    await endpoints.handlers.getConversations({
      publicSignKeys: pairKeys,
      auth: {
        publicSignKey: outsider.creds.publicSignKey,
        nonce: outsiderConvosSigned.nonce,
        authToken: outsiderConvosSigned.authToken,
      },
    }),
    { conversations: [] },
  );

  const outsiderInfoSigned = await signAuthPayload(
    outsider.creds,
    "getConversationInfo",
    { conversationId: convoId },
  );
  assertEquals(
    await endpoints.handlers.getConversationInfo({
      conversationId: convoId,
      auth: {
        publicSignKey: outsider.creds.publicSignKey,
        nonce: outsiderInfoSigned.nonce,
        authToken: outsiderInfoSigned.authToken,
      },
    }),
    { error: "not-found" },
  );

  const outsiderCanvasSigned = await signAuthPayload(
    outsider.creds,
    "getCanvasRow",
    { conversationId: convoId },
  );
  assertEquals(
    await endpoints.handlers.getCanvasRow({
      conversationId: convoId,
      auth: {
        publicSignKey: outsider.creds.publicSignKey,
        nonce: outsiderCanvasSigned.nonce,
        authToken: outsiderCanvasSigned.authToken,
      },
    }),
    { row: null },
  );

  assertEquals(
    await endpoints.handlers.getConversations({ publicSignKeys: pairKeys }),
    { conversations: [] },
  );
  assertEquals(
    await endpoints.handlers.getConversationInfo({ conversationId: convoId }),
    { error: "not-found" },
  );
  assertEquals(
    await endpoints.handlers.conversationKey({
      conversationId: convoId,
      publicSignKey: alice.creds.publicSignKey,
    }),
    { error: "no-such-key" },
  );
  assertEquals(
    await endpoints.handlers.getCanvasRow({ conversationId: convoId }),
    { row: null },
  );

  const aliceConvosSigned = await signAuthPayload(
    alice.creds,
    "getConversations",
    { publicSignKeys: pairKeys },
  );
  const strictConvos = await endpoints.handlers.getConversations({
    publicSignKeys: pairKeys,
    auth: {
      publicSignKey: alice.creds.publicSignKey,
      nonce: aliceConvosSigned.nonce,
      authToken: aliceConvosSigned.authToken,
    },
  });
  assertEquals(
    strictConvos.conversations.some((c) => c.id === convoId),
    true,
  );

  const aliceInfoSigned = await signAuthPayload(
    alice.creds,
    "getConversationInfo",
    { conversationId: convoId },
  );
  const strictInfo = await endpoints.handlers.getConversationInfo({
    conversationId: convoId,
    auth: {
      publicSignKey: alice.creds.publicSignKey,
      nonce: aliceInfoSigned.nonce,
      authToken: aliceInfoSigned.authToken,
    },
  });
  assert("conversationInfo" in strictInfo);
  assertEquals(strictInfo.conversationInfo.hasCanvas, true);

  const aliceKeySigned = await signAuthPayload(
    alice.creds,
    "conversationKey",
    { conversationId: convoId },
  );
  const strictKey = await endpoints.handlers.conversationKey({
    conversationId: convoId,
    publicSignKey: alice.creds.publicSignKey,
    auth: {
      nonce: aliceKeySigned.nonce,
      authToken: aliceKeySigned.authToken,
    },
  });
  assertEquals(strictKey, { conversationKey: aliceEncKey });

  const aliceCanvasSigned = await signAuthPayload(
    alice.creds,
    "getCanvasRow",
    { conversationId: convoId },
  );
  const strictCanvas = await endpoints.handlers.getCanvasRow({
    conversationId: convoId,
    auth: {
      publicSignKey: alice.creds.publicSignKey,
      nonce: aliceCanvasSigned.nonce,
      authToken: aliceCanvasSigned.authToken,
    },
  });
  assertExists(strictCanvas.row);
  assertEquals(strictCanvas.row.encrypted, encryptedCanvas);
  assertEquals(strictCanvas.row.version, 1);

  Deno.env.delete("ENFORCE_STRICT_METADATA_AUTH");

  await transact([
    tx.canvases[strictCanvas.row.id].delete(),
    tx.keys[aliceKeyId].delete(),
    tx.conversations[convoId].delete(),
    tx.identities[alice.identityId].delete(),
    tx.identities[bob.identityId].delete(),
    tx.identities[outsider.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("mintInstantToken returns cold-start bootstrap conversations, key, and messages for participant and blocks non-participants", async () => {
  const alice = await makeTestIdentity("BootstrapAlice");
  const bob = await makeTestIdentity("BootstrapBob");
  const outsider = await makeTestIdentity("BootstrapOutsider");
  const symKey = await generateSymmetricKey();
  const aliceEncKey = await encryptAsymmetric(alice.publicEncryptKey, symKey);
  const convoId = id();
  const keyId = id();
  const msgId = id();
  const ts = Date.now();
  const inner = {
    type: "text" as const,
    text: "Bootstrap hello",
    conversationId: convoId,
    sentAt: ts,
  };
  const sig = await sign(alice.creds.privateSignKey, JSON.stringify(inner));
  const encMsg = await encryptSymmetric(symKey, {
    payload: inner,
    publicSignKey: alice.creds.publicSignKey,
    signature: sig,
  });

  await transact([
    tx.conversations[convoId]
      .update({ title: "Bootstrap Chat", updatedAt: ts })
      .link({ participants: [alice.identityId, bob.identityId] }),
    tx.keys[keyId]
      .update({ key: aliceEncKey })
      .link({ owner: alice.identityId, conversation: convoId }),
    tx.messages[msgId]
      .update({ payload: encMsg, timestamp: ts })
      .link({ conversation: convoId }),
  ]);

  const aliceSigned = await signAuthPayload(
    alice.creds,
    "mintInstantToken",
    { includeConversations: true, conversationId: convoId },
  );
  const aliceRes = await endpoints.handlers.mintInstantToken(aliceSigned);
  assert("token" in aliceRes);
  assertEquals(
    aliceRes.conversations?.some((c) => c.id === convoId),
    true,
  );
  assertEquals(aliceRes.conversationBootstrap?.hasAccess, true);
  assertEquals(aliceRes.conversationBootstrap?.encryptedKey, aliceEncKey);
  assertEquals(aliceRes.conversationBootstrap?.messages.length, 1);
  assertEquals(aliceRes.conversationBootstrap?.messages[0].id, msgId);

  const outsiderSigned = await signAuthPayload(
    outsider.creds,
    "mintInstantToken",
    { includeConversations: true, conversationId: convoId },
  );
  const outsiderRes = await endpoints.handlers.mintInstantToken(outsiderSigned);
  assert("token" in outsiderRes);
  assertEquals(
    outsiderRes.conversations?.some((c) => c.id === convoId),
    false,
  );
  assertEquals(outsiderRes.conversationBootstrap?.hasAccess, false);
  assertEquals(outsiderRes.conversationBootstrap?.encryptedKey, undefined);
  assertEquals(outsiderRes.conversationBootstrap?.messages, []);

  await transact([
    tx.messages[msgId].delete(),
    tx.keys[keyId].delete(),
    tx.conversations[convoId].delete(),
    tx.identities[alice.identityId].delete(),
    tx.identities[bob.identityId].delete(),
    tx.identities[outsider.identityId].delete(),
  ]);
});

Deno.test("per-key nonce quota prevents one attacker key from evicting another user's active nonce", async () => {
  const victim = await generateKeyPair("sign");
  const victimNonce = await issueNonceHelper(victim.publicKey);
  const digest = await canonicalStringForAuthSignV2({
    action: "heartbeat",
    publicSignKey: victim.publicKey,
    payload: {},
    nonce: victimNonce,
  });
  const victimSig = await sign(victim.privateKey, digest);

  await Promise.all(
    Array.from(
      { length: MAX_NONCES + 100 },
      () => issueNonceHelper("attacker-single-key"),
    ),
  );

  assertEquals(
    await verifyAuthToken({
      action: "heartbeat",
      publicSignKey: victim.publicKey,
      payload: {},
      nonce: victimNonce,
      authToken: victimSig,
    }),
    true,
  );
});

// deno-fmt-ignore
dbTest("createConversation rejects price-tag TOCTOU increase above signed maxTotalCost", async () => {
  const sender = await makeTestIdentity("ToctouSender", { balance: 10_000 });
  const recipient = await makeTestIdentity("ToctouVip", { priceTag: 500 });
  const symKey = await generateSymmetricKey();
  const keyMap = {
    [sender.creds.publicSignKey]: await encryptAsymmetric(
      sender.publicEncryptKey,
      symKey,
    ),
    [recipient.creds.publicSignKey]: await encryptAsymmetric(
      recipient.publicEncryptKey,
      symKey,
    ),
  };

  const signed = await signAuthPayload(sender.creds, "createConversation", {
    title: "Paid Chat",
    publicSignKeyToEncryptedSymmetricKey: keyMap,
    maxTotalCost: 100,
  });
  const res = await endpoints.handlers.createConversation(signed);
  assertEquals(res, { error: "price-changed" });

  await transact([
    tx.wallets[sender.walletId!].delete(),
    tx.identities[sender.identityId].delete(),
    tx.identities[recipient.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("setAvatar rejects non-HTTPS and private/internal URLs", async () => {
  const user = await makeTestIdentity("AvatarUser");
  const badAvatars = [
    "http://127.0.0.1/avatar.png",
    "http://169.254.169.254/latest/meta-data/",
    "https://127.0.0.1/a.png",
    "javascript:alert(1)",
    "data:image/svg+xml,<svg onload=alert(1)>",
  ];
  await Promise.all(
    badAvatars.map(async (avatar) => {
      const signed = await signAuthPayload(user.creds, "setAvatar", { avatar });
      const res = await endpoints.handlers.setAvatar(signed);
      assertEquals(res, { success: false, error: "invalid-avatar" });
    }),
  );

  const goodSigned = await signAuthPayload(user.creds, "setAvatar", {
    avatar: "https://cdn.example.com/avatar.png",
  });
  assertEquals(await endpoints.handlers.setAvatar(goodSigned), {
    success: true,
  });

  await transact(tx.identities[user.identityId].delete());
});

Deno.test("sanitizeUploadContentType allows only safe non-scriptable MIME types", () => {
  [
    "application/rss+xml",
    "application/atom+xml",
    "text/xsl",
    "multipart/related",
    "text/css",
  ].forEach((dangerous) => {
    assertEquals(
      sanitizeUploadContentType(dangerous),
      "application/octet-stream",
    );
  });
  assertEquals(sanitizeUploadContentType("image/png"), "image/png");
  assertEquals(
    sanitizeUploadContentType("application/octet-stream"),
    "application/octet-stream",
  );
});

Deno.test("deposit helpers reject unconfirmed 0-conf transactions and convert BTC to integer cents", async () => {
  const { isConfirmedDepositTx, satoshisToCents } = await import("./main.ts");
  assertEquals(isConfirmedDepositTx({ txid: "a", vout: [] }), false);
  assertEquals(
    isConfirmedDepositTx({ txid: "a", vout: [], status: { confirmed: false } }),
    false,
  );
  assertEquals(
    isConfirmedDepositTx({ txid: "a", vout: [], status: { confirmed: true } }),
    true,
  );
  // 0.001 BTC at $100,000/BTC = $100.00 = 10,000 cents
  assertEquals(satoshisToCents(100_000, 100_000), 10_000);
});

// deno-fmt-ignore
dbTest("sendMessage rejects unsigned or forged auth unconditionally", async () => {
  const alice = await makeTestIdentity("MsgAuthAlice");
  const bob = await makeTestIdentity("MsgAuthBob");
  const convoId = id();

  await transact(
    tx.conversations[convoId]
      .update({ title: "Auth Msg Chat", updatedAt: Date.now() })
      .link({ participants: [alice.identityId, bob.identityId] }),
  );

  await assertRejects(() =>
    endpoints.handlers.sendMessage({
      conversation: convoId,
      encryptedMessage: "ciphertext",
      senderPublicSignKey: alice.creds.publicSignKey,
      auth: { nonce: "bad", authToken: "forged" },
    })
  );

  await assertRejects(() =>
    endpoints.handlers.sendMessage({
      conversation: convoId,
      encryptedMessage: "ciphertext",
      senderPublicSignKey: alice.creds.publicSignKey,
    })
  );

  const signed = await signAuthPayload(alice.creds, "sendMessage", {
    conversation: convoId,
    encryptedMessage: "ciphertext-authed",
  });
  const sent = await endpoints.handlers.sendMessage({
    conversation: convoId,
    encryptedMessage: "ciphertext-authed",
    senderPublicSignKey: alice.creds.publicSignKey,
    silent: true,
    auth: { nonce: signed.nonce, authToken: signed.authToken },
  });
  assertExists(sent.messageId);

  await transact([
    tx.messages[sent.messageId].delete(),
    tx.conversations[convoId].delete(),
    tx.identities[alice.identityId].delete(),
    tx.identities[bob.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("sendTyping signs requests using explicit or registered credentials under strict message auth", async () => {
  const alice = await makeTestIdentity("TypingAlice");
  const bob = await makeTestIdentity("TypingBob");
  const convoId = id();

  await transact(
    tx.conversations[convoId]
      .update({ title: "Typing Auth Chat", updatedAt: Date.now() })
      .link({ participants: [alice.identityId, bob.identityId] }),
  );

  await endpoints.handlers.sendTyping({
    conversation: convoId,
    isTyping: true,
    publicSignKey: alice.creds.publicSignKey,
  });
  const { typingStates: unsignedStates } = await query({
    typingStates: {
      $: {
        where: {
          "owner.publicSignKey": alice.creds.publicSignKey,
          conversation: convoId,
        },
      },
    },
  });
  assertEquals(unsignedStates.length, 0);

  registerCredentials(alice.creds);
  await sendTyping({
    conversation: convoId,
    isTyping: true,
    publicSignKey: alice.creds.publicSignKey,
  });
  const { typingStates: signedStates } = await query({
    typingStates: {
      $: {
        where: {
          "owner.publicSignKey": alice.creds.publicSignKey,
          conversation: convoId,
        },
      },
    },
  });
  assertEquals(signedStates.length, 1);
  assert(signedStates[0].updatedAt > 0);

  await transact([
    ...signedStates.map((s: { id: string }) => tx.typingStates[s.id].delete()),
    tx.conversations[convoId].delete(),
    tx.identities[alice.identityId].delete(),
    tx.identities[bob.identityId].delete(),
  ]);
});

// deno-fmt-ignore
dbTest("/ui-update rejects invalid types/percentages, unsigned requests, and non-participant signed requests", async () => {
  const alice = await makeTestIdentity("UiAlice");
  const outsider = await makeTestIdentity("UiOutsider");
  const convoId = id();

  await transact(
    tx.conversations[convoId]
      .update({ title: "UI Chat", updatedAt: Date.now() })
      .link({ participants: [alice.identityId] }),
  );

  const badType = await handleRequest(
    new Request("http://localhost/ui-update", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        elementId: "el-bad-type",
        conversationId: convoId,
        type: "evil-type",
      }),
    }),
  );
  assertEquals(badType.status, 400);

  const outsiderPayload = {
    elementId: "el-spoof",
    conversationId: convoId,
    type: "stream",
    text: "spoofed",
    authorId: outsider.creds.publicSignKey,
  };
  const outsiderAuth = await signAuthPayload(
    outsider.creds,
    "uiUpdate",
    outsiderPayload,
  );
  const badAuthor = await handleRequest(
    new Request("http://localhost/ui-update", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...outsiderPayload,
        auth: {
          publicSignKey: outsider.creds.publicSignKey,
          nonce: outsiderAuth.nonce,
          authToken: outsiderAuth.authToken,
        },
      }),
    }),
  );
  assertEquals(badAuthor.status, 403);

  const unauthStrict = await handleRequest(
    new Request("http://localhost/ui-update", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        elementId: "el-strict",
        conversationId: convoId,
        type: "stream",
        text: "hi",
      }),
    }),
  );
  assertEquals(unauthStrict.status, 401);

  await transact([
    tx.conversations[convoId].delete(),
    tx.identities[alice.identityId].delete(),
    tx.identities[outsider.identityId].delete(),
  ]);
});

Deno.test("fetchSafeWebhook blocks redirects when allowRedirects is false and strips sensitive headers on cross-origin redirect", async () => {
  const { fetchSafeWebhook } = await import("./ssrfGuard.ts");
  Deno.env.set("ALLOW_LOCAL_WEBHOOKS", "1");
  const seenHeaders: Record<string, string | null>[] = [];
  const target = Deno.serve({ port: 0, onListen: () => {} }, (req) => {
    seenHeaders.push({
      authorization: req.headers.get("authorization"),
      signature: req.headers.get("x-alice-signature"),
    });
    return new Response("ok", { status: 200 });
  });
  const redirector = Deno.serve(
    { port: 0, onListen: () => {} },
    () =>
      new Response(null, {
        status: 307,
        headers: { location: `http://127.0.0.1:${target.addr.port}/dest` },
      }),
  );

  const noRedirRes = await fetchSafeWebhook(
    `http://127.0.0.1:${redirector.addr.port}/start`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer secret",
        "X-Alice-Signature": "sig-secret",
      },
      body: "{}",
    },
    { allowRedirects: false },
  );
  assertEquals(noRedirRes.status, 307);
  await noRedirRes.body?.cancel();

  const crossOriginRes = await fetchSafeWebhook(
    `http://127.0.0.1:${redirector.addr.port}/start`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer secret",
        "X-Alice-Signature": "sig-secret",
      },
      body: "{}",
    },
  );
  assertEquals(crossOriginRes.status, 200);
  await crossOriginRes.body?.cancel();
  assertEquals(seenHeaders.length, 1);
  assertEquals(seenHeaders[0].authorization, null);
  assertEquals(seenHeaders[0].signature, null);

  Deno.env.delete("ALLOW_LOCAL_WEBHOOKS");
  await Promise.all([redirector.shutdown(), target.shutdown()]);
});

// deno-fmt-ignore
dbTest("getTurnCredentials requires signed auth, mints ephemeral HMAC-SHA1 TURN credentials, and no hardcoded TURN secrets remain in source", async () => {
  const user = await makeTestIdentity("TurnUser");

  const unauthRes = await endpoints.handlers.getTurnCredentials({
    payload: {},
    publicSignKey: user.creds.publicSignKey,
    nonce: "bad",
    authToken: "forged",
  });
  assertEquals(unauthRes, { error: "invalid-auth" });

  Deno.env.set("TURN_AUTH_SECRET", "test-turn-hmac-secret");
  const signed = await signAuthPayload(user.creds, "getTurnCredentials", {});
  const res = await endpoints.handlers.getTurnCredentials(signed);
  Deno.env.delete("TURN_AUTH_SECRET");

  assert("username" in res && "credential" in res && "urls" in res);
  if ("username" in res) {
    const expiry = Number(res.username.split(":")[0]);
    assert(expiry > Math.floor(Date.now() / 1000));
    assert(res.credential.length > 10);
  }

  const [voiceCode, bridgeCode] = await Promise.all([
    Deno.readTextFile("./lit/core/voice-call.ts"),
    Deno.readTextFile("./bridge/main.ts"),
  ]);
  assertFalse(voiceCode.includes("c4667414eb0867040af94292a6c5e3c0"));
  assertFalse(bridgeCode.includes("c4667414eb0867040af94292a6c5e3c0"));

  await transact(tx.identities[user.identityId].delete());
});

// deno-fmt-ignore
dbTest("setPqEncryptKey enforces signed auth, validates PQ key format, and rejects unknown identities", async () => {
  const user = await makeTestIdentity("PqKeyUser");
  const pq = generatePqKeyPair();

  const badAuth = await endpoints.handlers.setPqEncryptKey({
    payload: { publicPqEncryptKey: pq.publicKey },
    publicSignKey: user.creds.publicSignKey,
    nonce: "bad",
    authToken: "forged",
  });
  assertEquals(badAuth, { success: false, error: "invalid-auth" });

  const badKeys = [
    "not-pq-key",
    "pq1:short",
    "pq1:!!!not-base64!!!",
    user.publicEncryptKey,
  ];
  await Promise.all(
    badKeys.map(async (badKey) => {
      const signed = await signAuthPayload(user.creds, "setPqEncryptKey", {
        publicPqEncryptKey: badKey,
      });
      const res = await endpoints.handlers.setPqEncryptKey(signed);
      assertEquals(res, { success: false, error: "invalid-key" });
    }),
  );

  const ghostSign = await generateKeyPair("sign");
  const ghostEnc = await generateKeyPair("encrypt");
  const ghostSigned = await signAuthPayload(
    {
      publicSignKey: ghostSign.publicKey,
      privateSignKey: ghostSign.privateKey,
      privateEncryptKey: ghostEnc.privateKey,
    },
    "setPqEncryptKey",
    { publicPqEncryptKey: pq.publicKey },
  );
  assertEquals(await endpoints.handlers.setPqEncryptKey(ghostSigned), {
    success: false,
    error: "not-found",
  });

  await transact(tx.identities[user.identityId].delete());
});

// deno-fmt-ignore
dbTest("rewrapConversationKey enforces signed auth, PQ ciphertext format, participant ownership, and updates cached key", async () => {
  const [alice, stranger] = await Promise.all([
    makeTestIdentity("RewrapAlice"),
    makeTestIdentity("RewrapStranger"),
  ]);
  const convId = id();
  const keyId = id();
  const symKey = await generateSymmetricKey();
  const rsaWrappedKey = await encryptAsymmetric(alice.publicEncryptKey, symKey);
  const pq = generatePqKeyPair();
  const pqWrappedKey = await encryptPq(pq.publicKey, symKey);

  await transact([
    tx.conversations[convId].update({ title: "Rewrap Test" }).link({
      participants: [alice.identityId],
    }),
    tx.keys[keyId].update({ key: rsaWrappedKey }).link({
      conversation: convId,
      owner: alice.identityId,
    }),
  ]);

  const initialAuth = await signAuthPayload(alice.creds, "conversationKey", {
    conversationId: convId,
  });
  const initialKeyRes = await endpoints.handlers.conversationKey({
    conversationId: convId,
    publicSignKey: alice.creds.publicSignKey,
    auth: { nonce: initialAuth.nonce, authToken: initialAuth.authToken },
  });
  assertEquals(initialKeyRes, { conversationKey: rsaWrappedKey });

  const badAuth = await endpoints.handlers.rewrapConversationKey({
    payload: { conversationId: convId, encryptedConversationKey: pqWrappedKey },
    publicSignKey: alice.creds.publicSignKey,
    nonce: "bad",
    authToken: "forged",
  });
  assertEquals(badAuth, { success: false, error: "invalid-auth" });

  const badKeys = [
    rsaWrappedKey,
    "pq1:short",
    "pq1:!!!not-base64!!!",
    pq.publicKey.slice(0, 40),
  ];
  await Promise.all(
    badKeys.map(async (badKey) => {
      const signed = await signAuthPayload(
        alice.creds,
        "rewrapConversationKey",
        {
          conversationId: convId,
          encryptedConversationKey: badKey,
        },
      );
      assertEquals(await endpoints.handlers.rewrapConversationKey(signed), {
        success: false,
        error: "invalid-key",
      });
    }),
  );

  const strangerSigned = await signAuthPayload(
    stranger.creds,
    "rewrapConversationKey",
    { conversationId: convId, encryptedConversationKey: pqWrappedKey },
  );
  assertEquals(await endpoints.handlers.rewrapConversationKey(strangerSigned), {
    success: false,
    error: "not-found",
  });

  const validSigned = await signAuthPayload(
    alice.creds,
    "rewrapConversationKey",
    { conversationId: convId, encryptedConversationKey: pqWrappedKey },
  );
  assertEquals(await endpoints.handlers.rewrapConversationKey(validSigned), {
    success: true,
  });

  const updatedAuth = await signAuthPayload(alice.creds, "conversationKey", {
    conversationId: convId,
  });
  const updatedKeyRes = await endpoints.handlers.conversationKey({
    conversationId: convId,
    publicSignKey: alice.creds.publicSignKey,
    auth: { nonce: updatedAuth.nonce, authToken: updatedAuth.authToken },
  });
  assertEquals(updatedKeyRes, { conversationKey: pqWrappedKey });
  assert(
    "conversationKey" in updatedKeyRes &&
      isPqCiphertext(updatedKeyRes.conversationKey),
  );
  const unwrapped = await unwrapConversationKey(
    { privateEncryptKey: "", privatePqEncryptKey: pq.privateKey },
    pqWrappedKey,
  );
  assertEquals(unwrapped, symKey);

  await transact([
    tx.keys[keyId].delete(),
    tx.conversations[convId].delete(),
    tx.identities[alice.identityId].delete(),
    tx.identities[stranger.identityId].delete(),
  ]);
});

const withEnvVar = (
  key: string,
  value: string | undefined,
  fn: () => Promise<void>,
): Promise<void> => {
  const original = Deno.env.get(key);
  if (value === undefined) Deno.env.delete(key);
  else Deno.env.set(key, value);
  return fn().finally(() => {
    if (original === undefined) Deno.env.delete(key);
    else Deno.env.set(key, original);
  });
};

dbTest(
  "POST /stats/real-conversations/recompute strictly enforces server secret and method",
  async () => {
    const { weekStartMs, writeWeekStats } = await import(
      "./conversationStats.ts"
    );
    const currentWeek = weekStartMs();
    await writeWeekStats({
      weekStart: currentWeek,
      conversations: 42,
      conversationsWithAgent: 7,
      computedAt: currentWeek + 1000,
    });

    await withEnvVar("RELAY_WEBHOOK_SECRET", undefined, async () => {
      const noSecretRes = await handleRequest(
        new Request("http://localhost/stats/real-conversations/recompute", {
          method: "POST",
          headers: { Authorization: "Bearer anything" },
        }),
      );
      assertEquals(noSecretRes.status, 401);
    });

    await withEnvVar("RELAY_WEBHOOK_SECRET", "audit-stats-secret", async () => {
      const missingAuth = await handleRequest(
        new Request("http://localhost/stats/real-conversations/recompute", {
          method: "POST",
        }),
      );
      assertEquals(missingAuth.status, 401);

      const wrongSecret = await handleRequest(
        new Request("http://localhost/stats/real-conversations/recompute", {
          method: "POST",
          headers: { Authorization: "Bearer wrong-secret" },
        }),
      );
      assertEquals(wrongSecret.status, 401);

      const wrongMethod = await handleRequest(
        new Request("http://localhost/stats/real-conversations/recompute", {
          method: "GET",
          headers: { Authorization: "Bearer audit-stats-secret" },
        }),
      );
      assertEquals(wrongMethod.status, 405);

      const { conversationStats: beforeAuthed } = await query({
        conversationStats: { $: { where: { weekStart: currentWeek } } },
      });
      assertEquals(beforeAuthed[0]?.conversations, 42);

      const authed = await handleRequest(
        new Request(
          "http://localhost/stats/real-conversations/recompute?weeks=1",
          {
            method: "POST",
            headers: { Authorization: "Bearer audit-stats-secret" },
          },
        ),
      );
      assertEquals(authed.status, 200);
      const body = await authed.json();
      assertEquals(body.ok, true);
      assertEquals(body.weeks.length, 1);
    });
  },
);

// deno-fmt-ignore
dbTest("setPqEncryptKey optionally retires legacy RSA publicEncryptKey and createConversation rejects non-PQ keys for PQ-only participants", async () => {
  const [sender, bot] = await Promise.all([
    makeTestIdentity("LegacySender"),
    makeTestIdentity("PqMigratedBot"),
  ]);
  const pq = generatePqKeyPair();

  // Default setPqEncryptKey preserves legacy RSA publicEncryptKey.
  const keepSigned = await signAuthPayload(bot.creds, "setPqEncryptKey", {
    publicPqEncryptKey: pq.publicKey,
  });
  assertEquals(await endpoints.handlers.setPqEncryptKey(keepSigned), {
    success: true,
  });
  const { identities: afterKeep } = await query({
    identities: { $: { where: { id: bot.identityId } } },
  });
  assertEquals(afterKeep[0].publicEncryptKey, bot.publicEncryptKey);
  assertEquals(afterKeep[0].publicPqEncryptKey, pq.publicKey);

  // retireLegacyRsaKey: true replaces legacy RSA publicEncryptKey with pq1-ref: sentinel.
  const retireSigned = await signAuthPayload(bot.creds, "setPqEncryptKey", {
    publicPqEncryptKey: pq.publicKey,
    retireLegacyRsaKey: true,
  });
  assertEquals(await endpoints.handlers.setPqEncryptKey(retireSigned), {
    success: true,
  });
  const { identities: afterRetire } = await query({
    identities: { $: { where: { id: bot.identityId } } },
  });
  assert(
    afterRetire[0].publicEncryptKey.startsWith("pq1-ref:"),
    `Expected pq1-ref: sentinel, got ${afterRetire[0].publicEncryptKey}`,
  );
  assertEquals(afterRetire[0].publicPqEncryptKey, pq.publicKey);

  // Non-PQ conversation key for PQ-only bot must be rejected without creating a conversation.
  const symKey = await generateSymmetricKey();
  const [senderEncKey, staleRsaBotKey, pqBotKey] = await Promise.all([
    encryptAsymmetric(sender.publicEncryptKey, symKey),
    encryptAsymmetric(bot.publicEncryptKey, symKey),
    encryptPq(pq.publicKey, symKey),
  ]);
  const badCreateSigned = await signAuthPayload(
    sender.creds,
    "createConversation",
    {
      title: "Broken Legacy Conversation",
      publicSignKeyToEncryptedSymmetricKey: {
        [sender.creds.publicSignKey]: senderEncKey,
        [bot.creds.publicSignKey]: staleRsaBotKey,
      },
    },
  );
  await assertRejects(
    () => endpoints.handlers.createConversation(badCreateSigned),
    Error,
    "Post-quantum conversation key required",
  );

  // PQ conversation key for PQ-only bot succeeds cleanly.
  const goodCreateSigned = await signAuthPayload(
    sender.creds,
    "createConversation",
    {
      title: "PQ Conversation",
      publicSignKeyToEncryptedSymmetricKey: {
        [sender.creds.publicSignKey]: senderEncKey,
        [bot.creds.publicSignKey]: pqBotKey,
      },
    },
  );
  const created = await endpoints.handlers.createConversation(goodCreateSigned);
  assert("conversationId" in created, "Expected PQ createConversation to succeed");

  await transact([
    tx.identities[sender.identityId].delete(),
    tx.identities[bot.identityId].delete(),
  ]);
});
