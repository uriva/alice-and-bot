import { id } from "@instantdb/admin";
import { assertEquals } from "@std/assert";
import { generateKeyPair } from "../../protocol/src/crypto.ts";
import {
  countConversations,
  maxWeeks,
  readRecentStats,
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
  return identityId;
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

Deno.test("each week always gets the same uuid", async () => {
  const first = await statsIdForWeek(testWeekStart);
  const second = await statsIdForWeek(testWeekStart);
  assertEquals(first, second);
  assertEquals(first.length, 36);
  assertEquals(first === await statsIdForWeek(testWeekStart + weekMs), false);
});

dbTest("rolling up a week stores only weekly participant totals", async () => {
  const statsId = await statsIdForWeek(testWeekStart);
  const { conversationStats: previousRows } = await query({
    conversationStats: { $: { where: { weekStart: testWeekStart } } },
  });
  const previousRow = previousRows[0];
  const createdConversationIds: string[] = [];
  const createdIdentityIds: string[] = [];
  const nowMs = testWeekStart + 3 * 24 * 3600 * 1000;

  try {
    const alice = await makeStatsIdentity("SyntheticPersonOne");
    createdIdentityIds.push(alice);
    const bob = await makeStatsIdentity("SyntheticPersonTwo");
    createdIdentityIds.push(bob);
    const helper = await makeStatsIdentity("SyntheticLegacyAgent", {
      webhook: "https://example.com/synthetic-hook",
    });
    createdIdentityIds.push(helper);
    createdConversationIds.push(
      await makeStatsConversation("Stats chat", testWeekStart + 3600 * 1000, [
        alice,
        bob,
      ]),
      await makeStatsConversation(
        "Stats helper chat",
        testWeekStart + 2 * 3600 * 1000,
        [alice, helper],
      ),
      await makeStatsConversation(
        "Stats solo chat",
        testWeekStart + 3 * 3600 * 1000,
        [alice],
      ),
      await makeStatsConversation(
        "Stats next week chat",
        testWeekStart + weekMs,
        [alice, bob],
      ),
    );

    const row = await rollUpWeek(testWeekStart, nowMs);
    assertEquals(row.weekStart, testWeekStart);
    assertEquals(row.conversations, 2);
    assertEquals(row.conversationsWithAgent, 1);
    assertEquals(row.people, 2);
    assertEquals(row.agents, 1);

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

    const stored = await readRecentStats({ nowMs, weeks: 2 });
    const storedWeek = stored.find(({ weekStart }) =>
      weekStart === testWeekStart
    );
    assertEquals(storedWeek?.conversations, 2);
    assertEquals(storedWeek?.conversationsWithAgent, 1);
    assertEquals(storedWeek?.people, totalsStored ? 2 : undefined);
    assertEquals(storedWeek?.agents, totalsStored ? 1 : undefined);
  } finally {
    await transact([
      ...(previousRow
        ? [tx.conversationStats[statsId].update({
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
        })]
        : [tx.conversationStats[statsId].delete()]),
      ...createdConversationIds.map((cid) => tx.conversations[cid].delete()),
      ...createdIdentityIds.map((identityId) =>
        tx.identities[identityId].delete()
      ),
    ]);
  }
});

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
