import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import type { TemplateResult } from "lit";
import { buildAgentRoomInstructions } from "../protocol/src/roomInvite.ts";
import {
  buildNodeSdkRoomSnippet,
  type RoomInviteEntry,
  roomSetupCard,
  roomSetupModal,
  shouldAutoShowRoomSetup,
} from "./src/roomSetup.ts";

const isTemplateResult = (value: unknown): value is TemplateResult =>
  typeof value === "object" &&
  value !== null &&
  "strings" in value &&
  "values" in value &&
  Array.isArray(value.strings) &&
  Array.isArray(value.values);

const flattenTemplate = (value: unknown): string => {
  if (value === null || value === undefined || typeof value === "boolean") {
    return "";
  }
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(flattenTemplate).join("");
  }
  if (isTemplateResult(value)) {
    return value.strings
      .reduce(
        (acc, chunk, i) =>
          acc + chunk +
          (i < value.values.length ? flattenTemplate(value.values[i]) : ""),
        "",
      )
      .replaceAll("&amp;", "&")
      .replace(/\s+/g, " ");
  }
  return "";
};

const syntheticInviteUrl = "https://example.test/chat#join=eyJjIjoicm9vbS0xIn0";

const syntheticEntry: RoomInviteEntry = {
  inviteUrl: syntheticInviteUrl,
  qrDataUrl: "data:image/png;base64,iVBORw0KGgo=",
  roomTitle: "Demo Room",
  instructions: buildAgentRoomInstructions({
    inviteUrl: syntheticInviteUrl,
    roomTitle: "Demo Room",
  }),
};

const noop = () => {};

Deno.test("shouldAutoShowRoomSetup shows inline only for solo rooms when undismissed and modal closed", () => {
  const soloConv = {
    id: "room-solo",
    participants: [{ publicSignKey: "pk-owner" }],
  };
  const groupConv = {
    id: "room-group",
    participants: [
      { publicSignKey: "pk-owner" },
      { publicSignKey: "pk-agent" },
    ],
  };

  assertEquals(
    shouldAutoShowRoomSetup({
      conversation: soloConv,
      dismissedConversationIds: new Set(),
      modalOpen: false,
    }),
    true,
  );
  assertEquals(
    shouldAutoShowRoomSetup({
      conversation: groupConv,
      dismissedConversationIds: new Set(),
      modalOpen: false,
    }),
    false,
  );
  assertEquals(
    shouldAutoShowRoomSetup({
      conversation: soloConv,
      dismissedConversationIds: new Set(["room-solo"]),
      modalOpen: false,
    }),
    false,
  );
  assertEquals(
    shouldAutoShowRoomSetup({
      conversation: soloConv,
      dismissedConversationIds: new Set(),
      modalOpen: true,
    }),
    false,
  );
  assertEquals(
    shouldAutoShowRoomSetup({
      conversation: null,
      dismissedConversationIds: new Set(),
      modalOpen: false,
    }),
    false,
  );
});

Deno.test("roomSetupCard renders both QR and MCP agent instruction panels with light and dark styles", () => {
  const rendered = flattenTemplate(
    roomSetupCard({
      mode: "inline",
      loading: false,
      error: null,
      entry: syntheticEntry,
      copiedLink: false,
      copiedInstructions: false,
      onCopyLink: noop,
      onCopyInstructions: noop,
      onRetry: noop,
      onClose: noop,
    }),
  );

  assertStringIncludes(rendered, "Room ready — connect your phone & agents");
  assertStringIncludes(rendered, "End-to-end encrypted · key stays in link");
  assertStringIncludes(rendered, "grid-cols-1 md:grid-cols-2 gap-4");
  assertStringIncludes(rendered, "bg-[#faf9f5]");
  assertStringIncludes(rendered, "dark:bg-[#151513]");
  assertStringIncludes(rendered, "bg-white");
  assertStringIncludes(rendered, "dark:bg-[#1c1b18]");
  assertStringIncludes(
    rendered,
    "p-3 bg-white rounded-2xl border border-[#e7e4dc]",
  );
  assertStringIncludes(rendered, 'data-testid="copy-room-link-button"');
  assertStringIncludes(rendered, "Copy Room Link");
  assertStringIncludes(
    rendered,
    "Scan with your phone or share the link to invite anyone — works in any browser",
  );
  assertStringIncludes(
    rendered,
    'data-testid="copy-agent-instructions-button"',
  );
  assertStringIncludes(rendered, "Copy Agent Instructions");
  assertStringIncludes(
    rendered,
    "Paste into any MCP-compatible agent to join this room",
  );
  assertStringIncludes(rendered, "aliceandbot_join_room");
  assertStringIncludes(rendered, syntheticInviteUrl);
  assertStringIncludes(rendered, "✕");
  assertFalse(rendered.includes("emerald-"));
  assertFalse(rendered.includes("green-"));
});

Deno.test("roomSetupModal wraps the room setup card in a dialog backdrop", () => {
  const rendered = flattenTemplate(
    roomSetupModal({
      loading: false,
      error: null,
      entry: syntheticEntry,
      copiedLink: true,
      copiedInstructions: true,
      onCopyLink: noop,
      onCopyInstructions: noop,
      onRetry: noop,
      onClose: noop,
    }),
  );

  assertStringIncludes(rendered, 'data-testid="room-setup-modal"');
  assertStringIncludes(rendered, 'role="dialog"');
  assertStringIncludes(rendered, "Copied Room Link!");
  assertStringIncludes(rendered, "Copied Agent Instructions!");
});

Deno.test("room setup UI wiring preserves New Chat button and exposes room invite triggers", async () => {
  const [chatTs, connectedChatTs, chatBoxTs] = await Promise.all([
    Deno.readTextFile(new URL("./src/chat.ts", import.meta.url)),
    Deno.readTextFile(
      new URL("../lit/components/connected-chat.ts", import.meta.url),
    ),
    Deno.readTextFile(
      new URL("../lit/components/chat-box.ts", import.meta.url),
    ),
  ]);

  assertStringIncludes(chatTs, 'title="New Chat"');
  assertStringIncludes(chatTs, 'data-testid="sidebar-new-room-button"');
  assertStringIncludes(chatTs, 'data-testid="empty-new-room-button"');
  assertStringIncludes(chatTs, "parseJoinFragment");
  assertStringIncludes(chatTs, "joinRoomWithInvite");
  assertStringIncludes(chatTs, "history.replaceState");
  assertStringIncludes(connectedChatTs, "onOpenRoomInvite");
  assertStringIncludes(connectedChatTs, "roomBanner");
  assertStringIncludes(chatBoxTs, 'data-testid="header-invite-button"');
  assertStringIncludes(chatBoxTs, "Invite / Add Agent");
  assertStringIncludes(chatBoxTs, "roomBanner");
  assertStringIncludes(chatTs, "buildNodeSdkRoomSnippet");
  assertStringIncludes(chatTs, "onSelectAgentTab");
  assertStringIncludes(chatTs, "onCopySdkSnippet");
  assertFalse(chatTs.includes("data-track-cta"));
  assertFalse(chatTs.includes("posthog"));
});

Deno.test("buildNodeSdkRoomSnippet produces a copy-paste Node.js ESM join snippet pre-filled with the invite link", () => {
  const snippet = buildNodeSdkRoomSnippet({
    inviteUrl: syntheticInviteUrl,
    roomTitle: "Demo Room",
  });

  assertStringIncludes(snippet, "npm install alice-and-bot");
  assertStringIncludes(snippet, "joinRoomWithInvite");
  assertStringIncludes(snippet, "listen");
  assertStringIncludes(snippet, "setIncomingConversationsDisabled");
  assertStringIncludes(snippet, syntheticInviteUrl);
  assertFalse(/\bdeno\b|jsr\.io|@alice-and-bot\/core/i.test(snippet));
});

Deno.test("roomSetupCard toggles between MCP Agent and Node.js SDK panels with light and dark styles", () => {
  const mcpRendered = flattenTemplate(
    roomSetupCard({
      mode: "inline",
      loading: false,
      error: null,
      entry: syntheticEntry,
      agentTab: "mcp",
      copiedLink: false,
      copiedInstructions: false,
      copiedSdkSnippet: false,
      onCopyLink: noop,
      onCopyInstructions: noop,
      onCopySdkSnippet: noop,
      onSelectAgentTab: noop,
      onRetry: noop,
      onClose: noop,
    }),
  );

  assertStringIncludes(mcpRendered, 'data-testid="room-agent-tab-mcp"');
  assertStringIncludes(mcpRendered, 'data-testid="room-agent-tab-sdk"');
  assertStringIncludes(mcpRendered, "MCP Agent");
  assertStringIncludes(mcpRendered, "Node.js SDK");
  assertStringIncludes(mcpRendered, 'data-testid="room-agent-instructions"');
  assertStringIncludes(mcpRendered, "aliceandbot_join_room");

  const sdkRendered = flattenTemplate(
    roomSetupCard({
      mode: "inline",
      loading: false,
      error: null,
      entry: syntheticEntry,
      agentTab: "sdk",
      copiedLink: false,
      copiedInstructions: false,
      copiedSdkSnippet: false,
      onCopyLink: noop,
      onCopyInstructions: noop,
      onCopySdkSnippet: noop,
      onSelectAgentTab: noop,
      onRetry: noop,
      onClose: noop,
    }),
  );

  assertStringIncludes(sdkRendered, 'data-testid="room-sdk-snippet"');
  assertStringIncludes(sdkRendered, 'data-testid="copy-sdk-snippet-button"');
  assertStringIncludes(sdkRendered, "Copy Node.js Snippet");
  assertStringIncludes(sdkRendered, "npm install alice-and-bot");
  assertStringIncludes(sdkRendered, "joinRoomWithInvite");
  assertStringIncludes(sdkRendered, "listen");
  assertStringIncludes(sdkRendered, syntheticInviteUrl);
  assertFalse(sdkRendered.includes("emerald-"));
  assertFalse(sdkRendered.includes("green-"));
  assertFalse(sdkRendered.includes("data-track-cta"));

  const sdkCopied = flattenTemplate(
    roomSetupModal({
      loading: false,
      error: null,
      entry: syntheticEntry,
      agentTab: "sdk",
      copiedLink: false,
      copiedInstructions: false,
      copiedSdkSnippet: true,
      onCopyLink: noop,
      onCopyInstructions: noop,
      onCopySdkSnippet: noop,
      onSelectAgentTab: noop,
      onRetry: noop,
      onClose: noop,
    }),
  );
  assertStringIncludes(sdkCopied, "Copied Node.js Snippet!");
});

Deno.test("multi-person SDK quickstart example and docs wire sidebar nav, /chat?newRoom=1, and stay Node.js-only", async () => {
  const [guideTs, docsMd, readmeMd, llmsTxt, skillMd, roomBotMjs, roomSetupTs] =
    await Promise.all([
      Deno.readTextFile(new URL("./src/guide.ts", import.meta.url)),
      Deno.readTextFile(new URL("./src/docs.md", import.meta.url)),
      Deno.readTextFile(new URL("../README.md", import.meta.url)),
      Deno.readTextFile(new URL("./public/llms.txt", import.meta.url)),
      Deno.readTextFile(new URL("../skill/SKILL.md", import.meta.url)),
      Deno.readTextFile(
        new URL("../example/room-agent-bot.mjs", import.meta.url),
      ),
      Deno.readTextFile(new URL("./src/roomSetup.ts", import.meta.url)),
    ]);

  assertStringIncludes(guideTs, '"multi-person-rooms-join-invites"');
  assertStringIncludes(docsMd, "## Multi-Person Rooms (`#join=` invites)");

  assertStringIncludes(roomBotMjs, "createConversation");
  assertStringIncludes(roomBotMjs, "createRoomInviteLink");
  assertStringIncludes(roomBotMjs, "setIncomingConversationsDisabled");
  assertStringIncludes(roomBotMjs, "listen");
  assertStringIncludes(roomBotMjs, "getProfile");
  assertStringIncludes(roomBotMjs, "agent-credentials.json");

  [docsMd, readmeMd, llmsTxt, skillMd].forEach((doc) => {
    assertStringIncludes(doc, "room-agent-bot.mjs");
    assertStringIncludes(doc, "/chat?newRoom=1");
    assertStringIncludes(doc, "setIncomingConversationsDisabled");
  });

  const forbidden = /\bdeno\b|jsr\.io|@alice-and-bot\/core/i;
  [docsMd, readmeMd, llmsTxt, skillMd, roomBotMjs, roomSetupTs].forEach(
    (src) => {
      assertFalse(forbidden.test(src));
    },
  );
});
