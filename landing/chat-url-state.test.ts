import { assertEquals } from "@std/assert";
import {
  buildChatUrl,
  parseChatUrlState,
  parsePairFragment,
} from "./src/chatUrlState.ts";

Deno.test("parseChatUrlState parses active, archived, conversation, and secondary views", () => {
  assertEquals(parseChatUrlState({}), {
    view: "chats",
    conversationId: null,
    showArchived: false,
  });
  assertEquals(parseChatUrlState({ archived: "1" }), {
    view: "chats",
    conversationId: null,
    showArchived: true,
  });
  assertEquals(parseChatUrlState({ archived: "1", c: "conv-42" }), {
    view: "chats",
    conversationId: "conv-42",
    showArchived: true,
  });
  assertEquals(parseChatUrlState({ view: "identity", archived: "1" }), {
    view: "identity",
    conversationId: null,
    showArchived: false,
  });
  assertEquals(parseChatUrlState({ view: "new_chat" }), {
    view: "new_chat",
    conversationId: null,
    showArchived: false,
  });
});

Deno.test("parseChatUrlState restores the last conversation unless the URL names one", () => {
  assertEquals(parseChatUrlState({}, "conv-remembered"), {
    view: "chats",
    conversationId: "conv-remembered",
    showArchived: false,
  });
  assertEquals(parseChatUrlState({ c: "conv-from-url" }, "conv-remembered"), {
    view: "chats",
    conversationId: "conv-from-url",
    showArchived: false,
  });
});

Deno.test("buildChatUrl syncs archived and conversation params cleanly without leaking invite params", () => {
  assertEquals(
    buildChatUrl({
      basePath: "/chat",
      currentSearch: "",
      view: "chats",
      conversationId: null,
      showArchived: true,
    }),
    "/chat?archived=1",
  );
  assertEquals(
    buildChatUrl({
      basePath: "/chat",
      currentSearch: "?archived=1",
      view: "chats",
      conversationId: "conv-1",
      showArchived: true,
    }),
    "/chat?archived=1&c=conv-1",
  );
  assertEquals(
    buildChatUrl({
      basePath: "/chat",
      currentSearch: "?archived=1&c=conv-1&chatWith=alice&topic=hi",
      view: "chats",
      conversationId: null,
      showArchived: true,
    }),
    "/chat?archived=1",
  );
  assertEquals(
    buildChatUrl({
      basePath: "/chat",
      currentSearch: "?archived=1",
      view: "chats",
      conversationId: null,
      showArchived: false,
    }),
    "/chat",
  );
  assertEquals(
    buildChatUrl({
      basePath: "/chat",
      currentSearch: "?archived=1",
      view: "identity",
      conversationId: null,
      showArchived: true,
    }),
    "/chat?view=identity",
  );
});

Deno.test("parsePairFragment extracts only valid MCP pairing codes from URL fragments", () => {
  const validCode = "pair-0123456789abcdef01234567";
  assertEquals(parsePairFragment(`#pair=${validCode}`), validCode);
  assertEquals(parsePairFragment(`pair=${validCode}`), validCode);
  assertEquals(
    parsePairFragment(`#pair=${encodeURIComponent(validCode)}`),
    validCode,
  );
  assertEquals(parsePairFragment(""), null);
  assertEquals(parsePairFragment("#transfer=abc:def"), null);
  assertEquals(parsePairFragment("#pair=short"), null);
  assertEquals(parsePairFragment("#pair=hello world"), null);
  assertEquals(parsePairFragment("#pair=pair-zzzzzzzzzzzzzzzzzzzzzzzz"), null);
});
