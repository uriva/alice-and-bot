import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import {
  createMarketingAnalytics,
  filterPosthogEvent,
  maxQueuedAnalyticsEvents,
} from "./src/cta-tracking.ts";

Deno.test("createMarketingAnalytics queues early marketing events and flushes them in order on attach", () => {
  const pathState = { pathname: "/" };
  const analytics = createMarketingAnalytics(() => pathState.pathname);
  const delivered: Array<{
    eventName: string;
    properties?: Record<string, string>;
  }> = [];

  analytics.capture("cta_clicked", {
    cta: "cta_docs",
    source_path: "/",
    target_path: "/docs",
  });
  analytics.capture("cta_clicked", {
    cta: "blog_copy_llm_instructions",
    source_path: "/blog/cross-provider-agents",
    target_path: "/blog/cross-provider-agents",
  });

  assertEquals(delivered, []);

  analytics.attach((eventName, properties) => {
    delivered.push({ eventName, properties });
  });

  assertEquals(delivered, [
    {
      eventName: "cta_clicked",
      properties: {
        cta: "cta_docs",
        source_path: "/",
        target_path: "/docs",
      },
    },
    {
      eventName: "cta_clicked",
      properties: {
        cta: "blog_copy_llm_instructions",
        source_path: "/blog/cross-provider-agents",
        target_path: "/blog/cross-provider-agents",
      },
    },
  ]);

  analytics.capture("cta_clicked", {
    cta: "cta_mcp",
    source_path: "/docs",
    target_path: "/mcp",
  });
  assertEquals(delivered.length, 3);
  assertEquals(delivered[2].properties?.cta, "cta_mcp");
});

Deno.test("createMarketingAnalytics enforces bounded queue size before init", () => {
  const analytics = createMarketingAnalytics(() => "/docs");
  const delivered: string[] = [];

  Array.from({ length: maxQueuedAnalyticsEvents + 5 }, (_, index) => {
    analytics.capture("cta_clicked", { cta: `cta_${index}` });
  });

  analytics.attach((_eventName, properties) => {
    delivered.push(properties?.cta ?? "");
  });

  assertEquals(delivered.length, maxQueuedAnalyticsEvents);
  assertEquals(delivered[0], "cta_0");
  assertEquals(
    delivered[maxQueuedAnalyticsEvents - 1],
    `cta_${maxQueuedAnalyticsEvents - 1}`,
  );
});

Deno.test("createMarketingAnalytics never queues or captures on /chat, but flushes prior marketing-page clicks across / -> /chat race", () => {
  const pathState = { pathname: "/chat" };
  const analytics = createMarketingAnalytics(() => pathState.pathname);
  const delivered: Array<{
    eventName: string;
    properties?: Record<string, string>;
    originPath?: string;
  }> = [];

  analytics.capture("cta_clicked", { cta: "should_not_queue" });

  pathState.pathname = "/chat/room-123";
  analytics.capture("cta_clicked", { cta: "should_not_queue_subpath" });
  assertEquals(analytics.hasPending(), false);

  analytics.attach((eventName, properties, originPath) => {
    delivered.push({ eventName, properties, originPath });
  });
  assertEquals(delivered, []);

  // Fresh instance reproducing / -> /chat click before lazy posthog-js attach
  const racedPath = { pathname: "/" };
  const racedAnalytics = createMarketingAnalytics(() => racedPath.pathname);
  const racedDelivered: Array<{
    eventName: string;
    properties?: Record<string, string>;
    originPath?: string;
  }> = [];

  racedAnalytics.capture("cta_clicked", {
    cta: "cta_chat",
    source_path: "/",
    target_path: "/chat",
  });
  assertEquals(racedAnalytics.hasPending(), true);

  // Router pushes /chat before posthog-js finishes loading
  racedPath.pathname = "/chat";
  racedAnalytics.attach((eventName, properties, originPath) => {
    racedDelivered.push({ eventName, properties, originPath });
  });
  assertEquals(racedDelivered, [
    {
      eventName: "cta_clicked",
      properties: {
        cta: "cta_chat",
        source_path: "/",
        target_path: "/chat",
      },
      originPath: "/",
    },
  ]);
  assertEquals(racedAnalytics.hasPending(), false);

  // Subsequent events initiated on /chat remain strictly blocked
  racedAnalytics.capture("cta_clicked", { cta: "blocked_after_attach" });
  assertEquals(racedDelivered.length, 1);

  // Navigating back to a marketing page resumes normal capture
  racedPath.pathname = "/docs";
  racedAnalytics.capture("cta_clicked", {
    cta: "allowed_on_docs",
    source_path: "/docs",
    target_path: "/widget",
  });
  assertEquals(racedDelivered.length, 2);
  assertEquals(racedDelivered[1].properties?.cta, "allowed_on_docs");
});

Deno.test("filterPosthogEvent blocks all /chat pageviews and events while sanitizing flushed marketing CTAs", async () => {
  const origin = "https://aliceandbot.com";

  // Marketing page: normal events pass
  const homePageview = {
    event: "$pageview",
    properties: { $pathname: "/", $current_url: `${origin}/` },
  };
  assertEquals(filterPosthogEvent(homePageview, "/", origin), homePageview);

  // /chat: $pageview and $pageleave are ALWAYS blocked
  assertEquals(
    filterPosthogEvent(
      { event: "$pageview", properties: { $pathname: "/chat" } },
      "/chat",
      origin,
    ),
    null,
  );
  assertEquals(
    filterPosthogEvent(
      { event: "$pageleave", properties: { $pathname: "/chat" } },
      "/chat",
      origin,
    ),
    null,
  );
  // /chat: arbitrary events or events with /chat source_path are blocked
  assertEquals(
    filterPosthogEvent(
      {
        event: "cta_clicked",
        properties: { cta: "cta_widget", source_path: "/chat" },
      },
      "/chat",
      origin,
    ),
    null,
  );
  assertEquals(
    filterPosthogEvent(
      { event: "some_error", properties: {} },
      "/chat",
      origin,
    ),
    null,
  );

  // Flushed marketing CTA (originated on "/") while location is now "/chat#join=secret":
  // allowed, and $pathname / $current_url are scrubbed to the marketing source_path!
  const flushed = filterPosthogEvent(
    {
      event: "cta_clicked",
      properties: {
        cta: "cta_chat",
        source_path: "/",
        target_path: "/chat",
        $pathname: "/chat",
        $current_url: `${origin}/chat#join=secret-room-key`,
      },
    },
    "/chat",
    origin,
  );
  assertEquals(flushed?.event, "cta_clicked");
  assertEquals(flushed?.properties?.$pathname, "/");
  assertEquals(flushed?.properties?.$current_url, `${origin}/`);
  assertFalse(JSON.stringify(flushed).includes("secret-room-key"));

  const mainTs = await Deno.readTextFile(
    new URL("./src/main.ts", import.meta.url),
  );
  assertStringIncludes(mainTs, "filterPosthogEvent");
  assertStringIncludes(mainTs, "analytics.hasPending()");
});

Deno.test("/chat exposes untracked builder discovery links to /widget and /docs with zero analytics hooks", async () => {
  const chatTs = await Deno.readTextFile(
    new URL("./src/chat.ts", import.meta.url),
  );
  assertStringIncludes(chatTs, 'data-testid="empty-chats-builder-links"');
  assertStringIncludes(chatTs, 'data-testid="settings-builder-card"');
  assertStringIncludes(chatTs, 'href="${widgetPath}"');
  assertStringIncludes(chatTs, 'href="${docsPath}"');
  assertStringIncludes(chatTs, 'href="${mcpGuidePath}"');
  assertFalse(/posthog|data-track-cta|captureMarketingEvent/i.test(chatTs));
});
