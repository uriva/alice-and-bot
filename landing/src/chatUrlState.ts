import {
  parseRoomInvite,
  type RoomInvitePayload,
} from "../../protocol/src/roomInvite.ts";

export type ChatView = "chats" | "new_chat" | "identity";

export type ChatUrlState = {
  view: ChatView;
  conversationId: string | null;
  showArchived: boolean;
};

export type ChatConversationHistoryState = {
  readonly chatHasListBack: true;
};

export const chatConversationHistoryState: ChatConversationHistoryState = {
  chatHasListBack: true,
};

export const hasChatListBackState = (state: unknown): boolean =>
  typeof state === "object" &&
  state !== null &&
  "chatHasListBack" in state &&
  state.chatHasListBack === true;

export type InitialHistoryPlan =
  | { kind: "noop" }
  | { kind: "push"; chatUrl: string }
  | { kind: "replace_then_push"; listUrl: string; chatUrl: string };

export const parseChatUrlState = (
  query: Record<string, string | undefined>,
  lastConversationId: string | null = null,
): ChatUrlState => {
  const rawView = query["view"];
  if (rawView === "identity" || rawView === "new_chat") {
    return { view: rawView, conversationId: null, showArchived: false };
  }
  return {
    view: "chats",
    conversationId: query["c"] || lastConversationId,
    showArchived: query["archived"] === "1",
  };
};

export const buildChatUrl = ({
  basePath,
  currentSearch,
  view,
  conversationId,
  showArchived,
}: {
  basePath: string;
  currentSearch: string;
  view: ChatView;
  conversationId: string | null;
  showArchived: boolean;
}): string => {
  const params = new URLSearchParams(currentSearch);
  params.delete("chatWith");
  params.delete("topic");
  params.delete("login");
  params.delete("newRoom");
  params.delete("roomTitle");
  if (view === "identity" || view === "new_chat") {
    params.set("view", view);
    params.delete("c");
    params.delete("archived");
  } else {
    params.delete("view");
    if (showArchived) params.set("archived", "1");
    else params.delete("archived");
    if (conversationId) params.set("c", conversationId);
    else params.delete("c");
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
};

export const planInitialConversationHistory = ({
  basePath,
  currentUrl,
  currentSearch,
  conversationId,
  showArchived,
  historyState,
}: {
  basePath: string;
  currentUrl: string;
  currentSearch: string;
  conversationId: string | null;
  showArchived: boolean;
  historyState: unknown;
}): InitialHistoryPlan => {
  if (!conversationId) return { kind: "noop" };
  const chatUrl = buildChatUrl({
    basePath,
    currentSearch,
    view: "chats",
    conversationId,
    showArchived,
  });
  if (hasChatListBackState(historyState) && currentUrl === chatUrl) {
    return { kind: "noop" };
  }
  const listUrl = buildChatUrl({
    basePath,
    currentSearch,
    view: "chats",
    conversationId: null,
    showArchived,
  });
  return currentUrl === listUrl
    ? { kind: "push", chatUrl }
    : { kind: "replace_then_push", listUrl, chatUrl };
};

const pairFragmentPattern = /^#?pair=(pair-[0-9a-f]{24,})$/i;

export const parsePairFragment = (hash: string): string | null => {
  if (!hash) return null;
  try {
    const match = decodeURIComponent(hash.trim()).match(pairFragmentPattern);
    return match ? match[1] : null;
  } catch {
    return null;
  }
};

const joinFragmentPattern = /^#join=[A-Za-z0-9_-]+$/;

export const parseJoinFragment = (hash: string): RoomInvitePayload | null => {
  if (!hash) return null;
  try {
    const decoded = decodeURIComponent(hash.trim());
    if (!joinFragmentPattern.test(decoded)) return null;
    return parseRoomInvite(decoded);
  } catch {
    return null;
  }
};
