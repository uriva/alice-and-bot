import { id } from "@instantdb/admin";
import { assert, assertEquals } from "@std/assert";
import type { Credentials } from "../../protocol/src/clientApi.ts";
import {
  encryptAsymmetric,
  encryptSymmetric,
  generateKeyPair,
  generateSymmetricKey,
  sign,
} from "../../protocol/src/crypto.ts";
import { canonicalStringForAuthSignV2 } from "./api.ts";
import { issueNonceHelper } from "./auth.ts";
import { query, transact, tx } from "./db.ts";
import { dbTest } from "./dbTest.ts";
import { endpoints } from "./main.ts";

const makeIdentity = async (
  name: string,
  extra?: {
    priceTag?: number;
    balance?: number;
    incomingConversationsDisabled?: boolean;
  },
) => {
  const signKp = await generateKeyPair("sign");
  const encKp = await generateKeyPair("encrypt");
  const identityId = id();
  const walletId = extra?.balance !== undefined ? id() : undefined;
  const creds: Credentials = {
    publicSignKey: signKp.publicKey,
    privateSignKey: signKp.privateKey,
    privateEncryptKey: encKp.privateKey,
  };
  await transact([
    tx.identities[identityId].update({
      name,
      publicSignKey: signKp.publicKey,
      publicEncryptKey: encKp.publicKey,
      ...(extra?.priceTag !== undefined ? { priceTag: extra.priceTag } : {}),
      ...(extra?.incomingConversationsDisabled !== undefined
        ? {
          incomingConversationsDisabled: extra.incomingConversationsDisabled,
        }
        : {}),
    }),
    ...(walletId !== undefined
      ? [
        tx.wallets[walletId]
          .update({ balance: extra?.balance ?? 0 })
          .link({ identity: identityId }),
      ]
      : []),
  ]);
  return { identityId, walletId, creds, publicEncryptKey: encKp.publicKey };
};

const signPayload = async <T>(
  creds: Credentials,
  action: string,
  payload: T,
) => {
  const nonce = await issueNonceHelper(creds.publicSignKey);
  const canonical = await canonicalStringForAuthSignV2({
    action,
    publicSignKey: creds.publicSignKey,
    payload,
    nonce,
  });
  const authToken = await sign(creds.privateSignKey, canonical);
  return { payload, publicSignKey: creds.publicSignKey, nonce, authToken };
};

const buildKeyMap = async (
  participants: Array<{
    creds: Credentials;
    publicEncryptKey: string;
  }>,
  symKey: string,
) =>
  Object.fromEntries(
    await Promise.all(
      participants.map(async (p) => [
        p.creds.publicSignKey,
        await encryptAsymmetric(p.publicEncryptKey, symKey),
      ]),
    ),
  );

dbTest(
  "setIncomingConversationsDisabled toggles flag, updates profile, and rejects invalid auth",
  async () => {
    const alice = await makeIdentity("Alice");

    const initial = await endpoints.handlers.getProfile({
      publicSignKey: alice.creds.publicSignKey,
    });
    assertEquals(initial.profile?.incomingConversationsDisabled, undefined);

    const disableRes = await endpoints.handlers
      .setIncomingConversationsDisabled(
        await signPayload(alice.creds, "setIncomingConversationsDisabled", {
          disabled: true,
        }),
      );
    assertEquals(disableRes, { success: true });

    const disabledProfile = await endpoints.handlers.getProfile({
      publicSignKey: alice.creds.publicSignKey,
    });
    assertEquals(disabledProfile.profile?.incomingConversationsDisabled, true);

    const badAuthRes = await endpoints.handlers
      .setIncomingConversationsDisabled({
        payload: { disabled: false },
        publicSignKey: alice.creds.publicSignKey,
        nonce: "bad-nonce",
        authToken: "bad-token",
      });
    assertEquals(badAuthRes, { success: false, error: "invalid-auth" });

    const enableRes = await endpoints.handlers.setIncomingConversationsDisabled(
      await signPayload(alice.creds, "setIncomingConversationsDisabled", {
        disabled: false,
      }),
    );
    assertEquals(enableRes, { success: true });

    const enabledProfile = await endpoints.handlers.getProfile({
      publicSignKey: alice.creds.publicSignKey,
    });
    assertEquals(enabledProfile.profile?.incomingConversationsDisabled, false);
  },
);

dbTest(
  "createConversation blocks 1:1 and group chats when any recipient disabled incoming conversations without charging wallets",
  async () => {
    const sender = await makeIdentity("Sender", { balance: 1000 });
    const closedRecipient = await makeIdentity("ClosedRecipient", {
      priceTag: 250,
      incomingConversationsDisabled: true,
    });
    const openRecipient = await makeIdentity("OpenRecipient");
    const symKey = await generateSymmetricKey();

    const dmRes = await endpoints.handlers.createConversation(
      await signPayload(sender.creds, "createConversation", {
        title: "DM",
        publicSignKeyToEncryptedSymmetricKey: await buildKeyMap(
          [sender, closedRecipient],
          symKey,
        ),
      }),
    );
    assertEquals(dmRes, { error: "incoming-conversations-disabled" });

    const groupRes = await endpoints.handlers.createConversation(
      await signPayload(sender.creds, "createConversation", {
        title: "Group",
        publicSignKeyToEncryptedSymmetricKey: await buildKeyMap(
          [sender, openRecipient, closedRecipient],
          symKey,
        ),
      }),
    );
    assertEquals(groupRes, { error: "incoming-conversations-disabled" });

    const { wallets } = await query({
      wallets: { $: { where: { id: sender.walletId! } } },
    });
    assertEquals(wallets[0]?.balance, 1000);
  },
);

dbTest(
  "account with incoming conversations disabled can still start outbound chats and solo rooms",
  async () => {
    const closedAccount = await makeIdentity("ClosedAccount", {
      incomingConversationsDisabled: true,
    });
    const openRecipient = await makeIdentity("OpenRecipient");
    const symKey = await generateSymmetricKey();

    const outboundRes = await endpoints.handlers.createConversation(
      await signPayload(closedAccount.creds, "createConversation", {
        title: "Outbound",
        publicSignKeyToEncryptedSymmetricKey: await buildKeyMap(
          [closedAccount, openRecipient],
          symKey,
        ),
      }),
    );
    assert("conversationId" in outboundRes);

    const soloRes = await endpoints.handlers.createConversation(
      await signPayload(closedAccount.creds, "createConversation", {
        title: "Solo Room",
        publicSignKeyToEncryptedSymmetricKey: await buildKeyMap(
          [closedAccount],
          symKey,
        ),
      }),
    );
    assert("conversationId" in soloRes);
  },
);

dbTest(
  "existing conversations behave normally after disabling incoming conversations, and re-enabling allows new ones",
  async () => {
    const alice = await makeIdentity("Alice");
    const bob = await makeIdentity("Bob");
    const symKey = await generateSymmetricKey();

    const created = await endpoints.handlers.createConversation(
      await signPayload(bob.creds, "createConversation", {
        title: "Existing Chat",
        publicSignKeyToEncryptedSymmetricKey: await buildKeyMap(
          [bob, alice],
          symKey,
        ),
      }),
    );
    assert("conversationId" in created);
    const { conversationId } = created;

    // Alice disables incoming conversations
    const disableRes = await endpoints.handlers
      .setIncomingConversationsDisabled(
        await signPayload(alice.creds, "setIncomingConversationsDisabled", {
          disabled: true,
        }),
      );
    assertEquals(disableRes, { success: true });

    // Bob cannot start a new conversation with Alice
    const blockedNew = await endpoints.handlers.createConversation(
      await signPayload(bob.creds, "createConversation", {
        title: "Second Chat",
        publicSignKeyToEncryptedSymmetricKey: await buildKeyMap(
          [bob, alice],
          symKey,
        ),
      }),
    );
    assertEquals(blockedNew, { error: "incoming-conversations-disabled" });

    // Bob can still send messages in the existing conversation
    const encryptedMessage = await encryptSymmetric(symKey, {
      payload: { type: "text", text: "still works" },
      publicSignKey: bob.creds.publicSignKey,
      signature: "sig",
    });
    const signedMsg = await signPayload(bob.creds, "sendMessage", {
      conversation: conversationId,
      encryptedMessage,
    });
    const sent = await endpoints.handlers.sendMessage({
      conversation: conversationId,
      encryptedMessage,
      senderPublicSignKey: bob.creds.publicSignKey,
      auth: { nonce: signedMsg.nonce, authToken: signedMsg.authToken },
    });
    assert(Boolean(sent.messageId));

    // Alice can still read messages in the existing conversation
    const msgs = await endpoints.handlers.getMessages(
      await signPayload(alice.creds, "getMessages", { conversationId }),
    );
    assert("messages" in msgs);
    assertEquals(msgs.messages.length, 1);

    // Alice re-enables incoming conversations -> Bob can now start a new conversation
    const reenableRes = await endpoints.handlers
      .setIncomingConversationsDisabled(
        await signPayload(alice.creds, "setIncomingConversationsDisabled", {
          disabled: false,
        }),
      );
    assertEquals(reenableRes, { success: true });

    const allowedNew = await endpoints.handlers.createConversation(
      await signPayload(bob.creds, "createConversation", {
        title: "New Chat After Re-enable",
        publicSignKeyToEncryptedSymmetricKey: await buildKeyMap(
          [bob, alice],
          symKey,
        ),
      }),
    );
    assert("conversationId" in allowedNew);
  },
);
