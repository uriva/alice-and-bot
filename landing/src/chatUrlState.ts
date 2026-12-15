export type ChatView = "chats" | "new_chat" | "identity";

export type ChatUrlState = {
  view: ChatView;
  conversationId: string | null;
  showArchived: boolean;
};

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
