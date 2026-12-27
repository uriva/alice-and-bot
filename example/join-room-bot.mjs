// Multi-person E2E encrypted room bot for Node.js 20+.
// Persists its keypair locally, blocks unsolicited DMs, joins a #join= room
// invite link, and replies over the built-in encrypted relay (no public server).
//
//   npm install alice-and-bot
//   ALICEANDBOT_INVITE="https://aliceandbot.com/chat#join=..." node example/join-room-bot.mjs

import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import {
  createIdentity,
  joinRoomWithInvite,
  listen,
  parseRoomInvite,
  setIncomingConversationsDisabled,
} from "alice-and-bot";

const credentialsPath = process.env.ALICEANDBOT_CREDENTIALS_FILE ??
  "./agent-credentials.json";
const agentName = process.env.ALICEANDBOT_NAME ?? "Room Bot";
const inviteInput = process.env.ALICEANDBOT_INVITE ?? "";

const loadOrCreateAgentCredentials = async () => {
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

const parsedInvite = parseRoomInvite(inviteInput);
if (!parsedInvite) {
  console.error(
    "Set ALICEANDBOT_INVITE to a valid https://aliceandbot.com/chat#join=... link.",
  );
  process.exit(1);
}

const credentials = await loadOrCreateAgentCredentials();

const lockResult = await setIncomingConversationsDisabled({
  disabled: true,
  credentials,
});
if (!lockResult.success) {
  throw new Error(
    `Failed to disable unsolicited incoming chats: ${lockResult.error}`,
  );
}

const joined = await joinRoomWithInvite({
  invite: parsedInvite,
  credentials,
});
if (!joined.success) {
  throw new Error(`Failed to join room: ${joined.error}`);
}

const listener = await listen({
  credentials,
  onMessage: async ({ conversationId, message, reply }) => {
    if (conversationId !== joined.conversationId || message.type !== "text") {
      return;
    }
    console.log(`[${joined.title || conversationId}] ${message.text}`);
    await reply(`Received in room: ${message.text}`);
  },
});

const shutdown = () => {
  listener.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(
  `Joined encrypted room "${
    joined.title || joined.conversationId
  }" (${joined.conversationId}). Listening for messages...`,
);
