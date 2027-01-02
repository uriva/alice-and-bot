import { id } from "@instantdb/admin";
import { assertEquals, assertRejects } from "@std/assert";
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
  isAgentParticipant,
  isBridgeHumanIdentity,
  isIndependentAgent,
  isPrompt2BotAgent,
  maxWeeks,
  nextMessageCursor,
  normalizeAgentNameStem,
  readRecentStats,
  rollUpRecentWeeks,
  rollUpWeek,
  statsIdForWeek,
  type WeeklyConversationCount,
  weekMs,
  weekStartMs,
  writeWeekStats,
} from "./conversationStats.ts";
import { injectDb, query, transact, tx } from "./db.ts";
import { dbTest } from "./dbTest.ts";
import { handleRequest } from "./main.ts";
import { getActiveTestDb } from "./testDb.ts";

// This fixed week predates the service, so only test-created conversations can
// fall into the roll-up window.
const testWeekStart = Date.UTC(2000, 0, 3);
const nextTestWeekStart = testWeekStart + weekMs;
const emptyTestWeekStart = testWeekStart + 2 * weekMs;

const makeStatsIdentity = async (
  name: string,
  { webhook, kind }: { webhook?: string; kind?: string } = {},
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
      ...(kind !== undefined ? { kind } : {}),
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
    assertEquals(counts.multiPersonAgentConversations, 0);
    assertEquals(counts.multiPersonAgents, 0);
    assertEquals(counts.independentAgents, 2);
    assertEquals(counts.independentMultiPersonAgents, 0);
    assertEquals(counts.independentAgentPeople, 2);
  },
);

Deno.test("an empty week yields all-zero totals", () => {
  assertEquals(countConversations([]), {
    conversations: 0,
    conversationsWithAgent: 0,
    people: 0,
    agents: 0,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 0,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 0,
  });
});

Deno.test("isPrompt2BotAgent classifies prompt2bot hosts case-insensitively and handles invalid URLs", () => {
  assertEquals(
    isPrompt2BotAgent({
      id: "p2b-sub",
      kind: null,
      webhook: "https://api.prompt2bot.com/webhook/bot-1",
    }),
    true,
  );
  assertEquals(
    isPrompt2BotAgent({
      id: "p2b-apex",
      kind: "agent",
      webhook: "https://PROMPT2BOT.COM/hook",
    }),
    true,
  );
  assertEquals(
    isPrompt2BotAgent({
      id: "p2b-person",
      kind: "person",
      webhook: "https://api.prompt2bot.com/hook",
    }),
    false,
  );
  assertEquals(
    isPrompt2BotAgent({
      id: "lookalike",
      kind: "agent",
      webhook: "https://notprompt2bot.com/hook",
    }),
    false,
  );
  assertEquals(
    isPrompt2BotAgent({
      id: "invalid-url",
      webhook: "not a valid url",
    }),
    false,
  );
  assertEquals(
    isIndependentAgent({
      id: "relay-agent",
      kind: "agent",
      webhook: "https://api.aliceandbot.com/relay/webhook/tok-1",
    }),
    true,
  );
  assertEquals(
    isIndependentAgent({
      id: "external-agent",
      webhook: "https://myagent.example.com/hook",
    }),
    true,
  );
  assertEquals(
    isIndependentAgent({
      id: "p2b-sub",
      kind: null,
      webhook: "https://api.prompt2bot.com/webhook/bot-1",
    }),
    false,
  );
});

Deno.test("webhookless Prompt2Bot bridge humans count as people while real webhookless relay agents stay independent", () => {
  const bridgeHumans = [
    { id: "wa-1", name: "wa-12345", kind: "agent", webhook: null },
    { id: "wa-2", name: "WA-54321", kind: "agent" },
    { id: "tg-1", name: "tg-98765", kind: "agent", webhook: "" },
    { id: "tg-2", name: "  TG-11223  ", kind: "agent", webhook: "   " },
    { id: "anon-1", name: "anonymous", kind: "agent", webhook: null },
    { id: "anon-2", name: "  Anonymous ", kind: "agent", webhook: null },
    {
      id: "email-1",
      name: "visitor@example.com",
      kind: "agent",
      webhook: null,
    },
    {
      id: "email-2",
      name: "  Support.User+1@Example.ORG  ",
      kind: "agent",
      webhook: "",
    },
    { id: "email-3", name: "person_1@mail.example.co.uk", kind: "agent" },
  ];
  bridgeHumans.forEach((participant) => {
    assertEquals(isBridgeHumanIdentity(participant), true);
    assertEquals(isAgentParticipant(participant), false);
    assertEquals(isIndependentAgent(participant), false);
  });

  const realWebhooklessAgents = [
    { id: "relay-1", name: "RelayBot", kind: "agent", webhook: null },
    { id: "koda-1", name: "Koda", kind: "agent", webhook: null },
    { id: "helper-1", name: "HelperAgent", kind: "agent", webhook: "" },
    { id: "anon-bot", name: "anonymous-bot", kind: "agent", webhook: null },
    { id: "wallet-bot", name: "wallet-helper", kind: "agent", webhook: null },
    { id: "research-bot", name: "Research Bot", kind: "agent", webhook: null },
    { id: "handle-bot", name: "@handle", kind: "agent", webhook: null },
    { id: "version-bot", name: "helper@1.0", kind: "agent", webhook: null },
    { id: "local-bot", name: "bot@localhost", kind: "agent", webhook: null },
    {
      id: "wa-with-hook",
      name: "wa-12345",
      kind: "agent",
      webhook: "https://myagent.example.com/hook",
    },
    {
      id: "anon-with-hook",
      name: "anonymous",
      kind: "agent",
      webhook: "https://api.aliceandbot.com/relay/webhook/tok-anon",
    },
    {
      id: "email-with-hook",
      name: "agent@example.com",
      kind: "agent",
      webhook: "https://myagent.example.com/hook",
    },
  ];
  realWebhooklessAgents.forEach((participant) => {
    assertEquals(isBridgeHumanIdentity(participant), false);
    assertEquals(isAgentParticipant(participant), true);
    assertEquals(isIndependentAgent(participant), true);
  });
});

Deno.test("webhookless bridge humans in 1:1 chats count as people and do not pollute independentAgents", () => {
  const counts = countConversations([
    {
      participants: [
        { id: "wa-1", name: "wa-12345", kind: "agent", webhook: null },
        {
          id: "p2b-bot",
          name: "PromptBot",
          kind: "agent",
          webhook: "https://api.prompt2bot.com/webhook/bot-1",
        },
      ],
    },
    {
      participants: [
        { id: "tg-1", name: "tg-98765", kind: "agent", webhook: "" },
        {
          id: "p2b-bot",
          name: "PromptBot",
          kind: "agent",
          webhook: "https://api.prompt2bot.com/webhook/bot-1",
        },
      ],
    },
    {
      participants: [
        { id: "anon-1", name: "Anonymous", kind: "agent", webhook: null },
        { id: "alice", name: "Alice", kind: "person" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 3,
    conversationsWithAgent: 2,
    people: 4,
    agents: 1,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 1,
    independentAgents: 0,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 0,
  });
});

Deno.test("multi-person rooms exclude webhookless bridge humans from agents while counting real webhookless relay agents", () => {
  const counts = countConversations([
    {
      participants: [
        { id: "wa-1", name: "WA-12345", kind: "agent", webhook: null },
        { id: "tg-1", name: "tg-98765", kind: "agent", webhook: null },
        {
          id: "p2b-room-bot",
          name: "P2BRoomBot",
          kind: "agent",
          webhook: "https://api.prompt2bot.com/webhook/room",
        },
      ],
    },
    {
      participants: [
        { id: "relay-bot", name: "RelayBot", kind: "agent", webhook: null },
        { id: "wa-2", name: "wa-22222", kind: "agent", webhook: null },
        { id: "anon-2", name: "anonymous", kind: "agent", webhook: null },
      ],
    },
    {
      participants: [
        { id: "koda", name: "Koda", kind: "agent", webhook: null },
        { id: "alice", name: "Alice", kind: "person" },
      ],
    },
    {
      participants: [
        { id: "helper", name: "HelperAgent", kind: "agent", webhook: null },
        { id: "bob", name: "Bob", kind: "person" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 4,
    conversationsWithAgent: 4,
    people: 6,
    agents: 4,
    multiPersonAgentConversations: 2,
    multiPersonAgents: 2,
    independentAgents: 3,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 4,
  });
});

Deno.test("webhookless email-bridge humans count as people in 1:1 and multi-participant rooms without leaking into independentAgents", () => {
  const prompt2BotCounts = countConversations([
    {
      participants: [
        {
          id: "email-1",
          name: "visitor@example.com",
          kind: "agent",
          webhook: null,
        },
        {
          id: "p2b-bot",
          name: "PromptBot",
          kind: "agent",
          webhook: "https://api.prompt2bot.com/webhook/bot-1",
        },
      ],
    },
    {
      participants: [
        {
          id: "email-2",
          name: "support.user+1@example.org",
          kind: "agent",
          webhook: null,
        },
        { id: "wa-1", name: "wa-12345", kind: "agent", webhook: null },
        {
          id: "p2b-bot",
          name: "PromptBot",
          kind: "agent",
          webhook: "https://api.prompt2bot.com/webhook/bot-1",
        },
      ],
    },
  ]);
  assertEquals(prompt2BotCounts, {
    conversations: 2,
    conversationsWithAgent: 2,
    people: 3,
    agents: 1,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 1,
    independentAgents: 0,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 0,
  });

  const mixedCounts = countConversations([
    {
      participants: [
        {
          id: "research-bot",
          name: "Research Bot",
          kind: "agent",
          webhook: null,
        },
        {
          id: "email-1",
          name: "visitor@example.com",
          kind: "agent",
          webhook: null,
        },
        {
          id: "email-2",
          name: "support.user+1@example.org",
          kind: "agent",
          webhook: null,
        },
      ],
    },
    {
      participants: [
        {
          id: "email-hook-bot",
          name: "agent@example.com",
          kind: "agent",
          webhook: "https://myagent.example.com/hook",
        },
        { id: "alice", name: "Alice", kind: "person" },
      ],
    },
  ]);
  assertEquals(mixedCounts, {
    conversations: 2,
    conversationsWithAgent: 2,
    people: 3,
    agents: 2,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 1,
    independentAgents: 2,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 3,
  });
});

Deno.test("Prompt2Bot agents are excluded from independent metrics but counted in multi-person metrics", () => {
  const counts = countConversations([
    {
      participants: [
        { id: "person-1", kind: "person" },
        { id: "person-2", kind: "person" },
        {
          id: "p2b-api",
          kind: null,
          webhook: "https://api.prompt2bot.com/webhook/bot-a",
        },
      ],
    },
    {
      participants: [
        { id: "person-3", kind: "person" },
        {
          id: "p2b-apex",
          kind: null,
          webhook: "https://prompt2bot.com/webhook/bot-b",
        },
      ],
    },
    {
      participants: [
        { id: "person-4", kind: "person" },
        {
          id: "p2b-apex",
          kind: null,
          webhook: "https://prompt2bot.com/webhook/bot-b",
        },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 3,
    conversationsWithAgent: 3,
    people: 4,
    agents: 2,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 2,
    independentAgents: 0,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 0,
  });
});

Deno.test("single-builder room with relay or external independent agent", () => {
  const relayCounts = countConversations([
    {
      participants: [
        { id: "builder-1", kind: "person" },
        {
          id: "relay-agent",
          kind: "agent",
          webhook: "https://api.aliceandbot.com/relay/webhook/abc",
        },
      ],
    },
  ]);
  assertEquals(relayCounts, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 1,
    agents: 1,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 1,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 1,
  });

  const externalCounts = countConversations([
    {
      participants: [
        { id: "builder-1", kind: "person" },
        { id: "ext-agent", webhook: "https://myagent.example.com/hook" },
      ],
    },
    {
      participants: [
        { id: "builder-1", kind: "person" },
        { id: "ext-agent", webhook: "https://myagent.example.com/hook" },
      ],
    },
  ]);
  assertEquals(externalCounts, {
    conversations: 2,
    conversationsWithAgent: 2,
    people: 1,
    agents: 1,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 1,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 1,
  });
});

Deno.test("multi-person group room with an independent agent", () => {
  const counts = countConversations([
    {
      participants: [
        { id: "person-1", kind: "person" },
        { id: "person-2", kind: "person" },
        {
          id: "relay-agent",
          kind: "agent",
          webhook: "https://api.aliceandbot.com/relay/webhook/group",
        },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 1,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 1,
    independentAgents: 1,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 2,
  });
});

Deno.test("two separate 1:1 chats with the same independent agent and two different people", () => {
  const counts = countConversations([
    {
      participants: [
        { id: "person-1", kind: "person" },
        { id: "ext-agent", webhook: "https://myagent.example.com/hook" },
      ],
    },
    {
      participants: [
        { id: "person-2", kind: "person" },
        { id: "ext-agent", webhook: "https://myagent.example.com/hook" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 2,
    conversationsWithAgent: 2,
    people: 2,
    agents: 1,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 1,
    independentAgents: 1,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 2,
  });
});

Deno.test("agent-only room does not count toward multi-person or independent-with-people metrics", () => {
  const counts = countConversations([
    {
      participants: [
        {
          id: "agent-a",
          kind: "agent",
          webhook: "https://api.aliceandbot.com/relay/webhook/a",
        },
        { id: "agent-b", webhook: "https://myagent.example.com/b" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 0,
    agents: 2,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 0,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 0,
  });
});

Deno.test("normalizeAgentNameStem trims, lowercases, and strips trailing numbered suffixes", () => {
  assertEquals(normalizeAgentNameStem("HelperBot 1"), "helperbot");
  assertEquals(normalizeAgentNameStem("  HelperBot_23 "), "helperbot");
  assertEquals(normalizeAgentNameStem("HelperBot-4"), "helperbot");
  assertEquals(normalizeAgentNameStem("EchoBot"), "echobot");
  assertEquals(normalizeAgentNameStem(null), "");
  assertEquals(normalizeAgentNameStem(undefined), "");
});

Deno.test("same-room agent stem match excludes unlabelled bot peers from multi-person agent attribution", () => {
  const counts = countConversations([
    {
      participants: [
        {
          id: "helper-1",
          kind: "agent",
          name: "HelperBot 1",
          webhook: "https://api.aliceandbot.com/relay/webhook/h1",
        },
        { id: "helper-2", kind: "person", name: "HelperBot 2" },
        { id: "alice", kind: "person", name: "Alice" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 1,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 1,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 1,
  });
});

Deno.test("exact same-room agent name match excludes duplicate bot identity from multi-person agent attribution", () => {
  const counts = countConversations([
    {
      participants: [
        {
          id: "echo-agent",
          kind: "agent",
          name: "EchoBot",
          webhook: "https://api.aliceandbot.com/relay/webhook/echo",
        },
        { id: "echo-person", kind: "person", name: "EchoBot" },
        { id: "alice", kind: "person", name: "Alice" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 1,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 1,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 1,
  });
});

Deno.test("cross-room independent agent stem match excludes unlabelled bots in other rooms", () => {
  const counts = countConversations([
    {
      participants: [
        {
          id: "helper-agent",
          kind: "agent",
          name: "HelperBot 1",
          webhook: "https://api.aliceandbot.com/relay/webhook/helper",
        },
        { id: "alice", kind: "person", name: "Alice" },
      ],
    },
    {
      participants: [
        {
          id: "relay-agent",
          kind: "agent",
          name: "RelayAgent",
          webhook: "https://api.aliceandbot.com/relay/webhook/relay",
        },
        { id: "helper-p1", kind: "person", name: "HelperBot" },
        { id: "helper-p2", kind: "person", name: "HelperBot 2" },
        { id: "helper-p3", kind: "person", name: "HelperBot_3" },
        { id: "alice", kind: "person", name: "Alice" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 2,
    conversationsWithAgent: 2,
    people: 4,
    agents: 2,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 2,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 1,
  });
});

Deno.test("same-room duplicate human names deduplicate for multi-person agent attribution", () => {
  const counts = countConversations([
    {
      participants: [
        {
          id: "solo-bot",
          kind: "agent",
          name: "SoloBot",
          webhook: "https://api.aliceandbot.com/relay/webhook/solo",
        },
        { id: "alice-1", kind: "person", name: "Alice" },
        { id: "alice-2", kind: "person", name: "  alice  " },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 1,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 0,
    independentAgents: 1,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 1,
  });
});

Deno.test("genuine multi-person independent agent still counts even when Prompt2Bot shares a person's name", () => {
  const counts = countConversations([
    {
      participants: [
        {
          id: "p2b-bob",
          kind: "agent",
          name: "Bob",
          webhook: "https://api.prompt2bot.com/webhook/bob",
        },
        {
          id: "p2b-alice",
          kind: "agent",
          name: "Alice",
          webhook: "https://api.prompt2bot.com/webhook/alice",
        },
        { id: "charlie", kind: "person", name: "Charlie" },
      ],
    },
    {
      participants: [
        {
          id: "solo-bot",
          kind: "agent",
          name: "SoloBot",
          webhook: "https://api.aliceandbot.com/relay/webhook/solo",
        },
        { id: "alice", kind: "person", name: "Alice" },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 2,
    conversationsWithAgent: 2,
    people: 3,
    agents: 3,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 1,
    independentAgents: 1,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 2,
  });
});

Deno.test("numbered same-stem clones sharing a multi-person room collapse to one canonical agent family", () => {
  const clones = Array.from({ length: 16 }, (_, index) => ({
    id: `relay-${index}`,
    kind: "agent",
    name: `Relay-${String(index).padStart(2, "0")}`,
    webhook: `https://api.aliceandbot.com/relay/webhook/relay-${index}`,
  }));
  const counts = countConversations([
    {
      participants: [
        ...clones,
        { id: "alice", kind: "person", name: "Alice" },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 16,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 1,
    independentAgents: 1,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 2,
  });
});

Deno.test("same-stem clones stay in one canonical family transitively across shared and 1:1 rooms", () => {
  const counts = countConversations([
    {
      participants: [
        {
          id: "relay-0",
          kind: "agent",
          name: "Relay-00",
          webhook: "https://api.aliceandbot.com/relay/webhook/r0",
        },
        {
          id: "relay-1",
          kind: "agent",
          name: "Relay-01",
          webhook: "https://api.aliceandbot.com/relay/webhook/r1",
        },
        { id: "alice", kind: "person", name: "Alice" },
      ],
    },
    {
      participants: [
        {
          id: "relay-1",
          kind: "agent",
          name: "Relay-01",
          webhook: "https://api.aliceandbot.com/relay/webhook/r1",
        },
        {
          id: "relay-2",
          kind: "agent",
          name: "Relay 02",
          webhook: "https://api.aliceandbot.com/relay/webhook/r2",
        },
      ],
    },
    {
      participants: [
        {
          id: "relay-2",
          kind: "agent",
          name: "Relay 02",
          webhook: "https://api.aliceandbot.com/relay/webhook/r2",
        },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
  ]);
  assertEquals(counts, {
    conversations: 3,
    conversationsWithAgent: 3,
    people: 2,
    agents: 3,
    multiPersonAgentConversations: 0,
    multiPersonAgents: 1,
    independentAgents: 1,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 2,
  });
});

Deno.test("differently-named, separate-room same-stem, and unnamed agents stay distinct", () => {
  const differentNames = countConversations([
    {
      participants: [
        {
          id: "alpha",
          kind: "agent",
          name: "AlphaBot",
          webhook: "https://api.aliceandbot.com/relay/webhook/alpha",
        },
        {
          id: "beta",
          kind: "agent",
          name: "BetaBot",
          webhook: "https://api.aliceandbot.com/relay/webhook/beta",
        },
        { id: "alice", kind: "person", name: "Alice" },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
  ]);
  assertEquals(differentNames, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 2,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 2,
    independentAgents: 2,
    independentMultiPersonAgents: 2,
    independentAgentPeople: 2,
  });

  const separateRooms = countConversations([
    {
      participants: [
        {
          id: "helper-1",
          kind: "agent",
          name: "Helper-1",
          webhook: "https://api.aliceandbot.com/relay/webhook/h1",
        },
        { id: "alice", kind: "person", name: "Alice" },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
    {
      participants: [
        {
          id: "helper-2",
          kind: "agent",
          name: "Helper-2",
          webhook: "https://api.aliceandbot.com/relay/webhook/h2",
        },
        { id: "carol", kind: "person", name: "Carol" },
        { id: "dave", kind: "person", name: "Dave" },
      ],
    },
  ]);
  assertEquals(separateRooms, {
    conversations: 2,
    conversationsWithAgent: 2,
    people: 4,
    agents: 2,
    multiPersonAgentConversations: 2,
    multiPersonAgents: 2,
    independentAgents: 2,
    independentMultiPersonAgents: 2,
    independentAgentPeople: 4,
  });

  const unnamedAgents = countConversations([
    {
      participants: [
        {
          id: "unnamed-null",
          kind: "agent",
          name: null,
          webhook: "https://api.aliceandbot.com/relay/webhook/u1",
        },
        {
          id: "unnamed-empty",
          kind: "agent",
          name: "",
          webhook: "https://api.aliceandbot.com/relay/webhook/u2",
        },
        {
          id: "unnamed-space",
          kind: "agent",
          name: "   ",
          webhook: "https://api.aliceandbot.com/relay/webhook/u3",
        },
        { id: "alice", kind: "person", name: "Alice" },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
  ]);
  assertEquals(unnamedAgents, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 3,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 3,
    independentAgents: 3,
    independentMultiPersonAgents: 3,
    independentAgentPeople: 2,
  });
});

Deno.test("Prompt2Bot agents never merge with independent agents even when stems match, while same-stem Prompt2Bot clones collapse", () => {
  const mixedClassification = countConversations([
    {
      participants: [
        {
          id: "p2b-relay-0",
          kind: "agent",
          name: "Relay-00",
          webhook: "https://api.prompt2bot.com/webhook/r0",
        },
        {
          id: "ind-relay-1",
          kind: "agent",
          name: "Relay-01",
          webhook: "https://api.aliceandbot.com/relay/webhook/r1",
        },
        { id: "alice", kind: "person", name: "Alice" },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
  ]);
  assertEquals(mixedClassification, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 2,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 2,
    independentAgents: 1,
    independentMultiPersonAgents: 1,
    independentAgentPeople: 2,
  });

  const prompt2BotClones = countConversations([
    {
      participants: [
        {
          id: "p2b-bot-1",
          kind: "agent",
          name: "Bot-01",
          webhook: "https://api.prompt2bot.com/webhook/b1",
        },
        {
          id: "p2b-bot-2",
          kind: "agent",
          name: "Bot-02",
          webhook: "https://api.prompt2bot.com/webhook/b2",
        },
        { id: "alice", kind: "person", name: "Alice" },
        { id: "bob", kind: "person", name: "Bob" },
      ],
    },
  ]);
  assertEquals(prompt2BotClones, {
    conversations: 1,
    conversationsWithAgent: 1,
    people: 2,
    agents: 2,
    multiPersonAgentConversations: 1,
    multiPersonAgents: 1,
    independentAgents: 0,
    independentMultiPersonAgents: 0,
    independentAgentPeople: 0,
  });
});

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
  previousRow?: WeeklyConversationCount,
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
      ...(previousRow.multiPersonAgentConversations !== undefined
        ? {
          multiPersonAgentConversations:
            previousRow.multiPersonAgentConversations,
        }
        : {}),
      ...(previousRow.multiPersonAgents !== undefined
        ? { multiPersonAgents: previousRow.multiPersonAgents }
        : {}),
      ...(previousRow.independentAgents !== undefined
        ? { independentAgents: previousRow.independentAgents }
        : {}),
      ...(previousRow.independentMultiPersonAgents !== undefined
        ? {
          independentMultiPersonAgents:
            previousRow.independentMultiPersonAgents,
        }
        : {}),
      ...(previousRow.independentAgentPeople !== undefined
        ? { independentAgentPeople: previousRow.independentAgentPeople }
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
      assertEquals(Object.keys(conversationStats[0]).sort(), [
        "agents",
        "computedAt",
        "conversations",
        "conversationsWithAgent",
        "id",
        "independentAgentPeople",
        "independentAgents",
        "independentMultiPersonAgents",
        "multiPersonAgentConversations",
        "multiPersonAgents",
        "people",
        "weekStart",
      ]);

      const stored = await readRecentStats({ nowMs, weeks: 3 });
      assertEquals(
        stored.map(({
          weekStart,
          conversations,
          conversationsWithAgent,
          people,
          agents,
          multiPersonAgentConversations,
          multiPersonAgents,
          independentAgents,
          independentMultiPersonAgents,
          independentAgentPeople,
        }) => ({
          weekStart,
          conversations,
          conversationsWithAgent,
          people,
          agents,
          multiPersonAgentConversations,
          multiPersonAgents,
          independentAgents,
          independentMultiPersonAgents,
          independentAgentPeople,
        })),
        [
          {
            weekStart: testWeekStart,
            conversations: 2,
            conversationsWithAgent: 1,
            people: 2,
            agents: 1,
            multiPersonAgentConversations: 0,
            multiPersonAgents: 0,
            independentAgents: 1,
            independentMultiPersonAgents: 0,
            independentAgentPeople: 1,
          },
          {
            weekStart: nextTestWeekStart,
            conversations: 1,
            conversationsWithAgent: 1,
            people: 1,
            agents: 1,
            multiPersonAgentConversations: 0,
            multiPersonAgents: 0,
            independentAgents: 1,
            independentMultiPersonAgents: 0,
            independentAgentPeople: 1,
          },
          {
            weekStart: emptyTestWeekStart,
            conversations: 0,
            conversationsWithAgent: 0,
            people: 0,
            agents: 0,
            multiPersonAgentConversations: 0,
            multiPersonAgents: 0,
            independentAgents: 0,
            independentMultiPersonAgents: 0,
            independentAgentPeople: 0,
          },
        ],
      );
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

const newStatsAttrNames = [
  "multiPersonAgentConversations",
  "multiPersonAgents",
  "independentAgents",
  "independentMultiPersonAgents",
  "independentAgentPeople",
];

const withRejectedSchemaAttrs = (
  rejectedAttrs: string[],
  fn: (attempts: { count: number }) => Promise<void>,
): Promise<void> => {
  const testDb = getActiveTestDb();
  const attempts = { count: 0 };
  const wrappedAdmin = new Proxy(testDb.admin, {
    get: (target, prop) => {
      if (prop === "transact") {
        return (chunks: unknown) => {
          attempts.count += 1;
          const serialized = JSON.stringify(chunks);
          if (rejectedAttrs.some((attr) => serialized.includes(`"${attr}"`))) {
            return Promise.reject(
              new Error("Attributes are missing in your schema"),
            );
          }
          return Reflect.apply(
            Reflect.get(target, "transact"),
            target,
            [chunks],
          );
        };
      }
      return Reflect.get(target, prop);
    },
  });
  return injectDb(wrappedAdmin)(() => fn(attempts))();
};

const sampleStatsRow = (weekStart: number): WeeklyConversationCount => ({
  weekStart,
  conversations: 5,
  conversationsWithAgent: 3,
  people: 4,
  agents: 2,
  multiPersonAgentConversations: 1,
  multiPersonAgents: 2,
  independentAgents: 1,
  independentMultiPersonAgents: 1,
  independentAgentPeople: 3,
  computedAt: weekStart + 1000,
});

dbTest(
  "writeWeekStats falls back to legacy people/agents before core fields and readRecentStats omits absent optionals",
  async () => {
    const legacyFallbackWeek = testWeekStart;
    const coreFallbackWeek = nextTestWeekStart;
    const fullWeek = emptyTestWeekStart;
    const nowMs = fullWeek + 3600 * 1000;

    await withRejectedSchemaAttrs(newStatsAttrNames, async (attempts) => {
      await writeWeekStats(sampleStatsRow(legacyFallbackWeek));
      assertEquals(attempts.count, 2);
    });

    await withRejectedSchemaAttrs(
      [...newStatsAttrNames, "people", "agents"],
      async (attempts) => {
        await writeWeekStats(sampleStatsRow(coreFallbackWeek));
        assertEquals(attempts.count, 3);
      },
    );

    await writeWeekStats(sampleStatsRow(fullWeek));

    const recent = await readRecentStats({ nowMs, weeks: 3 });
    assertEquals(recent, [
      {
        weekStart: legacyFallbackWeek,
        conversations: 5,
        conversationsWithAgent: 3,
        people: 4,
        agents: 2,
        computedAt: legacyFallbackWeek + 1000,
      },
      {
        weekStart: coreFallbackWeek,
        conversations: 5,
        conversationsWithAgent: 3,
        computedAt: coreFallbackWeek + 1000,
      },
      sampleStatsRow(fullWeek),
    ]);
    assertEquals("independentAgents" in recent[0], false);
    assertEquals("people" in recent[1], false);
    assertEquals("independentAgents" in recent[2], true);
  },
);

dbTest(
  "writeWeekStats does not swallow non-schema transact errors",
  async () => {
    const testDb = getActiveTestDb();
    const attempts = { count: 0 };
    const failingAdmin = new Proxy(testDb.admin, {
      get: (target, prop) => {
        if (prop === "transact") {
          return () => {
            attempts.count += 1;
            return Promise.reject(new Error("permission denied"));
          };
        }
        return Reflect.get(target, prop);
      },
    });
    await injectDb(failingAdmin)(async () => {
      await assertRejects(
        () => writeWeekStats(sampleStatsRow(testWeekStart)),
        Error,
        "permission denied",
      );
    })();
    assertEquals(attempts.count, 1);
  },
);

Deno.test("GET and HEAD /health return 200 JSON with CORS without touching DB", async () => {
  const getResponse = await handleRequest(
    new Request("http://localhost/health"),
  );
  assertEquals(getResponse.status, 200);
  assertEquals(
    getResponse.headers.get("content-type"),
    "application/json; charset=utf-8",
  );
  assertEquals(getResponse.headers.get("access-control-allow-origin"), "*");
  assertEquals(await getResponse.json(), {
    ok: true,
    service: "alice-and-bot-api",
  });

  const headResponse = await handleRequest(
    new Request("http://localhost/health", { method: "HEAD" }),
  );
  assertEquals(headResponse.status, 200);
  assertEquals(await headResponse.text(), "");

  const postResponse = await handleRequest(
    new Request("http://localhost/health", { method: "POST" }),
  );
  assertEquals(postResponse.status, 405);
});

dbTest(
  "rollUpWeek reads participant names in-memory to filter bot stems without storing names",
  async () => {
    const helperAgent = await makeStatsIdentity("HelperBot 1", {
      kind: "agent",
      webhook: "https://api.aliceandbot.com/relay/webhook/h1",
    });
    const helperPeer = await makeStatsIdentity("HelperBot 2", {
      kind: "person",
    });
    const alice = await makeStatsIdentity("Alice", { kind: "person" });
    const symKey = await generateSymmetricKey();
    const conversationId = await makeStatsConversation(
      "Room Alpha",
      testWeekStart + 3600 * 1000,
      [helperAgent.identityId, helperPeer.identityId, alice.identityId],
    );
    await makeStatsMessage(
      conversationId,
      testWeekStart + 3600 * 1000,
      alice.signKeyPair,
      symKey,
    );

    const row = await rollUpWeek(testWeekStart, testWeekStart + 7200 * 1000);
    assertEquals(row.independentAgents, 1);
    assertEquals(row.independentMultiPersonAgents, 0);
    assertEquals(row.independentAgentPeople, 1);

    const { conversationStats } = await query({
      conversationStats: { $: { where: { weekStart: testWeekStart } } },
    });
    assertEquals(
      JSON.stringify(conversationStats).includes("HelperBot"),
      false,
    );
    assertEquals(JSON.stringify(conversationStats).includes("Alice"), false);
  },
);

const withServerSecret = (
  secret: string | undefined,
  fn: () => Promise<void>,
): Promise<void> => {
  const original = Deno.env.get("RELAY_WEBHOOK_SECRET");
  if (secret === undefined) Deno.env.delete("RELAY_WEBHOOK_SECRET");
  else Deno.env.set("RELAY_WEBHOOK_SECRET", secret);
  return fn().finally(() => {
    if (original === undefined) Deno.env.delete("RELAY_WEBHOOK_SECRET");
    else Deno.env.set("RELAY_WEBHOOK_SECRET", original);
  });
};

dbTest(
  "default rollUpRecentWeeks covers 5 weeks and recomputes stale independentMultiPersonAgents cleanly",
  async () => {
    const fourWeeksAgo = testWeekStart;
    const threeWeeksAgo = testWeekStart + weekMs;
    const currentWeek = testWeekStart + 4 * weekMs;
    const nowMs = currentWeek + 3600 * 1000;

    await writeWeekStats({
      weekStart: fourWeeksAgo,
      conversations: 1,
      conversationsWithAgent: 1,
      people: 2,
      agents: 1,
      multiPersonAgentConversations: 1,
      multiPersonAgents: 1,
      independentAgents: 1,
      independentMultiPersonAgents: 3,
      independentAgentPeople: 2,
      computedAt: fourWeeksAgo + 1000,
    });
    await writeWeekStats({
      weekStart: threeWeeksAgo,
      conversations: 1,
      conversationsWithAgent: 1,
      people: 2,
      agents: 1,
      multiPersonAgentConversations: 1,
      multiPersonAgents: 1,
      independentAgents: 1,
      independentMultiPersonAgents: 3,
      independentAgentPeople: 2,
      computedAt: threeWeeksAgo + 1000,
    });

    const helperAgent = await makeStatsIdentity("HelperBot 1", {
      kind: "agent",
      webhook: "https://api.aliceandbot.com/relay/webhook/h1",
    });
    const helperPeer = await makeStatsIdentity("HelperBot 2", {
      kind: "person",
    });
    const soloBot = await makeStatsIdentity("SoloBot", {
      kind: "agent",
      webhook: "https://api.aliceandbot.com/relay/webhook/solo",
    });
    const alice = await makeStatsIdentity("Alice", { kind: "person" });
    const bob = await makeStatsIdentity("Bob", { kind: "person" });
    const symKey = await generateSymmetricKey();

    const fourWeeksAgoRoom = await makeStatsConversation(
      "Bot peer room",
      fourWeeksAgo + 3600 * 1000,
      [helperAgent.identityId, helperPeer.identityId, alice.identityId],
    );
    await makeStatsMessage(
      fourWeeksAgoRoom,
      fourWeeksAgo + 3600 * 1000,
      alice.signKeyPair,
      symKey,
    );

    const threeWeeksAgoRoom = await makeStatsConversation(
      "Genuine group room",
      threeWeeksAgo + 3600 * 1000,
      [soloBot.identityId, alice.identityId, bob.identityId],
    );
    await makeStatsMessage(
      threeWeeksAgoRoom,
      threeWeeksAgo + 3600 * 1000,
      alice.signKeyPair,
      symKey,
    );

    const queriesBefore = getActiveTestDb().counts.queries;
    const rows = await rollUpRecentWeeks({ nowMs });
    const queriesUsed = getActiveTestDb().counts.queries - queriesBefore;

    assertEquals(rows.length, 5);
    assertEquals(queriesUsed, 2);

    const stored = await readRecentStats({ nowMs, weeks: 5 });
    assertEquals(stored.map(({ weekStart }) => weekStart), [
      fourWeeksAgo,
      threeWeeksAgo,
      testWeekStart + 2 * weekMs,
      testWeekStart + 3 * weekMs,
      currentWeek,
    ]);
    assertEquals(stored[0].independentMultiPersonAgents, 0);
    assertEquals(stored[0].independentAgents, 1);
    assertEquals(stored[0].independentAgentPeople, 1);
    assertEquals(stored[1].independentMultiPersonAgents, 1);
    assertEquals(stored[1].independentAgents, 1);
    assertEquals(stored[1].independentAgentPeople, 2);
  },
);

dbTest(
  "POST /stats/real-conversations/recompute recomputes recent weeks with valid secret and clamps weeks param",
  () =>
    withServerSecret("recompute-test-secret", async () => {
      const threeWeeksAgo = weekStartMs() - 3 * weekMs;
      await writeWeekStats({
        weekStart: threeWeeksAgo,
        conversations: 1,
        conversationsWithAgent: 1,
        people: 2,
        agents: 1,
        multiPersonAgentConversations: 1,
        multiPersonAgents: 1,
        independentAgents: 1,
        independentMultiPersonAgents: 9,
        independentAgentPeople: 2,
        computedAt: threeWeeksAgo + 1000,
      });

      const helperAgent = await makeStatsIdentity("HelperBot 1", {
        kind: "agent",
        webhook: "https://api.aliceandbot.com/relay/webhook/h1",
      });
      const helperPeer = await makeStatsIdentity("HelperBot 2", {
        kind: "person",
      });
      const alice = await makeStatsIdentity("Alice", { kind: "person" });
      const symKey = await generateSymmetricKey();
      const conversationId = await makeStatsConversation(
        "Recompute room",
        threeWeeksAgo + 3600 * 1000,
        [helperAgent.identityId, helperPeer.identityId, alice.identityId],
      );
      await makeStatsMessage(
        conversationId,
        threeWeeksAgo + 3600 * 1000,
        alice.signKeyPair,
        symKey,
      );

      const authHeaders = { Authorization: "Bearer recompute-test-secret" };

      const defaultRes = await handleRequest(
        new Request("http://localhost/stats/real-conversations/recompute", {
          method: "POST",
          headers: authHeaders,
        }),
      );
      assertEquals(defaultRes.status, 200);
      const defaultBody = await defaultRes.json();
      assertEquals(defaultBody.ok, true);
      assertEquals(defaultBody.weeks.length, 5);
      assertEquals(JSON.stringify(defaultBody).includes("HelperBot"), false);
      assertEquals(JSON.stringify(defaultBody).includes("Alice"), false);
      const recomputedRow = defaultBody.weeks.find(
        (row: WeeklyConversationCount) => row.weekStart === threeWeeksAgo,
      );
      assertEquals(recomputedRow?.independentMultiPersonAgents, 0);
      assertEquals(recomputedRow?.independentAgents, 1);

      const clampedRes = await handleRequest(
        new Request(
          "http://localhost/stats/real-conversations/recompute?weeks=999",
          { method: "POST", headers: authHeaders },
        ),
      );
      assertEquals(clampedRes.status, 200);
      const clampedBody = await clampedRes.json();
      assertEquals(clampedBody.ok, true);
      assertEquals(clampedBody.weeks.length, 12);

      const explicitRes = await handleRequest(
        new Request(
          "http://localhost/stats/real-conversations/recompute?weeks=2",
          { method: "POST", headers: authHeaders },
        ),
      );
      assertEquals(explicitRes.status, 200);
      assertEquals((await explicitRes.json()).weeks.length, 2);

      const invalidZeroRes = await handleRequest(
        new Request(
          "http://localhost/stats/real-conversations/recompute?weeks=0",
          { method: "POST", headers: authHeaders },
        ),
      );
      assertEquals(invalidZeroRes.status, 200);
      assertEquals((await invalidZeroRes.json()).weeks.length, 5);

      const invalidTextRes = await handleRequest(
        new Request(
          "http://localhost/stats/real-conversations/recompute?weeks=abc",
          { method: "POST", headers: authHeaders },
        ),
      );
      assertEquals(invalidTextRes.status, 200);
      assertEquals((await invalidTextRes.json()).weeks.length, 5);
    }),
);

dbTest(
  "rollUpRecentWeeks overwrites stale current-week clone inflation down to one canonical agent",
  async () => {
    const currentWeek = testWeekStart + 4 * weekMs;
    const nowMs = currentWeek + 3600 * 1000;

    await writeWeekStats({
      weekStart: currentWeek,
      conversations: 1,
      conversationsWithAgent: 1,
      people: 2,
      agents: 16,
      multiPersonAgentConversations: 1,
      multiPersonAgents: 16,
      independentAgents: 16,
      independentMultiPersonAgents: 16,
      independentAgentPeople: 2,
      computedAt: currentWeek + 1000,
    });

    const clones = await Promise.all(
      Array.from(
        { length: 4 },
        (_, index) =>
          makeStatsIdentity(`Relay-${String(index).padStart(2, "0")}`, {
            kind: "agent",
            webhook: `https://api.aliceandbot.com/relay/webhook/r${index}`,
          }),
      ),
    );
    const alice = await makeStatsIdentity("Alice", { kind: "person" });
    const bob = await makeStatsIdentity("Bob", { kind: "person" });
    const symKey = await generateSymmetricKey();
    const roomId = await makeStatsConversation(
      "Clone group room",
      currentWeek + 1800 * 1000,
      [
        ...clones.map(({ identityId }) => identityId),
        alice.identityId,
        bob.identityId,
      ],
    );
    await makeStatsMessage(
      roomId,
      currentWeek + 1800 * 1000,
      alice.signKeyPair,
      symKey,
    );

    await rollUpRecentWeeks({ nowMs, weeks: 1 });
    const [stored] = await readRecentStats({ nowMs, weeks: 1 });
    assertEquals(stored.weekStart, currentWeek);
    assertEquals(stored.agents, 4);
    assertEquals(stored.multiPersonAgents, 1);
    assertEquals(stored.independentAgents, 1);
    assertEquals(stored.independentMultiPersonAgents, 1);
    assertEquals(stored.independentAgentPeople, 2);
  },
);
