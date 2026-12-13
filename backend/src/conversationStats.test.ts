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

// The last completed week keeps the live query selective while exercising the
// same database path used by the scheduled roll-up.
const testWeekStart = weekStartMs(Date.now()) - weekMs;

const makeStatsIdentity = async (name: string, webhook?: string) => {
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
  "a conversation counts once it has two distinct parties, and as an agent conversation when one of them receives webhooks",
  () => {
    const counts = countConversations([
      { participants: [{ id: "p-alice" }, { id: "p-bob" }] },
      {
        participants: [
          { id: "p-alice", webhook: "https://example.com/hook" },
          { id: "p-dana" },
        ],
      },
      { participants: [{ id: "p-alice" }] },
      { participants: [{ id: "p-alice" }, { id: "p-alice" }] },
      { participants: [] },
    ]);
    assertEquals(counts.conversations, 2);
    assertEquals(counts.conversationsWithAgent, 1);
  },
);

Deno.test("each week always gets the same uuid", async () => {
  const first = await statsIdForWeek(testWeekStart);
  const second = await statsIdForWeek(testWeekStart);
  assertEquals(first, second);
  assertEquals(first.length, 36);
  assertEquals(first === await statsIdForWeek(testWeekStart + weekMs), false);
});

dbTest("rolling up a week stores only the two weekly counts", async () => {
  const statsId = await statsIdForWeek(testWeekStart);
  const { conversationStats: previousRows } = await query({
    conversationStats: { $: { where: { weekStart: testWeekStart } } },
  });
  const previousRow = previousRows[0];
  const createdConversationIds: string[] = [];
  const createdIdentityIds: string[] = [];
  const nowMs = testWeekStart + 3 * 24 * 3600 * 1000;

  try {
    const alice = await makeStatsIdentity("StatsAlice");
    createdIdentityIds.push(alice);
    const bob = await makeStatsIdentity("StatsBob");
    createdIdentityIds.push(bob);
    const helper = await makeStatsIdentity(
      "StatsHelper",
      "https://example.com/stats-hook",
    );
    createdIdentityIds.push(helper);
    const baseline = await rollUpWeek(testWeekStart, nowMs);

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
    assertEquals(row.conversations, baseline.conversations + 2);
    assertEquals(
      row.conversationsWithAgent,
      baseline.conversationsWithAgent + 1,
    );

    const { conversationStats } = await query({
      conversationStats: { $: { where: { weekStart: testWeekStart } } },
    });
    assertEquals(conversationStats.length, 1);
    assertEquals(Object.keys(conversationStats[0]).sort(), [
      "computedAt",
      "conversations",
      "conversationsWithAgent",
      "id",
      "weekStart",
    ]);

    const stored = await readRecentStats({ nowMs, weeks: 2 });
    const storedWeek = stored.find(({ weekStart }) =>
      weekStart === testWeekStart
    );
    assertEquals(storedWeek?.conversations, baseline.conversations + 2);
    assertEquals(
      storedWeek?.conversationsWithAgent,
      baseline.conversationsWithAgent + 1,
    );
  } finally {
    await transact([
      ...(previousRow
        ? [tx.conversationStats[statsId].update({
          weekStart: previousRow.weekStart,
          conversations: previousRow.conversations,
          conversationsWithAgent: previousRow.conversationsWithAgent,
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
