import { id } from "@instantdb/admin";
import { assertEquals } from "@std/assert";
import { msgToStr } from "../../protocol/src/clientApi.ts";
import {
  encryptSymmetric,
  generateKeyPair,
  generateSymmetricKey,
  sign,
} from "../../protocol/src/crypto.ts";
import {
  addMessagesToWeekBuckets,
  countConversations,
  maxWeeks,
  nextMessageCursor,
  readRecentStats,
  rollUpRecentWeeks,
  rollUpWeek,
  statsIdForWeek,
  weekMs,
  weekStartMs,
} from "./conversationStats.ts";
import { query, transact, tx } from "./db.ts";
import { dbTest } from "./dbTest.ts";
import { handleRequest } from "./main.ts";

// This fixed week predates the service, so only test-created conversations can
// fall into the roll-up window.
const testWeekStart = Date.UTC(2000, 0, 3);
const nextTestWeekStart = testWeekStart + weekMs;
const emptyTestWeekStart = testWeekStart + 2 * weekMs;

const makeStatsIdentity = async (
  name: string,
  { webhook }: { webhook?: string } = {},
) => {
  const [signKeyPair, encryptKeyPair] = await Promise.all([
    generateKeyPair("sign"),
    generateKeyPair("encrypt"),
  ]);
  const identityId = id();
  await transact(
    tx.identities[identityId].update({
      name,
      publicSignKey: signKeyPair.publicKey,
      publicEncryptKey: encryptKeyPair.publicKey,
      ...(webhook !== undefined ? { webhook } : {}),
    }),
  );
  return { identityId, signKeyPair };
};

const makeStatsConversation = async (
  title: string,
  updatedAt: number,
  participants: string[],
) => {
  const conversationId = id();
  await transact(
    tx.conversations[conversationId]
      .update({ title, updatedAt })
      .link({ participants }),
  );
  return conversationId;
};

const makeStatsMessage = async (
  conversationId: string,
  timestamp: number,
  signKeyPair: { publicKey: string; privateKey: string },
  symKey: string,
) => {
  const inner = {
    type: "text" as const,
    text: "synthetic stats ping",
    conversationId,
    sentAt: timestamp,
  };
  const signature = await sign(signKeyPair.privateKey, msgToStr(inner));
  const payload = await encryptSymmetric(symKey, {
    payload: inner,
    publicSignKey: signKeyPair.publicKey,
    signature,
  });
  const messageId = id();
  await transact(
    tx.messages[messageId]
      .update({ payload, timestamp })
      .link({ conversation: conversationId }),
  );
  return messageId;
};

Deno.test("weeks start on Monday at midnight UTC", () => {
  const thursdayAfternoon = Date.UTC(2026, 11, 10, 15, 30);
  assertEquals(weekStartMs(thursdayAfternoon), Date.UTC(2026, 11, 7));
  assertEquals(new Date(weekStartMs(thursdayAfternoon)).getUTCDay(), 1);
  assertEquals(new Date(weekStartMs(thursdayAfternoon)).getUTCHours(), 0);
});

Deno.test(
  "weekly participant totals count distinct participants in multi-party conversations",
  () => {
    const counts = countConversations([
      {
        participants: [
          { id: "person-one", kind: "person" },
          { id: "person-two", kind: "person" },
        ],
      },
      {
        participants: [
          {
            id: "person-one",
            kind: "person",
            webhook: "https://example.com/synthetic-person-hook",
          },
          { id: "agent-one", kind: "agent" },
        ],
      },
      {
        participants: [
          { id: "legacy-agent", webhook: "https://example.com/hook" },
          { id: "person-two" },
        ],
      },
      { participants: [{ id: "solo-person", kind: "person" }] },
      {
        participants: [
          { id: "repeated-person", kind: "person" },
          { id: "repeated-person", kind: "person" },
        ],
      },
      { participants: [] },
    ]);
    assertEquals(counts.conversations, 3);
    assertEquals(counts.conversationsWithAgent, 2);
    assertEquals(counts.people, 2);
    assertEquals(counts.agents, 2);
  },
);

Deno.test("an empty week yields all-zero totals", () => {
  assertEquals(countConversations([]), {
    conversations: 0,
    conversationsWithAgent: 0,
    people: 0,
    agents: 0,
  });
});

Deno.test(
  "synthetic Shipping Choice test runs are excluded while real conversations are kept",
  () => {
    const syntheticRun = {
      title: "Shipping Choice",
      participants: [
        { id: "choice-bot", name: "ChoiceBot" },
        { id: "choice-customer", name: "Customer" },
      ],
    };
    assertEquals(countConversations([syntheticRun]), {
      conversations: 0,
      conversationsWithAgent: 0,
      people: 0,
      agents: 0,
    });
    assertEquals(
      countConversations([
        syntheticRun,
        {
          title: "Real support chat",
          participants: [
            { id: "real-person", name: "Bob", kind: "person" },
            { id: "real-agent", name: "Helper", kind: "agent" },
          ],
        },
        {
          title: "Shipping Choice",
          participants: [
            {
              id: "webhook-agent",
              name: "ChoiceBot",
              webhook: "https://example.com/hook",
            },
            { id: "webhook-customer", name: "Customer" },
          ],
        },
        {
          title: "Shipping Choice",
          participants: [
            { id: "declared-agent", name: "ChoiceBot", kind: "agent" },
            { id: "declared-customer", name: "Customer" },
          ],
        },
        {
          title: "Shipping Choice",
          participants: [
            { id: "alice-person", name: "Alice" },
            { id: "alice-customer", name: "Customer" },
          ],
        },
      ]),
      {
        conversations: 4,
        conversationsWithAgent: 3,
        people: 5,
        agents: 3,
      },
    );
  },
);

Deno.test("messages bucket by half-open week intervals and skip orphans", () => {
  const buckets = addMessagesToWeekBuckets(
    new Map(),
    [
      { timestamp: testWeekStart - 1, conversation: { id: "before" } },
      { timestamp: testWeekStart, conversation: { id: "chat-a" } },
      { timestamp: testWeekStart + 1000, conversation: { id: "chat-a" } },
      { timestamp: testWeekStart + 2000, conversation: null },
      { timestamp: nextTestWeekStart, conversation: { id: "chat-a" } },
      { timestamp: nextTestWeekStart + 500, conversation: { id: "chat-b" } },
      { timestamp: emptyTestWeekStart, conversation: { id: "after" } },
    ],
    testWeekStart,
    emptyTestWeekStart,
  );
  assertEquals(Array.from(buckets.get(testWeekStart) ?? []), ["chat-a"]);
  assertEquals(
    Array.from(buckets.get(nextTestWeekStart) ?? []).sort(),
    ["chat-a", "chat-b"],
  );
  assertEquals(buckets.has(emptyTestWeekStart), false);
});

Deno.test("message pagination cursor stops cleanly and handles tied timestamps", () => {
  assertEquals(
    nextMessageCursor(
      [{ timestamp: testWeekStart + 5000 }],
      testWeekStart,
      2,
    ),
    null,
  );
  assertEquals(
    nextMessageCursor(
      [
        { timestamp: testWeekStart + 5000 },
        { timestamp: testWeekStart - 1 },
      ],
      testWeekStart,
      2,
    ),
    null,
  );
  assertEquals(
    nextMessageCursor(
      [
        { timestamp: testWeekStart + 5000 },
        { timestamp: testWeekStart + 1000 },
      ],
      testWeekStart,
      2,
    ),
    { upperBound: testWeekStart + 1000, inclusive: true },
  );
  assertEquals(
    nextMessageCursor(
      [
        { timestamp: testWeekStart + 1000 },
        { timestamp: testWeekStart + 1000 },
      ],
      testWeekStart,
      2,
    ),
    { upperBound: testWeekStart + 1000, inclusive: false },
  );
});

Deno.test("each week always gets the same uuid", async () => {
  const first = await statsIdForWeek(testWeekStart);
  const second = await statsIdForWeek(testWeekStart);
  assertEquals(first, second);
  assertEquals(first.length, 36);
  assertEquals(first === await statsIdForWeek(testWeekStart + weekMs), false);
});

const restoreOrDeleteStatsTx = (
  statsId: string,
  previousRow?: {
    weekStart: number;
    conversations: number;
    conversationsWithAgent: number;
    people?: number;
    agents?: number;
    computedAt: number;
  },
) =>
  previousRow
    ? tx.conversationStats[statsId].update({
      weekStart: previousRow.weekStart,
      conversations: previousRow.conversations,
      conversationsWithAgent: previousRow.conversationsWithAgent,
      ...(previousRow.people !== undefined
        ? { people: previousRow.people }
        : {}),
      ...(previousRow.agents !== undefined
        ? { agents: previousRow.agents }
        : {}),
      computedAt: previousRow.computedAt,
    })
    : tx.conversationStats[statsId].delete();

dbTest(
  "rolling up counts message-active conversations per week, ignores empty chats, and preserves multi-week chats",
  async () => {
    const testWeeks = [testWeekStart, nextTestWeekStart, emptyTestWeekStart];
    const statsIds = await Promise.all(testWeeks.map(statsIdForWeek));
    const { conversationStats: previousRows } = await query({
      conversationStats: { $: { where: { weekStart: { $in: testWeeks } } } },
    });
    const previousByWeek = new Map(
      previousRows.map((row) => [row.weekStart, row] as const),
    );
    const createdMessageIds: string[] = [];
    const createdConversationIds: string[] = [];
    const createdIdentityIds: string[] = [];
    const nowMs = emptyTestWeekStart + 3600 * 1000;

    try {
      const personOne = await makeStatsIdentity("SyntheticPersonOne");
      createdIdentityIds.push(personOne.identityId);
      const personTwo = await makeStatsIdentity("SyntheticPersonTwo");
      createdIdentityIds.push(personTwo.identityId);
      const personThree = await makeStatsIdentity("SyntheticPersonThree");
      createdIdentityIds.push(personThree.identityId);
      const helper = await makeStatsIdentity("SyntheticLegacyAgent", {
        webhook: "https://example.com/synthetic-hook",
      });
      createdIdentityIds.push(helper.identityId);
      const symKey = await generateSymmetricKey();

      // Returning agent chat: messages in week N and week N+1, so updatedAt is
      // overwritten to week N+1. Must still be counted in BOTH weeks.
      const returningAgentChat = await makeStatsConversation(
        "Stats returning helper chat",
        nextTestWeekStart + 3600 * 1000,
        [personOne.identityId, helper.identityId],
      );
      createdConversationIds.push(returningAgentChat);

      // Person-to-person chat with multiple messages in week N only.
      const personChat = await makeStatsConversation(
        "Stats person chat",
        testWeekStart + 3 * 3600 * 1000,
        [personOne.identityId, personTwo.identityId],
      );
      createdConversationIds.push(personChat);

      // Zero-message chats with updatedAt in week N and week N+2. Must be ignored.
      const emptyChat = await makeStatsConversation(
        "Stats empty chat",
        testWeekStart + 4 * 3600 * 1000,
        [personTwo.identityId, personThree.identityId],
      );
      createdConversationIds.push(emptyChat);

      const emptyWeekChat = await makeStatsConversation(
        "Stats empty week chat",
        emptyTestWeekStart + 1800 * 1000,
        [personOne.identityId, personThree.identityId],
      );
      createdConversationIds.push(emptyWeekChat);

      // Solo conversation with a message in week N. Must still be ignored.
      const soloChat = await makeStatsConversation(
        "Stats solo chat",
        testWeekStart + 5 * 3600 * 1000,
        [personOne.identityId],
      );
      createdConversationIds.push(soloChat);

      createdMessageIds.push(
        await makeStatsMessage(
          returningAgentChat,
          testWeekStart + 3600 * 1000,
          personOne.signKeyPair,
          symKey,
        ),
        await makeStatsMessage(
          returningAgentChat,
          nextTestWeekStart + 3600 * 1000,
          helper.signKeyPair,
          symKey,
        ),
        await makeStatsMessage(
          personChat,
          testWeekStart + 2 * 3600 * 1000,
          personOne.signKeyPair,
          symKey,
        ),
        await makeStatsMessage(
          personChat,
          testWeekStart + 3 * 3600 * 1000,
          personTwo.signKeyPair,
          symKey,
        ),
        await makeStatsMessage(
          soloChat,
          testWeekStart + 5 * 3600 * 1000,
          personOne.signKeyPair,
          symKey,
        ),
      );

      // Single-week roll-up on week N must include returningAgentChat + personChat
      // and exclude emptyChat + soloChat.
      const singleWeekRow = await rollUpWeek(testWeekStart, nowMs);
      assertEquals(singleWeekRow.weekStart, testWeekStart);
      assertEquals(singleWeekRow.conversations, 2);
      assertEquals(singleWeekRow.conversationsWithAgent, 1);
      assertEquals(singleWeekRow.people, 2);
      assertEquals(singleWeekRow.agents, 1);

      // Multi-week roll-up across week N, week N+1, and an empty week N+2.
      const [emptyRow, nextRow, firstRow] = await rollUpRecentWeeks({
        nowMs,
        weeks: 3,
      });
      assertEquals(firstRow.weekStart, testWeekStart);
      assertEquals(firstRow.conversations, 2);
      assertEquals(firstRow.conversationsWithAgent, 1);
      assertEquals(firstRow.people, 2);
      assertEquals(firstRow.agents, 1);

      assertEquals(nextRow.weekStart, nextTestWeekStart);
      assertEquals(nextRow.conversations, 1);
      assertEquals(nextRow.conversationsWithAgent, 1);
      assertEquals(nextRow.people, 1);
      assertEquals(nextRow.agents, 1);

      assertEquals(emptyRow.weekStart, emptyTestWeekStart);
      assertEquals(emptyRow.conversations, 0);
      assertEquals(emptyRow.conversationsWithAgent, 0);
      assertEquals(emptyRow.people, 0);
      assertEquals(emptyRow.agents, 0);

      const { conversationStats } = await query({
        conversationStats: { $: { where: { weekStart: testWeekStart } } },
      });
      assertEquals(conversationStats.length, 1);
      const totalsStored = conversationStats[0].people !== undefined &&
        conversationStats[0].agents !== undefined;
      assertEquals(Object.keys(conversationStats[0]).sort(), [
        ...(totalsStored ? ["agents"] : []),
        "computedAt",
        "conversations",
        "conversationsWithAgent",
        "id",
        ...(totalsStored ? ["people"] : []),
        "weekStart",
      ]);

      const stored = await readRecentStats({ nowMs, weeks: 3 });
      assertEquals(
        stored.map(({ weekStart, conversations, conversationsWithAgent }) => ({
          weekStart,
          conversations,
          conversationsWithAgent,
        })),
        [
          {
            weekStart: testWeekStart,
            conversations: 2,
            conversationsWithAgent: 1,
          },
          {
            weekStart: nextTestWeekStart,
            conversations: 1,
            conversationsWithAgent: 1,
          },
          {
            weekStart: emptyTestWeekStart,
            conversations: 0,
            conversationsWithAgent: 0,
          },
        ],
      );
      const storedFirstWeek = stored[0];
      assertEquals(storedFirstWeek?.people, totalsStored ? 2 : undefined);
      assertEquals(storedFirstWeek?.agents, totalsStored ? 1 : undefined);
    } finally {
      await transact([
        ...testWeeks.map((weekStart, index) =>
          restoreOrDeleteStatsTx(statsIds[index], previousByWeek.get(weekStart))
        ),
        ...createdMessageIds.map((messageId) =>
          tx.messages[messageId].delete()
        ),
        ...createdConversationIds.map((cid) => tx.conversations[cid].delete()),
        ...createdIdentityIds.map((identityId) =>
          tx.identities[identityId].delete()
        ),
      ]);
    }
  },
);

dbTest(
  "the weekly count route answers only GET with the server secret",
  async () => {
    const originalSecret = Deno.env.get("RELAY_WEBHOOK_SECRET");
    Deno.env.set("RELAY_WEBHOOK_SECRET", "stats-test-secret");
    try {
      const wrongMethod = await handleRequest(
        new Request("http://localhost/stats/real-conversations", {
          method: "POST",
          headers: { Authorization: "Bearer stats-test-secret" },
        }),
      );
      assertEquals(wrongMethod.status, 405);

      const forbidden = await handleRequest(
        new Request("http://localhost/stats/real-conversations"),
      );
      assertEquals(forbidden.status, 401);

      const allowed = await handleRequest(
        new Request("http://localhost/stats/real-conversations", {
          headers: { Authorization: "Bearer stats-test-secret" },
        }),
      );
      assertEquals(allowed.status, 200);
      const weeks = (await allowed.json()) as { weekStart: number }[];
      assertEquals(Array.isArray(weeks), true);
      assertEquals(weeks.length <= maxWeeks, true);
      assertEquals(
        weeks.every((week) => week.weekStart <= weekStartMs()),
        true,
      );

      const widened = await handleRequest(
        new Request("http://localhost/stats/real-conversations?weeks=999", {
          headers: { Authorization: "Bearer stats-test-secret" },
        }),
      );
      assertEquals(widened.status, 200);
      assertEquals(
        ((await widened.json()) as unknown[]).length <= maxWeeks,
        true,
      );
    } finally {
      if (originalSecret === undefined) Deno.env.delete("RELAY_WEBHOOK_SECRET");
      else Deno.env.set("RELAY_WEBHOOK_SECRET", originalSecret);
    }
  },
);
