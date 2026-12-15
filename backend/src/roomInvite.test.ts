import { id } from "@instantdb/admin";
import { assertEquals, assertExists } from "@std/assert";
import {
  type Credentials,
  decryptMessage,
  type EncryptedMessage,
  msgToStr,
  unwrapConversationKey,
  wrapConversationKey,
} from "../../protocol/src/clientApi.ts";
import {
  encryptSymmetric,
  generateKeyPair,
  generateSymmetricKey,
  sign,
} from "../../protocol/src/crypto.ts";
import { generatePqKeyPair } from "../../protocol/src/pqCrypto.ts";
import {
  createRoomInviteLink,
  parseRoomInvite,
  roomInviteSigningString,
} from "../../protocol/src/roomInvite.ts";
import { backendApiSchema, canonicalStringForAuthSign } from "./api.ts";
import { issueNonceHelper } from "./auth.ts";
import { query, transact, tx } from "./db.ts";
import { dbTest } from "./dbTest.ts";
import { endpoints } from "./main.ts";

const makeSyntheticIdentity = async (
  name: string,
  kind: "person" | "agent",
) => {
  const signKp = await generateKeyPair("sign");
  const encKp = await generateKeyPair("encrypt");
  const pqKp = generatePqKeyPair();
  const identityId = id();
  const creds: Credentials = {
    publicSignKey: signKp.publicKey,
    privateSignKey: signKp.privateKey,
    privateEncryptKey: encKp.privateKey,
    privatePqEncryptKey: pqKp.privateKey,
  };
  await transact(
    tx.identities[identityId].update({
      name,
      kind,
      publicSignKey: signKp.publicKey,
      publicEncryptKey: encKp.publicKey,
      publicPqEncryptKey: pqKp.publicKey,
    }),
  );
  return {
    identityId,
    creds,
    publicEncryptKey: encKp.publicKey,
    publicPqEncryptKey: pqKp.publicKey,
  };
};

const signAuthPayload = async <T>(
  creds: Credentials,
  action: string,
  payload: T,
) => {
  const nonce = await issueNonceHelper(creds.publicSignKey);
  const authToken = await sign(
    creds.privateSignKey,
    canonicalStringForAuthSign({
      action,
      publicSignKey: creds.publicSignKey,
      payload,
      nonce,
    }),
  );
  return {
    payload,
    publicSignKey: creds.publicSignKey,
    nonce,
    authToken,
  };
};

const makeEncryptedText = async (
  conversationKey: string,
  conversationId: string,
  creds: Credentials,
  text: string,
): Promise<EncryptedMessage> => {
  const payload = {
    type: "text" as const,
    text,
    conversationId,
    sentAt: Date.now(),
  };
  return encryptSymmetric(conversationKey, {
    payload,
    publicSignKey: creds.publicSignKey,
    signature: await sign(creds.privateSignKey, msgToStr(payload)),
  });
};

Deno.test("joinConversationWithInvite schema validates payload bounds", () => {
  const valid = backendApiSchema.joinConversationWithInvite.input.safeParse({
    payload: {
      conversationId: "conv-1",
      inviterPublicSignKey: "pk-inviter",
      expiresAt: Date.now() + 60_000,
      inviteSignature: "sig-1",
      encryptedConversationKey: "pq1:abc",
    },
    publicSignKey: "pk-joiner",
    nonce: "nonce-1",
    authToken: "auth-1",
  });
  assertEquals(valid.success, true);

  const oversizedKey = backendApiSchema.joinConversationWithInvite.input
    .safeParse({
      payload: {
        conversationId: "conv-1",
        inviterPublicSignKey: "pk-inviter",
        expiresAt: Date.now() + 60_000,
        inviteSignature: "sig-1",
        encryptedConversationKey: "a".repeat(4097),
      },
      publicSignKey: "pk-joiner",
      nonce: "nonce-1",
      authToken: "auth-1",
    });
  assertEquals(oversizedKey.success, false);
});

dbTest(
  "joinConversationWithInvite allows person and agent to join idempotently and exchange E2E messages",
  async () => {
    const creator = await makeSyntheticIdentity("Synthetic Creator", "person");
    const partner = await makeSyntheticIdentity("Synthetic Partner", "person");
    const agent = await makeSyntheticIdentity("Synthetic Mediator", "agent");
    const createdConversationIds: string[] = [];

    try {
      const roomKey = await generateSymmetricKey();
      const creatorWrapped = await wrapConversationKey(creator, roomKey);
      const createRes = await endpoints.handlers.createConversation(
        await signAuthPayload(creator.creds, "createConversation", {
          title: "Synthetic Group Room",
          publicSignKeyToEncryptedSymmetricKey: {
            [creator.creds.publicSignKey]: creatorWrapped,
          },
        }),
      );
      if ("error" in createRes) {
        throw new Error(`createConversation failed: ${createRes.error}`);
      }
      const { conversationId } = createRes;
      createdConversationIds.push(conversationId);

      const { conversations: beforeJoin } = await query({
        conversations: { $: { where: { id: conversationId } } },
      });
      const initialUpdatedAt = beforeJoin[0]?.updatedAt;

      const inviteLink = await createRoomInviteLink({
        conversationId,
        conversationKey: roomKey,
        credentials: creator.creds,
        title: "Synthetic Group Room",
      });
      const invite = parseRoomInvite(inviteLink);
      assertExists(invite);

      const partnerWrapped = await wrapConversationKey(
        partner,
        invite.conversationKey,
      );
      const partnerJoin = await endpoints.handlers.joinConversationWithInvite(
        await signAuthPayload(partner.creds, "joinConversationWithInvite", {
          conversationId: invite.conversationId,
          inviterPublicSignKey: invite.inviterPublicSignKey,
          expiresAt: invite.expiresAt,
          inviteSignature: invite.inviteSignature,
          encryptedConversationKey: partnerWrapped,
        }),
      );
      assertEquals(partnerJoin, {
        success: true,
        conversationId,
        title: "Synthetic Group Room",
      });

      const partnerRejoin = await endpoints.handlers.joinConversationWithInvite(
        await signAuthPayload(partner.creds, "joinConversationWithInvite", {
          conversationId: invite.conversationId,
          inviterPublicSignKey: invite.inviterPublicSignKey,
          expiresAt: invite.expiresAt,
          inviteSignature: invite.inviteSignature,
          encryptedConversationKey: partnerWrapped,
        }),
      );
      assertEquals(partnerRejoin, {
        success: true,
        conversationId,
        title: "Synthetic Group Room",
        alreadyJoined: true,
      });

      const { keys: partnerKeys } = await query({
        keys: {
          $: {
            where: {
              conversation: conversationId,
              owner: partner.identityId,
            },
          },
        },
      });
      assertEquals(partnerKeys.length, 1);

      const agentWrapped = await wrapConversationKey(
        agent,
        invite.conversationKey,
      );
      const agentJoin = await endpoints.handlers.joinConversationWithInvite(
        await signAuthPayload(agent.creds, "joinConversationWithInvite", {
          conversationId: invite.conversationId,
          inviterPublicSignKey: invite.inviterPublicSignKey,
          expiresAt: invite.expiresAt,
          inviteSignature: invite.inviteSignature,
          encryptedConversationKey: agentWrapped,
        }),
      );
      assertEquals(agentJoin, {
        success: true,
        conversationId,
        title: "Synthetic Group Room",
      });

      const { conversations: afterJoin } = await query({
        conversations: { $: { where: { id: conversationId } } },
      });
      assertEquals(afterJoin[0]?.updatedAt, initialUpdatedAt);

      const infoAuth = await signAuthPayload(
        agent.creds,
        "getConversationInfo",
        { conversationId },
      );
      const infoRes = await endpoints.handlers.getConversationInfo(
        {
          conversationId,
          auth: {
            publicSignKey: infoAuth.publicSignKey,
            nonce: infoAuth.nonce,
            authToken: infoAuth.authToken,
          },
        },
      );
      if ("error" in infoRes) {
        throw new Error(`getConversationInfo failed: ${infoRes.error}`);
      }
      assertEquals(infoRes.conversationInfo.participants.length, 3);
      assertEquals(
        new Set(infoRes.conversationInfo.participants.map((p) => p.name)),
        new Set([
          "Synthetic Creator",
          "Synthetic Partner",
          "Synthetic Mediator",
        ]),
      );

      const sendFrom = async (creds: Credentials, text: string) => {
        const encryptedMessage = await makeEncryptedText(
          roomKey,
          conversationId,
          creds,
          text,
        );
        const signed = await signAuthPayload(creds, "sendMessage", {
          conversation: conversationId,
          encryptedMessage,
        });
        await endpoints.handlers.sendMessage(
          {
            conversation: conversationId,
            senderPublicSignKey: creds.publicSignKey,
            encryptedMessage,
            auth: { nonce: signed.nonce, authToken: signed.authToken },
          },
        );
      };

      await sendFrom(creator.creds, "Hello from creator");
      await sendFrom(partner.creds, "Hello from partner");
      await sendFrom(agent.creds, "Hello from mediator agent");

      const keyAuth = await signAuthPayload(agent.creds, "conversationKey", {
        conversationId,
      });
      const fetchedKey = await endpoints.handlers.conversationKey(
        {
          conversationId,
          publicSignKey: agent.creds.publicSignKey,
          auth: { nonce: keyAuth.nonce, authToken: keyAuth.authToken },
        },
      );
      if ("error" in fetchedKey) {
        throw new Error(`conversationKey failed: ${fetchedKey.error}`);
      }
      const unwrapped = await unwrapConversationKey(
        agent.creds,
        fetchedKey.conversationKey as Parameters<
          typeof unwrapConversationKey
        >[1],
      );
      assertEquals(unwrapped, roomKey);

      const msgsRes = await endpoints.handlers.getMessages(
        await signAuthPayload(agent.creds, "getMessages", { conversationId }),
      );
      if ("error" in msgsRes) {
        throw new Error(`getMessages failed: ${msgsRes.error}`);
      }
      const allowedKeys = new Set([
        creator.creds.publicSignKey,
        partner.creds.publicSignKey,
        agent.creds.publicSignKey,
      ]);
      const decrypted = (
        await Promise.all(
          msgsRes.messages.map((m) =>
            decryptMessage(unwrapped, {
              conversationId,
              allowedParticipantKeys: allowedKeys,
            })({
              ...m,
              payload: m.payload as EncryptedMessage,
            })
          ),
        )
      ).filter((m): m is NonNullable<typeof m> => m !== undefined);

      assertEquals(decrypted.length, 3);
      assertEquals(
        new Set(decrypted.map((m) => m.text)),
        new Set([
          "Hello from creator",
          "Hello from partner",
          "Hello from mediator agent",
        ]),
      );
    } finally {
      const { keys, messages } = createdConversationIds.length
        ? await query({
          keys: {
            $: { where: { conversation: { $in: createdConversationIds } } },
          },
          messages: {
            $: { where: { conversation: { $in: createdConversationIds } } },
          },
        })
        : { keys: [], messages: [] };
      await transact([
        ...messages.map((m) => tx.messages[m.id].delete()),
        ...keys.map((k) => tx.keys[k.id].delete()),
        ...createdConversationIds.map((cid) => tx.conversations[cid].delete()),
        tx.identities[creator.identityId].delete(),
        tx.identities[partner.identityId].delete(),
        tx.identities[agent.identityId].delete(),
      ]);
    }
  },
);

dbTest(
  "joinConversationWithInvite rejects expired, forged, non-member, and plaintext-key invites",
  async () => {
    const creator = await makeSyntheticIdentity("Synthetic Owner", "person");
    const outsider = await makeSyntheticIdentity(
      "Synthetic Outsider",
      "person",
    );
    const joiner = await makeSyntheticIdentity("Synthetic Joiner", "agent");
    const createdConversationIds: string[] = [];

    try {
      const roomKey = await generateSymmetricKey();
      const creatorWrapped = await wrapConversationKey(creator, roomKey);
      const createRes = await endpoints.handlers.createConversation(
        await signAuthPayload(creator.creds, "createConversation", {
          title: "Private Room",
          publicSignKeyToEncryptedSymmetricKey: {
            [creator.creds.publicSignKey]: creatorWrapped,
          },
        }),
      );
      if ("error" in createRes) {
        throw new Error(`createConversation failed: ${createRes.error}`);
      }
      const { conversationId } = createRes;
      createdConversationIds.push(conversationId);

      const joinerWrapped = await wrapConversationKey(joiner, roomKey);

      const expiredAt = Date.now() - 5_000;
      const expiredSig = await sign(
        creator.creds.privateSignKey,
        roomInviteSigningString(conversationId, expiredAt),
      );
      const expiredRes = await endpoints.handlers.joinConversationWithInvite(
        await signAuthPayload(joiner.creds, "joinConversationWithInvite", {
          conversationId,
          inviterPublicSignKey: creator.creds.publicSignKey,
          expiresAt: expiredAt,
          inviteSignature: expiredSig,
          encryptedConversationKey: joinerWrapped,
        }),
      );
      assertEquals(expiredRes, { success: false, error: "invite-expired" });

      const futureExp = Date.now() + 60_000;
      const forgedSig = await sign(
        outsider.creds.privateSignKey,
        roomInviteSigningString(conversationId, futureExp),
      );
      const forgedRes = await endpoints.handlers.joinConversationWithInvite(
        await signAuthPayload(joiner.creds, "joinConversationWithInvite", {
          conversationId,
          inviterPublicSignKey: creator.creds.publicSignKey,
          expiresAt: futureExp,
          inviteSignature: forgedSig,
          encryptedConversationKey: joinerWrapped,
        }),
      );
      assertEquals(forgedRes, { success: false, error: "invalid-invite" });

      const nonMemberRes = await endpoints.handlers.joinConversationWithInvite(
        await signAuthPayload(joiner.creds, "joinConversationWithInvite", {
          conversationId,
          inviterPublicSignKey: outsider.creds.publicSignKey,
          expiresAt: futureExp,
          inviteSignature: forgedSig,
          encryptedConversationKey: joinerWrapped,
        }),
      );
      assertEquals(nonMemberRes, { success: false, error: "not-authorized" });

      const validSig = await sign(
        creator.creds.privateSignKey,
        roomInviteSigningString(conversationId, futureExp),
      );
      const plaintextKeyRes = await endpoints.handlers
        .joinConversationWithInvite(
          await signAuthPayload(joiner.creds, "joinConversationWithInvite", {
            conversationId,
            inviterPublicSignKey: creator.creds.publicSignKey,
            expiresAt: futureExp,
            inviteSignature: validSig,
            encryptedConversationKey: roomKey,
          }),
        );
      assertEquals(plaintextKeyRes, { success: false, error: "invalid-key" });

      const badAuthRes = await endpoints.handlers.joinConversationWithInvite(
        {
          payload: {
            conversationId,
            inviterPublicSignKey: creator.creds.publicSignKey,
            expiresAt: futureExp,
            inviteSignature: validSig,
            encryptedConversationKey: joinerWrapped,
          },
          publicSignKey: joiner.creds.publicSignKey,
          nonce: "bad-nonce",
          authToken: "bad-token",
        },
      );
      assertEquals(badAuthRes, { success: false, error: "invalid-auth" });

      const missingRoomId = id();
      const missingRoomSig = await sign(
        creator.creds.privateSignKey,
        roomInviteSigningString(missingRoomId, futureExp),
      );
      const missingRoomRes = await endpoints.handlers
        .joinConversationWithInvite(
          await signAuthPayload(joiner.creds, "joinConversationWithInvite", {
            conversationId: missingRoomId,
            inviterPublicSignKey: creator.creds.publicSignKey,
            expiresAt: futureExp,
            inviteSignature: missingRoomSig,
            encryptedConversationKey: joinerWrapped,
          }),
        );
      assertEquals(missingRoomRes, { success: false, error: "not-found" });

      const { conversations, keys } = await query({
        conversations: {
          participants: {},
          $: { where: { id: conversationId } },
        },
        keys: {
          $: {
            where: {
              conversation: conversationId,
              owner: joiner.identityId,
            },
          },
        },
      });
      assertEquals(conversations[0]?.participants.length, 1);
      assertEquals(keys.length, 0);
    } finally {
      const { keys } = createdConversationIds.length
        ? await query({
          keys: {
            $: { where: { conversation: { $in: createdConversationIds } } },
          },
        })
        : { keys: [] };
      await transact([
        ...keys.map((k) => tx.keys[k.id].delete()),
        ...createdConversationIds.map((cid) => tx.conversations[cid].delete()),
        tx.identities[creator.identityId].delete(),
        tx.identities[outsider.identityId].delete(),
        tx.identities[joiner.identityId].delete(),
      ]);
    }
  },
);
