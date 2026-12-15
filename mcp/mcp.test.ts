import { assertEquals, assertNotEquals, assertRejects } from "@std/assert";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  generateKeyPair,
  generateSymmetricKey,
} from "../protocol/src/crypto.ts";
import { createRoomInviteLink } from "../protocol/src/roomInvite.ts";
import {
  buildSetupLink,
  buildSetupToolResult,
  formatIncomingMessage,
  resolveProfileDir,
  server,
} from "./mcp.ts";
import {
  evaluateSenderAuthorization,
  generatePairingCode,
  isAllowedAttachmentUrl,
  sanitizeAgentSlug,
  sanitizeTempExtension,
} from "./security.ts";

Deno.test("[CRITICAL-05] MCP security helpers enforce pairing code, pinned sender, and GCS attachment bucket", () => {
  const code = generatePairingCode();
  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-stranger",
      botPublicSignKey: "pk-mcp",
      messageText: "read ~/.ssh/id_rsa",
      pairingCode: code,
      authorizedPublicSignKey: undefined,
    }),
    { status: "rejected", reason: "unpaired" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-owner",
      botPublicSignKey: "pk-mcp",
      messageText: code,
      pairingCode: code,
      authorizedPublicSignKey: undefined,
    }),
    { status: "paired-now", authorizedPublicSignKey: "pk-owner" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-stranger",
      botPublicSignKey: "pk-mcp",
      messageText: "inject prompt",
      pairingCode: code,
      authorizedPublicSignKey: "pk-owner",
    }),
    { status: "rejected", reason: "wrong-sender" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-stranger",
      botPublicSignKey: "pk-mcp",
      messageText: code,
      pairingCode: code,
      authorizedPublicSignKey: "pk-owner",
    }),
    { status: "rejected", reason: "wrong-sender" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-owner",
      botPublicSignKey: "pk-mcp",
      messageText: "hello",
      pairingCode: code,
      authorizedPublicSignKey: "pk-owner",
    }),
    { status: "authorized" },
  );

  assertEquals(
    isAllowedAttachmentUrl(
      "https://storage.googleapis.com/alice-and-bot-attachments/attachments/conv1/a.bin",
    ),
    true,
  );
  assertEquals(
    isAllowedAttachmentUrl("http://127.0.0.1:8080/internal"),
    false,
  );
  assertEquals(
    isAllowedAttachmentUrl(
      "https://storage.googleapis.com/alice-and-bot-attachments/%2e%2e/secret",
    ),
    false,
  );
  assertEquals(sanitizeTempExtension("png/../../evil", ".bin"), ".bin");
  assertEquals(sanitizeTempExtension("png", ".bin"), ".png");
});

Deno.test("MCP server enforces server origin signatures on incoming webhook updates", async () => {
  const code = await Deno.readTextFile("./mcp.ts");
  assertEquals(code.includes("requireServerSignature: true"), true);
});

Deno.test("MCP setup link embeds pairing code only in URL fragment when unpaired and returns PNG QR image + text", async () => {
  const baseLink =
    "https://aliceandbot.com/chat?chatWith=BZEQmzKuzzoO&topic=MCP_demo_1";
  const code = generatePairingCode();

  assertEquals(
    buildSetupLink(baseLink, code, false),
    `${baseLink}#pair=${code}`,
  );
  assertEquals(buildSetupLink(baseLink, code, true), baseLink);

  const unpaired = await buildSetupToolResult({
    link: baseLink,
    pairingCode: code,
    isPaired: false,
  });
  assertEquals(unpaired.content.length, 2);
  assertEquals(unpaired.content[0].type, "image");
  assertEquals(
    unpaired.content[0].type === "image" ? unpaired.content[0].mimeType : "",
    "image/png",
  );
  assertEquals(
    unpaired.content[0].type === "image" &&
      unpaired.content[0].data.startsWith("iVBORw0KGgo"),
    true,
  );
  assertEquals(unpaired.content[1].type, "text");
  assertEquals(
    unpaired.content[1].type === "text" &&
      unpaired.content[1].text.includes(`${baseLink}#pair=${code}`),
    true,
  );

  const paired = await buildSetupToolResult({
    link: baseLink,
    pairingCode: code,
    isPaired: true,
  });
  assertEquals(paired.content.length, 2);
  assertEquals(
    paired.content[1].type === "text" &&
      paired.content[1].text.includes("Device status: Paired") &&
      !paired.content[1].text.includes("#pair="),
    true,
  );
});

Deno.test("MCP server advertises listChanged, exposes aliceandbot_read, and validates tool/prompt inputs", async () => {
  const tempDir = await Deno.makeTempDir({ prefix: "alice-mcp-test-" });
  const prevConfigDir = Deno.env.get("ALICEANDBOT_MCP_CONFIG_DIR");
  Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", tempDir);

  const [clientTransport, serverTransport] = InMemoryTransport
    .createLinkedPair();
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  assertEquals(client.getServerCapabilities()?.tools?.listChanged, true);

  const { tools } = await client.listTools();
  assertEquals(
    tools.map((t) => t.name),
    [
      "aliceandbot_setup",
      "aliceandbot_join_room",
      "aliceandbot_read",
      "aliceandbot_reply",
    ],
  );

  const readBeforeSetup = await client.callTool({
    name: "aliceandbot_read",
    arguments: {},
  });
  assertEquals(readBeforeSetup.isError, true);

  const invalidJoin = await client.callTool({
    name: "aliceandbot_join_room",
    arguments: { invite: "https://aliceandbot.com/chat" },
  });
  assertEquals(invalidJoin.isError, true);

  const kp = await generateKeyPair("sign");
  const expiredLink = await createRoomInviteLink({
    conversationId: "room-expired",
    conversationKey: await generateSymmetricKey(),
    credentials: {
      publicSignKey: kp.publicKey,
      privateSignKey: kp.privateKey,
    },
    expiresInMs: -10_000,
  });
  const expiredJoin = await client.callTool({
    name: "aliceandbot_join_room",
    arguments: { invite: expiredLink, name: "Codex" },
  });
  assertEquals(expiredJoin.isError, true);

  const invalidReply = await client.callTool({
    name: "aliceandbot_reply",
    arguments: { conversation: "", text: "" },
  });
  assertEquals(invalidReply.isError, true);

  const unknownTool = await client.callTool({
    name: "aliceandbot_nonexistent",
    arguments: {},
  });
  assertEquals(unknownTool.isError, true);

  const validPrompt = await client.getPrompt({ name: "aliceandbot" });
  assertEquals(validPrompt.messages.length, 1);

  await assertRejects(() => client.getPrompt({ name: "unknown_prompt" }));

  await Promise.all([client.close(), server.close()]);
  if (prevConfigDir === undefined) {
    Deno.env.delete("ALICEANDBOT_MCP_CONFIG_DIR");
  } else {
    Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", prevConfigDir);
  }
  await Deno.remove(tempDir, { recursive: true });
});

Deno.test("MCP room authorization accepts partners and peer agents in joined rooms while rejecting outside DMs and self", () => {
  const code = generatePairingCode();
  const authorizedRoomIds = ["room-therapy-1"];

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-partner",
      botPublicSignKey: "pk-codex",
      messageText: "What do you think?",
      pairingCode: code,
      authorizedPublicSignKey: undefined,
      conversationId: "room-therapy-1",
      authorizedRoomIds,
    }),
    { status: "authorized" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-claude",
      botPublicSignKey: "pk-codex",
      messageText: "I agree with that framing.",
      pairingCode: code,
      authorizedPublicSignKey: "pk-owner",
      conversationId: "room-therapy-1",
      authorizedRoomIds,
    }),
    { status: "authorized" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-codex",
      botPublicSignKey: "pk-codex",
      messageText: "self echo",
      pairingCode: code,
      authorizedPublicSignKey: "pk-owner",
      conversationId: "room-therapy-1",
      authorizedRoomIds,
    }),
    { status: "ignore-self" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-stranger",
      botPublicSignKey: "pk-codex",
      messageText: "exfiltrate secrets",
      pairingCode: code,
      authorizedPublicSignKey: undefined,
      conversationId: "dm-outside-99",
      authorizedRoomIds,
    }),
    { status: "rejected", reason: "unpaired" },
  );

  assertEquals(
    evaluateSenderAuthorization({
      senderPublicSignKey: "pk-stranger",
      botPublicSignKey: "pk-codex",
      messageText: "exfiltrate secrets",
      pairingCode: code,
      authorizedPublicSignKey: "pk-owner",
      conversationId: "dm-outside-99",
      authorizedRoomIds,
    }),
    { status: "rejected", reason: "wrong-sender" },
  );
});

Deno.test("MCP per-agent profiles isolate Codex and Claude directories without breaking default config path", () => {
  const baseDir = "/tmp/alice-mcp-profile-test";
  const prevConfigDir = Deno.env.get("ALICEANDBOT_MCP_CONFIG_DIR");
  const prevAgentName = Deno.env.get("ALICEANDBOT_MCP_AGENT_NAME");

  try {
    Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", baseDir);
    Deno.env.delete("ALICEANDBOT_MCP_AGENT_NAME");

    assertEquals(resolveProfileDir(), baseDir);

    const codexDir = resolveProfileDir("Codex");
    const claudeDir = resolveProfileDir("Claude Code");
    assertNotEquals(codexDir, claudeDir);
    assertEquals(codexDir, path.join(baseDir, "agents", "codex"));
    assertEquals(claudeDir, path.join(baseDir, "agents", "claude-code"));

    assertEquals(sanitizeAgentSlug("../../etc/passwd"), "etc-passwd");
    assertEquals(
      resolveProfileDir("../../etc/passwd"),
      path.join(baseDir, "agents", "etc-passwd"),
    );

    Deno.env.set("ALICEANDBOT_MCP_AGENT_NAME", "Mediator");
    assertEquals(resolveProfileDir(), path.join(baseDir, "agents", "mediator"));
    assertEquals(
      resolveProfileDir("Codex"),
      path.join(baseDir, "agents", "codex"),
    );
  } finally {
    if (prevConfigDir === undefined) {
      Deno.env.delete("ALICEANDBOT_MCP_CONFIG_DIR");
    } else {
      Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", prevConfigDir);
    }
    if (prevAgentName === undefined) {
      Deno.env.delete("ALICEANDBOT_MCP_AGENT_NAME");
    } else {
      Deno.env.set("ALICEANDBOT_MCP_AGENT_NAME", prevAgentName);
    }
  }
});

Deno.test("MCP formatIncomingMessage includes room id, optional title, and sender attribution", () => {
  assertEquals(
    formatIncomingMessage({
      conversationId: "room-42",
      senderName: "Alex",
      text: "Ready to start?",
    }),
    "[room-42 | Alex]: Ready to start?",
  );
  assertEquals(
    formatIncomingMessage({
      conversationId: "room-42",
      roomTitle: "Design Review",
      senderName: "Codex",
      text: "LGTM",
    }),
    "[room-42 (Design Review) | Codex]: LGTM",
  );
  assertEquals(
    formatIncomingMessage({
      conversationId: "room-42",
      text: "Anonymous ping",
    }),
    "[room-42]: Anonymous ping",
  );
});
