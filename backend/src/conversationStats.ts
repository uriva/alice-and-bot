import { query, transact, tx } from "./db.ts";

export const dayMs = 24 * 3600 * 1000;
export const weekMs = 7 * dayMs;
export const weeksShown = 12;
export const maxWeeks = 26;

// Only totals are ever stored or returned. A row says how many conversations a
// week carried and how many of those had an agent in them; it never names a
// person, a conversation, or a message.
export type WeeklyConversationCount = {
  weekStart: number;
  conversations: number;
  conversationsWithAgent: number;
  computedAt: number;
};

export type CountedParticipant = {
  id: string;
  webhook?: string | null;
};

export type CountedConversation = {
  updatedAt?: number | null;
  participants: CountedParticipant[];
};

// Weeks start on Monday at midnight UTC, so every reader sees the same buckets.
export const weekStartMs = (ms: number = Date.now()): number =>
  ms - (ms % dayMs) - ((new Date(ms).getUTCDay() + 6) % 7) * dayMs;

export const distinctParticipantCount = (
  participants: CountedParticipant[],
): number => new Set(participants.map((p) => p.id)).size;

// A conversation is real once more than one distinct party is in it, and it
// involves an agent when at least one party receives webhooks.
export const isRealConversation = (
  conversation: CountedConversation,
): boolean => distinctParticipantCount(conversation.participants) > 1;

export const includesAgent = (conversation: CountedConversation): boolean =>
  conversation.participants.some((p) => Boolean(p.webhook));

export const countConversations = (
  conversations: CountedConversation[],
): Pick<
  WeeklyConversationCount,
  "conversations" | "conversationsWithAgent"
> => {
  const real = conversations.filter(isRealConversation);
  return {
    conversations: real.length,
    conversationsWithAgent: real.filter(includesAgent).length,
  };
};

// A conversation carries the time of its last message, so the week it falls in
// is the week it was actually used. InstantDB accepts only one range comparator
// per field, so load the matching timestamps first and fetch participants only
// for conversations inside this week.
const conversationsActiveInWeek = async (
  weekStart: number,
): Promise<CountedConversation[]> => {
  const { conversations } = await query({
    conversations: {
      $: { where: { updatedAt: { $gte: weekStart } }, fields: ["updatedAt"] },
    },
  });
  const boundedIds = conversations
    .filter((conversation) =>
      conversation.updatedAt != null &&
      conversation.updatedAt < weekStart + weekMs
    )
    .map(({ id }) => id);
  if (boundedIds.length === 0) return [];
  const { conversations: boundedConversations } = await query({
    conversations: {
      participants: { $: { fields: ["webhook"] } },
      $: { where: { id: { $in: boundedIds } }, fields: ["updatedAt"] },
    },
  });
  return boundedConversations;
};

// InstantDB ids are uuids, so each week gets the same uuid on every run: the
// roll-up rewrites its own row instead of piling up duplicates.
export const statsIdForWeek = async (weekStart: number): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`conversation-stats:${weekStart}`),
  );
  const bytes = Array.from(new Uint8Array(digest).slice(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${
    hex.slice(16, 20)
  }-${hex.slice(20)}`;
};

export const rollUpWeek = async (
  weekStart: number,
  nowMs: number = Date.now(),
): Promise<WeeklyConversationCount> => {
  const row: WeeklyConversationCount = {
    weekStart,
    ...countConversations(await conversationsActiveInWeek(weekStart)),
    computedAt: nowMs,
  };
  await transact(
    tx.conversationStats[await statsIdForWeek(weekStart)].update(row),
  );
  return row;
};

// Each run refreshes the running week and finalizes the week that just closed.
export const rollUpRecentWeeks = (
  { nowMs = Date.now(), weeks = 2 }: { nowMs?: number; weeks?: number } = {},
): Promise<WeeklyConversationCount[]> => {
  const currentWeekStart = weekStartMs(nowMs);
  return Promise.all(
    Array.from(
      { length: Math.max(weeks, 1) },
      (_, index) => currentWeekStart - index * weekMs,
    ).map((weekStart) => rollUpWeek(weekStart, nowMs)),
  );
};

export const readRecentStats = async (
  { nowMs = Date.now(), weeks = weeksShown }: {
    nowMs?: number;
    weeks?: number;
  } = {},
): Promise<WeeklyConversationCount[]> => {
  const currentWeekStart = weekStartMs(nowMs);
  const oldestWeekStart = currentWeekStart - (Math.max(weeks, 1) - 1) * weekMs;
  const { conversationStats } = await query({
    conversationStats: {
      $: { where: { weekStart: { $gte: oldestWeekStart } } },
    },
  });
  return conversationStats
    .filter(({ weekStart }) => weekStart <= currentWeekStart)
    .map((
      { weekStart, conversations, conversationsWithAgent, computedAt },
    ) => ({
      weekStart,
      conversations,
      conversationsWithAgent,
      computedAt,
    }))
    .sort((a, b) => a.weekStart - b.weekStart);
};
