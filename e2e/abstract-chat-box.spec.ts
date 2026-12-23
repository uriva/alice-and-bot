import { expect, test } from "@playwright/test";
import { elementInkBounds, tid } from "./helpers.ts";

const parseRgbChannels = (cssColor: string) => {
  const scale = cssColor.startsWith("color(") ? 255 : 1;
  return (cssColor.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) =>
    Number(v) * scale
  );
};

const srgbLin = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const srgbContrast = (fg: number[], bg: number[]) => {
  const lf = 0.2126 * srgbLin(fg[0]) + 0.7152 * srgbLin(fg[1]) +
    0.0722 * srgbLin(fg[2]);
  const lb = 0.2126 * srgbLin(bg[0]) + 0.7152 * srgbLin(bg[1]) +
    0.0722 * srgbLin(bg[2]);
  return (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
};

test.describe("AbstractChatBox (example app)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });
  });

  test("chat container renders", async ({ page }) => {
    await expect(page.locator(tid("chat-container"))).toBeVisible();
  });

  test("all mock messages render", async ({ page }) => {
    await expect(
      page.getByText("Hey, can you help me with a sorting algorithm?"),
    ).toBeVisible();
    const lastMsg = page.getByText("Nice! Here's your location on the map:");
    await lastMsg.scrollIntoViewIfNeeded();
    await expect(lastMsg).toBeVisible();
  });

  test("messages use data-testid='message'", async ({ page }) => {
    const messages = page.locator(tid("message"));
    await expect(messages.first()).toBeVisible();
    expect(await messages.count()).toBeGreaterThanOrEqual(10);
  });

  test("message text uses data-testid='message-text'", async ({ page }) => {
    const texts = page.locator(tid("message-text"));
    await expect(texts.first()).toBeVisible();
    await expect(texts.first()).not.toBeEmpty();
  });

  test("markdown renders bold", async ({ page }) => {
    await expect(page.locator(`${tid("message-text")} strong`).first())
      .toBeVisible();
  });

  test("code blocks render with pre and code tags", async ({ page }) => {
    const codeBlock = page.locator("pre code").first();
    await expect(codeBlock).toBeVisible();
    await expect(codeBlock).toContainText("mergeSort");
  });

  test("send a message via Enter", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    await input.fill("New test message");
    await input.press("Enter");
    await expect(page.getByText("New test message")).toBeVisible();
  });

  test("optimistic UI — message appears without network round-trip", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    await input.fill("Instant message");
    await input.press("Enter");
    await expect(page.getByText("Instant message")).toBeVisible({
      timeout: 500,
    });
  });

  test("empty input is rejected — no new message added", async ({ page }) => {
    const countBefore = await page.locator(tid("message")).count();
    await page.locator(tid("message-input")).press("Enter");
    expect(await page.locator(tid("message")).count()).toBe(countBefore);
  });

  test("dark mode background applied", async ({ page }) => {
    const bg = await page.locator(tid("chat-container")).evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(bg).not.toBe("rgb(255, 255, 255)");
  });

  test("hideTitle hides the title bar", async ({ page }) => {
    await expect(page.locator(tid("title-bar"))).not.toBeVisible();
  });

  test("hideNames hides author names", async ({ page }) => {
    await expect(page.locator(tid("author-name"))).toHaveCount(0);
  });

  test("location attachment renders map link", async ({ page }) => {
    await expect(page.locator(tid("location-attachment"))).toBeVisible();
    await expect(page.locator(tid("location-attachment"))).toContainText(
      "Tel Aviv, Israel",
    );
  });

  test("input auto-grows with multiline text", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    const initialHeight = await input.evaluate((el) => el.scrollHeight);
    await input.fill("Line 1\nLine 2\nLine 3\nLine 4\nLine 5");
    const newHeight = await input.evaluate((el) => el.scrollHeight);
    expect(newHeight).toBeGreaterThan(initialHeight);
  });

  test("long single-line input becomes scrollable instead of clipping text", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    await input.fill(
      "This is a really long single line message with no newlines at all "
        .repeat(12),
    );
    await expect.poll(() =>
      input.evaluate((el) => getComputedStyle(el).overflowY)
    ).not.toBe("hidden");
    const contentExceedsBox = await input.evaluate((el) =>
      el.scrollHeight > el.clientHeight
    );
    expect(contentExceedsBox).toBe(true);
  });

  test("table renders in markdown", async ({ page }) => {
    const table = page.locator("table").first();
    await expect(table).toBeVisible();
    await expect(table.locator("th").first()).toContainText("Algorithm");
  });

  test("send button exists", async ({ page }) => {
    await expect(page.locator(tid("send-button"))).toBeVisible();
  });

  test("send button is disabled when input is empty", async ({ page }) => {
    const countBefore = await page.locator(tid("message")).count();
    await page.locator(tid("send-button")).click();
    expect(await page.locator(tid("message")).count()).toBe(countBefore);
  });

  test("rapid consecutive sends all render", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    const texts = ["rapid-1", "rapid-2", "rapid-3"];
    await texts.reduce(
      (p, t) => p.then(() => input.fill(t)).then(() => input.press("Enter")),
      Promise.resolve(),
    );
    await Promise.all(
      texts.map((t) => expect(page.getByText(t)).toBeVisible()),
    );
  });

  test("very long message renders without layout break", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    const longText = "A".repeat(500);
    await input.fill(longText);
    await input.press("Enter");
    await expect(page.getByText(longText)).toBeVisible();
    const viewport = page.viewportSize()!;
    const msgBox = await page.getByText(longText).boundingBox();
    expect(msgBox!.width).toBeLessThanOrEqual(viewport.width);
  });

  test("wide code block does not break layout", async ({ page }) => {
    const codeLine = String
      .raw`Invalid arguments: {"name":"ZodError","message":"[\n  {\n    \"code\": \"unrecognized_keys\",\n    \"keys\": [\n      \"content\",\n      \"machineId\",\n      \"filePath\"\n    ],\n    \"path\": [],\n    \"message\": \"Unrecognized keys: \\\"content\\\", \\\"machineId\\\", \\\"filePath\\\"\"\n  }\n]"}`;
    const msg =
      `when agent get typing wrong for tools we return\n\nTool response:\n\n\`\`\`\n${codeLine}\n\`\`\`\n\ncan this be more concise?`;
    const input = page.locator(tid("message-input"));
    await input.fill(msg);
    await input.press("Enter");
    await expect(page.locator("pre code").last()).toBeVisible();
    const viewport = page.viewportSize()!;
    const container = page.locator(tid("chat-container"));
    const containerBox = await container.boundingBox();
    expect(containerBox!.width).toBeLessThanOrEqual(viewport.width);
    const bubble = page.locator(".msg-bubble").last();
    const bubbleBox = await bubble.boundingBox();
    expect(bubbleBox!.width).toBeLessThanOrEqual(containerBox!.width);
  });

  test("no horizontal overflow on any element after code block message", async ({ page }) => {
    const longLine = "x".repeat(500);
    const wideCode = `Here is the error:\n\n\`\`\`\n${longLine}\n\`\`\``;
    const input = page.locator(tid("message-input"));
    await input.fill(wideCode);
    await input.press("Enter");
    await expect(page.locator("pre code").last()).toBeVisible();
    const viewport = page.viewportSize()!;
    const bubble = page.locator(".msg-bubble").last();
    const bubbleBox = await bubble.boundingBox();
    expect(bubbleBox!.width).toBeLessThanOrEqual(
      Math.ceil(viewport.width * 0.8) + 2,
    );
    const docScrollW = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(docScrollW).toBeLessThanOrEqual(viewport.width);
  });

  test("XSS content is escaped safely", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    const xss = "<script>alert('xss')</script>";
    await input.fill(xss);
    await input.press("Enter");
    await expect(page.getByText("<script>alert('xss')</script>")).toBeVisible();
  });

  test("inline code renders in backticks", async ({ page }) => {
    await expect(page.locator("code").filter({ hasText: "Array.sort()" }))
      .toBeVisible();
  });

  test("blockquote renders", async ({ page }) => {
    await expect(page.locator("blockquote").first()).toBeVisible();
  });

  test("unordered list renders bullet items", async ({ page }) => {
    const list = page.locator("ul").first();
    await expect(list).toBeVisible();
    expect(await list.locator("li").count()).toBeGreaterThanOrEqual(2);
  });

  test("copy button appears on code blocks", async ({ page }) => {
    await expect(page.locator(tid("copy-code-button")).first()).toBeVisible();
  });

  test("attach button toggles menu", async ({ page }) => {
    await page.locator(tid("attach-button")).click();
    await expect(page.locator(tid("attach-menu"))).toBeVisible();
    await page.locator(tid("attach-button")).click();
    await expect(page.locator(tid("attach-menu"))).not.toBeVisible();
  });

  test("attach menu contains location option", async ({ page }) => {
    await page.locator(tid("attach-button")).click();
    await expect(page.locator(tid("attach-menu"))).toContainText("Location");
  });

  test("scrolling to top reveals earliest messages", async ({ page }) => {
    const firstMsg = page.getByText(
      "Hey, can you help me with a sorting algorithm?",
    );
    await firstMsg.scrollIntoViewIfNeeded();
    await expect(firstMsg).toBeVisible();
  });

  test("message list is scrollable", async ({ page }) => {
    const list = page.locator(tid("message-list"));
    const scrollable = await list.evaluate((el) =>
      el.scrollHeight > el.clientHeight
    );
    expect(scrollable).toBe(true);
  });

  test("shift+enter inserts newline instead of sending", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    const countBefore = await page.locator(tid("message")).count();
    await input.fill("line one");
    await input.press("Shift+Enter");
    await expect.poll(() => page.locator(tid("message")).count(), {
      timeout: 1_000,
    }).toBe(countBefore);
  });

  test("mic icon visible in send button when input is empty", async ({ page }) => {
    const sendBtn = page.locator(tid("send-button"));
    await expect(sendBtn).toBeVisible();
    const micSpan = sendBtn.locator("span").first();
    await expect(micSpan).toHaveCSS("opacity", "1");
    const svg = micSpan.locator("svg");
    await expect(svg).toBeVisible();
  });

  test("voice call button visible when enableVoiceCall is true", async ({ page }) => {
    await page.evaluate(() => {
      const chatBox = document.querySelector("chat-box") as
        & HTMLElement
        & Record<string, unknown>;
      chatBox.enableVoiceCall = true;
      const colors = chatBox.customColors as
        | Record<string, unknown>
        | undefined;
      if (colors) colors.hideTitle = false;
      chatBox.customColors = { ...colors };
    });
    await expect(page.locator(tid("voice-call-button"))).toBeVisible({
      timeout: 5_000,
    });
  });

  test("voice call button hidden when enableVoiceCall is false", async ({ page }) => {
    await expect(page.locator(tid("voice-call-button"))).not.toBeVisible();
  });

  test("sent message appears at bottom of list", async ({ page }) => {
    const input = page.locator(tid("message-input"));
    await input.fill("bottom-check");
    await input.press("Enter");
    await expect(page.getByText("bottom-check")).toBeVisible();
    const msgs = page.locator(tid("message"));
    const lastMsg = msgs.last();
    await expect(lastMsg).toContainText("bottom-check");
  });

  test("old messages show full text immediately without streaming animation", async ({ page }) => {
    const firstText = page.locator(tid("message-text")).first();
    await expect(firstText).toContainText("sorting algorithm", {
      timeout: 200,
    });
  });

  test("chat-message re-renders when msg property is updated", async ({ page }) => {
    const original = "Hey, can you help me with a sorting algorithm?";
    await expect(page.getByText(original)).toBeVisible();

    const updated = "reactivity-check-updated-text";
    await page.evaluate((text) => {
      const el = document.querySelector("chat-message") as
        & HTMLElement
        & Record<string, unknown>;
      el.msg = { ...(el.msg as Record<string, unknown>), text };
    }, updated);

    await expect(page.getByText(updated)).toBeVisible({ timeout: 3_000 });
  });

  test("reaction pills render for message with reactions", async ({ page }) => {
    const msgEl = page.locator("chat-message", {
      hasText: "Thanks, this is really helpful!",
    });
    await msgEl.scrollIntoViewIfNeeded();
    await expect(msgEl.locator("button", { hasText: "👍" })).toBeVisible();
    await expect(msgEl.locator("button", { hasText: "❤️" })).toBeVisible();
  });

  test("reaction pill shows count", async ({ page }) => {
    const msgEl = page.locator("chat-message", {
      hasText: "Thanks, this is really helpful!",
    });
    await msgEl.scrollIntoViewIfNeeded();
    await expect(msgEl.locator("button", { hasText: "👍" })).toContainText(
      "2",
    );
  });

  test("smiley trigger appears on hover for messages with onReact", async ({ page }) => {
    const msgEl = page.locator("chat-message").first();
    await msgEl.hover();
    await expect(msgEl.locator(".msg-smiley-trigger")).toBeVisible();
  });

  test("desktop quick reaction bar expands into an anchored emoji popover inside viewport", async ({ page }) => {
    const msgEl = page.locator("chat-message", {
      hasText: "Thanks, this is really helpful!",
    });
    await msgEl.scrollIntoViewIfNeeded();
    await msgEl.hover();
    await msgEl.locator(".msg-smiley-trigger").click();

    const quickBar = msgEl.locator(tid("quick-emoji-bar"));
    await expect(quickBar).toBeVisible();
    await expect(
      quickBar.locator("button.msg-emoji-btn", { hasText: "👍" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      quickBar.locator("button.msg-emoji-btn", { hasText: "❤️" }),
    ).toHaveAttribute("aria-pressed", "false");

    const expandBtn = quickBar.locator(tid("emoji-expand-btn"));
    await expect(expandBtn).toBeVisible();
    await expandBtn.click();

    await expect(quickBar).toHaveCount(0);
    const panel = msgEl.locator(tid("emoji-picker-panel"));
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute("data-presentation", "popover");

    const box = await panel.boundingBox();
    const vp = page.viewportSize()!;
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height);

    await page.waitForFunction(() => {
      const picker = document.querySelector("emoji-picker");
      return Boolean(
        picker?.shadowRoot?.querySelector("style[data-alice-emoji-polish]"),
      );
    });

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  });

  test("mobile long-press shows split WhatsApp reaction pill and action card and expands to bottom sheet", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto("http://localhost:3001/");
    await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

    const msgEl = page.locator("chat-message", {
      hasText: "Thanks, this is really helpful!",
    });
    await msgEl.scrollIntoViewIfNeeded();
    const bubble = msgEl.locator(".msg-bubble");
    const bubbleBox = await bubble.boundingBox();
    expect(bubbleBox).not.toBeNull();

    await bubble.dispatchEvent("touchstart", {
      touches: [{
        identifier: 1,
        clientX: bubbleBox!.x + bubbleBox!.width / 2,
        clientY: bubbleBox!.y + bubbleBox!.height / 2,
      }],
    });

    const quickBar = msgEl.locator(tid("quick-emoji-bar"));
    const menuCard = msgEl.locator(tid("mobile-context-menu"));
    await expect(quickBar).toBeVisible({ timeout: 2_000 });
    await expect(menuCard).toBeVisible();
    await expect(msgEl.locator(tid("mobile-context-backdrop"))).toBeVisible();

    const pillBox = await quickBar.boundingBox();
    const menuBox = await menuCard.boundingBox();
    expect(pillBox).not.toBeNull();
    expect(menuBox).not.toBeNull();
    expect(pillBox!.y + pillBox!.height).toBeLessThanOrEqual(menuBox!.y);

    await quickBar.locator(tid("emoji-expand-btn")).click();
    const sheet = msgEl.locator(tid("emoji-picker-panel"));
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("data-presentation", "sheet");
    await expect(sheet.locator(tid("emoji-sheet-handle"))).toBeVisible();

    const sheetBox = await sheet.boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(sheetBox!.y + sheetBox!.height).toBeGreaterThanOrEqual(840);

    await context.close();
  });

  test("reply trigger appears on hover", async ({ page }) => {
    const msgEl = page.locator("chat-message").first();
    await msgEl.hover();
    await expect(msgEl.locator(".msg-reply-trigger")).toBeVisible();
  });

  test("quoted reply renders inside bubble", async ({ page }) => {
    const msgEl = page.locator("chat-message", {
      hasText: "Nice! What about the space complexity trade-offs?",
    });
    await msgEl.scrollIntoViewIfNeeded();
    await expect(msgEl.getByText("Assistant")).toBeVisible();
    await expect(
      msgEl.getByText("Of course! What kind of sorting are you looking for?"),
    ).toBeVisible();
  });

  test("clicking reply trigger shows reply bar above input", async ({ page }) => {
    const msgEl = page.locator("chat-message").first();
    await msgEl.hover();
    await msgEl.locator(".msg-reply-trigger").click();
    const inputArea = page.locator("[data-input-area]");
    await expect(inputArea.getByText("You", { exact: true })).toBeVisible();
  });

  test("sending with reply bar clears reply state", async ({ page }) => {
    const msgEl = page.locator("chat-message").first();
    await msgEl.hover();
    await msgEl.locator(".msg-reply-trigger").click();
    const inputArea = page.locator("[data-input-area]");
    await expect(inputArea.getByText("You", { exact: true })).toBeVisible();
    const input = page.locator(tid("message-input"));
    await input.fill("reply-test-msg");
    await input.press("Enter");
    await expect(page.getByText("reply-test-msg")).toBeVisible();
  });

  test("reply bar close button dismisses reply state", async ({ page }) => {
    const msgEl = page.locator("chat-message").first();
    await msgEl.hover();
    await msgEl.locator(".msg-reply-trigger").click();
    const inputArea = page.locator("[data-input-area]");
    await expect(inputArea.getByText("You", { exact: true })).toBeVisible();
    await inputArea.locator("button", { hasText: "×" }).click();
    await expect(inputArea.getByText("You", { exact: true })).not.toBeVisible();
  });

  test("typing indicator overlays above input without moving messages, and spinner-to-long-message anchors at message start", async ({ page }) => {
    const list = page.locator(tid("message-list"));
    const distanceFromBottom = () =>
      list.evaluate((el) =>
        Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight)
      );
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    const beforeTyping = await list.evaluate((el) => {
      const bubbles = el.querySelectorAll(".msg-bubble");
      const last = bubbles[bubbles.length - 1] as HTMLElement;
      return {
        top: last.getBoundingClientRect().top,
        scrollHeight: el.scrollHeight,
      };
    });

    await page.evaluate(() => {
      const chatBox = document.querySelector("chat-box") as
        & HTMLElement
        & Record<string, unknown>;
      chatBox.typingUsers = ["Alice"];
    });
    const overlay = page.locator('[data-testid="typing-indicator-overlay"]');
    await expect(overlay).toBeVisible({ timeout: 2_000 });
    await expect(overlay).toContainText("Alice is typing");

    const duringTyping = await list.evaluate((el) => {
      const bubbles = el.querySelectorAll(".msg-bubble");
      const last = bubbles[bubbles.length - 1] as HTMLElement;
      return {
        top: last.getBoundingClientRect().top,
        scrollHeight: el.scrollHeight,
      };
    });
    expect(Math.abs(duringTyping.top - beforeTyping.top)).toBeLessThan(1);
    expect(Math.abs(duringTyping.scrollHeight - beforeTyping.scrollHeight))
      .toBeLessThan(1);

    // Clearing typing indicator must also not move bubbles or change scrollHeight
    await page.evaluate(() => {
      const chatBox = document.querySelector("chat-box") as
        & HTMLElement
        & Record<string, unknown>;
      chatBox.typingUsers = [];
    });
    await expect(overlay).toHaveCount(0);
    const afterTyping = await list.evaluate((el) => {
      const bubbles = el.querySelectorAll(".msg-bubble");
      const last = bubbles[bubbles.length - 1] as HTMLElement;
      return {
        top: last.getBoundingClientRect().top,
        scrollHeight: el.scrollHeight,
      };
    });
    expect(Math.abs(afterTyping.top - beforeTyping.top)).toBeLessThan(1);
    expect(Math.abs(afterTyping.scrollHeight - beforeTyping.scrollHeight))
      .toBeLessThan(1);

    // Spinner cleared simultaneously with a viewport-exceeding message -> anchors at start instead of yanking past top
    await page.evaluate(() => {
      const chatBox = document.querySelector("chat-box") as
        & HTMLElement
        & Record<string, unknown>;
      chatBox.activeSpinners = [{
        elementId: "spin-standalone-1",
        text: "Thinking through a long answer...",
        active: true,
        timestamp: Date.now(),
        authorName: "Alice",
      }];
    });
    await expect(page.getByText("Thinking through a long answer..."))
      .toBeVisible({ timeout: 2_000 });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    const longBody = "STANDALONE_START_MARKER\n\n" + Array.from(
      { length: 24 },
      (_, i) => `Standalone long paragraph ${i + 1} with extra detail.`,
    ).join("\n\n") + "\n\nSTANDALONE_END_MARKER";
    await page.evaluate((text) => {
      const chatBox = document.querySelector("chat-box") as
        & HTMLElement
        & { activeSpinners: unknown[]; messages: unknown[] };
      const el = document.querySelector(
        '[data-testid="message-list"]',
      ) as HTMLElement;
      const content = el.querySelector("[data-content-inner]")!;
      const mo = new MutationObserver(() => {
        if (content.textContent?.includes("STANDALONE_END_MARKER")) {
          mo.disconnect();
          el.dispatchEvent(new Event("scroll"));
        }
      });
      mo.observe(content, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      chatBox.activeSpinners = [];
      chatBox.messages = [
        ...chatBox.messages,
        {
          id: "standalone-long-msg",
          authorId: "alice",
          authorName: "Alice",
          text,
          timestamp: Date.now() + 1_000,
        },
      ];
    }, longBody);
    await expect(page.getByText("STANDALONE_START_MARKER")).toBeVisible({
      timeout: 5_000,
    });
    const startOffsetInList = await list.evaluate((el) => {
      const msgs = el.querySelectorAll('[data-testid="message"]');
      const last = msgs[msgs.length - 1];
      if (!last) return -999;
      return last.getBoundingClientRect().top - el.getBoundingClientRect().top;
    });
    expect(startOffsetInList).toBeGreaterThanOrEqual(0);
    expect(startOffsetInList).toBeLessThan(120);
    const scrollDownBtn = page.locator(".scroll-down-btn");
    await expect(scrollDownBtn).toBeVisible({ timeout: 5_000 });
    await scrollDownBtn.click();
    await expect(page.getByText("STANDALONE_END_MARKER")).toBeVisible({
      timeout: 5_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);
  });

  test("messages render in chronological order (oldest first)", async ({ page }) => {
    const texts = await page.locator(tid("message-text")).allInnerTexts();
    expect(texts.length).toBeGreaterThan(1);
    expect(texts[0]).toContain("sorting algorithm");
    expect(texts[texts.length - 1]).not.toContain("sorting algorithm");
  });
});

test.describe("AbstractChatBox mobile history load", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("loading older history with wide bubbles does not cause horizontal overflow", async ({ page }) => {
    await page.goto("/?loadMore=1");
    await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });
    const scroller = page.locator(tid("chat-container")).locator(
      'div[style*="overflow-y:auto"]',
    ).first();
    await scroller.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(page.getByText("Older message 1.0")).toBeVisible();
    const viewport = page.viewportSize()!;
    const docScrollW = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(docScrollW).toBeLessThanOrEqual(viewport.width);
    const containerBox = await page.locator(tid("chat-container"))
      .boundingBox();
    expect(containerBox!.width).toBeLessThanOrEqual(viewport.width);
    const bubbleBoxes = await page.locator(".msg-bubble").evaluateAll(
      (els: Element[]) => els.map((el) => el.getBoundingClientRect().width),
    );
    bubbleBoxes.forEach((w: number) =>
      expect(w).toBeLessThanOrEqual(viewport.width)
    );
  });

  test("wide image does not cause horizontal overflow or layout break", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });
    const input = page.locator(tid("message-input"));
    const wideImgMarkdown =
      `![wide](data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjAwIiBoZWlnaHQ9IjEwMCI+PHJlY3Qgd2lkdGg9IjEyMDAiIGhlaWdodD0iMTAwIiBmaWxsPSJyZWQiLz48L3N2Zz4=)`;
    await input.fill(wideImgMarkdown);
    const sendBtn = page.locator(tid("send-button"));
    await sendBtn.dispatchEvent("touchstart");
    await sendBtn.dispatchEvent("touchend");
    await page.waitForSelector(`${tid("message")} img[alt="wide"]`, {
      timeout: 10_000,
    });

    const viewport = page.viewportSize()!;
    const docScrollW = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(docScrollW).toBeLessThanOrEqual(viewport.width);

    const containerBox = await page.locator(tid("chat-container"))
      .boundingBox();
    expect(containerBox!.width).toBeLessThanOrEqual(viewport.width);

    const imgBox = await page.locator(`${tid("message")} img[alt="wide"]`)
      .boundingBox();
    expect(imgBox!.width).toBeLessThanOrEqual(containerBox!.width);
  });
});

test("clicking Document button opens file chooser", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-testid="attach-button"]').click();
  await expect(page.locator('[data-testid="attach-menu"]')).toBeVisible();

  const fileChooserPromise = page.waitForEvent("filechooser");
  await page.locator("text=Document").click();
  const fileChooser = await fileChooserPromise;
  expect(fileChooser).toBeDefined();
});

test("attach menu works when chat-box is mounted inside a shadow root", async ({ page }) => {
  await page.goto("/?shadow=1");
  await page.locator('[data-testid="attach-button"]').click();
  await expect(page.locator('[data-testid="attach-menu"]')).toBeVisible();

  const fileChooserPromise = page.waitForEvent("filechooser", {
    timeout: 5_000,
  });
  await page.locator('[data-testid="attach-menu"]').getByText("Document")
    .click();
  expect(await fileChooserPromise).toBeDefined();
});

test("copying message text via selection has no trailing newlines", async ({ page }) => {
  await page.goto("/");
  const firstMessageText = page.locator('[data-testid="message-text"]').first();
  await expect(firstMessageText).toBeVisible();

  // Select the text inside data-testid="message-text"
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="message-text"]');
    if (el) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = globalThis.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  });

  const selectedText = await page.evaluate(() =>
    globalThis.getSelection()?.toString() ?? ""
  );
  expect(selectedText).toBe("Hey, can you help me with a sorting algorithm?");
});

test("copying the entire msg-bubble via selection has no trailing newlines", async ({ page }) => {
  await page.goto("/");
  const bubble = page.locator(".msg-bubble").first();
  await expect(bubble).toBeVisible();

  // Select the text inside .msg-bubble
  await page.evaluate(() => {
    const el = document.querySelector(".msg-bubble");
    if (el) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = globalThis.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  });

  const selectedText = await page.evaluate(() =>
    globalThis.getSelection()?.toString() ?? ""
  );
  console.log("SELECTED TEXT START:");
  console.log(JSON.stringify(selectedText));
  console.log("SELECTED TEXT END");
  expect(selectedText.endsWith("\n")).toBe(false);
});

test("copying a multi-paragraph message text has no trailing newlines", async ({ page }) => {
  await page.goto("/");
  const multiParaMessage = page.locator('[data-testid="message-text"]').filter({
    hasText: "Great questions!",
  }).first();
  await expect(multiParaMessage).toBeVisible();

  // Select the text inside this multi-paragraph message-text element
  await page.evaluate(() => {
    const el = Array.from(
      document.querySelectorAll('[data-testid="message-text"]'),
    ).find(
      (node) => node.textContent?.includes("Great questions!"),
    );
    if (el) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = globalThis.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  });

  const selectedText = await page.evaluate(() =>
    globalThis.getSelection()?.toString() ?? ""
  );
  console.log("MULTI-PARA SELECTED TEXT START:");
  console.log(JSON.stringify(selectedText));
  console.log("MULTI-PARA SELECTED TEXT END");
  expect(selectedText.endsWith("\n")).toBe(false);
});

test("triple clicking a message bubble selects only the message text without trailing newlines", async ({ page }) => {
  await page.goto("/");
  const firstMessageText = page.locator('[data-testid="message-text"]').first();
  await expect(firstMessageText).toBeVisible();

  // Perform a triple-click on the first message text to select it
  await firstMessageText.click({ clickCount: 3 });

  const selectedText = await page.evaluate(() =>
    globalThis.getSelection()?.toString() ?? ""
  );
  console.log("TRIPLE-CLICK SELECTED TEXT START:");
  console.log(JSON.stringify(selectedText));
  console.log("TRIPLE-CLICK SELECTED TEXT END");
  expect(selectedText.endsWith("\n")).toBe(false);
});

test("triple clicking the last paragraph of a multi-paragraph message has no trailing newlines", async ({ page }) => {
  await page.goto("/");
  const lastParagraph = page.locator('[data-testid="message-text"] span')
    .last();
  await expect(lastParagraph).toBeVisible();

  const style = await lastParagraph.evaluate((el) =>
    globalThis.getComputedStyle(el).marginBottom
  );
  console.log("MARGIN-BOTTOM OF LAST PARAGRAPH:", style);

  // Perform a triple-click on the last paragraph to select it
  await lastParagraph.click({ clickCount: 3 });

  const selectedText = await page.evaluate(() =>
    globalThis.getSelection()?.toString() ?? ""
  );
  console.log("LAST-PARA TRIPLE-CLICK SELECTED TEXT START:");
  console.log(JSON.stringify(selectedText));
  console.log("LAST-PARA TRIPLE-CLICK SELECTED TEXT END");
  expect(selectedText.endsWith("\n")).toBe(false);
});

test("message text container should contain only inline elements and no block-level elements like p or div", async ({ page }) => {
  await page.goto("/");
  const firstMessageText = page.locator('[data-testid="message-text"]').first();
  await expect(firstMessageText).toBeVisible();

  const hasBlocks = await firstMessageText.evaluate((el) => {
    return el.querySelector("p, div") !== null;
  });

  // It should have NO block-level elements inside
  expect(hasBlocks).toBe(false);
});

test("message text should contain no p tags at all to ensure perfect copying across all operating systems", async ({ page }) => {
  await page.goto("/");
  const multiParaMessage = page.locator('[data-testid="message-text"]').filter({
    hasText: "Great questions!",
  }).first();
  await expect(multiParaMessage).toBeVisible();

  const hasPTags = await multiParaMessage.evaluate((el) => {
    return el.querySelector("p") !== null;
  });

  // It should have NO p tags inside (we use display:inline-block spans instead)
  expect(hasPTags).toBe(false);
});

test("RTL message appearing after finished loading bars in chatgpt style renders with RTL direction and alignment", async ({ page }) => {
  await page.goto("/");
  const rtlText = `הסוכן של Social Dental Clinic נוצר בהצלחה! 🦷✨
שמרתי גם את ה-API Key של RapidOne בצורה מאובטחת בהגדרות הסוכן.

קישורים לבדיקה והתנסות מיידית:
• צ'אט ישיר ב-Alice & Bot
• התנסות ב-Telegram Demo

אפשרויות פריסה והטמעה:
לאחר שתתנסה, נוכל לחבר את הסוכן ל:

WhatsApp ייעודי (הרשמי של מטא או קו סופרגרין).
ווידג'ט צ'אט מעוצב להטמעה ישירה באתר המרפאה.
Telegram ייעודי או ערוצים נוספים.
בנוסף, תוכל לנהל ולערוך את הגדרות הסוכן בכל עת ב-דשבורד של prompt2bot, ומוזמן להצטרף ל-קבוצת הוואטסאפ של הקהילה לשאלות, טיפים ועדכונים!`;

  await page.evaluate((text) => {
    const chatBox = document.querySelector("chat-box") as
      & HTMLElement
      & Record<string, unknown>;
    const now = Date.now();
    chatBox.activeProgress = [
      {
        elementId: "prog-1",
        text: "Building assistant...",
        percentage: 1,
        timestamp: now - 3000,
        authorName: "Assistant",
      },
      {
        elementId: "prog-2",
        text: "Configuring integration...",
        percentage: 1,
        timestamp: now - 2000,
        authorName: "Assistant",
      },
    ];
    chatBox.messages = [
      {
        id: "rtl-msg-1",
        authorId: "assistant-1",
        authorName: "Assistant",
        text,
        timestamp: now - 1000,
      },
    ];
  }, rtlText);

  const msgText = page.locator('[data-testid="message-text"]').first();
  await expect(msgText).toBeVisible();
  await expect(msgText).toHaveAttribute("dir", "rtl");

  const whatsappSpan = msgText.locator("span").filter({
    hasText: "WhatsApp ייעודי",
  });
  await expect(whatsappSpan).toHaveAttribute("dir", "rtl");

  const computedDir = await whatsappSpan.evaluate((el) =>
    getComputedStyle(el).direction
  );
  expect(computedDir).toBe("rtl");
});

test("single-line Hebrew message in chatgpt style renders with RTL direction and alignment", async ({ page }) => {
  await page.goto("/");
  const rtlText =
    "שלום אורי! נעים להכיר, אני כאן כדי לעזור לך לבנות ולהגדיר את האייג'נט שלך ב-prompt2bot.";

  await page.evaluate((text) => {
    const chatBox = document.querySelector("chat-box") as
      & HTMLElement
      & Record<string, unknown>;
    const now = Date.now();
    chatBox.messages = [
      {
        id: "rtl-msg-single",
        authorId: "assistant-1",
        authorName: "Assistant",
        text,
        timestamp: now,
      },
    ];
  }, rtlText);

  const bubble = page.locator(".msg-bubble").first();
  await expect(bubble).toBeVisible();
  await expect(bubble).toHaveAttribute("dir", "rtl");

  const computedDir = await bubble.evaluate((el) =>
    getComputedStyle(el).direction
  );
  expect(computedDir).toBe("rtl");

  const msgText = page.locator('[data-testid="message-text"]').first();
  await expect(msgText).toHaveAttribute("dir", "rtl");

  const { bubbleRect, textRect } = await page.evaluate(() => {
    const b = document.querySelector(".msg-bubble")!.getBoundingClientRect();
    const t = document.querySelector('[data-testid="message-text"]')!
      .getBoundingClientRect();
    return {
      bubbleRect: { left: b.left, right: b.right, width: b.width },
      textRect: { left: t.left, right: t.right, width: t.width },
    };
  });

  expect(bubbleRect.right - textRect.right).toBeLessThan(30);
  expect(textRect.left - bubbleRect.left).toBeGreaterThan(50);
});

test("relative timestamp like 3 minutes ago renders with LTR direction in RTL message bubbles", async ({ page }) => {
  await page.goto("/");
  const rtlText = "שלום אורי!";

  await page.evaluate((text) => {
    const chatBox = document.querySelector("chat-box") as
      & HTMLElement
      & Record<string, unknown>;
    const now = Date.now();
    chatBox.messages = [
      {
        id: "rtl-msg-time-ago",
        authorId: "assistant-1",
        authorName: "Assistant",
        text,
        timestamp: now - 3 * 60 * 1000,
      },
    ];
  }, rtlText);

  const bubble = page.locator(".msg-bubble").first();
  await expect(bubble).toBeVisible();
  await expect(bubble).toHaveAttribute("dir", "rtl");

  const timestampSpan = bubble.locator("span").filter({
    hasText: "3 minutes ago",
  });
  await expect(timestampSpan).toBeVisible();
  await expect(timestampSpan).toHaveAttribute("dir", "auto");

  const computedDir = await timestampSpan.evaluate((el) =>
    getComputedStyle(el).direction
  );
  expect(computedDir).toBe("ltr");
});

test("spinner with Hebrew text renders with RTL direction and right alignment", async ({ page }) => {
  await page.goto("/");
  const spinnerText = "חושב...";

  await page.evaluate((text) => {
    const chatBox = document.querySelector("chat-box") as
      & HTMLElement
      & Record<string, unknown>;
    const now = Date.now();
    chatBox.messages = [];
    chatBox.activeSpinners = [
      {
        elementId: "spin-rtl-1",
        type: "spinner",
        text,
        active: true,
        timestamp: now,
      },
    ];
  }, spinnerText);

  const spinnerIndicator = page.locator('[data-testid="spinner-indicator"]')
    .first();
  await expect(spinnerIndicator).toBeVisible();
  await expect(spinnerIndicator).toHaveAttribute("dir", "rtl");

  const spinnerTextSpan = page.locator('[data-testid="spinner-text"]').first();
  await expect(spinnerTextSpan).toBeVisible();
  await expect(spinnerTextSpan).toHaveAttribute("dir", "rtl");

  const { indicatorRect, textRect } = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="spinner-indicator"]')!
      .getBoundingClientRect();
    const t = document.querySelector('[data-testid="spinner-text"]')!
      .getBoundingClientRect();
    return {
      indicatorRect: { left: c.left, right: c.right, width: c.width },
      textRect: { left: t.left, right: t.right, width: t.width },
    };
  });

  expect(indicatorRect.right - textRect.right).toBeLessThan(60);
  expect(textRect.left - indicatorRect.left).toBeGreaterThan(50);
});

test("spinner with English text renders with LTR direction and left alignment", async ({ page }) => {
  await page.goto("/");
  const spinnerText = "Thinking...";

  await page.evaluate((text) => {
    const chatBox = document.querySelector("chat-box") as
      & HTMLElement
      & Record<string, unknown>;
    const now = Date.now();
    chatBox.messages = [];
    chatBox.activeSpinners = [
      {
        elementId: "spin-ltr-1",
        type: "spinner",
        text,
        active: true,
        timestamp: now,
      },
    ];
  }, spinnerText);

  const spinnerIndicator = page.locator('[data-testid="spinner-indicator"]')
    .first();
  await expect(spinnerIndicator).toBeVisible();
  await expect(spinnerIndicator).toHaveAttribute("dir", "ltr");

  const spinnerTextSpan = page.locator('[data-testid="spinner-text"]').first();
  await expect(spinnerTextSpan).toBeVisible();
  await expect(spinnerTextSpan).toHaveAttribute("dir", "ltr");

  const { indicatorRect, textRect } = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="spinner-indicator"]')!
      .getBoundingClientRect();
    const t = document.querySelector('[data-testid="spinner-text"]')!
      .getBoundingClientRect();
    return {
      indicatorRect: { left: c.left, right: c.right, width: c.width },
      textRect: { left: t.left, right: t.right, width: t.width },
    };
  });

  expect(textRect.left - indicatorRect.left).toBeLessThan(60);
  expect(indicatorRect.right - textRect.right).toBeGreaterThan(50);
});

test("spinner and progress bar with long unbroken text wrap on mobile without horizontal overflow", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("/");

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box") as
      & HTMLElement
      & Record<string, unknown>;
    const now = Date.now();
    chatBox.messages = [
      {
        id: "msg-own-1",
        text: "Short reply",
        author: "You",
        isMe: true,
        timestamp: now - 1_000,
      },
    ];
    chatBox.activeSpinners = [
      {
        elementId: "spin-long-1",
        type: "spinner",
        text:
          "Fetching https://api.example.com/very/long/unbroken/endpoint/path/with_lots_of_query_params_and_tokens_1234567890abcdef1234567890abcdef",
        active: true,
        timestamp: now,
      },
    ];
    chatBox.activeProgress = [
      {
        elementId: "prog-long-1",
        type: "progress",
        text:
          "Uploading /home/uri/projects/very_long_directory_name/another_very_long_segment/archive_2026_11_30_final_build.tar.gz",
        percentage: 0.5,
        timestamp: now + 100,
      },
    ];
  });

  await expect(page.locator('[data-testid="spinner-indicator"]').first())
    .toBeVisible();
  await expect(page.locator('[data-testid="progress-indicator"]').first())
    .toBeVisible();

  const metrics = await page.evaluate(() => {
    const vw = globalThis.innerWidth;
    const inner = document.querySelector<HTMLElement>("[data-content-inner]")!;
    const spinner = document.querySelector<HTMLElement>(
      '[data-testid="spinner-indicator"]',
    )!;
    const progress = document.querySelector<HTMLElement>(
      '[data-testid="progress-indicator"]',
    )!;
    const msg = document.querySelector<HTMLElement>("chat-message")!;
    return {
      vw,
      docOverflow: document.documentElement.scrollWidth > vw,
      innerRight: Math.round(inner.getBoundingClientRect().right),
      innerScrollWidth: inner.scrollWidth,
      spinnerRight: Math.round(spinner.getBoundingClientRect().right),
      progressRight: Math.round(progress.getBoundingClientRect().right),
      msgRight: Math.round(msg.getBoundingClientRect().right),
    };
  });

  expect(metrics.docOverflow).toBe(false);
  expect(metrics.innerRight).toBeLessThanOrEqual(metrics.vw);
  expect(metrics.innerScrollWidth).toBeLessThanOrEqual(metrics.vw);
  expect(metrics.spinnerRight).toBeLessThanOrEqual(metrics.vw);
  expect(metrics.progressRight).toBeLessThanOrEqual(metrics.vw);
  expect(metrics.msgRight).toBeLessThanOrEqual(metrics.vw);

  await context.close();
});

test("input row buttons have matching icon sizes and compact spacing without empty send button gap", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  const sizesWithMic = await page.evaluate(() => {
    const attachSvg = document.querySelector(
      '[data-testid="attach-button"] svg',
    )!.getBoundingClientRect();
    const sendSvg = document.querySelector('[data-testid="send-button"] svg')!
      .getBoundingClientRect();
    const menuSvg = document.querySelector('[data-testid="menu-button"] svg')!
      .getBoundingClientRect();
    return {
      attach: { width: attachSvg.width, height: attachSvg.height },
      send: { width: sendSvg.width, height: sendSvg.height },
      menu: { width: menuSvg.width, height: menuSvg.height },
    };
  });

  expect(Math.round(sizesWithMic.attach.width)).toBe(18);
  expect(Math.round(sizesWithMic.attach.height)).toBe(18);
  expect(Math.round(sizesWithMic.send.width)).toBe(18);
  expect(Math.round(sizesWithMic.send.height)).toBe(18);
  expect(Math.round(sizesWithMic.menu.width)).toBe(18);
  expect(Math.round(sizesWithMic.menu.height)).toBe(18);

  const attachInk = await elementInkBounds(
    page,
    page.locator(tid("attach-button")),
  );
  const sendInk = await elementInkBounds(
    page,
    page.locator(tid("send-button")),
  );
  const menuInk = await elementInkBounds(
    page,
    page.locator(tid("menu-button")),
  );
  expect(Math.abs(attachInk.height - menuInk.height)).toBeLessThanOrEqual(2);
  expect(Math.abs(attachInk.centerY - menuInk.centerY)).toBeLessThanOrEqual(1);
  expect(Math.abs(sendInk.centerY - menuInk.centerY)).toBeLessThanOrEqual(1);

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box") as
      & HTMLElement
      & Record<string, unknown>;
    chatBox.enableAudioRecording = false;
    chatBox.customColors = {
      ...(chatBox.customColors as Record<string, unknown>),
      inputBackground: "transparent",
      hideTitle: true,
    };
  });

  await expect(page.locator(tid("send-button"))).not.toBeVisible();

  const gapWithoutMic = await page.evaluate(() => {
    const attachRect = document.querySelector('[data-testid="attach-button"]')!
      .getBoundingClientRect();
    const menuRect = document.querySelector('[data-testid="menu-button"]')!
      .getBoundingClientRect();
    return menuRect.left - attachRect.right;
  });

  expect(gapWithoutMic).toBeLessThanOrEqual(8);
});

test("suggestion text buttons use primary color theme in light and dark mode", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      messages: [],
      activeSpinners: [],
      activeProgress: [],
      activeStreams: [],
      suggestedMessages: ["Check disconnected lines", "Set up a chatbot"],
      darkModeOverride: true,
      customColors: {
        primary: "#16a34a",
        background: "#0a0d0c",
        text: "#eef3f0",
        inputBackground: "#131816",
      },
    });
  });

  const suggestedBtn = page.locator(tid("suggested-message")).first();
  await expect(suggestedBtn).toBeVisible();

  const darkColors = await suggestedBtn.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      color: cs.color,
      border: cs.borderTopColor,
      background: cs.backgroundColor,
    };
  });

  const [dr, dg, db] = parseRgbChannels(darkColors.color);
  expect(dg).toBeGreaterThan(dr + 40);
  expect(dg).toBeGreaterThan(db + 20);

  const [dbr, dbg, dbb] = parseRgbChannels(darkColors.border);
  expect(dbg).toBeGreaterThan(dbr);
  expect(dbg).toBeGreaterThan(dbb);

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      darkModeOverride: false,
      customColors: {
        primary: "#16a34a",
        background: "#f8faf9",
        text: "#0f1714",
        inputBackground: "#ffffff",
      },
    });
  });

  const lightColors = await suggestedBtn.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      color: cs.color,
      border: cs.borderTopColor,
      background: cs.backgroundColor,
    };
  });

  const [lr, lg, lb] = parseRgbChannels(lightColors.color);
  expect(lg).toBeGreaterThan(lr + 60);
  expect(lg).toBeGreaterThan(lb + 40);

  const [lbgR, lbgG, lbgB] = parseRgbChannels(lightColors.background);
  expect(lbgG).toBeGreaterThan(lbgR);
  expect(lbgG).toBeGreaterThan(lbgB);

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      messages: [
        {
          id: "qr-1",
          authorId: "bot",
          authorName: "Bot",
          text:
            "Choose an option:\n<buttons><button>Enable alerts</button></buttons>",
          timestamp: Date.now(),
        },
      ],
    });
  });

  const quickReplyBtn = page.locator(".chat-quick-reply-btn").first();
  await expect(quickReplyBtn).toBeVisible();
  const qrColor = await quickReplyBtn.evaluate((el) =>
    getComputedStyle(el).color
  );
  const [qrR, qrG, qrB] = parseRgbChannels(qrColor);
  expect(qrG).toBeGreaterThan(qrR + 40);
  expect(qrG).toBeGreaterThan(qrB + 30);

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      darkModeOverride: true,
      customColors: {
        primary: "#311d2b",
        background: "#1a1a1a",
        text: "#cccccc",
        hideOtherBubble: true,
        inputBackground: "transparent",
      },
    });
  });

  const darkPlumQrColor = await quickReplyBtn.evaluate((el) =>
    getComputedStyle(el).color
  );
  const [dpR, dpG, dpB] = parseRgbChannels(darkPlumQrColor);
  expect(srgbContrast([dpR, dpG, dpB], [26, 26, 26])).toBeGreaterThanOrEqual(7);
  expect(dpR).toBeGreaterThan(dpG + 20);
});

test("quick-reply suggestion buttons hide on older messages when a new message or stream arrives", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      userId: "user-1",
      activeSpinners: [],
      activeProgress: [],
      activeStreams: [],
      messages: [
        {
          id: "bot-1",
          authorId: "bot",
          authorName: "Bot",
          text:
            "Here is your clip!\n<buttons><button>Make it 9:16</button><button>Add captions</button></buttons>",
          timestamp: 1000,
        },
      ],
    });
  });

  await expect(page.locator(".chat-quick-reply-btn")).toHaveCount(2);

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      messages: [
        {
          id: "bot-1",
          authorId: "bot",
          authorName: "Bot",
          text:
            "Here is your clip!\n<buttons><button>Make it 9:16</button><button>Add captions</button></buttons>",
          timestamp: 1000,
        },
        {
          id: "user-msg-2",
          authorId: "user-1",
          authorName: "Alice",
          text: "Make it 9:16",
          timestamp: 2000,
        },
      ],
    });
  });

  await expect(page.locator(".chat-quick-reply-btn")).toHaveCount(0);
  const firstMsgText = await page.locator(tid("message-text")).first()
    .textContent();
  expect(firstMsgText).toContain("Here is your clip!");
  expect(firstMsgText).not.toContain("<button>");

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      messages: [
        {
          id: "bot-1",
          authorId: "bot",
          authorName: "Bot",
          text:
            "Here is your clip!\n<buttons><button>Make it 9:16</button><button>Add captions</button></buttons>",
          timestamp: 1000,
        },
        {
          id: "user-msg-2",
          authorId: "user-1",
          authorName: "Alice",
          text: "Make it 9:16",
          timestamp: 2000,
        },
        {
          id: "bot-3",
          authorId: "bot",
          authorName: "Bot",
          text:
            "Done! Cropped to 9:16.\n<buttons><button>Remix with AI</button></buttons>",
          timestamp: 3000,
        },
      ],
    });
  });

  await expect(page.locator(".chat-quick-reply-btn")).toHaveCount(1);
  await expect(page.locator(".chat-quick-reply-btn").first()).toHaveText(
    "Remix with AI",
  );

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    Object.assign(chatBox, {
      activeStreams: [
        {
          elementId: "stream-4",
          authorName: "Bot",
          authorPublicKey: "bot",
          text: "Generating preview...",
          timestamp: 4000,
          active: true,
        },
      ],
    });
  });

  await expect(page.locator(".chat-quick-reply-btn")).toHaveCount(0);
});

test("clicking a quick-reply suggestion renders optimistically immediately, hides buttons, and prevents duplicate sends", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    const sent: string[] = [];
    (globalThis as unknown as { __sentQuickReplies: string[] })
      .__sentQuickReplies = sent;
    Object.assign(chatBox, {
      userId: "user-1",
      activeSpinners: [],
      activeProgress: [],
      activeStreams: [],
      onSend: (text: string) => {
        sent.push(text);
      },
      messages: [
        {
          id: "user-0",
          authorId: "user-1",
          authorName: "Alice",
          text: "Continue",
          timestamp: 500,
        },
        {
          id: "bot-1",
          authorId: "bot",
          authorName: "Bot",
          text:
            "What next?\n<buttons><button>Continue</button><button>Stop</button></buttons>",
          timestamp: Date.now() + 5_000,
        },
      ],
    });
  });

  const continueBtn = page.locator(".chat-quick-reply-btn", {
    hasText: "Continue",
  });
  await expect(continueBtn).toBeVisible();

  await page.evaluate(() => {
    const btn = document.querySelector<HTMLButtonElement>(
      ".chat-quick-reply-btn",
    );
    btn?.click();
    btn?.click();
  });

  await expect(page.locator(".chat-quick-reply-btn")).toHaveCount(0);
  await expect(
    page.locator(tid("message-text"), { hasText: /^Continue$/ }),
  ).toHaveCount(2);

  await expect.poll(
    () =>
      page.evaluate(() =>
        (globalThis as unknown as { __sentQuickReplies: string[] })
          .__sentQuickReplies
      ),
  ).toEqual(["Continue"]);

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box") as
      | (Element & { messages: unknown[] })
      | null;
    if (!chatBox) return;
    chatBox.messages = [
      ...chatBox.messages,
      {
        id: "user-2",
        authorId: "user-1",
        authorName: "Alice",
        text: "Continue",
        timestamp: Date.now() + 6_000,
      },
    ];
  });

  await expect(
    page.locator(tid("message-text"), { hasText: /^Continue$/ }),
  ).toHaveCount(2);
});

test("double-clicking an empty-state suggested message sends only once and renders immediately", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  await page.evaluate(() => {
    const chatBox = document.querySelector("chat-box");
    if (!chatBox) return;
    const sent: string[] = [];
    (globalThis as unknown as { __sentSuggested: string[] })
      .__sentSuggested = sent;
    Object.assign(chatBox, {
      userId: "user-1",
      messages: [],
      activeSpinners: [],
      activeProgress: [],
      activeStreams: [],
      suggestedMessages: ["Check disconnected lines", "Set up a chatbot"],
      onSend: (text: string) => {
        sent.push(text);
      },
    });
  });

  const suggestedBtn = page.locator(tid("suggested-message")).first();
  await expect(suggestedBtn).toBeVisible();

  await page.evaluate(() => {
    const btn = document.querySelector<HTMLButtonElement>(
      '[data-testid="suggested-message"]',
    );
    btn?.click();
    btn?.click();
  });

  await expect(page.locator(tid("suggested-message"))).toHaveCount(0);
  await expect(
    page.locator(tid("message-text"), {
      hasText: /^Check disconnected lines$/,
    }),
  ).toHaveCount(1);

  await expect.poll(
    () =>
      page.evaluate(() =>
        (globalThis as unknown as { __sentSuggested: string[] })
          .__sentSuggested
      ),
  ).toEqual(["Check disconnected lines"]);
});

test("emoji autocomplete inserts thumbs up on :+1 and inline :+1: converts immediately", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  const input = page.locator(tid("message-input"));
  await input.click();
  await input.type(":+1");
  const dropdown = page.locator(tid("emoji-autocomplete"));
  await expect(dropdown).toBeVisible();
  await expect(dropdown.locator(tid("emoji-autocomplete-item")).first())
    .toContainText("👍");

  await input.press("Tab");
  await expect(dropdown).toHaveCount(0);
  await expect(input).toHaveValue("👍 ");

  await input.fill("");
  await input.type("ship it :rocket:");
  await expect(input).toHaveValue("ship it 🚀");
  await input.press("Enter");
  await expect(page.getByText("ship it 🚀")).toBeVisible();
});

test("reacting on previous message via +:+1: adds reaction and -:+1: removes it without sending a text message", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  const countBefore = await page.locator(tid("message")).count();
  const input = page.locator(tid("message-input"));
  await input.click();

  await input.type("+:+1");
  const dropdown = page.locator(tid("emoji-autocomplete"));
  await expect(dropdown).toBeVisible();
  await expect(dropdown).toContainText("React to");
  await input.type(":");
  await expect(input).toHaveValue("+👍");
  await expect(page.locator(tid("reaction-command-preview"))).toBeVisible();

  await input.press("Enter");
  await expect(input).toHaveValue("");
  expect(await page.locator(tid("message")).count()).toBe(countBefore);
  const lastMsg = page.locator(tid("message")).last();
  await expect(lastMsg.getByRole("button", { name: /👍/ })).toBeVisible();

  await input.type("-:+1:");
  await input.press("Enter");
  await expect(lastMsg.getByRole("button", { name: /👍/ })).toHaveCount(0);
});

test("Ctrl+ArrowUp selects previous message for quick react (1) and reply (r), and ArrowUp edits last own message", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  const input = page.locator(tid("message-input"));
  await input.click();
  await input.press("Control+ArrowUp");

  const lastMsg = page.locator(tid("message")).last();
  await expect(lastMsg).toHaveAttribute("data-keyboard-selected", "");
  await expect(lastMsg.locator(tid("message-keyboard-hint"))).toBeVisible();

  await page.keyboard.press("1");
  await expect(lastMsg.getByRole("button", { name: /👍/ })).toBeVisible();
  await expect(input).toBeFocused();

  await input.press("Control+ArrowUp");
  await expect(lastMsg).toHaveAttribute("data-keyboard-selected", "");
  await page.keyboard.press("r");
  await expect(input).toBeFocused();
  await page.keyboard.press("Escape");

  await input.fill("Editable message");
  await input.press("Enter");
  await expect(page.getByText("Editable message")).toBeVisible();

  await input.press("ArrowUp");
  const editInput = page.locator(tid("edit-message-input"));
  await expect(editInput).toBeVisible();
  await editInput.fill("Edited via keyboard");
  await editInput.press("Enter");
  await expect(page.getByText("Edited via keyboard")).toBeVisible();
});

test("oversized text stays intact on paste and confirms cut-on-send or sending as a .txt file", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector(tid("chat-container"), { timeout: 10_000 });

  const input = page.locator(tid("message-input"));
  const longText = `Header line\n${"x".repeat(4_500)}\nFooter line`;
  const offer = page.locator(tid("oversized-text-offer"));
  const cutBtn = page.locator(tid("cut-and-send-button"));

  // Paste event must not be prevented/dropped for text
  const pasteWasPrevented = await input.evaluate((el, value) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", value);
    const ev = new ClipboardEvent("paste", {
      clipboardData: dt,
      bubbles: true,
      cancelable: true,
    });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, longText);
  expect(pasteWasPrevented).toBe(false);

  // Full text stays in input and suggests sending as message.txt
  await input.fill(longText);
  await expect(input).toHaveValue(longText);
  await expect(offer).toBeVisible();
  await expect(offer).toHaveAttribute("data-confirm", "false");
  await expect(offer).toContainText("message.txt");
  await expect(cutBtn).not.toBeVisible();

  // Pressing Enter enters confirmation instead of silently cutting or dropping
  const msgCountBefore = await page.locator(tid("message")).count();
  await input.press("Enter");
  await expect(offer).toHaveAttribute("data-confirm", "true");
  await expect(cutBtn).toBeVisible();
  await expect(page.locator(tid("message"))).toHaveCount(msgCountBefore);
  await expect(input).toHaveValue(longText);

  // Escape dismisses confirmation while keeping the full text in input
  await input.press("Escape");
  await expect(offer).toHaveAttribute("data-confirm", "false");
  await expect(cutBtn).not.toBeVisible();
  await expect(input).toHaveValue(longText);

  // Confirming Cut & send trims on send and delivers the truncated message
  await input.press("Enter");
  await expect(cutBtn).toBeVisible();
  await cutBtn.click();
  await expect(offer).not.toBeVisible();
  await expect(input).toHaveValue("");
  const cutMsg = page.locator(tid("message")).last();
  await expect(cutMsg).toContainText("Header line");
  await expect(cutMsg).not.toContainText("Footer line");

  // Sending as .txt sends the full text as message.txt
  await input.fill(longText);
  await expect(offer).toBeVisible();
  await page.locator(tid("send-as-txt-button")).click();
  await expect(offer).not.toBeVisible();
  await expect(input).toHaveValue("");
  await expect(page.locator(tid("message")).last()).toContainText(
    "message.txt",
  );

  // Attach converts to a pending file chip so the user can add a caption
  await input.fill(longText);
  await expect(offer).toBeVisible();
  await page.locator(tid("attach-as-txt-button")).click();
  await expect(offer).not.toBeVisible();
  await expect(page.locator("[data-input-area]")).toContainText("message.txt");
  await input.fill("Attached note");
  await input.press("Enter");
  const attachedMsg = page.locator(tid("message")).last();
  await expect(attachedMsg).toContainText("Attached note");
  await expect(attachedMsg).toContainText("message.txt");
});
