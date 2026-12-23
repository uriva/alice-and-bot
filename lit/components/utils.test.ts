import { assertEquals, assertMatch } from "@std/assert";
import {
  buildTimeline,
  canConvertTextToTxtFile,
  captionFitsWithAttachments,
  collectIdentityKeys,
  computeIncomingScrollTarget,
  computeTextareaResize,
  createPendingOptimisticMessage,
  createTxtFileFromText,
  downloadMedia,
  estimateSerializedLength,
  extractInlineIdentityDetails,
  filterParticipants,
  findCompletedSpinners,
  findFirstAppendedIncomingId,
  findNewIncomingMessages,
  formatFullTimestamp,
  getActiveSpinnerIds,
  getAutocompleteState,
  insertMention,
  isNearBottom,
  isProgrammaticScrollEvent,
  isStale,
  maxTextareaHeight,
  mediaFileName,
  mergeIdentityDetails,
  mergeOptimisticMessages,
  messageMetadataOverhead,
  minTextareaHeight,
  nextOptimisticTimestamp,
  nextTextAttachmentName,
  nextVisibleText,
  preprocessText,
  pruneOptimisticMessages,
  resolveConversationDisplayName,
  resolveOversizedTextOffer,
  sendingStatusText,
  shareMedia,
  shouldShowScrollDownButton,
  truncateTextToFit,
} from "./utils.ts";

Deno.test("preprocessText converts multiline html code blocks to fenced markdown", () => {
  const input = [
    "before",
    "<code>",
    'const url = "https://example.invalid/screener";<br>',
    "const token = xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx;<br>",
    "</code>",
    "after",
  ].join("\n");

  const result = preprocessText(input);

  assertMatch(
    result,
    /```[\s\S]*const url = "https:\/\/example\.invalid\/screener";[\s\S]*const token = x+/,
  );
});

Deno.test("buildTimeline excludes active empty streams to avoid empty chat bubbles", () => {
  const result = buildTimeline([], [], [], [{
    authorName: "Bot",
    text: "",
    elementId: "empty-stream",
    timestamp: 1,
    active: true,
  }]);

  assertEquals(result, []);
});

Deno.test("formatFullTimestamp returns human-readable date and time", () => {
  assertMatch(
    formatFullTimestamp(Date.UTC(2026, 0, 2, 3, 4)),
    /2026|Jan|2|3|4/,
  );
});

Deno.test("getAutocompleteState triggers correctly", () => {
  assertEquals(getAutocompleteState("hello @jo", 9), {
    triggerIndex: 6,
    filter: "jo",
  });
  assertEquals(getAutocompleteState("@", 1), { triggerIndex: 0, filter: "" });
  assertEquals(getAutocompleteState("hello @john doe", 15), null);
  assertEquals(getAutocompleteState("foo@bar.com", 11), null);
});

Deno.test("filterParticipants filters correctly", () => {
  const participants = [
    { publicSignKey: "pk1", name: "Alice", avatar: "" },
    { publicSignKey: "pk2", name: "Bob", avatar: "" },
  ];
  assertEquals(filterParticipants(participants, "al"), [
    { publicSignKey: "pk1", name: "Alice", avatar: "" },
  ]);
  assertEquals(filterParticipants(participants, "pk2"), [
    { publicSignKey: "pk2", name: "Bob", avatar: "" },
  ]);
});

Deno.test("insertMention inserts name with trailing space", () => {
  assertEquals(insertMention("hello @jo", 6, 9, "John"), {
    newText: "hello @John ",
    newCursorIndex: 12,
  });
});

Deno.test("computeTextareaResize lets a long wrapped single line scroll instead of clipping", () => {
  const result = computeTextareaResize(284);
  assertEquals(result.overflow, "auto");
  assertEquals(result.height, maxTextareaHeight);
});

Deno.test("computeTextareaResize keeps short input at min height with no scrollbar", () => {
  assertEquals(computeTextareaResize(30), {
    height: minTextareaHeight,
    overflow: "hidden",
  });
});

Deno.test("computeTextareaResize grows with content until the cap", () => {
  assertEquals(computeTextareaResize(120), {
    height: 120,
    overflow: "hidden",
  });
});

Deno.test("isStale returns true for timestamps older than 1 hour", () => {
  const oneHourAndAMinuteAgo = Date.now() - (60 * 60 * 1000 + 60_000);
  assertEquals(isStale(oneHourAndAMinuteAgo), true);
});

Deno.test("isStale returns false for timestamps newer than 1 hour", () => {
  const fiftyNineMinutesAgo = Date.now() - (59 * 60 * 1000);
  assertEquals(isStale(fiftyNineMinutesAgo), false);
});

Deno.test("isNearBottom returns false once user scrolls up past the near-bottom threshold", () => {
  assertEquals(isNearBottom(1000, 500, 500), true);
  assertEquals(isNearBottom(1000, 470, 500), true);
  assertEquals(isNearBottom(1000, 440, 500), false);
});

Deno.test("isProgrammaticScrollEvent recognizes programmatic scroll echoes within 1px and rejects user scrolling", () => {
  assertEquals(isProgrammaticScrollEvent(508, null), false);
  assertEquals(isProgrammaticScrollEvent(508, 508), true);
  assertEquals(isProgrammaticScrollEvent(508.5, 508), true);
  assertEquals(isProgrammaticScrollEvent(460, 508), false);
});

Deno.test("shouldShowScrollDownButton returns true if user has scrolled up a bunch (more than 400px from bottom)", () => {
  assertEquals(shouldShowScrollDownButton(1000, 500, 50), true); // 1000 - 500 - 50 = 450 > 400
  assertEquals(shouldShowScrollDownButton(1000, 599, 1), false); // 1000 - 599 - 1 = 400 not > 400 (false)
  assertEquals(shouldShowScrollDownButton(1000, 600, 50), false); // 1000 - 600 - 50 = 350 <= 400
});

Deno.test("computeIncomingScrollTarget scrolls to bottom for normal messages and anchors at top for tall messages", () => {
  assertEquals(
    computeIncomingScrollTarget({
      scrollHeight: 1800,
      clientHeight: 700,
      currentScrollTop: 1000,
      incomingMessageTop: 1700,
    }),
    { scrollTop: 1100, atBottom: true },
  );
  assertEquals(
    computeIncomingScrollTarget({
      scrollHeight: 3200,
      clientHeight: 700,
      currentScrollTop: 1000,
      incomingMessageTop: 1700,
    }),
    { scrollTop: 1628, atBottom: false },
  );
  assertEquals(
    computeIncomingScrollTarget({
      scrollHeight: 1700,
      clientHeight: 700,
      currentScrollTop: 0,
      incomingMessageTop: 200,
    }),
    { scrollTop: 0, atBottom: false },
  );
});

Deno.test("findFirstAppendedIncomingId finds only newly appended messages from other participants", () => {
  const mk = (id: string, authorId: string, timestamp: number) => ({
    id,
    authorId,
    authorName: authorId,
    timestamp,
    text: id,
  });
  const base = [mk("m1", "me", 100), mk("m2", "bot", 200)];
  assertEquals(
    findFirstAppendedIncomingId({
      messages: [...base, mk("m3", "bot", 300), mk("m4", "bot", 400)],
      prevLastMessageId: "m2",
      userId: "me",
      skip: false,
    }),
    "m3",
  );
  assertEquals(
    findFirstAppendedIncomingId({
      messages: [...base, mk("m3", "me", 300)],
      prevLastMessageId: "m2",
      userId: "me",
      skip: false,
    }),
    null,
  );
  assertEquals(
    findFirstAppendedIncomingId({
      messages: [mk("m0", "bot", 50), ...base],
      prevLastMessageId: "m2",
      userId: "me",
      skip: false,
    }),
    null,
  );
  assertEquals(
    findFirstAppendedIncomingId({
      messages: [...base, mk("m3", "bot", 300)],
      prevLastMessageId: "m2",
      userId: "me",
      skip: true,
    }),
    null,
  );
});

Deno.test("preprocessText converts initial asterisks to standard list bullets and ignores code blocks", () => {
  const result = preprocessText("*item 1\n```\n* inside code\n```\n*item 2");
  assertEquals(result, "* item 1\n```\n* inside code\n```\n* item 2");
});

Deno.test("sendingStatusText returns correct message based on sending type", () => {
  assertEquals(sendingStatusText("audio"), "Sending audio...");
  assertEquals(sendingStatusText("image"), "Uploading image...");
  assertEquals(sendingStatusText("file"), "Sending file...");
  assertEquals(sendingStatusText(null), "Sending audio...");
  assertEquals(sendingStatusText(undefined), "Sending audio...");
});

Deno.test("nextVisibleText jumps HTML opening tag atomically", () => {
  assertEquals(
    nextVisibleText('Hello <a href="https://example.com">world</a>', "Hello "),
    'Hello <a href="https://example.com">',
  );
});

Deno.test("nextVisibleText jumps HTML closing tag atomically", () => {
  assertEquals(
    nextVisibleText(
      'Hello <a href="https://example.com">world</a>!',
      'Hello <a href="https://example.com">world',
    ),
    'Hello <a href="https://example.com">world</a>',
  );
});

Deno.test("preprocessText converts unclosed anchor tags at end of stream into markdown links", () => {
  assertEquals(
    preprocessText('Visit <a href="https://example.com">Google'),
    "Visit [Google](https://example.com)",
  );
});

Deno.test("preprocessText strips incomplete trailing HTML tags to avoid rendering partial html", () => {
  assertEquals(preprocessText('Visit <a href="https://example.c'), "Visit ");
  assertEquals(preprocessText("Visit <a"), "Visit ");
});

Deno.test("preprocessText converts unicode bullets to standard list bullets", () => {
  const result = preprocessText("• כתובת: לוינסקי 81\n• טלפון: 03-6996544");
  assertEquals(result, "* כתובת: לוינסקי 81\n* טלפון: 03-6996544");
});

Deno.test("collectIdentityKeys includes chat list participants when chat switching is enabled", () => {
  const conversations = [
    {
      id: "c1",
      title: "Chat 1",
      participants: [{ publicSignKey: "pk-bot1" }, { publicSignKey: "pk-me" }],
    },
    {
      id: "c2",
      title: "Chat 2",
      participants: [{ publicSignKey: "pk-bot2" }, { publicSignKey: "pk-me" }],
    },
  ];
  const messages = [
    {
      id: "m1",
      type: "text" as const,
      text: "hi",
      timestamp: 100,
      publicSignKey: "pk-bot1",
    },
  ];
  const participants = [{ publicSignKey: "pk-bot1" }];
  const ephemeralStreams = [{
    elementId: "e1",
    text: "typing",
    authorId: "pk-bot3",
    active: true,
    updatedAt: 100,
  }];

  const keysSwitching = collectIdentityKeys({
    messages,
    participants,
    ephemeralStreams,
    conversations,
    enableChatSwitching: true,
  });

  assertEquals(
    keysSwitching.sort(),
    ["pk-bot1", "pk-bot2", "pk-bot3", "pk-me"].sort(),
  );

  const keysSingle = collectIdentityKeys({
    messages,
    participants,
    ephemeralStreams,
    conversations,
    enableChatSwitching: false,
  });

  assertEquals(keysSingle.sort(), ["pk-bot1", "pk-bot3"].sort());
});

Deno.test("mergeIdentityDetails preserves already cached identities across conversation changes", () => {
  const initial = {
    "pk-bot1": { name: "Bot One", avatar: "https://example.com/bot1.png" },
  };
  const incoming = {
    "pk-bot2": { name: "Bot Two", avatar: "https://example.com/bot2.png" },
  };

  const merged = mergeIdentityDetails(initial, incoming);

  assertEquals(merged["pk-bot1"], {
    name: "Bot One",
    avatar: "https://example.com/bot1.png",
  });
  assertEquals(merged["pk-bot2"], {
    name: "Bot Two",
    avatar: "https://example.com/bot2.png",
  });
});

Deno.test("resolveConversationDisplayName uses identityDetails when nameCache is empty", () => {
  const conv = {
    id: "c1",
    title: "",
    participants: [{ publicSignKey: "pk-bot1" }, { publicSignKey: "pk-me" }],
  };
  const nameCache = new Map<string, string | null>();
  const identityDetails = {
    "pk-bot1": { name: "Bot One", avatar: "https://example.com/bot1.png" },
  };

  const name = resolveConversationDisplayName(
    conv,
    "pk-me",
    nameCache,
    identityDetails,
  );
  assertEquals(name, "Bot One");
});

Deno.test("resolveConversationDisplayName uses custom 1:1 conversation title when renamed and falls back to participant name for default Chat title", () => {
  const renamedConv = {
    id: "c1",
    title: "Q4 Roadmap",
    participants: [{ publicSignKey: "pk-bot1" }, { publicSignKey: "pk-me" }],
  };
  const defaultConv = {
    id: "c2",
    title: "Chat",
    participants: [{ publicSignKey: "pk-bot1" }, { publicSignKey: "pk-me" }],
  };
  const nameCache = new Map<string, string | null>([[
    "pk-bot1",
    "Bot Name",
  ]]);
  assertEquals(
    resolveConversationDisplayName(renamedConv, "pk-me", nameCache),
    "Q4 Roadmap",
  );
  assertEquals(
    resolveConversationDisplayName(defaultConv, "pk-me", nameCache),
    "Bot Name",
  );
});

Deno.test("resolveConversationDisplayName preserves group conversation title", () => {
  const conv = {
    id: "c1",
    title: "Project Alpha",
    participants: [
      { publicSignKey: "pk-1" },
      { publicSignKey: "pk-2" },
      { publicSignKey: "pk-me" },
    ],
  };
  const nameCache = new Map<string, string | null>([["pk-1", "User One"]]);
  const name = resolveConversationDisplayName(
    conv,
    "pk-me",
    nameCache,
  );
  assertEquals(name, "Project Alpha");
});

Deno.test("mediaFileName extracts file name from URL or uses default", () => {
  assertEquals(
    mediaFileName("https://example.com/videos/demo.mp4?autoplay=1"),
    "demo.mp4",
  );
  assertEquals(
    mediaFileName("https://example.com/clip.webm#t=10"),
    "clip.webm",
  );
  assertEquals(
    mediaFileName("blob:https://chat.aliceandbot.com/uuid-123"),
    "video.mp4",
  );
  assertEquals(
    mediaFileName(
      "blob:https://chat.aliceandbot.com/uuid-123",
      "attachment.mp4",
    ),
    "attachment.mp4",
  );
});

Deno.test("downloadMedia safely exits in non-browser environment without throwing", async () => {
  await downloadMedia({
    src: "https://example.com/video.mp4",
    name: "video.mp4",
  });
});

Deno.test("downloadMedia stops click event propagation to prevent router pushState interception", async () => {
  let bubbled = false;
  const originalDoc = globalThis.document;
  try {
    const listeners: Record<string, ((e: Event) => void)[]> = {};
    const mockA = {
      href: "",
      download: "",
      target: "",
      rel: "",
      addEventListener: (type: string, fn: (e: Event) => void) => {
        listeners[type] = [...(listeners[type] || []), fn];
      },
      click: () => {
        let stopped = false;
        const event = {
          stopPropagation: () => {
            stopped = true;
          },
        } as unknown as Event;
        (listeners["click"] || []).forEach((fn) => fn(event));
        if (!stopped) bubbled = true;
      },
    };
    (globalThis as unknown as { document: unknown }).document = {
      createElement: () => mockA,
      body: {
        appendChild: () => {},
        removeChild: () => {},
      },
    };
    await downloadMedia({
      src: "blob:https://example.com/uuid",
      name: "video.mp4",
    });
    assertEquals(bubbled, false);
  } finally {
    (globalThis as unknown as { document: unknown }).document = originalDoc;
  }
});

Deno.test("shareMedia safely falls back to downloadMedia in non-browser environment", async () => {
  await shareMedia({
    src: "https://example.com/video.mp4",
    name: "video.mp4",
  });
});

Deno.test("shareMedia prefers sharing file if navigator.canShare supports files", async () => {
  let sharedPayload: unknown = null;
  const originalFetch = globalThis.fetch;
  const originalShare = (navigator as unknown as { share?: unknown }).share;
  const originalCanShare =
    (navigator as unknown as { canShare?: unknown }).canShare;
  try {
    (globalThis as unknown as { fetch: unknown }).fetch = () =>
      Promise.resolve(
        new Response(new Blob(["video-data"], { type: "video/mp4" })),
      );
    Object.defineProperty(navigator, "share", {
      value: (payload: unknown) => {
        sharedPayload = payload;
        return Promise.resolve();
      },
      configurable: true,
    });
    Object.defineProperty(navigator, "canShare", {
      value: (payload: { files?: unknown[] }) =>
        Boolean(payload?.files && payload.files.length > 0),
      configurable: true,
    });
    await shareMedia({
      src: "https://example.com/video.mp4",
      name: "video.mp4",
    });
    const files = (sharedPayload as { files?: File[] })?.files;
    assertEquals(Boolean(files && files.length > 0), true);
  } finally {
    if (originalShare) {
      Object.defineProperty(navigator, "share", {
        value: originalShare,
        configurable: true,
      });
    } else {
      delete (navigator as unknown as { share?: unknown }).share;
    }
    if (originalCanShare) {
      Object.defineProperty(navigator, "canShare", {
        value: originalCanShare,
        configurable: true,
      });
    } else {
      delete (navigator as unknown as { canShare?: unknown }).canShare;
    }
    (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
  }
});

Deno.test("downloadMedia opens url in new window synchronously on mobile devices without fetching blob", async () => {
  let openedUrl = "";
  let fetchCalled = false;
  const originalDoc = globalThis.document;
  const originalOpen = globalThis.open;
  const originalFetch = globalThis.fetch;
  const originalNav = globalThis.navigator;
  try {
    (globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ click: () => {} }),
      body: { appendChild: () => {}, removeChild: () => {} },
    };
    globalThis.open = (url?: string | URL) => {
      openedUrl = String(url);
      return null;
    };
    (globalThis as unknown as { fetch: unknown }).fetch = () => {
      fetchCalled = true;
      return Promise.resolve(new Response(new Blob(["video"])));
    };
    Object.defineProperty(globalThis, "navigator", {
      value: {
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15",
      },
      configurable: true,
    });
    await downloadMedia({
      src: "https://example.com/video.mp4",
      name: "video.mp4",
    });
    assertEquals(
      openedUrl,
      "https://example.com/video.mp4?download=1&filename=video.mp4",
    );
    assertEquals(fetchCalled, false);
  } finally {
    (globalThis as unknown as { document: unknown }).document = originalDoc;
    globalThis.open = originalOpen;
    (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
    Object.defineProperty(globalThis, "navigator", {
      value: originalNav,
      configurable: true,
    });
  }
});

Deno.test("shareMedia shares url directly on mobile devices to preserve user gesture without fetching blob", async () => {
  let sharedPayload: unknown = null;
  let fetchCalled = false;
  const originalFetch = globalThis.fetch;
  const originalNav = globalThis.navigator;
  try {
    (globalThis as unknown as { fetch: unknown }).fetch = () => {
      fetchCalled = true;
      return Promise.resolve(new Response(new Blob(["video"])));
    };
    Object.defineProperty(globalThis, "navigator", {
      value: {
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36",
        share: (payload: unknown) => {
          sharedPayload = payload;
          return Promise.resolve();
        },
        canShare: () => true,
      },
      configurable: true,
    });
    await shareMedia({
      src: "https://example.com/video.mp4",
      name: "video.mp4",
    });
    assertEquals(fetchCalled, false);
    assertEquals(
      (sharedPayload as { url?: string })?.url,
      "https://example.com/video.mp4",
    );
  } finally {
    (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
    Object.defineProperty(globalThis, "navigator", {
      value: originalNav,
      configurable: true,
    });
  }
});

Deno.test("findCompletedSpinners returns empty during initial load or isLoading even if prevActiveIds matches", () => {
  const now = Date.now();
  const spinners = [
    {
      authorName: "bot",
      text: "Done",
      elementId: "s1",
      timestamp: now - 70_000,
      active: false,
    },
  ];
  const progress = [
    {
      authorName: "bot",
      text: "Done",
      elementId: "p1",
      timestamp: now - 70_000,
      percentage: 1,
    },
  ];
  const prevActiveIds = new Set(["s1", "p1"]);

  assertEquals(
    findCompletedSpinners({
      spinners,
      progress,
      prevActiveIds,
      now,
      isInitialLoad: true,
      isLoading: false,
    }),
    [],
  );

  assertEquals(
    findCompletedSpinners({
      spinners,
      progress,
      prevActiveIds,
      now,
      isInitialLoad: false,
      isLoading: true,
    }),
    [],
  );
});

Deno.test("findCompletedSpinners detects completed spinners when not initial load", () => {
  const now = Date.now();
  const spinners = [
    {
      authorName: "bot",
      text: "Done",
      elementId: "s1",
      timestamp: now - 70_000,
      active: false,
    },
  ];
  const progress = [
    {
      authorName: "bot",
      text: "Done",
      elementId: "p1",
      timestamp: now - 70_000,
      percentage: 1,
    },
  ];
  const prevActiveIds = new Set(["s1", "p1"]);

  const result = findCompletedSpinners({
    spinners,
    progress,
    prevActiveIds,
    now,
    isInitialLoad: false,
    isLoading: false,
  });
  assertEquals(result.length, 2);
});

Deno.test("findNewIncomingMessages excludes messages older than session start or during initial load", () => {
  const now = Date.now();
  const sessionStart = now;
  const messages = [
    {
      id: "m1",
      authorId: "other",
      authorName: "Other",
      text: "old",
      timestamp: now - 10_000,
    },
    {
      id: "m2",
      authorId: "other",
      authorName: "Other",
      text: "new",
      timestamp: now + 5_000,
    },
  ];

  assertEquals(
    findNewIncomingMessages({
      messages,
      prevCount: 1,
      userId: "me",
      sessionStart,
      isInitialLoad: true,
    }),
    [],
  );

  assertEquals(
    findNewIncomingMessages({
      messages,
      prevCount: 1,
      userId: "me",
      sessionStart,
      isLoading: true,
    }),
    [],
  );

  assertEquals(
    findNewIncomingMessages({
      messages,
      prevCount: 1,
      userId: "me",
      sessionStart,
      isInitialLoad: false,
      isLoading: false,
    }),
    [{
      id: "m2",
      authorId: "other",
      authorName: "Other",
      text: "new",
      timestamp: now + 5_000,
    }],
  );

  assertEquals(
    findNewIncomingMessages({
      messages: [...messages].reverse(),
      prevCount: 1,
      userId: "me",
      sessionStart,
      isInitialLoad: false,
      isLoading: false,
    }),
    [{
      id: "m2",
      authorId: "other",
      authorName: "Other",
      text: "new",
      timestamp: now + 5_000,
    }],
  );
});

Deno.test("getActiveSpinnerIds returns only non-stale active spinner and unfinished progress ids", () => {
  const now = Date.now();
  const spinners = [
    {
      authorName: "bot",
      text: "Active",
      elementId: "s1",
      timestamp: now - 10_000,
      active: true,
    },
    {
      authorName: "bot",
      text: "Inactive",
      elementId: "s2",
      timestamp: now - 10_000,
      active: false,
    },
    {
      authorName: "bot",
      text: "Stale",
      elementId: "s3",
      timestamp: now - 3_700_000,
      active: true,
    },
  ];
  const progress = [
    {
      authorName: "bot",
      text: "Active",
      elementId: "p1",
      timestamp: now - 10_000,
      percentage: 0.5,
    },
    {
      authorName: "bot",
      text: "Done",
      elementId: "p2",
      timestamp: now - 10_000,
      percentage: 1,
    },
  ];

  const result = getActiveSpinnerIds(spinners, progress);
  assertEquals(result, new Set(["s1", "p1"]));
});

Deno.test("resolveConversationDisplayName uses inline participant.name without separate identity query", () => {
  const conv = {
    id: "c1",
    title: "Chat",
    participants: [
      { publicSignKey: "pk-bot", name: "HelperBot@domain" },
      { publicSignKey: "pk-me", name: "Me" },
    ],
  };
  assertEquals(
    resolveConversationDisplayName(conv, "pk-me", new Map()),
    "HelperBot",
  );
});

Deno.test("extractInlineIdentityDetails extracts known participant details and collectIdentityKeys skips them", () => {
  const participants = [
    { publicSignKey: "pk-1", name: "Alice", avatar: "https://a.example/1.png" },
    { publicSignKey: "pk-2" },
  ];
  const details = extractInlineIdentityDetails(participants, null);
  assertEquals(details, {
    "pk-1": { name: "Alice", avatar: "https://a.example/1.png" },
  });
  const missing = collectIdentityKeys({
    messages: [{
      id: "m1",
      type: "text",
      text: "hi",
      timestamp: 1,
      publicSignKey: "pk-1",
    }],
    participants,
    ephemeralStreams: [],
    conversations: null,
    enableChatSwitching: false,
    knownDetails: details,
  });
  assertEquals(missing, ["pk-2"]);
});

Deno.test("optimistic message helpers preserve repeated texts, handle future-skewed bot timestamps, and ignore older paginated messages", () => {
  const existing = [
    {
      id: "u1",
      authorId: "me",
      authorName: "Me",
      text: "Continue",
      timestamp: 1000,
    },
    {
      id: "b1",
      authorId: "bot",
      authorName: "Bot",
      text: "Next?",
      timestamp: 5000,
    },
  ];
  const pending = createPendingOptimisticMessage({
    id: "opt-1",
    userId: "me",
    text: "Continue",
    messages: existing,
    streams: [],
    optimistic: [],
    now: 2000,
  });

  assertEquals(pending.msg.timestamp, 5001);
  assertEquals(
    nextOptimisticTimestamp(existing, [], [pending], 2000),
    5002,
  );
  assertEquals(
    mergeOptimisticMessages(existing, [pending], "me").map((m) => m.id),
    ["u1", "b1", "opt-1"],
  );

  const withOlderPaginated = [
    {
      id: "u0",
      authorId: "me",
      authorName: "Me",
      text: "Continue",
      timestamp: 500,
    },
    ...existing,
  ];
  assertEquals(
    pruneOptimisticMessages(withOlderPaginated, [pending], "me"),
    [pending],
  );

  const withDelivered = [
    ...existing,
    {
      id: "u2",
      authorId: "me",
      authorName: "Me",
      text: "Continue",
      timestamp: 6000,
    },
  ];
  assertEquals(pruneOptimisticMessages(withDelivered, [pending], "me"), []);
  assertEquals(
    mergeOptimisticMessages(withDelivered, [pending], "me").map((m) => m.id),
    ["u1", "b1", "u2"],
  );
});

Deno.test("pruneOptimisticMessages consumes each delivered message at most once across identical pending sends", () => {
  const opt1 = createPendingOptimisticMessage({
    id: "opt-1",
    userId: "me",
    text: "ok",
    messages: [],
    streams: [],
    optimistic: [],
    now: 1000,
  });
  const opt2 = createPendingOptimisticMessage({
    id: "opt-2",
    userId: "me",
    text: "ok",
    messages: [],
    streams: [],
    optimistic: [opt1],
    now: 1000,
  });
  const afterFirst = [
    {
      id: "real-1",
      authorId: "me",
      authorName: "Me",
      text: "ok",
      timestamp: 1005,
    },
  ];
  assertEquals(
    pruneOptimisticMessages(afterFirst, [opt1, opt2], "me").map((o) =>
      o.msg.id
    ),
    ["opt-2"],
  );
  const afterSecond = [
    ...afterFirst,
    {
      id: "real-2",
      authorId: "me",
      authorName: "Me",
      text: "ok",
      timestamp: 1006,
    },
  ];
  assertEquals(pruneOptimisticMessages(afterSecond, [opt1, opt2], "me"), []);
});

Deno.test("resolveConversationDisplayName shows all other participants' names (excluding owner) for unnamed group chats", () => {
  const unnamedGroup = {
    id: "g1",
    title: "",
    participants: [
      { publicSignKey: "pk-owner", name: "Uri" },
      { publicSignKey: "pk-alice", name: "Alice@example.com" },
      { publicSignKey: "pk-bob" },
      { publicSignKey: "pk-charlie-very-long-public-key" },
    ],
  };
  const nameCache = new Map<string, string | null>([["pk-bob", "Bob"]]);
  assertEquals(
    resolveConversationDisplayName(unnamedGroup, "pk-owner", nameCache),
    "Alice, Bob, pk-cha…-key",
  );
  assertEquals(
    resolveConversationDisplayName(
      { ...unnamedGroup, title: "   " },
      "pk-owner",
      nameCache,
      { "pk-charlie-very-long-public-key": { name: "Charlie@corp.io" } },
    ),
    "Alice, Bob, Charlie",
  );
  assertEquals(
    resolveConversationDisplayName(
      { ...unnamedGroup, title: "Chat" },
      "pk-alice",
      nameCache,
      { "pk-charlie-very-long-public-key": { name: "Charlie" } },
    ),
    "Bob, Charlie, Uri",
  );
  assertEquals(
    resolveConversationDisplayName(
      {
        id: "solo",
        title: "",
        participants: [{ publicSignKey: "pk-owner", name: "Uri" }],
      },
      "pk-owner",
      new Map(),
    ),
    "Chat",
  );
});

Deno.test("oversized text conversion helpers detect over-limit text, generate unique .txt names, and preserve verbatim File contents", async () => {
  const shortText = "hello world";
  const longText = `  leading spaces\n${"a".repeat(4_500)}\n`;

  assertEquals(canConvertTextToTxtFile(shortText), false);
  assertEquals(canConvertTextToTxtFile(" ".repeat(5_000)), false);
  assertEquals(canConvertTextToTxtFile(longText), true);

  assertEquals(nextTextAttachmentName("pasted-text", []), "pasted-text.txt");
  assertEquals(
    nextTextAttachmentName("pasted-text", ["pasted-text.txt"]),
    "pasted-text-2.txt",
  );
  assertEquals(
    nextTextAttachmentName("pasted-text", [
      "pasted-text.txt",
      "pasted-text-2.txt",
    ]),
    "pasted-text-3.txt",
  );

  const file = createTxtFileFromText(longText, "pasted-text.txt");
  assertEquals(file.name, "pasted-text.txt");
  assertEquals(file.type, "text/plain");
  assertEquals(await file.text(), longText);

  assertEquals(captionFitsWithAttachments("Check this log:", 1), true);
  assertEquals(captionFitsWithAttachments("x".repeat(3_900), 1), false);
});

Deno.test("truncateTextToFit trims oversized text to the exact serialized budget without splitting surrogate pairs", () => {
  assertEquals(truncateTextToFit("short"), { text: "short", removedChars: 0 });

  const longAscii = "a".repeat(4_500);
  const asciiCut = truncateTextToFit(longAscii);
  assertEquals(asciiCut.removedChars > 0, true);
  assertEquals(
    asciiCut.text.length + asciiCut.removedChars,
    longAscii.length,
  );
  assertEquals(estimateSerializedLength(asciiCut.text) <= 4_000, true);
  assertEquals(
    estimateSerializedLength(longAscii.slice(0, asciiCut.text.length + 1)) >
      4_000,
    true,
  );

  const escaped = '"\n'.repeat(1_500);
  const escapedCut = truncateTextToFit(escaped);
  assertEquals(escapedCut.removedChars > 0, true);
  assertEquals(estimateSerializedLength(escapedCut.text) <= 4_000, true);

  const emojis = "😀".repeat(2_500);
  const emojiCut = truncateTextToFit(emojis);
  assertEquals(emojiCut.removedChars > 0, true);
  assertEquals(emojiCut.text.length % 2, 0);
  assertEquals(estimateSerializedLength(emojiCut.text) <= 4_000, true);

  const overhead = messageMetadataOverhead({
    attachmentCount: 1,
    replyToId: "msg-123",
  });
  const withOverhead = truncateTextToFit("b".repeat(4_000), overhead);
  assertEquals(withOverhead.removedChars > 0, true);
  assertEquals(
    estimateSerializedLength(withOverhead.text) + overhead <= 4_000,
    true,
  );
});

Deno.test("resolveOversizedTextOffer suggests .txt when attachments are enabled and shows cut-on-send confirmation even without attachments", () => {
  const longInput = "i".repeat(4_500);
  const expectedCut = truncateTextToFit(longInput);

  assertEquals(
    resolveOversizedTextOffer({
      input: longInput,
      enableAttachments: false,
      hasAttachmentSender: true,
      pendingFileNames: [],
      confirmingSend: false,
    }),
    null,
  );
  assertEquals(
    resolveOversizedTextOffer({
      input: longInput,
      enableAttachments: false,
      hasAttachmentSender: false,
      pendingFileNames: [],
      confirmingSend: true,
    }),
    {
      text: longInput,
      removedChars: expectedCut.removedChars,
      truncatedText: expectedCut.text,
      canSendAsTxt: false,
      filename: "message.txt",
      byteSize: 4_500,
      confirmingSend: true,
    },
  );
  assertEquals(
    resolveOversizedTextOffer({
      input: longInput,
      enableAttachments: true,
      hasAttachmentSender: true,
      pendingFileNames: ["message.txt"],
      confirmingSend: true,
    }),
    {
      text: longInput,
      removedChars: expectedCut.removedChars,
      truncatedText: expectedCut.text,
      canSendAsTxt: true,
      filename: "message-2.txt",
      byteSize: 4_500,
      confirmingSend: true,
    },
  );
  assertEquals(
    resolveOversizedTextOffer({
      input: longInput,
      enableAttachments: true,
      hasAttachmentSender: true,
      pendingFileNames: [],
      confirmingSend: false,
    }),
    {
      text: longInput,
      removedChars: expectedCut.removedChars,
      truncatedText: expectedCut.text,
      canSendAsTxt: true,
      filename: "message.txt",
      byteSize: 4_500,
      confirmingSend: false,
    },
  );
  assertEquals(
    resolveOversizedTextOffer({
      input: "short",
      enableAttachments: true,
      hasAttachmentSender: true,
      pendingFileNames: [],
      confirmingSend: true,
    }),
    null,
  );
});
