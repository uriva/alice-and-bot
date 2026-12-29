import {
  DEFAULT_ACCOUNT_ID,
  normalizeAccountId,
  type ChannelMeta,
  type ChannelPlugin,
  type OpenClawConfig,
} from "openclaw/plugin-sdk/core";
import { defineChannelSetupContract } from "openclaw/plugin-sdk/channel-setup";
import {
  CHANNEL_ID,
  deleteAliceAndBotAccount,
  getChannelConfig,
  hasConfiguredAliceAndBotChannel,
  isValidAlias,
  listAliceAndBotAccountIds,
  normalizeAliasInput,
  normalizeAllowFrom,
  resolveAliceAndBotAccount,
  setAliceAndBotAccountEnabled,
  type AliceAndBotAccountConfig,
  type AliceAndBotChannelConfig,
  type ResolvedAliceAndBotAccount,
} from "./config.js";
import { resolvePluginStateDir } from "./runtime.js";

export const aliceAndBotMeta: ChannelMeta = {
  id: CHANNEL_ID,
  label: "Alice&Bot",
  selectionLabel: "Alice&Bot (Website Chat Widget)",
  detailLabel: "Alice&Bot Website Chat Widget",
  docsPath: "https://aliceandbot.com/widget",
  docsLabel: "alice-and-bot",
  blurb: "1-line end-to-end encrypted website chat widget with zero signup.",
  markdownCapable: true,
};

export const aliceAndBotCapabilities: ChannelPlugin["capabilities"] = {
  chatTypes: ["direct"],
  media: true,
  blockStreaming: false,
};

export const aliceAndBotConfigAdapter: ChannelPlugin<ResolvedAliceAndBotAccount>["config"] = {
  listAccountIds: (cfg) => listAliceAndBotAccountIds(cfg),
  resolveAccount: (cfg, accountId) =>
    resolveAliceAndBotAccount(cfg, accountId, resolvePluginStateDir()),
  defaultAccountId: () => DEFAULT_ACCOUNT_ID,
  setAccountEnabled: ({ cfg, accountId, enabled }) =>
    setAliceAndBotAccountEnabled({ cfg, accountId, enabled }),
  deleteAccount: ({ cfg, accountId }) =>
    deleteAliceAndBotAccount({ cfg, accountId }),
  isEnabled: (account) => account.enabled,
  isConfigured: () => true,
  hasConfiguredState: ({ cfg }) => hasConfiguredAliceAndBotChannel(cfg),
  describeAccount: (account) => ({
    accountId: account.accountId,
    name: account.name,
    enabled: account.enabled,
    configured: true,
  }),
  resolveAllowFrom: ({ cfg, accountId }) =>
    resolveAliceAndBotAccount(cfg, accountId, resolvePluginStateDir()).allowFrom,
  formatAllowFrom: ({ allowFrom }) => normalizeAllowFrom(allowFrom),
};

export const aliceAndBotSetupContract = defineChannelSetupContract({
  fields: {
    alias: {
      kind: "string",
      cli: {
        flags: "--alias <handle>",
        description:
          "Optional public handle without @ (lowercase letters, digits, underscore, max 15 chars)",
      },
    },
    avatar: {
      kind: "string",
      cli: {
        flags: "--avatar <url>",
        description: "Optional avatar URL displayed in the chat widget",
      },
    },
    buttonText: {
      kind: "string",
      cli: {
        flags: "--button-text <label>",
        description: "Widget launcher button text (default: Chat with us)",
      },
    },
    credentialsPath: {
      kind: "string",
      cli: {
        flags: "--credentials-path <path>",
        description: "Path to store local E2E identity JSON (0600 permissions)",
      },
    },
    pollIntervalMs: {
      kind: "integer",
      cli: {
        flags: "--poll-interval-ms <ms>",
        description: "Relay polling interval in milliseconds (default: 2000)",
      },
    },
    dmPolicy: {
      kind: "choice",
      choices: ["open", "allowlist"] as const,
      cli: {
        flags: "--dm-policy <policy>",
        description: "Visitor DM policy: open or allowlist (default: open)",
      },
    },
    allowFrom: {
      kind: "string-list",
      cli: {
        flags: "--allow-from <keys...>",
        description: "Allowed visitor publicSignKeys when dmPolicy is allowlist",
      },
    },
  },
  adapter: {
    resolveAccountId: ({ accountId }) =>
      normalizeAccountId(accountId) || DEFAULT_ACCOUNT_ID,
    validateInput: ({ input }) => {
      if (input.alias !== undefined) {
        const normalized = normalizeAliasInput(input.alias);
        if (!normalized || !isValidAlias(normalized)) {
          return "alias must match ^[a-z0-9_]{1,15}$ (lowercase letters, digits, underscores, max 15 chars)";
        }
      }
      if (
        input.pollIntervalMs !== undefined &&
        (!Number.isFinite(input.pollIntervalMs) || input.pollIntervalMs < 200)
      ) {
        return "pollIntervalMs must be an integer >= 200";
      }
      return null;
    },
    applyAccountConfig: ({ cfg, accountId, input }): OpenClawConfig => {
      const normalizedId = normalizeAccountId(accountId) || DEFAULT_ACCOUNT_ID;
      const existing = getChannelConfig(cfg) ?? {};
      const patch: AliceAndBotAccountConfig = {
        enabled: true,
        ...(input.name?.trim() ? { name: input.name.trim() } : {}),
        ...(input.alias !== undefined
          ? { alias: normalizeAliasInput(input.alias) }
          : {}),
        ...(input.avatar?.trim() ? { avatar: input.avatar.trim() } : {}),
        ...(input.buttonText?.trim()
          ? { buttonText: input.buttonText.trim() }
          : {}),
        ...(input.credentialsPath?.trim()
          ? { credentialsPath: input.credentialsPath.trim() }
          : {}),
        ...(input.pollIntervalMs !== undefined
          ? { pollIntervalMs: Math.floor(input.pollIntervalMs) }
          : {}),
        ...(input.dmPolicy ? { dmPolicy: input.dmPolicy } : {}),
        ...(input.allowFrom
          ? { allowFrom: normalizeAllowFrom(input.allowFrom) }
          : {}),
      };

      const nextSection: AliceAndBotChannelConfig =
        normalizedId === DEFAULT_ACCOUNT_ID
          ? { ...existing, ...patch }
          : {
              ...existing,
              enabled: existing.enabled ?? true,
              accounts: {
                ...(existing.accounts ?? {}),
                [normalizedId]: {
                  ...(existing.accounts?.[normalizedId] ?? {}),
                  ...patch,
                },
              },
            };

      return {
        ...cfg,
        channels: {
          ...(cfg.channels ?? {}),
          [CHANNEL_ID]: nextSection,
        },
      };
    },
  },
});

export const aliceAndBotSetupPlugin = {
  id: CHANNEL_ID,
  meta: aliceAndBotMeta,
  capabilities: aliceAndBotCapabilities,
  config: aliceAndBotConfigAdapter,
  setupContract: aliceAndBotSetupContract,
};
