import { assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Credentials,
  type InternalMessage,
  isSilentMessage,
  msgToStr,
} from "./clientApi.ts";
import {
  encryptAsymmetric,
  encryptSymmetric,
  generateKeyPair,
  generateSymmetricKey,
  sign,
} from "./crypto.ts";
import { encryptPq, generatePqKeyPair } from "./pqCrypto.ts";
import {
  createMemoryPushKeyStore,
  defaultNotificationPreferences,
  normalizeNotificationPreferences,
} from "./pushKeyStore.ts";
import {
  buildTestNotificationOptions,
  formatMessagePreview,
  handleServiceWorkerNotificationClick,
  handleServiceWorkerPush,
  isConversationFocused,
  notificationBadgePath,
  resolveSenderAvatarIcon,
  type ShownNotificationRecord,
  stripMarkdownForPreview,
} from "./pushNotification.ts";

type TestParticipant = {
  credentials: Credentials;
  publicEncryptKey: string;
};

const makeTestParticipant = async (): Promise<TestParticipant> => {
  const [signPair, encPair] = await Promise.all([
    generateKeyPair("sign"),
    generateKeyPair("encrypt"),
  ]);
  return {
    credentials: {
      publicSignKey: signPair.publicKey,
      privateSignKey: signPair.privateKey,
      privateEncryptKey: encPair.privateKey,
    },
    publicEncryptKey: encPair.publicKey,
  };
};

const makeEncryptedSignedMessage = async (
  conversationKey: string,
  sender: Credentials,
  conversationId: string,
  message: InternalMessage,
) => {
  const payload = { ...message, conversationId, sentAt: Date.now() };
  return encryptSymmetric(conversationKey, {
    payload,
    publicSignKey: sender.publicSignKey,
    signature: await sign(sender.privateSignKey, msgToStr(payload)),
  });
};

const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const createFakeRegistration = () => {
  const active = new Map<
    string,
    ShownNotificationRecord & { close: () => void }
  >();
  const shownHistory: ShownNotificationRecord[] = [];
  return {
    active,
    shownHistory,
    registration: {
      showNotification: (title: string, options: Record<string, unknown>) => {
        const tag = typeof options.tag === "string" ? options.tag : "default";
        const record: ShownNotificationRecord & { close: () => void } = {
          title,
          tag,
          body: typeof options.body === "string" ? options.body : "",
          icon: typeof options.icon === "string" ? options.icon : "",
          badge: typeof options.badge === "string" ? options.badge : "",
          silent: Boolean(options.silent),
          renotify: Boolean(options.renotify),
          ...(Array.isArray(options.vibrate)
            ? {
              vibrate: options.vibrate.filter((n): n is number =>
                typeof n === "number"
              ),
            }
            : {}),
          data: isPlainRecord(options.data) ? options.data : {},
          actions: Array.isArray(options.actions) ? options.actions : [],
          close: () => {
            active.delete(tag);
          },
        };
        active.set(tag, record);
        shownHistory.push(record);
        return Promise.resolve();
      },
      getNotifications: (filter?: { tag?: string }) => {
        const all = Array.from(active.values());
        return Promise.resolve(
          filter?.tag ? all.filter((n) => n.tag === filter.tag) : all,
        );
      },
    },
  };
};

Deno.test("isSilentMessage silences transient spinner, progress, canvas events, reaction removals, and call hangups", () => {
  assertEquals(
    isSilentMessage({
      type: "spinner",
      text: "Thinking...",
      active: true,
      elementId: "s1",
    }),
    true,
  );
  assertEquals(
    isSilentMessage({
      type: "progress",
      text: "Indexing",
      percentage: 50,
      elementId: "p1",
    }),
    true,
  );
  assertEquals(
    isSilentMessage({ type: "event", action: "click", data: null }),
    true,
  );
  assertEquals(
    isSilentMessage({
      type: "reaction",
      reactTo: "m1",
      emoji: "👍",
      remove: true,
    }),
    true,
  );
  assertEquals(
    isSilentMessage({ type: "call", callId: "c1", action: "end" }),
    true,
  );
  assertEquals(
    isSilentMessage({ type: "text", text: "Real reply" }),
    false,
  );
  assertEquals(
    isSilentMessage({
      type: "reaction",
      reactTo: "m1",
      emoji: "❤️",
    }),
    false,
  );
  assertEquals(
    isSilentMessage({ type: "call", callId: "c1", action: "offer" }),
    false,
  );
});

Deno.test("isConversationFocused only suppresses the exact open conversation and never drops other chats", () => {
  const clients = [
    { focused: true, url: "https://aliceandbot.com/chat?c=conv-alpha" },
  ];
  assertEquals(isConversationFocused(clients, "conv-alpha"), true);
  assertEquals(isConversationFocused(clients, "conv-beta"), false);
  assertEquals(
    isConversationFocused(
      [{ focused: false, url: "https://aliceandbot.com/chat?c=conv-alpha" }],
      "conv-alpha",
    ),
    false,
  );
});

Deno.test("stripMarkdownForPreview and formatMessagePreview produce clean WhatsApp-like previews", () => {
  assertEquals(
    stripMarkdownForPreview(
      "Check **Polymarket** [BTC > 100k](https://polymarket.com/btc) with `0.42` odds!",
    ),
    "Check Polymarket BTC > 100k with 0.42 odds!",
  );
  assertEquals(
    formatMessagePreview({
      type: "text",
      text: "",
      attachments: [
        {
          type: "audio",
          url: "https://example.com/a.ogg",
          name: "voice.ogg",
          size: 1024,
          mimeType: "audio/ogg",
          duration: 14,
        },
      ],
    }),
    "🎤 Voice message (0:14)",
  );
  assertEquals(
    formatMessagePreview({
      type: "text",
      text: "Chart snapshot",
      attachments: [
        {
          type: "image",
          url: "https://example.com/chart.png",
          name: "chart.png",
          size: 2048,
          mimeType: "image/png",
        },
      ],
    }),
    "📷 Chart snapshot",
  );
  assertEquals(
    formatMessagePreview({
      type: "reaction",
      reactTo: "m1",
      emoji: "🔥",
    }),
    "Reacted 🔥 to a message",
  );
  assertEquals(
    formatMessagePreview({
      type: "call",
      callId: "c1",
      action: "offer",
    }),
    "📞 Incoming voice call",
  );
});

Deno.test("handleServiceWorkerPush decrypts E2EE previews, stacks unread messages, renders circular avatar, and handles cross-device dismiss", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);

  const { active, registration } = createFakeRegistration();
  const badgeUpdates: number[] = [];

  const msg1 = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-1",
    {
      type: "text",
      text: "Found **arb** at [42c](https://example.com)",
    },
  );
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m1",
      conversationId: "conv-1",
      conversationTitle: "Polymarket",
      senderName: "Arb Bot",
      senderPublicSignKey: bot.credentials.publicSignKey,
      isGroupChat: false,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: msg1,
    },
    registration,
    clients: {
      matchAll: () =>
        Promise.resolve([
          {
            focused: true,
            url: "https://aliceandbot.com/chat?c=other-conv",
          },
        ]),
    },
    keyStore,
    setAppBadge: (n) => {
      badgeUpdates.push(n);
      return Promise.resolve();
    },
    clearAppBadge: () => {
      badgeUpdates.push(0);
      return Promise.resolve();
    },
  });

  const first = active.get("conv-1");
  assertEquals(first?.title, "Arb Bot");
  assertEquals(first?.body, "Found arb at 42c");
  assertEquals(first?.badge, notificationBadgePath);
  assertStringIncludes(first?.icon ?? "", "data:image/");
  assertEquals(badgeUpdates, [1]);

  const msg2 = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-1",
    {
      type: "text",
      text: "Order filled!",
    },
  );
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m2",
      conversationId: "conv-1",
      conversationTitle: "Polymarket",
      senderName: "Arb Bot",
      senderPublicSignKey: bot.credentials.publicSignKey,
      isGroupChat: false,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: msg2,
    },
    registration,
    clients: { matchAll: () => Promise.resolve([]) },
    keyStore,
    setAppBadge: (n) => {
      badgeUpdates.push(n);
      return Promise.resolve();
    },
    clearAppBadge: () => {
      badgeUpdates.push(0);
      return Promise.resolve();
    },
  });

  const stacked = active.get("conv-1");
  assertEquals(stacked?.title, "Arb Bot (2 messages)");
  assertEquals(stacked?.body, "Found arb at 42c\nOrder filled!");
  assertEquals(badgeUpdates, [1, 2]);

  await handleServiceWorkerPush({
    data: {
      type: "dismiss",
      conversationId: "conv-1",
    },
    registration,
    clients: { matchAll: () => Promise.resolve([]) },
    keyStore,
    setAppBadge: (n) => {
      badgeUpdates.push(n);
      return Promise.resolve();
    },
    clearAppBadge: () => {
      badgeUpdates.push(0);
      return Promise.resolve();
    },
  });

  assertEquals(active.size, 0);
  assertEquals(badgeUpdates.at(-1), 0);
});

Deno.test("handleServiceWorkerNotificationClick switches open SPA client without reload, supports mark-read and inline E2EE reply", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);
  await keyStore.setPushEndpoint("https://push.example/phone");

  const { active, registration } = createFakeRegistration();
  const msg = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-9",
    {
      type: "text",
      text: "Should I execute?",
    },
  );
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m9",
      conversationId: "conv-9",
      conversationTitle: "Exec",
      senderName: "Bot",
      senderPublicSignKey: bot.credentials.publicSignKey,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: msg,
    },
    registration,
    clients: { matchAll: () => Promise.resolve([]) },
    keyStore,
  });

  const postedMessages: unknown[] = [];
  const dismissedRemote: {
    conversationId: string;
    excludeEndpoint?: string;
  }[] = [];
  const sentReplies: { conversation: string; text: string }[] = [];
  const shown = active.get("conv-9")!;

  await handleServiceWorkerNotificationClick({
    action: "",
    notification: shown,
    registration,
    clients: {
      matchAll: () =>
        Promise.resolve([
          {
            url: "https://aliceandbot.com/chat?c=old",
            focus: () => Promise.resolve(),
            postMessage: (m: unknown) => {
              postedMessages.push(m);
            },
          },
        ]),
      openWindow: () => Promise.resolve(),
    },
    keyStore,
    dismissRemoteFn: (_creds, payload) => {
      dismissedRemote.push(payload);
      return Promise.resolve({ success: true as const });
    },
  });

  assertEquals(active.size, 0);
  assertEquals(postedMessages, [
    { type: "alice:select-conversation", conversationId: "conv-9" },
  ]);
  assertEquals(dismissedRemote, [
    { conversationId: "conv-9", excludeEndpoint: "https://push.example/phone" },
  ]);

  await handleServiceWorkerNotificationClick({
    action: "reply",
    reply: "Yes, go ahead!",
    notification: shown,
    registration,
    clients: {
      matchAll: () => Promise.resolve([]),
      openWindow: () => Promise.resolve(),
    },
    keyStore,
    sendReplyFn: ({ conversation, message }) => {
      sentReplies.push({
        conversation,
        text: message.type === "text" ? message.text : "",
      });
      return Promise.resolve({ messageId: "reply-1" });
    },
  });

  assertEquals(sentReplies, [
    { conversation: "conv-9", text: "Yes, go ahead!" },
  ]);
});

Deno.test("handleServiceWorkerPush fetches oversized ciphertext by messageId, prefixes sender in group chats, and updates in-place on edit", async () => {
  const [alice, bot1, bot2] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);

  const { active, registration } = createFakeRegistration();
  const oversizedCiphertext = await makeEncryptedSignedMessage(
    symKey,
    bot1.credentials,
    "group-1",
    {
      type: "text",
      text: "Initial draft report",
    },
  );

  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "big-m1",
      conversationId: "group-1",
      conversationTitle: "Ops Room",
      senderName: "Analyst",
      senderPublicSignKey: bot1.credentials.publicSignKey,
      isGroupChat: true,
      conversationKey: aliceEncryptedConvKey,
    },
    registration,
    clients: { matchAll: () => Promise.resolve([]) },
    keyStore,
    fetchLatestCiphertext: ({ messageId }) =>
      Promise.resolve(messageId === "big-m1" ? oversizedCiphertext : null),
  });

  const afterFirst = active.get("group-1");
  assertEquals(afterFirst?.title, "Ops Room");
  assertEquals(afterFirst?.body, "Analyst: Initial draft report");

  const editCiphertext = await makeEncryptedSignedMessage(
    symKey,
    bot1.credentials,
    "group-1",
    {
      type: "edit",
      editOf: "big-m1",
      text: "Final verified report",
    },
  );
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "edit-m1",
      conversationId: "group-1",
      conversationTitle: "Ops Room",
      senderName: "Analyst",
      senderPublicSignKey: bot1.credentials.publicSignKey,
      isGroupChat: true,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: editCiphertext,
    },
    registration,
    clients: { matchAll: () => Promise.resolve([]) },
    keyStore,
  });

  const afterEdit = active.get("group-1");
  assertEquals(afterEdit?.title, "Ops Room");
  assertEquals(afterEdit?.body, "Analyst: Final verified report");
  assertEquals(afterEdit?.renotify, false);
  assertEquals(afterEdit?.silent, true);

  const reply2Ciphertext = await makeEncryptedSignedMessage(
    symKey,
    bot2.credentials,
    "group-1",
    {
      type: "text",
      text: "Approved",
    },
  );
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m2",
      conversationId: "group-1",
      conversationTitle: "Ops Room",
      senderName: "Reviewer",
      senderPublicSignKey: bot2.credentials.publicSignKey,
      isGroupChat: true,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: reply2Ciphertext,
    },
    registration,
    clients: { matchAll: () => Promise.resolve([]) },
    keyStore,
  });

  const afterSecond = active.get("group-1");
  assertEquals(afterSecond?.title, "Ops Room (2 messages)");
  assertEquals(
    afterSecond?.body,
    "Analyst: Final verified report\nReviewer: Approved",
  );
});

Deno.test("handleServiceWorkerPush caches pushed ciphertext in keyStore and posts instant update to background chat window", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);
  const { registration } = createFakeRegistration();
  const backgroundMessages: unknown[] = [];

  const cipher = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-instant",
    { type: "text", text: "Instant push body" },
  );

  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m-push-1",
      conversationId: "conv-instant",
      conversationTitle: "Bot",
      senderName: "Bot",
      senderPublicSignKey: bot.credentials.publicSignKey,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: cipher,
      timestamp: 1700000000123,
    },
    registration,
    clients: {
      matchAll: () =>
        Promise.resolve([
          {
            focused: false,
            url: "https://aliceandbot.com/chat?c=conv-instant",
            postMessage: (msg: unknown) => {
              backgroundMessages.push(msg);
            },
          },
        ]),
    },
    keyStore,
  });

  const cachedMsgs = await keyStore.getConversationMessages("conv-instant");
  assertEquals(cachedMsgs, [
    { id: "m-push-1", payload: cipher, timestamp: 1700000000123 },
  ]);
  assertEquals(backgroundMessages, [
    {
      type: "alice:push-message",
      conversationId: "conv-instant",
      conversationKey: symKey,
      message: { id: "m-push-1", payload: cipher, timestamp: 1700000000123 },
    },
  ]);
});

Deno.test("handleServiceWorkerNotificationClick focuses chat window before slow keyStore or remote dismiss completes", async () => {
  const keyStore = createMemoryPushKeyStore();
  const gate = Promise.withResolvers<null>();
  const slowKeyStore = {
    ...keyStore,
    getCredentials: () => gate.promise,
  };
  const { registration } = createFakeRegistration();
  const events: string[] = [];

  const clickDone = handleServiceWorkerNotificationClick({
    action: "",
    notification: {
      tag: "conv-fast",
      data: { conversationId: "conv-fast" },
      close: () => {
        events.push("closed");
      },
    },
    registration,
    clients: {
      matchAll: () =>
        Promise.resolve([
          {
            url: "https://aliceandbot.com/chat",
            postMessage: () => {
              events.push("posted");
            },
            focus: () => {
              events.push("focused");
              return Promise.resolve();
            },
          },
        ]),
    },
    keyStore: slowKeyStore,
  });

  await new Promise((r) => setTimeout(r, 10));
  assertEquals(events, ["closed", "posted", "focused"]);
  gate.resolve(null);
  await clickDone;
});

Deno.test("handleServiceWorkerPush suppresses notifications for SPA-navigated focused/visible conversation even when client.url lacks ?c= or holds stale ?c=", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);

  const makeSpaClient = ({
    url,
    focused,
    visibilityState,
    activeConversationId,
  }: {
    url: string;
    focused: boolean;
    visibilityState: string;
    activeConversationId: string | null;
  }) => ({
    url,
    focused,
    visibilityState,
    postMessage: (msg: unknown, transfer?: Transferable[]) => {
      if (
        typeof msg === "object" &&
        msg !== null &&
        "type" in msg &&
        msg.type === "alice:query-active-conversation" &&
        transfer?.[0] instanceof MessagePort
      ) {
        const port = transfer[0];
        port.postMessage({ conversationId: activeConversationId });
        port.close();
      }
    },
  });

  const cipherNew = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-new",
    { type: "text", text: "You are staring right at me" },
  );
  const { active: active1, registration: reg1 } = createFakeRegistration();
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m-spa-1",
      conversationId: "conv-new",
      conversationTitle: "Bot",
      senderName: "Bot",
      senderPublicSignKey: bot.credentials.publicSignKey,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: cipherNew,
    },
    registration: reg1,
    clients: {
      matchAll: () =>
        Promise.resolve([
          makeSpaClient({
            url: "https://aliceandbot.com/chat",
            focused: false,
            visibilityState: "visible",
            activeConversationId: "conv-new",
          }),
        ]),
    },
    keyStore,
  });
  assertEquals(active1.size, 0);

  const cipherOld = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-old",
    { type: "text", text: "Message in old convo after switching away" },
  );
  const { active: active2, registration: reg2 } = createFakeRegistration();
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m-spa-2",
      conversationId: "conv-old",
      conversationTitle: "Old Bot",
      senderName: "Old Bot",
      senderPublicSignKey: bot.credentials.publicSignKey,
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: cipherOld,
    },
    registration: reg2,
    clients: {
      matchAll: () =>
        Promise.resolve([
          makeSpaClient({
            url: "https://aliceandbot.com/chat?c=conv-old",
            focused: true,
            visibilityState: "visible",
            activeConversationId: "conv-new",
          }),
        ]),
    },
    keyStore,
  });
  assertEquals(active2.size, 1);
  assertEquals(
    active2.get("conv-old")?.body,
    "Message in old convo after switching away",
  );
});

Deno.test("isSafeRemoteAvatarUrl rejects http://, localhost, and private IP avatar URLs", async () => {
  const { isSafeRemoteAvatarUrl } = await import("./pushNotification.ts");
  const unsafeAvatars = [
    "http://127.0.0.1:8080/secret",
    "https://127.0.0.1/avatar.png",
    "https://localhost/avatar.png",
    "https://169.254.169.254/latest/meta-data/",
    "https://192.168.1.1/admin",
    "https://10.0.0.1/internal",
    "http://example.com/avatar.png",
    "data:image/svg+xml,<svg/>",
  ];
  unsafeAvatars.forEach((url) => {
    assertEquals(
      isSafeRemoteAvatarUrl(url),
      false,
      `Expected ${url} to be rejected`,
    );
  });
  assertEquals(
    isSafeRemoteAvatarUrl("https://cdn.example.com/avatar.png"),
    true,
  );
});

Deno.test("handleServiceWorkerPush applies WhatsApp-style DM progressive cooldown, gentle vibrate, and reset on dismiss", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);

  const { active, registration } = createFakeRegistration();
  const clock = { now: 1_700_000_000_000 };
  const sendDm = async (id: string, text: string) => {
    const cipher = await makeEncryptedSignedMessage(
      symKey,
      bot.credentials,
      "conv-dm",
      { type: "text", text },
    );
    await handleServiceWorkerPush({
      data: {
        type: "message",
        messageId: id,
        conversationId: "conv-dm",
        conversationTitle: "Bot",
        senderName: "Bot",
        senderPublicSignKey: bot.credentials.publicSignKey,
        isGroupChat: false,
        conversationKey: aliceEncryptedConvKey,
        encryptedMessage: cipher,
        timestamp: clock.now,
      },
      registration,
      clients: { matchAll: () => Promise.resolve([]) },
      keyStore,
      now: () => clock.now,
    });
  };

  await sendDm("m1", "Hey");
  assertEquals(active.get("conv-dm")?.silent, false);
  assertEquals(active.get("conv-dm")?.renotify, true);
  assertEquals(active.get("conv-dm")?.vibrate, [70]);

  clock.now += 3_000;
  await sendDm("m2", "Quick follow-up");
  assertEquals(active.get("conv-dm")?.silent, true);
  assertEquals(active.get("conv-dm")?.renotify, false);
  assertEquals(active.get("conv-dm")?.vibrate, undefined);
  assertEquals(active.get("conv-dm")?.body, "Hey\nQuick follow-up");

  clock.now += 13_000;
  await sendDm("m3", "After 16s total");
  assertEquals(active.get("conv-dm")?.silent, false);
  assertEquals(active.get("conv-dm")?.renotify, true);
  assertEquals(active.get("conv-dm")?.vibrate, [70]);

  clock.now += 25_000;
  await sendDm("m4", "Within 60s second-stage backoff");
  assertEquals(active.get("conv-dm")?.silent, true);
  assertEquals(active.get("conv-dm")?.renotify, false);
  assertEquals(active.get("conv-dm")?.vibrate, undefined);

  clock.now += 40_000;
  await sendDm("m5", "After 65s since second alert");
  assertEquals(active.get("conv-dm")?.silent, false);
  assertEquals(active.get("conv-dm")?.renotify, true);

  active.get("conv-dm")?.close();
  clock.now += 5_000;
  await sendDm("m6", "Fresh after dismiss");
  assertEquals(active.get("conv-dm")?.silent, false);
  assertEquals(active.get("conv-dm")?.renotify, true);
  assertEquals(active.get("conv-dm")?.vibrate, [70]);
});

Deno.test("handleServiceWorkerPush uses longer cooldown for group chats and throttles rapid cross-chat bursts", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);

  const { active, registration } = createFakeRegistration();
  const clock = { now: 1_700_000_000_000 };
  const pushMsg = async (
    conversationId: string,
    id: string,
    text: string,
    isGroupChat: boolean,
  ) => {
    const cipher = await makeEncryptedSignedMessage(
      symKey,
      bot.credentials,
      conversationId,
      { type: "text", text },
    );
    await handleServiceWorkerPush({
      data: {
        type: "message",
        messageId: id,
        conversationId,
        conversationTitle: isGroupChat ? "Team" : "DM",
        senderName: "Bot",
        senderPublicSignKey: bot.credentials.publicSignKey,
        isGroupChat,
        conversationKey: aliceEncryptedConvKey,
        encryptedMessage: cipher,
        timestamp: clock.now,
      },
      registration,
      clients: { matchAll: () => Promise.resolve([]) },
      keyStore,
      now: () => clock.now,
    });
  };

  await pushMsg("grp-1", "g1", "First group msg", true);
  assertEquals(active.get("grp-1")?.silent, false);

  clock.now += 1_500;
  await pushMsg("dm-other", "d1", "Arrived 1.5s after group alert", false);
  assertEquals(active.get("dm-other")?.silent, true);
  assertEquals(active.get("dm-other")?.renotify, false);
  assertEquals(active.get("dm-other")?.vibrate, undefined);

  clock.now += 4_000;
  await pushMsg("dm-third", "d2", "Arrived after global cooldown", false);
  assertEquals(active.get("dm-third")?.silent, false);
  assertEquals(active.get("dm-third")?.vibrate, [70]);

  clock.now += 15_000;
  await pushMsg(
    "grp-1",
    "g2",
    "20.5s after first group msg is still silent",
    true,
  );
  assertEquals(active.get("grp-1")?.silent, true);
  assertEquals(active.get("grp-1")?.renotify, false);

  clock.now += 12_000;
  await pushMsg(
    "grp-1",
    "g3",
    "32.5s after first group msg alerts again",
    true,
  );
  assertEquals(active.get("grp-1")?.silent, false);
  assertEquals(active.get("grp-1")?.renotify, true);
});

Deno.test("handleServiceWorkerPush silences foreground other-chat notifications, reactions, and edits, while incoming calls always alert", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);

  const { active, registration } = createFakeRegistration();
  const clock = { now: 1_700_000_000_000 };

  const pushInternal = async (
    conversationId: string,
    id: string,
    message: InternalMessage,
    visibleChatUrl?: string,
  ) => {
    const cipher = await makeEncryptedSignedMessage(
      symKey,
      bot.credentials,
      conversationId,
      message,
    );
    await handleServiceWorkerPush({
      data: {
        type: "message",
        messageId: id,
        conversationId,
        conversationTitle: "Bot",
        senderName: "Bot",
        senderPublicSignKey: bot.credentials.publicSignKey,
        conversationKey: aliceEncryptedConvKey,
        encryptedMessage: cipher,
        timestamp: clock.now,
      },
      registration,
      clients: {
        matchAll: () =>
          Promise.resolve(
            visibleChatUrl
              ? [{ visibilityState: "visible", url: visibleChatUrl }]
              : [],
          ),
      },
      keyStore,
      now: () => clock.now,
    });
  };

  await pushInternal(
    "conv-b",
    "m1",
    { type: "text", text: "Quiet while user is in another chat" },
    "https://aliceandbot.com/chat?c=conv-a",
  );
  assertEquals(active.get("conv-b")?.silent, true);
  assertEquals(active.get("conv-b")?.renotify, false);
  assertEquals(active.get("conv-b")?.vibrate, undefined);

  clock.now += 2_000;
  await pushInternal("conv-b", "m2", {
    type: "text",
    text: "Now backgrounded so first real alert fires",
  });
  assertEquals(active.get("conv-b")?.silent, false);
  assertEquals(active.get("conv-b")?.renotify, true);
  assertEquals(active.get("conv-b")?.vibrate, [70]);

  clock.now += 10_000;
  await pushInternal("conv-react", "r1", {
    type: "reaction",
    reactTo: "m1",
    emoji: "👍",
  });
  assertEquals(active.get("conv-react")?.silent, true);
  assertEquals(active.get("conv-react")?.vibrate, undefined);

  clock.now += 1_000;
  await pushInternal("conv-react", "r2", {
    type: "text",
    text: "Real reply after silent reaction still alerts",
  });
  assertEquals(active.get("conv-react")?.silent, false);
  assertEquals(active.get("conv-react")?.vibrate, [70]);

  clock.now += 10_000;
  await pushInternal("conv-edit", "e1", {
    type: "edit",
    editOf: "old",
    text: "Standalone edit stays silent",
  });
  assertEquals(active.get("conv-edit")?.silent, true);
  assertEquals(active.get("conv-edit")?.vibrate, undefined);

  clock.now += 500;
  await pushInternal(
    "conv-b",
    "c1",
    { type: "call", callId: "call-1", action: "offer" },
    "https://aliceandbot.com/chat?c=conv-a",
  );
  assertEquals(active.get("conv-b")?.silent, false);
  assertEquals(active.get("conv-b")?.renotify, true);
  assertEquals(active.get("conv-b")?.vibrate, [250, 150, 250, 150, 250]);
});

Deno.test("cross-device dismiss and mark-read action post alice:mark-read to open chat windows", async () => {
  const { registration } = createFakeRegistration();
  const keyStore = createMemoryPushKeyStore();
  const posted: unknown[] = [];
  const clients = {
    matchAll: () =>
      Promise.resolve([
        {
          url: "https://aliceandbot.com/chat",
          focused: false,
          visibilityState: "hidden",
          postMessage: (msg: unknown) => {
            posted.push(msg);
          },
        },
        {
          url: "https://aliceandbot.com/docs",
          focused: true,
          visibilityState: "visible",
          postMessage: (msg: unknown) => {
            posted.push(msg);
          },
        },
      ]),
  };

  await handleServiceWorkerPush({
    data: { type: "dismiss", conversationId: "conv-sync", timestamp: 42_000 },
    registration,
    clients,
    keyStore,
    now: () => 50_000,
  });

  assertEquals(posted, [
    { type: "alice:mark-read", conversationId: "conv-sync", readAt: 42_000 },
  ]);

  posted.length = 0;
  await handleServiceWorkerNotificationClick({
    action: "mark-read",
    notification: {
      tag: "conv-sync",
      data: { conversationId: "conv-sync" },
      close: () => {},
    },
    registration,
    clients,
    keyStore,
    dismissRemoteFn: () => Promise.resolve({ success: true as const }),
  });

  assertEquals(posted.length, 1);
  const first = posted[0];
  assertEquals(
    typeof first === "object" && first !== null &&
      "type" in first && first.type === "alice:mark-read" &&
      "conversationId" in first && first.conversationId === "conv-sync",
    true,
  );
});

Deno.test("handleServiceWorkerPush respects configurable sound, vibrate, preview, global enabled, and per-conversation mute preferences", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);

  assertEquals(
    normalizeNotificationPreferences({
      sound: false,
      mutedConversations: ["c1", "c1", "", 42],
    }),
    {
      ...defaultNotificationPreferences,
      sound: false,
      mutedConversations: ["c1"],
    },
  );

  const { active, registration } = createFakeRegistration();
  const backgroundMessages: unknown[] = [];
  const clock = { now: 1_700_000_000_000 };

  const pushMsg = async (conversationId: string, id: string, text: string) => {
    const cipher = await makeEncryptedSignedMessage(
      symKey,
      bot.credentials,
      conversationId,
      { type: "text", text },
    );
    await handleServiceWorkerPush({
      data: {
        type: "message",
        messageId: id,
        conversationId,
        conversationTitle: "Bot",
        senderName: "Bot",
        senderPublicSignKey: bot.credentials.publicSignKey,
        conversationKey: aliceEncryptedConvKey,
        encryptedMessage: cipher,
        timestamp: clock.now,
      },
      registration,
      clients: {
        matchAll: () =>
          Promise.resolve([
            {
              focused: false,
              visibilityState: "hidden",
              url: "https://aliceandbot.com/chat",
              postMessage: (m: unknown) => {
                backgroundMessages.push(m);
              },
            },
          ]),
      },
      keyStore,
      now: () => clock.now,
    });
  };

  // Sound off => silent notification with no vibration pattern (spec-safe)
  await keyStore.setNotificationPreferences({
    ...defaultNotificationPreferences,
    sound: false,
    vibrate: true,
  });
  await pushMsg("conv-silent", "m1", "Quiet alert");
  assertEquals(active.get("conv-silent")?.silent, true);
  assertEquals(active.get("conv-silent")?.renotify, false);
  assertEquals(active.get("conv-silent")?.vibrate, undefined);
  assertEquals(active.get("conv-silent")?.body, "Quiet alert");

  // Sound on, vibrate off => native mobile notification sound without custom vibration
  clock.now += 10_000;
  await keyStore.setNotificationPreferences({
    ...defaultNotificationPreferences,
    sound: true,
    vibrate: false,
  });
  await pushMsg("conv-sound-only", "m2", "Hear mobile sound only");
  assertEquals(active.get("conv-sound-only")?.silent, false);
  assertEquals(active.get("conv-sound-only")?.renotify, true);
  assertEquals(active.get("conv-sound-only")?.vibrate, undefined);

  // Message previews off => hides decrypted text
  clock.now += 10_000;
  await keyStore.setNotificationPreferences({
    ...defaultNotificationPreferences,
    showPreview: false,
  });
  await pushMsg("conv-private", "m3", "Top secret OTP 123456");
  assertEquals(active.get("conv-private")?.body, "New message");

  // Muted conversation => suppresses notification while still caching ciphertext & notifying background window
  clock.now += 10_000;
  backgroundMessages.length = 0;
  await keyStore.setNotificationPreferences({
    ...defaultNotificationPreferences,
    mutedConversations: ["conv-muted"],
  });
  await pushMsg("conv-muted", "m4", "Noisy ticker update");
  assertEquals(active.has("conv-muted"), false);
  assertEquals(
    (await keyStore.getConversationMessages("conv-muted")).length,
    1,
  );
  assertEquals(backgroundMessages.length, 1);

  // Unmuted conversation still notifies with mobile sound + vibration
  clock.now += 10_000;
  await pushMsg("conv-loud", "m5", "Important DM");
  assertEquals(active.get("conv-loud")?.silent, false);
  assertEquals(active.get("conv-loud")?.vibrate, [70]);

  // Globally disabled => suppresses notification
  clock.now += 10_000;
  await keyStore.setNotificationPreferences({
    ...defaultNotificationPreferences,
    enabled: false,
  });
  await pushMsg("conv-off", "m6", "Should not show");
  assertEquals(active.has("conv-off"), false);
});

Deno.test("buildTestNotificationOptions maps sound and vibrate preferences to native OS notification options", () => {
  const withSoundAndVibrate = buildTestNotificationOptions({
    sound: true,
    vibrate: true,
  });
  assertEquals(withSoundAndVibrate.silent, false);
  assertEquals(withSoundAndVibrate.renotify, true);
  assertEquals(withSoundAndVibrate.vibrate, [70]);

  const soundOnly = buildTestNotificationOptions({
    sound: true,
    vibrate: false,
  });
  assertEquals(soundOnly.silent, false);
  assertEquals(soundOnly.renotify, true);
  assertEquals(soundOnly.vibrate, undefined);

  const silentMode = buildTestNotificationOptions({
    sound: false,
    vibrate: true,
  });
  assertEquals(silentMode.silent, true);
  assertEquals(silentMode.renotify, false);
  assertEquals(silentMode.vibrate, undefined);
});

Deno.test("handleServiceWorkerPush suppresses a delayed message push whose timestamp is already dismissed, while still showing newer messages", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);
  const { active, registration } = createFakeRegistration();
  const hiddenClients = {
    matchAll: () => Promise.resolve([]),
  };

  // Cross-device dismiss arrives FIRST (out-of-order push delivery)
  await handleServiceWorkerPush({
    data: {
      type: "dismiss",
      conversationId: "conv-ooo",
      timestamp: 20_000,
    },
    registration,
    clients: hiddenClients,
    keyStore,
    now: () => 20_100,
  });

  // Delayed message push from BEFORE the dismiss arrives second
  const staleCipher = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-ooo",
    { type: "text", text: "Stale message already read on desktop" },
  );
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m-stale",
      conversationId: "conv-ooo",
      senderName: "Bot",
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: staleCipher,
      timestamp: 19_500,
    },
    registration,
    clients: hiddenClients,
    keyStore,
    now: () => 20_200,
  });
  assertEquals(active.has("conv-ooo"), false);

  // Newer message after the dismiss timestamp still notifies
  const freshCipher = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-ooo",
    { type: "text", text: "Newer message after dismiss" },
  );
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m-fresh",
      conversationId: "conv-ooo",
      senderName: "Bot",
      conversationKey: aliceEncryptedConvKey,
      encryptedMessage: freshCipher,
      timestamp: 21_000,
    },
    registration,
    clients: hiddenClients,
    keyStore,
    now: () => 21_100,
  });
  assertEquals(active.has("conv-ooo"), true);
  assertEquals(active.get("conv-ooo")?.body, "Newer message after dismiss");
});

Deno.test("handleServiceWorkerPush suppresses notification if user focuses the active thread while push decryption is in flight", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const symKey = await generateSymmetricKey();
  const aliceEncryptedConvKey = await encryptAsymmetric(
    alice.publicEncryptKey,
    symKey,
  );
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials(alice.credentials);
  const { active, registration } = createFakeRegistration();
  const state = { focused: false };
  const clients = {
    matchAll: () =>
      Promise.resolve(
        state.focused
          ? [{
            url: "https://aliceandbot.com/chat?c=conv-race",
            focused: true,
            visibilityState: "visible",
          }]
          : [],
      ),
  };

  const cipher = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-race",
    { type: "text", text: "Arrived right as desktop opened thread" },
  );

  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m-race",
      conversationId: "conv-race",
      senderName: "Bot",
      conversationKey: aliceEncryptedConvKey,
      timestamp: 30_000,
    },
    registration,
    clients,
    keyStore,
    fetchLatestCiphertext: () => {
      state.focused = true;
      return Promise.resolve(cipher);
    },
    now: () => 30_100,
  });

  assertEquals(active.has("conv-race"), false);
});

Deno.test("handleServiceWorkerPush decrypts PQ-wrapped conversationKey", async () => {
  const [alice, bot] = await Promise.all([
    makeTestParticipant(),
    makeTestParticipant(),
  ]);
  const alicePq = generatePqKeyPair();
  const symKey = await generateSymmetricKey();
  const pqConvKey = await encryptPq(alicePq.publicKey, symKey);
  const keyStore = createMemoryPushKeyStore();
  await keyStore.setCredentials({
    ...alice.credentials,
    privatePqEncryptKey: alicePq.privateKey,
  });

  const cipher = await makeEncryptedSignedMessage(
    symKey,
    bot.credentials,
    "conv-pq-push",
    { type: "text", text: "Quantum-safe push preview" },
  );
  const { active, registration } = createFakeRegistration();
  await handleServiceWorkerPush({
    data: {
      type: "message",
      messageId: "m-pq-push",
      conversationId: "conv-pq-push",
      senderName: "Bot",
      senderPublicSignKey: bot.credentials.publicSignKey,
      conversationKey: pqConvKey,
      encryptedMessage: cipher,
      timestamp: 40_000,
    },
    registration,
    clients: { matchAll: () => Promise.resolve([]) },
    keyStore,
    now: () => 40_100,
  });

  assertEquals(active.get("conv-pq-push")?.body, "Quantum-safe push preview");
  assertEquals(await keyStore.getConversationKey("conv-pq-push"), symKey);
});

const withFakeOffscreenAvatarGlobals = async <T>(
  {
    createImageBitmapImpl,
    pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  }: {
    createImageBitmapImpl: (
      blob: Blob,
    ) => Promise<{ width: number; height: number; close: () => void }>;
    pngBytes?: Uint8Array<ArrayBuffer>;
  },
  fn: () => Promise<T>,
): Promise<T> => {
  const prevCanvas = Reflect.get(globalThis, "OffscreenCanvas");
  const prevBitmap = Reflect.get(globalThis, "createImageBitmap");
  const fakeOffscreenCanvas = function () {
    return {
      getContext: () => ({
        beginPath: () => {},
        arc: () => {},
        closePath: () => {},
        clip: () => {},
        fill: () => {},
        fillText: () => {},
        drawImage: () => {},
      }),
      convertToBlob: () =>
        Promise.resolve(new Blob([pngBytes], { type: "image/png" })),
    };
  };
  Reflect.set(globalThis, "OffscreenCanvas", fakeOffscreenCanvas);
  Reflect.set(globalThis, "createImageBitmap", createImageBitmapImpl);
  try {
    return await fn();
  } finally {
    if (prevCanvas === undefined) {
      Reflect.deleteProperty(globalThis, "OffscreenCanvas");
    } else {
      Reflect.set(globalThis, "OffscreenCanvas", prevCanvas);
    }
    if (prevBitmap === undefined) {
      Reflect.deleteProperty(globalThis, "createImageBitmap");
    } else {
      Reflect.set(globalThis, "createImageBitmap", prevBitmap);
    }
  }
};

Deno.test("resolveSenderAvatarIcon preserves remote avatar URL on CORS error, SVG decode failure, or missing OffscreenCanvas, while falling back to initials on broken/unsafe URLs", async () => {
  const gcsAvatar =
    "https://storage.googleapis.com/prompt2bot-chat-images/bob-avatar/78ae4437d9b0161449ff36bf2a95e666ebe5f758b37c00a9a8e8f8078ee2e6a1.png";
  const svgAvatar = "https://find-scene.com/favicon.svg";
  const brokenAvatar = "https://cdn.example.com/missing.png";
  const htmlAvatar = "https://cdn.example.com/soft-404.png";
  const corsRasterAvatar = "https://cdn.example.com/avatar.png";

  // Without OffscreenCanvas (e.g. runtimes without offscreen canvas), safe remote avatar URL must still be used
  assertEquals(
    await resolveSenderAvatarIcon({
      senderAvatar: gcsAvatar,
      senderPublicSignKey: "pk-bob",
      label: "Bob",
      fetchFn: () => Promise.reject(new TypeError("CORS blocked")),
    }),
    gcsAvatar,
  );

  await withFakeOffscreenAvatarGlobals(
    {
      createImageBitmapImpl: (blob) =>
        blob.type === "image/svg+xml"
          ? Promise.reject(new DOMException("Cannot decode SVG"))
          : Promise.resolve({ width: 256, height: 256, close: () => {} }),
    },
    async () => {
      // CORS-blocked remote avatar (like GCS without Access-Control-Allow-Origin) must fall back to raw URL
      assertEquals(
        await resolveSenderAvatarIcon({
          senderAvatar: gcsAvatar,
          senderPublicSignKey: "pk-bob",
          label: "Bob",
          fetchFn: () => Promise.reject(new TypeError("Failed to fetch")),
        }),
        gcsAvatar,
      );

      // SVG avatar where createImageBitmap fails must fall back to raw URL so browser decodes SVG natively
      assertEquals(
        await resolveSenderAvatarIcon({
          senderAvatar: svgAvatar,
          senderPublicSignKey: "pk-fs",
          label: "find-scene.com",
          fetchFn: () =>
            Promise.resolve(
              new Response("<svg xmlns='http://www.w3.org/2000/svg'/>", {
                status: 200,
                headers: { "content-type": "image/svg+xml" },
              }),
            ),
        }),
        svgAvatar,
      );

      // CORS-enabled raster image gets circularly cropped into a PNG data URL
      assertStringIncludes(
        await resolveSenderAvatarIcon({
          senderAvatar: corsRasterAvatar,
          senderPublicSignKey: "pk-cors",
          label: "Alice",
          fetchFn: () =>
            Promise.resolve(
              new Response(new Uint8Array([1, 2, 3]), {
                status: 200,
                headers: { "content-type": "image/png" },
              }),
            ),
        }),
        "data:image/png;base64,",
      );

      // Confirmed HTTP 404 falls back to initials avatar instead of broken URL
      assertStringIncludes(
        await resolveSenderAvatarIcon({
          senderAvatar: brokenAvatar,
          senderPublicSignKey: "pk-broken",
          label: "Broken Bot",
          fetchFn: () => Promise.resolve(new Response("nope", { status: 404 })),
        }),
        "data:image/png;base64,",
      );

      // Non-image content type (soft 404 HTML page) falls back to initials avatar
      assertStringIncludes(
        await resolveSenderAvatarIcon({
          senderAvatar: htmlAvatar,
          senderPublicSignKey: "pk-html",
          label: "Html Bot",
          fetchFn: () =>
            Promise.resolve(
              new Response("<html>not found</html>", {
                status: 200,
                headers: { "content-type": "text/html; charset=utf-8" },
              }),
            ),
        }),
        "data:image/png;base64,",
      );

      // Unsafe http:// or private IP URL never passes through raw
      assertStringIncludes(
        await resolveSenderAvatarIcon({
          senderAvatar: "http://127.0.0.1/avatar.png",
          senderPublicSignKey: "pk-unsafe",
          label: "Unsafe",
          fetchFn: () => Promise.reject(new TypeError("should not fetch")),
        }),
        "data:image/png;base64,",
      );
    },
  );
});
