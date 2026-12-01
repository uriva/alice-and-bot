import { id, tx } from "@instantdb/core";
import { unique } from "@uri/gamla";
import type { Credentials } from "../../protocol/src/clientApi.ts";
import { instantEmailFromPublicSignKey } from "../../protocol/src/instantAuth.ts";
import {
  accessDb,
  ensureInstantAuth,
  subscribeAuthedQuery,
} from "./instant-client.ts";

export type ChatFolder = {
  id: string;
  name: string;
  order: number;
  createdAt: number;
  conversationIds: string[];
};

export const maxFolderNameLength = 40;
export const chatFoldersCacheKey = "alicebot_chat_folders_cache";

export const normalizeFolderName = (raw: string): string =>
  raw.trim().replace(/\s+/g, " ").slice(0, maxFolderNameLength);

export const sortChatFolders = (folders: readonly ChatFolder[]): ChatFolder[] =>
  [...folders].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

export const filterConversationsByFolder = <T extends { id: string }>(
  convs: readonly T[],
  folder: ChatFolder | null,
): T[] => {
  if (!folder) return [...convs];
  const ids = new Set(folder.conversationIds);
  return convs.filter((c) => ids.has(c.id));
};

export const filterUnfolderedConversations = <T extends { id: string }>(
  convs: readonly T[],
  folders: readonly ChatFolder[],
): T[] => {
  if (folders.length === 0) return [...convs];
  const inAnyFolder = new Set(folders.flatMap((f) => f.conversationIds));
  return convs.filter((c) => !inAnyFolder.has(c.id));
};

export const foldersContainingConversation = (
  folders: readonly ChatFolder[],
  conversationId: string,
): ChatFolder[] =>
  folders.filter((f) => f.conversationIds.includes(conversationId));

export const isConversationInFolder = (
  folder: ChatFolder,
  conversationId: string,
): boolean => folder.conversationIds.includes(conversationId);

export const toggleConversationInFolderList = (
  folders: readonly ChatFolder[],
  folderId: string,
  conversationId: string,
): ChatFolder[] =>
  folders.map((folder) => {
    if (folder.id !== folderId) return folder;
    const exists = folder.conversationIds.includes(conversationId);
    return {
      ...folder,
      conversationIds: exists
        ? folder.conversationIds.filter((cid) => cid !== conversationId)
        : unique([...folder.conversationIds, conversationId]),
    };
  });

export const addConversationsToFolderList = (
  folders: readonly ChatFolder[],
  folderId: string,
  conversationIds: readonly string[],
): ChatFolder[] =>
  folders.map((folder) =>
    folder.id === folderId
      ? {
        ...folder,
        conversationIds: unique([
          ...folder.conversationIds,
          ...conversationIds,
        ]),
      }
      : folder
  );

export const countUnreadInFolder = <T extends { id: string }>(
  folder: ChatFolder,
  convs: readonly T[] | null,
  isArchivedFn: (conv: T) => boolean,
  isUnreadFn: (conv: T) => boolean,
): number => {
  if (!convs) return 0;
  const ids = new Set(folder.conversationIds);
  return convs.filter(
    (c) => ids.has(c.id) && !isArchivedFn(c) && isUnreadFn(c),
  ).length;
};

export const diffConversationIds = (
  prev: readonly string[],
  next: readonly string[],
): { toAdd: string[]; toRemove: string[] } => {
  const prevSet = new Set(prev);
  const nextSet = new Set(next);
  return {
    toAdd: unique([...next]).filter((cid) => !prevSet.has(cid)),
    toRemove: unique([...prev]).filter((cid) => !nextSet.has(cid)),
  };
};

const isChatFolderRecord = (value: unknown): value is ChatFolder =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  "name" in value &&
  typeof value.name === "string" &&
  "order" in value &&
  typeof value.order === "number" &&
  "createdAt" in value &&
  typeof value.createdAt === "number" &&
  "conversationIds" in value &&
  Array.isArray(value.conversationIds) &&
  value.conversationIds.every((cid: unknown) => typeof cid === "string");

export const readCachedChatFolders = (
  publicSignKey: string,
): ChatFolder[] => {
  try {
    const raw = globalThis.localStorage?.getItem(chatFoldersCacheKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "publicSignKey" in parsed &&
      parsed.publicSignKey === publicSignKey &&
      "folders" in parsed &&
      Array.isArray(parsed.folders)
    ) {
      return sortChatFolders(parsed.folders.filter(isChatFolderRecord));
    }
  } catch {
    // ignore corrupted cache
  }
  return [];
};

export const writeCachedChatFolders = (
  publicSignKey: string,
  folders: readonly ChatFolder[],
): void => {
  try {
    if (!globalThis.localStorage?.getItem("alicebot_credentials")) return;
    globalThis.localStorage.setItem(
      chatFoldersCacheKey,
      JSON.stringify({ publicSignKey, folders }),
    );
  } catch {
    // ignore quota errors
  }
};

const conversationIdFields: ("id")[] = ["id"];

export const chatFoldersQuery = (ownerEmail: string) => ({
  chatFolders: {
    $: { where: { ownerEmail } },
    conversations: {
      $: { fields: conversationIdFields },
    },
  },
});

export const subscribeChatFolders = (
  credentials: Credentials,
  onChange: (folders: ChatFolder[]) => void,
): () => void => {
  const state: { cancelled: boolean; innerUnsub: (() => void) | null } = {
    cancelled: false,
    innerUnsub: null,
  };
  instantEmailFromPublicSignKey(credentials.publicSignKey)
    .then((ownerEmail) => {
      if (state.cancelled) return;
      state.innerUnsub = subscribeAuthedQuery(
        credentials,
        chatFoldersQuery(ownerEmail),
        ({ data, error }) => {
          if (error || !data?.chatFolders) return;
          const mapped: ChatFolder[] = data.chatFolders.map((row) => ({
            id: row.id,
            name: row.name,
            order: row.order ?? row.createdAt,
            createdAt: row.createdAt,
            conversationIds: (row.conversations ?? []).map((c) => c.id),
          }));
          onChange(sortChatFolders(mapped));
        },
      );
    })
    .catch(() => {});
  return () => {
    state.cancelled = true;
    state.innerUnsub?.();
    state.innerUnsub = null;
  };
};

export const generateFolderId = (): string => id();

export const createChatFolderInDb = async ({
  folderId,
  name,
  order,
  createdAt,
  conversationIds,
  profileId,
  credentials,
}: {
  folderId: string;
  name: string;
  order: number;
  createdAt: number;
  conversationIds: readonly string[];
  profileId?: string;
  credentials: Credentials;
}): Promise<void> => {
  const ownerEmail = await instantEmailFromPublicSignKey(
    credentials.publicSignKey,
  );
  await ensureInstantAuth(credentials);
  const base = tx.chatFolders[folderId].update({
    name,
    ownerEmail,
    order,
    createdAt,
  });
  const ops = [
    base,
    ...(profileId ? [tx.chatFolders[folderId].link({ owner: profileId })] : []),
    ...unique([...conversationIds]).map((convId) =>
      tx.chatFolders[folderId].link({ conversations: convId })
    ),
  ];
  await accessDb().transact(ops);
};

export const updateChatFolderInDb = async ({
  folderId,
  name,
  toAdd,
  toRemove,
  credentials,
}: {
  folderId: string;
  name: string;
  toAdd: readonly string[];
  toRemove: readonly string[];
  credentials: Credentials;
}): Promise<void> => {
  const ownerEmail = await instantEmailFromPublicSignKey(
    credentials.publicSignKey,
  );
  await ensureInstantAuth(credentials);
  const ops = [
    tx.chatFolders[folderId].update({ name, ownerEmail }),
    ...unique([...toAdd]).map((convId) =>
      tx.chatFolders[folderId].link({ conversations: convId })
    ),
    ...unique([...toRemove]).map((convId) =>
      tx.chatFolders[folderId].unlink({ conversations: convId })
    ),
  ];
  await accessDb().transact(ops);
};

export const deleteChatFolderInDb = async ({
  folderId,
  credentials,
}: {
  folderId: string;
  credentials: Credentials;
}): Promise<void> => {
  await ensureInstantAuth(credentials);
  await accessDb().transact(tx.chatFolders[folderId].delete());
};

export const setConversationFolderMembershipInDb = async ({
  folderId,
  conversationId,
  member,
  credentials,
}: {
  folderId: string;
  conversationId: string;
  member: boolean;
  credentials: Credentials;
}): Promise<void> => {
  await ensureInstantAuth(credentials);
  await accessDb().transact(
    member
      ? tx.chatFolders[folderId].link({ conversations: conversationId })
      : tx.chatFolders[folderId].unlink({ conversations: conversationId }),
  );
};
