import { assertEquals } from "@std/assert";
import { getActiveTestDb, withTestEnv } from "../../backend/src/testDb.ts";
import {
  base64UrlToBase64,
  getCredentialsToCopy,
  importIdentity,
  loadOrCreateCredentials,
  parseTransferFragment,
} from "./credentials.ts";
import type { Credentials } from "../../protocol/src/clientApi.ts";

const dummyCredentials = {
  publicSignKey: "pub-key-123",
  privateSignKey: "priv-key-456",
} as unknown as Credentials;

Deno.test("base64UrlToBase64 - correctly converts base64url characters to base64 and adds padding", () => {
  assertEquals(base64UrlToBase64("abc-_123"), "abc+/123");
  assertEquals(base64UrlToBase64("ab"), "ab==");
});

Deno.test("parseTransferFragment - returns parsed details for a valid transfer hash", () => {
  const result = parseTransferFragment("#transfer=relay-123:aes-key-abc");
  assertEquals(result, { relayId: "relay-123", aesKey: "aes+key+abc=" });
});

Deno.test("parseTransferFragment - returns null for an invalid transfer hash", () => {
  assertEquals(parseTransferFragment("#not-a-transfer"), null);
});

Deno.test("importIdentity - parses valid JSON credentials", async () => {
  const creds = {
    privateSignKey: "sign-key",
    privateEncryptKey: "encrypt-key",
    publicSignKey: "pub-key",
  };
  const result = await importIdentity(JSON.stringify(creds));
  assertEquals(result, creds as unknown as Credentials);
});

Deno.test("importIdentity - returns null for invalid input", async () => {
  assertEquals(await importIdentity("not-json"), null);
  assertEquals(await importIdentity('{"only":"some"}'), null);
});

Deno.test("getCredentialsToCopy - returns stored credentials if present in localStorage", () => {
  localStorage.setItem("alicebot_credentials", '{"stored":true}');
  const result = getCredentialsToCopy("alicebot_credentials", dummyCredentials);
  assertEquals(result, '{"stored":true}');
  localStorage.removeItem("alicebot_credentials");
});

Deno.test("getCredentialsToCopy - returns stringified in-memory credentials if localStorage is empty", () => {
  localStorage.removeItem("alicebot_credentials");
  const result = getCredentialsToCopy("alicebot_credentials", dummyCredentials);
  assertEquals(result, JSON.stringify(dummyCredentials));
});

Deno.test("getCredentialsToCopy - returns null if both are empty", () => {
  localStorage.removeItem("alicebot_credentials");
  const result = getCredentialsToCopy("alicebot_credentials", null);
  assertEquals(result, null);
});

Deno.test("isValidCredentials and shouldOverwriteCredentials guard against silent identity fixation", async () => {
  const { isValidCredentials, shouldOverwriteCredentials } = await import(
    "./credentials.ts"
  );
  assertEquals(
    isValidCredentials({
      publicSignKey: "pub",
      privateSignKey: "priv",
      privateEncryptKey: "enc",
    }),
    true,
  );
  assertEquals(isValidCredentials({ publicSignKey: "pub" }), false);
  assertEquals(isValidCredentials(null), false);

  // No existing credentials -> allow import without prompting
  assertEquals(
    shouldOverwriteCredentials(null, () => {
      throw new Error("Should not prompt when no credentials exist");
    }),
    true,
  );

  // Existing credentials -> prompt and obey user decision
  const prompts: string[] = [];
  assertEquals(
    shouldOverwriteCredentials('{"publicSignKey":"existing"}', (msg) => {
      prompts.push(msg);
      return false;
    }),
    false,
  );
  assertEquals(prompts.length, 1);
  assertEquals(
    shouldOverwriteCredentials('{"publicSignKey":"existing"}', () => true),
    true,
  );

  // Same publicSignKey (e.g. syncing updated PQ keys for the same identity) -> allow without destructive warning
  assertEquals(
    shouldOverwriteCredentials(
      '{"publicSignKey":"existing"}',
      () => {
        throw new Error("Should not prompt for same-identity upgrade");
      },
      "existing",
    ),
    true,
  );

  // Different publicSignKey -> still prompt to prevent identity fixation
  const diffPrompts: string[] = [];
  assertEquals(
    shouldOverwriteCredentials(
      '{"publicSignKey":"existing"}',
      (msg) => {
        diffPrompts.push(msg);
        return false;
      },
      "different",
    ),
    false,
  );
  assertEquals(diffPrompts.length, 1);
});

Deno.test("loadOrCreateCredentials creates a person identity for human widget visitors", () =>
  withTestEnv(async () => {
    const storageKey = "alicebot_widget_person_kind_test";
    localStorage.removeItem(storageKey);
    const creds = await loadOrCreateCredentials("Widget Visitor", storageKey);
    localStorage.removeItem(storageKey);
    if (!creds) throw new Error("Expected credentials to be created");
    const { identities } = await getActiveTestDb().admin.query({
      identities: { $: { where: { publicSignKey: creds.publicSignKey } } },
    });
    assertEquals(identities[0]?.kind, "person");
  }));
