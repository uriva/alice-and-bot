import { assertEquals, assertRejects } from "@std/assert";
import { getActiveTestDb, withTestEnv } from "../../backend/src/testDb.ts";
import {
  createIdentity,
  unwrapConversationKey,
  wrapConversationKey,
} from "./clientApi.ts";
import {
  decryptAsymmetric,
  decryptSecretAtRest,
  decryptSymmetric,
  encryptAsymmetric,
  encryptSecretAtRest,
  encryptSymmetric,
  generateKeyPair,
  generateSecretAtRestKey,
  generateSymmetricKey,
  isEncryptedSecretAtRest,
  sign,
  verify,
} from "./crypto.ts";
import {
  decryptPq,
  derivePqPublicKey,
  encryptPq,
  generatePqKeyPair,
  isPqCiphertext,
  isPqPrivateKey,
  isPqPublicKey,
  pqKeyPrefix,
} from "./pqCrypto.ts";

Deno.test("encrypt and decrypt symmetric", async () => {
  const data = { name: "test" };
  const symmetricKey = await generateSymmetricKey();
  const encrypted = await encryptSymmetric(symmetricKey, data);
  const decrypted = await decryptSymmetric(symmetricKey, encrypted);
  assertEquals(decrypted, data);
  // @ts-expect-error check retains typing
  const _: number = decrypted;
});

Deno.test("encrypt and decrypt asymmetric", async () => {
  const data = { name: "test" };
  const { privateKey, publicKey } = await generateKeyPair("encrypt");
  const encrypted = await encryptAsymmetric(publicKey, data);
  const decrypted = await decryptAsymmetric(privateKey, encrypted);
  assertEquals(decrypted, data);
  // @ts-expect-error check retains typing
  const _: number = decrypted;
});

Deno.test("sign and verify", async () => {
  const message = "hello world";
  const { privateKey, publicKey } = await generateKeyPair("sign");
  const signature = await sign(privateKey, message);
  assertEquals(await verify(signature, publicKey, message), true);
  assertEquals(await verify(signature, publicKey, "wrong message"), false);
});

Deno.test("PQ X-Wing keypair, derivation, encrypt, and decrypt", async () => {
  const { publicKey, privateKey } = generatePqKeyPair();
  assertEquals(isPqPublicKey(publicKey), true);
  assertEquals(isPqPrivateKey(privateKey), true);
  assertEquals(isPqPublicKey(privateKey), false);
  assertEquals(isPqPrivateKey(publicKey), false);
  assertEquals(derivePqPublicKey(privateKey), publicKey);

  const data = { key: await generateSymmetricKey() };
  const encrypted = await encryptPq(publicKey, data);
  assertEquals(isPqCiphertext(encrypted), true);
  assertEquals(encrypted.startsWith(pqKeyPrefix), true);
  const decrypted = await decryptPq(privateKey, encrypted);
  assertEquals(decrypted, data);
  // @ts-expect-error check retains typing
  const _: number = decrypted;
});

Deno.test("PQ decrypt rejects wrong key and tampered ciphertext", async () => {
  const alice = generatePqKeyPair();
  const bob = generatePqKeyPair();
  const symKey = await generateSymmetricKey();
  const encrypted = await encryptPq(alice.publicKey, symKey);

  await assertRejects(() => decryptPq(bob.privateKey, encrypted));

  const body = encrypted.slice(pqKeyPrefix.length);
  const tamperedLastChar = body.endsWith("A") ? "B" : "A";
  const tamperedBody = `${pqKeyPrefix}${body.slice(0, -1)}${tamperedLastChar}`;
  await assertRejects(() =>
    decryptPq(alice.privateKey, tamperedBody as typeof encrypted)
  );

  const tamperedPrefixChar = body.startsWith("A") ? "B" : "A";
  const tamperedKem = `${pqKeyPrefix}${tamperedPrefixChar}${body.slice(1)}`;
  await assertRejects(() =>
    decryptPq(alice.privateKey, tamperedKem as typeof encrypted)
  );
});

Deno.test("wrapConversationKey and unwrapConversationKey support PQ and legacy RSA", async () => {
  const rsa = await generateKeyPair("encrypt");
  const pq = generatePqKeyPair();
  const symKey = await generateSymmetricKey();

  const pqWrapped = await wrapConversationKey(
    { publicEncryptKey: rsa.publicKey, publicPqEncryptKey: pq.publicKey },
    symKey,
  );
  assertEquals(isPqCiphertext(pqWrapped), true);
  assertEquals(
    await unwrapConversationKey(
      { privateEncryptKey: rsa.privateKey, privatePqEncryptKey: pq.privateKey },
      pqWrapped,
    ),
    symKey,
  );
  assertEquals(
    await unwrapConversationKey(
      { privateEncryptKey: pq.privateKey },
      pqWrapped,
    ),
    symKey,
  );
  await assertRejects(() =>
    unwrapConversationKey({ privateEncryptKey: rsa.privateKey }, pqWrapped)
  );

  const rsaWrapped = await wrapConversationKey(
    { publicEncryptKey: rsa.publicKey },
    symKey,
  );
  assertEquals(isPqCiphertext(rsaWrapped), false);
  assertEquals(
    await unwrapConversationKey(
      { privateEncryptKey: rsa.privateKey, privatePqEncryptKey: pq.privateKey },
      rsaWrapped,
    ),
    symKey,
  );

  const directPqWrapped = await wrapConversationKey(
    { publicEncryptKey: pq.publicKey },
    symKey,
  );
  assertEquals(isPqCiphertext(directPqWrapped), true);
  assertEquals(
    await unwrapConversationKey(
      { privateEncryptKey: pq.privateKey },
      directPqWrapped,
    ),
    symKey,
  );

  await assertRejects(
    () =>
      unwrapConversationKey(
        { privateEncryptKey: "", privatePqEncryptKey: pq.privateKey },
        rsaWrapped,
      ),
    Error,
    "Missing legacy RSA private key for non-PQ conversation key",
  );
  await assertRejects(
    () =>
      unwrapConversationKey(
        {
          privateEncryptKey: pq.privateKey,
          privatePqEncryptKey: pq.privateKey,
        },
        rsaWrapped,
      ),
    Error,
    "Missing legacy RSA private key for non-PQ conversation key",
  );
});

Deno.test("createIdentity generates X-Wing PQ encryption keys directly without RSA encryption key", () =>
  withTestEnv(async () => {
    const creds = await createIdentity("pq-only-identity-test");
    assertEquals(isPqPrivateKey(creds.privateEncryptKey), true);
    assertEquals(creds.privatePqEncryptKey, creds.privateEncryptKey);
    const symKey = await generateSymmetricKey();
    const wrapped = await wrapConversationKey(
      { publicEncryptKey: derivePqPublicKey(creds.privateEncryptKey) },
      symKey,
    );
    assertEquals(isPqCiphertext(wrapped), true);
    assertEquals(await unwrapConversationKey(creds, wrapped), symKey);
  }));

Deno.test("createIdentity defaults kind to agent and honors explicit person", () =>
  withTestEnv(async () => {
    const bot = await createIdentity("Headless Bot");
    const person = await createIdentity("Explicit Person", undefined, "person");
    const { identities } = await getActiveTestDb().admin.query({
      identities: {
        $: {
          where: {
            publicSignKey: { $in: [bot.publicSignKey, person.publicSignKey] },
          },
        },
      },
    });
    const byKey = new Map(
      identities.map((identity) => [identity.publicSignKey, identity.kind]),
    );
    assertEquals(byKey.get(bot.publicSignKey), "agent");
    assertEquals(byKey.get(person.publicSignKey), "person");
  }));

Deno.test("encryptSecretAtRest and decryptSecretAtRest support key rotation and reject tampering", async () => {
  const keyV1 = await generateSecretAtRestKey();
  const keyV2 = await generateSecretAtRestKey();
  const secret = generatePqKeyPair().privateKey;

  const encryptedV1 = await encryptSecretAtRest(keyV1, secret, "v1");
  assertEquals(isEncryptedSecretAtRest(encryptedV1), true);
  assertEquals(encryptedV1.startsWith("enc1:v1:"), true);
  assertEquals(await decryptSecretAtRest(keyV1, encryptedV1), secret);
  assertEquals(
    await decryptSecretAtRest({ v1: keyV1, v2: keyV2 }, encryptedV1),
    secret,
  );

  const encryptedV2 = await encryptSecretAtRest(keyV2, secret, "v2");
  assertEquals(
    await decryptSecretAtRest({ v1: keyV1, v2: keyV2 }, encryptedV2),
    secret,
  );

  await assertRejects(() => decryptSecretAtRest(keyV2, encryptedV1));
  await assertRejects(() => decryptSecretAtRest({ v2: keyV2 }, encryptedV1));
  const swappedHeader = encryptedV1.replace("enc1:v1:", "enc1:v2:");
  await assertRejects(() =>
    decryptSecretAtRest({ v1: keyV1, v2: keyV1 }, swappedHeader)
  );
});
