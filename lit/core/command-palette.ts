import { resolveConversationDisplayName } from "../components/utils.ts";
import {
  type ChatFolder,
  countUnreadInFolder,
  filterConversationsByFolder,
  foldersContainingConversation,
} from "./chat-folders.ts";
import { type Conversation, sortConversations } from "./subscriptions.ts";

export type CommandPaletteActionId =
  | "new-room"
  | "new-chat"
  | "new-folder"
  | "toggle-mute-active"
  | "toggle-archived"
  | "settings"
  | "toggle-dark"
  | "shortcuts";

export type CommandPaletteAction = {
  id: CommandPaletteActionId;
  label: string;
  keywords: readonly string[];
  shortcutKeys?: readonly string[];
};

export type CommandPaletteFolderItem = {
  kind: "folder";
  folder: ChatFolder;
  chatCount: number;
  unreadCount: number;
};

export type CommandPaletteConversationItem = {
  kind: "conversation";
  conversation: Conversation;
  displayName: string;
  folderNames: readonly string[];
  archived: boolean;
  pinned: boolean;
  unreadCount: number;
};

export type CommandPaletteActionItem = {
  kind: "action";
  action: CommandPaletteAction;
};

export type CommandPaletteItem =
  | CommandPaletteFolderItem
  | CommandPaletteConversationItem
  | CommandPaletteActionItem;

export type PaletteMatchSegment = {
  text: string;
  matched: boolean;
};

const wordBoundaryChar = /[\s\-_/.,:@()[\]]/;

const tokenizeQuery = (query: string): string[] =>
  query.trim().toLowerCase().split(/\s+/).filter((t) => t.length > 0);

const scoreTokenInText = (lowerText: string, token: string): number => {
  if (!token) return 0;
  if (lowerText === token) return 4;
  if (lowerText.startsWith(token)) return 3;
  const idx = lowerText.indexOf(token);
  if (idx === -1) return 0;
  return idx > 0 && wordBoundaryChar.test(lowerText[idx - 1]) ? 2 : 1;
};

export const scoreQueryAgainstFields = (
  fields: readonly string[],
  query: string,
): number => {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return 1;
  const lowerFields = fields.map((f) => f.toLowerCase());
  const tokenScores = tokens.map((token) =>
    Math.max(0, ...lowerFields.map((f) => scoreTokenInText(f, token)))
  );
  if (tokenScores.some((s) => s === 0)) return 0;
  const primary = lowerFields[0] ?? "";
  const fullQuery = query.trim().toLowerCase();
  const primaryBonus = scoreTokenInText(primary, fullQuery) >= 3 ? 2 : 0;
  return tokenScores.reduce((sum, s) => sum + s, 0) + primaryBonus;
};

const findHighlightSpan = (
  lowerText: string,
  query: string,
): { start: number; length: number } | null => {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return null;
  const directIdx = lowerText.indexOf(trimmed);
  if (directIdx !== -1) return { start: directIdx, length: trimmed.length };
  const firstTokenMatch = tokenizeQuery(query)
    .map((token) => ({ start: lowerText.indexOf(token), length: token.length }))
    .find((m) => m.start !== -1);
  return firstTokenMatch ?? null;
};

export const highlightMatchSegments = (
  text: string,
  query: string,
): PaletteMatchSegment[] => {
  const span = findHighlightSpan(text.toLowerCase(), query);
  if (!span) return [{ text, matched: false }];
  const before = text.slice(0, span.start);
  const match = text.slice(span.start, span.start + span.length);
  const after = text.slice(span.start + span.length);
  return [
    ...(before ? [{ text: before, matched: false }] : []),
    { text: match, matched: true },
    ...(after ? [{ text: after, matched: false }] : []),
  ];
};

const rankByScore = <T>(
  items: readonly T[],
  scoreFn: (item: T) => number,
  hasQuery: boolean,
): T[] => {
  if (!hasQuery) return [...items];
  return items
    .map((item, index) => ({ item, score: scoreFn(item), index }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
};

export const filterFoldersByQuery = (
  folders: readonly ChatFolder[],
  query: string,
): ChatFolder[] => {
  const hasQuery = query.trim().length > 0;
  return rankByScore(
    folders,
    (folder) => scoreQueryAgainstFields([folder.name], query),
    hasQuery,
  );
};

const conversationSearchFields = (
  conv: Conversation,
  displayName: string,
  selfPublicSignKey: string,
  nameCache: Map<string, string | null>,
): string[] => [
  displayName,
  ...conv.participants
    .filter((p) => p.publicSignKey !== selfPublicSignKey)
    .map((p) => nameCache.get(p.publicSignKey) ?? p.name ?? "")
    .filter((n) => n.length > 0),
];

export type BuildPaletteItemsParams = {
  query: string;
  drilledFolder: ChatFolder | null;
  folders: readonly ChatFolder[];
  conversations: readonly Conversation[];
  selfPublicSignKey: string;
  nameCache: Map<string, string | null>;
  isArchivedFn: (conv: Conversation) => boolean;
  isPinnedFn: (conv: Conversation) => boolean;
  getUnreadCountFn: (conv: Conversation) => number;
  actions: readonly CommandPaletteAction[];
};

const toConversationItem = (
  conv: Conversation,
  {
    selfPublicSignKey,
    nameCache,
    folders,
    isArchivedFn,
    isPinnedFn,
    getUnreadCountFn,
  }: BuildPaletteItemsParams,
): CommandPaletteConversationItem => ({
  kind: "conversation",
  conversation: conv,
  displayName: resolveConversationDisplayName(
    conv,
    selfPublicSignKey,
    nameCache,
  ),
  folderNames: foldersContainingConversation(folders, conv.id).map((f) =>
    f.name
  ),
  archived: isArchivedFn(conv),
  pinned: isPinnedFn(conv),
  unreadCount: getUnreadCountFn(conv),
});

const toFolderItem = (
  folder: ChatFolder,
  activeConvs: readonly Conversation[],
  { conversations, isArchivedFn, getUnreadCountFn }: BuildPaletteItemsParams,
): CommandPaletteFolderItem => {
  const idSet = new Set(folder.conversationIds);
  return {
    kind: "folder",
    folder,
    chatCount: activeConvs.filter((c) => idSet.has(c.id)).length,
    unreadCount: countUnreadInFolder(
      folder,
      conversations,
      isArchivedFn,
      (c) => getUnreadCountFn(c) > 0,
    ),
  };
};

export const buildPaletteItems = (
  params: BuildPaletteItemsParams,
): CommandPaletteItem[] => {
  const { query, drilledFolder, folders, conversations, isArchivedFn } = params;
  const hasQuery = query.trim().length > 0;
  const activeConvs = sortConversations(
    conversations.filter((c) => !isArchivedFn(c)),
  );

  const scoreConvItem = (item: CommandPaletteConversationItem) =>
    scoreQueryAgainstFields(
      conversationSearchFields(
        item.conversation,
        item.displayName,
        params.selfPublicSignKey,
        params.nameCache,
      ),
      query,
    );

  if (drilledFolder) {
    const folderConvs = filterConversationsByFolder(activeConvs, drilledFolder)
      .map((conv) => toConversationItem(conv, params));
    return rankByScore(folderConvs, scoreConvItem, hasQuery);
  }

  const folderItems = filterFoldersByQuery(folders, query).map((folder) =>
    toFolderItem(folder, activeConvs, params)
  );

  const activeItems = rankByScore(
    activeConvs.map((conv) => toConversationItem(conv, params)),
    scoreConvItem,
    hasQuery,
  );

  const archivedItems = hasQuery
    ? rankByScore(
      sortConversations(conversations.filter(isArchivedFn)).map((conv) =>
        toConversationItem(conv, params)
      ),
      scoreConvItem,
      true,
    )
    : [];

  const actionItems: CommandPaletteActionItem[] = hasQuery
    ? rankByScore(
      params.actions,
      (action) =>
        scoreQueryAgainstFields([action.label, ...action.keywords], query),
      true,
    ).map((action) => ({ kind: "action", action }))
    : [];

  return [...folderItems, ...activeItems, ...archivedItems, ...actionItems];
};

export const stepPaletteIndex = (
  current: number,
  delta: number,
  count: number,
): number => count <= 0 ? 0 : (current + delta + count) % count;

export const clampPaletteIndex = (current: number, count: number): number =>
  count <= 0 ? 0 : Math.max(0, Math.min(current, count - 1));

export const resolveFolderAfterConversationJump = ({
  conversationId,
  isArchived,
  currentActiveFolderId,
  folders,
}: {
  conversationId: string;
  isArchived: boolean;
  currentActiveFolderId: string | null;
  folders: readonly ChatFolder[];
}): { showArchived: boolean; activeFolderId: string | null } => {
  if (isArchived) {
    return { showArchived: true, activeFolderId: currentActiveFolderId };
  }
  const currentFolder = currentActiveFolderId
    ? folders.find((f) => f.id === currentActiveFolderId)
    : null;
  if (currentFolder && currentFolder.conversationIds.includes(conversationId)) {
    return { showArchived: false, activeFolderId: currentFolder.id };
  }
  const containing = foldersContainingConversation(folders, conversationId);
  return {
    showArchived: false,
    activeFolderId: containing.length > 0 ? containing[0].id : null,
  };
};
