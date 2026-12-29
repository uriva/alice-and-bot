import { defineChannelPluginEntry } from "openclaw/plugin-sdk/channel-core";
import { aliceAndBotPlugin } from "./src/channel.js";
import { registerAliceAndBotCli } from "./src/cli.js";
import { CHANNEL_ID } from "./src/config.js";
import { setAliceAndBotRuntime } from "./src/runtime.js";

export { aliceAndBotPlugin, createAliceAndBotPlugin } from "./src/channel.js";
export {
  CHANNEL_ID,
  resolveAliceAndBotAccount,
  listAliceAndBotAccountIds,
} from "./src/config.js";
export { buildEmbedInfo, buildEmbedSnippet } from "./src/snippet.js";

export default defineChannelPluginEntry({
  id: CHANNEL_ID,
  name: "Alice&Bot Website Chat Widget",
  description:
    "Connect your OpenClaw agent to a 1-line end-to-end encrypted website chat widget powered by Alice&Bot.",
  plugin: aliceAndBotPlugin,
  setRuntime: setAliceAndBotRuntime,
  registerCliMetadata: registerAliceAndBotCli,
});
