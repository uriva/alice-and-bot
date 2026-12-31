import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Credentials } from "alice-and-bot";
import type { OpenClawConfig, OpenClawPluginApi } from "openclaw/plugin-sdk/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRegisterAliceAndBotCli,
  type SnippetCommandOptions,
} from "../src/cli.js";
import { CHANNEL_ID } from "../src/config.js";

const SYNTHETIC_CREDS: Credentials = {
  publicSignKey: "syn_cli_pub_001",
  privateSignKey: "syn_cli_priv_sign_SECRET",
  privateEncryptKey: "syn_cli_priv_enc_SECRET",
  privatePqEncryptKey: "pq1-sk:syn_cli_priv_pq_SECRET",
};

type FakeCommand = {
  name: string;
  subcommands: Map<string, FakeCommand>;
  actionFn?: (opts: SnippetCommandOptions) => Promise<void> | void;
  command: (name: string) => FakeCommand;
  description: (_desc: string) => FakeCommand;
  option: (_flags: string, _desc?: string, _def?: unknown) => FakeCommand;
  action: (fn: (opts: SnippetCommandOptions) => Promise<void> | void) => FakeCommand;
};

const makeFakeProgram = (name = "openclaw"): FakeCommand => {
  const cmd: FakeCommand = {
    name,
    subcommands: new Map(),
    command(subName: string) {
      const child = makeFakeProgram(subName);
      cmd.subcommands.set(subName, child);
      return child;
    },
    description() {
      return cmd;
    },
    option() {
      return cmd;
    },
    action(fn) {
      cmd.actionFn = fn;
      return cmd;
    },
  };
  return cmd;
};

describe("CLI snippet command", () => {
  const tempDirs: string[] = [];

  const makeTempDir = async (): Promise<string> => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "aab-cli-test-"));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) await rm(dir, { recursive: true, force: true });
    }
  });

  it("guides user when credentials are missing and creates/prints snippet with --init without leaking secrets", async () => {
    const stateDir = await makeTempDir();
    const lines: string[] = [];
    const credentialsSdk = {
      createIdentity: vi.fn().mockResolvedValue(SYNTHETIC_CREDS),
      getProfile: vi.fn().mockResolvedValue(null),
      setName: vi.fn().mockResolvedValue({ success: true }),
      setAlias: vi.fn().mockResolvedValue({ success: true }),
      setAvatar: vi.fn().mockResolvedValue({ success: true }),
    };
    const snippetSdk = {
      embedScript: vi.fn(
        ({ participants, buttonText }) =>
          `<script src="widget.js" data-pk="${participants[0]}" data-btn="${buttonText}"></script>`,
      ),
      chatWithMeLink: vi
        .fn()
        .mockResolvedValue("https://aliceandbot.com/chat?chatWith=syn_cli_"),
    };

    const registerCli = createRegisterAliceAndBotCli({
      credentialsSdk,
      snippetSdk,
      getStateDir: () => stateDir,
      writeLine: (line) => lines.push(line),
    });

    const program = makeFakeProgram();
    const cfg: OpenClawConfig = {
      channels: {
        [CHANNEL_ID]: {
          enabled: true,
          name: "CLI Bot",
          alias: "cli_bot",
          buttonText: "Chat now",
        },
      },
    };

    const registerApi = {
      registerCli: vi.fn((registrar) => {
        registrar({
          program: program as never,
          parentPath: [],
          config: cfg,
          logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        });
      }),
    } as unknown as OpenClawPluginApi;

    registerCli(registerApi);
    const snippetCmd = program.subcommands.get(CHANNEL_ID)?.subcommands.get("snippet");
    expect(snippetCmd?.actionFn).toBeTypeOf("function");

    // Without --init, does not create credentials
    await snippetCmd!.actionFn!({ account: "default", init: false, json: false });
    expect(credentialsSdk.createIdentity).not.toHaveBeenCalled();
    expect(lines.join("\n")).toContain("--init");

    // With --init, creates credentials and outputs snippet
    lines.length = 0;
    await snippetCmd!.actionFn!({ account: "default", init: true, json: false });
    expect(credentialsSdk.createIdentity).toHaveBeenCalledTimes(1);
    const textOutput = lines.join("\n");
    expect(textOutput).toContain("syn_cli_pub_001");
    expect(textOutput).toContain("https://aliceandbot.com/chat?chatWith=syn_cli_");
    expect(textOutput).toContain(
      "https://aliceandbot.com/widget?key=syn_cli_pub_001&button=Chat+now",
    );
    expect(textOutput).toContain('data-btn="Chat now"');
    expect(textOutput).not.toContain("SECRET");

    // With --json, outputs structured metadata without private keys
    lines.length = 0;
    await snippetCmd!.actionFn!({
      account: "default",
      init: false,
      buttonText: "Custom Button",
      json: true,
    });
    const parsed = JSON.parse(lines.join("\n"));
    expect(parsed).toMatchObject({
      accountId: "default",
      publicSignKey: "syn_cli_pub_001",
      alias: "cli_bot",
      buttonText: "Custom Button",
      chatUrl: "https://aliceandbot.com/chat?chatWith=syn_cli_",
      widgetDemoUrl:
        "https://aliceandbot.com/widget?key=syn_cli_pub_001&button=Custom+Button",
    });
    expect(JSON.stringify(parsed)).not.toContain("SECRET");
  });
});
