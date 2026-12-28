import { assertEquals, assertNotEquals } from "@std/assert";
import path from "node:path";
import {
  InMemoryTransport,
  isJSONRPCErrorResponse,
  isJSONRPCNotification,
  isJSONRPCResultResponse,
  type JSONRPCMessage,
} from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import {
  type Credentials,
  type EncryptedConversationKey,
  unwrapConversationKey,
} from "../protocol/src/clientApi.ts";
import {
  generateKeyPair,
  generateSymmetricKey,
  verify,
} from "../protocol/src/crypto.ts";
import {
  createRoomInviteLink,
  parseRoomInvite,
  roomInviteSigningString,
} from "../protocol/src/roomInvite.ts";
import {
  buildSetupLink,
  buildSetupToolResult,
  createMcpServer,
  formatIncomingMessage,
  publishIncomingMessages,
  resolveProfileDir,
} from "./mcp.ts";
import {
  evaluateSenderAuthorization,
  generatePairingCode,
  isAllowedAttachmentUrl,
  sanitizeAgentSlug,
  sanitizeTempExtension,
} from "./security.ts";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const modernMeta = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": {
    name: "test-events-client",
    version: "1.0.0",
  },
};

const createJsonRpcHarness = (transport: InMemoryTransport) => {
  const responses = new Map<
    number,
    (msg: Record<string, unknown>) => void
  >();
  const notifications: Array<Record<string, unknown>> = [];
  const notifWaiters: Array<{
    predicate: (msg: Record<string, unknown>) => boolean;
    resolve: (msg: Record<string, unknown>) => void;
  }> = [];
  const counter = { nextId: 1 };

  const resolveResponse = (id: number, msg: Record<string, unknown>) => {
    const resolve = responses.get(id);
    if (!resolve) return;
    responses.delete(id);
    resolve(msg);
  };

  transport.onmessage = (raw: JSONRPCMessage) => {
    if (isJSONRPCResultResponse(raw) && typeof raw.id === "number") {
      resolveResponse(raw.id, {
        jsonrpc: raw.jsonrpc,
        id: raw.id,
        result: raw.result,
      });
      return;
    }
    if (isJSONRPCErrorResponse(raw) && typeof raw.id === "number") {
      resolveResponse(raw.id, {
        jsonrpc: raw.jsonrpc,
        id: raw.id,
        error: raw.error,
      });
      return;
    }
    if (isJSONRPCNotification(raw)) {
      const msg: Record<string, unknown> = {
        jsonrpc: raw.jsonrpc,
        method: raw.method,
        ...(raw.params ? { params: raw.params } : {}),
      };
      notifications.push(msg);
      const matched = notifWaiters.filter((w) => w.predicate(msg));
      if (matched.length) {
        const remaining = notifWaiters.filter((w) => !w.predicate(msg));
        notifWaiters.length = 0;
        notifWaiters.push(...remaining);
        matched.forEach((w) => w.resolve(msg));
      }
    }
  };

  const sendRequest = (
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> => {
    const id = counter.nextId++;
    return new Promise((resolve) => {
      responses.set(id, resolve);
      transport.send({ jsonrpc: "2.0", id, method, params });
    });
  };

  const waitForNotification = (
    predicate: (msg: Record<string, unknown>) => boolean,
    timeoutMs = 2_000,
  ): Promise<Record<string, unknown>> => {
    const existing = notifications.find(predicate);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Timed out waiting for notification")),
        timeoutMs,
      );
      notifWaiters.push({
        predicate,
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
      });
    });
  };

  return { sendRequest, notifications, waitForNotification };
};

const extractEvents = (
  result: unknown,
): Array<Record<string, unknown>> => {
  if (!isRecord(result) || !Array.isArray(result.events)) return [];
  return result.events.filter(isRecord);
};

const extractTools = (
  result: unknown,
): Array<Record<string, unknown>> => {
  if (!isRecord(result) || !Array.isArray(result.tools)) return [];
  return result.tools.filter(isRecord);
};

const isToolError = (response: Record<string, unknown>) =>
  isRecord(response.result) && response.result.isError === true;

const firstTextContent = (response: Record<string, unknown>): string => {
  if (!isRecord(response.result) || !Array.isArray(response.result.content)) {
    return "";
  }
  const first = response.result.content[0];
  return isRecord(first) && typeof first.text === "string" ? first.text : "";
};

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
  const handle = serveStdio(createMcpServer, { transport: serverTransport });
  const harness = createJsonRpcHarness(clientTransport);
  await clientTransport.start();

  try {
    const initRes = await harness.sendRequest("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "test-client", version: "1.0.0" },
    });
    const rootDenoJson = JSON.parse(await Deno.readTextFile("../deno.json"));
    const serverJson = JSON.parse(await Deno.readTextFile("./server.json"));
    const serverInfo = isRecord(initRes.result) &&
        isRecord(initRes.result.serverInfo)
      ? initRes.result.serverInfo
      : undefined;
    assertEquals(serverInfo?.version, rootDenoJson.version);
    assertEquals(serverJson.version, rootDenoJson.version);
    assertEquals(serverJson.packages[0]?.version, rootDenoJson.version);
    const capabilities = isRecord(initRes.result) &&
        isRecord(initRes.result.capabilities)
      ? initRes.result.capabilities
      : undefined;
    const toolsCap = capabilities && isRecord(capabilities.tools)
      ? capabilities.tools
      : undefined;
    assertEquals(toolsCap?.listChanged, true);

    const listRes = await harness.sendRequest("tools/list");
    const tools = extractTools(listRes.result);
    assertEquals(
      tools.map((t) => t.name),
      [
        "aliceandbot_setup",
        "aliceandbot_create_room",
        "aliceandbot_join_room",
        "aliceandbot_read",
        "aliceandbot_reply",
      ],
    );
    const setupTool = tools.find((t) => t.name === "aliceandbot_setup");
    const setupDesc = typeof setupTool?.description === "string"
      ? setupTool.description
      : "";
    assertEquals(setupDesc.includes("1-person"), true);
    assertEquals(setupDesc.includes("pins a single phone"), true);
    assertEquals(setupDesc.includes("aliceandbot_create_room"), true);

    const createRoomTool = tools.find((t) =>
      t.name === "aliceandbot_create_room"
    );
    const createRoomDesc = typeof createRoomTool?.description === "string"
      ? createRoomTool.description
      : "";
    assertEquals(
      createRoomDesc.toLowerCase().includes("multi-person") &&
        createRoomDesc.toLowerCase().includes("multi-agent"),
      true,
    );

    const invalidRoomExpiryZero = await harness.sendRequest("tools/call", {
      name: "aliceandbot_create_room",
      arguments: { title: "Bad Expiry", expiresInHours: 0 },
    });
    assertEquals(isToolError(invalidRoomExpiryZero), true);

    const invalidRoomExpiryTooLarge = await harness.sendRequest("tools/call", {
      name: "aliceandbot_create_room",
      arguments: { title: "Bad Expiry", expiresInHours: 24 * 366 },
    });
    assertEquals(isToolError(invalidRoomExpiryTooLarge), true);

    const readBeforeSetup = await harness.sendRequest("tools/call", {
      name: "aliceandbot_read",
      arguments: {},
    });
    assertEquals(isToolError(readBeforeSetup), true);

    const invalidJoin = await harness.sendRequest("tools/call", {
      name: "aliceandbot_join_room",
      arguments: { invite: "https://aliceandbot.com/chat" },
    });
    assertEquals(isToolError(invalidJoin), true);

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
    const expiredJoin = await harness.sendRequest("tools/call", {
      name: "aliceandbot_join_room",
      arguments: { invite: expiredLink, name: "Codex" },
    });
    assertEquals(isToolError(expiredJoin), true);

    const invalidReply = await harness.sendRequest("tools/call", {
      name: "aliceandbot_reply",
      arguments: { conversation: "", text: "" },
    });
    assertEquals(isToolError(invalidReply), true);

    const unknownTool = await harness.sendRequest("tools/call", {
      name: "aliceandbot_nonexistent",
      arguments: {},
    });
    assertEquals(
      isToolError(unknownTool) || isRecord(unknownTool.error),
      true,
    );

    const validPrompt = await harness.sendRequest("prompts/get", {
      name: "aliceandbot",
    });
    const promptMessages = isRecord(validPrompt.result) &&
        Array.isArray(validPrompt.result.messages)
      ? validPrompt.result.messages.filter(isRecord)
      : [];
    assertEquals(promptMessages.length, 1);
    const promptText = isRecord(promptMessages[0]?.content) &&
        typeof promptMessages[0].content.text === "string"
      ? promptMessages[0].content.text
      : "";
    assertEquals(
      promptText.indexOf("aliceandbot_create_room") > 0 &&
        promptText.indexOf("aliceandbot_setup") >
          promptText.indexOf("aliceandbot_create_room"),
      true,
    );

    const unknownPrompt = await harness.sendRequest("prompts/get", {
      name: "unknown_prompt",
    });
    assertEquals(isRecord(unknownPrompt.error), true);
  } finally {
    await Promise.all([clientTransport.close(), handle.close()]);
    if (prevConfigDir === undefined) {
      Deno.env.delete("ALICEANDBOT_MCP_CONFIG_DIR");
    } else {
      Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", prevConfigDir);
    }
    await Deno.remove(tempDir, { recursive: true });
  }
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

Deno.test("MCP Events: modern 2026-07-28 server/discover and events/list advertise message.received", async () => {
  const [clientTransport, serverTransport] = InMemoryTransport
    .createLinkedPair();
  const handle = serveStdio(createMcpServer, { transport: serverTransport });
  const harness = createJsonRpcHarness(clientTransport);
  await clientTransport.start();

  try {
    const discoverRes = await harness.sendRequest("server/discover", {
      _meta: modernMeta,
    });
    const capabilities = isRecord(discoverRes.result) &&
        isRecord(discoverRes.result.capabilities)
      ? discoverRes.result.capabilities
      : undefined;
    const extensions = capabilities && isRecord(capabilities.extensions)
      ? capabilities.extensions
      : undefined;
    assertEquals(
      Boolean(extensions && "io.modelcontextprotocol/events" in extensions),
      true,
    );

    const listRes = await harness.sendRequest("events/list", {
      _meta: modernMeta,
    });
    const event = extractEvents(listRes.result).find((e) =>
      e.name === "message.received"
    );
    assertEquals(Boolean(event), true);
    assertEquals(event?.delivery, ["poll", "push"]);
    assertEquals(
      isRecord(event?.inputSchema)
        ? event.inputSchema.additionalProperties
        : undefined,
      false,
    );
    assertEquals(
      isRecord(event?.payloadSchema) ? event.payloadSchema.required : undefined,
      ["conversationId", "text", "messageType", "formatted"],
    );
  } finally {
    await Promise.all([clientTransport.close(), handle.close()]);
  }
});

Deno.test("MCP Events: events/poll filters message.received by conversationId and case-insensitive senderName", async () => {
  const [clientTransport, serverTransport] = InMemoryTransport
    .createLinkedPair();
  const handle = serveStdio(createMcpServer, { transport: serverTransport });
  const harness = createJsonRpcHarness(clientTransport);
  await clientTransport.start();

  try {
    const startAll = await harness.sendRequest("events/poll", {
      name: "message.received",
      arguments: {},
      _meta: modernMeta,
    });
    const startFiltered = await harness.sendRequest("events/poll", {
      name: "message.received",
      arguments: { conversationId: "room-alpha", senderName: "alex" },
      _meta: modernMeta,
    });
    const cursorAll = isRecord(startAll.result) &&
        typeof startAll.result.cursor === "string"
      ? startAll.result.cursor
      : null;
    const cursorFiltered = isRecord(startFiltered.result) &&
        typeof startFiltered.result.cursor === "string"
      ? startFiltered.result.cursor
      : null;

    await publishIncomingMessages([
      {
        conversationId: "room-alpha",
        senderName: "Alex",
        roomTitle: "Design",
        text: "Matching message",
        type: "text",
      },
      {
        conversationId: "room-alpha",
        senderName: "Jordan",
        roomTitle: "Design",
        text: "Wrong sender",
        type: "text",
      },
      {
        conversationId: "room-beta",
        senderName: "Alex",
        text: "Wrong room",
        type: "text",
      },
    ]);

    const polledAll = await harness.sendRequest("events/poll", {
      name: "message.received",
      arguments: {},
      cursor: cursorAll,
      _meta: modernMeta,
    });
    const allEvents = extractEvents(polledAll.result);
    assertEquals(allEvents.length, 3);

    const polledFiltered = await harness.sendRequest("events/poll", {
      name: "message.received",
      arguments: { conversationId: "room-alpha", senderName: "alex" },
      cursor: cursorFiltered,
      _meta: modernMeta,
    });
    const filteredEvents = extractEvents(polledFiltered.result);
    assertEquals(filteredEvents.length, 1);
    const data = isRecord(filteredEvents[0].data)
      ? filteredEvents[0].data
      : undefined;
    assertEquals(data, {
      conversationId: "room-alpha",
      senderName: "Alex",
      roomTitle: "Design",
      text: "Matching message",
      messageType: "text",
      formatted: "[room-alpha (Design) | Alex]: Matching message",
    });
  } finally {
    await Promise.all([clientTransport.close(), handle.close()]);
  }
});

Deno.test("MCP Events: legacy 2025-era client still receives tools/list_changed and reads via aliceandbot_read", async () => {
  const tempDir = await Deno.makeTempDir({ prefix: "alice-mcp-legacy-test-" });
  const prevConfigDir = Deno.env.get("ALICEANDBOT_MCP_CONFIG_DIR");
  const prevFetch = globalThis.fetch;
  Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", tempDir);

  const kp = await generateKeyPair("sign");
  const syntheticCreds = {
    publicSignKey: kp.publicKey,
    privateSignKey: kp.privateKey,
    publicEncryptKey: "synthetic-pub-enc",
    privateEncryptKey: "synthetic-priv-enc",
    name: "Legacy Test Agent",
    kind: "agent",
  };
  await Deno.writeTextFile(
    path.join(tempDir, "credentials.json"),
    JSON.stringify(syntheticCreds),
  );
  await Deno.writeTextFile(
    path.join(tempDir, "state.json"),
    JSON.stringify({
      relayToken: "test-relay-token",
      pairingCode: generatePairingCode(),
      authorizedRoomIds: ["dm-legacy"],
    }),
  );
  globalThis.fetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ messages: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

  const [clientTransport, serverTransport] = InMemoryTransport
    .createLinkedPair();
  const handle = serveStdio(createMcpServer, { transport: serverTransport });
  const harness = createJsonRpcHarness(clientTransport);
  await clientTransport.start();

  try {
    const initRes = await harness.sendRequest("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "legacy-client", version: "1.0.0" },
    });
    const extensions = isRecord(initRes.result) &&
        isRecord(initRes.result.capabilities) &&
        isRecord(initRes.result.capabilities.extensions)
      ? initRes.result.capabilities.extensions
      : undefined;
    assertEquals(extensions, undefined);

    // Drain any queued messages left by earlier unit tests before asserting.
    await harness.sendRequest("tools/call", {
      name: "aliceandbot_read",
      arguments: {},
    });

    const listChangedPromise = harness.waitForNotification(
      (msg) => msg.method === "notifications/tools/list_changed",
    );
    await publishIncomingMessages([
      {
        conversationId: "dm-legacy",
        senderName: "Casey",
        text: "Hello legacy client",
        type: "text",
      },
    ]);
    await listChangedPromise;

    const listAfter = await harness.sendRequest("tools/list");
    const readTool = extractTools(listAfter.result).find((t) =>
      t.name === "aliceandbot_read"
    );
    assertEquals(
      typeof readTool?.description === "string" &&
        readTool.description.includes("[1] new message waiting"),
      true,
    );

    const readCall = await harness.sendRequest("tools/call", {
      name: "aliceandbot_read",
      arguments: {},
    });
    const text = firstTextContent(readCall);
    assertEquals(text, "[dm-legacy | Casey]: Hello legacy client");
  } finally {
    globalThis.fetch = prevFetch;
    await Promise.all([clientTransport.close(), handle.close()]);
    if (prevConfigDir === undefined) {
      Deno.env.delete("ALICEANDBOT_MCP_CONFIG_DIR");
    } else {
      Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", prevConfigDir);
    }
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("MCP Events: events/stream pushes matching message.received notifications", async () => {
  const [clientTransport, serverTransport] = InMemoryTransport
    .createLinkedPair();
  const handle = serveStdio(createMcpServer, { transport: serverTransport });
  const harness = createJsonRpcHarness(clientTransport);
  await clientTransport.start();

  try {
    const activeNotif = harness.waitForNotification(
      (msg) => msg.method === "notifications/events/active",
    );
    const streamReq = harness.sendRequest("events/stream", {
      name: "message.received",
      arguments: { conversationId: "room-stream", senderName: "sam" },
      _meta: modernMeta,
    });
    await activeNotif;

    const eventNotifPromise = harness.waitForNotification(
      (msg) => msg.method === "notifications/events/event",
    );
    await publishIncomingMessages([
      {
        conversationId: "room-other",
        senderName: "Sam",
        text: "Should be filtered out",
        type: "text",
      },
      {
        conversationId: "room-stream",
        senderName: "Sam",
        text: "Hello stream",
        type: "text",
      },
    ]);
    const eventNotif = await eventNotifPromise;
    const params = isRecord(eventNotif.params) ? eventNotif.params : undefined;
    const data = params && isRecord(params.data) ? params.data : undefined;
    assertEquals(params?.name, "message.received");
    assertEquals(data, {
      conversationId: "room-stream",
      senderName: "Sam",
      text: "Hello stream",
      messageType: "text",
      formatted: "[room-stream | Sam]: Hello stream",
    });
    void streamReq;
  } finally {
    await Promise.all([clientTransport.close(), handle.close()]);
  }
});

const isEncryptedConversationKey = (
  value: unknown,
): value is EncryptedConversationKey => typeof value === "string";

const jsonResponse = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );

const extractToolContent = (
  response: Record<string, unknown>,
): Array<Record<string, unknown>> =>
  isRecord(response.result) && Array.isArray(response.result.content)
    ? response.result.content.filter(isRecord)
    : [];

Deno.test("MCP aliceandbot_setup persists and reuses a deterministic MCP_ topic across repeated calls", async () => {
  const tempDir = await Deno.makeTempDir({ prefix: "alice-mcp-setup-test-" });
  const prevConfigDir = Deno.env.get("ALICEANDBOT_MCP_CONFIG_DIR");
  const prevAgentName = Deno.env.get("ALICEANDBOT_MCP_AGENT_NAME");
  const prevFetch = globalThis.fetch;
  Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", tempDir);
  Deno.env.delete("ALICEANDBOT_MCP_AGENT_NAME");

  globalThis.fetch = (input, init) => {
    const url = typeof input === "string"
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;
    if (url.includes("/relay/poll/")) return jsonResponse({ messages: [] });
    const reqBody = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const endpoint = reqBody.endpoint;
    if (endpoint === "createAnonymousIdentity") return jsonResponse({});
    if (endpoint === "issueNonce") return jsonResponse({ nonce: "nonce-1" });
    if (endpoint === "setWebhook") return jsonResponse({ success: true });
    return Promise.reject(
      new Error(`Unexpected mocked fetch: ${url} (${String(endpoint)})`),
    );
  };

  const [clientTransport, serverTransport] = InMemoryTransport
    .createLinkedPair();
  const handle = serveStdio(createMcpServer, { transport: serverTransport });
  const harness = createJsonRpcHarness(clientTransport);
  await clientTransport.start();

  try {
    await harness.sendRequest("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "setup-test-client", version: "1.0.0" },
    });

    const first = await harness.sendRequest("tools/call", {
      name: "aliceandbot_setup",
      arguments: {},
    });
    const second = await harness.sendRequest("tools/call", {
      name: "aliceandbot_setup",
      arguments: {},
    });
    assertEquals(isToolError(first), false);
    assertEquals(isToolError(second), false);

    const firstContent = extractToolContent(first);
    const secondContent = extractToolContent(second);
    assertEquals(firstContent.length, 2);
    assertEquals(firstContent[0]?.type, "image");
    assertEquals(firstContent[0]?.mimeType, "image/png");
    const firstText = typeof firstContent[1]?.text === "string"
      ? firstContent[1].text
      : "";
    const secondText = typeof secondContent[1]?.text === "string"
      ? secondContent[1].text
      : "";

    const firstLinkMatch = firstText.match(
      /Chat with this session: (https:\/\/\S+)/,
    );
    const secondLinkMatch = secondText.match(
      /Chat with this session: (https:\/\/\S+)/,
    );
    assertEquals(Boolean(firstLinkMatch?.[1]), true);
    assertEquals(firstLinkMatch?.[1], secondLinkMatch?.[1]);

    const parsedUrl = new URL(firstLinkMatch![1]);
    const expectedTopic = `MCP_${path.basename(Deno.cwd()) || "session"}`;
    assertEquals(parsedUrl.searchParams.get("topic"), expectedTopic);

    const savedState = JSON.parse(
      await Deno.readTextFile(path.join(tempDir, "state.json")),
    );
    assertEquals(savedState.setupTopic, expectedTopic);

    // Pin a 1:1 DM owner and verify resetTopic preserves authorizedPublicSignKey.
    await Deno.writeTextFile(
      path.join(tempDir, "state.json"),
      JSON.stringify({ ...savedState, authorizedPublicSignKey: "pk-owner" }),
    );
    const resetRes = await harness.sendRequest("tools/call", {
      name: "aliceandbot_setup",
      arguments: { resetTopic: true },
    });
    assertEquals(isToolError(resetRes), false);
    const resetContent = extractToolContent(resetRes);
    const resetText = typeof resetContent[1]?.text === "string"
      ? resetContent[1].text
      : "";
    const resetLinkMatch = resetText.match(
      /Chat with this session: (https:\/\/\S+)/,
    );
    const resetUrl = new URL(resetLinkMatch![1]);
    const resetTopic = resetUrl.searchParams.get("topic") ?? "";
    assertEquals(resetTopic.startsWith("MCP_"), true);
    assertNotEquals(resetTopic, expectedTopic);
    assertEquals(resetText.includes("Device status: Paired"), true);

    const stateAfterReset = JSON.parse(
      await Deno.readTextFile(path.join(tempDir, "state.json")),
    );
    assertEquals(stateAfterReset.authorizedPublicSignKey, "pk-owner");
    assertEquals(stateAfterReset.setupTopic, resetTopic);
  } finally {
    globalThis.fetch = prevFetch;
    await Promise.all([clientTransport.close(), handle.close()]);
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
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("MCP aliceandbot_create_room wraps key, authorizes room without weakening 1:1 DM pinning, and returns QR + #join invite", async () => {
  const tempDir = await Deno.makeTempDir({
    prefix: "alice-mcp-create-room-test-",
  });
  const prevConfigDir = Deno.env.get("ALICEANDBOT_MCP_CONFIG_DIR");
  const prevAgentName = Deno.env.get("ALICEANDBOT_MCP_AGENT_NAME");
  const prevFetch = globalThis.fetch;
  Deno.env.set("ALICEANDBOT_MCP_CONFIG_DIR", tempDir);
  Deno.env.delete("ALICEANDBOT_MCP_AGENT_NAME");

  const capturedCreatePayloads: Array<Record<string, unknown>> = [];

  globalThis.fetch = (input, init) => {
    const url = typeof input === "string"
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;
    if (url.includes("/relay/poll/")) return jsonResponse({ messages: [] });
    const reqBody = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const endpoint = reqBody.endpoint;
    if (endpoint === "createAnonymousIdentity") return jsonResponse({});
    if (endpoint === "issueNonce") return jsonResponse({ nonce: "nonce-room" });
    if (endpoint === "setWebhook") return jsonResponse({ success: true });
    if (endpoint === "createConversation") {
      capturedCreatePayloads.push(reqBody.payload);
      return jsonResponse({ conversationId: "room-created-1" });
    }
    return Promise.reject(
      new Error(`Unexpected mocked fetch: ${url} (${String(endpoint)})`),
    );
  };

  const [clientTransport, serverTransport] = InMemoryTransport
    .createLinkedPair();
  const handle = serveStdio(createMcpServer, { transport: serverTransport });
  const harness = createJsonRpcHarness(clientTransport);
  await clientTransport.start();

  try {
    await harness.sendRequest("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "create-room-test-client", version: "1.0.0" },
    });

    const beforeCreate = Date.now();
    const res = await harness.sendRequest("tools/call", {
      name: "aliceandbot_create_room",
      arguments: {
        title: "Release War Room",
        name: "Codex",
        expiresInHours: 24,
      },
    });
    assertEquals(isToolError(res), false);

    const content = extractToolContent(res);
    assertEquals(content.length, 2);
    assertEquals(content[0]?.type, "image");
    assertEquals(content[0]?.mimeType, "image/png");
    assertEquals(
      typeof content[0]?.data === "string" &&
        content[0].data.startsWith("iVBORw0KGgo"),
      true,
    );

    const text = typeof content[1]?.text === "string" ? content[1].text : "";
    assertEquals(text.includes("Room ID: room-created-1"), true);
    assertEquals(text.includes("aliceandbot_join_room"), true);

    const inviteMatch = text.match(/Invite link: (https:\/\/\S+)/);
    assertEquals(Boolean(inviteMatch?.[1]), true);
    const inviteUrl = inviteMatch![1];

    // Room key MUST stay strictly in the URL fragment, never in query params.
    const parsedUrl = new URL(inviteUrl);
    assertEquals(parsedUrl.search, "");
    assertEquals(parsedUrl.hash.startsWith("#join="), true);

    const parsedInvite = parseRoomInvite(inviteUrl);
    assertEquals(Boolean(parsedInvite), true);
    assertEquals(parsedInvite?.conversationId, "room-created-1");
    assertEquals(parsedInvite?.title, "Release War Room");
    const expectedExpiryMs = 24 * 60 * 60 * 1000;
    assertEquals(
      parsedInvite!.expiresAt >= beforeCreate + expectedExpiryMs - 5_000 &&
        parsedInvite!.expiresAt <= Date.now() + expectedExpiryMs + 5_000,
      true,
    );

    const profileDir = path.join(tempDir, "agents", "codex");
    const credentials: Credentials = JSON.parse(
      await Deno.readTextFile(path.join(profileDir, "credentials.json")),
    );
    const savedState = JSON.parse(
      await Deno.readTextFile(path.join(profileDir, "state.json")),
    );

    assertEquals(parsedInvite?.inviterPublicSignKey, credentials.publicSignKey);
    assertEquals(
      await verify(
        parsedInvite!.inviteSignature,
        credentials.publicSignKey,
        roomInviteSigningString(
          parsedInvite!.conversationId,
          parsedInvite!.expiresAt,
        ),
      ),
      true,
    );

    assertEquals(capturedCreatePayloads.length, 1);
    const signedReq = capturedCreatePayloads[0];
    const innerPayload = isRecord(signedReq.payload) ? signedReq.payload : {};
    assertEquals(innerPayload.title, "Release War Room");
    const keyMap = isRecord(innerPayload.publicSignKeyToEncryptedSymmetricKey)
      ? innerPayload.publicSignKeyToEncryptedSymmetricKey
      : {};
    assertEquals(Object.keys(keyMap), [credentials.publicSignKey]);
    const wrappedKey = keyMap[credentials.publicSignKey];
    assertEquals(isEncryptedConversationKey(wrappedKey), true);
    if (!isEncryptedConversationKey(wrappedKey)) {
      throw new Error("Expected wrapped conversation key string");
    }
    const unwrappedKey = await unwrapConversationKey(
      credentials,
      wrappedKey,
    );
    assertEquals(unwrappedKey, parsedInvite!.conversationKey);

    assertEquals(savedState.authorizedRoomIds, ["room-created-1"]);
    assertEquals(savedState.authorizedPublicSignKey, undefined);

    // Multi-sender authorization works in the created room without weakening 1:1 DM pairing.
    assertEquals(
      evaluateSenderAuthorization({
        senderPublicSignKey: "pk-alice",
        botPublicSignKey: credentials.publicSignKey,
        messageText: "Ready to ship?",
        pairingCode: savedState.pairingCode,
        authorizedPublicSignKey: "pk-owner",
        conversationId: "room-created-1",
        authorizedRoomIds: savedState.authorizedRoomIds,
      }),
      { status: "authorized" },
    );
    assertEquals(
      evaluateSenderAuthorization({
        senderPublicSignKey: "pk-bob",
        botPublicSignKey: credentials.publicSignKey,
        messageText: "All checks green.",
        pairingCode: savedState.pairingCode,
        authorizedPublicSignKey: "pk-owner",
        conversationId: "room-created-1",
        authorizedRoomIds: savedState.authorizedRoomIds,
      }),
      { status: "authorized" },
    );
    assertEquals(
      evaluateSenderAuthorization({
        senderPublicSignKey: "pk-stranger",
        botPublicSignKey: credentials.publicSignKey,
        messageText: "Sneaky DM",
        pairingCode: savedState.pairingCode,
        authorizedPublicSignKey: "pk-owner",
        conversationId: "dm-outside-1",
        authorizedRoomIds: savedState.authorizedRoomIds,
      }),
      { status: "rejected", reason: "wrong-sender" },
    );
  } finally {
    globalThis.fetch = prevFetch;
    await Promise.all([clientTransport.close(), handle.close()]);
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
    await Deno.remove(tempDir, { recursive: true });
  }
});
