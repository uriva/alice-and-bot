import crypto from "node:crypto";
import { chmod, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createIdentity,
  getProfile,
  setAlias,
  setAvatar,
  setName,
  type Credentials,
} from "alice-and-bot";
import type { ResolvedAliceAndBotAccount } from "./config.js";

export type CredentialsLogger = {
  info?: (msg: string) => void;
  warn?: (msg: string) => void;
};

export type CredentialsSdk = {
  createIdentity: typeof createIdentity;
  getProfile: typeof getProfile;
  setName: typeof setName;
  setAlias: typeof setAlias;
  setAvatar: typeof setAvatar;
};

export const defaultCredentialsSdk: CredentialsSdk = {
  createIdentity,
  getProfile,
  setName,
  setAlias,
  setAvatar,
};

const isCredentials = (value: unknown): value is Credentials => {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.publicSignKey === "string" &&
    candidate.publicSignKey.length > 0 &&
    typeof candidate.privateSignKey === "string" &&
    candidate.privateSignKey.length > 0 &&
    typeof candidate.privateEncryptKey === "string" &&
    candidate.privateEncryptKey.length > 0
  );
};

const isEnoent = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: unknown }).code === "ENOENT";

export const readCredentialsIfPresent = async (
  credentialsPath: string,
): Promise<Credentials | null> => {
  try {
    const raw = await readFile(credentialsPath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!isCredentials(parsed)) {
      throw new Error(
        `Invalid Alice&Bot credentials file at ${credentialsPath}: missing required key fields`,
      );
    }
    return parsed;
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
};

export const readPublicSignKeyIfPresent = async (
  credentialsPath: string,
): Promise<string | null> => {
  const credentials = await readCredentialsIfPresent(credentialsPath);
  return credentials?.publicSignKey ?? null;
};

export const writeCredentialsAtomically = async (
  credentialsPath: string,
  credentials: Credentials,
): Promise<void> => {
  const dir = path.dirname(credentialsPath);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700).catch(() => undefined);

  const tmpPath = `${credentialsPath}.tmp.${process.pid}.${crypto.randomUUID()}`;
  const payload = `${JSON.stringify(credentials, null, 2)}\n`;
  try {
    await writeFile(tmpPath, payload, { encoding: "utf8", mode: 0o600 });
    await chmod(tmpPath, 0o600);
    await rename(tmpPath, credentialsPath);
    await chmod(credentialsPath, 0o600);
  } catch (error) {
    await unlink(tmpPath).catch(() => undefined);
    throw error;
  }
};

const syncConfiguredProfile = async ({
  credentials,
  account,
  created,
  sdk,
  logger,
}: {
  credentials: Credentials;
  account: Pick<ResolvedAliceAndBotAccount, "name" | "alias" | "avatar">;
  created: boolean;
  sdk: CredentialsSdk;
  logger?: CredentialsLogger;
}): Promise<void> => {
  if (created) {
    if (account.avatar) {
      const avatarResult = await sdk.setAvatar({
        avatar: account.avatar,
        credentials,
      });
      if (!avatarResult.success) {
        logger?.warn?.(
          `[alice-and-bot] Could not set avatar: ${avatarResult.error}`,
        );
      }
    }
    return;
  }

  const currentProfile = await sdk
    .getProfile(credentials.publicSignKey)
    .catch(() => null);

  if (account.name && currentProfile?.name !== account.name) {
    const res = await sdk.setName({ name: account.name, credentials });
    if (!res.success) {
      logger?.warn?.(`[alice-and-bot] Could not sync display name: ${res.error}`);
    }
  }

  if (account.alias && currentProfile?.alias !== account.alias) {
    const res = await sdk.setAlias({ alias: account.alias, credentials });
    if (!res.success) {
      logger?.warn?.(
        `[alice-and-bot] Could not sync alias "${account.alias}": ${res.error}`,
      );
    }
  }

  if (account.avatar && currentProfile?.avatar !== account.avatar) {
    const res = await sdk.setAvatar({ avatar: account.avatar, credentials });
    if (!res.success) {
      logger?.warn?.(`[alice-and-bot] Could not sync avatar: ${res.error}`);
    }
  }
};

export const ensureCredentials = async ({
  account,
  sdk = defaultCredentialsSdk,
  logger,
}: {
  account: Pick<
    ResolvedAliceAndBotAccount,
    "accountId" | "name" | "alias" | "avatar" | "credentialsPath"
  >;
  sdk?: CredentialsSdk;
  logger?: CredentialsLogger;
}): Promise<{ credentials: Credentials; created: boolean }> => {
  const existing = await readCredentialsIfPresent(account.credentialsPath);
  if (existing) {
    await syncConfiguredProfile({
      credentials: existing,
      account,
      created: false,
      sdk,
      logger,
    });
    return { credentials: existing, created: false };
  }

  const created = await sdk.createIdentity(
    account.name,
    account.alias,
    "agent",
  );
  await writeCredentialsAtomically(account.credentialsPath, created);
  logger?.info?.(
    `[alice-and-bot] Created new E2E identity for account "${account.accountId}" at ${account.credentialsPath} (0600)`,
  );

  await syncConfiguredProfile({
    credentials: created,
    account,
    created: true,
    sdk,
    logger,
  });

  return { credentials: created, created: true };
};
