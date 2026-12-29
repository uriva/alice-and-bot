import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Credentials } from "alice-and-bot";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ensureCredentials,
  readCredentialsIfPresent,
  readPublicSignKeyIfPresent,
  type CredentialsSdk,
} from "../src/credentials.js";

const SYNTHETIC_CREDS: Credentials = {
  publicSignKey: "syn_pub_sign_001",
  privateSignKey: "syn_priv_sign_secret_001",
  privateEncryptKey: "syn_priv_enc_secret_001",
  privatePqEncryptKey: "pq1-sk:syn_priv_pq_secret_001",
};

describe("credentials management", () => {
  const tempDirs: string[] = [];

  const makeTempDir = async (): Promise<string> => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "aab-creds-test-"));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) await rm(dir, { recursive: true, force: true });
    }
  });

  const makeSdk = (overrides: Partial<CredentialsSdk> = {}): CredentialsSdk => ({
    createIdentity: vi.fn().mockResolvedValue(SYNTHETIC_CREDS),
    getProfile: vi.fn().mockResolvedValue({
      name: "Website Assistant",
      alias: "support_bot",
      avatar: "https://example.invalid/avatar.png",
    }),
    setName: vi.fn().mockResolvedValue({ success: true }),
    setAlias: vi.fn().mockResolvedValue({ success: true }),
    setAvatar: vi.fn().mockResolvedValue({ success: true }),
    ...overrides,
  });

  it("auto-creates identity atomically with 0600 file perms and 0700 dir perms", async () => {
    const baseDir = await makeTempDir();
    const credsDir = path.join(baseDir, "nested-keys");
    const credsPath = path.join(credsDir, "default.json");
    const sdk = makeSdk();
    const infoLogs: string[] = [];

    const result = await ensureCredentials({
      account: {
        accountId: "default",
        name: "Support Agent",
        alias: "support_bot",
        avatar: "https://example.invalid/bot.png",
        credentialsPath: credsPath,
      },
      sdk,
      logger: { info: (m) => infoLogs.push(m) },
    });

    expect(result.created).toBe(true);
    expect(result.credentials).toEqual(SYNTHETIC_CREDS);
    expect(sdk.createIdentity).toHaveBeenCalledWith(
      "Support Agent",
      "support_bot",
      "agent",
    );
    expect(sdk.setAvatar).toHaveBeenCalledWith({
      avatar: "https://example.invalid/bot.png",
      credentials: SYNTHETIC_CREDS,
    });
    expect(sdk.setName).not.toHaveBeenCalled();
    expect(sdk.setAlias).not.toHaveBeenCalled();

    const fileStats = await stat(credsPath);
    const dirStats = await stat(credsDir);
    expect(fileStats.mode & 0o777).toBe(0o600);
    expect(dirStats.mode & 0o777).toBe(0o700);

    expect(infoLogs.join("\n")).not.toContain(SYNTHETIC_CREDS.privateSignKey);
    expect(infoLogs.join("\n")).not.toContain(SYNTHETIC_CREDS.privateEncryptKey);
    expect(infoLogs.join("\n")).not.toContain(
      SYNTHETIC_CREDS.privatePqEncryptKey ?? "",
    );

    const readBack = await readCredentialsIfPresent(credsPath);
    expect(readBack).toEqual(SYNTHETIC_CREDS);
    expect(await readPublicSignKeyIfPresent(credsPath)).toBe(
      SYNTHETIC_CREDS.publicSignKey,
    );
  });

  it("loads existing credentials and only syncs changed profile fields", async () => {
    const baseDir = await makeTempDir();
    const credsPath = path.join(baseDir, "default.json");
    const sdk = makeSdk();

    await ensureCredentials({
      account: {
        accountId: "default",
        name: "Website Assistant",
        alias: "support_bot",
        credentialsPath: credsPath,
      },
      sdk,
    });

    vi.clearAllMocks();
    const warnings: string[] = [];
    const secondSdk = makeSdk({
      getProfile: vi.fn().mockResolvedValue({
        name: "Old Name",
        alias: "old_alias",
        avatar: "https://example.invalid/same.png",
      }),
      setAlias: vi.fn().mockResolvedValue({
        success: false,
        error: "alias-taken",
      }),
    });

    const loaded = await ensureCredentials({
      account: {
        accountId: "default",
        name: "New Name",
        alias: "new_alias",
        avatar: "https://example.invalid/same.png",
        credentialsPath: credsPath,
      },
      sdk: secondSdk,
      logger: { warn: (m) => warnings.push(m) },
    });

    expect(loaded.created).toBe(false);
    expect(secondSdk.createIdentity).not.toHaveBeenCalled();
    expect(secondSdk.setName).toHaveBeenCalledWith({
      name: "New Name",
      credentials: SYNTHETIC_CREDS,
    });
    expect(secondSdk.setAlias).toHaveBeenCalledWith({
      alias: "new_alias",
      credentials: SYNTHETIC_CREDS,
    });
    expect(secondSdk.setAvatar).not.toHaveBeenCalled();
    expect(warnings.some((w) => w.includes("alias-taken"))).toBe(true);
  });

  it("returns null when credentials file is absent", async () => {
    const baseDir = await makeTempDir();
    const missingPath = path.join(baseDir, "missing.json");
    expect(await readCredentialsIfPresent(missingPath)).toBeNull();
    expect(await readPublicSignKeyIfPresent(missingPath)).toBeNull();
  });
});
