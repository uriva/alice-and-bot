import { expect, test } from "@playwright/test";
import { generateTestData, type TestData } from "./mocks/test-data.ts";
import {
  pollSentMessages,
  setupChatMocks,
  tid,
  waitForChat,
} from "./helpers.ts";

const problematicMobileMessage = String
  .raw`Here is the TypeScript script I ran. It fetches data directly from a public screener page, parses the HTML table, and filters the results to ensure they match exact market cap and P/E criteria:

<br><br>
<code>
import * as cheerio from "npm:cheerio";&lt;br&gt;
&lt;br&gt;
async function getFinviz() {&lt;br&gt;
&nbsp;&nbsp;// URL includes filters: EPS growth past 5y &gt; 10%, P/E &gt; 8, P/E &lt; 15&lt;br&gt;
&nbsp;&nbsp;const url = "https://example.invalid/screener?f=eps5y_o10,pe_o8,pe_u15";&lt;br&gt;
&nbsp;&nbsp;&lt;br&gt;
&nbsp;&nbsp;const res = await fetch(url, {&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;headers: {&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"User-Agent": "REDACTED_TEST_USER_AGENT"&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;}&lt;br&gt;
&nbsp;&nbsp;});&lt;br&gt;
&lt;br&gt;
&nbsp;&nbsp;const text = await res.text();&lt;br&gt;
&nbsp;&nbsp;const $ = cheerio.load(text);&lt;br&gt;
&nbsp;&nbsp;&lt;br&gt;
&nbsp;&nbsp;let found = [];&lt;br&gt;
&lt;br&gt;
&nbsp;&nbsp;// Parse the screener table&lt;br&gt;
&nbsp;&nbsp;$("table.styled-table-new tr").each((i, el) =&gt; {&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;const row = $(el);&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;const cells = [];&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;row.find("td").each((j, td) =&gt; {&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;cells.push($(td).text().trim());&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;});&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;// Skip header rows and empty rows&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;if (cells.length &gt; 5 &amp;&amp; cells[1] &amp;&amp; cells[1] !== 'Ticker') {&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;const ticker = cells[1];&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;const company = cells[2];&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;const sector = cells[3];&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;const mcapStr = cells[6];&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;const peStr = cells[7];&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;const priceStr = cells[8];&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;// Convert market cap string (e.g. "4.08B") to a number for filtering&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;let mcap = 0;&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;if (mcapStr.endsWith("B")) mcap = parseFloat(mcapStr) * 1e9;&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;else if (mcapStr.endsWith("M")) mcap = parseFloat(mcapStr) * 1e6;&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;else mcap = parseFloat(mcapStr);&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;const pe = parseFloat(peStr);&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;// Ensure Market Cap is under 5B and P/E is between 8 and 15&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;if (mcap &lt; 5e9 &amp;&amp; pe &gt;= 8 &amp;&amp; pe &lt;= 15) {&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;found.push({&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;ticker, company, sector, marketCap: mcapStr, pe: peStr, price: priceStr&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;});&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;}&lt;br&gt;
&nbsp;&nbsp;&nbsp;&nbsp;}&lt;br&gt;
&nbsp;&nbsp;});&lt;br&gt;
&nbsp;&nbsp;&lt;br&gt;
&nbsp;&nbsp;return JSON.stringify(found.slice(0, 10), null, 2);&lt;br&gt;
}&lt;br&gt;
&lt;br&gt;
await getFinviz();&lt;br&gt;
</code>
<br><br>
If you want, I can set this up to run daily and send you the results!`;

const longUnbrokenInlineCode = "x".repeat(2000);

const mobileOverflowPayload =
  `${problematicMobileMessage}<br><br><code>${longUnbrokenInlineCode}</code>`;

declare global {
  // deno-lint-ignore no-explicit-any
  var __TEST_CHAT__: any;
}

let data: TestData;

test.beforeAll(async () => {
  data = await generateTestData();
});

test.describe("Chat (full encryption pipeline)", () => {
  test("mobile: long code-like message does not overflow or clip bubble content", async ({ page }) => {
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    const payload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      mobileOverflowPayload,
    );
    const overflowMessage = {
      ...data.messages[0],
      id: crypto.randomUUID(),
      payload,
      text: mobileOverflowPayload,
      timestamp: Date.now(),
      senderPublicSignKey: data.bob.publicSignKey,
    };
    await page.setViewportSize({ width: 375, height: 667 });
    await setupChatMocks(page, data, {
      dataOverride: { messages: [...data.messages, overflowMessage] },
    });
    await page.goto("/");
    await waitForChat(page);
    const lastBubble = page.locator(".msg-bubble").last();
    await expect(lastBubble).toBeVisible({ timeout: 15_000 });
    const overflowStats = await lastBubble.evaluate((bubble) => {
      const descendants = [bubble, ...Array.from(bubble.querySelectorAll("*"))];
      const offenders = descendants.filter((el) => {
        const htmlEl = el as HTMLElement;
        return htmlEl.scrollWidth - htmlEl.clientWidth > 1;
      });
      return {
        hasOverflowingDescendants: offenders.length > 0,
        offenderCount: offenders.length,
      };
    });
    expect(overflowStats.hasOverflowingDescendants).toBe(false);
    const pageHasHorizontalOverflow = await page.evaluate(() =>
      document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(pageHasHorizontalOverflow).toBe(false);
  });

  test("mobile: touching a tall chat bubble does not displace it or bounce scroll to the bottom", async ({ page }) => {
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    const tallText = Array.from(
      { length: 60 },
      (_, i) =>
        `Paragraph ${
          i + 1
        }: Detailed mobile message content to create a very tall chat bubble.`,
    ).join("\n\n");
    const payload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      tallText,
    );
    const tallMessage = {
      ...data.messages[0],
      id: crypto.randomUUID(),
      payload,
      text: tallText,
      timestamp: Date.now(),
      senderPublicSignKey: data.bob.publicSignKey,
    };
    await page.setViewportSize({ width: 375, height: 667 });
    await setupChatMocks(page, data, {
      dataOverride: { messages: [...data.messages, tallMessage] },
    });
    await page.goto("/");
    await waitForChat(page);

    const list = page.locator(tid("message-list"));
    const tallBubble = page.locator(".msg-bubble").last();
    await expect(tallBubble).toBeVisible({ timeout: 15_000 });

    const maxScroll = await list.evaluate((el) =>
      el.scrollHeight - el.clientHeight
    );
    expect(maxScroll).toBeGreaterThan(800);

    // Scroll near the top of the tall bubble and touch it: geometry & scroll must stay steady.
    await list.evaluate((el) => {
      el.scrollTop = 100;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    const beforeTouch = await list.evaluate((el) => {
      const bubble = el.querySelectorAll(".msg-bubble");
      const last = bubble[bubble.length - 1] as HTMLElement;
      return {
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        bubbleTop: last.getBoundingClientRect().top,
      };
    });

    await tallBubble.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const touch = new Touch({
        identifier: 1,
        target: el,
        clientX: rect.left + 40,
        clientY: Math.max(rect.top + 40, 200),
      });
      el.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [touch],
          changedTouches: [touch],
        }),
      );
    });
    await page.waitForTimeout(350);

    const duringTouch = await list.evaluate((el) => {
      const bubble = el.querySelectorAll(".msg-bubble");
      const last = bubble[bubble.length - 1] as HTMLElement;
      return {
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        bubbleTop: last.getBoundingClientRect().top,
      };
    });

    expect(Math.abs(duringTouch.bubbleTop - beforeTouch.bubbleTop))
      .toBeLessThan(
        2,
      );
    expect(Math.abs(duringTouch.scrollTop - beforeTouch.scrollTop))
      .toBeLessThan(
        2,
      );

    // Also scroll up 80px from the bottom, trigger a ChatBox re-render while touching,
    // and confirm scroll does not bounce back to the bottom.
    const nearBottomOffset = maxScroll - 80;
    await list.evaluate((el, y) => {
      el.scrollTop = y;
      el.dispatchEvent(new Event("scroll"));
    }, nearBottomOffset);
    await page.waitForTimeout(50);
    await page.evaluate(() => {
      const box = document.querySelector("chat-box") as
        | { requestUpdate: () => void }
        | null;
      box?.requestUpdate();
    });
    await page.waitForTimeout(100);
    const afterUpdateScroll = await list.evaluate((el) => el.scrollTop);
    expect(Math.abs(afterUpdateScroll - nearBottomOffset)).toBeLessThan(5);
  });

  test("auto-scrolls to bottom on consecutive new incoming messages while at bottom, stays put when scrolled up, and re-sticks after scroll-down or send", async ({ page }) => {
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    const baseTs = Date.now() - 60_000;
    const history = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
        const text = `History message ${
          i + 1
        }: enough text to make the list comfortably scrollable.`;
        return {
          id: crypto.randomUUID(),
          payload: await makeEncryptedMessage(
            data.conversationKey,
            i % 2 === 0 ? data.bob : data.alice,
            text,
          ),
          text,
          timestamp: baseTs + i * 1_000,
          senderPublicSignKey: i % 2 === 0
            ? data.bob.publicSignKey
            : data.alice.publicSignKey,
        };
      }),
    );

    const { wsMock } = await setupChatMocks(page, data, {
      dataOverride: { messages: history },
    });
    await page.goto("/");
    await waitForChat(page);

    const list = page.locator(tid("message-list"));
    await expect(page.getByText("History message 20:")).toBeVisible({
      timeout: 15_000,
    });
    const distanceFromBottom = () =>
      list.evaluate((el) =>
        Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight)
      );

    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    const pushIncoming = async (text: string, offsetMs: number) => {
      const payload = await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        text,
      );
      wsMock.pushNewMessage({
        id: crypto.randomUUID(),
        payload,
        timestamp: Date.now() + offsetMs,
        senderPublicSignKey: data.bob.publicSignKey,
      });
    };

    // First tall incoming message (> nearBottomThresholdPx) must auto-scroll all the way to bottom
    const firstIncoming = [
      "Incoming batch 1 line 1",
      "Incoming batch 1 line 2 with extra details",
      "Incoming batch 1 line 3 with more details",
      "Incoming batch 1 line 4 concluding the message",
    ].join("\n\n");
    await pushIncoming(firstIncoming, 1_000);
    await expect(page.getByText("Incoming batch 1 line 4")).toBeVisible({
      timeout: 10_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    // Second tall incoming message must ALSO auto-scroll to bottom (not broken by previous scroll event)
    const secondIncoming = [
      "Incoming batch 2 line 1",
      "Incoming batch 2 line 2 with extra details",
      "Incoming batch 2 line 3 with more details",
      "Incoming batch 2 line 4 concluding the second message",
    ].join("\n\n");
    await pushIncoming(secondIncoming, 2_000);
    await expect(page.getByText("Incoming batch 2 line 4")).toBeVisible({
      timeout: 10_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    // Scrolling up intentionally must prevent auto-scroll on subsequent incoming messages
    await list.evaluate((el) => {
      el.scrollTop = 50;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    await pushIncoming("Incoming while user reads history", 3_000);
    await expect(page.getByText("Incoming while user reads history"))
      .toBeAttached({ timeout: 10_000 });
    await page.waitForTimeout(150);
    const scrollTopWhileReading = await list.evaluate((el) => el.scrollTop);
    expect(Math.abs(scrollTopWhileReading - 50)).toBeLessThan(5);

    // Clicking the floating scroll-down button jumps to bottom and re-sticks for future messages
    const scrollDownBtn = page.locator(".scroll-down-btn");
    await expect(scrollDownBtn).toBeVisible({ timeout: 5_000 });
    await scrollDownBtn.click();
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    await pushIncoming("Incoming after re-sticking to bottom", 4_000);
    await expect(page.getByText("Incoming after re-sticking to bottom"))
      .toBeVisible({ timeout: 10_000 });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    // Sending a message while scrolled up jumps to bottom and re-sticks
    await list.evaluate((el) => {
      el.scrollTop = 50;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    const input = page.locator(tid("message-input"));
    await input.fill("Sending from scrolled-up position");
    await input.press("Enter");
    await expect(page.getByText("Sending from scrolled-up position"))
      .toBeVisible({ timeout: 5_000 });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);
  });

  test("desktop: typing indicator does not shift or move messages", async ({ page }) => {
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    await page.setViewportSize({ width: 1280, height: 720 });
    const baseTs = Date.now() - 60_000;
    const history = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
        const text = `Typing stability message ${
          i + 1
        }: enough text to fill the desktop viewport.`;
        return {
          id: crypto.randomUUID(),
          payload: await makeEncryptedMessage(
            data.conversationKey,
            i % 2 === 0 ? data.bob : data.alice,
            text,
          ),
          text,
          timestamp: baseTs + i * 1_000,
          senderPublicSignKey: i % 2 === 0
            ? data.bob.publicSignKey
            : data.alice.publicSignKey,
        };
      }),
    );

    const { wsMock } = await setupChatMocks(page, data, {
      dataOverride: { messages: history },
    });
    await page.goto("/");
    await waitForChat(page);

    const list = page.locator(tid("message-list"));
    await expect(page.getByText("Typing stability message 20:")).toBeVisible({
      timeout: 15_000,
    });
    const distanceFromBottom = () =>
      list.evaluate((el) =>
        Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight)
      );
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    const snapshotGeometry = () =>
      list.evaluate((el) => {
        const bubbles = el.querySelectorAll(".msg-bubble");
        const last = bubbles[bubbles.length - 1] as HTMLElement;
        const rect = last.getBoundingClientRect();
        return {
          top: rect.top,
          bottom: rect.bottom,
          scrollTop: el.scrollTop,
          scrollHeight: el.scrollHeight,
        };
      });

    const beforeTyping = await snapshotGeometry();

    wsMock.pushTypingSnapshot(Date.now());
    await expect(page.getByText("Bob is typing")).toBeVisible({
      timeout: 10_000,
    });
    await page.waitForTimeout(100);

    const duringTyping = await snapshotGeometry();
    expect(Math.abs(duringTyping.top - beforeTyping.top)).toBeLessThan(1);
    expect(Math.abs(duringTyping.bottom - beforeTyping.bottom)).toBeLessThan(1);
    expect(Math.abs(duringTyping.scrollHeight - beforeTyping.scrollHeight))
      .toBeLessThan(1);
    expect(Math.abs(duringTyping.scrollTop - beforeTyping.scrollTop))
      .toBeLessThan(1);

    // Ensure typing indicator does not overlap the last message bubble when at bottom
    const typingRect = await page.locator("chat-typing-indicator").evaluate(
      (el) => el.getBoundingClientRect(),
    );
    expect(typingRect.top).toBeGreaterThanOrEqual(duringTyping.bottom - 1);

    // Disappearing typing indicator must also not shift or move messages
    wsMock.pushTypingSnapshot(0);
    await expect(page.getByText("Bob is typing")).toHaveCount(0, {
      timeout: 10_000,
    });
    await page.waitForTimeout(100);
    const afterTyping = await snapshotGeometry();
    expect(Math.abs(afterTyping.top - beforeTyping.top)).toBeLessThan(1);
    expect(Math.abs(afterTyping.bottom - beforeTyping.bottom)).toBeLessThan(1);
    expect(Math.abs(afterTyping.scrollHeight - beforeTyping.scrollHeight))
      .toBeLessThan(1);
    expect(Math.abs(afterTyping.scrollTop - beforeTyping.scrollTop))
      .toBeLessThan(1);
  });

  test("desktop: long incoming message scrolls all the way to its end after typing indicator, spinner, quick replies, or manual scroll to bottom", async ({ page }) => {
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    await page.setViewportSize({ width: 1280, height: 720 });
    const baseTs = Date.now() - 60_000;
    const history = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
        const text = `Desktop history message ${
          i + 1
        }: enough text to make the desktop message list comfortably scrollable.`;
        return {
          id: crypto.randomUUID(),
          payload: await makeEncryptedMessage(
            data.conversationKey,
            i % 2 === 0 ? data.bob : data.alice,
            text,
          ),
          text,
          timestamp: baseTs + i * 1_000,
          senderPublicSignKey: i % 2 === 0
            ? data.bob.publicSignKey
            : data.alice.publicSignKey,
        };
      }),
    );

    const { wsMock } = await setupChatMocks(page, data, {
      dataOverride: { messages: history },
    });
    await page.goto("/");
    await waitForChat(page);

    const list = page.locator(tid("message-list"));
    await expect(page.getByText("Desktop history message 20:")).toBeVisible({
      timeout: 15_000,
    });
    const distanceFromBottom = () =>
      list.evaluate((el) =>
        Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight)
      );
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    const makeLongText = (label: string, paragraphs: number) =>
      Array.from(
        { length: paragraphs },
        (_, i) =>
          `${label} paragraph ${
            i + 1
          }: detailed multi-line response content to ensure this single message exceeds the viewport height.`,
      ).join("\n\n") + `\n\n${label} FINAL_END_MARKER`;

    // 1. Typing indicator appears -> long message arrives (clearing typing) -> must scroll to end
    wsMock.pushTypingSnapshot(Date.now());
    await expect(page.getByText("Bob is typing")).toBeVisible({
      timeout: 10_000,
    });
    await page.waitForTimeout(100);

    const longAfterTyping = makeLongText("AfterTyping", 24);
    await page.evaluate(() => {
      const el = document.querySelector(
        '[data-testid="message-list"]',
      ) as HTMLElement;
      const content = el.querySelector("[data-content-inner]")!;
      const mo = new MutationObserver(() => {
        const last = content.querySelector("chat-message:last-of-type");
        if (last?.textContent?.includes("AfterTyping FINAL_END_MARKER")) {
          mo.disconnect();
          el.dispatchEvent(new Event("scroll"));
        }
      });
      mo.observe(content, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        longAfterTyping,
      ),
      timestamp: Date.now() + 1_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(page.getByText("AfterTyping FINAL_END_MARKER")).toBeAttached({
      timeout: 10_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);
    await expect(page.getByText("AfterTyping FINAL_END_MARKER")).toBeVisible({
      timeout: 5_000,
    });

    // 2. Previous message with quick-reply buttons hides those buttons (shrinking content)
    // as a new long message arrives and clamp scroll fires before rAF -> must scroll to end
    const quickReplyMsg =
      "Choose an option:\n\n<button>Option A</button> <button>Option B</button>";
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        quickReplyMsg,
      ),
      timestamp: Date.now() + 2_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(page.locator(".chat-quick-reply-btn").first()).toBeVisible({
      timeout: 10_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    const longAfterQuickReply = makeLongText("AfterQuickReply", 24);
    const quickReplyFollowupPayload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      longAfterQuickReply,
    );
    await page.evaluate(() => {
      const el = document.querySelector(
        '[data-testid="message-list"]',
      ) as HTMLElement;
      const content = el.querySelector("[data-content-inner]")!;
      const mo = new MutationObserver(() => {
        const last = content.querySelector("chat-message:last-of-type");
        if (last?.textContent?.includes("AfterQuickReply FINAL_END_MARKER")) {
          mo.disconnect();
          el.dispatchEvent(new Event("scroll"));
        }
      });
      mo.observe(content, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: quickReplyFollowupPayload,
      timestamp: Date.now() + 3_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(page.getByText("AfterQuickReply FINAL_END_MARKER"))
      .toBeAttached({ timeout: 10_000 });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);
    await expect(page.getByText("AfterQuickReply FINAL_END_MARKER"))
      .toBeVisible({ timeout: 5_000 });

    // 3. User manually scrolls up and back down to bottom, then a very long message arrives -> must scroll to end
    await list.evaluate((el) => {
      el.scrollTop = 100;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);
    await list.evaluate((el) => {
      el.scrollTop = el.scrollHeight - el.clientHeight;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    const longAfterManualScroll = makeLongText("AfterManualScroll", 24);
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        longAfterManualScroll,
      ),
      timestamp: Date.now() + 4_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(page.getByText("AfterManualScroll FINAL_END_MARKER"))
      .toBeAttached({ timeout: 10_000 });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);
    await expect(page.getByText("AfterManualScroll FINAL_END_MARKER"))
      .toBeVisible({ timeout: 5_000 });

    // 4. Wheel scroll up cancels auto-scroll and keeps user's reading position when a long message arrives
    await list.evaluate((el) => {
      el.dispatchEvent(
        new WheelEvent("wheel", { deltaY: -200, bubbles: true }),
      );
      el.scrollTop = 120;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);
    const longWhileScrolledUp = makeLongText("WhileScrolledUp", 24);
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        longWhileScrolledUp,
      ),
      timestamp: Date.now() + 5_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(page.getByText("WhileScrolledUp FINAL_END_MARKER"))
      .toBeAttached({ timeout: 10_000 });
    await page.waitForTimeout(150);
    const scrollTopWhileReading = await list.evaluate((el) => el.scrollTop);
    expect(Math.abs(scrollTopWhileReading - 120)).toBeLessThan(5);
  });

  test("chat-container renders with data-testid", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
  });

  test("decrypted messages render via data-testid='message'", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await Promise.all(
      data.messages.map(({ text }) =>
        expect(page.getByText(text)).toBeVisible({ timeout: 15_000 })
      ),
    );
    expect(await page.locator(tid("message")).count()).toBeGreaterThanOrEqual(
      data.messages.length,
    );
  });

  test("message-text elements contain decrypted content", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const firstText = page.locator(tid("message-text")).first();
    await expect(firstText).toBeVisible({ timeout: 15_000 });
    await expect(firstText).not.toBeEmpty();
  });

  test("send message flow fires encrypted HTTP POST", async ({ page }) => {
    const { apiMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const input = page.locator(tid("message-input"));
    await input.fill("Outbound test message");
    await input.press("Enter");
    await expect(page.getByText("Outbound test message")).toBeVisible({
      timeout: 5_000,
    });
    await pollSentMessages(apiMock);
    expect(apiMock.sentMessages[0].conversation).toBe(data.conversationId);
  });

  test("title-text shows conversation title", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await expect(page.locator(tid("title-text"))).toContainText(
      "Test Conversation",
      { timeout: 15_000 },
    );
  });

  test("renaming conversation inline by clicking title-text supports Enter, Escape, and omits menu duplicate", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.locator(tid("title-text"))).toContainText(
      "Test Conversation",
      { timeout: 15_000 },
    );
    await page.locator(tid("menu-button")).click();
    const menuContainer = page.locator(tid("menu-container"));
    await expect(menuContainer).toBeVisible();
    const menuHitCheck = await page.evaluate(() => {
      const menu = document.querySelector<HTMLElement>(
        '[data-testid="menu-container"]',
      )!;
      const titleBar = document.querySelector<HTMLElement>(
        '[data-testid="title-bar"]',
      )!;
      const menuRect = menu.getBoundingClientRect();
      const titleRect = titleBar.getBoundingClientRect();
      const probeX = menuRect.left + menuRect.width / 2;
      const probeY = menuRect.top + menuRect.height / 2;
      const hitEl = document.elementFromPoint(probeX, probeY);
      return {
        titleOverflow: getComputedStyle(titleBar).overflow,
        menuBottom: menuRect.bottom,
        titleBottom: titleRect.bottom,
        menuContainsHit: Boolean(hitEl && menu.contains(hitEl)),
      };
    });
    expect(menuHitCheck.titleOverflow).toBe("visible");
    expect(menuHitCheck.menuBottom).toBeGreaterThan(menuHitCheck.titleBottom);
    expect(menuHitCheck.menuContainsHit).toBe(true);
    await expect(page.locator(tid("menu-rename-chat"))).toHaveCount(0);
    await page.locator(tid("title-text")).click();
    const renameInput = page.locator(tid("rename-conversation-input"));
    await expect(renameInput).toBeVisible();
    await expect(renameInput).toBeFocused();
    await renameInput.fill("Discarded Name");
    await renameInput.press("Escape");
    await expect(page.locator(tid("title-text"))).toContainText(
      "Test Conversation",
    );
    await page.locator(tid("title-text")).click();
    await expect(renameInput).toBeVisible();
    await expect(renameInput).toBeFocused();
    await renameInput.fill("Inline Header Rename");
    await renameInput.press("Enter");
    await expect(page.locator(tid("title-text"))).toContainText(
      "Inline Header Rename",
    );
  });

  test("empty conversation shows no messages", async ({ page }) => {
    await setupChatMocks(page, data, { dataOverride: { messages: [] } });
    await page.goto("/");
    await expect(page.locator(tid("message-input"))).toBeVisible({
      timeout: 15_000,
    });
    expect(await page.locator(tid("message")).count()).toBe(0);
  });

  test("real-time message arrival via pushNewMessage", async ({ page }) => {
    const { wsMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    const realtimeText = "Real-time arrival!";
    const payload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      realtimeText,
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload,
      timestamp: Date.now(),
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(page.getByText(realtimeText)).toBeVisible({ timeout: 10_000 });
  });

  test("typing indicator clears when matching message arrives", async ({ page }) => {
    const { wsMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);

    wsMock.pushTypingSnapshot(Date.now());
    await expect(page.getByText("Bob is typing")).toBeVisible({
      timeout: 10_000,
    });

    const realtimeText = "Message after typing";
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    const payload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      realtimeText,
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload,
      timestamp: Date.now(),
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(page.getByText(realtimeText)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Bob is typing")).toHaveCount(0);
  });

  test("typing indicator stays cleared after re-emitted typing snapshot", async ({ page }) => {
    const { wsMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);

    const typingTime = Date.now();
    wsMock.pushTypingSnapshot(typingTime);
    await expect(page.getByText("Bob is typing")).toBeVisible({
      timeout: 10_000,
    });

    const realtimeText = "Message suppresses typing";
    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    const payload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      realtimeText,
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload,
      timestamp: Date.now(),
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(page.getByText(realtimeText)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Bob is typing")).toHaveCount(0);

    wsMock.pushTypingSnapshot(typingTime);
    await page.waitForTimeout(500);
    await expect(page.getByText("Bob is typing")).toHaveCount(0);
  });

  test("transient empty snapshot does not flash empty state", async ({ page }) => {
    const { wsMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });

    wsMock.pushMessageSnapshot([]);

    await expect(page.locator(tid("empty-state"))).toHaveCount(0);
    await expect(page.getByText(data.messages[0].text)).toBeVisible();
  });

  test("repeated conversation key snapshots do not flash empty state", async ({ page }) => {
    const { wsMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });

    wsMock.pushConversationKeySnapshot();
    wsMock.pushConversationKeySnapshot();
    wsMock.pushConversationKeySnapshot();

    await expect(page.locator(tid("empty-state"))).toHaveCount(0);
    await expect(page.getByText(data.messages[0].text)).toBeVisible();
  });

  test("equivalent credentials reassignment does not flash empty state", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });

    await page.evaluate(() => {
      const chat = globalThis.__TEST_CHAT__!;
      const credentials = chat.credentials!;
      chat.credentials = {
        publicSignKey: credentials.publicSignKey,
        privateSignKey: credentials.privateSignKey,
        privateEncryptKey: credentials.privateEncryptKey,
      };
    });

    await expect(page.locator(tid("empty-state"))).toHaveCount(0);
    await expect(page.getByText(data.messages[0].text)).toBeVisible();
  });

  test("own vs other messages have different x alignment", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const aliceMsg = page.getByText(data.messages[0].text);
    const bobMsg = page.getByText(data.messages[1].text);
    await expect(aliceMsg).toBeVisible();
    await expect(bobMsg).toBeVisible();
    const aliceBox = await aliceMsg.boundingBox();
    const bobBox = await bobMsg.boundingBox();
    expect(aliceBox!.x).not.toBe(bobBox!.x);
  });

  test("multiple sends are all captured by mock", async ({ page }) => {
    const { apiMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const input = page.locator(tid("message-input"));
    const texts = ["msg-one", "msg-two"];
    await texts.reduce(
      (p, t) =>
        p
          .then(() => input.fill(t))
          .then(() => input.press("Enter"))
          .then(() =>
            expect(page.getByText(t)).toBeVisible({ timeout: 5_000 })
          ),
      Promise.resolve(),
    );
    await pollSentMessages(apiMock, 2);
  });

  test("message order is preserved after decryption", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.getByText(data.messages[4].text)).toBeVisible({
      timeout: 15_000,
    });
    const positions = await Promise.all(
      data.messages.map(async (m) =>
        (await page.getByText(m.text).boundingBox())?.y ?? 0
      ),
    );
    expect(positions.slice(1).every((p, i) => p > positions[i])).toBe(true);
  });

  test("author-name renders for other participant", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.locator(tid("author-name")).first()).toContainText("Bob");
  });

  test("message-input clears after sending", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const input = page.locator(tid("message-input"));
    await input.fill("clear-check");
    await input.press("Enter");
    await expect(page.getByText("clear-check")).toBeVisible();
    await expect(input).toHaveValue("");
  });

  test("encrypted payload in HTTP body is not plaintext", async ({ page }) => {
    const { apiMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const input = page.locator(tid("message-input"));
    await input.fill("secret-payload-test");
    await input.press("Enter");
    await expect(page.getByText("secret-payload-test")).toBeVisible();
    await pollSentMessages(apiMock);
    const sent = apiMock.sentMessages[0]?.encryptedMessage ?? "";
    expect(sent).not.toContain("secret-payload-test");
    expect(sent.length).toBeGreaterThan(0);
  });

  test("message-list container exists with data-testid", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.locator(tid("message-list"))).toBeVisible();
  });

  test("send-button exists with data-testid", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.locator(tid("send-button"))).toBeVisible();
  });

  test("mic icon visible in send button when input empty", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    const svg = page.locator(`${tid("send-button")} svg`).first();
    await expect(svg).toBeVisible();
    const box = await svg.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.height).toBeGreaterThan(0);
  });

  test("title-bar shows for non-hideTitle config", async ({ page }) => {
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await expect(page.locator(tid("title-bar"))).toBeVisible();
  });

  test("voice call click transitions chat-box into calling state", async ({ page, context }) => {
    await context.grantPermissions(["microphone"]);
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);
    await page.evaluate(() => {
      globalThis.__TEST_CHAT__!.enableVoiceCall = true;
    });
    await page.locator(tid("voice-call-button")).click();
    await expect(page.getByText("Calling...")).toBeVisible({ timeout: 5_000 });
    const hasHandler = await page.evaluate(() => {
      const chatBox = document.querySelector("chat-box");
      return typeof (chatBox as unknown as { onStartCall?: unknown })
        ?.onStartCall === "function";
    });
    expect(hasHandler).toBe(true);
  });

  test("mobile: select and share image from bubble with text and image", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", {
        value: () => true,
        writable: true,
        configurable: true,
      });
      let sharedPayload: unknown = null;
      Object.defineProperty(navigator, "share", {
        value: (payload: unknown) => {
          sharedPayload = payload;
          return Promise.resolve();
        },
        writable: true,
        configurable: true,
      });
      // deno-lint-ignore no-explicit-any
      (globalThis as any).getSharedPayload = () => sharedPayload;
    });

    await page.setViewportSize({ width: 375, height: 667 });

    const { makeEncryptedMessage } = await import("./mocks/test-data.ts");
    const testText = "Check out this amazing photo!";
    const testAttachments = [
      {
        id: "img-1",
        type: "image",
        url:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        name: "tiny-red.png",
        size: 100,
      },
    ];
    const testPayload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      testText,
      testAttachments,
    );

    const imageMessage = {
      ...data.messages[0],
      id: crypto.randomUUID(),
      payload: testPayload,
      text: testText,
      timestamp: Date.now(),
      senderPublicSignKey: data.bob.publicSignKey,
      attachments: testAttachments,
    };

    await setupChatMocks(page, data, {
      dataOverride: { messages: [...data.messages, imageMessage] },
    });

    await page.goto("/");
    await waitForChat(page);

    await page.evaluate(() => {
      const chatBox = document.querySelector("chat-box");
      if (chatBox) {
        // deno-lint-ignore no-explicit-any
        (chatBox as any).isMobile = true;
      }
    });

    const lastMessage = page.locator(tid("message")).last();
    const image = lastMessage.locator("img").first();
    await expect(image).toBeVisible({ timeout: 15_000 });

    await image.dispatchEvent("touchstart", {
      touches: [{ clientX: 100, clientY: 200 }],
    });

    await page.waitForTimeout(600);

    await image.dispatchEvent("touchend");

    const shareButton = page.getByText("Share Image");
    await expect(shareButton).toBeVisible({ timeout: 5_000 });

    await shareButton.click();

    const shared = await page.evaluate(() =>
      // deno-lint-ignore no-explicit-any
      (globalThis as any).getSharedPayload()
    );
    expect(shared).toBeTruthy();
    expect(shared.files).toBeTruthy();
    expect(shared.files.length).toBe(1);
    expect(shared.files[0].name).toBe("tiny-red.png");
  });

  test("switching chats in controlled sidebar does not reload previews or shift item sizes", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);

    await page.evaluate(async () => {
      const chat = globalThis.__TEST_CHAT__;
      chat.enableChatSwitching = true;
      chat.onConversationChange = (id: string) => {
        chat.conversationId = id;
      };
      await chat.updateComplete;
    });

    const items = page.locator(".alice-sidebar-item");
    await expect(items.first()).toBeVisible({ timeout: 15_000 });
    // Wait for the real decrypted preview from the WS mock to populate
    await expect(items.first()).toContainText(
      "You: Just building some E2E tests.",
      { timeout: 15_000 },
    );

    // Add a second conversation (initially without a preview) alongside the
    // real conversation, and verify row height is identical with vs without
    // a preview line (using an image avatar so the row height is driven by text).
    const secondConvId = "00000000-0000-4000-8000-000000000099";
    await page.evaluate(async ({ conv1Id, conv2Id, myKey, bobKey }) => {
      const chat = globalThis.__TEST_CHAT__;
      const tinyAvatar =
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
      chat._conversations = [
        {
          id: conv1Id,
          title: "Test Conversation",
          participants: [
            { publicSignKey: myKey, name: "Alice" },
            { publicSignKey: bobKey, name: "Bob", avatar: tinyAvatar },
          ],
          updatedAt: Date.now(),
        },
        {
          id: conv2Id,
          title: "Second Chat",
          participants: [
            { publicSignKey: myKey, name: "Alice" },
            { publicSignKey: bobKey, name: "Bob", avatar: tinyAvatar },
          ],
          updatedAt: Date.now() - 10_000,
        },
      ];
      chat.requestUpdate();
      await chat.updateComplete;
    }, {
      conv1Id: data.conversationId,
      conv2Id: secondConvId,
      myKey: data.alice.publicSignKey,
      bobKey: data.bob.publicSignKey,
    });

    await expect(items).toHaveCount(2);
    const geometryBeforeClick = await items.evaluateAll((els) =>
      els.map((el) => {
        const box = el.getBoundingClientRect();
        const avatarBox = el.querySelector("chat-avatar")!
          .getBoundingClientRect();
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          avatarX: avatarBox.x,
        };
      })
    );
    // Row with preview and row without preview must have identical heights
    expect(
      Math.abs(geometryBeforeClick[0].height - geometryBeforeClick[1].height),
    ).toBeLessThanOrEqual(0.5);

    await page.evaluate(() => {
      const sidebar = document.querySelector(".alice-sidebar-desktop")!;
      const previewDisappeared = { count: 0 };
      // deno-lint-ignore no-explicit-any
      (globalThis as any).__PREVIEW_DISAPPEARED__ = previewDisappeared;
      // deno-lint-ignore no-explicit-any
      (globalThis as any).__MANAGER_BEFORE__ =
        globalThis.__TEST_CHAT__._previewsManager;
      const obs = new MutationObserver(() => {
        const text = sidebar.textContent ?? "";
        if (!text.includes("You: Just building some E2E tests.")) {
          previewDisappeared.count++;
        }
      });
      obs.observe(sidebar, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      // deno-lint-ignore no-explicit-any
      (globalThis as any).__SIDEBAR_OBS__ = obs;
    });

    await items.nth(1).click();
    await page.waitForTimeout(400);
    await items.nth(0).click();
    await page.waitForTimeout(400);

    const { disappearedCount, sameManager } = await page.evaluate(() => {
      // deno-lint-ignore no-explicit-any
      (globalThis as any).__SIDEBAR_OBS__?.disconnect();
      return {
        // deno-lint-ignore no-explicit-any
        disappearedCount: (globalThis as any).__PREVIEW_DISAPPEARED__?.count ??
          0,
        sameManager:
          // deno-lint-ignore no-explicit-any
          (globalThis as any).__MANAGER_BEFORE__ ===
            globalThis.__TEST_CHAT__._previewsManager,
      };
    });
    expect(sameManager).toBe(true);
    expect(disappearedCount).toBe(0);
    await expect(items.nth(0)).toContainText(
      "You: Just building some E2E tests.",
    );

    const geometryAfterClick = await items.evaluateAll((els) =>
      els.map((el) => {
        const box = el.getBoundingClientRect();
        const avatarBox = el.querySelector("chat-avatar")!
          .getBoundingClientRect();
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          avatarX: avatarBox.x,
        };
      })
    );
    geometryAfterClick.forEach((after, i) => {
      const before = geometryBeforeClick[i];
      expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(after.avatarX - before.avatarX)).toBeLessThanOrEqual(0.5);
    });
  });

  test("optimistic UI: thumbs-up reaction, toggle-off, message edit, and reply quote appear immediately before network round-trip", async ({ page }) => {
    const { apiMock } = await setupChatMocks(page, data);
    await page.goto("/");
    await waitForChat(page);

    const lastMsg = page.locator(tid("message")).last();
    await expect(lastMsg).toBeVisible({ timeout: 15_000 });

    // 1. Thumbs-up reaction appears immediately before sendMessage completes
    await lastMsg.hover();
    await lastMsg.locator(".msg-smiley-trigger").click();
    const quickBar = lastMsg.locator(tid("quick-emoji-bar"));
    await expect(quickBar).toBeVisible();
    await quickBar.locator("button.msg-emoji-btn", { hasText: "👍" }).click();

    const thumbPill = lastMsg.locator("button", { hasText: "👍" });
    await expect(thumbPill).toBeVisible({ timeout: 300 });
    await expect(thumbPill).toContainText("1");

    // Toggle thumbs-up off immediately
    await thumbPill.click();
    await expect(thumbPill).toHaveCount(0, { timeout: 300 });

    // 2. Edit own message appears immediately with "edited" badge
    const ownMsgId = await page.locator(tid("message")).filter({
      hasText: "Just building some E2E tests.",
    }).getAttribute("data-message-id");
    const ownMsg = page.locator(
      `${tid("message")}[data-message-id="${ownMsgId}"]`,
    );
    await ownMsg.hover();
    await ownMsg.locator(".msg-kebab").click();
    await ownMsg.getByRole("button", { name: "Edit" }).click();
    const editInput = ownMsg.locator(tid("edit-message-input"));
    await expect(editInput).toBeVisible();
    await editInput.fill("Edited instantly with optimistic UI");
    await editInput.press("Enter");
    await expect(
      ownMsg.getByText("Edited instantly with optimistic UI"),
    ).toBeVisible({ timeout: 300 });
    await expect(ownMsg.getByText("edited", { exact: true })).toBeVisible({
      timeout: 300,
    });

    // 3. Reply quote appears immediately on optimistic sent message
    const targetMsg = page.locator(tid("message")).first();
    await targetMsg.hover();
    await targetMsg.locator(".msg-reply-trigger").click();
    const input = page.locator(tid("message-input"));
    await input.fill("Optimistic reply with quote");
    await input.press("Enter");
    const sentBubble = page.locator(tid("message")).filter({
      hasText: "Optimistic reply with quote",
    });
    await expect(sentBubble).toBeVisible({ timeout: 300 });
    await expect(sentBubble).toContainText(data.messages[0].text, {
      timeout: 300,
    });

    await pollSentMessages(apiMock, 4);
  });
});
