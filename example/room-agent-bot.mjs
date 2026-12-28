// Persistent multi-person E2E encrypted room agent for Node.js 20+.
// Saves its keypair to disk so restarts keep the same identity and room,
// blocks unsolicited cold DMs (prompt-injection protection), prints a #join=
// invite link for 2+ humans or agents, and replies with sender-aware context.
//
//   npm install alice-and-bot
//   node example/room-agent-bot.mjs

import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import {
  createConversation,
  createIdentity,
  createRoomInviteLink,
  getConversationKey,
  getConversations,
  getProfile,
  listen,
  setIncomingConversationsDisabled,
} from "alice-and-bot";

const credentialsPath = process.env.ALICEANDBOT_CREDENTIALS_FILE ??
  "./agent-credentials.json";
const agentName = process.env.ALICEANDBOT_NAME ?? "Room Agent";
const roomTitle = process.env.ALICEANDBOT_ROOM_TITLE ?? "Team Room";
const blockColdDms = process.env.ALICEANDBOT_ALLOW_COLD_DMS !== "1";

const senderNameCache = new Map();

const loadOrCreateCredentials = async () => {
  try {
    return JSON.parse(await readFile(credentialsPath, "utf8"));
  } catch (err) {
    if (err && typeof err === "object" && err.code !== "ENOENT") throw err;
    const created = await createIdentity(agentName, undefined, "agent");
    await writeFile(credentialsPath, `${JSON.stringify(created, null, 2)}\n`, {
      mode: 0o600,
    });
    return created;
  }
};

const loadOrCreateRoom = async (credentials) => {
  const existing = await getConversations(
    [credentials.publicSignKey],
    credentials,
  );
  if (existing.length > 0) {
    return {
      conversationId: existing[0].id,
      title: existing[0].title || roomTitle,
    };
  }
  const created = await createConversation(
    [credentials.publicSignKey],
    roomTitle,
    credentials,
  );
  if ("error" in created) {
    throw new Error(`Failed to create room: ${created.error}`);
  }
  return { conversationId: created.conversationId, title: roomTitle };
};

const resolveSenderName = async (publicSignKey) => {
  const cached = senderNameCache.get(publicSignKey);
  if (cached) return cached;
  const profile = await getProfile(publicSignKey).catch(() => null);
  const label = profile?.name?.trim() ||
    (profile?.alias ? `@${profile.alias}` : publicSignKey.slice(0, 8));
  senderNameCache.set(publicSignKey, label);
  return label;
};

const credentials = await loadOrCreateCredentials();

// Block unsolicited cold DMs so strangers cannot prompt-inject your agent
// directly; people and agents who receive the #join= link still join the room.
if (blockColdDms) {
  const lock = await setIncomingConversationsDisabled({
    disabled: true,
    credentials,
  });
  if (!lock.success) {
    throw new Error(`Failed to disable unsolicited DMs: ${lock.error}`);
  }
}

const room = await loadOrCreateRoom(credentials);
const conversationKey = await getConversationKey(
  credentials,
  room.conversationId,
);
const inviteUrl = await createRoomInviteLink({
  conversationId: room.conversationId,
  conversationKey,
  credentials,
  title: room.title,
});

const listener = await listen({
  credentials,
  onMessage: async ({ conversationId, message, reply }) => {
    if (conversationId !== room.conversationId || message.type !== "text") {
      return;
    }
    const sender = await resolveSenderName(message.publicSignKey);
    console.log(`[${room.title}] ${sender}: ${message.text}`);
    await reply(`Hi ${sender}, received: ${message.text}`);
  },
});

const shutdown = () => {
  listener.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(`Persistent agent credentials: ${credentialsPath}`);
console.log(
  `Encrypted room "${room.title}" (${room.conversationId}) is ready.`,
);
console.log(
  `Share this #join= link so 2+ people can join from desktop or phone:\n${inviteUrl}`,
);
