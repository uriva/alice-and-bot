import os from "node:os";
import path from "node:path";
import {
  DEFAULT_ACCOUNT_ID,
  normalizeAccountId,
  type OpenClawConfig,
} from "openclaw/plugin-sdk/core";

export const CHANNEL_ID = "alice-and-bot" as const;
export const DEFAULT_ACCOUNT_NAME = "Website Assistant";
export const DEFAULT_BUTTON_TEXT = "Chat with us";
export const DEFAULT_POLL_INTERVAL_MS = 2_000;
export const MIN_POLL_INTERVAL_MS = 200;
export const MAX_TEXT_CHUNK_LENGTH = 3_500;
export const ALIAS_PATTERN = /^[a-z0-9_]{1,15}$/;

export type AliceAndBotDmPolicy = "open" | "allowlist";

export type AliceAndBotAccountConfig = {
  enabled?: boolean;
  name?: string;
  alias?: string;
  avatar?: string;
  buttonText?: string;
  credentialsPath?: string;
  pollIntervalMs?: number;
  dmPolicy?: AliceAndBotDmPolicy;
  allowFrom?: string[];
};

export type AliceAndBotChannelConfig = AliceAndBotAccountConfig & {
  accounts?: Record<string, AliceAndBotAccountConfig>;
};

export type ResolvedAliceAndBotAccount = {
  accountId: string;
  enabled: boolean;
  name: string;
  alias?: string;
  avatar?: string;
  buttonText: string;
  credentialsPath: string;
  pollIntervalMs: number;
  dmPolicy: AliceAndBotDmPolicy;
  allowFrom: string[];
  config: AliceAndBotAccountConfig;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const normalizeAliasInput = (raw?: string): string | undefined => {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.trim().replace(/^@+/, "").toLowerCase();
  return cleaned.length > 0 ? cleaned : undefined;
};

export const isValidAlias = (alias: string): boolean => ALIAS_PATTERN.test(alias);

export const normalizeAllowFrom = (
  entries?: ReadonlyArray<string | number> | null,
): string[] =>
  (entries ?? [])
    .map((entry) => String(entry).trim())
    .filter((entry) => entry.length > 0);

const expandHomePath = (inputPath: string): string => {
  if (inputPath === "~") return os.homedir();
  if (inputPath.startsWith("~/")) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
};

const sanitizeAccountFileName = (accountId: string): string =>
  accountId.replace(/[^a-zA-Z0-9._-]/g, "_") || DEFAULT_ACCOUNT_ID;

export const resolveDefaultCredentialsPath = (
  accountId: string,
  stateDir?: string,
): string => {
  const baseDir = stateDir?.trim() || path.join(os.homedir(), ".openclaw");
  return path.join(
    baseDir,
    CHANNEL_ID,
    `${sanitizeAccountFileName(accountId)}.json`,
  );
};

export const getChannelConfig = (
  cfg: OpenClawConfig,
): AliceAndBotChannelConfig | undefined => {
  const channels = isRecord(cfg.channels) ? cfg.channels : undefined;
  const raw = channels?.[CHANNEL_ID];
  return isRecord(raw) ? (raw as AliceAndBotChannelConfig) : undefined;
};

export const hasConfiguredAliceAndBotChannel = (cfg: OpenClawConfig): boolean => {
  const section = getChannelConfig(cfg);
  if (!section) return false;
  return section.enabled !== false;
};

export const listAliceAndBotAccountIds = (cfg: OpenClawConfig): string[] => {
  const section = getChannelConfig(cfg);
  const ids = new Set<string>([DEFAULT_ACCOUNT_ID]);
  if (section && isRecord(section.accounts)) {
    for (const key of Object.keys(section.accounts)) {
      const normalized = normalizeAccountId(key);
      if (normalized) ids.add(normalized);
    }
  }
  return Array.from(ids);
};

const resolvePollIntervalMs = (raw?: number): number => {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return DEFAULT_POLL_INTERVAL_MS;
  }
  return Math.max(MIN_POLL_INTERVAL_MS, Math.floor(raw));
};

const resolveDmPolicy = (raw?: string): AliceAndBotDmPolicy =>
  raw === "allowlist" ? "allowlist" : "open";

const trimOrUndefined = (raw?: string): string | undefined => {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export const resolveAliceAndBotAccount = (
  cfg: OpenClawConfig,
  accountId?: string | null,
  stateDir?: string,
): ResolvedAliceAndBotAccount => {
  const normalizedId = normalizeAccountId(accountId) || DEFAULT_ACCOUNT_ID;
  const section = getChannelConfig(cfg);
  const rawAccounts = section && isRecord(section.accounts)
    ? section.accounts
    : undefined;
  const accountOverride = rawAccounts && isRecord(rawAccounts[normalizedId])
    ? (rawAccounts[normalizedId] as AliceAndBotAccountConfig)
    : undefined;

  const baseEnabled = section?.enabled !== false;
  const enabled = accountOverride?.enabled !== undefined
    ? baseEnabled && accountOverride.enabled
    : baseEnabled;

  const name =
    trimOrUndefined(accountOverride?.name) ??
    trimOrUndefined(section?.name) ??
    DEFAULT_ACCOUNT_NAME;

  const aliasCandidate = normalizeAliasInput(
    accountOverride?.alias ?? (normalizedId === DEFAULT_ACCOUNT_ID ? section?.alias : undefined),
  );
  const alias = aliasCandidate && isValidAlias(aliasCandidate)
    ? aliasCandidate
    : undefined;

  const avatar =
    trimOrUndefined(accountOverride?.avatar) ??
    trimOrUndefined(section?.avatar);

  const buttonText =
    trimOrUndefined(accountOverride?.buttonText) ??
    trimOrUndefined(section?.buttonText) ??
    DEFAULT_BUTTON_TEXT;

  const configuredPath =
    trimOrUndefined(accountOverride?.credentialsPath) ??
    (normalizedId === DEFAULT_ACCOUNT_ID
      ? trimOrUndefined(section?.credentialsPath)
      : undefined);

  const credentialsPath = configuredPath
    ? path.resolve(expandHomePath(configuredPath))
    : resolveDefaultCredentialsPath(normalizedId, stateDir);

  const pollIntervalMs = resolvePollIntervalMs(
    accountOverride?.pollIntervalMs ?? section?.pollIntervalMs,
  );

  const dmPolicy = resolveDmPolicy(
    accountOverride?.dmPolicy ?? section?.dmPolicy,
  );

  const allowFrom = normalizeAllowFrom(
    accountOverride?.allowFrom ?? section?.allowFrom,
  );

  return {
    accountId: normalizedId,
    enabled,
    name,
    alias,
    avatar,
    buttonText,
    credentialsPath,
    pollIntervalMs,
    dmPolicy,
    allowFrom,
    config: accountOverride ?? section ?? {},
  };
};

export const isSenderAllowed = (
  account: Pick<ResolvedAliceAndBotAccount, "dmPolicy" | "allowFrom">,
  senderPublicSignKey: string,
): boolean => {
  if (account.dmPolicy === "open") return true;
  if (account.allowFrom.includes("*")) return true;
  return account.allowFrom.includes(senderPublicSignKey);
};

export const setAliceAndBotAccountEnabled = ({
  cfg,
  accountId,
  enabled,
}: {
  cfg: OpenClawConfig;
  accountId: string;
  enabled: boolean;
}): OpenClawConfig => {
  const normalizedId = normalizeAccountId(accountId) || DEFAULT_ACCOUNT_ID;
  const existing = getChannelConfig(cfg) ?? {};
  const nextSection: AliceAndBotChannelConfig =
    normalizedId === DEFAULT_ACCOUNT_ID
      ? { ...existing, enabled }
      : {
          ...existing,
          accounts: {
            ...(existing.accounts ?? {}),
            [normalizedId]: {
              ...(existing.accounts?.[normalizedId] ?? {}),
              enabled,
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
};

export const deleteAliceAndBotAccount = ({
  cfg,
  accountId,
}: {
  cfg: OpenClawConfig;
  accountId: string;
}): OpenClawConfig => {
  const normalizedId = normalizeAccountId(accountId) || DEFAULT_ACCOUNT_ID;
  const existing = getChannelConfig(cfg);
  if (!existing) return cfg;

  if (normalizedId === DEFAULT_ACCOUNT_ID) {
    const nextChannels = { ...(cfg.channels ?? {}) };
    delete nextChannels[CHANNEL_ID];
    return { ...cfg, channels: nextChannels };
  }

  if (!existing.accounts || !(normalizedId in existing.accounts)) {
    return cfg;
  }

  const nextAccounts = { ...existing.accounts };
  delete nextAccounts[normalizedId];
  return {
    ...cfg,
    channels: {
      ...(cfg.channels ?? {}),
      [CHANNEL_ID]: {
        ...existing,
        accounts: nextAccounts,
      },
    },
  };
};
