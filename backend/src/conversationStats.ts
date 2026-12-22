import { empty } from "@uri/gamla";
import { query, transact, tx } from "./db.ts";

export const dayMs = 24 * 3600 * 1000;
export const weekMs = 7 * dayMs;
export const weeksShown = 12;
export const maxWeeks = 26;

const messagePageSize = 10_000;
const participantChunkSize = 200;

// Only totals are ever stored or returned. A row says how many conversations a
// week carried, how many of those had an agent, and how many different people
// and agents took part; it never names a person, a conversation, or a message.
export type WeeklyConversationCount = {
  weekStart: number;
  conversations: number;
  conversationsWithAgent: number;
  people?: number;
  agents?: number;
  computedAt: number;
};

export type CountedParticipant = {
  id: string;
  webhook?: string | null;
  kind?: string | null;
  name?: string | null;
};

export type CountedConversation = {
  title?: string | null;
  updatedAt?: number | null;
  participants: CountedParticipant[];
};

export type MessagePageCursor = { upperBound: number; inclusive: boolean };

export type TimedMessage = {
  timestamp: number;
  conversation?: { id: string } | null;
};

type CountedConversationWithId = CountedConversation & { id: string };

const isMissingSchemaAttrError = (err: unknown): boolean =>
  err instanceof Error &&
  err.message.includes("Attributes are missing in your schema");

// Weeks start on Monday at midnight UTC, so every reader sees the same buckets.
export const weekStartMs = (ms: number = Date.now()): number =>
  ms - (ms % dayMs) - ((new Date(ms).getUTCDay() + 6) % 7) * dayMs;

export const distinctParticipantCount = (
  participants: CountedParticipant[],
): number => new Set(participants.map((p) => p.id)).size;

// A participant that declared itself wins; anything older is judged by whether
// it receives webhooks, which is how the server has always recognised agents.
export const isAgentParticipant = (participant: CountedParticipant): boolean =>
  participant.kind === "agent" ||
  (participant.kind !== "person" && Boolean(participant.webhook));

const syntheticTestParticipants = new Set(["ChoiceBot", "Customer"]);

export const includesAgent = (conversation: CountedConversation): boolean =>
  conversation.participants.some(isAgentParticipant);

export const isSyntheticTestConversation = (
  conversation: CountedConversation,
): boolean =>
  conversation.title === "Shipping Choice" &&
  !includesAgent(conversation) &&
  conversation.participants.length > 0 &&
  conversation.participants.every(({ name }) =>
    Boolean(name && syntheticTestParticipants.has(name))
  );

// A conversation is real once more than one distinct party is in it, excluding
// automated synthetic test runs, and it involves an agent when at least one
// party is an agent.
export const isRealConversation = (
  conversation: CountedConversation,
): boolean =>
  distinctParticipantCount(conversation.participants) > 1 &&
  !isSyntheticTestConversation(conversation);

const distinctParticipants = (
  conversations: CountedConversation[],
): CountedParticipant[] =>
  Array.from(
    new Map(
      conversations.flatMap(({ participants }) =>
        participants.map(
          (participant): [string, CountedParticipant] => [
            participant.id,
            participant,
          ],
        )
      ),
    ).values(),
  );

export const countConversations = (
  conversations: CountedConversation[],
): Pick<
  WeeklyConversationCount,
  "conversations" | "conversationsWithAgent" | "people" | "agents"
> => {
  const real = conversations.filter(isRealConversation);
  const participants = distinctParticipants(real);
  return {
    conversations: real.length,
    conversationsWithAgent: real.filter(includesAgent).length,
    people:
      participants.filter((participant) => !isAgentParticipant(participant))
        .length,
    agents: participants.filter(isAgentParticipant).length,
  };
};

const weekBucketStart = (timestamp: number, rangeStart: number): number =>
  rangeStart + Math.floor((timestamp - rangeStart) / weekMs) * weekMs;

export const addMessagesToWeekBuckets = (
  buckets: Map<number, Set<string>>,
  messages: TimedMessage[],
  rangeStart: number,
  rangeEnd: number,
): Map<number, Set<string>> =>
  messages
    .filter(({ timestamp }) => timestamp >= rangeStart && timestamp < rangeEnd)
    .reduce((acc, { timestamp, conversation }) => {
      if (!conversation?.id) return acc;
      const bucket = weekBucketStart(timestamp, rangeStart);
      const ids = acc.get(bucket);
      return acc.set(
        bucket,
        ids ? ids.add(conversation.id) : new Set([conversation.id]),
      );
    }, buckets);

export const nextMessageCursor = (
  page: TimedMessage[],
  rangeStart: number,
  pageSize = messagePageSize,
): MessagePageCursor | null => {
  if (page.length < pageSize) return null;
  const oldest = page[page.length - 1].timestamp;
  if (oldest < rangeStart) return null;
  return {
    upperBound: oldest,
    inclusive: oldest < page[0].timestamp,
  };
};

// InstantDB only honors one range comparator per field (and `and` range
// intersections scan slowly), so page messages descending from rangeEnd with a
// single upper bound until we cross rangeStart. Only conversations with at
// least one message inside a week are bucketed into that week.
const fetchMessagePage = async (
  { upperBound, inclusive }: MessagePageCursor,
): Promise<TimedMessage[]> => {
  const { messages } = await query({
    messages: {
      $: {
        where: {
          timestamp: inclusive ? { $lte: upperBound } : { $lt: upperBound },
        },
        order: { timestamp: "desc" },
        limit: messagePageSize,
        fields: ["timestamp"],
      },
      conversation: { $: { fields: ["id"] } },
    },
  });
  return messages;
};

const scanActiveConversationIdsByWeek = async (
  rangeStart: number,
  rangeEnd: number,
  cursor: MessagePageCursor = { upperBound: rangeEnd, inclusive: false },
  buckets: Map<number, Set<string>> = new Map(),
): Promise<Map<number, Set<string>>> => {
  const page = await fetchMessagePage(cursor);
  const updated = addMessagesToWeekBuckets(
    buckets,
    page,
    rangeStart,
    rangeEnd,
  );
  const next = nextMessageCursor(page, rangeStart);
  return next
    ? scanActiveConversationIdsByWeek(rangeStart, rangeEnd, next, updated)
    : updated;
};

const chunkArray = <T>(items: T[], size: number): T[][] =>
  Array.from(
    { length: Math.ceil(items.length / size) },
    (_, index) => items.slice(index * size, (index + 1) * size),
  );

const fetchConversationChunk = (
  ids: string[],
): Promise<{ conversations: CountedConversationWithId[] }> =>
  query({
    conversations: {
      participants: { $: { fields: ["webhook", "kind", "name"] } },
      $: { where: { id: { $in: ids } }, fields: ["id", "title"] },
    },
  }).catch((err) => {
    if (!isMissingSchemaAttrError(err)) throw err;
    return query({
      conversations: {
        participants: { $: { fields: ["webhook", "name"] } },
        $: { where: { id: { $in: ids } }, fields: ["id", "title"] },
      },
    });
  });

const fetchConversationsById = async (
  ids: string[],
): Promise<Map<string, CountedConversation>> => {
  if (empty(ids)) return new Map();
  const pages = await Promise.all(
    chunkArray(ids, participantChunkSize).map(fetchConversationChunk),
  );
  return new Map(
    pages.flatMap(({ conversations }) =>
      conversations.map(
        (conversation): [string, CountedConversation] => [
          conversation.id,
          conversation,
        ],
      )
    ),
  );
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

const writeWeekStats = async (
  row: WeeklyConversationCount,
): Promise<WeeklyConversationCount> => {
  const statsId = await statsIdForWeek(row.weekStart);
  await transact(tx.conversationStats[statsId].update(row)).catch((err) => {
    if (!isMissingSchemaAttrError(err)) throw err;
    return transact(tx.conversationStats[statsId].update({
      weekStart: row.weekStart,
      conversations: row.conversations,
      conversationsWithAgent: row.conversationsWithAgent,
      computedAt: row.computedAt,
    }));
  });
  return row;
};

const rollUpWeekRange = async (
  weekStarts: number[],
  nowMs: number,
): Promise<WeeklyConversationCount[]> => {
  const rangeStart = Math.min(...weekStarts);
  const rangeEnd = Math.max(...weekStarts) + weekMs;
  const buckets = await scanActiveConversationIdsByWeek(rangeStart, rangeEnd);
  const allIds = Array.from(
    new Set(Array.from(buckets.values()).flatMap((ids) => Array.from(ids))),
  );
  const conversationsById = await fetchConversationsById(allIds);
  return Promise.all(
    weekStarts.map((weekStart) => {
      const weekConversations = Array.from(buckets.get(weekStart) ?? [])
        .flatMap((conversationId) => {
          const conversation = conversationsById.get(conversationId);
          return conversation ? [conversation] : [];
        });
      return writeWeekStats({
        weekStart,
        ...countConversations(weekConversations),
        computedAt: nowMs,
      });
    }),
  );
};

export const rollUpWeek = async (
  weekStart: number,
  nowMs: number = Date.now(),
): Promise<WeeklyConversationCount> => {
  const [row] = await rollUpWeekRange([weekStart], nowMs);
  return row;
};

// Each run refreshes the running week and finalizes the week that just closed.
export const rollUpRecentWeeks = (
  { nowMs = Date.now(), weeks = 2 }: { nowMs?: number; weeks?: number } = {},
): Promise<WeeklyConversationCount[]> => {
  const currentWeekStart = weekStartMs(nowMs);
  const weekStarts = Array.from(
    { length: Math.max(weeks, 1) },
    (_, index) => currentWeekStart - index * weekMs,
  );
  return rollUpWeekRange(weekStarts, nowMs);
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
      {
        weekStart,
        conversations,
        conversationsWithAgent,
        people,
        agents,
        computedAt,
      },
    ) => ({
      weekStart,
      conversations,
      conversationsWithAgent,
      ...(people !== undefined ? { people } : {}),
      ...(agents !== undefined ? { agents } : {}),
      computedAt,
    }))
    .sort((a, b) => a.weekStart - b.weekStart);
};
