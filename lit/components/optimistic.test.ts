import { assertEquals } from "@std/assert";
import type { Attachment } from "../../protocol/src/clientApi.ts";
import {
  applyOptimisticEdits,
  applyOptimisticReactions,
  createLocalAttachment,
  enqueueOptimisticEdit,
  enqueueOptimisticReaction,
  pruneOptimisticEdits,
  pruneOptimisticReactions,
  rollbackOptimisticEdit,
  rollbackOptimisticReaction,
  settleOptimisticEdit,
  settleOptimisticReaction,
} from "./optimistic.ts";
import type { AbstracChatMessage } from "./types.ts";
import {
  createPendingOptimisticMessage,
  mergeOptimisticMessages,
  pruneOptimisticMessages,
} from "./utils.ts";

const baseMessage = (
  overrides: Partial<AbstracChatMessage> = {},
): AbstracChatMessage => ({
  id: "m1",
  authorId: "bot",
  authorName: "Bot",
  text: "Hello world",
  timestamp: 1000,
  ...overrides,
});

Deno.test("optimistic reactions appear immediately on add and disappear on remove while keeping other users' reactions", () => {
  const serverMessages = [
    baseMessage({
      reactions: [{ emoji: "👍", authorId: "bot", authorName: "Bot" }],
    }),
  ];
  const afterAdd = enqueueOptimisticReaction([], {
    id: "r1",
    messageId: "m1",
    emoji: "👍",
    remove: false,
  });

  const renderedAdd = applyOptimisticReactions(
    serverMessages,
    afterAdd,
    "me",
    "Uri",
  );
  assertEquals(renderedAdd[0].reactions, [
    { emoji: "👍", authorId: "bot", authorName: "Bot" },
    { emoji: "👍", authorId: "me", authorName: "Uri" },
  ]);

  const afterRemove = enqueueOptimisticReaction(afterAdd, {
    id: "r2",
    messageId: "m1",
    emoji: "👍",
    remove: true,
  });
  const renderedRemove = applyOptimisticReactions(
    serverMessages,
    afterRemove,
    "me",
    "Uri",
  );
  assertEquals(renderedRemove[0].reactions, [
    { emoji: "👍", authorId: "bot", authorName: "Bot" },
  ]);
});

Deno.test("optimistic reaction survives unrelated server updates and prunes only once settled and matched on server", () => {
  const initialServer = [baseMessage()];
  const pending1 = enqueueOptimisticReaction([], {
    id: "r1",
    messageId: "m1",
    emoji: "👍",
    remove: false,
  });

  // Unrelated server message arrives before reaction HTTP settles
  const withOtherMsg = [
    ...initialServer,
    baseMessage({ id: "m2", text: "second", timestamp: 2000 }),
  ];
  assertEquals(
    pruneOptimisticReactions(withOtherMsg, pending1, "me"),
    pending1,
  );

  // WS arrives BEFORE HTTP settles: must not duplicate and must stay until settled
  const serverWithThumb = [
    baseMessage({
      reactions: [{ emoji: "👍", authorId: "me", authorName: "Uri" }],
    }),
  ];
  const stillInFlight = pruneOptimisticReactions(
    serverWithThumb,
    pending1,
    "me",
  );
  assertEquals(stillInFlight.length, 1);
  assertEquals(
    applyOptimisticReactions(serverWithThumb, stillInFlight, "me", "Uri")[0]
      .reactions?.length,
    1,
  );

  // Once HTTP settles and server matches, pending reaction prunes cleanly
  const settled = settleOptimisticReaction(stillInFlight, "m1", "👍");
  assertEquals(pruneOptimisticReactions(serverWithThumb, settled, "me"), []);
});

Deno.test("rapid add-then-remove reaction suppresses stale WS add until both requests settle", () => {
  const emptyServer = [baseMessage()];
  const afterAdd = enqueueOptimisticReaction([], {
    id: "r1",
    messageId: "m1",
    emoji: "👍",
    remove: false,
  });
  const afterRemove = enqueueOptimisticReaction(afterAdd, {
    id: "r2",
    messageId: "m1",
    emoji: "👍",
    remove: true,
  });
  assertEquals(afterRemove[0].inFlight, 2);

  // First HTTP (add) resolves while remove is still in flight; server doesn't have thumb yet
  const afterFirstSettle = settleOptimisticReaction(afterRemove, "m1", "👍");
  assertEquals(afterFirstSettle[0].inFlight, 1);
  assertEquals(
    pruneOptimisticReactions(emptyServer, afterFirstSettle, "me").length,
    1,
  );

  // First WS (add) arrives: UI must STILL hide thumb because desired state is remove: true
  const serverWithAdd = [
    baseMessage({
      reactions: [{ emoji: "👍", authorId: "me", authorName: "Uri" }],
    }),
  ];
  assertEquals(
    applyOptimisticReactions(serverWithAdd, afterFirstSettle, "me", "Uri")[0]
      .reactions ?? [],
    [],
  );

  // Second HTTP (remove) resolves; server still temporarily shows add until remove WS arrives
  const afterSecondSettle = settleOptimisticReaction(
    afterFirstSettle,
    "m1",
    "👍",
  );
  assertEquals(
    pruneOptimisticReactions(serverWithAdd, afterSecondSettle, "me").length,
    1,
  );

  // Second WS (remove) arrives: server matches remove: true and inFlight === 0 -> pruned!
  assertEquals(
    pruneOptimisticReactions(emptyServer, afterSecondSettle, "me"),
    [],
  );
});

Deno.test("rollbackOptimisticReaction reverts failed request without clobbering a newer toggle", () => {
  const afterAdd = enqueueOptimisticReaction([], {
    id: "r1",
    messageId: "m1",
    emoji: "👍",
    remove: false,
  });
  assertEquals(rollbackOptimisticReaction(afterAdd, "r1"), []);

  const afterSecond = enqueueOptimisticReaction(afterAdd, {
    id: "r2",
    messageId: "m1",
    emoji: "👍",
    remove: true,
  });
  // First request fails after second toggle was already queued
  const afterFirstFail = rollbackOptimisticReaction(afterSecond, "r1");
  assertEquals(afterFirstFail.length, 1);
  assertEquals(afterFirstFail[0].id, "r2");
  assertEquals(afterFirstFail[0].inFlight, 1);
});

Deno.test("optimistic edits update text and editHistory immediately and reconcile cleanly", () => {
  const serverMessages = [
    baseMessage({ id: "m1", authorId: "me", text: "helo" }),
  ];
  const pending = enqueueOptimisticEdit([], {
    id: "e1",
    messageId: "m1",
    text: "hello",
    timestamp: 2000,
    previousText: "helo",
    previousEditCount: 0,
  });

  const rendered = applyOptimisticEdits(serverMessages, pending);
  assertEquals(rendered[0].text, "hello");
  assertEquals(rendered[0].editHistory, [{
    text: "helo",
    timestamp: 1000,
    attachments: undefined,
  }]);

  // Still pending while inFlight even if server updates early
  const serverEdited = [
    baseMessage({
      id: "m1",
      authorId: "me",
      text: "hello",
      editHistory: [{ text: "helo", timestamp: 1000 }],
    }),
  ];
  assertEquals(pruneOptimisticEdits(serverEdited, pending).length, 1);

  // Once settled and server matches, prunes cleanly
  const settled = settleOptimisticEdit(pending, "m1");
  assertEquals(pruneOptimisticEdits(serverEdited, settled), []);
});

Deno.test("rapid double edit keeps latest edit and rollback reverts failed edit without clobbering newer edit", () => {
  const serverMessages = [
    baseMessage({ id: "m1", authorId: "me", text: "v1" }),
  ];
  const edit1 = enqueueOptimisticEdit([], {
    id: "e1",
    messageId: "m1",
    text: "v2",
    timestamp: 2000,
    previousText: "v1",
    previousEditCount: 0,
  });
  const edit2 = enqueueOptimisticEdit(edit1, {
    id: "e2",
    messageId: "m1",
    text: "v3",
    timestamp: 3000,
    previousText: "v2",
    previousEditCount: 1,
  });

  // Server delivers v2 while v3 is still in flight -> UI keeps showing v3
  const serverV2 = [
    baseMessage({
      id: "m1",
      authorId: "me",
      text: "v2",
      editHistory: [{ text: "v1", timestamp: 1000 }],
    }),
  ];
  const afterFirstFail = rollbackOptimisticEdit(edit2, "e1");
  assertEquals(afterFirstFail.length, 1);
  assertEquals(afterFirstFail[0].id, "e2");
  assertEquals(applyOptimisticEdits(serverV2, afterFirstFail)[0].text, "v3");

  // If latest edit fails, reverts completely
  assertEquals(rollbackOptimisticEdit(afterFirstFail, "e2"), []);
  assertEquals(
    applyOptimisticEdits(serverMessages, rollbackOptimisticEdit(edit1, "e1"))[0]
      .text,
    "v1",
  );
});

Deno.test("optimistic messages preserve replyTo quotes, location attachments, and file attachments and prune when server delivers matching message", () => {
  const replyQuote = {
    id: "m0",
    authorId: "bot",
    authorName: "Bot",
    text: "Original",
  };
  const pendingReply = createPendingOptimisticMessage({
    id: "opt-reply",
    userId: "me",
    text: "Replying!",
    replyTo: replyQuote,
    messages: [],
    streams: [],
    optimistic: [],
    now: 2000,
  });
  assertEquals(pendingReply.msg.replyTo, replyQuote);

  const locAttachment: Attachment = {
    type: "location",
    latitude: 32.0853,
    longitude: 34.7818,
    label: "Tel Aviv",
  };
  const pendingLoc = createPendingOptimisticMessage({
    id: "opt-loc",
    userId: "me",
    text: "",
    attachments: [locAttachment],
    messages: [],
    streams: [],
    optimistic: [],
    now: 2000,
  });
  assertEquals(pendingLoc.msg.attachments, [locAttachment]);

  // Different location does NOT prune pendingLoc
  const wrongLocServer = [
    baseMessage({
      id: "real-wrong",
      authorId: "me",
      text: "",
      timestamp: 2100,
      attachments: [{ type: "location", latitude: 10, longitude: 20 }],
    }),
  ];
  assertEquals(
    pruneOptimisticMessages(wrongLocServer, [pendingLoc], "me"),
    [pendingLoc],
  );

  // Matching location prunes pendingLoc
  const rightLocServer = [
    baseMessage({
      id: "real-loc",
      authorId: "me",
      text: "",
      timestamp: 2100,
      attachments: [locAttachment],
    }),
  ];
  assertEquals(pruneOptimisticMessages(rightLocServer, [pendingLoc], "me"), []);

  // Attachment message with caption prunes only when attachment matches too
  const imgFile = new File(["pixels"], "photo.png", { type: "image/png" });
  const localAtt = createLocalAttachment(imgFile);
  assertEquals(localAtt.type, "image");
  assertEquals(localAtt.name, "photo.png");

  const pendingImg = createPendingOptimisticMessage({
    id: "opt-img",
    userId: "me",
    text: "Look!",
    attachments: [localAtt],
    messages: [],
    streams: [],
    optimistic: [],
    now: 3000,
  });
  // Text-only message with same caption does NOT prune image message
  assertEquals(
    pruneOptimisticMessages(
      [baseMessage({
        id: "t1",
        authorId: "me",
        text: "Look!",
        timestamp: 3100,
      })],
      [pendingImg],
      "me",
    ),
    [pendingImg],
  );
  // Real server image message prunes it
  const deliveredImg = [
    baseMessage({
      id: "real-img",
      authorId: "me",
      text: "Look!",
      timestamp: 3100,
      attachments: [{
        type: "image",
        url: "https://storage.googleapis.com/alice-and-bot-attachments/x.bin",
        name: "photo.png",
        size: imgFile.size,
        mimeType: "image/png",
      }],
    }),
  ];
  assertEquals(
    mergeOptimisticMessages(deliveredImg, [pendingImg], "me").map((m) => m.id),
    ["real-img"],
  );
});
