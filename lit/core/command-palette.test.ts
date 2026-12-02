import { assertEquals } from "@std/assert";
import type { ChatFolder } from "./chat-folders.ts";
import {
  buildPaletteItems,
  clampPaletteIndex,
  type CommandPaletteAction,
  filterFoldersByQuery,
  highlightMatchSegments,
  resolveFolderAfterConversationJump,
  scoreQueryAgainstFields,
  stepPaletteIndex,
} from "./command-palette.ts";
import {
  type Conversation,
  isConversationArchived,
  isConversationPinned,
} from "./subscriptions.ts";

const makeConv = (
  id: string,
  title: string,
  updatedAt: number,
  overrides: Partial<Conversation> = {},
): Conversation => ({
  id,
  title,
  updatedAt,
  participants: [
    { publicSignKey: "self-key", name: "Alice" },
    { publicSignKey: `other-${id}`, name: `Other ${id}` },
  ],
  ...overrides,
});

const makeFolder = (
  id: string,
  name: string,
  conversationIds: string[],
  order = 0,
): ChatFolder => ({
  id,
  name,
  order,
  createdAt: order * 100,
  conversationIds,
});

const sampleActions: CommandPaletteAction[] = [
  { id: "new-chat", label: "New chat", keywords: ["create", "compose"] },
  { id: "new-folder", label: "New folder", keywords: ["group", "organize"] },
  { id: "toggle-dark", label: "Toggle dark mode", keywords: ["theme"] },
];

Deno.test("scoreQueryAgainstFields ranks exact, prefix, word-boundary, and substring matches", () => {
  const exact = scoreQueryAgainstFields(["Work"], "work");
  const prefix = scoreQueryAgainstFields(["Work Sync"], "work");
  const wordBoundary = scoreQueryAgainstFields(["Team Work"], "work");
  const substring = scoreQueryAgainstFields(["Network"], "work");
  const miss = scoreQueryAgainstFields(["Personal"], "work");

  assertEquals(exact > prefix, true);
  assertEquals(prefix > wordBoundary, true);
  assertEquals(wordBoundary > substring, true);
  assertEquals(substring > 0, true);
  assertEquals(miss, 0);
  assertEquals(scoreQueryAgainstFields(["Work Sync"], "work sync") > 0, true);
  assertEquals(scoreQueryAgainstFields(["Work Sync"], "work missing"), 0);
});

Deno.test("highlightMatchSegments highlights direct and token matches cleanly", () => {
  assertEquals(highlightMatchSegments("Work Sync", ""), [
    { text: "Work Sync", matched: false },
  ]);
  assertEquals(highlightMatchSegments("Alpha Project", "proj"), [
    { text: "Alpha ", matched: false },
    { text: "Proj", matched: true },
    { text: "ect", matched: false },
  ]);
  assertEquals(highlightMatchSegments("Alpha Project", "nope"), [
    { text: "Alpha Project", matched: false },
  ]);
});

Deno.test("filterFoldersByQuery ranks matching folders and preserves order on ties", () => {
  const folders = [
    makeFolder("f1", "Network Ops", [], 1),
    makeFolder("f2", "Work", [], 2),
    makeFolder("f3", "Workshop", [], 3),
  ];
  assertEquals(
    filterFoldersByQuery(folders, "").map((f) => f.id),
    ["f1", "f2", "f3"],
  );
  assertEquals(
    filterFoldersByQuery(folders, "work").map((f) => f.id),
    ["f2", "f3", "f1"],
  );
});

Deno.test("buildPaletteItems returns folders and active conversations in root mode and filters by query", () => {
  const folders = [
    makeFolder("f-work", "Work", ["c1", "c2"], 1),
    makeFolder("f-bots", "Bots", ["c3"], 2),
  ];
  const convs = [
    makeConv("c1", "Work Sync", 300),
    makeConv("c2", "Design Review", 200),
    makeConv("c3", "Research Bot", 100),
    makeConv("c4", "Old Archive", 50, {
      archivedBy: [{ publicSignKey: "self-key" }],
    }),
  ];

  const baseParams = {
    folders,
    conversations: convs,
    selfPublicSignKey: "self-key",
    nameCache: new Map<string, string | null>(),
    isArchivedFn: isConversationArchived,
    isPinnedFn: isConversationPinned,
    getUnreadCountFn: (c: Conversation) => (c.id === "c1" ? 2 : 0),
    actions: sampleActions,
  };

  const rootEmpty = buildPaletteItems({
    ...baseParams,
    query: "",
    drilledFolder: null,
  });
  assertEquals(
    rootEmpty.map((i) =>
      i.kind === "folder"
        ? `folder:${i.folder.id}:${i.chatCount}:${i.unreadCount}`
        : i.kind === "conversation"
        ? `conv:${i.conversation.id}:${i.folderNames.join(",")}`
        : `action:${i.action.id}`
    ),
    [
      "folder:f-work:2:1",
      "folder:f-bots:1:0",
      "conv:c1:Work",
      "conv:c2:Work",
      "conv:c3:Bots",
    ],
  );

  const rootWork = buildPaletteItems({
    ...baseParams,
    query: "work",
    drilledFolder: null,
  });
  assertEquals(
    rootWork.map((i) =>
      i.kind === "folder"
        ? `folder:${i.folder.id}`
        : i.kind === "conversation"
        ? `conv:${i.conversation.id}`
        : `action:${i.action.id}`
    ),
    ["folder:f-work", "conv:c1"],
  );

  const rootArchived = buildPaletteItems({
    ...baseParams,
    query: "archive",
    drilledFolder: null,
  });
  assertEquals(rootArchived.length, 1);
  assertEquals(rootArchived[0].kind, "conversation");
  if (rootArchived[0].kind === "conversation") {
    assertEquals(rootArchived[0].conversation.id, "c4");
    assertEquals(rootArchived[0].archived, true);
  }

  const rootAction = buildPaletteItems({
    ...baseParams,
    query: "theme",
    drilledFolder: null,
  });
  assertEquals(rootAction.length, 1);
  assertEquals(rootAction[0].kind, "action");
});

Deno.test("buildPaletteItems drills down to conversations inside a folder and filters within it", () => {
  const workFolder = makeFolder("f-work", "Work", ["c1", "c2", "c4"], 1);
  const convs = [
    makeConv("c1", "Work Sync", 300),
    makeConv("c2", "Design Review", 200),
    makeConv("c3", "Personal Chat", 400),
    makeConv("c4", "Archived Work", 500, {
      archivedBy: [{ publicSignKey: "self-key" }],
    }),
  ];
  const baseParams = {
    folders: [workFolder],
    conversations: convs,
    selfPublicSignKey: "self-key",
    nameCache: new Map<string, string | null>(),
    isArchivedFn: isConversationArchived,
    isPinnedFn: isConversationPinned,
    getUnreadCountFn: () => 0,
    actions: sampleActions,
  };

  const allInWork = buildPaletteItems({
    ...baseParams,
    query: "",
    drilledFolder: workFolder,
  });
  assertEquals(
    allInWork.map((i) => (i.kind === "conversation" ? i.conversation.id : "")),
    ["c1", "c2"],
  );

  const filteredInWork = buildPaletteItems({
    ...baseParams,
    query: "design",
    drilledFolder: workFolder,
  });
  assertEquals(
    filteredInWork.map((i) =>
      i.kind === "conversation" ? i.conversation.id : ""
    ),
    ["c2"],
  );
});

Deno.test("stepPaletteIndex, clampPaletteIndex, and resolveFolderAfterConversationJump handle boundaries", () => {
  assertEquals(stepPaletteIndex(0, 1, 3), 1);
  assertEquals(stepPaletteIndex(2, 1, 3), 0);
  assertEquals(stepPaletteIndex(0, -1, 3), 2);
  assertEquals(stepPaletteIndex(0, 1, 0), 0);
  assertEquals(clampPaletteIndex(5, 3), 2);
  assertEquals(clampPaletteIndex(0, 0), 0);

  const folders = [
    makeFolder("f1", "Work", ["c1"]),
    makeFolder("f2", "Urgent", ["c1", "c2"]),
  ];
  assertEquals(
    resolveFolderAfterConversationJump({
      conversationId: "c1",
      isArchived: false,
      currentActiveFolderId: null,
      folders,
    }),
    { showArchived: false, activeFolderId: "f1" },
  );
  assertEquals(
    resolveFolderAfterConversationJump({
      conversationId: "c1",
      isArchived: false,
      currentActiveFolderId: "f2",
      folders,
    }),
    { showArchived: false, activeFolderId: "f2" },
  );
  assertEquals(
    resolveFolderAfterConversationJump({
      conversationId: "c3",
      isArchived: false,
      currentActiveFolderId: "f1",
      folders,
    }),
    { showArchived: false, activeFolderId: null },
  );
  assertEquals(
    resolveFolderAfterConversationJump({
      conversationId: "c4",
      isArchived: true,
      currentActiveFolderId: "f1",
      folders,
    }),
    { showArchived: true, activeFolderId: "f1" },
  );
});
