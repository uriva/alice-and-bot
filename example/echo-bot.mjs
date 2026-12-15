// Zero-server E2E encrypted echo bot for Node.js 20+.
// No public HTTPS endpoint or tunnel required — uses the built-in encrypted relay.
//
//   npm install alice-and-bot
//   node example/echo-bot.mjs

import process from "node:process";
import { chatWithMeLink, createIdentity, listen } from "alice-and-bot";

const bot = await createIdentity("Echo Bot", undefined, "agent");

const listener = await listen({
  credentials: bot,
  onMessage: async ({ message, reply }) => {
    if (message.type !== "text") return;
    console.log(`Incoming: ${message.text}`);
    await reply(`Echo: ${message.text}`);
  },
});

const shutdown = () => {
  listener.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(
  `Live E2E encrypted bot ready. Open this link on desktop or phone:\n${await chatWithMeLink(
    bot.publicSignKey,
  )}`,
);
