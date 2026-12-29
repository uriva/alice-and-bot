import {
  chatWithMeLink,
  createIdentity,
  embedScript,
  getProfile,
  listen,
  sendMessage,
  sendMessageWithKey,
  sendTyping,
  setAlias,
  setAvatar,
  setName,
  type Credentials,
  type IncomingMessage,
} from "alice-and-bot";
import {
  DEFAULT_ACCOUNT_ID,
  stripChannelTargetPrefix,
  type ChannelAccountSnapshot,
  type ChannelPlugin,
  type OpenClawConfig,
  type PluginRuntime,
  type ReplyPayload,
} from "openclaw/plugin-sdk/core";
import { chunkText } from "./chunk.js";
import {
  CHANNEL_ID,
  MAX_TEXT_CHUNK_LENGTH,
  isSenderAllowed,
  resolveAliceAndBotAccount,
  type ResolvedAliceAndBotAccount,
} from "./config.js";
import {
  ensureCredentials,
  readCredentialsIfPresent,
  readPublicSignKeyIfPresent,
} from "./credentials.js";
import { createLruMap } from "./lru.js";
import { getAliceAndBotRuntime, resolvePluginStateDir } from "./runtime.js";
import {
  aliceAndBotCapabilities,
  aliceAndBotConfigAdapter,
  aliceAndBotMeta,
  aliceAndBotSetupContract,
} from "./setup.js";
import { buildEmbedInfo, type EmbedInfo } from "./snippet.js";

const MAX_CONVERSATION_KEY_CACHE = 1_000;
const MAX_SENDER_NAME_CACHE = 1_000;

export type AliceAndBotSdk = {
  createIdentity: typeof createIdentity;
  getProfile: typeof getProfile;
  setName: typeof setName;
  setAlias: typeof setAlias;
  setAvatar: typeof setAvatar;
  listen: typeof listen;
  sendMessage: typeof sendMessage;
  sendMessageWithKey: typeof sendMessageWithKey;
  sendTyping: typeof sendTyping;
  embedScript: typeof embedScript;
  chatWithMeLink: typeof chatWithMeLink;
};

export const defaultAliceAndBotSdk: AliceAndBotSdk = {
  createIdentity,
  getProfile,
  setName,
  setAlias,
  setAvatar,
  listen,
  sendMessage,
  sendMessageWithKey,
  sendTyping,
  embedScript,
  chatWithMeLink,
};

type PublicAccountMetadata = EmbedInfo & {
  alias?: string;
};

const waitForAbortSignal = (signal: AbortSignal): Promise<void> => {
  if (signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
};

const normalizeConversationTarget = (to: string): string =>
  stripChannelTargetPrefix(to.trim(), CHANNEL_ID).trim();

const formatMediaAsText = (
  text: string | undefined,
  mediaUrl: string | undefined,
): string => {
  const caption = text?.trim() ?? "";
  const url = mediaUrl?.trim() ?? "";
  if (caption && url) return `${caption}\n${url}`;
  return caption || url;
};

const extractReplyMediaUrls = (payload: ReplyPayload): string[] => {
  const urls: string[] = [];
  if (payload.mediaUrl?.trim()) urls.push(payload.mediaUrl.trim());
  for (const url of payload.mediaUrls ?? []) {
    const trimmed = url.trim();
    if (trimmed && !urls.includes(trimmed)) urls.push(trimmed);
  }
  return urls;
};

export type CreateAliceAndBotPluginOptions = {
  sdk?: AliceAndBotSdk;
  getRuntime?: () => PluginRuntime;
  getStateDir?: () => string | undefined;
};

export const createAliceAndBotPlugin = ({
  sdk = defaultAliceAndBotSdk,
  getRuntime = getAliceAndBotRuntime,
  getStateDir = resolvePluginStateDir,
}: CreateAliceAndBotPluginOptions = {}): ChannelPlugin<ResolvedAliceAndBotAccount> => {
  const conversationKeys = createLruMap<string, string>(
    MAX_CONVERSATION_KEY_CACHE,
  );
  const senderNames = createLruMap<string, string>(MAX_SENDER_NAME_CACHE);
  const activeCredentials = new Map<string, Credentials>();
  const publicMetadata = new Map<string, PublicAccountMetadata>();

  const cacheKeyFor = (accountId: string, conversationId: string): string =>
    `${accountId}:${conversationId}`;

  const resolveSenderLabel = async (publicSignKey: string): Promise<string> => {
    const cached = senderNames.get(publicSignKey);
    if (cached) return cached;
    const profile = await sdk.getProfile(publicSignKey).catch(() => null);
    const label =
      profile?.name?.trim() ||
      (profile?.alias ? `@${profile.alias}` : publicSignKey.slice(0, 8));
    senderNames.set(publicSignKey, label);
    return label;
  };

  const loadAccountCredentials = async (
    cfg: OpenClawConfig,
    accountId?: string | null,
  ): Promise<{
    account: ResolvedAliceAndBotAccount;
    credentials: Credentials;
  }> => {
    const account = resolveAliceAndBotAccount(cfg, accountId, getStateDir());
    const cached = activeCredentials.get(account.accountId);
    if (cached) return { account, credentials: cached };

    const fromDisk = await readCredentialsIfPresent(account.credentialsPath);
    if (!fromDisk) {
      throw new Error(
        `Alice&Bot credentials not found for account "${account.accountId}" at ${account.credentialsPath}. Start the gateway or run "openclaw alice-and-bot snippet --init" first.`,
      );
    }
    return { account, credentials: fromDisk };
  };

  const deliverTextChunks = async ({
    cfg,
    accountId,
    to,
    text,
  }: {
    cfg: OpenClawConfig;
    accountId?: string | null;
    to: string;
    text: string;
  }) => {
    const conversationId = normalizeConversationTarget(to);
    if (!conversationId) {
      throw new Error("Alice&Bot outbound target conversationId is empty");
    }
    const { account, credentials } = await loadAccountCredentials(
      cfg,
      accountId,
    );
    const chunks = chunkText(text, MAX_TEXT_CHUNK_LENGTH);
    if (chunks.length === 0) {
      return {
        channel: CHANNEL_ID,
        messageId: "",
        timestamp: Date.now(),
      };
    }

    const cachedKey = conversationKeys.get(
      cacheKeyFor(account.accountId, conversationId),
    );
    let lastMessageId = "";

    for (const chunk of chunks) {
      const result = cachedKey
        ? await sdk.sendMessageWithKey({
            conversationKey: cachedKey,
            conversation: conversationId,
            credentials,
            message: { type: "text", text: chunk },
          })
        : await sdk.sendMessage({
            credentials,
            conversation: conversationId,
            message: { type: "text", text: chunk },
          });
      lastMessageId = result.messageId;
    }

    return {
      channel: CHANNEL_ID,
      messageId: lastMessageId,
      timestamp: Date.now(),
    };
  };

  const resolvePublicMetadata = async (
    account: ResolvedAliceAndBotAccount,
  ): Promise<PublicAccountMetadata | null> => {
    const cached = publicMetadata.get(account.accountId);
    if (cached) return cached;

    const publicSignKey = await readPublicSignKeyIfPresent(
      account.credentialsPath,
    ).catch(() => null);
    if (!publicSignKey) return null;

    const embed = await buildEmbedInfo({
      publicSignKey,
      buttonText: account.buttonText,
      sdk,
    });
    const metadata: PublicAccountMetadata = {
      ...embed,
      alias: account.alias,
    };
    publicMetadata.set(account.accountId, metadata);
    return metadata;
  };

  const plugin: ChannelPlugin<ResolvedAliceAndBotAccount> = {
    id: CHANNEL_ID,
    meta: aliceAndBotMeta,
    capabilities: aliceAndBotCapabilities,
    setupContract: aliceAndBotSetupContract,
    config: {
      ...aliceAndBotConfigAdapter,
      resolveAccount: (cfg, accountId) =>
        resolveAliceAndBotAccount(cfg, accountId, getStateDir()),
      describeAccount: (account) => {
        const meta = publicMetadata.get(account.accountId);
        return {
          accountId: account.accountId,
          name: account.name,
          enabled: account.enabled,
          configured: true,
          ...(meta ? { publicKey: meta.publicSignKey } : {}),
        };
      },
      resolveAllowFrom: ({ cfg, accountId }) =>
        resolveAliceAndBotAccount(cfg, accountId, getStateDir()).allowFrom,
    },
    security: {
      resolveDmPolicy: ({ account, accountId }) => {
        const normalizedId = accountId ?? account.accountId;
        const prefix =
          normalizedId === DEFAULT_ACCOUNT_ID
            ? `channels.${CHANNEL_ID}`
            : `channels.${CHANNEL_ID}.accounts.${normalizedId}`;
        return {
          policy: account.dmPolicy,
          allowFrom: account.allowFrom,
          policyPath: `${prefix}.dmPolicy`,
          allowFromPath: `${prefix}.allowFrom`,
          approveHint:
            "Add the visitor's publicSignKey to allowFrom or set dmPolicy to \"open\".",
        };
      },
    },
    outbound: {
      deliveryMode: "direct",
      textChunkLimit: MAX_TEXT_CHUNK_LENGTH,
      chunkerMode: "text",
      chunker: (text, limit) => chunkText(text, limit),
      sendText: async ({ cfg, to, text, accountId }) =>
        deliverTextChunks({ cfg, accountId, to, text }),
      sendMedia: async ({ cfg, to, text, mediaUrl, accountId }) => {
        const combined = formatMediaAsText(text, mediaUrl);
        return deliverTextChunks({ cfg, accountId, to, text: combined });
      },
    },
    status: {
      defaultRuntime: {
        accountId: DEFAULT_ACCOUNT_ID,
        running: false,
        lastStartAt: null,
        lastStopAt: null,
        lastError: null,
      },
      buildAccountSnapshot: async ({
        account,
        runtime,
      }): Promise<ChannelAccountSnapshot> => {
        const meta = await resolvePublicMetadata(account);
        return {
          accountId: account.accountId,
          name: account.name,
          enabled: account.enabled,
          configured: true,
          running: runtime?.running ?? false,
          connected: runtime?.connected ?? false,
          lastStartAt: runtime?.lastStartAt ?? null,
          lastStopAt: runtime?.lastStopAt ?? null,
          lastError: runtime?.lastError ?? null,
          lastInboundAt: runtime?.lastInboundAt ?? null,
          lastOutboundAt: runtime?.lastOutboundAt ?? null,
          ...(meta
            ? {
                publicKey: meta.publicSignKey,
                profile: {
                  publicSignKey: meta.publicSignKey,
                  alias: meta.alias,
                  chatUrl: meta.chatUrl,
                  embedSnippet: meta.embedSnippet,
                },
              }
            : {}),
        };
      },
      buildChannelSummary: async ({ account, snapshot }) => {
        const meta = await resolvePublicMetadata(account);
        return {
          configured: true,
          running: snapshot.running ?? false,
          publicSignKey: meta?.publicSignKey ?? null,
          alias: meta?.alias ?? account.alias ?? null,
          chatUrl: meta?.chatUrl ?? null,
          embedSnippet: meta?.embedSnippet ?? null,
        };
      },
    },
    gateway: {
      startAccount: async (ctx) => {
        const { account, accountId, cfg, abortSignal, log } = ctx;
        const { credentials } = await ensureCredentials({
          account,
          sdk,
          logger: log,
        });
        activeCredentials.set(accountId, credentials);

        const embed = await buildEmbedInfo({
          publicSignKey: credentials.publicSignKey,
          buttonText: account.buttonText,
          sdk,
        });
        publicMetadata.set(accountId, {
          ...embed,
          alias: account.alias,
        });

        log?.info(
          `[alice-and-bot:${accountId}] Ready (publicSignKey: ${credentials.publicSignKey})`,
        );
        log?.info(`[alice-and-bot:${accountId}] Direct chat link: ${embed.chatUrl}`);
        log?.info(
          `[alice-and-bot:${accountId}] Paste this website chat widget snippet into your HTML:\n${embed.embedSnippet}`,
        );

        const updateStatus = (patch: Partial<ChannelAccountSnapshot>) => {
          ctx.setStatus({
            ...ctx.getStatus(),
            accountId,
            publicKey: credentials.publicSignKey,
            ...patch,
          });
        };

        const handleIncoming = async (event: IncomingMessage): Promise<void> => {
          if (event.message.type !== "text") return;
          const text = event.message.text.trim();
          if (!text) return;

          const senderPublicSignKey = event.message.publicSignKey;
          if (senderPublicSignKey === credentials.publicSignKey) return;

          if (!isSenderAllowed(account, senderPublicSignKey)) {
            log?.debug?.(
              `[alice-and-bot:${accountId}] Dropped message from ${senderPublicSignKey.slice(0, 8)} (dmPolicy=${account.dmPolicy})`,
            );
            return;
          }

          conversationKeys.set(
            cacheKeyFor(accountId, event.conversationId),
            event.conversationKey,
          );
          updateStatus({ lastInboundAt: Date.now() });

          const senderLabel = await resolveSenderLabel(senderPublicSignKey);
          const pluginRuntime = getRuntime();
          const route = pluginRuntime.channel.routing.resolveAgentRoute({
            cfg,
            channel: CHANNEL_ID,
            accountId,
            peer: { kind: "direct", id: senderPublicSignKey },
          });

          const envelopeBody = pluginRuntime.channel.reply.formatAgentEnvelope({
            channel: "Alice&Bot",
            from: senderLabel,
            timestamp: event.message.timestamp,
            body: text,
          });

          const ctxPayload = pluginRuntime.channel.inbound.buildContext({
            channel: CHANNEL_ID,
            accountId: route.accountId ?? accountId,
            provider: CHANNEL_ID,
            surface: CHANNEL_ID,
            messageId: event.messageId,
            messageIdFull: event.messageId,
            timestamp: event.message.timestamp,
            from: `${CHANNEL_ID}:${senderPublicSignKey}`,
            sender: {
              id: senderPublicSignKey,
              name: senderLabel,
            },
            conversation: {
              kind: "direct",
              id: event.conversationId,
              label: senderLabel,
              routePeer: { kind: "direct", id: senderPublicSignKey },
            },
            route: {
              agentId: route.agentId,
              accountId: route.accountId ?? accountId,
              routeSessionKey: route.sessionKey,
              dispatchSessionKey: route.sessionKey,
            },
            reply: {
              to: event.conversationId,
              originatingTo: event.conversationId,
              sourceReplyDeliveryMode: "direct",
            },
            message: {
              body: envelopeBody,
              bodyForAgent: text,
              rawBody: text,
              commandBody: text,
            },
            access: {
              commands: {
                authorized: false,
              },
            },
            channelIngress: "unsupported",
          });

          await sdk
            .sendTyping({
              conversation: event.conversationId,
              isTyping: true,
              publicSignKey: credentials.publicSignKey,
              credentials,
            })
            .catch(() => undefined);

          try {
            await pluginRuntime.channel.inbound.dispatch({
              cfg,
              channel: CHANNEL_ID,
              accountId: route.accountId ?? accountId,
              route: {
                agentId: route.agentId,
                sessionKey: route.sessionKey,
              },
              ctxPayload,
              record: {
                onRecordError: (err) => {
                  log?.warn(
                    `[alice-and-bot:${accountId}] Failed recording inbound session: ${String(err)}`,
                  );
                },
              },
              delivery: {
                deliver: async (payload: ReplyPayload) => {
                  if (payload.isReasoning || payload.isCommentary) return;
                  const mediaUrls = extractReplyMediaUrls(payload);
                  const replyText = payload.text?.trim() ?? "";

                  if (mediaUrls.length > 0) {
                    const [firstUrl, ...restUrls] = mediaUrls;
                    await deliverTextChunks({
                      cfg,
                      accountId,
                      to: event.conversationId,
                      text: formatMediaAsText(replyText, firstUrl),
                    });
                    for (const extraUrl of restUrls) {
                      await deliverTextChunks({
                        cfg,
                        accountId,
                        to: event.conversationId,
                        text: extraUrl,
                      });
                    }
                    updateStatus({ lastOutboundAt: Date.now() });
                    return;
                  }

                  if (!replyText) return;
                  await deliverTextChunks({
                    cfg,
                    accountId,
                    to: event.conversationId,
                    text: replyText,
                  });
                  updateStatus({ lastOutboundAt: Date.now() });
                },
                onError: (err, info) => {
                  log?.error(
                    `[alice-and-bot:${accountId}] Reply delivery error (${info.kind}): ${String(err)}`,
                  );
                },
              },
            });
          } finally {
            await sdk
              .sendTyping({
                conversation: event.conversationId,
                isTyping: false,
                publicSignKey: credentials.publicSignKey,
                credentials,
              })
              .catch(() => undefined);
          }
        };

        const listener = await sdk.listen({
          credentials,
          pollIntervalMs: account.pollIntervalMs,
          ignoreSelf: true,
          signal: abortSignal,
          onMessage: handleIncoming,
          onError: (error) => {
            log?.error(
              `[alice-and-bot:${accountId}] Listener error: ${String(error)}`,
            );
            updateStatus({ lastError: String(error) });
          },
        });

        updateStatus({
          running: true,
          connected: true,
          lastStartAt: Date.now(),
          lastError: null,
        });

        try {
          await waitForAbortSignal(abortSignal);
        } finally {
          listener.stop();
          activeCredentials.delete(accountId);
          updateStatus({
            running: false,
            connected: false,
            lastStopAt: Date.now(),
          });
        }
      },
    },
  };

  return plugin;
};

export const aliceAndBotPlugin: ChannelPlugin<ResolvedAliceAndBotAccount> =
  createAliceAndBotPlugin();
