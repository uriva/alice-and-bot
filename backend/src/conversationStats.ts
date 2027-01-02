import { empty } from "@uri/gamla";
import { query, transact, tx } from "./db.ts";

export const dayMs = 24 * 3600 * 1000;
export const weekMs = 7 * dayMs;
export const weeksShown = 12;
export const maxWeeks = 26;
export const rollUpDefaultWeeks = 5;
export const maxRecomputeWeeks = 12;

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
  multiPersonAgentConversations?: number;
  multiPersonAgents?: number;
  independentAgents?: number;
  independentMultiPersonAgents?: number;
  independentAgentPeople?: number;
  computedAt: number;
};

export type CountedParticipant = {
  id: string;
  webhook?: string | null;
  kind?: string | null;
  name?: string | null;
};

export type CountedConversation = {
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

const normalizeParticipantName = (name?: string | null) =>
  name?.trim().toLowerCase() ?? "";

const bridgeHumanNamePattern =
  /^(?:wa-|tg-|anonymous$|[^\s@]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$)/;

export const isBridgeHumanIdentity = (
  participant: CountedParticipant,
): boolean =>
  !participant.webhook?.trim() &&
  bridgeHumanNamePattern.test(normalizeParticipantName(participant.name));

// A participant that declared itself wins; anything older is judged by whether
// it receives webhooks, which is how the server has always recognised agents.
// Webhookless Prompt2Bot bridge humans (wa-*, tg-*, anonymous, email addresses)
// still count as people even when created with the default "agent" kind.
export const isAgentParticipant = (participant: CountedParticipant): boolean =>
  !isBridgeHumanIdentity(participant) &&
  (participant.kind === "agent" ||
    (participant.kind !== "person" && Boolean(participant.webhook)));

const webhookHostname = (webhook: string | null | undefined): string | null => {
  if (!webhook) return null;
  try {
    return new URL(webhook).hostname.toLowerCase();
  } catch {
    return null;
  }
};

export const isPrompt2BotAgent = (participant: CountedParticipant): boolean => {
  if (!isAgentParticipant(participant)) return false;
  const host = webhookHostname(participant.webhook);
  return host === "prompt2bot.com" ||
    Boolean(host?.endsWith(".prompt2bot.com"));
};

export const isIndependentAgent = (
  participant: CountedParticipant,
): boolean =>
  isAgentParticipant(participant) && !isPrompt2BotAgent(participant);

// A conversation is real once more than one distinct party is in it, and it
// involves an agent when at least one party is an agent.
export const isRealConversation = (
  conversation: CountedConversation,
): boolean => distinctParticipantCount(conversation.participants) > 1;

export const includesAgent = (conversation: CountedConversation): boolean =>
  conversation.participants.some(isAgentParticipant);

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

const minCrossRoomAgentStemLength = 4;

export const normalizeAgentNameStem = (name?: string | null) =>
  normalizeParticipantName(name).replace(/[\s_-]+\d+$/, "");

const agentNameStems = (
  participants: CountedParticipant[],
  minLength = 1,
) =>
  new Set(
    participants
      .map(({ name }) => normalizeAgentNameStem(name))
      .filter((stem) => stem.length >= minLength),
  );

const participantNameKey = ({ id, name }: CountedParticipant) => {
  const normalized = normalizeParticipantName(name);
  return normalized ? `name:${normalized}` : `id:${id}`;
};

const deduplicatePeopleByName = (
  participants: CountedParticipant[],
): CountedParticipant[] =>
  Array.from(
    participants
      .reduce((acc, participant) => {
        const key = participantNameKey(participant);
        const existing = acc.get(key);
        return existing && existing.id < participant.id
          ? acc
          : acc.set(key, participant);
      }, new Map<string, CountedParticipant>())
      .values(),
  );

const isMatchedAgentStem =
  (conversationStems: Set<string>, independentStems: Set<string>) =>
  ({ name }: CountedParticipant) => {
    const stem = normalizeAgentNameStem(name);
    return stem.length > 0 &&
      (conversationStems.has(stem) || independentStems.has(stem));
  };

const splitConversationParticipants = (independentAgentStems: Set<string>) =>
(
  conversation: CountedConversation,
) => {
  const unique = distinctParticipants([conversation]);
  const agents = unique.filter(isAgentParticipant);
  const conversationAgentStems = agentNameStems(agents);
  const people = deduplicatePeopleByName(
    unique.filter(
      (participant) =>
        !isAgentParticipant(participant) &&
        !isMatchedAgentStem(
          conversationAgentStems,
          independentAgentStems,
        )(participant),
    ),
  );
  return { people, agents };
};

const addIdsToMapSet = (
  map: Map<string, Set<string>>,
  key: string,
  values: string[],
): Map<string, Set<string>> => {
  const existing = map.get(key) ?? new Set<string>();
  values.forEach((value) => existing.add(value));
  return map.set(key, existing);
};

const agentFamilyKey = (agent: CountedParticipant): string | null => {
  const stem = normalizeAgentNameStem(agent.name);
  if (!stem) return null;
  return `${isPrompt2BotAgent(agent) ? "p2b" : "ind"}:${stem}`;
};

const findRoot = (parents: Map<string, string>, id: string): string => {
  const parent = parents.get(id);
  if (!parent || parent === id) return id;
  const root = findRoot(parents, parent);
  if (root !== parent) parents.set(id, root);
  return root;
};

const unionIds = (
  parents: Map<string, string>,
  sizes: Map<string, number>,
  firstId: string,
  secondId: string,
): Map<string, string> => {
  const firstRoot = findRoot(parents, firstId);
  const secondRoot = findRoot(parents, secondId);
  if (firstRoot === secondRoot) return parents;
  const firstSize = sizes.get(firstRoot) ?? 1;
  const secondSize = sizes.get(secondRoot) ?? 1;
  const [root, child] = firstSize >= secondSize
    ? [firstRoot, secondRoot]
    : [secondRoot, firstRoot];
  sizes.set(root, firstSize + secondSize);
  return parents.set(child, root);
};

const unionConversationAgents = (
  parents: Map<string, string>,
  sizes: Map<string, number>,
  agents: CountedParticipant[],
): Map<string, string> =>
  agents.reduce(
    ({ parents: nextParents, firstByKey }, agent) => {
      const key = agentFamilyKey(agent);
      if (!key) return { parents: nextParents, firstByKey };
      const firstId = firstByKey.get(key);
      return firstId
        ? {
          parents: unionIds(nextParents, sizes, firstId, agent.id),
          firstByKey,
        }
        : { parents: nextParents, firstByKey: firstByKey.set(key, agent.id) };
    },
    { parents, firstByKey: new Map<string, string>() },
  ).parents;

const canonicalAgentParents = (
  conversations: { agents: CountedParticipant[] }[],
): Map<string, string> => {
  const sizes = new Map<string, number>();
  return conversations.reduce(
    (parents, { agents }) => unionConversationAgents(parents, sizes, agents),
    new Map<string, string>(),
  );
};

const distinctCanonicalIds = (
  agents: CountedParticipant[],
  parents: Map<string, string>,
): string[] =>
  Array.from(new Set(agents.map(({ id }) => findRoot(parents, id))));

const peopleByCanonicalAgent = (
  conversations: {
    people: CountedParticipant[];
    agents: CountedParticipant[];
  }[],
  parents: Map<string, string>,
): Map<string, Set<string>> =>
  conversations.reduce(
    (acc, { people, agents }) => {
      const personIds = people.map(({ id }) => id);
      return agents.reduce(
        (inner, agent) =>
          addIdsToMapSet(inner, findRoot(parents, agent.id), personIds),
        acc,
      );
    },
    new Map<string, Set<string>>(),
  );

export const countConversations = (
  conversations: CountedConversation[],
): Required<Omit<WeeklyConversationCount, "weekStart" | "computedAt">> => {
  const real = conversations.filter(isRealConversation);
  const participants = distinctParticipants(real);
  const people = participants.filter((participant) =>
    !isAgentParticipant(participant)
  );
  const agents = participants.filter(isAgentParticipant);
  const independentAgentList = agents.filter(isIndependentAgent);
  const split = real.map(
    splitConversationParticipants(
      agentNameStems(independentAgentList, minCrossRoomAgentStemLength),
    ),
  );
  const agentParents = canonicalAgentParents(split);
  const canonicalAgents = distinctCanonicalIds(agents, agentParents);
  const canonicalIndependentAgents = distinctCanonicalIds(
    independentAgentList,
    agentParents,
  );
  const agentPeople = peopleByCanonicalAgent(split, agentParents);
  const independentPeople = new Set(
    canonicalIndependentAgents.flatMap((agentId) =>
      Array.from(agentPeople.get(agentId) ?? [])
    ),
  );
  return {
    conversations: real.length,
    conversationsWithAgent:
      split.filter(({ agents: convAgents }) => convAgents.length > 0).length,
    people: people.length,
    agents: agents.length,
    multiPersonAgentConversations: split.filter(
      ({ people: convPeople, agents: convAgents }) =>
        convAgents.length > 0 && convPeople.length >= 2,
    ).length,
    multiPersonAgents: canonicalAgents.filter(
      (agentId) => (agentPeople.get(agentId)?.size ?? 0) >= 2,
    ).length,
    independentAgents: canonicalIndependentAgents.filter(
      (agentId) => (agentPeople.get(agentId)?.size ?? 0) >= 1,
    ).length,
    independentMultiPersonAgents: canonicalIndependentAgents.filter(
      (agentId) => (agentPeople.get(agentId)?.size ?? 0) >= 2,
    ).length,
    independentAgentPeople: independentPeople.size,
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
      $: { where: { id: { $in: ids } }, fields: ["id"] },
    },
  }).catch((err) => {
    if (!isMissingSchemaAttrError(err)) throw err;
    return query({
      conversations: {
        participants: { $: { fields: ["webhook", "name"] } },
        $: { where: { id: { $in: ids } }, fields: ["id"] },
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

const coreWeekStats = (
  row: WeeklyConversationCount,
): WeeklyConversationCount => ({
  weekStart: row.weekStart,
  conversations: row.conversations,
  conversationsWithAgent: row.conversationsWithAgent,
  computedAt: row.computedAt,
});

const legacyWeekStats = (
  row: WeeklyConversationCount,
): WeeklyConversationCount => ({
  ...coreWeekStats(row),
  ...(typeof row.people === "number" ? { people: row.people } : {}),
  ...(typeof row.agents === "number" ? { agents: row.agents } : {}),
});

const writeStatsPayloads = (
  statsId: string,
  payload: WeeklyConversationCount,
  fallbacks: WeeklyConversationCount[],
): Promise<unknown> =>
  transact(tx.conversationStats[statsId].update(payload)).catch((err) => {
    if (!isMissingSchemaAttrError(err) || empty(fallbacks)) throw err;
    const [next, ...rest] = fallbacks;
    return writeStatsPayloads(statsId, next, rest);
  });

export const writeWeekStats = async (
  row: WeeklyConversationCount,
): Promise<WeeklyConversationCount> => {
  const statsId = await statsIdForWeek(row.weekStart);
  await writeStatsPayloads(statsId, row, [
    legacyWeekStats(row),
    coreWeekStats(row),
  ]);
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

// Each run refreshes the running week and recent weeks covering the 30-day rolling window.
export const rollUpRecentWeeks = (
  { nowMs = Date.now(), weeks = rollUpDefaultWeeks }: {
    nowMs?: number;
    weeks?: number;
  } = {},
): Promise<WeeklyConversationCount[]> => {
  const currentWeekStart = weekStartMs(nowMs);
  const weekStarts = Array.from(
    { length: Math.max(weeks, 1) },
    (_, index) => currentWeekStart - index * weekMs,
  );
  return rollUpWeekRange(weekStarts, nowMs);
};

const toWeeklyConversationCount = (
  row: WeeklyConversationCount,
): WeeklyConversationCount => ({
  weekStart: row.weekStart,
  conversations: row.conversations,
  conversationsWithAgent: row.conversationsWithAgent,
  ...(typeof row.people === "number" ? { people: row.people } : {}),
  ...(typeof row.agents === "number" ? { agents: row.agents } : {}),
  ...(typeof row.multiPersonAgentConversations === "number"
    ? { multiPersonAgentConversations: row.multiPersonAgentConversations }
    : {}),
  ...(typeof row.multiPersonAgents === "number"
    ? { multiPersonAgents: row.multiPersonAgents }
    : {}),
  ...(typeof row.independentAgents === "number"
    ? { independentAgents: row.independentAgents }
    : {}),
  ...(typeof row.independentMultiPersonAgents === "number"
    ? { independentMultiPersonAgents: row.independentMultiPersonAgents }
    : {}),
  ...(typeof row.independentAgentPeople === "number"
    ? { independentAgentPeople: row.independentAgentPeople }
    : {}),
  computedAt: row.computedAt,
});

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
    .map(toWeeklyConversationCount)
    .sort((a, b) => a.weekStart - b.weekStart);
};
