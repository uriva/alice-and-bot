import { assertEquals, assertExists } from "@std/assert";
import { generateKeyPair, generateSymmetricKey, verify } from "./crypto.ts";
import {
  buildAgentRoomInstructions,
  createRoomInviteLink,
  joinRoomWithInvite,
  parseRoomInvite,
  roomInviteSigningString,
} from "./roomInvite.ts";

Deno.test("createRoomInviteLink embeds conversation key only in URL fragment and verifies signature", async () => {
  const kp = await generateKeyPair("sign");
  const conversationKey = await generateSymmetricKey();
  const conversationId = "room-test-123";
  const link = await createRoomInviteLink({
    conversationId,
    conversationKey,
    credentials: {
      publicSignKey: kp.publicKey,
      privateSignKey: kp.privateKey,
    },
    title: "Weekly Sync — Café ☕",
    expiresInMs: 60_000,
    baseUrl: "https://aliceandbot.com",
  });

  const parsedUrl = new URL(link);
  assertEquals(parsedUrl.origin, "https://aliceandbot.com");
  assertEquals(parsedUrl.pathname, "/chat");
  assertEquals(parsedUrl.search, "");
  assertEquals(parsedUrl.hash.startsWith("#join="), true);
  assertEquals(parsedUrl.pathname.includes(conversationKey), false);
  assertEquals(parsedUrl.search.includes(conversationKey), false);

  const payload = parseRoomInvite(link);
  assertExists(payload);
  assertEquals(payload.conversationId, conversationId);
  assertEquals(payload.inviterPublicSignKey, kp.publicKey);
  assertEquals(payload.conversationKey, conversationKey);
  assertEquals(payload.title, "Weekly Sync — Café ☕");
  assertEquals(payload.expiresAt > Date.now(), true);

  const sigValid = await verify(
    payload.inviteSignature,
    payload.inviterPublicSignKey,
    roomInviteSigningString(payload.conversationId, payload.expiresAt),
  );
  assertEquals(sigValid, true);

  const tamperedConvValid = await verify(
    payload.inviteSignature,
    payload.inviterPublicSignKey,
    roomInviteSigningString("room-other-999", payload.expiresAt),
  );
  assertEquals(tamperedConvValid, false);

  const tamperedExpValid = await verify(
    payload.inviteSignature,
    payload.inviterPublicSignKey,
    roomInviteSigningString(payload.conversationId, payload.expiresAt + 1000),
  );
  assertEquals(tamperedExpValid, false);
});

Deno.test("parseRoomInvite accepts full URL, fragment, raw base64url, and pasted agent instructions", async () => {
  const kp = await generateKeyPair("sign");
  const conversationKey = await generateSymmetricKey();
  const link = await createRoomInviteLink({
    conversationId: "room-abc",
    conversationKey,
    credentials: {
      publicSignKey: kp.publicKey,
      privateSignKey: kp.privateKey,
    },
    title: "Design Review",
  });
  const hash = new URL(link).hash;
  const rawToken = hash.slice("#join=".length);
  const instructions = buildAgentRoomInstructions({
    inviteUrl: link,
    roomTitle: "Design Review",
  });

  assertEquals(instructions.includes("aliceandbot_join_room"), true);
  assertEquals(instructions.includes("aliceandbot_read"), true);
  assertEquals(instructions.includes("aliceandbot_reply"), true);
  assertEquals(instructions.includes("Design Review"), true);
  assertEquals(instructions.includes(link), true);

  const fromUrl = parseRoomInvite(link);
  const fromHash = parseRoomInvite(hash);
  const fromRaw = parseRoomInvite(rawToken);
  const fromInstructions = parseRoomInvite(instructions);

  assertExists(fromUrl);
  assertEquals(fromHash, fromUrl);
  assertEquals(fromRaw, fromUrl);
  assertEquals(fromInstructions, fromUrl);
});

Deno.test("parseRoomInvite rejects malformed, truncated, or incomplete invites", () => {
  assertEquals(parseRoomInvite(""), null);
  assertEquals(parseRoomInvite("https://aliceandbot.com/chat"), null);
  assertEquals(parseRoomInvite("#join=not-valid-base64!!!"), null);
  assertEquals(
    parseRoomInvite(
      `#join=${btoa(JSON.stringify({ c: "only-id" })).replace(/=+$/, "")}`,
    ),
    null,
  );
  assertEquals(
    parseRoomInvite(
      `#join=${
        btoa(
          JSON.stringify({
            c: "room-1",
            by: "pk-1",
            exp: -5,
            sig: "sig",
            k: "key",
          }),
        ).replace(/=+$/, "")
      }`,
    ),
    null,
  );
  assertEquals(
    parseRoomInvite(
      `#join=${
        btoa(
          JSON.stringify({
            c: "room-1",
            by: "pk-1",
            exp: Date.now() + 1000,
            sig: "sig",
            k: "key",
            t: 12345,
          }),
        ).replace(/=+$/, "")
      }`,
    ),
    null,
  );
});

Deno.test("joinRoomWithInvite rejects invalid and expired invites client-side before network", async () => {
  const signKp = await generateKeyPair("sign");
  const encKp = await generateKeyPair("encrypt");
  const credentials = {
    publicSignKey: signKp.publicKey,
    privateSignKey: signKp.privateKey,
    privateEncryptKey: encKp.privateKey,
  };

  assertEquals(
    await joinRoomWithInvite({
      invite: "https://aliceandbot.com/chat",
      credentials,
    }),
    { success: false, error: "invalid-invite" },
  );

  const expiredLink = await createRoomInviteLink({
    conversationId: "room-old",
    conversationKey: await generateSymmetricKey(),
    credentials,
    expiresInMs: -5_000,
  });
  assertEquals(
    await joinRoomWithInvite({
      invite: expiredLink,
      credentials,
    }),
    { success: false, error: "invite-expired" },
  );
});
