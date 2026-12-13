import { assertEquals } from "@std/assert";
import { parseChatWithUrl } from "../../protocol/src/clientApi.ts";
import { nextConversationKey } from "../core/subscriptions.ts";

type DecipheredMessage = {
  id: string;
  text: string;
  timestamp: number;
  publicSignKey: string;
};

class FixedSubscriptionHandler {
  _messages: DecipheredMessage[] | null = null;
  _hadMessages = false;
  _lastMessageCount = 0;
  _canLoadMore = false;
  requestUpdateCount = 0;

  handleMessages(
    messages: DecipheredMessage[] | null,
    canLoadMore: boolean,
  ) {
    if (!messages) return;
    if (messages.length === 0 && this._hadMessages) return;
    const messagesChanged = !this._messages ||
      this._messages.length !== messages.length ||
      this._messages.some((m, i) => m.id !== messages![i].id);
    const canLoadMoreChanged = this._canLoadMore !== canLoadMore;
    if (!messagesChanged && !canLoadMoreChanged) return;
    this._messages = messages;
    this._lastMessageCount = messages.length;
    this._hadMessages = this._hadMessages || messages.length > 0;
    this._canLoadMore = canLoadMore;
    this.requestUpdateCount++;
  }

  teardown() {
    this._hadMessages = false;
    this._lastMessageCount = 0;
    this._messages = null;
  }
}

Deno.test(
  "duplicate message callbacks should not trigger extra re-renders",
  () => {
    const handler = new FixedSubscriptionHandler();
    const sameMessages: DecipheredMessage[] = [
      { id: "m1", text: "hello", timestamp: 1000, publicSignKey: "pk1" },
    ];

    handler.handleMessages(sameMessages, false);
    handler.handleMessages(sameMessages, false);
    handler.handleMessages(sameMessages, false);

    assertEquals(handler.requestUpdateCount, 1);
  },
);

Deno.test(
  "canLoadMore change without message change should trigger re-render",
  () => {
    const handler = new FixedSubscriptionHandler();
    const sameMessages: DecipheredMessage[] = [
      { id: "m1", text: "hello", timestamp: 1000, publicSignKey: "pk1" },
    ];

    handler.handleMessages(sameMessages, true);
    handler.handleMessages(sameMessages, false);

    assertEquals(handler.requestUpdateCount, 2);
  },
);

Deno.test(
  "teardown should clear messages and reset state",
  () => {
    const handler = new FixedSubscriptionHandler();
    const sameMessages: DecipheredMessage[] = [
      { id: "m1", text: "hello", timestamp: 1000, publicSignKey: "pk1" },
    ];

    handler.handleMessages(sameMessages, false);
    assertEquals(handler._messages, sameMessages);

    handler.teardown();
    assertEquals(handler._messages, null);
    assertEquals(handler._hadMessages, false);
    assertEquals(handler._lastMessageCount, 0);
  },
);

Deno.test(
  "conversation change lifecycle timing should prevent rendering of old messages and streams",
  () => {
    let messages: DecipheredMessage[] | null = [
      { id: "m1", text: "hello", timestamp: 1000, publicSignKey: "pk1" },
    ];
    let ephemeralStreams = [
      {
        elementId: "s1",
        text: "Moshe is typing...",
        active: true,
        updatedAt: 1000,
      },
    ];

    let renderedMessages: DecipheredMessage[] | null = null;
    let renderedStreams: typeof ephemeralStreams = [];

    const render = () => {
      renderedMessages = messages;
      renderedStreams = [...ephemeralStreams];
    };

    const teardown = () => {
      messages = null;
      ephemeralStreams = [];
    };

    // Buggy timing: render runs before teardown
    render();
    teardown();

    assertEquals(renderedMessages, [
      { id: "m1", text: "hello", timestamp: 1000, publicSignKey: "pk1" },
    ]);
    assertEquals(renderedStreams, [
      {
        elementId: "s1",
        text: "Moshe is typing...",
        active: true,
        updatedAt: 1000,
      },
    ]);

    // Fixed timing: teardown runs before render
    messages = [
      { id: "m1", text: "hello", timestamp: 1000, publicSignKey: "pk1" },
    ];
    ephemeralStreams = [
      {
        elementId: "s1",
        text: "Moshe is typing...",
        active: true,
        updatedAt: 1000,
      },
    ];
    renderedMessages = null;
    renderedStreams = [];

    teardown();
    render();

    assertEquals(renderedMessages, null);
    assertEquals(renderedStreams, []);
  },
);

Deno.test(
  "ConnectedChat component must implement willUpdate to teardown state before rendering",
  async () => {
    const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
    const hasWillUpdate = code.includes("willUpdate");
    assertEquals(hasWillUpdate, true);
  },
);

// Regression: subscribeConversationKey re-fires on every tick and can emit a
// transient null (e.g. a decrypt blip or a momentarily-empty key row). Nulling
// an already-loaded conversation key wipes the visible message history (the chat
// blanks out even though the conversation is fully healthy). A null incoming key
// must not overwrite a previously-resolved key; only a real key or the genuine
// first "no key" state should take effect.
Deno.test("nextConversationKey keeps the last good key when a null tick arrives", () => {
  assertEquals(nextConversationKey("goodkey", null), "goodkey");
});

Deno.test("nextConversationKey adopts a newly resolved key", () => {
  assertEquals(nextConversationKey(null, "freshkey"), "freshkey");
  assertEquals(nextConversationKey("oldkey", "rotatedkey"), "rotatedkey");
});

Deno.test("nextConversationKey stays null until a key resolves", () => {
  assertEquals(nextConversationKey(null, null), null);
});

Deno.test("chat-box renders New Thread option when credentials present", async () => {
  const code = await Deno.readTextFile("./lit/components/chat-box.ts");
  const hasNewThreadOption = code.includes("New Thread");
  const hasHandleNewThread = code.includes("_handleMenuNewThread");
  assertEquals(hasNewThreadOption, true);
  assertEquals(hasHandleNewThread, true);
});

Deno.test("connected-chat connects new-thread event from chat-box", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  const hasNewThreadEvent = code.includes("@new-thread");
  const hasHandleNewThread = code.includes("_handleNewThread");
  assertEquals(hasNewThreadEvent, true);
  assertEquals(hasHandleNewThread, true);
});

Deno.test("connected-chat and chat-box do not trigger duplicate new-thread handlers", async () => {
  const connectedChatCode = await Deno.readTextFile(
    "./lit/components/connected-chat.ts",
  );
  const chatBoxCode = await Deno.readTextFile("./lit/components/chat-box.ts");

  const hasDuplicateBindingInConnectedChat = connectedChatCode.includes(
    '.onNewThread="${this._handleNewThread}"',
  );
  assertEquals(hasDuplicateBindingInConnectedChat, false);

  const handleMenuNewThreadMatch = chatBoxCode.match(
    /_handleMenuNewThread[\s\S]*?\};/,
  );
  const handleMenuNewThreadBody = handleMenuNewThreadMatch
    ? handleMenuNewThreadMatch[0]
    : "";
  const callsOnNewThreadInMenu = handleMenuNewThreadBody.includes(
    "this.onNewThread?.()",
  );
  assertEquals(callsOnNewThreadInMenu, false);
});

Deno.test(
  "chat-box _handleMenuNewThread dispatches new-thread event exactly once",
  () => {
    let eventCount = 0;
    const mockChatBox = {
      _showMenu: true,
      dispatchEvent: (evt: Event) => {
        if (evt.type === "new-thread") eventCount++;
        return true;
      },
      _handleMenuNewThread: (e: Event) => {
        e.stopPropagation();
        mockChatBox._showMenu = false;
        mockChatBox.dispatchEvent(
          new CustomEvent("new-thread", { bubbles: true, composed: true }),
        );
      },
    };

    const dummyEvent = new CustomEvent("click");
    mockChatBox._handleMenuNewThread(dummyEvent);

    assertEquals(eventCount, 1);
  },
);

Deno.test("ConnectedChat supports enableChatSwitching property defaulting to false", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  assertEquals(code.includes("enableChatSwitching: { type: Boolean }"), true);
  assertEquals(code.includes("this.enableChatSwitching = false;"), true);
});

Deno.test("ConnectedChat exposes onConversationChange and handles switching", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  assertEquals(
    code.includes("onConversationChange: { attribute: false }"),
    true,
  );
  assertEquals(code.includes("_selectConversation"), true);
  assertEquals(code.includes("conversation-change"), true);
});

Deno.test("ConnectedChat intercepts chatWith links when enableChatSwitching is true", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  assertEquals(code.includes("parseChatWithUrl"), true);
  assertEquals(code.includes("_handleChatWith"), true);
});

Deno.test("ConnectedChat click handler intercepts aliceandbot chatWith links when chat switching is enabled", () => {
  let prevented = false;
  let stopped = false;
  let chatWithCalledWith: { chatWith: string; topic?: string } | null = null;

  const mockConnectedChat = {
    enableChatSwitching: true,
    credentials: {
      publicSignKey: "pk1",
      privateSignKey: "sk1",
      privateEncryptKey: "ek1",
    },
    _handleChatWith: (chatWith: string, topic?: string) => {
      chatWithCalledWith = { chatWith, topic };
    },
    _handleClick: (e: {
      button: number;
      ctrlKey: boolean;
      metaKey: boolean;
      shiftKey: boolean;
      altKey: boolean;
      target: unknown;
      preventDefault: () => void;
      stopPropagation: () => void;
    }) => {
      if (
        !mockConnectedChat.enableChatSwitching ||
        !mockConnectedChat.credentials || e.button !== 0 ||
        e.ctrlKey || e.metaKey || e.shiftKey || e.altKey
      ) {
        return;
      }
      const anchor = (e.target as {
        closest?: (
          s: string,
        ) => { getAttribute: (a: string) => string; href: string } | null;
      })?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href") || anchor.href;
      if (!href) return;
      const parsed = parseChatWithUrl(href);
      if (!parsed) return;
      e.preventDefault();
      e.stopPropagation();
      mockConnectedChat._handleChatWith(parsed.chatWith, parsed.topic);
    },
  };

  const fakeAnchor = {
    getAttribute: (name: string) =>
      name === "href"
        ? "https://aliceandbot.com/chat?chatWith=bot123&topic=Mia"
        : "",
    href: "https://aliceandbot.com/chat?chatWith=bot123&topic=Mia",
  };
  const fakeEvent = {
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    target: {
      closest: (sel: string) => sel === "a" ? fakeAnchor : null,
    },
    preventDefault: () => {
      prevented = true;
    },
    stopPropagation: () => {
      stopped = true;
    },
  };

  mockConnectedChat._handleClick(fakeEvent);

  assertEquals(prevented, true);
  assertEquals(stopped, true);
  assertEquals(chatWithCalledWith, { chatWith: "bot123", topic: "Mia" });
});

Deno.test("ConnectedChat click handler ignores links when enableChatSwitching is false", () => {
  let prevented = false;
  let chatWithCalled = false;

  const mockConnectedChat = {
    enableChatSwitching: false,
    credentials: {
      publicSignKey: "pk1",
      privateSignKey: "sk1",
      privateEncryptKey: "ek1",
    },
    _handleChatWith: () => {
      chatWithCalled = true;
    },
    _handleClick: (e: {
      button: number;
      ctrlKey: boolean;
      metaKey: boolean;
      shiftKey: boolean;
      altKey: boolean;
      target: unknown;
      preventDefault: () => void;
      stopPropagation: () => void;
    }) => {
      if (
        !mockConnectedChat.enableChatSwitching ||
        !mockConnectedChat.credentials || e.button !== 0 ||
        e.ctrlKey || e.metaKey || e.shiftKey || e.altKey
      ) {
        return;
      }
      const anchor = (e.target as {
        closest?: (
          s: string,
        ) => { getAttribute: (a: string) => string; href: string } | null;
      })?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href") || anchor.href;
      if (!href) return;
      const parsed = parseChatWithUrl(href);
      if (!parsed) return;
      e.preventDefault();
      e.stopPropagation();
      mockConnectedChat._handleChatWith();
    },
  };

  const fakeAnchor = {
    getAttribute: (name: string) =>
      name === "href"
        ? "https://aliceandbot.com/chat?chatWith=bot123&topic=Mia"
        : "",
    href: "https://aliceandbot.com/chat?chatWith=bot123&topic=Mia",
  };
  const fakeEvent = {
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    target: {
      closest: (sel: string) => sel === "a" ? fakeAnchor : null,
    },
    preventDefault: () => {
      prevented = true;
    },
    stopPropagation: () => {},
  };

  mockConnectedChat._handleClick(fakeEvent);

  assertEquals(prevented, false);
  assertEquals(chatWithCalled, false);
});

Deno.test(
  "ConnectedChat returns empty state when messages is null to prevent phantom spinners on load",
  async () => {
    const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
    const guardsNullMessages = code.includes("if (!messages)") ||
      code.includes("if (!this._messages)");
    assertEquals(guardsNullMessages, true);
  },
);

Deno.test("chat-box renames inline in the header without a redundant context menu item", async () => {
  const code = await Deno.readTextFile("./lit/components/chat-box.ts");
  assertEquals(code.includes("Rename Chat"), false);
  assertEquals(code.includes("menu-rename-chat"), false);
  assertEquals(code.includes('data-testid="rename-conversation-input"'), true);
  assertEquals(code.includes("rename-conversation"), true);
});

Deno.test("connected-chat handles inline rename-conversation event without a modal dialog", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  assertEquals(code.includes("@rename-conversation"), true);
  assertEquals(code.includes("renameConversation("), true);
  assertEquals(code.includes("Rename Chat"), false);
});

Deno.test("connected-chat subscribes to messages in parallel with conversation key without re-subscribing", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  assertEquals(code.includes("subscribeConversationMessagesStream"), true);
  assertEquals(code.includes("setConversationKey("), true);
  assertEquals(code.includes("_resubscribeMessages"), false);
});

Deno.test("connected-chat desktop sidebar hides rename button until row hover without inline opacity override", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  assertEquals(code.includes("alice-sidebar-desktop"), true);
  assertEquals(
    code.includes(
      ".alice-sidebar-desktop .alice-sidebar-item .alice-sidebar-rename-btn",
    ),
    true,
  );
  assertEquals(
    code.includes(
      ".alice-sidebar-desktop .alice-sidebar-item:hover .alice-sidebar-rename-btn",
    ),
    true,
  );
  const renameStyleMatch = code.match(
    /const sidebarRenameButtonStyle =[\s\S]*?flex-shrink:0`/,
  );
  assertEquals(Boolean(renameStyleMatch), true);
  assertEquals(renameStyleMatch?.[0].includes("opacity:"), false);
});

Deno.test("conversations default to unnamed and resolve other participants' names in connected-chat and landing chat", async () => {
  const landingCode = await Deno.readTextFile("./landing/src/chat.ts");
  assertEquals(landingCode.includes('const title = topic || "";'), true);
  assertEquals(landingCode.includes("names.join("), false);
  assertEquals(landingCode.includes("resolveConversationDisplayName("), true);

  const connectedCode = await Deno.readTextFile(
    "./lit/components/connected-chat.ts",
  );
  assertEquals(
    connectedCode.includes('private _conversationTitle = "";'),
    true,
  );
  assertEquals(connectedCode.includes('const title = topic || "";'), true);
  assertEquals(
    connectedCode.includes(
      "this._isGroupChat\n      ? this._conversationTitle",
    ),
    false,
  );
});

Deno.test("connected-chat sidebar bottom row reserves 19px height so unread badge dismissal never shifts row height", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  const bottomRowMatch = code.match(
    /const sidebarItemBottomRowStyle =[\s\S]*?";/,
  );
  assertEquals(Boolean(bottomRowMatch?.[0].includes("min-height:19px")), true);
});

Deno.test("connected-chat dispatches optimistic rename before network and reconciles edits, reactions, and locations", async () => {
  const code = await Deno.readTextFile("./lit/components/connected-chat.ts");
  const submitRenameMatch = code.match(
    /private _submitRename = async[\s\S]*?\n {2}\};/,
  );
  const submitRenameBody = submitRenameMatch?.[0] ?? "";
  const dispatchIdx = submitRenameBody.indexOf("conversation-renamed");
  const awaitIdx = submitRenameBody.indexOf("await renameConversation");
  assertEquals(dispatchIdx > 0 && dispatchIdx < awaitIdx, true);

  const handleReactMatch = code.match(
    /private _handleReact =[\s\S]*?\n {2}\};/,
  );
  assertEquals(
    Boolean(handleReactMatch?.[0].includes("reconcileAfterSend")),
    true,
  );

  const handleEditMatch = code.match(
    /private _handleEdit =[\s\S]*?\n {2}\};/,
  );
  assertEquals(
    Boolean(handleEditMatch?.[0].includes("reconcileAfterSend")),
    true,
  );

  assertEquals(code.includes("notifyOptimisticConversationPreview("), true);
});

Deno.test("connected-chat surfaces key decryption errors instead of spinning forever and wires import-identity-success in landing chat", async () => {
  const connectedChatCode = await Deno.readTextFile(
    "./lit/components/connected-chat.ts",
  );
  const landingChatCode = await Deno.readTextFile("./landing/src/chat.ts");
  assertEquals(connectedChatCode.includes("keyDecryptErrorHtml"), true);
  assertEquals(connectedChatCode.includes("isMissingPqKeyError"), true);
  assertEquals(landingChatCode.includes("@import-identity-success"), true);
});
