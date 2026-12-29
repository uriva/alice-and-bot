import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Credentials, IncomingMessage, ListenOptions } from "alice-and-bot";
import type {
  ChannelAccountSnapshot,
  OpenClawConfig,
  PluginRuntime,
  ReplyPayload,
} from "openclaw/plugin-sdk/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createAliceAndBotPlugin,
  type AliceAndBotSdk,
} from "../src/channel.js";
import { CHANNEL_ID, resolveAliceAndBotAccount } from "../src/config.js";
import { aliceAndBotSetupContract } from "../src/setup.js";

const AGENT_CREDS: Credentials = {
  publicSignKey: "syn_agent_pk_0001",
  privateSignKey: "syn_agent_priv_sign_DO_NOT_LEAK",
  privateEncryptKey: "syn_agent_priv_enc_DO_NOT_LEAK",
  privatePqEncryptKey: "pq1-sk:syn_agent_priv_pq_DO_NOT_LEAK",
};

const VISITOR_PK = "syn_visitor_pk_9999";

describe("alice-and-bot channel plugin", () => {
  const tempDirs: string[] = [];

  const makeTempDir = async (): Promise<string> => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "aab-channel-test-"));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) await rm(dir, { recursive: true, force: true });
    }
  });

  const createMocks = (
    dispatchReply?: (deliver: (p: ReplyPayload) => Promise<void>) => Promise<void>,
  ) => {
    let capturedOnMessage: ListenOptions["onMessage"] | null = null;
    const stopMock = vi.fn();

    const sdk: AliceAndBotSdk = {
      createIdentity: vi.fn().mockResolvedValue(AGENT_CREDS),
      getProfile: vi.fn().mockResolvedValue({ name: "Test Visitor" }),
      setName: vi.fn().mockResolvedValue({ success: true }),
      setAlias: vi.fn().mockResolvedValue({ success: true }),
      setAvatar: vi.fn().mockResolvedValue({ success: true }),
      listen: vi.fn(async (opts: ListenOptions) => {
        capturedOnMessage = opts.onMessage;
        return {
          relayToken: "syn_relay_token",
          pollOnce: vi.fn().mockResolvedValue(0),
          stop: stopMock,
        };
      }),
      sendMessage: vi.fn().mockResolvedValue({ messageId: "msg_fallback_1" }),
      sendMessageWithKey: vi.fn().mockResolvedValue({ messageId: "msg_key_1" }),
      sendTyping: vi.fn().mockResolvedValue({ success: true }),
      embedScript: vi.fn(
        ({ participants, buttonText }) =>
          `<script data-pk="${participants[0]}" data-btn="${buttonText}"></script>`,
      ),
      chatWithMeLink: vi
        .fn()
        .mockResolvedValue("https://aliceandbot.com/chat?chatWith=syn_agen"),
    };

    const resolveAgentRoute = vi.fn().mockReturnValue({
      agentId: "main",
      accountId: "default",
      sessionKey: "agent:main:alice-and-bot:direct:syn_visitor_pk_9999",
    });
    const formatAgentEnvelope = vi.fn(({ body }: { body: string }) => body);
    const buildContext = vi.fn((params: unknown) => params);
    const dispatch = vi.fn(
      async (plan: {
        delivery: { deliver: (payload: ReplyPayload) => Promise<void> };
      }) => {
        if (dispatchReply) {
          await dispatchReply(plan.delivery.deliver);
        } else {
          await plan.delivery.deliver({ text: "Hello from OpenClaw!" });
        }
        return { dispatched: true };
      },
    );

    const mockRuntime = {
      channel: {
        routing: { resolveAgentRoute },
        reply: { formatAgentEnvelope },
        inbound: { buildContext, dispatch },
      },
    } as unknown as PluginRuntime;

    return {
      sdk,
      stopMock,
      mockRuntime,
      resolveAgentRoute,
      formatAgentEnvelope,
      buildContext,
      dispatch,
      getOnMessage: () => {
        if (!capturedOnMessage) throw new Error("listen was not called");
        return capturedOnMessage;
      },
    };
  };

  it("runs gateway lifecycle, dispatches inbound visitor message with typing, delivers reply with cached key, and stops on abort", async () => {
    const stateDir = await makeTempDir();
    const mocks = createMocks();
    const plugin = createAliceAndBotPlugin({
      sdk: mocks.sdk,
      getRuntime: () => mocks.mockRuntime,
      getStateDir: () => stateDir,
    });

    const cfg: OpenClawConfig = {
      channels: {
        [CHANNEL_ID]: {
          enabled: true,
          name: "Site Bot",
          alias: "site_bot",
          buttonText: "Help",
        },
      },
    };
    const account = resolveAliceAndBotAccount(cfg, "default", stateDir);
    const abortController = new AbortController();
    let status: ChannelAccountSnapshot = { accountId: "default", running: false };
    const logs: string[] = [];

    const startPromise = plugin.gateway!.startAccount!({
      cfg,
      accountId: "default",
      account,
      runtime: {} as never,
      abortSignal: abortController.signal,
      log: {
        info: (m) => logs.push(m),
        warn: (m) => logs.push(m),
        error: (m) => logs.push(m),
      },
      getStatus: () => status,
      setStatus: (next) => {
        status = next;
      },
    });

    await vi.waitFor(() => {
      expect(mocks.sdk.listen).toHaveBeenCalledTimes(1);
    });
    expect(status.running).toBe(true);
    expect(status.connected).toBe(true);
    expect(status.publicKey).toBe(AGENT_CREDS.publicSignKey);
    expect(logs.join("\n")).toContain('<script data-pk="syn_agent_pk_0001" data-btn="Help"></script>');
    expect(logs.join("\n")).not.toContain("DO_NOT_LEAK");

    const onMessage = mocks.getOnMessage();
    const incoming: IncomingMessage = {
      conversationId: "conv_123",
      conversationKey: "syn_aes_key_conv_123",
      messageId: "msg_in_1",
      message: {
        type: "text",
        text: "Hi, what are your hours?",
        publicSignKey: VISITOR_PK,
        timestamp: 1_700_000_000_000,
      },
      reply: vi.fn(),
    };

    await onMessage(incoming);

    expect(mocks.sdk.sendTyping).toHaveBeenNthCalledWith(1, {
      conversation: "conv_123",
      isTyping: true,
      publicSignKey: AGENT_CREDS.publicSignKey,
      credentials: AGENT_CREDS,
    });
    expect(mocks.sdk.sendTyping).toHaveBeenNthCalledWith(2, {
      conversation: "conv_123",
      isTyping: false,
      publicSignKey: AGENT_CREDS.publicSignKey,
      credentials: AGENT_CREDS,
    });
    expect(mocks.resolveAgentRoute).toHaveBeenCalledWith({
      cfg,
      channel: CHANNEL_ID,
      accountId: "default",
      peer: { kind: "direct", id: VISITOR_PK },
    });
    expect(mocks.sdk.sendMessageWithKey).toHaveBeenCalledWith({
      conversationKey: "syn_aes_key_conv_123",
      conversation: "conv_123",
      credentials: AGENT_CREDS,
      message: { type: "text", text: "Hello from OpenClaw!" },
    });

    // Self message, empty text, and non-text messages are ignored
    await onMessage({
      ...incoming,
      messageId: "msg_self",
      message: { ...incoming.message, publicSignKey: AGENT_CREDS.publicSignKey },
    });
    await onMessage({
      ...incoming,
      messageId: "msg_empty",
      message: { ...incoming.message, text: "   " },
    });
    await onMessage({
      ...incoming,
      messageId: "msg_reaction",
      message: {
        type: "reaction",
        reactTo: "msg_in_1",
        emoji: "👍",
        text: "",
        publicSignKey: VISITOR_PK,
        timestamp: 1_700_000_000_100,
      },
    });
    expect(mocks.dispatch).toHaveBeenCalledTimes(1);

    // Status snapshots never expose private keys
    const snapshot = await plugin.status!.buildAccountSnapshot!({
      account,
      cfg,
      runtime: status,
    });
    const summary = await plugin.status!.buildChannelSummary!({
      account,
      cfg,
      defaultAccountId: "default",
      snapshot,
    });
    expect(JSON.stringify({ snapshot, summary })).not.toContain("DO_NOT_LEAK");
    expect(summary).toMatchObject({
      configured: true,
      running: true,
      publicSignKey: AGENT_CREDS.publicSignKey,
      alias: "site_bot",
      chatUrl: "https://aliceandbot.com/chat?chatWith=syn_agen",
    });

    // Abort stops listener and resolves startAccount
    abortController.abort();
    await startPromise;
    expect(mocks.stopMock).toHaveBeenCalledTimes(1);
    expect(status.running).toBe(false);
  });

  it("enforces allowlist dmPolicy and still clears typing indicator if dispatch throws", async () => {
    const stateDir = await makeTempDir();
    const mocks = createMocks(async () => {
      throw new Error("Simulated agent error");
    });
    const plugin = createAliceAndBotPlugin({
      sdk: mocks.sdk,
      getRuntime: () => mocks.mockRuntime,
      getStateDir: () => stateDir,
    });

    const cfg: OpenClawConfig = {
      channels: {
        [CHANNEL_ID]: {
          enabled: true,
          dmPolicy: "allowlist",
          allowFrom: [VISITOR_PK],
        },
      },
    };
    const account = resolveAliceAndBotAccount(cfg, "default", stateDir);
    const abortController = new AbortController();
    let status: ChannelAccountSnapshot = { accountId: "default", running: false };

    const startPromise = plugin.gateway!.startAccount!({
      cfg,
      accountId: "default",
      account,
      runtime: {} as never,
      abortSignal: abortController.signal,
      getStatus: () => status,
      setStatus: (next) => {
        status = next;
      },
    });

    await vi.waitFor(() => {
      expect(mocks.sdk.listen).toHaveBeenCalledTimes(1);
    });

    const onMessage = mocks.getOnMessage();

    // Unlisted sender is dropped
    await onMessage({
      conversationId: "conv_unlisted",
      conversationKey: "syn_key_unlisted",
      messageId: "msg_drop",
      message: {
        type: "text",
        text: "Should be dropped",
        publicSignKey: "syn_unlisted_pk",
        timestamp: Date.now(),
      },
      reply: vi.fn(),
    });
    expect(mocks.dispatch).not.toHaveBeenCalled();

    // Allowed sender triggers dispatch; typing=false runs even on error
    await expect(
      onMessage({
        conversationId: "conv_allowed",
        conversationKey: "syn_key_allowed",
        messageId: "msg_ok",
        message: {
          type: "text",
          text: "Allowed message",
          publicSignKey: VISITOR_PK,
          timestamp: Date.now(),
        },
        reply: vi.fn(),
      }),
    ).rejects.toThrow("Simulated agent error");

    expect(mocks.sdk.sendTyping).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ conversation: "conv_allowed", isTyping: true }),
    );
    expect(mocks.sdk.sendTyping).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ conversation: "conv_allowed", isTyping: false }),
    );

    abortController.abort();
    await startPromise;
  });

  it("supports outbound sendText fallback without cached key and sendMedia formatting", async () => {
    const stateDir = await makeTempDir();
    const mocks = createMocks();
    const plugin = createAliceAndBotPlugin({
      sdk: mocks.sdk,
      getRuntime: () => mocks.mockRuntime,
      getStateDir: () => stateDir,
    });

    const cfg: OpenClawConfig = {
      channels: {
        [CHANNEL_ID]: { enabled: true },
      },
    };
    const account = resolveAliceAndBotAccount(cfg, "default", stateDir);
    const abortController = new AbortController();
    const startPromise = plugin.gateway!.startAccount!({
      cfg,
      accountId: "default",
      account,
      runtime: {} as never,
      abortSignal: abortController.signal,
      getStatus: () => ({ accountId: "default" }),
      setStatus: () => undefined,
    });
    await vi.waitFor(() => expect(mocks.sdk.listen).toHaveBeenCalledTimes(1));

    const res = await plugin.outbound!.sendText!({
      cfg,
      to: `${CHANNEL_ID}:conv_uncached`,
      text: "Fallback send",
      accountId: "default",
    });
    expect(res.channel).toBe(CHANNEL_ID);
    expect(res.messageId).toBe("msg_fallback_1");
    expect(mocks.sdk.sendMessage).toHaveBeenCalledWith({
      credentials: AGENT_CREDS,
      conversation: "conv_uncached",
      message: { type: "text", text: "Fallback send" },
    });

    await plugin.outbound!.sendMedia!({
      cfg,
      to: "conv_uncached",
      text: "Check this out",
      mediaUrl: "https://example.invalid/diagram.png",
      accountId: "default",
    });
    expect(mocks.sdk.sendMessage).toHaveBeenLastCalledWith({
      credentials: AGENT_CREDS,
      conversation: "conv_uncached",
      message: {
        type: "text",
        text: "Check this out\nhttps://example.invalid/diagram.png",
      },
    });

    abortController.abort();
    await startPromise;
  });

  it("validates and applies setupContract configuration", () => {
    expect(
      aliceAndBotSetupContract.validateInput?.({
        cfg: {},
        accountId: "default",
        input: { alias: "bad-alias!" },
      }),
    ).toContain("alias must match");

    expect(
      aliceAndBotSetupContract.validateInput?.({
        cfg: {},
        accountId: "default",
        input: { pollIntervalMs: 50 },
      }),
    ).toContain("pollIntervalMs");

    const updated = aliceAndBotSetupContract.applyAccountConfig({
      cfg: {},
      accountId: "docs",
      input: {
        name: "Docs Bot",
        alias: "docs_bot",
        buttonText: "Ask docs",
        dmPolicy: "open",
      },
    });
    const resolved = resolveAliceAndBotAccount(updated, "docs", "/tmp/state");
    expect(resolved.name).toBe("Docs Bot");
    expect(resolved.alias).toBe("docs_bot");
    expect(resolved.buttonText).toBe("Ask docs");
    expect(resolved.enabled).toBe(true);
  });
});
