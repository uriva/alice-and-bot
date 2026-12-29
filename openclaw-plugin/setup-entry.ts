import { defineSetupPluginEntry } from "openclaw/plugin-sdk/channel-core";
import { aliceAndBotSetupPlugin } from "./src/setup.js";

export default defineSetupPluginEntry(aliceAndBotSetupPlugin);
