import { empty } from "@uri/gamla";
import { setWebhook } from "../../backend/src/api.ts";
import {
  type Credentials,
  handleWebhookUpdate,
  type InternalMessage,
  sendMessageWithKey,
  type WebhookMessage,
  type WebhookUpdate,
} from "./clientApi.ts";
import { serverBaseUrl } from "./serverUrl.ts";
import { maxRelayWebhookOriginSkewMs } from "./webhookAuth.ts";

export type IncomingMessage = {
  conversationId: string;
  conversationKey: string;
  messageId: string;
  message: WebhookMessage;
  reply: (
    content: string | InternalMessage,
  ) => Promise<{ messageId: string }>;
};

export type ListenOptions = {
  credentials: Credentials;
  onMessage: (event: IncomingMessage) => void | Promise<void>;
  onError?: (error: unknown) => void;
  relayToken?: string;
  relayBaseUrl?: string;
  pollIntervalMs?: number;
  ignoreSelf?: boolean;
  requireServerSignature?: boolean;
  webhookServerPublicKey?: string;
  maxWebhookOriginSkewMs?: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
  setWebhookFn?: typeof setWebhook;
  sendMessageWithKeyFn?: typeof sendMessageWithKey;
};

export type Listener = {
  relayToken: string;
  pollOnce: () => Promise<number>;
  stop: () => void;
};

const defaultPollIntervalMs = 2_000;
const minPollIntervalMs = 200;

const isPollResponse = (
  value: unknown,
): value is { messages: WebhookUpdate[] } =>
  Boolean(
    value &&
      typeof value === "object" &&
      "messages" in value &&
      Array.isArray(value.messages),
  );

const defaultOnError = (error: unknown) => {
  console.error("Alice&Bot listen error:", error);
};

const toInternalMessage = (
  content: string | InternalMessage,
): InternalMessage =>
  typeof content === "string" ? { type: "text", text: content } : content;

const deliverUpdate = ({
  credentials,
  ignoreSelf,
  requireServerSignature,
  webhookServerPublicKey,
  maxWebhookOriginSkewMs,
  onMessage,
  reportError,
  sendWithKey,
}: {
  credentials: Credentials;
  ignoreSelf: boolean;
  requireServerSignature: boolean;
  webhookServerPublicKey?: string;
  maxWebhookOriginSkewMs: number;
  onMessage: (event: IncomingMessage) => void | Promise<void>;
  reportError: (error: unknown) => void;
  sendWithKey: typeof sendMessageWithKey;
}) =>
async (update: WebhookUpdate): Promise<boolean> => {
  try {
    const decoded = await handleWebhookUpdate(update, credentials, {
      requireServerSignature,
      webhookServerPublicKey,
      maxWebhookOriginSkewMs,
    });
    if (!decoded) return false;
    if (
      ignoreSelf &&
      decoded.message.publicSignKey === credentials.publicSignKey
    ) {
      return false;
    }
    await onMessage({
      conversationId: decoded.conversationId,
      conversationKey: decoded.conversationKey,
      messageId: decoded.messageId,
      message: decoded.message,
      reply: (content) =>
        sendWithKey({
          conversationKey: decoded.conversationKey,
          conversation: decoded.conversationId,
          credentials,
          message: toInternalMessage(content),
        }),
    });
    return true;
  } catch (error) {
    reportError(error);
    return false;
  }
};

const fetchRelayBatch = async ({
  pollUrl,
  fetchFn,
  signal,
  isStopped,
  reportError,
}: {
  pollUrl: string;
  fetchFn: typeof fetch;
  signal?: AbortSignal;
  isStopped: () => boolean;
  reportError: (error: unknown) => void;
}): Promise<WebhookUpdate[]> => {
  try {
    const res = await fetchFn(pollUrl, signal ? { signal } : undefined);
    if (!res.ok) {
      reportError(new Error(`Relay poll failed: ${res.status}`));
      return [];
    }
    const body: unknown = await res.json();
    return isPollResponse(body) ? body.messages : [];
  } catch (error) {
    if (!isStopped()) reportError(error);
    return [];
  }
};

export const listen = async ({
  credentials,
  onMessage,
  onError,
  relayToken: customToken,
  relayBaseUrl = `${serverBaseUrl}/relay`,
  pollIntervalMs = defaultPollIntervalMs,
  ignoreSelf = true,
  requireServerSignature = true,
  webhookServerPublicKey,
  maxWebhookOriginSkewMs = maxRelayWebhookOriginSkewMs,
  signal,
  fetchFn = globalThis.fetch.bind(globalThis),
  setWebhookFn = setWebhook,
  sendMessageWithKeyFn = sendMessageWithKey,
}: ListenOptions): Promise<Listener> => {
  const relayToken = customToken?.trim() || crypto.randomUUID();
  const base = relayBaseUrl.replace(/\/+$/, "");
  const encodedToken = encodeURIComponent(relayToken);
  const webhookUrl = `${base}/webhook/${encodedToken}`;
  const pollUrl = `${base}/poll/${encodedToken}`;

  const registration = await setWebhookFn({ url: webhookUrl, credentials });
  if (!registration.success) {
    throw new Error(`Failed to register relay webhook: ${registration.error}`);
  }

  const reportError = onError ?? defaultOnError;
  const runtime: {
    stopped: boolean;
    inFlight: Promise<number> | null;
    timer: ReturnType<typeof setInterval> | null;
  } = {
    stopped: Boolean(signal?.aborted),
    inFlight: null,
    timer: null,
  };

  const processUpdate = deliverUpdate({
    credentials,
    ignoreSelf,
    requireServerSignature,
    webhookServerPublicKey,
    maxWebhookOriginSkewMs,
    onMessage,
    reportError,
    sendWithKey: sendMessageWithKeyFn,
  });

  const runPoll = async (): Promise<number> => {
    if (runtime.stopped) return 0;
    const messages = await fetchRelayBatch({
      pollUrl,
      fetchFn,
      signal,
      isStopped: () => runtime.stopped,
      reportError,
    });
    if (empty(messages) || runtime.stopped) return 0;
    const outcomes = await Promise.all(messages.map(processUpdate));
    return outcomes.filter(Boolean).length;
  };

  const pollOnce = (): Promise<number> => {
    if (runtime.inFlight) return runtime.inFlight;
    const pending = runPoll().finally(() => {
      runtime.inFlight = null;
    });
    runtime.inFlight = pending;
    return pending;
  };

  const stop = () => {
    if (runtime.stopped) return;
    runtime.stopped = true;
    if (runtime.timer !== null) {
      clearInterval(runtime.timer);
      runtime.timer = null;
    }
    signal?.removeEventListener("abort", stop);
  };

  if (!runtime.stopped) {
    const interval = Math.max(minPollIntervalMs, pollIntervalMs);
    runtime.timer = setInterval(() => {
      pollOnce();
    }, interval);
    signal?.addEventListener("abort", stop, { once: true });
  }

  return { relayToken, pollOnce, stop };
};
