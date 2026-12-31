// Zero-server E2E encrypted website chat widget agent for Node.js 20+.
// Persists its keypair to disk so restarts keep the same agent identity and
// embed snippet, leaves incoming conversations enabled so website visitors can
// start new encrypted chats, listens over the built-in relay (no public HTTPS
// webhook server needed), and prints a ready-to-paste HTML <script> snippet.
//
//   npm install alice-and-bot
//   node example/website-widget-bot.mjs

import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { createIdentity, getProfile, listen } from "alice-and-bot";

const credentialsPath = process.env.ALICEANDBOT_CREDENTIALS_FILE ??
  "./widget-agent-credentials.json";
const agentName = process.env.ALICEANDBOT_NAME ?? "Website Support Bot";
const widgetScriptUrl =
  "https://storage.googleapis.com/alice-and-bot/widget/dist/widget.iife.js";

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

const resolveSenderName = async (publicSignKey) => {
  const cached = senderNameCache.get(publicSignKey);
  if (cached) return cached;
  const profile = await getProfile(publicSignKey).catch(() => null);
  const label = profile?.name?.trim() ||
    (profile?.alias ? `@${profile.alias}` : publicSignKey.slice(0, 8));
  senderNameCache.set(publicSignKey, label);
  return label;
};

const buildWidgetDemoUrl = (publicSignKey) =>
  `https://aliceandbot.com/widget?key=${encodeURIComponent(publicSignKey)}`;

const buildWidgetSnippet = (publicSignKey) => {
  const params = JSON.stringify({
    participants: [publicSignKey],
    buttonText: "Chat with us",
  });
  return `<script
  src="${widgetScriptUrl}"
  async
  onload='aliceAndBot.loadChatWidget(${params})'
></script>`;
};

const credentials = await loadOrCreateCredentials();

// Leave incoming conversations enabled (the default) so any website visitor
// using the embed widget can open a new end-to-end encrypted chat with this
// agent.
const listener = await listen({
  credentials,
  onMessage: async ({ conversationId, message, reply }) => {
    if (message.type !== "text") return;
    const sender = await resolveSenderName(message.publicSignKey);
    console.log(`[${conversationId}] ${sender}: ${message.text}`);
    await reply(
      `Hi ${sender}! Thanks for reaching out — you said: ${message.text}`,
    );
  },
});

const shutdown = () => {
  listener.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(`Persistent widget agent credentials: ${credentialsPath}`);
console.log(`Agent publicSignKey: ${credentials.publicSignKey}`);
console.log(
  `\nPaste this snippet into any HTML page:\n\n${
    buildWidgetSnippet(credentials.publicSignKey)
  }\n`,
);
console.log(
  `Test live now or share with teammates (no HTML file needed):\n${
    buildWidgetDemoUrl(credentials.publicSignKey)
  }\n`,
);
console.log("Listening for encrypted website visitor messages...");
