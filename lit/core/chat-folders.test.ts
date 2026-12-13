import { assertEquals } from "@std/assert";
import {
  addConversationsToFolderList,
  type ChatFolder,
  chatFoldersQuery,
  countUnreadInFolder,
  diffConversationIds,
  filterConversationsByFolder,
  filterUnfolderedConversations,
  foldersContainingConversation,
  normalizeFolderName,
  sortChatFolders,
  toggleConversationInFolderList,
} from "./chat-folders.ts";

const makeFolder = (
  overrides: Partial<ChatFolder> & { id: string },
): ChatFolder => ({
  name: "Folder",
  order: 0,
  createdAt: 1000,
  conversationIds: [],
  ...overrides,
});

Deno.test("normalizeFolderName trims, collapses spaces, and caps length", () => {
  assertEquals(normalizeFolderName("  Work   Chats  "), "Work Chats");
  assertEquals(normalizeFolderName("   "), "");
  assertEquals(normalizeFolderName("a".repeat(60)).length, 40);
});

Deno.test("sortChatFolders sorts by order ascending then createdAt ascending", () => {
  const folders = [
    makeFolder({ id: "c", name: "C", order: 2, createdAt: 100 }),
    makeFolder({ id: "b", name: "B", order: 1, createdAt: 200 }),
    makeFolder({ id: "a", name: "A", order: 1, createdAt: 100 }),
  ];
  assertEquals(sortChatFolders(folders).map((f) => f.id), ["a", "b", "c"]);
});

Deno.test("filterConversationsByFolder returns all when folder is null and filters by membership otherwise", () => {
  const convs = [{ id: "c1" }, { id: "c2" }, { id: "c3" }];
  assertEquals(filterConversationsByFolder(convs, null), convs);
  const work = makeFolder({ id: "f1", conversationIds: ["c1", "c3"] });
  assertEquals(
    filterConversationsByFolder(convs, work).map((c) => c.id),
    ["c1", "c3"],
  );
});

Deno.test("filterUnfolderedConversations excludes conversations belonging to any folder", () => {
  const convs = [{ id: "c1" }, { id: "c2" }, { id: "c3" }];
  assertEquals(filterUnfolderedConversations(convs, []), convs);
  const folders = [
    makeFolder({ id: "f1", conversationIds: ["c1"] }),
    makeFolder({ id: "f2", conversationIds: ["c3"] }),
  ];
  assertEquals(
    filterUnfolderedConversations(convs, folders).map((c) => c.id),
    ["c2"],
  );
});

Deno.test("toggleConversationInFolderList and addConversationsToFolderList manage membership cleanly", () => {
  const folders = [
    makeFolder({ id: "f1", name: "Work", conversationIds: ["c1"] }),
    makeFolder({ id: "f2", name: "Bots", conversationIds: [] }),
  ];
  const added = toggleConversationInFolderList(folders, "f1", "c2");
  assertEquals(added[0].conversationIds, ["c1", "c2"]);
  assertEquals(added[1].conversationIds, []);

  const removed = toggleConversationInFolderList(added, "f1", "c1");
  assertEquals(removed[0].conversationIds, ["c2"]);

  const bulkAdded = addConversationsToFolderList(removed, "f2", [
    "c1",
    "c2",
    "c1",
  ]);
  assertEquals(bulkAdded[1].conversationIds, ["c1", "c2"]);
  assertEquals(
    foldersContainingConversation(bulkAdded, "c2").map((f) => f.id),
    ["f1", "f2"],
  );
});

Deno.test("countUnreadInFolder counts only unread non-archived chats inside the folder", () => {
  const folder = makeFolder({ id: "f1", conversationIds: ["c1", "c2", "c3"] });
  const convs = [
    { id: "c1", archived: false, unread: true },
    { id: "c2", archived: true, unread: true },
    { id: "c3", archived: false, unread: false },
    { id: "c4", archived: false, unread: true },
  ];
  assertEquals(
    countUnreadInFolder(
      folder,
      convs,
      (c) => c.archived,
      (c) => c.unread,
    ),
    1,
  );
});

Deno.test("diffConversationIds computes additions and removals", () => {
  assertEquals(diffConversationIds(["a", "b"], ["b", "c"]), {
    toAdd: ["c"],
    toRemove: ["a"],
  });
});

Deno.test("chatFoldersQuery filters by ownerEmail and fetches conversation ids", () => {
  const q = chatFoldersQuery("user@identity.aliceandbot.internal");
  assertEquals(q.chatFolders.$.where, {
    ownerEmail: "user@identity.aliceandbot.internal",
  });
  assertEquals(q.chatFolders.conversations.$.fields, ["id"]);
});
