import { assertEquals, assertStringIncludes } from "@std/assert";

const pathsUrl = new URL("./src/paths.ts", import.meta.url);
const routeMetaUrl = new URL("./src/route-meta.ts", import.meta.url);
const mainUrl = new URL("./src/main.ts", import.meta.url);
const securityTsUrl = new URL("./src/security.ts", import.meta.url);
const securityMdUrl = new URL("./src/security.md", import.meta.url);
const footerUrl = new URL("./src/footer.ts", import.meta.url);
const landingUrl = new URL("./src/landing.ts", import.meta.url);
const sitemapUrl = new URL("./public/sitemap.xml", import.meta.url);
const llmsUrl = new URL("./public/llms.txt", import.meta.url);

Deno.test("security route is wired across router, route meta, footers, sitemap, and llms.txt", async () => {
  const [
    pathsTs,
    routeMetaTs,
    mainTs,
    footerTs,
    landingTs,
    sitemapXml,
    llmsTxt,
  ] = await Promise.all([
    Deno.readTextFile(pathsUrl),
    Deno.readTextFile(routeMetaUrl),
    Deno.readTextFile(mainUrl),
    Deno.readTextFile(footerUrl),
    Deno.readTextFile(landingUrl),
    Deno.readTextFile(sitemapUrl),
    Deno.readTextFile(llmsUrl),
  ]);

  assertStringIncludes(pathsTs, 'export const securityPath = "/security"');
  assertStringIncludes(routeMetaTs, "[securityPath]");
  assertStringIncludes(mainTs, "securityPath");
  assertStringIncludes(mainTs, "./security.ts");
  assertStringIncludes(footerTs, "securityPath");
  assertStringIncludes(landingTs, "securityPath");
  assertStringIncludes(sitemapXml, "https://aliceandbot.com/security");
  assertStringIncludes(llmsTxt, "https://aliceandbot.com/security");
  assertStringIncludes(llmsTxt, "X-Wing");
});

Deno.test("security page documents exact X-Wing post-quantum architecture and threat model", async () => {
  const [securityTs, securityMd] = await Promise.all([
    Deno.readTextFile(securityTsUrl),
    Deno.readTextFile(securityMdUrl),
  ]);

  assertStringIncludes(securityTs, "export const security =");
  assertStringIncludes(securityTs, "header()");
  assertStringIncludes(securityTs, "siteFooter()");
  assertStringIncludes(securityTs, "useClearViewportStyles()");

  const requiredFacts = [
    "X-Wing",
    "ML-KEM-768",
    "X25519",
    "AES-256-GCM",
    "pq1:",
    "RSA-OAEP",
    "Ed25519",
    "Double Ratchet",
    "protocol/src/pqCrypto.ts",
  ];
  assertEquals(
    requiredFacts.every((phrase) => securityMd.includes(phrase)),
    true,
  );
});
