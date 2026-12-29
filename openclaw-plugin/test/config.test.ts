import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHANNEL_ID,
  DEFAULT_ACCOUNT_NAME,
  DEFAULT_BUTTON_TEXT,
  DEFAULT_POLL_INTERVAL_MS,
  MIN_POLL_INTERVAL_MS,
  deleteAliceAndBotAccount,
  isSenderAllowed,
  isValidAlias,
  listAliceAndBotAccountIds,
  normalizeAliasInput,
  resolveAliceAndBotAccount,
  setAliceAndBotAccountEnabled,
} from "../src/config.js";

describe("config resolution", () => {
  it("resolves sensible defaults with zero config", () => {
    const account = resolveAliceAndBotAccount({}, undefined, "/tmp/oc-state");
    expect(account.accountId).toBe("default");
    expect(account.enabled).toBe(true);
    expect(account.name).toBe(DEFAULT_ACCOUNT_NAME);
    expect(account.buttonText).toBe(DEFAULT_BUTTON_TEXT);
    expect(account.pollIntervalMs).toBe(DEFAULT_POLL_INTERVAL_MS);
    expect(account.dmPolicy).toBe("open");
    expect(account.allowFrom).toEqual([]);
    expect(account.credentialsPath).toBe(
      path.join("/tmp/oc-state", CHANNEL_ID, "default.json"),
    );
  });

  it("merges top-level config with named accounts and expands tilde paths", () => {
    const cfg = {
      channels: {
        [CHANNEL_ID]: {
          enabled: true,
          name: "Main Bot",
          buttonText: "Ask us",
          pollIntervalMs: 100,
          alias: "@Main_Bot",
          credentialsPath: "~/custom-bot.json",
          accounts: {
            docs: {
              name: "Docs Helper",
              alias: "docs_help",
              dmPolicy: "allowlist" as const,
              allowFrom: ["  pk_visitor_1  ", ""],
            },
          },
        },
      },
    };

    expect(listAliceAndBotAccountIds(cfg)).toEqual(["default", "docs"]);

    const def = resolveAliceAndBotAccount(cfg, "default", "/tmp/oc-state");
    expect(def.name).toBe("Main Bot");
    expect(def.alias).toBe("main_bot");
    expect(def.pollIntervalMs).toBe(MIN_POLL_INTERVAL_MS);
    expect(def.credentialsPath).toBe(path.join(os.homedir(), "custom-bot.json"));

    const docs = resolveAliceAndBotAccount(cfg, "docs", "/tmp/oc-state");
    expect(docs.name).toBe("Docs Helper");
    expect(docs.alias).toBe("docs_help");
    expect(docs.buttonText).toBe("Ask us");
    expect(docs.dmPolicy).toBe("allowlist");
    expect(docs.allowFrom).toEqual(["pk_visitor_1"]);
    expect(docs.credentialsPath).toBe(
      path.join("/tmp/oc-state", CHANNEL_ID, "docs.json"),
    );
  });

  it("validates and normalizes aliases", () => {
    expect(normalizeAliasInput(" @Support_01 ")).toBe("support_01");
    expect(isValidAlias("support_01")).toBe(true);
    expect(isValidAlias("too_long_alias_12345")).toBe(false);
    expect(isValidAlias("bad-dash")).toBe(false);
  });

  it("enforces dmPolicy open vs allowlist", () => {
    expect(
      isSenderAllowed({ dmPolicy: "open", allowFrom: [] }, "pk_anyone"),
    ).toBe(true);
    expect(
      isSenderAllowed(
        { dmPolicy: "allowlist", allowFrom: ["pk_allowed"] },
        "pk_allowed",
      ),
    ).toBe(true);
    expect(
      isSenderAllowed(
        { dmPolicy: "allowlist", allowFrom: ["pk_allowed"] },
        "pk_blocked",
      ),
    ).toBe(false);
    expect(
      isSenderAllowed({ dmPolicy: "allowlist", allowFrom: ["*"] }, "pk_anyone"),
    ).toBe(true);
  });

  it("toggles enabled state and deletes accounts cleanly", () => {
    const disabled = setAliceAndBotAccountEnabled({
      cfg: {},
      accountId: "default",
      enabled: false,
    });
    expect(resolveAliceAndBotAccount(disabled).enabled).toBe(false);

    const withNamed = setAliceAndBotAccountEnabled({
      cfg: { channels: { [CHANNEL_ID]: { enabled: true } } },
      accountId: "sales",
      enabled: true,
    });
    expect(listAliceAndBotAccountIds(withNamed)).toEqual(["default", "sales"]);

    const afterDelete = deleteAliceAndBotAccount({
      cfg: withNamed,
      accountId: "sales",
    });
    expect(listAliceAndBotAccountIds(afterDelete)).toEqual(["default"]);
  });
});
