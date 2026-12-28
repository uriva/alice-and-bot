// Persistent multi-person E2E encrypted room agent for Node.js 20+.
// Saves its keypair, relay token, and seen message IDs to disk so restarts keep
// the same identity and relay queue, catches up on missed room history without
// double-replying, blocks unsolicited cold DMs, and prints a #join= invite link.
//
//   npm install alice-and-bot
//   node example/room-agent-bot.mjs

import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import {
  createConversation,
  createIdentity,
  createRoomInviteLink,
  getConversationKey,
  getConversations,
  getDecryptedMessages,
  getProfile,
  listen,
  sendMessageWithKey,
  setIncomingConversationsDisabled,
} from "alice-and-bot";

const credentialsPath = process.env.ALICEANDBOT_CREDENTIALS_FILE ??
  "./agent-credentials.json";
const statePath = process.env.ALICEANDBOT_STATE_FILE ??
  `${credentialsPath.replace(/\.json$/i, "")}.state.json`;
const agentName = process.env.ALICEANDBOT_NAME ?? "Room Agent";
const roomTitle = process.env.ALICEANDBOT_ROOM_TITLE ?? "Team Room";
const blockColdDms = process.env.ALICEANDBOT_ALLOW_COLD_DMS !== "1";
const catchupLimit = 50;
const maxSeenMessageIds = 500;

const senderNameCache = new Map();
const stateWriteQueue = { tail: Promise.resolve() };

const readJsonOrNull = async (path) => {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (err) {
    if (err && typeof err === "object" && err.code === "ENOENT") return null;
    throw err;
  }
};

const writeSecretJson = (path, value) =>
  writeFile(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });

const loadOrCreateCredentials = async () => {
  const existing = await readJsonOrNull(credentialsPath);
  if (existing) return existing;
  const created = await createIdentity(agentName, undefined, "agent");
  await writeSecretJson(credentialsPath, created);
  return created;
};

const loadOrCreateState = async () => {
  const existing = await readJsonOrNull(statePath);
  const relayToken =
    typeof existing?.relayToken === "string" && existing.relayToken.trim()
      ? existing.relayToken.trim()
      : randomUUID();
  const seenMessageIds = Array.isArray(existing?.seenMessageIds)
    ? existing.seenMessageIds
      .filter((id) => typeof id === "string" && id.length > 0)
      .slice(-maxSeenMessageIds)
    : [];
  const state = { relayToken, seenMessageIds };
  if (!existing || existing.relayToken !== relayToken) {
    await writeSecretJson(statePath, state);
  }
  return state;
};

const saveState = (relayToken, seenIds) => {
  const snapshot = {
    relayToken,
    seenMessageIds: Array.from(seenIds).slice(-maxSeenMessageIds),
  };
  stateWriteQueue.tail = stateWriteQueue.tail
    .then(() => writeSecretJson(statePath, snapshot))
    .catch((err) => console.error("Failed to save bot state:", err));
  return stateWriteQueue.tail;
};

const claimMessageId = (seenIds, messageId) => {
  if (!messageId || seenIds.has(messageId)) return false;
  seenIds.add(messageId);
  if (seenIds.size > maxSeenMessageIds) {
    const oldest = seenIds.values().next().value;
    if (oldest !== undefined) seenIds.delete(oldest);
  }
  return true;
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

const [credentials, state] = await Promise.all([
  loadOrCreateCredentials(),
  loadOrCreateState(),
]);
const seenIds = new Set(state.seenMessageIds);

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

const handleRoomMessage = async ({
  conversationId,
  messageId,
  message,
  reply,
}) => {
  if (
    conversationId !== room.conversationId ||
    message.type !== "text" ||
    message.publicSignKey === credentials.publicSignKey ||
    !claimMessageId(seenIds, messageId)
  ) {
    return;
  }
  const sender = await resolveSenderName(message.publicSignKey);
  console.log(`[${room.title}] ${sender}: ${message.text}`);
  await reply(`Hi ${sender}, received: ${message.text}`);
  await saveState(state.relayToken, seenIds);
};

const replyInRoom = (text) =>
  sendMessageWithKey({
    conversationKey,
    conversation: room.conversationId,
    credentials,
    message: { type: "text", text },
  });

const listener = await listen({
  credentials,
  relayToken: state.relayToken,
  onMessage: handleRoomMessage,
});

const history = await getDecryptedMessages({
  conversationId: room.conversationId,
  credentials,
  limit: catchupLimit,
});
if ("error" in history) {
  throw new Error(`Failed to fetch room history: ${history.error}`);
}
await [...history.messages]
  .sort((a, b) => a.timestamp - b.timestamp)
  .reduce(
    (chain, msg) =>
      chain.then(() =>
        handleRoomMessage({
          conversationId: room.conversationId,
          messageId: msg.id,
          message: msg,
          reply: replyInRoom,
        })
      ),
    Promise.resolve(),
  );

const shutdown = () => {
  listener.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(`Persistent agent credentials: ${credentialsPath}`);
console.log(`Persistent relay/dedupe state: ${statePath}`);
console.log(
  `Encrypted room "${room.title}" (${room.conversationId}) is ready.`,
);
console.log(
  `Share this #join= link so 2+ people can join from desktop or phone:\n${inviteUrl}`,
);
