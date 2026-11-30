import { assertEquals } from "@std/assert";
import {
  handleActiveConversationQuery,
  setActiveConversationGetter,
} from "./src/activeConversationBridge.ts";

const indexUrl = new URL("./index.html", import.meta.url);
const manifestUrl = new URL("./public/manifest.json", import.meta.url);
const swUrl = new URL("./public/sw.js", import.meta.url);
const badgeUrl = new URL("./public/badge-96.png", import.meta.url);
const maskable192Url = new URL(
  "./public/icon-maskable-192.png",
  import.meta.url,
);
const maskable512Url = new URL(
  "./public/icon-maskable-512.png",
  import.meta.url,
);
const landingTsUrl = new URL("./src/landing.ts", import.meta.url);

Deno.test("index.html links web app manifest and removes broken sideload APK links", async () => {
  const [indexHtml, manifestRaw, landingTs] = await Promise.all([
    Deno.readTextFile(indexUrl),
    Deno.readTextFile(manifestUrl),
    Deno.readTextFile(landingTsUrl),
  ]);
  const manifest = JSON.parse(manifestRaw);

  assertEquals(indexHtml.includes('rel="manifest"'), true);
  assertEquals(indexHtml.includes('href="/manifest.json"'), true);
  assertEquals(manifest.display, "standalone");
  assertEquals(manifest.start_url, "/chat");
  assertEquals(landingTs.includes("app-debug.apk"), false);
});

Deno.test("manifest separates any and maskable icons and ships monochrome notification badge", async () => {
  const [manifestRaw, swRaw, badgeBytes, mask192Bytes, mask512Bytes] =
    await Promise.all([
      Deno.readTextFile(manifestUrl),
      Deno.readTextFile(swUrl),
      Deno.readFile(badgeUrl),
      Deno.readFile(maskable192Url),
      Deno.readFile(maskable512Url),
    ]);
  const manifest = JSON.parse(manifestRaw);
  const purposes: string[] = manifest.icons.map((i: { purpose?: string }) =>
    i.purpose ?? ""
  );

  assertEquals(purposes.includes("any maskable"), false);
  assertEquals(purposes.includes("any"), true);
  assertEquals(purposes.includes("maskable"), true);
  assertEquals(badgeBytes.byteLength > 100, true);
  assertEquals(mask192Bytes.byteLength > 100, true);
  assertEquals(mask512Bytes.byteLength > 100, true);
  assertEquals(swRaw.includes("/badge-96.png"), true);
  assertEquals(swRaw.includes("dismiss"), true);
  assertEquals(swRaw.includes("alice:select-conversation"), true);
  assertEquals(swRaw.includes("alice:query-active-conversation"), true);
});

Deno.test("activeConversationBridge answers SW focus queries accurately across visible, hidden, and unmounted states", () => {
  const replies: unknown[] = [];
  const port = {
    postMessage: (msg: unknown) => {
      replies.push(msg);
    },
  };
  const makeEvent = () => ({
    data: { type: "alice:query-active-conversation" },
    ports: [port],
  });

  setActiveConversationGetter(() => "conv-open");
  handleActiveConversationQuery(makeEvent(), "visible");
  handleActiveConversationQuery(makeEvent(), "hidden");
  setActiveConversationGetter(null);
  handleActiveConversationQuery(makeEvent(), "visible");

  assertEquals(replies, [
    { conversationId: "conv-open" },
    { conversationId: null },
    { conversationId: null },
  ]);
});

Deno.test("PWA settings expose configurable notification and sound toggles backed by native mobile notifications", async () => {
  const [chatTs, swRaw] = await Promise.all([
    Deno.readTextFile(new URL("./src/chat.ts", import.meta.url)),
    Deno.readTextFile(swUrl),
  ]);

  assertEquals(chatTs.includes('testId: "toggle-push-notifications"'), true);
  assertEquals(chatTs.includes('testId: "toggle-notification-sound"'), true);
  assertEquals(chatTs.includes('testId: "toggle-notification-vibrate"'), true);
  assertEquals(chatTs.includes('testId: "toggle-notification-preview"'), true);
  assertEquals(
    chatTs.includes('data-testid="test-notification-button"'),
    true,
  );
  assertEquals(chatTs.includes('data-testid="toggle-mute-button"'), true);
  assertEquals(chatTs.includes("disablePush("), true);
  assertEquals(chatTs.includes("sendTestNotification("), true);
  assertEquals(chatTs.includes('.enableNotificationSound="${false}"'), true);
  assertEquals(swRaw.includes("notification_preferences"), true);
});

const readPngCornerRgb = async (
  url: URL,
): Promise<{ r: number; g: number; b: number; a: number }> => {
  const bytes = await Deno.readFile(url);
  // Decode top-left pixel from raw PNG (IHDR + IDAT via DecompressionStream)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let colorType = 0;
  const idatChunks: Uint8Array[] = [];
  while (offset < bytes.length) {
    const len = view.getUint32(offset);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const data = bytes.subarray(offset + 8, offset + 8 + len);
    if (type === "IHDR") colorType = data[9];
    if (type === "IDAT") idatChunks.push(data);
    offset += 12 + len;
  }
  const totalLen = idatChunks.reduce((acc, c) => acc + c.length, 0);
  const compressed = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of idatChunks) {
    compressed.set(c, pos);
    pos += c.length;
  }
  const ds = new DecompressionStream("deflate");
  const writer = ds.writable.getWriter();
  writer.write(compressed);
  writer.close();
  const raw = new Uint8Array(await new Response(ds.readable).arrayBuffer());
  // raw[0] is filter byte (0 = None for first scanline corner pixel)
  const r = raw[1];
  const g = raw[2];
  const b = raw[3];
  const a = colorType === 6 ? raw[4] : 255;
  return { r, g, b, a };
};

Deno.test("PWA splash icons blend seamlessly on dark splash background with no white box and branded boot splash exists", async () => {
  const [indexHtml, manifestRaw, chatTs, mask512, mask192, any512] =
    await Promise.all([
      Deno.readTextFile(indexUrl),
      Deno.readTextFile(manifestUrl),
      Deno.readTextFile(new URL("./src/chat.ts", import.meta.url)),
      readPngCornerRgb(maskable512Url),
      readPngCornerRgb(maskable192Url),
      readPngCornerRgb(new URL("./public/icon-512.png", import.meta.url)),
    ]);
  const manifest = JSON.parse(manifestRaw);

  // Maskable icons must match manifest background_color (#0c0c0b -> rgb(12,12,11)), never a white box
  assertEquals(mask512.r <= 20 && mask512.g <= 20 && mask512.b <= 20, true);
  assertEquals(mask192.r <= 20 && mask192.g <= 20 && mask192.b <= 20, true);
  // Transparent any-purpose icon must have alpha 0 at corner
  assertEquals(any512.a, 0);
  // Manifest icon URLs carry cache-busting query so installed WebAPKs refresh icons
  const splashIcons: { src: string; purpose?: string }[] = manifest.icons
    .filter((i: { purpose?: string }) =>
      i.purpose === "any" || i.purpose === "maskable"
    );
  assertEquals(
    splashIcons.every((i) => i.src.includes("?v=")),
    true,
  );
  // Instant branded boot splash in index.html and messenger
  assertEquals(indexHtml.includes('data-testid="app-splash"'), true);
  assertEquals(chatTs.includes('data-testid="app-splash"'), true);
});
