import { i } from "@instantdb/core";
import type {
  EncryptedConversationKey,
  EncryptedMessage,
} from "./protocol/src/clientApi.ts";
import type { EncryptedSymmetric } from "./protocol/src/crypto.ts";

export type PushSubscriptionJSON = {
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
  notifiedConversations?: string[];
  dismissedConversations?: Record<string, number>;
};

const _schema = i.schema({
  entities: {
    $files: i.entity({
      path: i.string().unique().indexed(),
      url: i.any(),
    }),
    $users: i.entity({
      email: i.string().unique().indexed(),
    }),
    accounts: i.entity({
      email: i.string().unique().indexed().optional(),
      accessToken: i.string().optional().unique().indexed(),
    }),
    messages: i.entity({
      payload: i.json<EncryptedMessage>(),
      timestamp: i.number().indexed(),
    }),
    identities: i.entity({
      name: i.string().optional(),
      avatar: i.string().optional(),
      publicEncryptKey: i.string().unique().indexed(),
      publicPqEncryptKey: i.string().optional(),
      publicSignKey: i.string().unique().indexed(),
      shortId: i.string().unique().indexed().optional(),
      instantEmail: i.string().unique().indexed().optional(),
      webhook: i.string().indexed().optional(),
      // Self-declared at creation: "person" or "agent". Absent on identities
      // created before this field existed, which fall back to the webhook test.
      kind: i.string().optional(),
      alias: i.string().unique().indexed().optional(),
      lastActiveAt: i.number().optional(),
      priceTag: i.number().optional(),
      incomingConversationsDisabled: i.boolean().optional(),
    }),
    wallets: i.entity({
      balance: i.number().optional(),
    }),
    transactions: i.entity({
      amount: i.number(),
      type: i.string(),
      timestamp: i.number().indexed(),
      status: i.string().optional(),
      walletAddress: i.string().optional(),
    }),
    pushSubscriptions: i.entity({
      endpoint: i.string().unique().indexed(),
      subscription: i.json<PushSubscriptionJSON>(),
      createdAt: i.number(),
    }),
    conversations: i.entity({
      title: i.string(),
      updatedAt: i.number().indexed().optional(),
    }),
    keys: i.entity({ key: i.json<EncryptedConversationKey>() }),
    typingStates: i.entity({ updatedAt: i.number() }),
    uiElements: i.entity({
      elementId: i.string().unique().indexed(),
      type: i.string(),
      text: i.string().optional(),
      active: i.boolean().optional(),
      percentage: i.number().optional(),
      authorId: i.string().optional(),
      updatedAt: i.number().indexed(),
    }),
    // One canvas per conversation. The text is a safescript program encrypted
    // with the conversation key, so it is unreadable without participant
    // access. No history: `version` is here only to detect a stale writer.
    canvases: i.entity({
      // json<> rather than string so the EncryptedSymmetric brand survives, and
      // decryptSymmetric accepts the stored value without a cast.
      encrypted: i.json<EncryptedSymmetric<string>>(),
      version: i.number().indexed(),
      updatedAt: i.number().indexed(),
      updatedBy: i.string().optional(),
    }),
    cryptoPayments: i.entity({
      address: i.string().unique().indexed(),
      identityId: i.string().indexed(),
      publicSignKey: i.string().indexed(),
      usdAmount: i.number(),
      index: i.number().indexed(),
      btcAmount: i.number(),
      claimedTxid: i.string().optional().indexed(),
      createdAt: i.number().indexed(),
    }),
    chatFolders: i.entity({
      name: i.string(),
      ownerEmail: i.string().indexed(),
      order: i.number().optional(),
      createdAt: i.number(),
    }),
    // Weekly totals only: one row per week with how many conversations carried
    // more than one participant, how many of those had an agent, and how many
    // different people and agents took part. No ids, names or content.
    conversationStats: i.entity({
      weekStart: i.number().unique().indexed(),
      conversations: i.number(),
      conversationsWithAgent: i.number(),
      people: i.number().optional(),
      agents: i.number().optional(),
      multiPersonAgentConversations: i.number().optional(),
      multiPersonAgents: i.number().optional(),
      independentAgents: i.number().optional(),
      independentMultiPersonAgents: i.number().optional(),
      independentAgentPeople: i.number().optional(),
      computedAt: i.number(),
    }),
  },
  links: {
    conversationMessages: {
      forward: { on: "conversations", label: "messages", has: "many" },
      reverse: { on: "messages", label: "conversation", has: "one" },
    },
    accountIdentities: {
      forward: { on: "accounts", label: "identities", has: "many" },
      reverse: { on: "identities", label: "account", has: "one" },
    },
    conversationKeys: {
      forward: { on: "conversations", label: "keys", has: "many" },
      reverse: { on: "keys", label: "conversation", has: "one" },
    },
    identityKeys: {
      forward: { on: "identities", label: "keys", has: "many" },
      reverse: { on: "keys", label: "owner", has: "one" },
    },
    conversationParent: {
      forward: { on: "conversations", label: "parent", has: "one" },
      reverse: { on: "conversations", label: "child", has: "one" },
    },
    conversationParticipants: {
      forward: { on: "conversations", label: "participants", has: "many" },
      reverse: { on: "identities", label: "conversations", has: "many" },
    },
    conversationAdmins: {
      forward: { on: "conversations", label: "admins", has: "many" },
      reverse: { on: "identities", label: "managedConversations", has: "many" },
    },
    identityPushSubscriptions: {
      forward: { on: "identities", label: "pushSubscriptions", has: "many" },
      reverse: {
        on: "pushSubscriptions",
        label: "owner",
        has: "one",
        onDelete: "cascade",
      },
    },
    pushSubscriptionConversation: {
      forward: {
        on: "pushSubscriptions",
        label: "conversation",
        has: "one",
        onDelete: "cascade",
      },
      reverse: { on: "conversations", label: "pushSubscriptions", has: "many" },
    },
    identityTypingStates: {
      forward: { on: "identities", label: "typingStates", has: "many" },
      reverse: {
        on: "typingStates",
        label: "owner",
        has: "one",
        onDelete: "cascade",
      },
    },
    conversationTypingStates: {
      forward: {
        on: "typingStates",
        label: "conversation",
        has: "one",
        onDelete: "cascade",
      },
      reverse: { on: "conversations", label: "typingStates", has: "many" },
    },
    conversationUiElements: {
      forward: {
        on: "uiElements",
        label: "conversation",
        has: "one",
        onDelete: "cascade",
      },
      reverse: { on: "conversations", label: "uiElements", has: "many" },
    },
    conversationCanvas: {
      forward: {
        on: "canvases",
        label: "conversation",
        has: "one",
        onDelete: "cascade",
      },
      reverse: { on: "conversations", label: "canvas", has: "one" },
    },
    identityWallet: {
      forward: { on: "identities", label: "wallet", has: "one" },
      reverse: { on: "wallets", label: "identity", has: "one" },
    },
    transactionSender: {
      forward: { on: "identities", label: "sentTransactions", has: "many" },
      reverse: { on: "transactions", label: "sender", has: "one" },
    },
    transactionReceiver: {
      forward: { on: "identities", label: "receivedTransactions", has: "many" },
      reverse: { on: "transactions", label: "receiver", has: "one" },
    },
    identityArchivedConversations: {
      forward: {
        on: "identities",
        label: "archivedConversations",
        has: "many",
      },
      reverse: { on: "conversations", label: "archivedBy", has: "many" },
    },
    identityPinnedConversations: {
      forward: {
        on: "identities",
        label: "pinnedConversations",
        has: "many",
      },
      reverse: { on: "conversations", label: "pinnedBy", has: "many" },
    },
    identityMutedConversations: {
      forward: {
        on: "identities",
        label: "mutedConversations",
        has: "many",
      },
      reverse: { on: "conversations", label: "mutedBy", has: "many" },
    },
    identityChatFolders: {
      forward: {
        on: "identities",
        label: "chatFolders",
        has: "many",
      },
      reverse: {
        on: "chatFolders",
        label: "owner",
        has: "one",
        onDelete: "cascade",
      },
    },
    chatFolderConversations: {
      forward: {
        on: "chatFolders",
        label: "conversations",
        has: "many",
      },
      reverse: { on: "conversations", label: "folders", has: "many" },
    },
  },
  rooms: {
    conversations: {
      presence: i.entity({}),
    },
  },
});

type _AppSchema = typeof _schema;
interface AppSchema extends _AppSchema {}
const schema: AppSchema = _schema;

export type { AppSchema };
export default schema;
