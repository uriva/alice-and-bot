import type { PluginRuntime } from "openclaw/plugin-sdk/core";

let activeRuntime: PluginRuntime | null = null;

export const setAliceAndBotRuntime = (runtime: PluginRuntime): void => {
  activeRuntime = runtime;
};

export const tryGetAliceAndBotRuntime = (): PluginRuntime | null =>
  activeRuntime;

export const getAliceAndBotRuntime = (): PluginRuntime => {
  if (!activeRuntime) {
    throw new Error("Alice&Bot plugin runtime has not been initialized");
  }
  return activeRuntime;
};

export const resolvePluginStateDir = (): string | undefined => {
  try {
    return activeRuntime?.state?.resolveStateDir?.();
  } catch {
    return undefined;
  }
};
