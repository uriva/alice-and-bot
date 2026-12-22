// deno-lint-ignore-file no-explicit-any
import { id } from "@instantdb/admin";
import { init as coreInit } from "@instantdb/core";
import { context } from "@uri/inject";
import {
  instantApiUri,
  instantAppId,
  instantWebsocketUri,
} from "../../protocol/src/clientApi.ts";
import { verifyAuthToken } from "./auth.ts";
import { getCachedConversation } from "./cache.ts";
import { query, transact, tx } from "./db.ts";
import { ensureInstantCorePolyfill } from "./instantCorePolyfill.ts";

class DummyStorage {
  constructor(_appId: string, _storeName: string) {}
  getItem(_k: string) {
    return Promise.resolve(null);
  }
  setItem(_k: string, _v: any) {
    return Promise.resolve();
  }
  multiSet(_entries: [string, any][]) {
    return Promise.resolve();
  }
  removeItem(_k: string) {
    return Promise.resolve();
  }
  getAllKeys(): Promise<string[]> {
    return Promise.resolve([]);
  }
}

type StreamTopicPayload = {
  elementId: string;
  text: string;
  active: boolean;
  authorId: string;
  updatedAt: number;
};

const coreDbState: { instance: ReturnType<typeof coreInit> | null } = {
  instance: null,
};

const getCoreDb = () => {
  if (!coreDbState.instance) {
    ensureInstantCorePolyfill();
    coreDbState.instance = coreInit(
      {
        appId: instantAppId,
        apiURI: instantApiUri,
        websocketURI: instantWebsocketUri,
      },
      DummyStorage,
    );
  }
  return coreDbState.instance;
};

const publishStreamTopicContext = context(
  (conversationId: string, payload: StreamTopicPayload) => {
    getCoreDb().joinRoom("conversations", conversationId).publishTopic(
      "stream",
      payload,
    );
  },
);

export const injectPublishStreamTopic = publishStreamTopicContext.inject;

export const maxUiUpdateTextLength = 32_768;
const maxElementIdLength = 256;

export type UiUpdateAuth = {
  publicSignKey: string;
  nonce: string;
  authToken: string;
};

type UiUpdateInput = {
  elementId: string;
  conversationId?: string;
  type?: string;
  text?: string;
  active?: boolean;
  percentage?: number;
  authorId?: string;
  auth?: UiUpdateAuth;
};

export type UiUpdateResult =
  | { success: true; status?: 200 }
  | { error: string; status?: 400 | 401 | 403 };

const verifyParticipant = async (
  conversationId: string,
  publicSignKey: string,
): Promise<boolean> => {
  const conversation = await getCachedConversation(conversationId);
  if (!conversation) return false;
  return conversation.participants.some(
    (p) => p.publicSignKey === publicSignKey,
  );
};

const allowedUiElementTypes = new Set(["stream", "spinner", "progress"]);

export const handleUiUpdate = async (
  input: UiUpdateInput,
): Promise<UiUpdateResult> => {
  const {
    elementId,
    conversationId,
    type,
    text,
    active,
    percentage,
    authorId,
    auth,
  } = input;
  if (!elementId || typeof elementId !== "string") {
    return { error: "elementId is required", status: 400 };
  }
  if (elementId.length > maxElementIdLength) {
    return { error: "elementId exceeds maximum length", status: 400 };
  }
  if (type !== undefined && !allowedUiElementTypes.has(type)) {
    return { error: "invalid type", status: 400 };
  }
  if (
    percentage !== undefined &&
    (typeof percentage !== "number" || !Number.isFinite(percentage) ||
      percentage < 0 || percentage > 1)
  ) {
    return { error: "invalid percentage", status: 400 };
  }
  if (text !== undefined && typeof text !== "string") {
    return { error: "text must be a string", status: 400 };
  }
  if (text !== undefined && text.length > maxUiUpdateTextLength) {
    return { error: "text exceeds maximum length", status: 400 };
  }

  if (
    !auth ||
    typeof auth.publicSignKey !== "string" ||
    typeof auth.nonce !== "string" ||
    typeof auth.authToken !== "string"
  ) {
    return { error: "invalid-auth", status: 401 };
  }
  const payloadWithoutAuth = {
    elementId,
    ...(conversationId !== undefined ? { conversationId } : {}),
    ...(type !== undefined ? { type } : {}),
    ...(text !== undefined ? { text } : {}),
    ...(active !== undefined ? { active } : {}),
    ...(percentage !== undefined ? { percentage } : {}),
    ...(authorId !== undefined ? { authorId } : {}),
  };
  const authOk = await verifyAuthToken({
    action: "uiUpdate",
    payload: payloadWithoutAuth,
    publicSignKey: auth.publicSignKey,
    nonce: auth.nonce,
    authToken: auth.authToken,
  });
  if (!authOk) {
    return { error: "invalid-auth", status: 401 };
  }
  if (authorId !== undefined && authorId !== auth.publicSignKey) {
    return { error: "invalid-auth", status: 401 };
  }
  if (conversationId) {
    const allowed = await verifyParticipant(
      conversationId,
      auth.publicSignKey,
    );
    if (!allowed) {
      return { error: "not-participant", status: 403 };
    }
  }

  if (type === "stream") {
    if (!conversationId) {
      return { error: "conversationId is required for stream", status: 400 };
    }
    publishStreamTopicContext.access(conversationId, {
      elementId,
      text: text ?? "",
      active: active ?? true,
      authorId: auth.publicSignKey,
      updatedAt: Date.now(),
    });
    return { success: true };
  }

  const { uiElements } = await query({
    uiElements: {
      conversation: {},
      $: { where: { elementId } },
    },
  });
  if (uiElements.length === 0) {
    if (active === false) return { success: true };
    if (!conversationId || !type) {
      return {
        error:
          "element not found (provide conversationId and type to auto-create)",
        status: 400,
      };
    }
    const newId = id();
    const resolvedAuthorId = auth?.publicSignKey ?? authorId;
    await transact([
      tx.uiElements[newId].update({
        elementId,
        type,
        ...(text !== undefined ? { text } : {}),
        ...(active !== undefined ? { active } : {}),
        ...(percentage !== undefined ? { percentage } : {}),
        ...(resolvedAuthorId !== undefined
          ? { authorId: resolvedAuthorId }
          : {}),
        updatedAt: Date.now(),
      }),
      tx.uiElements[newId].link({ conversation: conversationId }),
    ]);
  } else {
    const existingConvId = uiElements[0].conversation?.id;
    if (auth && existingConvId && existingConvId !== conversationId) {
      const allowed = await verifyParticipant(
        existingConvId,
        auth.publicSignKey,
      );
      if (!allowed) return { error: "not-participant", status: 403 };
    }
    if (active === false && uiElements[0].type === "stream") {
      await transact(tx.uiElements[uiElements[0].id].delete());
    } else {
      const resolvedAuthorId = auth?.publicSignKey ?? authorId;
      await transact(
        tx.uiElements[uiElements[0].id].update({
          ...(text !== undefined ? { text } : {}),
          ...(active !== undefined ? { active } : {}),
          ...(percentage !== undefined ? { percentage } : {}),
          ...(resolvedAuthorId !== undefined
            ? { authorId: resolvedAuthorId }
            : {}),
          updatedAt: Date.now(),
        }),
      );
    }
  }
  if (Math.random() < 0.1) {
    const cutoff = Date.now() - 3600_000;
    const { uiElements: stale } = await query({
      uiElements: { $: { where: { updatedAt: { $lt: cutoff } } } },
    });
    if (stale.length > 0) {
      await transact(
        stale.map((el: { id: string }) => tx.uiElements[el.id].delete()),
      );
    }
  }
  return { success: true };
};
