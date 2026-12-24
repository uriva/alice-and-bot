import {
  assertEquals,
  assertFalse,
  assertMatch,
  assertStringIncludes,
} from "@std/assert";
import { filter } from "@uri/gamla";
import { retentionDays } from "../protocol/src/retention.ts";

const landingTsUrl = new URL("./src/landing.ts", import.meta.url);

const bannedPatterns = [
  "#78736a",
  "#8c867c",
  "#b06d3b",
  "#71717a",
  "emerald-",
  "green-",
  "#1ea952",
];

const extractPricingSection = (source: string): string => {
  const match = source.match(/const pricingSection =[\s\S]*?\n {2}`;$/m);
  return match?.[0] ?? "";
};

Deno.test("landing page includes transparent pricingSection between comparison and getStarted", async () => {
  const landingTs = await Deno.readTextFile(landingTsUrl);
  const pricingBlock = extractPricingSection(landingTs);

  assertEquals(retentionDays, 30);
  assertEquals(pricingBlock.length > 0, true);
  assertStringIncludes(pricingBlock, 'id="pricing"');
  assertStringIncludes(pricingBlock, "BUSINESS MODEL");
  assertStringIncludes(pricingBlock, "How we make money");
  assertStringIncludes(pricingBlock, "$0");
  assertStringIncludes(pricingBlock, "30-day");
  assertStringIncludes(
    pricingBlock,
    "older ciphertext is deleted automatically",
  );
  assertStringIncludes(pricingBlock, "$2");
  assertStringIncludes(pricingBlock, "50 GB");
  assertStringIncludes(pricingBlock, "$0.05/GB");
  assertStringIncludes(pricingBlock, "Subscribe");
  assertStringIncludes(pricingBlock, "mailto:support@aliceandbot.com");
  assertMatch(
    pricingBlock,
    />[^<]*support@aliceandbot\.com[^<]*</,
  );
  assertStringIncludes(pricingBlock, "Paid Inbox");

  const compareIdx = landingTs.indexOf("${comparisonSection()}");
  const pricingIdx = landingTs.indexOf("${pricingSection()}");
  const getStartedIdx = landingTs.indexOf("${getStartedSection()}");
  assertEquals(
    compareIdx > 0 && compareIdx < pricingIdx && pricingIdx < getStartedIdx,
    true,
  );
});

Deno.test("pricingSection and landing.ts follow copy, markup, and color invariants", async () => {
  const landingTs = await Deno.readTextFile(landingTsUrl);

  assertFalse(landingTs.includes("<pre"));
  assertFalse(landingTs.includes("<code"));
  assertFalse(landingTs.includes("—"));
  assertFalse(/\bhonest(ly)?\b/i.test(landingTs));
  assertFalse(/\bdeno\b|jsr\.io|@alice-and-bot\/core/i.test(landingTs));

  const foundBanned = filter((token: string) => landingTs.includes(token))(
    bannedPatterns,
  );
  assertEquals(foundBanned, []);
});
