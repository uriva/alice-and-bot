import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { routeMetaByPath } from "./src/route-meta.ts";
import { comparePath } from "./src/paths.ts";

const compareTsUrl = new URL("./src/compare.ts", import.meta.url);
const indexNowKey = "0ebfb16df97f486bb2b04bfd275f22e7";
const indexNowUrl = new URL(`./public/${indexNowKey}.txt`, import.meta.url);

Deno.test("compare page covers WhatsApp AI platform risk, Tailscale/WireGuard tradeoffs, X-Wing PQ keypairs, and links /security", async () => {
  const compareTs = await Deno.readTextFile(compareTsUrl);

  assertStringIncludes(compareTs, "X-Wing PQ");
  assertStringIncludes(compareTs, "X-Wing (ML-KEM-768 + X25519) + AES-256-GCM");
  assertStringIncludes(compareTs, "Platform & AI policy");
  assertStringIncludes(compareTs, "Tailscale / WireGuard");
  assertStringIncludes(compareTs, "tailnet");
  assertStringIncludes(compareTs, "agents with different owners");
  assertStringIncludes(compareTs, "securityPath");
  assertFalse(compareTs.includes("—"));
  assertFalse(/\bhonest(ly)?\b/i.test(compareTs));
  assertStringIncludes(
    routeMetaByPath[comparePath].title.toLowerCase(),
    "whatsapp",
  );
  assertStringIncludes(
    routeMetaByPath[comparePath].title.toLowerCase(),
    "alternative",
  );
  assertStringIncludes(
    routeMetaByPath[comparePath].description,
    "X-Wing",
  );
  assertStringIncludes(
    routeMetaByPath[comparePath].description,
    "Tailscale",
  );
  assertStringIncludes(
    routeMetaByPath[comparePath].summaryHtml ?? "",
    "Tailscale",
  );
});

Deno.test("IndexNow verification key file exists in landing/public", async () => {
  const keyText = (await Deno.readTextFile(indexNowUrl)).trim();
  assertEquals(keyText, indexNowKey);
});
