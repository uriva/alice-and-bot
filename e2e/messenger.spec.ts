import { expect, test } from "@playwright/test";
import {
  generateTestData,
  makeEncryptedMessage,
  type TestData,
} from "./mocks/test-data.ts";
import {
  clearStorage,
  elementInkBounds,
  injectMessengerCredentials,
  pollLocalStorage,
  pollLocalStorageNull,
  setupMessengerMocks,
  tid,
} from "./helpers.ts";

const isInViewport = async (
  page: import("@playwright/test").Page,
  locator: import("@playwright/test").Locator,
) => {
  const box = await locator.boundingBox();
  if (!box) return false;
  const viewport = page.viewportSize()!;
  return box.y >= 0 && box.y + box.height <= viewport.height && box.x >= 0 &&
    box.x + box.width <= viewport.width;
};

const expectLoadedImage = async (
  img: import("@playwright/test").Locator,
) => {
  await expect(img).toBeVisible({ timeout: 10_000 });
  await expect.poll(
    () =>
      img.evaluate((el) =>
        el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0
      ),
    { timeout: 10_000 },
  ).toBe(true);
};

test.describe("Messenger smoke", () => {
  test("landing page code example does not cause horizontal scroll on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    const codeBlock = page.locator("pre code.language-typescript").first();
    await expect(codeBlock).toBeVisible({ timeout: 15_000 });
    const scrollWidth = await page.evaluate(() =>
      document.documentElement.scrollWidth
    );
    const clientWidth = await page.evaluate(() =>
      document.documentElement.clientWidth
    );
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });

  test("landing page code block wraps on mobile without overflow", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    const pre = page.locator("pre").filter({
      has: page.locator("code.language-typescript"),
    }).first();
    await expect(pre).toBeVisible({ timeout: 15_000 });
    const { scrollable, whiteSpace } = await pre.evaluate((el) => ({
      scrollable: el.scrollWidth > el.clientWidth,
      whiteSpace: getComputedStyle(el).whiteSpace,
    }));
    expect(scrollable).toBe(false);
    expect(whiteSpace).toBe("pre-wrap");
  });

  test("chat page loads and shows name input in viewport without mocks", async ({ page }) => {
    await page.goto("/chat");
    const nameInput = page.locator("input").first();
    await expect(nameInput).toBeVisible({ timeout: 15_000 });
    expect(await isInViewport(page, nameInput)).toBe(true);
  });

  test("navigating from root to /chat via Messenger link loads chat", async ({ page }) => {
    await page.goto("/");
    const messengerLink = page.getByRole("link", { name: "Messenger" }).first();
    await expect(messengerLink).toBeVisible({ timeout: 15_000 });
    await messengerLink.click();
    const nameInput = page.locator("input").first();
    await expect(nameInput).toBeVisible({ timeout: 15_000 });
    expect(await isInViewport(page, nameInput)).toBe(true);
  });

  test("landing page scrolls after navigating back from /chat", async ({ page }) => {
    await page.goto("/");
    const messengerLink = page.getByRole("link", { name: "Messenger" }).first();
    await expect(messengerLink).toBeVisible({ timeout: 15_000 });
    await messengerLink.click();
    await expect(page.locator("input").first()).toBeVisible({
      timeout: 15_000,
    });
    await page.goBack();
    await expect(page.locator("h1").first()).toBeVisible({ timeout: 15_000 });
    const scrollable = await page.evaluate(() =>
      document.documentElement.scrollHeight >
        document.documentElement.clientHeight
    );
    expect(scrollable).toBe(true);
    const overflow = await page.evaluate(() => document.body.style.overflow);
    expect(overflow).not.toBe("hidden");
  });

  test("navigating from root to /chat with credentials shows conversations", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/");
    const messengerLink = page.getByRole("link", { name: "Messenger" }).first();
    await expect(messengerLink).toBeVisible({ timeout: 15_000 });
    await messengerLink.click();
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
  });
  test("dark mode toggled on landing page persists after navigating to /chat", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/");
    const headerToggle = page.getByRole("button", { name: /switch to dark/i });
    await expect(headerToggle).toBeVisible({ timeout: 15_000 });
    await headerToggle.click();
    await expect.poll(
      () =>
        page.evaluate(() =>
          document.documentElement.classList.contains("dark")
        ),
      { timeout: 3_000 },
    ).toBe(true);
    const messengerLink = page.getByRole("link", { name: "Messenger" }).first();
    await messengerLink.click();
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
    expect(
      await page.evaluate(() =>
        document.documentElement.classList.contains("dark")
      ),
    ).toBe(true);
    const chatToggle = page.getByRole("button", { name: /switch to light/i });
    await expect(chatToggle).toBeVisible({ timeout: 3_000 });
  });
});

let data: TestData;
const credKey = "alicebot_credentials";

test.beforeAll(async () => {
  data = await generateTestData();
});

test.describe("Messenger (landing /chat)", () => {
  test("login form renders for unauthenticated user", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await clearStorage(page, credKey);
    await page.goto("/chat");
    await expect(page.locator("input").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("entering name creates credentials and stores them", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await clearStorage(page, credKey);
    await page.goto("/chat");
    const nameInput = page.locator("input").first();
    await expect(nameInput).toBeVisible({ timeout: 15_000 });
    await nameInput.fill("TestUser");
    await nameInput.press("Enter");
    await pollLocalStorage(page, credKey).not.toBeNull();
    const stored = await page.evaluate(
      (k: string) => localStorage.getItem(k),
      credKey,
    );
    const parsed = JSON.parse(stored!);
    expect(parsed.publicSignKey).toBeTruthy();
    expect(parsed.privateSignKey).toBeTruthy();
  });

  test("authenticated user sees conversation list", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("clicking conversation opens chat with decrypted messages", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");
    const convo = page.getByText("Test Conversation").first();
    await expect(convo).toBeVisible({ timeout: 15_000 });
    await convo.click();
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
  });

  test("back navigation returns to conversation list", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");
    const convo = page.getByText("Test Conversation").first();
    await expect(convo).toBeVisible({ timeout: 15_000 });
    await convo.click();
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
    await page.goBack();
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test("dark mode toggle changes background", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
    const toggleBtn = page.getByRole("button", { name: /switch to dark/i });
    const bgBefore = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor
    );
    await toggleBtn.click();
    await expect.poll(
      () =>
        page.evaluate(() => getComputedStyle(document.body).backgroundColor),
      { timeout: 3_000 },
    ).not.toBe(bgBefore);
  });

  test("dark mode applies inside open conversation", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole("button", { name: /switch to dark/i }).click();
    await expect.poll(
      () =>
        page.evaluate(() =>
          document.documentElement.classList.contains("dark")
        ),
      { timeout: 3_000 },
    ).toBe(true);
    await page.getByText("Test Conversation").first().click();
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
    const chatBg = await page.locator(tid("chat-container")).evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    const r = parseInt(chatBg.match(/\d+/)?.[0] ?? "255");
    expect(r).toBeLessThan(50);
  });

  test("first /chat load in system dark mode keeps messenger shell dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.addInitScript(() => localStorage.removeItem("theme"));
    await page.goto("/chat");
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
    await expect.poll(
      () =>
        page.evaluate(() =>
          document.documentElement.classList.contains("dark")
        ),
      { timeout: 3_000 },
    ).toBe(true);
    const sidebarBg = await page.getByTitle("Messages").evaluate((button) =>
      getComputedStyle(button.parentElement!).backgroundColor
    );
    expect(sidebarBg).not.toBe("rgb(248, 247, 244)");
  });

  test("credentials persist across page reload", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
    await page.reload();
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("empty name input does not create identity", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await clearStorage(page, credKey);
    await page.goto("/chat");
    const nameInput = page.locator("input").first();
    await expect(nameInput).toBeVisible({ timeout: 15_000 });
    await nameInput.fill("");
    await nameInput.press("Enter");
    await pollLocalStorageNull(page, credKey);
  });

  test("desktop close button deselects conversation", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");
    const convo = page.getByText("Test Conversation").first();
    await expect(convo).toBeVisible({ timeout: 15_000 });
    await convo.click();
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
    const closeBtn = page.getByTestId("widget-close-button");
    await expect(closeBtn).toBeVisible({ timeout: 5_000 });
    await closeBtn.click();
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test("loading credentials from transfer URL does not show unauthenticated screen during fetch", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await clearStorage(page, credKey);
    await page.goto("/chat#transfer=delayed-relay:some-aes-key");

    // The name input / "We don't know you yet" should NOT be visible initially while transfer is in flight
    const nameInput = page.locator("input").first();
    await expect(nameInput).not.toBeVisible();

    // The login/unauthenticated text should NOT be visible
    await expect(page.getByText("We don't know you yet")).not.toBeVisible();

    // Eventually, it should time out / fail and recover to the name input screen
    await expect(nameInput).toBeVisible({ timeout: 15_000 });
  });

  test("mobile header back arrow and three dots are vertically aligned in light and dark mode and back arrow leads to all chats page", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto(`/chat?c=${encodeURIComponent(data.conversationId)}`);
    const backBtn = page.getByTestId("back-to-chats-button");
    const menuBtn = page.getByTestId("menu-button");
    const titleText = page.getByTestId("title-text");
    await expect(backBtn).toBeVisible({ timeout: 10_000 });
    await expect(menuBtn).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("widget-close-button")).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);

    const backBox = (await backBtn.boundingBox())!;
    const titleBox = (await titleText.boundingBox())!;
    expect(backBox.x).toBeLessThan(titleBox.x);

    const lightMenu = await elementInkBounds(page, menuBtn);
    const lightBack = await elementInkBounds(page, backBtn);
    expect(Math.abs(lightBack.centerY - lightMenu.centerY))
      .toBeLessThanOrEqual(
        0.5,
      );

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    const darkMenu = await elementInkBounds(page, menuBtn);
    const darkBack = await elementInkBounds(page, backBtn);
    expect(Math.abs(darkBack.centerY - darkMenu.centerY)).toBeLessThanOrEqual(
      0.5,
    );

    await backBtn.click();
    await expect(page.getByPlaceholder("Search chats...")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 10_000,
    });
    expect(new URL(page.url()).searchParams.get("c")).toBeNull();

    await context.close();
  });

  test("mobile messenger does not auto-focus input on open or conversation select, and preserves keyboard focus across app switches", async ({ browser }) => {
    const isInputFocused = (page: import("@playwright/test").Page) =>
      page.evaluate(() => {
        const el = document.activeElement;
        return el?.tagName === "TEXTAREA" || el?.tagName === "INPUT";
      });

    // 1. Portrait mobile direct open + search-to-chat transition + app switch focus preservation
    const portraitContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const portraitPage = await portraitContext.newPage();
    await setupMessengerMocks(portraitPage, data);
    await injectMessengerCredentials(portraitPage, data, credKey);
    await portraitPage.goto("/chat");
    const searchInput = portraitPage.getByPlaceholder("Search chats...");
    await expect(searchInput).toBeVisible({ timeout: 15_000 });
    expect(await isInputFocused(portraitPage)).toBe(false);

    await searchInput.focus();
    expect(await isInputFocused(portraitPage)).toBe(true);
    await portraitPage.getByText("Test Conversation").first().click();
    await expect(portraitPage.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
    expect(await isInputFocused(portraitPage)).toBe(false);

    // Switching away and returning while composer is focused preserves focus and does not resize viewport while hidden
    const msgInput = portraitPage.getByTestId("message-input");
    await msgInput.focus();
    expect(await isInputFocused(portraitPage)).toBe(true);
    const heightBeforeHide = await portraitPage.evaluate(() =>
      document.documentElement.style.getPropertyValue("--app-height")
    );
    await portraitPage.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
      globalThis.dispatchEvent(new Event("resize"));
      globalThis.dispatchEvent(new Event("pagehide"));
    });
    const heightWhileHidden = await portraitPage.evaluate(() =>
      document.documentElement.style.getPropertyValue("--app-height")
    );
    expect(heightWhileHidden).toBe(heightBeforeHide);
    await portraitPage.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
      globalThis.dispatchEvent(new Event("focus"));
    });
    expect(await isInputFocused(portraitPage)).toBe(true);
    await portraitContext.close();

    // 2. Landscape / wide touch device (>768px) must still not auto-focus message input
    const landscapeContext = await browser.newContext({
      viewport: { width: 844, height: 390 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const landscapePage = await landscapeContext.newPage();
    await setupMessengerMocks(landscapePage, data);
    await injectMessengerCredentials(landscapePage, data, credKey);
    await landscapePage.goto(
      `/chat?c=${encodeURIComponent(data.conversationId)}`,
    );
    await expect(landscapePage.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
    expect(await isInputFocused(landscapePage)).toBe(false);
    await landscapeContext.close();
  });

  test("opening /chat?c= from a notification renders pushed message from IndexedDB immediately even before WebSocket catches up", async ({ page }) => {
    const pushedText = "Instant notification reply before WS sync";
    const pushedCipher = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      pushedText,
    );
    const pushedEntry = {
      id: crypto.randomUUID(),
      payload: pushedCipher,
      timestamp: Date.now() + 10_000,
    };

    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.addInitScript(
      (seed: {
        conversationId: string;
        symKey: string;
        msg: { id: string; payload: string; timestamp: number };
      }) => {
        const req = indexedDB.open("alicebot_push_store", 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains("kv")) {
            req.result.createObjectStore("kv");
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("kv", "readwrite");
          const store = tx.objectStore("kv");
          store.put(seed.symKey, `conv_key:${seed.conversationId}`);
          store.put([seed.msg], `conv_msgs:${seed.conversationId}`);
          tx.oncomplete = () => db.close();
        };
      },
      {
        conversationId: data.conversationId,
        symKey: data.conversationKey,
        msg: pushedEntry,
      },
    );

    await page.goto(`/chat?c=${encodeURIComponent(data.conversationId)}`);
    const messageList = page.getByTestId("message-list");
    await expect(messageList.getByText(pushedText)).toBeVisible({
      timeout: 2_000,
    });
    await expect(messageList.getByText(data.messages[0].text)).toBeVisible({
      timeout: 5_000,
    });
    // Still visible after WS snapshot delivered older history without pushedEntry
    await expect(messageList.getByText(pushedText)).toBeVisible();
    await expect(page.getByTestId("conversation-last-message").first())
      .toHaveText(pushedText);
  });

  test("conversations list shows last message preview, live typing indicator, and updates on new message", async ({ page }) => {
    const { wsMock } = await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const preview = page.getByTestId("conversation-last-message").first();
    await expect(preview).toHaveText("You: Just building some E2E tests.", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("conversation-time").first()).toBeVisible();

    const typingAt = Date.now();
    wsMock.pushTypingSnapshot(typingAt);
    const typingIndicator = page.getByTestId("conversation-typing-indicator")
      .first();
    await expect(typingIndicator).toContainText("typing…", { timeout: 5_000 });
    await expect(preview).toHaveCount(0);

    const bobReply = "Awesome, let me know when it ships!";
    const bobCipher = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      bobReply,
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: bobCipher,
      timestamp: typingAt + 1_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(page.getByTestId("conversation-last-message").first())
      .toHaveText(bobReply, { timeout: 10_000 });
    await expect(page.getByTestId("conversation-typing-indicator")).toHaveCount(
      0,
    );
  });

  test("desktop keyboard shortcuts switch between threads with Alt+ArrowDown/ArrowUp while composer is focused", async ({ page }) => {
    const now = Date.now();
    await setupMessengerMocks(page, data, [
      { id: "conv-second", title: "Second Thread", updatedAt: now - 10_000 },
      { id: "conv-third", title: "Third Thread", updatedAt: now - 20_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Second Thread").first()).toBeVisible();
    await expect(page.getByText("Third Thread").first()).toBeVisible();

    await page.keyboard.press("Alt+ArrowDown");
    await expect(page.getByTestId("title-text")).toContainText(
      "Test Conversation",
      { timeout: 10_000 },
    );
    const input = page.getByTestId("message-input");
    await expect(input).toBeFocused({ timeout: 5_000 });

    await input.press("Alt+ArrowDown");
    await expect(page.getByTestId("title-text")).toContainText(
      "Second Thread",
      { timeout: 10_000 },
    );
    await expect(input).toBeFocused({ timeout: 5_000 });

    await input.press("Alt+ArrowDown");
    await expect(page.getByTestId("title-text")).toContainText("Third Thread", {
      timeout: 10_000,
    });

    await input.press("Alt+ArrowUp");
    await expect(page.getByTestId("title-text")).toContainText(
      "Second Thread",
      { timeout: 10_000 },
    );
  });

  test("desktop Ctrl+K opens centered command palette to search threads, and Ctrl+/ toggles shortcuts modal", async ({ page }) => {
    const now = Date.now();
    await setupMessengerMocks(page, data, [
      { id: "conv-alpha", title: "Alpha Project", updatedAt: now - 10_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    await expect(page.getByText("Alpha Project").first()).toBeVisible({
      timeout: 15_000,
    });

    await page.keyboard.press("Control+k");
    const palette = page.getByTestId("command-palette");
    await expect(palette).toBeVisible();
    const search = page.getByTestId("command-palette-input");
    await expect(search).toBeFocused();
    await search.fill("Alpha");
    await search.press("Enter");

    await expect(palette).toHaveCount(0);
    await expect(page.getByTestId("title-text")).toContainText(
      "Alpha Project",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("message-input")).toBeFocused({
      timeout: 5_000,
    });

    await page.keyboard.press("Control+/");
    await expect(page.getByTestId("shortcuts-modal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("shortcuts-modal")).toHaveCount(0);
    await expect(page.getByTestId("title-text")).toContainText("Alpha Project");
  });

  test("desktop Ctrl+K command palette searches folders, drills down with Enter, backs out with Backspace, and opens chats", async ({ page }) => {
    const now = Date.now();
    const workId = crypto.randomUUID();
    const personalId = crypto.randomUUID();
    await setupMessengerMocks(page, data, [
      { id: workId, title: "Work Sync", updatedAt: now - 10_000 },
      { id: personalId, title: "Weekend Plans", updatedAt: now - 20_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    await expect(page.locator(`[data-conversation-id="${workId}"]`))
      .toBeVisible({ timeout: 15_000 });

    // Create "Work" folder containing Test Conversation and Work Sync
    await page.getByTestId("new-folder-button").click();
    await page.getByTestId("folder-name-input").fill("Work");
    await page
      .locator(
        `[data-testid="folder-chat-option"][data-conversation-id="${data.conversationId}"]`,
      )
      .click();
    await page
      .locator(
        `[data-testid="folder-chat-option"][data-conversation-id="${workId}"]`,
      )
      .click();
    await page.getByTestId("save-folder-button").click();
    await expect(page.getByTestId("folder-modal")).toHaveCount(0);

    // Create "Personal" folder containing Weekend Plans
    await page.getByTestId("new-folder-button").click();
    await page.getByTestId("folder-name-input").fill("Personal");
    await page
      .locator(
        `[data-testid="folder-chat-option"][data-conversation-id="${personalId}"]`,
      )
      .click();
    await page.getByTestId("save-folder-button").click();
    await expect(page.getByTestId("folder-modal")).toHaveCount(0);

    // Return to All view
    await page.getByTestId("folder-tab-all").click();

    // Sidebar search also finds matching folders
    const sidebarSearch = page.getByTestId("chat-search-input");
    await sidebarSearch.fill("Personal");
    await expect(
      page.getByTestId("folder-list-item").filter({ hasText: "Personal" }),
    ).toBeVisible();
    await sidebarSearch.fill("");

    // Ctrl+K opens centered command palette
    await page.keyboard.press("Control+k");
    const palette = page.getByTestId("command-palette");
    await expect(palette).toBeVisible();
    const dialogBox = (await palette.getByRole("dialog").boundingBox())!;
    const viewport = page.viewportSize()!;
    const dialogCenterX = dialogBox.x + dialogBox.width / 2;
    expect(Math.abs(dialogCenterX - viewport.width / 2)).toBeLessThan(24);

    // Search for "Work" -> folder is highlighted first
    const input = page.getByTestId("command-palette-input");
    await expect(input).toBeFocused();
    await input.fill("Work");
    const firstItem = palette.getByTestId("command-palette-item").first();
    await expect(firstItem).toHaveAttribute("data-palette-kind", "folder");
    await expect(firstItem).toHaveAttribute("data-highlighted", "true");
    await expect(firstItem).toContainText("Work");

    // Enter drills down into the Work folder's conversations
    await input.press("Enter");
    await expect(palette.getByTestId("command-palette-folder-chip"))
      .toContainText("Work");
    await expect(input).toHaveValue("");
    await expect(
      palette.locator(
        `[data-testid="command-palette-item"][data-conversation-id="${workId}"]`,
      ),
    ).toBeVisible();
    await expect(
      palette.locator(
        `[data-testid="command-palette-item"][data-conversation-id="${data.conversationId}"]`,
      ),
    ).toBeVisible();
    await expect(
      palette.locator(
        `[data-testid="command-palette-item"][data-conversation-id="${personalId}"]`,
      ),
    ).toHaveCount(0);

    // Filter inside drilled folder
    await input.fill("Test");
    await expect(palette.getByTestId("command-palette-item")).toHaveCount(1);
    await expect(
      palette.locator(
        `[data-testid="command-palette-item"][data-conversation-id="${data.conversationId}"]`,
      ),
    ).toBeVisible();

    // Clear + Backspace pops back to root with Work folder highlighted
    await input.fill("");
    await input.press("Backspace");
    await expect(palette.getByTestId("command-palette-folder-chip"))
      .toHaveCount(0);
    await expect(
      palette.locator(
        `[data-testid="command-palette-item"][data-palette-kind="folder"][data-highlighted="true"]`,
      ),
    ).toContainText("Work");

    // Enter drills back in, filter to Work Sync, Enter opens conversation and focuses composer
    await input.press("Enter");
    await expect(palette.getByTestId("command-palette-folder-chip"))
      .toContainText("Work");
    await input.fill("Sync");
    await input.press("Enter");

    await expect(palette).toHaveCount(0);
    await expect(page.getByTestId("title-text")).toContainText("Work Sync", {
      timeout: 10_000,
    });
    await expect(page.getByTestId("message-input")).toBeFocused({
      timeout: 5_000,
    });

    // Clicking the sidebar Ctrl K button opens palette, Ctrl+K toggles it closed
    await page.getByTestId("open-command-palette-button").click();
    await expect(palette).toBeVisible();
    await page.keyboard.press("Control+k");
    await expect(palette).toHaveCount(0);
  });

  test("ArrowUp edits the newest own message and Ctrl+ArrowUp selects the newest message", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    await page.getByText("Test Conversation").first().click();
    await expect(
      page.getByTestId("message-list").getByText(
        "Just building some E2E tests.",
      ),
    ).toBeVisible({
      timeout: 15_000,
    });

    const input = page.getByTestId("message-input");
    await input.click();
    await input.press("ArrowUp");

    const editInput = page.getByTestId("edit-message-input");
    await expect(editInput).toBeVisible();
    await expect(editInput).toHaveValue("Just building some E2E tests.");

    await editInput.press("Escape");
    await expect(input).toBeFocused();

    await input.press("Control+ArrowUp");
    const lastMsg = page.getByTestId("message").last();
    await expect(lastMsg).toHaveAttribute("data-keyboard-selected", "");
    await expect(lastMsg).toContainText("Just building some E2E tests.");
  });

  test("WhatsApp-style unread count badges, tab title, in-chat unread divider, and mark-as-unread dot", async ({ page }) => {
    const { wsMock } = await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const row = page.locator(`[data-conversation-id="${data.conversationId}"]`);
    await expect(row.getByTestId("conversation-last-message")).toHaveText(
      "You: Just building some E2E tests.",
      { timeout: 15_000 },
    );

    // Initial load must not show false-positive unread badges
    await expect(row.getByTestId("conversation-unread-badge")).toHaveCount(0);
    await expect(page.getByTestId("nav-unread-badge")).toHaveCount(0);
    await expect(page).toHaveTitle("Messenger - Alice&Bot");

    const baseTs = Date.now() + 5_000;
    const msg1 = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "First unread ping",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: msg1,
      timestamp: baseTs,
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(row.getByTestId("conversation-unread-badge")).toHaveText("1", {
      timeout: 10_000,
    });
    await expect(page.getByTestId("nav-unread-badge")).toHaveText("1");
    await expect(page).toHaveTitle("(1) Messenger - Alice&Bot");

    const msg2 = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "Second unread ping",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: msg2,
      timestamp: baseTs + 1_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(row.getByTestId("conversation-unread-badge")).toHaveText("2", {
      timeout: 10_000,
    });
    await expect(page.getByTestId("nav-unread-badge")).toHaveText("1");
    await expect(page).toHaveTitle("(1) Messenger - Alice&Bot");

    // Opening the unread conversation clears badges and shows the in-chat unread divider
    await row.locator("button").first().click();
    await expect(row.getByTestId("conversation-unread-badge")).toHaveCount(0);
    await expect(page.getByTestId("nav-unread-badge")).toHaveCount(0);
    await expect(page).toHaveTitle("Messenger - Alice&Bot");
    await expect(page.getByTestId("unread-messages-divider")).toContainText(
      "2 unread messages",
      { timeout: 10_000 },
    );

    // Sending a message clears the in-chat unread divider
    const input = page.getByTestId("message-input");
    await input.fill("Seen and replying!");
    await input.press("Enter");
    await expect(page.getByTestId("unread-messages-divider")).toHaveCount(0);

    // Manual "Mark as unread" shows the WhatsApp-style solid dot and updates nav badge + title
    await row.hover();
    await row.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("toggle-unread-button").click();
    const dot = row.getByTestId("conversation-unread-badge");
    await expect(dot).toBeVisible();
    await expect(dot).toHaveAttribute("data-unread-dot", "");
    await expect(dot).toHaveText("");
    await expect(page.getByTestId("nav-unread-badge")).toHaveText("1");
    await expect(page).toHaveTitle("(1) Messenger - Alice&Bot");

    // Manual "Mark as read" clears the dot
    await row.hover();
    await row.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("toggle-unread-button").click();
    await expect(row.getByTestId("conversation-unread-badge")).toHaveCount(0);
    await expect(page.getByTestId("nav-unread-badge")).toHaveCount(0);
    await expect(page).toHaveTitle("Messenger - Alice&Bot");

    // Message arriving while tab is hidden shows unread indicator, then clears on tab return
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const msgHidden = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "Ping while tab hidden",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: msgHidden,
      timestamp: baseTs + 10_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(row.getByTestId("conversation-unread-badge")).toHaveText("1", {
      timeout: 10_000,
    });
    await expect(page).toHaveTitle("(1) Messenger - Alice&Bot");

    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(row.getByTestId("conversation-unread-badge")).toHaveCount(0);
    await expect(page).toHaveTitle("Messenger - Alice&Bot");
  });

  test("mobile shows unread badge on chat row, bottom nav, and back button when viewing another chat", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const { wsMock } = await setupMessengerMocks(page, data, [
      { id: "conv-other", title: "Other Chat", updatedAt: now - 5_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const row = page.locator(`[data-conversation-id="${data.conversationId}"]`);
    await expect(row.getByTestId("conversation-last-message")).toHaveText(
      "You: Just building some E2E tests.",
      { timeout: 15_000 },
    );

    const msg = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "Mobile unread alert",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: msg,
      timestamp: now + 5_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(row.getByTestId("conversation-unread-badge")).toHaveText("1", {
      timeout: 10_000,
    });
    await expect(page.getByTestId("nav-unread-badge")).toHaveText("1");

    // Open the OTHER chat and verify the back button shows the other unread chat badge
    await page.getByText("Other Chat").first().click();
    await expect(page.getByTestId("back-unread-badge")).toHaveText("1", {
      timeout: 10_000,
    });

    // Go back and open the unread chat -> badge clears
    await page.getByTestId("back-to-chats-button").click();
    await row.locator("button").first().click();
    await expect(page.getByTestId("unread-messages-divider")).toContainText(
      "1 unread message",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("back-unread-badge")).toHaveCount(0);

    await context.close();
  });

  test("unread chats use a circle indicator without changing text brightness and meet WCAG contrast in light and dark mode", async ({ page }) => {
    const now = Date.now();
    const { wsMock } = await setupMessengerMocks(page, data, [
      { id: "conv-read", title: "Read Chat", updatedAt: now - 5_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const unreadRow = page.locator(
      `[data-conversation-id="${data.conversationId}"]`,
    );
    const readRow = page.locator('[data-conversation-id="conv-read"]');
    await expect(unreadRow.getByTestId("conversation-last-message")).toHaveText(
      "You: Just building some E2E tests.",
      { timeout: 15_000 },
    );
    await expect(readRow).toBeVisible();

    const msg = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "Important unread update",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: msg,
      timestamp: now + 5_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(unreadRow).toHaveAttribute("data-unread", "true", {
      timeout: 10_000,
    });
    await expect(readRow).toHaveAttribute("data-unread", "false");
    await expect(unreadRow.getByTestId("conversation-unread-badge"))
      .toBeVisible();
    await expect(readRow.getByTestId("conversation-unread-badge")).toHaveCount(
      0,
    );
    await expect(unreadRow.getByTestId("conversation-unread-bar")).toHaveCount(
      0,
    );

    const assertContrastAndUnreadStyle = async () => {
      await expect.poll(async () => {
        return await page.evaluate(
          ([uId, rId]) => {
            const parseRgb = (cssColor: string) => {
              const match = cssColor.match(
                /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/,
              );
              if (!match) return { r: 0, g: 0, b: 0, a: 0 };
              return {
                r: Number(match[1]),
                g: Number(match[2]),
                b: Number(match[3]),
                a: match[4] === undefined ? 1 : Number(match[4]),
              };
            };
            const relLuminance = ({ r, g, b }: {
              r: number;
              g: number;
              b: number;
            }) => {
              const ch = [r, g, b].map((v) => {
                const s = v / 255;
                return s <= 0.03928
                  ? s / 12.92
                  : Math.pow((s + 0.055) / 1.055, 2.4);
              });
              return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
            };
            const contrast = (fg: string, bg: string) => {
              const l1 = relLuminance(parseRgb(fg));
              const l2 = relLuminance(parseRgb(bg));
              const hi = Math.max(l1, l2);
              const lo = Math.min(l1, l2);
              return (hi + 0.05) / (lo + 0.05);
            };

            const uRow = document.querySelector(
              `[data-conversation-id="${uId}"]`,
            )!;
            const rRow = document.querySelector(
              `[data-conversation-id="${rId}"]`,
            )!;
            const uBtn = uRow.querySelector("button")!;
            const rBtn = rRow.querySelector("button")!;
            const uTitle = uRow.querySelector(
              '[data-testid="conversation-title"]',
            )!;
            const rTitle = rRow.querySelector(
              '[data-testid="conversation-title"]',
            )!;
            const uPreview = uRow.querySelector(
              '[data-testid="conversation-last-message"]',
            )!;
            const rPreview = rRow.querySelector(
              '[data-testid="conversation-last-message"]',
            );
            const uTime = uRow.querySelector(
              '[data-testid="conversation-time"]',
            )!;
            const rTime = rRow.querySelector(
              '[data-testid="conversation-time"]',
            )!;
            const badge = uRow.querySelector(
              '[data-testid="conversation-unread-badge"]',
            )!;
            const badgeRect = badge.getBoundingClientRect();

            const readBg = getComputedStyle(rBtn).backgroundColor;
            const unreadBg = getComputedStyle(uBtn).backgroundColor;
            const pageBg = getComputedStyle(document.documentElement)
              .backgroundColor;
            const effectiveReadBg = parseRgb(readBg).a === 0 ? pageBg : readBg;

            const titleContrast = contrast(
              getComputedStyle(rTitle).color,
              effectiveReadBg,
            );
            const previewContrast = contrast(
              getComputedStyle(uPreview).color,
              effectiveReadBg,
            );
            const timeContrast = contrast(
              getComputedStyle(rTime).color,
              effectiveReadBg,
            );
            const unreadTimeContrast = contrast(
              getComputedStyle(uTime).color,
              effectiveReadBg,
            );

            return {
              readBgAlpha: parseRgb(readBg).a,
              sameRowBg: readBg === unreadBg,
              sameTitleColor: getComputedStyle(uTitle).color ===
                getComputedStyle(rTitle).color,
              samePreviewColor: rPreview
                ? getComputedStyle(uPreview).color ===
                  getComputedStyle(rPreview).color
                : true,
              titleContrastPass: titleContrast >= 7,
              previewContrastPass: previewContrast >= 4.5,
              timeContrastPass: timeContrast >= 4.5,
              unreadTimeContrastPass: unreadTimeContrast >= 4.5,
              badgeIsCircle: parseFloat(getComputedStyle(badge).borderRadius) >=
                badgeRect.height / 2,
            };
          },
          [data.conversationId, "conv-read"],
        );
      }, { timeout: 5_000 }).toEqual({
        readBgAlpha: 1,
        sameRowBg: true,
        sameTitleColor: true,
        samePreviewColor: true,
        titleContrastPass: true,
        previewContrastPass: true,
        timeContrastPass: true,
        unreadTimeContrastPass: true,
        badgeIsCircle: true,
      });
    };

    await assertContrastAndUnreadStyle();

    // Toggle dark mode and verify read vs unread contrast and styling
    await page.getByTitle("Switch to dark mode").click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await assertContrastAndUnreadStyle();
  });

  test("pinning chats keeps them at the top across incoming messages and reloads, and archiving unpins", async ({ page }) => {
    const now = Date.now();
    const olderId = crypto.randomUUID();
    const oldestId = crypto.randomUUID();
    const { wsMock } = await setupMessengerMocks(page, data, [
      { id: olderId, title: "Older Chat", updatedAt: now - 60_000 },
      { id: oldestId, title: "Oldest Chat", updatedAt: now - 120_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const rowIds = () =>
      page
        .locator("li[data-conversation-id]")
        .evaluateAll((els) =>
          els.map((el) => el.getAttribute("data-conversation-id"))
        );

    await expect(
      page.locator(`[data-conversation-id="${data.conversationId}"]`)
        .getByTestId("conversation-last-message"),
    ).toHaveText("You: Just building some E2E tests.", { timeout: 15_000 });

    await expect.poll(rowIds).toEqual([
      data.conversationId,
      olderId,
      oldestId,
    ]);
    await expect(page.getByTestId("pinned-chats-divider")).toHaveCount(0);

    // Pin the oldest chat -> moves to top, shows pin indicator & divider
    const oldestRow = page.locator(`[data-conversation-id="${oldestId}"]`);
    await oldestRow.hover();
    await oldestRow.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("toggle-pin-button").click();

    await expect(oldestRow).toHaveAttribute("data-pinned", "true");
    await expect(oldestRow.getByTestId("conversation-pin-indicator"))
      .toBeVisible();
    await expect(page.getByTestId("pinned-chats-divider")).toBeVisible();
    await expect.poll(rowIds).toEqual([
      oldestId,
      data.conversationId,
      olderId,
    ]);

    // Incoming message in an unpinned chat must NOT push pinned chat down
    const msg = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "New unpinned message",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: msg,
      timestamp: now + 10_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(
      page.locator(`[data-conversation-id="${data.conversationId}"]`)
        .getByTestId("conversation-unread-badge"),
    ).toHaveText("1", { timeout: 10_000 });
    await expect.poll(rowIds).toEqual([
      oldestId,
      data.conversationId,
      olderId,
    ]);

    // Reload preserves pinned order via InstantDB persistence
    await page.reload();
    await expect(page.locator(`[data-conversation-id="${oldestId}"]`))
      .toHaveAttribute("data-pinned", "true", { timeout: 15_000 });
    await expect.poll(rowIds).toEqual([
      oldestId,
      data.conversationId,
      olderId,
    ]);

    // Unpin restores chronological order and removes divider
    const oldestAfterReload = page.locator(
      `[data-conversation-id="${oldestId}"]`,
    );
    await oldestAfterReload.hover();
    await oldestAfterReload.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("toggle-pin-button").click();
    await expect(oldestAfterReload).toHaveAttribute("data-pinned", "false");
    await expect(page.getByTestId("pinned-chats-divider")).toHaveCount(0);
    await expect.poll(rowIds).toEqual([
      data.conversationId,
      olderId,
      oldestId,
    ]);

    // Archiving a pinned chat unpins it
    const olderRow = page.locator(`[data-conversation-id="${olderId}"]`);
    await olderRow.hover();
    await olderRow.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("toggle-pin-button").click();
    await expect(olderRow).toHaveAttribute("data-pinned", "true");
    await olderRow.hover();
    await olderRow.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("toggle-archive-button").click();
    await expect(olderRow).toHaveCount(0);

    // Unarchiving brings it back unpinned in chronological position
    await page.getByRole("button", { name: "Archived" }).click();
    const archivedOlder = page.locator(`[data-conversation-id="${olderId}"]`);
    await expect(archivedOlder).toBeVisible();
    await archivedOlder.hover();
    await archivedOlder.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("toggle-archive-button").click();
    await page.getByRole("button", { name: "← Active Chats" }).click();
    await expect(page.locator(`[data-conversation-id="${olderId}"]`))
      .toHaveAttribute("data-pinned", "false");
    await expect.poll(rowIds).toEqual([
      data.conversationId,
      olderId,
      oldestId,
    ]);
  });

  test("mobile swipe right pins and unpins an active chat", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const olderId = crypto.randomUUID();
    await setupMessengerMocks(page, data, [
      { id: olderId, title: "Older Mobile Chat", updatedAt: now - 30_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const olderRow = page.locator(`[data-conversation-id="${olderId}"]`);
    await expect(olderRow).toBeVisible({ timeout: 15_000 });

    const swipeRight = async (convId: string) => {
      await page.evaluate((id) => {
        const target = document.querySelector(
          `[data-conversation-id="${id}"] > div`,
        )!;
        const rect = target.getBoundingClientRect();
        const startX = rect.left + 20;
        const endX = rect.left + 160;
        const y = rect.top + rect.height / 2;
        const mkTouch = (x: number) =>
          new Touch({
            identifier: 1,
            target,
            clientX: x,
            clientY: y,
            pageX: x,
            pageY: y,
          });
        target.dispatchEvent(
          new TouchEvent("touchstart", {
            bubbles: true,
            cancelable: true,
            touches: [mkTouch(startX)],
          }),
        );
        target.dispatchEvent(
          new TouchEvent("touchmove", {
            bubbles: true,
            cancelable: true,
            touches: [mkTouch(endX)],
          }),
        );
        target.dispatchEvent(
          new TouchEvent("touchend", {
            bubbles: true,
            cancelable: true,
            touches: [],
          }),
        );
      }, convId);
    };

    await swipeRight(olderId);
    await expect(olderRow).toHaveAttribute("data-pinned", "true");
    await expect(olderRow.getByTestId("conversation-pin-indicator"))
      .toBeVisible();

    const firstId = await page
      .locator("li[data-conversation-id]")
      .first()
      .getAttribute("data-conversation-id");
    expect(firstId).toBe(olderId);

    await swipeRight(olderId);
    await expect(olderRow).toHaveAttribute("data-pinned", "false");

    await context.close();
  });

  test("mobile swipe has rubber-band damping, armed state, touchcancel recovery, and left-swipe archive", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const olderId = crypto.randomUUID();
    await setupMessengerMocks(page, data, [
      { id: olderId, title: "Swipeable Chat", updatedAt: now - 30_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const olderRow = page.locator(`[data-conversation-id="${olderId}"]`);
    await expect(olderRow).toBeVisible({ timeout: 15_000 });

    // Start drag at clientX = 0, drag far right -> must clamp via rubber-band and arm tray, then touchcancel must reset cleanly
    const dragState = await page.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      const rect = target.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 2,
          target,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(0)],
        }),
      );
      target.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(260)],
        }),
      );
      const card = target.querySelector<HTMLElement>("[data-swipe-card]");
      const tray = target.querySelector<HTMLElement>(
        "[data-swipe-tray='right']",
      );
      const btn = target.querySelector("button")!;
      const cardTransform = card ? getComputedStyle(card).transform : "none";
      const match = cardTransform.match(
        /matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*([-\d.]+)/,
      );
      const tx = match ? Number(match[1]) : 0;
      const armed = tray?.dataset.armed ?? "";
      const btnBg = getComputedStyle(btn).backgroundColor;
      target.dispatchEvent(
        new TouchEvent("touchcancel", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
      return { tx, armed, btnBg };
    }, olderId);

    expect(dragState.tx).toBeGreaterThan(70);
    expect(dragState.tx).toBeLessThan(150);
    expect(dragState.armed).toBe("true");
    expect(dragState.btnBg).not.toBe("rgba(0, 0, 0, 0)");

    // After touchcancel, card must spring back to 0 and not pin
    await expect.poll(async () =>
      await page.evaluate((id) => {
        const card = document.querySelector<HTMLElement>(
          `[data-conversation-id="${id}"] [data-swipe-card]`,
        );
        if (!card) return null;
        const m = getComputedStyle(card).transform.match(
          /matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*([-\d.]+)/,
        );
        return m ? Math.round(Number(m[1])) : 0;
      }, olderId)
    ).toBe(0);
    await expect(olderRow).toHaveAttribute("data-pinned", "false");

    // Swipe left to archive
    await page.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      const rect = target.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 3,
          target,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(rect.right - 20)],
        }),
      );
      target.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(rect.right - 160)],
        }),
      );
      target.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
    }, olderId);

    await expect(olderRow).toHaveCount(0, { timeout: 5_000 });
    const undoBtn = page.getByTestId("toast-undo-button");
    await expect(undoBtn).toBeVisible({ timeout: 3_000 });
    await undoBtn.click();
    await expect(olderRow).toBeVisible({ timeout: 5_000 });

    // Swipe left again to confirm archiving still works when not undone
    await page.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      const rect = target.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 4,
          target,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(rect.right - 20)],
        }),
      );
      target.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(rect.right - 160)],
        }),
      );
      target.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
    }, olderId);

    await expect(olderRow).toHaveCount(0, { timeout: 5_000 });
    await page.getByRole("button", { name: "Archived" }).click();
    await expect(olderRow).toBeVisible({ timeout: 5_000 });

    await context.close();
  });

  test("mobile chats list does not overflow horizontally with long titles or previews", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const longId = crypto.randomUUID();
    const { wsMock } = await setupMessengerMocks(page, data, [
      {
        id: longId,
        title:
          "Super Long Conversation Title That Should Truncate Cleanly Without Expanding Mobile Width",
        updatedAt: now - 5_000,
      },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const mainRow = page.locator(
      `[data-conversation-id="${data.conversationId}"]`,
    );
    await expect(mainRow).toBeVisible({ timeout: 15_000 });

    const longMsg = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "This is an extraordinarily long preview message with https://example.com/very/long/unbroken/url/segment/that/must/truncate/cleanly without causing horizontal scroll on mobile",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: longMsg,
      timestamp: now + 5_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(mainRow.getByTestId("conversation-last-message"))
      .toContainText("extraordinarily long preview", { timeout: 10_000 });

    const overflow = await page.evaluate(() => {
      const list = document.querySelector("ul")!;
      const scroller = list.closest(".overflow-y-auto") as HTMLElement;
      const rows = Array.from(
        document.querySelectorAll<HTMLElement>("li[data-conversation-id]"),
      );
      return {
        docOverflow: document.documentElement.scrollWidth >
          globalThis.innerWidth,
        scrollerOverflow: scroller.scrollWidth > scroller.clientWidth,
        scrollerScrollWidth: scroller.scrollWidth,
        scrollerClientWidth: scroller.clientWidth,
        maxRowRight: Math.max(
          ...rows.map((r) => Math.round(r.getBoundingClientRect().right)),
        ),
        viewportWidth: globalThis.innerWidth,
      };
    });

    expect(overflow.docOverflow).toBe(false);
    expect(overflow.scrollerOverflow).toBe(false);
    expect(overflow.maxRowRight).toBeLessThanOrEqual(overflow.viewportWidth);

    await context.close();
  });

  test("mobile long press selects chats and allows marking unread or archiving", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const secondId = crypto.randomUUID();
    await setupMessengerMocks(page, data, [
      { id: secondId, title: "Second Mobile Chat", updatedAt: now - 30_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const firstRow = page.locator(
      `[data-conversation-id="${data.conversationId}"]`,
    );
    const secondRow = page.locator(`[data-conversation-id="${secondId}"]`);
    await expect(firstRow).toBeVisible({ timeout: 15_000 });
    await expect(secondRow).toBeVisible();

    // Long press first row -> enters selection mode without opening chat
    await page.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      const rect = target.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const touch = new Touch({
        identifier: 10,
        target,
        clientX: x,
        clientY: y,
        pageX: x,
        pageY: y,
      });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [touch],
        }),
      );
    }, data.conversationId);

    await expect(page.getByTestId("chat-selection-bar")).toBeVisible({
      timeout: 3_000,
    });
    await expect(firstRow).toHaveAttribute("data-selected", "true");
    await expect(page.getByTestId("selection-count")).toHaveText("1");

    // Release finger (touchend) should keep selection active and not open chat
    await page.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      target.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
    }, data.conversationId);
    await expect(page.getByTestId("chat-selection-bar")).toBeVisible();
    await expect(page.locator("#mobile-chat-panel")).toHaveCount(0);

    // Tapping second row adds it to selection
    await secondRow.locator("button").click();
    await expect(secondRow).toHaveAttribute("data-selected", "true");
    await expect(page.getByTestId("selection-count")).toHaveText("2");

    // Mark selected chats as unread
    await page.getByTestId("selection-toggle-unread-button").click();
    await expect(page.getByTestId("chat-selection-bar")).toHaveCount(0);
    await expect(firstRow).toHaveAttribute("data-unread", "true");
    await expect(secondRow).toHaveAttribute("data-unread", "true");
    await expect(firstRow.getByTestId("conversation-unread-badge"))
      .toBeVisible();
    await expect(secondRow.getByTestId("conversation-unread-badge"))
      .toBeVisible();

    // Long press second row again and archive it
    await page.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      const rect = target.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const touch = new Touch({
        identifier: 11,
        target,
        clientX: x,
        clientY: y,
        pageX: x,
        pageY: y,
      });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [touch],
        }),
      );
    }, secondId);
    await expect(page.getByTestId("chat-selection-bar")).toBeVisible({
      timeout: 3_000,
    });
    await page.getByTestId("selection-archive-button").click();
    await expect(page.getByTestId("chat-selection-bar")).toHaveCount(0);
    await expect(secondRow).toHaveCount(0);

    await page.getByRole("button", { name: "Archived" }).click();
    await expect(secondRow).toBeVisible();

    await context.close();
  });

  test("mobile chat view does not overflow horizontally with video attachments and progress text", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const { wsMock } = await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto(`/chat?c=${data.conversationId}`);

    await expect(page.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("message-list")).toBeVisible({
      timeout: 15_000,
    });

    const ownPayload = await makeEncryptedMessage(
      data.conversationKey,
      data.alice,
      "The Office - I declare bankruptcy",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: ownPayload,
      timestamp: now + 5_000,
      senderPublicSignKey: data.alice.publicSignKey,
    });

    await page.route(
      "https://example.com/missing-clip.mp4",
      (r) => r.abort("failed"),
    );

    const videoPayload = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "https://example.com/missing-clip.mp4",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: videoPayload,
      timestamp: now + 6_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });

    await expect(page.locator("chat-video-player")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator("chat-video-player")).toContainText(
      "Video unavailable",
      { timeout: 10_000 },
    );

    const metrics = await page.evaluate(() => {
      const vw = globalThis.innerWidth;
      const panel = document.getElementById("mobile-chat-panel")!;
      const titleBar = document.querySelector<HTMLElement>(
        '[data-testid="title-bar"]',
      )!;
      const msgList = document.querySelector<HTMLElement>(
        '[data-testid="message-list"]',
      )!;
      const bubbles = Array.from(
        document.querySelectorAll<HTMLElement>(".msg-bubble"),
      );
      const players = Array.from(
        document.querySelectorAll<HTMLElement>("chat-video-player"),
      );
      return {
        vw,
        docOverflow: document.documentElement.scrollWidth > vw,
        bootSplashRemaining: document.getElementById("app-boot-splash") !==
          null,
        panelWidth: Math.round(panel.getBoundingClientRect().width),
        panelRight: Math.round(panel.getBoundingClientRect().right),
        titleBarWidth: Math.round(titleBar.getBoundingClientRect().width),
        msgListScrollWidth: msgList.scrollWidth,
        msgListClientWidth: msgList.clientWidth,
        maxBubbleRight: Math.max(
          0,
          ...bubbles.map((b) => Math.round(b.getBoundingClientRect().right)),
        ),
        maxPlayerRight: Math.max(
          0,
          ...players.map((p) => Math.round(p.getBoundingClientRect().right)),
        ),
        minPlayerWidth: Math.min(
          ...players.map((p) => Math.round(p.getBoundingClientRect().width)),
        ),
      };
    });

    expect(metrics.docOverflow).toBe(false);
    expect(metrics.bootSplashRemaining).toBe(false);
    expect(metrics.panelWidth).toBeLessThanOrEqual(metrics.vw);
    expect(metrics.panelRight).toBeLessThanOrEqual(metrics.vw);
    expect(metrics.titleBarWidth).toBeLessThanOrEqual(metrics.vw);
    expect(metrics.msgListScrollWidth).toBeLessThanOrEqual(
      metrics.msgListClientWidth + 1,
    );
    expect(metrics.maxBubbleRight).toBeLessThanOrEqual(metrics.vw);
    expect(metrics.maxPlayerRight).toBeLessThanOrEqual(metrics.vw);
    expect(metrics.minPlayerWidth).toBeGreaterThanOrEqual(200);

    await context.close();
  });

  test("Try a live agent displays loaded avatar images in chat and on landing", async ({ page }) => {
    const starterAliases = ["find_scene", "agent_fomo", "prompt2bot"];

    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);

    await page.goto("/");
    const landingAgentLinks = page.locator('a[href^="/chat?chatWith="]');
    await expect(landingAgentLinks).toHaveCount(3, { timeout: 15_000 });
    await Promise.all(
      starterAliases.map((alias) =>
        expectLoadedImage(page.locator(`a[href="/chat?chatWith=${alias}"] img`))
      ),
    );

    await page.goto("/chat");
    const newChatBtn = page.locator('button[title="New Chat"]').first();
    await expect(newChatBtn).toBeVisible({ timeout: 15_000 });
    await newChatBtn.click();
    await expect(page.getByText("Or try a live agent")).toBeVisible({
      timeout: 10_000,
    });
    await Promise.all(
      starterAliases.map(async (alias) => {
        const row = page.locator("button", { hasText: `@${alias}` }).first();
        await expect(row).toBeVisible({ timeout: 10_000 });
        await expectLoadedImage(row.locator("img"));
      }),
    );
  });

  test("unnamed conversations display other participants' names (excluding owner) in sidebar, header, and search", async ({ page }) => {
    const now = Date.now();
    const unnamedGroupId = crypto.randomUUID();
    const unnamedDmId = crypto.randomUUID();
    await setupMessengerMocks(page, data, [
      {
        id: unnamedGroupId,
        title: "",
        updatedAt: now + 20_000,
        extraParticipants: [
          {
            id: crypto.randomUUID(),
            publicSignKey: "pk-charlie-e2e",
            name: "Charlie",
          },
        ],
      },
      {
        id: unnamedDmId,
        title: "",
        updatedAt: now + 10_000,
      },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const groupRow = page.locator(
      `li[data-conversation-id="${unnamedGroupId}"]`,
    );
    const dmRow = page.locator(`li[data-conversation-id="${unnamedDmId}"]`);
    await expect(groupRow.getByTestId("conversation-title")).toHaveText(
      "Bob, Charlie",
      { timeout: 15_000 },
    );
    await expect(dmRow.getByTestId("conversation-title")).toHaveText("Bob");

    await groupRow.click();
    await expect(page.getByTestId("title-text")).toHaveText("Bob, Charlie", {
      timeout: 10_000,
    });

    const search = page.getByTestId("chat-search-input");
    await search.fill("Charlie");
    await expect(groupRow).toBeVisible();
    await expect(dmRow).toHaveCount(0);
  });

  test("desktop hover shows only a single compact menu trigger (<15% of row width) and supports right-click context menu", async ({ page }) => {
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const row = page.locator(`[data-conversation-id="${data.conversationId}"]`);
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.hover();

    // Only one compact menu trigger button on the row, no sprawling inline action bar
    await expect(row.getByTestId("toggle-pin-button")).toHaveCount(0);
    await expect(row.getByTestId("toggle-archive-button")).toHaveCount(0);
    await expect(row.getByTestId("toggle-mute-button")).toHaveCount(0);
    await expect(row.getByTestId("toggle-unread-button")).toHaveCount(0);

    const trigger = row.getByTestId("chat-actions-menu-button");
    await expect(trigger).toBeVisible();

    const rowBox = (await row.boundingBox())!;
    const triggerBox = (await trigger.boundingBox())!;
    expect(triggerBox.width / rowBox.width).toBeLessThan(0.15);

    // Clicking around 65% across the row (where old action buttons used to sit) safely opens the chat
    await page.mouse.click(
      rowBox.x + rowBox.width * 0.65,
      rowBox.y + rowBox.height / 2,
    );
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByTestId("chat-actions-menu")).toHaveCount(0);

    // Right-clicking the row opens the action menu cleanly and Escape closes it
    await row.click({ button: "right" });
    await expect(page.getByTestId("chat-actions-menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-actions-menu")).toHaveCount(0);
  });

  test("chat folders create, filter, track unread counts, toggle from chat menu, persist across reload, rename, and delete", async ({ page }) => {
    const now = Date.now();
    const workId = crypto.randomUUID();
    const personalId = crypto.randomUUID();
    const { wsMock } = await setupMessengerMocks(page, data, [
      { id: workId, title: "Work Sync", updatedAt: now - 10_000 },
      { id: personalId, title: "Weekend Plans", updatedAt: now - 20_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    await expect(page.locator(`[data-conversation-id="${workId}"]`))
      .toBeVisible({ timeout: 15_000 });
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toBeVisible();

    // Create "Work" folder containing Test Conversation and Work Sync
    await page.getByTestId("new-folder-button").click();
    await expect(page.getByTestId("folder-modal")).toBeVisible();
    await page.getByTestId("folder-name-input").fill("Work");
    await page
      .locator(
        `[data-testid="folder-chat-option"][data-conversation-id="${data.conversationId}"]`,
      )
      .click();
    await page
      .locator(
        `[data-testid="folder-chat-option"][data-conversation-id="${workId}"]`,
      )
      .click();
    await page.getByTestId("save-folder-button").click();

    await expect(page.getByTestId("folder-modal")).toHaveCount(0);
    await expect(page.getByTestId("folder-tab")).toHaveText("Work");
    await expect(
      page.locator(`[data-conversation-id="${data.conversationId}"]`),
    ).toBeVisible();
    await expect(page.locator(`[data-conversation-id="${workId}"]`))
      .toBeVisible();
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toHaveCount(0);

    // Switch back to All -> folder appears as a row, chats inside the folder are NOT duplicated in All view, and incoming unread shows unread dot on the folder
    await page.getByTestId("folder-tab-all").click();
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toBeVisible();
    await expect(
      page.locator(`[data-conversation-id="${data.conversationId}"]`),
    ).toHaveCount(0);
    await expect(page.locator(`[data-conversation-id="${workId}"]`))
      .toHaveCount(0);
    const folderRow = page.getByTestId("folder-list-item").first();
    await expect(folderRow).toBeVisible();
    await expect(folderRow.getByTestId("folder-row-name")).toHaveText("Work");
    await expect(folderRow).toHaveAttribute("data-unread", "false");
    await expect(folderRow.getByTestId("folder-row-unread-dot")).toHaveCount(0);

    const unreadMsg = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      "Urgent work update",
    );
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: unreadMsg,
      timestamp: now + 5_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    await expect(
      page.getByTestId("folder-tab").getByTestId("folder-unread-badge"),
    ).toHaveText("1", { timeout: 10_000 });
    await expect(folderRow).toHaveAttribute("data-unread", "true");
    await expect(folderRow.getByTestId("folder-row-unread-dot")).toBeVisible();

    // Add Weekend Plans into Work folder from the desktop chat action menu -> leaves All view loose list
    const personalRow = page.locator(`[data-conversation-id="${personalId}"]`);
    await personalRow.hover();
    await personalRow.getByTestId("chat-actions-menu-button").click();
    await page.getByTestId("menu-folder-toggle").first().click();
    await page.keyboard.press("Escape");
    await expect(personalRow).toHaveCount(0);

    // Reload preserves folder and all three memberships via InstantDB; clicking folder row in All view opens it
    await page.reload();
    const reloadedFolderRow = page.getByTestId("folder-list-item").first();
    await expect(reloadedFolderRow.getByTestId("folder-row-name")).toHaveText(
      "Work",
      { timeout: 15_000 },
    );
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toHaveCount(0);
    await reloadedFolderRow.click();
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toBeVisible();
    await expect(page.locator(`[data-conversation-id="${workId}"]`))
      .toBeVisible();

    // Edit folder: rename to Projects and remove Weekend Plans -> Weekend Plans reappears in All view
    await page.getByTestId("edit-active-folder-button").click();
    await expect(page.getByTestId("folder-modal")).toBeVisible();
    await page.getByTestId("folder-name-input").fill("Projects");
    await page
      .locator(
        `[data-testid="folder-chat-option"][data-conversation-id="${personalId}"]`,
      )
      .click();
    await page.getByTestId("save-folder-button").click();

    await expect(page.getByTestId("folder-tab").first()).toContainText(
      "Projects",
    );
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toHaveCount(0);
    await page.getByTestId("folder-tab-all").click();
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toBeVisible();
    await expect(page.locator(`[data-conversation-id="${workId}"]`))
      .toHaveCount(0);

    // Delete folder returns all chats to All view
    await page.getByTestId("folder-tab").first().click();
    await page.getByTestId("edit-active-folder-button").click();
    await page.getByTestId("delete-folder-button").click();
    await expect(page.getByTestId("folder-tab")).toHaveCount(0);
    await expect(page.locator(`[data-conversation-id="${personalId}"]`))
      .toBeVisible();
    await expect(page.locator(`[data-conversation-id="${workId}"]`))
      .toBeVisible();
  });

  test("opening a chat with pushed message syncs latest history silently without a top loading bar", async ({ page }) => {
    const pushedText = "Just arrived push notification";
    const pushedCipher = await makeEncryptedMessage(
      data.conversationKey,
      data.bob,
      pushedText,
    );
    const pushedEntry = {
      id: crypto.randomUUID(),
      payload: pushedCipher,
      timestamp: Date.now() + 10_000,
    };

    let releaseGetMessages: (() => void) | null = null;
    const getMessagesGate = new Promise<void>((resolve) => {
      releaseGetMessages = resolve;
    });

    await setupMessengerMocks(page, data);
    // Delay getMessages specifically so background catch-up state is observable
    await page.route("**/api.aliceandbot.com/**", async (route) => {
      const body = route.request().postData() ?? "";
      if (body.includes('"endpoint":"getMessages"')) {
        await getMessagesGate;
      }
      await route.fallback();
    });
    await injectMessengerCredentials(page, data, credKey);
    await page.addInitScript(
      (seed: {
        conversationId: string;
        symKey: string;
        msg: { id: string; payload: string; timestamp: number };
      }) => {
        const req = indexedDB.open("alicebot_push_store", 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains("kv")) {
            req.result.createObjectStore("kv");
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("kv", "readwrite");
          const store = tx.objectStore("kv");
          store.put(seed.symKey, `conv_key:${seed.conversationId}`);
          store.put([seed.msg], `conv_msgs:${seed.conversationId}`);
          tx.oncomplete = () => db.close();
        };
      },
      {
        conversationId: data.conversationId,
        symKey: data.conversationKey,
        msg: pushedEntry,
      },
    );

    await page.goto(`/chat?c=${encodeURIComponent(data.conversationId)}`);
    await expect(
      page.getByTestId("message-list").getByText(pushedText),
    ).toBeVisible({ timeout: 5_000 });
    await expect(page.getByTestId("messages-syncing-indicator")).toHaveCount(0);

    releaseGetMessages!();
    await expect(
      page.getByTestId("message-list").getByText(data.messages[0].text),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("messages-syncing-indicator")).toHaveCount(0);
  });

  test("clicking a chat, re-clicking the open chat, or clicking a notification scrolls to the bottom", async ({ page }) => {
    const now = Date.now();
    const secondConvId = crypto.randomUUID();
    const makeHistory = (prefix: string) =>
      Promise.all(
        Array.from({ length: 24 }, async (_, i) => {
          const text = `${prefix} message #${
            i + 1
          } with enough copy to fill the viewport height`;
          return {
            id: crypto.randomUUID(),
            payload: await makeEncryptedMessage(
              data.conversationKey,
              i % 2 === 0 ? data.bob : data.alice,
              text,
            ),
            text,
            timestamp: now - (30 - i) * 1_000,
            senderPublicSignKey: i % 2 === 0
              ? data.bob.publicSignKey
              : data.alice.publicSignKey,
          };
        }),
      );

    const chatAMessages = await makeHistory("Chat A");
    const chatBMessages = await makeHistory("Chat B");
    const longData: TestData = { ...data, messages: chatAMessages };

    await setupMessengerMocks(page, longData, [
      {
        id: secondConvId,
        title: "Second Long Chat",
        updatedAt: now - 2_000,
        messages: chatBMessages,
      },
    ]);
    await injectMessengerCredentials(page, longData, credKey);
    await page.goto("/chat");

    const rowA = page.locator(
      `[data-conversation-id="${longData.conversationId}"]`,
    );
    const rowB = page.locator(`[data-conversation-id="${secondConvId}"]`);
    await expect(rowA).toBeVisible({ timeout: 15_000 });
    await expect(rowB).toBeVisible({ timeout: 15_000 });

    const list = page.getByTestId("message-list");
    const distanceFromBottom = () =>
      list.evaluate((el) =>
        Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight)
      );

    // Open Chat A -> lands at bottom
    await rowA.locator("button").first().click();
    await expect(list.getByText("Chat A message #24")).toBeVisible({
      timeout: 10_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    // Scroll up in Chat A, then switch to Chat B -> Chat B must open at bottom
    await list.evaluate((el) => {
      el.scrollTop = 40;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    await rowB.locator("button").first().click();
    await expect(list.getByText("Chat B message #24")).toBeVisible({
      timeout: 10_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    // Scroll up in Chat B, then click Chat B again -> jumps to bottom
    await list.evaluate((el) => {
      el.scrollTop = 40;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    await rowB.locator("button").first().click();
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    // Scroll up in Chat B, then simulate notification click for Chat B -> jumps to bottom
    await list.evaluate((el) => {
      el.scrollTop = 40;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    await page.evaluate((convId) => {
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "alice:select-conversation", conversationId: convId },
        }),
      );
    }, secondConvId);
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);

    // Scroll up in Chat B, then simulate notification click for Chat A -> opens Chat A at bottom
    await list.evaluate((el) => {
      el.scrollTop = 40;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);

    await page.evaluate((convId) => {
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "alice:select-conversation", conversationId: convId },
        }),
      );
    }, longData.conversationId);
    await expect(list.getByText("Chat A message #24")).toBeVisible({
      timeout: 10_000,
    });
    await expect.poll(distanceFromBottom, { timeout: 5_000 }).toBeLessThan(5);
  });

  test("mobile swipe right from chat view reveals chats list underneath, springs back on short drag, and navigates back on full swipe", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    await expect(page.getByPlaceholder("Search chats...")).toBeVisible({
      timeout: 15_000,
    });
    await page.getByText("Test Conversation").first().click();
    await expect(page.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator("#mobile-chats-list-layer")).toHaveAttribute(
      "data-chat-open",
      "true",
    );

    // Wait for open transition to settle
    await expect(page.locator("#mobile-chat-panel")).toHaveAttribute(
      "data-swipe-back-state",
      "idle",
    );

    // Slow short drag (~50px over ~120ms) reveals list layer underneath, then springs back on release
    const shortDrag = await page.evaluate(async () => {
      const panel = document.getElementById("mobile-chat-panel")!;
      const listLayer = document.getElementById("mobile-chats-list-layer")!;
      const rect = panel.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 21,
          target: panel,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      panel.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(40)],
        }),
      );
      panel.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(60)],
        }),
      );
      await new Promise((r) => setTimeout(r, 80));
      panel.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(95)],
        }),
      );
      await new Promise((r) => setTimeout(r, 80));
      panel.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(96)],
        }),
      );
      const dragState = panel.dataset.swipeBackState;
      const listVisibility = getComputedStyle(listLayer).visibility;
      const m = getComputedStyle(panel).transform.match(
        /matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*([-\d.]+)/,
      );
      const tx = m ? Number(m[1]) : 0;
      panel.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
      return { dragState, listVisibility, tx };
    });

    expect(shortDrag.dragState).toBe("dragging");
    expect(shortDrag.listVisibility).toBe("visible");
    expect(shortDrag.tx).toBeGreaterThan(35);

    // Must stay in the conversation after short drag springs back
    await expect(page.locator("#mobile-chat-panel")).toHaveAttribute(
      "data-swipe-back-state",
      "idle",
    );
    expect(new URL(page.url()).searchParams.get("c")).toBe(
      data.conversationId,
    );

    // Full rightward swipe (~200px) commits back to chats list smoothly
    await page.evaluate(() => {
      const panel = document.getElementById("mobile-chat-panel")!;
      const rect = panel.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 22,
          target: panel,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      panel.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(30)],
        }),
      );
      panel.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(70)],
        }),
      );
      panel.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(230)],
        }),
      );
      panel.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
    });

    await expect(page.locator("#mobile-chat-panel")).toHaveCount(0, {
      timeout: 5_000,
    });
    await expect(page.getByPlaceholder("Search chats...")).toBeVisible();
    await expect(page.locator("#mobile-chats-list-layer")).toHaveAttribute(
      "data-chat-open",
      "false",
    );
    expect(new URL(page.url()).searchParams.get("c")).toBeNull();

    await context.close();
  });

  test("back from archived view moves to unarchived chats instead of exiting the PWA", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const archivedId = crypto.randomUUID();
    await setupMessengerMocks(page, data, [
      { id: archivedId, title: "Archived Thread", updatedAt: now - 30_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const activeRow = page.locator(
      `[data-conversation-id="${data.conversationId}"]`,
    );
    const archivedRow = page.locator(`[data-conversation-id="${archivedId}"]`);
    await expect(activeRow).toBeVisible({ timeout: 15_000 });
    await expect(archivedRow).toBeVisible();

    // Archive one chat via long-press selection bar
    await page.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      const rect = target.getBoundingClientRect();
      const touch = new Touch({
        identifier: 11,
        target,
        clientX: rect.left + 80,
        clientY: rect.top + rect.height / 2,
        pageX: rect.left + 80,
        pageY: rect.top + rect.height / 2,
      });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [touch],
        }),
      );
    }, archivedId);
    await expect(page.getByTestId("chat-selection-bar")).toBeVisible({
      timeout: 3_000,
    });
    await page.getByTestId("selection-archive-button").click();
    await expect(archivedRow).toHaveCount(0);

    // Enter archived view -> pushes history state
    await page.getByRole("button", { name: "Archived" }).click();
    await expect(archivedRow).toBeVisible();
    await expect(activeRow).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get("archived")).toBe("1");

    // Open archived chat, then back -> returns to archived list
    await archivedRow.click();
    await expect(page.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 10_000,
    });
    await page.goBack();
    await expect(page.locator("#mobile-chat-panel")).toHaveCount(0, {
      timeout: 5_000,
    });
    await expect(archivedRow).toBeVisible();
    await expect(activeRow).toHaveCount(0);

    // Back from archived view -> moves to unarchived list without leaving /chat
    await page.goBack();
    expect(new URL(page.url()).pathname).toBe("/chat");
    expect(new URL(page.url()).searchParams.get("archived")).toBeNull();
    await expect(activeRow).toBeVisible();
    await expect(archivedRow).toHaveCount(0);

    await context.close();
  });

  test("mobile chats list matches WhatsApp sizing, bottom nav icons/targets, and input contrast without resizing chat thread", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const row = page.locator(
      `[data-conversation-id="${data.conversationId}"]`,
    );
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.getByTestId("conversation-last-message")).toBeVisible({
      timeout: 10_000,
    });

    const listMetrics = await page.evaluate((convId) => {
      const li = document.querySelector(`[data-conversation-id="${convId}"]`)!;
      const title = li.querySelector('[data-testid="conversation-title"]')!;
      const preview = li.querySelector(
        '[data-testid="conversation-last-message"]',
      )!;
      const time = li.querySelector('[data-testid="conversation-time"]')!;
      const avatar = li.querySelector(
        "chat-avatar, img, [data-testid='conversation-avatar']",
      ) ??
        li.querySelector("button > span:first-child")!;
      const searchInput = document.querySelector(
        'input[placeholder="Search chats..."]',
      )!;
      const nav = document.querySelector('[data-testid="mobile-bottom-nav"]');
      const navButtons = nav
        ? Array.from(nav.querySelectorAll("button")).map((btn) => {
          const rect = btn.getBoundingClientRect();
          const svg = btn.querySelector("svg")?.getBoundingClientRect();
          return {
            height: rect.height,
            width: rect.width,
            iconWidth: svg?.width ?? 0,
            iconHeight: svg?.height ?? 0,
          };
        })
        : [];
      return {
        titleFontSize: parseFloat(getComputedStyle(title).fontSize),
        previewFontSize: parseFloat(getComputedStyle(preview).fontSize),
        timeFontSize: parseFloat(getComputedStyle(time).fontSize),
        avatarWidth: avatar.getBoundingClientRect().width,
        rowHeight: li.querySelector("button")!.getBoundingClientRect().height,
        searchBorderWidth: parseFloat(
          getComputedStyle(searchInput).borderTopWidth,
        ),
        searchHeight: searchInput.getBoundingClientRect().height,
        hasNav: Boolean(nav),
        navButtons,
      };
    }, data.conversationId);

    expect(listMetrics.titleFontSize).toBeGreaterThanOrEqual(16);
    expect(listMetrics.previewFontSize).toBeGreaterThanOrEqual(14);
    expect(listMetrics.timeFontSize).toBeGreaterThanOrEqual(12);
    expect(listMetrics.avatarWidth).toBeGreaterThanOrEqual(48);
    expect(listMetrics.rowHeight).toBeGreaterThanOrEqual(68);
    expect(listMetrics.searchBorderWidth).toBeGreaterThanOrEqual(1);
    expect(listMetrics.searchHeight).toBeGreaterThanOrEqual(40);
    expect(listMetrics.hasNav).toBe(true);
    expect(listMetrics.navButtons.length).toBe(4);
    for (const btn of listMetrics.navButtons) {
      expect(btn.height).toBeGreaterThanOrEqual(52);
      expect(btn.iconWidth).toBeGreaterThanOrEqual(22);
      expect(btn.iconHeight).toBeGreaterThanOrEqual(22);
    }

    // Open chat thread and confirm thread message font size stays at default 16px
    await row.click();
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
    const threadMetrics = await page.evaluate(() => {
      const msg = document.querySelector("chat-message [dir]");
      const input = document.querySelector('[data-testid="message-input"]');
      return {
        threadFontSize: msg ? parseFloat(getComputedStyle(msg).fontSize) : 0,
        inputBorder: input ? getComputedStyle(input).borderTopColor : "",
        inputBg: input ? getComputedStyle(input).backgroundColor : "",
      };
    });
    expect(threadMetrics.threadFontSize).toBe(16);
    expect(threadMetrics.inputBg).toBe("rgb(255, 255, 255)");

    // Switch to dark mode via the WA-style bottom nav button and verify search + composer contrast
    await page.getByTestId("back-to-chats-button").click();
    await expect(page.getByPlaceholder("Search chats...")).toBeVisible({
      timeout: 5_000,
    });
    await page.getByRole("button", { name: /switch to dark mode/i }).click();
    await expect.poll(
      () =>
        page.evaluate(() =>
          document.documentElement.classList.contains("dark")
        ),
      { timeout: 3_000 },
    ).toBe(true);
    await expect.poll(
      () =>
        page.evaluate(() =>
          getComputedStyle(
            document.querySelector('input[placeholder="Search chats..."]')!,
          ).backgroundColor
        ),
      { timeout: 3_000 },
    ).toBe("rgb(40, 39, 35)");

    await row.click();
    await expect(page.getByText(data.messages[0].text)).toBeVisible({
      timeout: 15_000,
    });
    await expect.poll(
      () =>
        page.evaluate(() => {
          const input = document.querySelector('[data-testid="message-input"]');
          return input ? getComputedStyle(input).backgroundColor : "";
        }),
      { timeout: 3_000 },
    ).toBe("rgb(44, 43, 39)");

    await context.close();
  });

  test("mute conversations syncs via backend across devices, chat header toggle, settings list, and mobile selection bar", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const now = Date.now();
    const otherId = crypto.randomUUID();
    const { wsMock, apiMock } = await setupMessengerMocks(page, data, [
      { id: otherId, title: "Alert Feed", updatedAt: now - 10_000 },
    ]);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const primaryRow = page.locator(
      `[data-conversation-id="${data.conversationId}"]`,
    );
    const otherRow = page.locator(`[data-conversation-id="${otherId}"]`);
    await expect(primaryRow).toBeVisible({ timeout: 15_000 });
    await expect(otherRow).toBeVisible();
    await expect(primaryRow).toHaveAttribute("data-muted", "false");

    // 1. Open primary chat and toggle mute directly from chat header button
    await primaryRow.click();
    const headerMuteBtn = page.getByTestId("header-toggle-mute-button");
    await expect(headerMuteBtn).toBeVisible({ timeout: 10_000 });
    await expect(headerMuteBtn).toHaveAttribute("aria-pressed", "false");
    await headerMuteBtn.click();

    await expect(headerMuteBtn).toHaveAttribute("aria-pressed", "true");
    await expect(primaryRow).toHaveAttribute("data-muted", "true");
    await expect(primaryRow.getByTestId("conversation-muted-indicator"))
      .toBeVisible();
    await expect.poll(() => apiMock.mutedCalls).toEqual([
      { conversationId: data.conversationId, muted: true },
    ]);

    // 2. Simulate another device muting "Alert Feed" via InstantDB sync
    wsMock.setConversationMuted(otherId, true);
    await expect(otherRow).toHaveAttribute("data-muted", "true", {
      timeout: 5_000,
    });
    await expect(otherRow.getByTestId("conversation-muted-indicator"))
      .toBeVisible();

    // 3. Reload -> server-backed mute state persists for both chats
    await page.reload();
    await expect(primaryRow).toHaveAttribute("data-muted", "true", {
      timeout: 15_000,
    });
    await expect(otherRow).toHaveAttribute("data-muted", "true");

    // 4. Open Settings -> Muted chats lists both chats and allows individual unmute
    await page.getByRole("button", { name: /settings/i }).first().click();
    const mutedList = page.getByTestId("muted-chats-list");
    await expect(mutedList).toBeVisible({ timeout: 5_000 });
    await expect(mutedList.locator(`[data-muted-conversation-id="${otherId}"]`))
      .toBeVisible();
    await mutedList
      .locator(`[data-muted-conversation-id="${otherId}"]`)
      .getByTestId("unmute-chat-button")
      .click();
    await expect(mutedList.locator(`[data-muted-conversation-id="${otherId}"]`))
      .toHaveCount(0);

    // 5. Return to Messages -> Alert Feed is unmuted and Test Conversation still muted
    await page.getByRole("button", { name: /^messages$/i }).first().click();
    await expect(otherRow).toHaveAttribute("data-muted", "false", {
      timeout: 5_000,
    });
    await expect(primaryRow).toHaveAttribute("data-muted", "true");

    await context.close();

    // 6. Mobile long-press selection bar includes Mute/Unmute button
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const mobilePage = await mobileContext.newPage();
    const { apiMock: mobileApi } = await setupMessengerMocks(mobilePage, data);
    await injectMessengerCredentials(mobilePage, data, credKey);
    await mobilePage.goto("/chat");

    const mobileRow = mobilePage.locator(
      `[data-conversation-id="${data.conversationId}"]`,
    );
    await expect(mobileRow).toBeVisible({ timeout: 15_000 });

    await mobilePage.evaluate((id) => {
      const target = document.querySelector(
        `[data-conversation-id="${id}"] > div`,
      )!;
      const rect = target.getBoundingClientRect();
      const touch = new Touch({
        identifier: 21,
        target,
        clientX: rect.left + 80,
        clientY: rect.top + rect.height / 2,
        pageX: rect.left + 80,
        pageY: rect.top + rect.height / 2,
      });
      target.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [touch],
        }),
      );
    }, data.conversationId);
    await expect(mobilePage.getByTestId("chat-selection-bar")).toBeVisible({
      timeout: 3_000,
    });
    await mobilePage.getByTestId("selection-mute-button").click();

    await expect(mobileRow).toHaveAttribute("data-muted", "true");
    await expect(mobileRow.getByTestId("conversation-muted-indicator"))
      .toBeVisible();
    await expect.poll(() => mobileApi.mutedCalls).toEqual([
      { conversationId: data.conversationId, muted: true },
    ]);

    await mobileContext.close();
  });

  test("mobile swipe left on a message quotes it without interfering with swipe right back", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    await expect(page.getByPlaceholder("Search chats...")).toBeVisible({
      timeout: 15_000,
    });
    await page.getByText("Test Conversation").first().click();
    await expect(page.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 10_000,
    });
    const targetMsg = data.messages[0];
    const msgRow = page.locator(`[data-message-id="${targetMsg.id}"]`);
    await expect(msgRow).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("#mobile-chat-panel")).toHaveAttribute(
      "data-swipe-back-state",
      "idle",
    );

    // 1. Short slow leftward drag reveals badge without arming, then springs back with no reply bar
    const shortSwipe = await page.evaluate(async (id) => {
      const row = document.querySelector<HTMLElement>(
        `[data-message-id="${id}"]`,
      )!;
      const content = row.querySelector<HTMLElement>(
        "[data-swipe-reply-content]",
      )!;
      const badge = row.querySelector<HTMLElement>(
        "[data-swipe-reply-badge]",
      )!;
      const rect = row.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 41,
          target: row,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      row.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(260)],
        }),
      );
      row.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(240)],
        }),
      );
      await new Promise((r) => setTimeout(r, 80));
      row.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(224)],
        }),
      );
      await new Promise((r) => setTimeout(r, 80));
      row.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(223)],
        }),
      );
      const state = row.dataset.swipeReplyState;
      const armed = badge.dataset.armed;
      const badgeOpacity = Number(getComputedStyle(badge).opacity);
      const m = getComputedStyle(content).transform.match(
        /matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*([-\d.]+)/,
      );
      const tx = m ? Number(m[1]) : 0;
      row.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
      return { state, armed, badgeOpacity, tx };
    }, targetMsg.id);

    expect(shortSwipe.state).toBe("dragging");
    expect(shortSwipe.armed).toBe("false");
    expect(shortSwipe.badgeOpacity).toBeGreaterThan(0.5);
    expect(shortSwipe.tx).toBeLessThan(-20);
    await expect(msgRow).toHaveAttribute("data-swipe-reply-state", "idle");
    await expect(page.getByTestId("reply-bar")).toHaveCount(0);

    // 2. Full leftward swipe arms badge, springs back, and opens quote reply bar
    const fullSwipe = await page.evaluate((id) => {
      const row = document.querySelector<HTMLElement>(
        `[data-message-id="${id}"]`,
      )!;
      const badge = row.querySelector<HTMLElement>(
        "[data-swipe-reply-badge]",
      )!;
      const rect = row.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 42,
          target: row,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      row.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(280)],
        }),
      );
      row.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(240)],
        }),
      );
      row.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(185)],
        }),
      );
      const armed = badge.dataset.armed;
      row.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
      return { armed };
    }, targetMsg.id);

    expect(fullSwipe.armed).toBe("true");
    const replyBar = page.getByTestId("reply-bar");
    await expect(replyBar).toBeVisible({ timeout: 3_000 });
    await expect(replyBar).toContainText(targetMsg.text);
    await expect(msgRow).toHaveAttribute("data-swipe-reply-state", "idle");

    // 3. Swipe right starting on the same message still navigates back to chats list
    await page.evaluate((id) => {
      const row = document.querySelector<HTMLElement>(
        `[data-message-id="${id}"]`,
      )!;
      const rect = row.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({
          identifier: 43,
          target: row,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      row.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(30)],
        }),
      );
      row.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(80)],
        }),
      );
      row.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(240)],
        }),
      );
      row.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
    }, targetMsg.id);

    await expect(page.locator("#mobile-chat-panel")).toHaveCount(0, {
      timeout: 5_000,
    });
    await expect(page.getByPlaceholder("Search chats...")).toBeVisible();

    await context.close();
  });

  test("mobile overscroll gently pulls and stretches at scroll edges and springs back cleanly", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto("/chat");

    const chatsScroll = page.getByTestId("chats-list-scroll");
    await expect(chatsScroll).toBeVisible({ timeout: 15_000 });
    await expect(chatsScroll).toHaveAttribute("data-overscroll-state", "idle");

    const chatsPull = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(
        '[data-testid="chats-list-scroll"]',
      )!;
      const rect = el.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const mkTouch = (y: number) =>
        new Touch({
          identifier: 51,
          target: el,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      el.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(260)],
        }),
      );
      el.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(310)],
        }),
      );
      el.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(400)],
        }),
      );
      const state = el.dataset.overscrollState;
      const edge = el.dataset.overscrollEdge;
      const origin = el.style.transformOrigin;
      const transform = el.style.transform;
      el.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
      return { state, edge, origin, transform };
    });

    expect(chatsPull.state).toBe("pulling");
    expect(chatsPull.edge).toBe("top");
    expect(chatsPull.origin).toContain("top");
    expect(chatsPull.transform).toContain("scaleY(1.0");
    await expect(chatsScroll).toHaveAttribute("data-overscroll-state", "idle", {
      timeout: 3_000,
    });

    await page.getByText("Test Conversation").first().click();
    const messageList = page.getByTestId("message-list");
    await expect(messageList).toBeVisible({ timeout: 10_000 });
    await expect(page.locator(`[data-message-id="${data.messages[0].id}"]`))
      .toBeVisible({ timeout: 10_000 });
    await expect(page.locator("#mobile-chat-panel")).toHaveAttribute(
      "data-swipe-back-state",
      "idle",
    );

    const bottomPull = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(
        '[data-testid="message-list"]',
      )!;
      const rect = el.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const mkTouch = (y: number) =>
        new Touch({
          identifier: 52,
          target: el,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      el.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(500)],
        }),
      );
      el.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(440)],
        }),
      );
      el.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(340)],
        }),
      );
      const state = el.dataset.overscrollState;
      const edge = el.dataset.overscrollEdge;
      const origin = el.style.transformOrigin;
      const transform = el.style.transform;
      el.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
        }),
      );
      return { state, edge, origin, transform };
    });

    expect(bottomPull.state).toBe("pulling");
    expect(bottomPull.edge).toBe("bottom");
    expect(bottomPull.origin).toContain("bottom");
    expect(bottomPull.transform).toMatch(/translate3d\(0(?:px)?, -\d/);
    expect(bottomPull.transform).toContain("scaleY(1.0");
    await expect(messageList).toHaveAttribute("data-overscroll-state", "idle", {
      timeout: 3_000,
    });
    const restingTransform = await messageList.evaluate((el) =>
      (el as HTMLElement).style.transform
    );
    expect(restingTransform).toBe("");

    await context.close();
  });

  test("clicking a notification with cached push messages and full history lands on the last message", async ({ browser }) => {
    const now = Date.now();
    const history = await Promise.all(
      Array.from({ length: 60 }, async (_, i) => {
        const isLongBotReply = i >= 55;
        const text = isLongBotReply
          ? `Bot reply #${i + 1}\n\n` +
            Array.from(
              { length: 8 },
              (_, p) =>
                `Paragraph ${
                  p + 1
                } of a detailed assistant reply explaining the architecture and next steps.`,
            ).join("\n\n")
          : `History message #${
            i + 1
          } with enough copy to fill vertical height in the chat viewport`;
        return {
          id: crypto.randomUUID(),
          payload: await makeEncryptedMessage(
            data.conversationKey,
            i % 2 === 0 ? data.bob : data.alice,
            text,
          ),
          text,
          timestamp: now - (65 - i) * 1_000,
          senderPublicSignKey: i % 2 === 0
            ? data.bob.publicSignKey
            : data.alice.publicSignKey,
        };
      }),
    );
    const cachedPushMsgs = history.slice(55, 59);
    const longData: TestData = { ...data, messages: history };

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await setupMessengerMocks(page, longData);
    await page.route("**/api.aliceandbot.com/**", async (route) => {
      const parsed = JSON.parse(route.request().postData() ?? "{}");
      if (parsed.endpoint === "getMessages") {
        await new Promise((r) => setTimeout(r, 350));
        const msgs = [...history]
          .sort((a, b) => b.timestamp - a.timestamp)
          .map(({ id, payload, timestamp }) => ({ id, payload, timestamp }));
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ messages: msgs, hasMore: true }),
        });
      }
      if (parsed.endpoint === "mintInstantToken") {
        await new Promise((r) => setTimeout(r, 700));
      }
      return route.fallback();
    });

    await injectMessengerCredentials(page, longData, credKey);
    await page.goto("/");
    await page.evaluate(
      async ({ convId, convKey, storedMsgs }) => {
        await new Promise<void>((resolve, reject) => {
          const req = indexedDB.open("alicebot_push_store", 1);
          req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains("kv")) {
              req.result.createObjectStore("kv");
            }
          };
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const tx = req.result.transaction("kv", "readwrite");
            const store = tx.objectStore("kv");
            store.put(convKey, `conv_key:${convId}`);
            store.put(storedMsgs, `conv_msgs:${convId}`);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          };
        });
      },
      {
        convId: longData.conversationId,
        convKey: longData.conversationKey,
        storedMsgs: cachedPushMsgs.map(({ id, payload, timestamp }) => ({
          id,
          payload,
          timestamp,
        })),
      },
    );

    // 1. Cold open from notification click (/chat?c=...) with cached push messages -> delayed full history
    await page.goto(`/chat?c=${encodeURIComponent(longData.conversationId)}`);
    const list = page.getByTestId("message-list");
    await expect(list.getByText("Bot reply #59")).toBeAttached({
      timeout: 15_000,
    });
    await expect(list.getByText("Bot reply #60")).toBeAttached({
      timeout: 15_000,
    });
    await expect(list.getByText("History message #1 with")).toBeAttached({
      timeout: 15_000,
    });
    await expect(page.getByTestId("messages-syncing-indicator")).toHaveCount(
      0,
      { timeout: 10_000 },
    );
    await expect.poll(
      () =>
        list.evaluate((el) =>
          Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight)
        ),
      { timeout: 5_000 },
    ).toBeLessThan(5);

    // 2. Single-shot history replacement after cached push messages (prepends older messages AND appends newer last message)
    // must not be hijacked by browser scroll anchoring and must land at the very bottom.
    const singleShotDist = await page.evaluate(async () => {
      const box = document.querySelector("chat-box") as
        & HTMLElement
        & {
          conversationId: string;
          messages: unknown[];
          canLoadMore: boolean;
          isLoading: boolean;
          isSyncing: boolean;
          updateComplete: Promise<boolean>;
        };
      const el = box.querySelector(
        '[data-testid="message-list"]',
      ) as HTMLElement;
      const mkMsg = (i: number, tall = false) => ({
        id: `notif-repro-${i}`,
        authorId: "bob",
        authorName: "Bob",
        text: tall
          ? `Message #${i}\n\n` +
            Array.from(
              { length: 8 },
              (_, p) => `Line ${p + 1} of a detailed bot response.`,
            ).join("\n\n")
          : `Message #${i} with enough text to take up vertical space in the viewport`,
        timestamp: Date.now() - (100 - i) * 1000,
      });
      const allMsgs = Array.from(
        { length: 60 },
        (_, i) => mkMsg(i + 1, i >= 55),
      );

      box.conversationId = "conv-notif-repro";
      box.isLoading = false;
      box.isSyncing = true;
      box.canLoadMore = false;
      box.messages = allMsgs.slice(55, 59);
      await box.updateComplete;
      await new Promise((r) => setTimeout(r, 250));

      box.isSyncing = false;
      box.messages = allMsgs;
      await box.updateComplete;
      await new Promise((r) => setTimeout(r, 400));
      return Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight);
    });
    expect(singleShotDist).toBeLessThan(5);

    // 3. Notification click arriving while tab is hidden re-scrolls to bottom when window becomes visible
    await list.evaluate((el) => {
      el.scrollTop = 80;
      el.dispatchEvent(new Event("scroll"));
    });
    await page.waitForTimeout(50);
    await page.evaluate((convId) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      navigator.serviceWorker.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "alice:select-conversation", conversationId: convId },
        }),
      );
      // Simulate scroll position still away from bottom while hidden, then becoming visible
      const el = document.querySelector<HTMLElement>(
        '[data-testid="message-list"]',
      );
      if (el) {
        el.scrollTop = 80;
        el.dispatchEvent(new Event("scroll"));
      }
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, longData.conversationId);
    await expect.poll(
      () =>
        list.evaluate((el) =>
          Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight)
        ),
      { timeout: 5_000 },
    ).toBeLessThan(5);

    await context.close();
  });

  test("reopening mobile messenger into the last chat returns to the chat list on back instead of exiting", async ({ browser }) => {
    const mobileContextOptions = {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    };

    // 1. Cold open to /chat with a remembered last conversation (Android PWA start_url)
    const context = await browser.newContext(mobileContextOptions);
    const page = await context.newPage();
    await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.addInitScript(
      ({ key, convId }) => {
        localStorage.setItem(key, convId);
      },
      {
        key: `alicebot_last_conversation:${data.alice.publicSignKey}`,
        convId: data.conversationId,
      },
    );
    await page.goto("/chat");
    await expect(page.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 15_000,
    });
    expect(new URL(page.url()).searchParams.get("c")).toBe(data.conversationId);

    // System back (history) returns to chat list instead of leaving /chat
    await page.goBack();
    await expect(page.locator("#mobile-chat-panel")).toHaveCount(0, {
      timeout: 5_000,
    });
    expect(new URL(page.url()).pathname).toBe("/chat");
    expect(new URL(page.url()).searchParams.get("c")).toBeNull();
    await expect(page.getByText("Test Conversation").first()).toBeVisible({
      timeout: 5_000,
    });
    await context.close();

    // 2. Cold open with no user gesture + platform close request (Android hardware/gesture back via CloseWatcher)
    const closeWatcherContext = await browser.newContext(mobileContextOptions);
    const closeWatcherPage = await closeWatcherContext.newPage();
    await setupMessengerMocks(closeWatcherPage, data);
    await injectMessengerCredentials(closeWatcherPage, data, credKey);
    await closeWatcherPage.addInitScript(
      ({ key, convId }) => {
        localStorage.setItem(key, convId);
        const NativeCloseWatcher = Reflect.get(globalThis, "CloseWatcher");
        if (typeof NativeCloseWatcher === "function") {
          const tracked: unknown[] = [];
          Reflect.set(globalThis, "__trackedCloseWatchers", tracked);
          const WrappedCloseWatcher = function () {
            const instance = Reflect.construct(NativeCloseWatcher, []);
            tracked.push(instance);
            return instance;
          };
          Reflect.set(globalThis, "CloseWatcher", WrappedCloseWatcher);
        }
      },
      {
        key: `alicebot_last_conversation:${data.alice.publicSignKey}`,
        convId: data.conversationId,
      },
    );
    await closeWatcherPage.goto("/chat");
    await expect(closeWatcherPage.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 15_000,
    });
    // Trigger the native CloseWatcher close request (same path as Android hardware/gesture back)
    const triggeredCloseWatcher = await closeWatcherPage.evaluate(() => {
      const tracked: unknown = Reflect.get(
        globalThis,
        "__trackedCloseWatchers",
      );
      if (!Array.isArray(tracked) || tracked.length === 0) return false;
      const watcher: unknown = tracked[tracked.length - 1];
      if (
        typeof watcher === "object" &&
        watcher !== null &&
        "requestClose" in watcher &&
        typeof watcher.requestClose === "function"
      ) {
        watcher.requestClose();
        return true;
      }
      return false;
    });
    expect(triggeredCloseWatcher).toBe(true);
    await expect(closeWatcherPage.locator("#mobile-chat-panel")).toHaveCount(
      0,
      { timeout: 5_000 },
    );
    expect(new URL(closeWatcherPage.url()).pathname).toBe("/chat");
    expect(new URL(closeWatcherPage.url()).searchParams.get("c")).toBeNull();
    // We are back at history index 0 (no duplicate /chat entry behind us)
    expect(
      await closeWatcherPage.evaluate(() => {
        const nav: unknown = Reflect.get(globalThis, "navigation");
        if (
          typeof nav !== "object" || nav === null || !("currentEntry" in nav)
        ) {
          return { index: 0, urls: [] as string[] };
        }
        const entry = nav.currentEntry;
        const entriesFn = "entries" in nav && typeof nav.entries === "function"
          ? nav.entries
          : null;
        const rawEntries: unknown[] = entriesFn ? entriesFn.call(nav) : [];
        return {
          index: typeof entry === "object" && entry !== null && "index" in entry
            ? entry.index
            : -1,
          urls: rawEntries.map((e) =>
            typeof e === "object" && e !== null && "url" in e
              ? String(e.url)
              : ""
          ),
        };
      }),
    ).toEqual({
      index: 0,
      urls: [
        "http://localhost:3000/chat",
        `http://localhost:3000/chat?c=${
          encodeURIComponent(data.conversationId)
        }`,
      ],
    });
    await closeWatcherContext.close();

    // 3. Cold open directly to /chat?c=... (e.g., notification openWindow or Android restoring URL) + reload
    const directContext = await browser.newContext(mobileContextOptions);
    const directPage = await directContext.newPage();
    await setupMessengerMocks(directPage, data);
    await injectMessengerCredentials(directPage, data, credKey);
    await directPage.goto(
      `/chat?c=${encodeURIComponent(data.conversationId)}`,
    );
    await expect(directPage.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 15_000,
    });
    const historyLengthBeforeReload = await directPage.evaluate(() =>
      globalThis.history.length
    );
    // Reloading should not stack duplicate /chat entries
    await directPage.reload();
    await expect(directPage.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 15_000,
    });
    expect(await directPage.evaluate(() => globalThis.history.length)).toBe(
      historyLengthBeforeReload,
    );
    await directPage.goBack();
    await expect(directPage.locator("#mobile-chat-panel")).toHaveCount(0, {
      timeout: 5_000,
    });
    expect(new URL(directPage.url()).pathname).toBe("/chat");
    expect(new URL(directPage.url()).searchParams.get("c")).toBeNull();
    expect(
      await directPage.evaluate(() => {
        const nav: unknown = Reflect.get(globalThis, "navigation");
        if (
          typeof nav !== "object" || nav === null || !("currentEntry" in nav)
        ) {
          return 0;
        }
        const entry = nav.currentEntry;
        return typeof entry === "object" && entry !== null && "index" in entry
          ? entry.index
          : -1;
      }),
    ).toBe(0);
    await directContext.close();
  });

  test("mobile chat bubbles use wider horizontal space without overflowing in 1:1 and group chats", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const now = Date.now();
    const { wsMock } = await setupMessengerMocks(page, data);
    await injectMessengerCredentials(page, data, credKey);
    await page.goto(`/chat?c=${data.conversationId}`);

    await expect(page.locator("#mobile-chat-panel")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("message-list")).toBeVisible({
      timeout: 15_000,
    });

    const longOutgoing = "OUTGOING-WIDE-CHECK: " +
      "This long outgoing message fills the mobile bubble width cleanly across multiple lines while keeping a clear gutter. "
        .repeat(3);
    const longIncoming1 = "INCOMING-WIDE-ONE: " +
      "This long incoming message fills the mobile bubble width cleanly across multiple lines while keeping a clear gutter. "
        .repeat(3);
    const longIncoming2 = "INCOMING-WIDE-TWO: " +
      "This second consecutive incoming message verifies group-chat alignment and prevents overflow on mobile screens. "
        .repeat(3);

    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.alice,
        longOutgoing,
      ),
      timestamp: now + 5_000,
      senderPublicSignKey: data.alice.publicSignKey,
    });
    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        longIncoming1,
      ),
      timestamp: now + 6_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });

    const outgoingBubble = page.locator(".msg-bubble", {
      hasText: "OUTGOING-WIDE-CHECK:",
    });
    const incomingBubble1 = page.locator(".msg-bubble", {
      hasText: "INCOMING-WIDE-ONE:",
    });
    await expect(outgoingBubble).toBeVisible({ timeout: 10_000 });
    await expect(incomingBubble1).toBeVisible({ timeout: 10_000 });

    const oneToOne = await page.evaluate(() => {
      const vw = globalThis.innerWidth;
      const msgList = document.querySelector<HTMLElement>(
        '[data-testid="message-list"]',
      )!;
      const bubbles = Array.from(
        document.querySelectorAll<HTMLElement>(".msg-bubble"),
      );
      const findBox = (marker: string) => {
        const el = bubbles.find((b) => b.textContent?.includes(marker))!;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width };
      };
      return {
        vw,
        docScrollWidth: document.documentElement.scrollWidth,
        msgListScrollWidth: msgList.scrollWidth,
        msgListClientWidth: msgList.clientWidth,
        incoming: findBox("INCOMING-WIDE-ONE:"),
        outgoing: findBox("OUTGOING-WIDE-CHECK:"),
      };
    });

    expect(oneToOne.docScrollWidth).toBeLessThanOrEqual(oneToOne.vw);
    expect(oneToOne.msgListScrollWidth).toBeLessThanOrEqual(
      oneToOne.msgListClientWidth + 1,
    );
    expect(oneToOne.incoming.width).toBeGreaterThanOrEqual(325);
    expect(oneToOne.incoming.width).toBeLessThanOrEqual(355);
    expect(oneToOne.incoming.left).toBeLessThanOrEqual(10);
    expect(oneToOne.vw - oneToOne.incoming.right).toBeGreaterThanOrEqual(35);

    expect(oneToOne.outgoing.width).toBeGreaterThanOrEqual(325);
    expect(oneToOne.outgoing.width).toBeLessThanOrEqual(355);
    expect(oneToOne.vw - oneToOne.outgoing.right).toBeLessThanOrEqual(10);
    expect(oneToOne.outgoing.left).toBeGreaterThanOrEqual(35);

    wsMock.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        longIncoming2,
      ),
      timestamp: now + 7_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    const incomingBubble2 = page.locator(".msg-bubble", {
      hasText: "INCOMING-WIDE-TWO:",
    });
    await expect(incomingBubble2).toBeVisible({ timeout: 10_000 });

    await page.evaluate(async () => {
      const box = document.querySelector("chat-box");
      if (box && "updateComplete" in box) {
        Reflect.set(box, "isGroupChat", true);
        await box.updateComplete;
        const msgs = Array.from(box.querySelectorAll("chat-message"));
        await Promise.all(
          msgs.map((m) =>
            "updateComplete" in m ? m.updateComplete : Promise.resolve()
          ),
        );
      }
    });

    await expect(page.locator("chat-message chat-avatar").first()).toBeVisible({
      timeout: 5_000,
    });

    const groupMetrics = await page.evaluate(() => {
      const vw = globalThis.innerWidth;
      const msgList = document.querySelector<HTMLElement>(
        '[data-testid="message-list"]',
      )!;
      const bubbles = Array.from(
        document.querySelectorAll<HTMLElement>(".msg-bubble"),
      );
      const findBox = (marker: string) => {
        const el = bubbles.find((b) => b.textContent?.includes(marker))!;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width };
      };
      return {
        vw,
        docScrollWidth: document.documentElement.scrollWidth,
        msgListScrollWidth: msgList.scrollWidth,
        msgListClientWidth: msgList.clientWidth,
        first: findBox("INCOMING-WIDE-ONE:"),
        second: findBox("INCOMING-WIDE-TWO:"),
      };
    });

    expect(groupMetrics.docScrollWidth).toBeLessThanOrEqual(groupMetrics.vw);
    expect(groupMetrics.msgListScrollWidth).toBeLessThanOrEqual(
      groupMetrics.msgListClientWidth + 1,
    );
    expect(Math.abs(groupMetrics.first.left - groupMetrics.second.left))
      .toBeLessThanOrEqual(1);
    expect(groupMetrics.first.left).toBeGreaterThanOrEqual(44);
    expect(groupMetrics.first.left).toBeLessThanOrEqual(48);
    expect(Math.abs(groupMetrics.first.right - groupMetrics.second.right))
      .toBeLessThanOrEqual(1);
    expect(groupMetrics.first.right).toBeLessThanOrEqual(360);
    expect(groupMetrics.first.width).toBeGreaterThanOrEqual(295);
    expect(groupMetrics.second.width).toBeGreaterThanOrEqual(295);

    await context.close();

    // Desktop (>768px) remains capped at <= 600px
    const desktopContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const desktopPage = await desktopContext.newPage();
    const { wsMock: desktopWs } = await setupMessengerMocks(desktopPage, data);
    await injectMessengerCredentials(desktopPage, data, credKey);
    await desktopPage.goto(`/chat?c=${data.conversationId}`);
    await expect(desktopPage.getByTestId("message-list")).toBeVisible({
      timeout: 15_000,
    });
    desktopWs.pushNewMessage({
      id: crypto.randomUUID(),
      payload: await makeEncryptedMessage(
        data.conversationKey,
        data.bob,
        "DESKTOP-CAP-CHECK: " +
          "This extra long message on desktop must still stop at the 600px max width cap cleanly. "
            .repeat(5),
      ),
      timestamp: Date.now() + 8_000,
      senderPublicSignKey: data.bob.publicSignKey,
    });
    const desktopBubble = desktopPage.locator(".msg-bubble", {
      hasText: "DESKTOP-CAP-CHECK:",
    });
    await expect(desktopBubble).toBeVisible({ timeout: 10_000 });
    const desktopWidth = await desktopBubble.evaluate((el) =>
      el.getBoundingClientRect().width
    );
    expect(desktopWidth).toBeLessThanOrEqual(600.5);
    expect(desktopWidth).toBeGreaterThanOrEqual(500);
    await desktopContext.close();
  });
});
