import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";

const mcpGuideMdUrl = new URL("./src/mcp-guide.md", import.meta.url);
const mcpGuideTsUrl = new URL("./src/mcp-guide.ts", import.meta.url);
const mcpReadmeUrl = new URL("../mcp/README.md", import.meta.url);

Deno.test("MCP guide and MCP README make multi-person rooms first-class before 1:1 pairing", async () => {
  const [guideMd, readmeMd] = await Promise.all([
    Deno.readTextFile(mcpGuideMdUrl),
    Deno.readTextFile(mcpReadmeUrl),
  ]);

  [guideMd, readmeMd].forEach((doc) => {
    const optionAIdx = doc.indexOf("Option A");
    const optionBIdx = doc.indexOf("Option B");
    assertEquals(optionAIdx > 0 && optionBIdx > optionAIdx, true);

    const createRoomIdx = doc.indexOf("aliceandbot_create_room", optionAIdx);
    const joinRoomIdx = doc.indexOf("aliceandbot_join_room", optionAIdx);
    const setupIdx = doc.indexOf("aliceandbot_setup", optionBIdx);
    assertEquals(
      createRoomIdx > optionAIdx && createRoomIdx < optionBIdx,
      true,
    );
    assertEquals(joinRoomIdx > optionAIdx && joinRoomIdx < optionBIdx, true);
    assertEquals(setupIdx > optionBIdx, true);

    assertStringIncludes(doc, "/chat?newRoom=1");
    assertStringIncludes(doc, "pins a single phone");
  });
});

Deno.test("MCP guide and MCP README include 3-row wake-support matrix and honest trust boundary", async () => {
  const [guideMd, readmeMd] = await Promise.all([
    Deno.readTextFile(mcpGuideMdUrl),
    Deno.readTextFile(mcpReadmeUrl),
  ]);

  [guideMd, readmeMd].forEach((doc) => {
    assertStringIncludes(doc, "io.modelcontextprotocol/events");
    assertStringIncludes(doc, "CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1");
    assertStringIncludes(doc, "aliceandbot_read");
    assertStringIncludes(doc, "listen()");
    assertStringIncludes(doc, "Ed25519");
    assertStringIncludes(doc, "/docs");

    assertStringIncludes(doc, "Prompt-Injection");
    assertStringIncludes(doc, "X-Wing");
    assertStringIncludes(doc, "ML-KEM-768 + X25519");
    assertStringIncludes(doc, "AES-256-GCM");
    assertStringIncludes(doc, "RSA-OAEP");
    assertStringIncludes(doc, "Double Ratchet");
    assertStringIncludes(doc, "metadata");
    assertStringIncludes(doc, "self-host");
  });
});

Deno.test("MCP guide page surfaces multi-person Option A and 1:1 Option B without Deno/JSR references", async () => {
  const [guideMd, guideTs, readmeMd] = await Promise.all([
    Deno.readTextFile(mcpGuideMdUrl),
    Deno.readTextFile(mcpGuideTsUrl),
    Deno.readTextFile(mcpReadmeUrl),
  ]);

  const forbiddenPattern = /\bdeno\b|jsr\.io|@alice-and-bot\/core/i;
  assertFalse(forbiddenPattern.test(guideMd));
  assertFalse(forbiddenPattern.test(guideTs));
  assertFalse(forbiddenPattern.test(readmeMd));

  assertStringIncludes(guideTs, "Option A");
  assertStringIncludes(guideTs, "Option B");
  assertStringIncludes(guideTs, `${"${chatPath}"}?newRoom=1`);
  assertStringIncludes(guideTs, "aliceandbot_create_room");
  assertStringIncludes(guideTs, "aliceandbot_setup");

  assertFalse(guideTs.includes("emerald-"));
  assertFalse(guideTs.includes("green-"));
  assertFalse(guideTs.includes("text-[#78736a]"));
  assertFalse(guideTs.includes("text-[#8c867c]"));
  assertFalse(guideTs.includes("#b06d3b"));
  assertFalse(guideTs.includes("text-[#71717a]"));
});
