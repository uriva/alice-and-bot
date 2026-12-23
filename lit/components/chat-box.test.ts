import { assertEquals, assertMatch, assertStringIncludes } from "@std/assert";
import { suggestedMessageButtonStyle } from "./design.ts";
import {
  resolveSuggestedMessage,
  shouldApplyInitialInput,
  shouldAutoFocusInput,
} from "./utils.ts";

Deno.test(
  "chat-box template assigns dir to spinner indicator container and text span based on textDirection",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertMatch(
      code,
      /<div[^>]*data-testid="spinner-indicator"[^>]*dir="\$\{direction\}"[^>]*style="\$\{indicatorTextStyle\([^)]*isRtl[^)]*\)\}"/,
    );
    assertMatch(
      code,
      /<span[^>]*data-testid="spinner-text"[^>]*dir="\$\{direction\}"[^>]*>\$\{spinner\s*\.\s*text\}<\/span>/,
    );
  },
);

Deno.test(
  "chat-box indicatorTextStyle applies start alignment and RTL padding",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertMatch(
      code,
      /indicatorTextStyle[\s\S]*?padding:\$\{isRtl \? "6px 44px 6px 12px" : "6px 12px 6px 44px"\}/,
    );
    assertMatch(
      code,
      /indicatorTextStyle[\s\S]*?text-align:start/,
    );
  },
);

Deno.test(
  "chat-box linearBarTrackStyle aligns to the right on RTL",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertMatch(
      code,
      /linearBarTrackStyle[\s\S]*?margin-left:auto;margin-right:0/,
    );
  },
);

Deno.test(
  "chat-box header menu and close buttons share headerButtonStyle and centered SVG icons",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertMatch(
      code,
      /headerButtonStyle[\s\S]*?font-size:16px;line-height:1;flex-shrink:0/,
    );
    assertMatch(
      code,
      /data-testid="widget-close-button"[\s\S]*?style="\$\{headerButtonStyle\}"[\s\S]*?\$\{faTimes\}/,
    );
  },
);

Deno.test(
  "chat-box input row buttons share 18px icon sizing and hide send-button when inactive",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const iconsCode = Deno.readTextFileSync(
      new URL("./icons.ts", import.meta.url).pathname,
    );
    assertMatch(
      iconsCode,
      /faPaperclip = icon\(\s*"[^"]+",\s*"0 61 450 450"/,
    );
    assertMatch(
      chatBoxCode,
      /attachButtonStyle[\s\S]*?font-size:18px;line-height:1/,
    );
    assertMatch(
      chatBoxCode,
      /showActionBtn = showMic \|\| showStop \|\| showSendBtn/,
    );
    assertMatch(
      chatBoxCode,
      /data-testid="send-button"[\s\S]*?display:\$\{showActionBtn\s*\?\s*"flex"\s*:\s*"none"\}/,
    );
  },
);

Deno.test(
  "chat-box and connected-chat render suggestedMessages in empty state with light and dark mode support",
  () => {
    assertEquals(resolveSuggestedMessage("Hello!"), {
      label: "Hello!",
      text: "Hello!",
    });
    assertEquals(
      resolveSuggestedMessage({
        label: "Check status",
        text: "Are any of my lines disconnected?",
      }),
      {
        label: "Check status",
        text: "Are any of my lines disconnected?",
      },
    );

    const lightStyle = suggestedMessageButtonStyle(false);
    const darkStyle = suggestedMessageButtonStyle(true);
    assertStringIncludes(lightStyle, "rgba(255,255,255,0.88)");
    assertStringIncludes(darkStyle, "rgba(255,255,255,0.04)");

    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const connectedChatCode = Deno.readTextFileSync(
      new URL("./connected-chat.ts", import.meta.url).pathname,
    );
    assertMatch(
      chatBoxCode,
      /data-testid="suggested-messages"[\s\S]*?data-testid="suggested-message"[\s\S]*?this\._sendSuggestedMessage\(text\)/,
    );
    assertMatch(
      connectedChatCode,
      /\.suggestedMessages="\$\{this\.suggestedMessages\}"/,
    );
  },
);

Deno.test(
  "shouldAutoFocusInput suppresses auto-focus on mobile, touch-only devices, or when disableAutoFocus is set",
  () => {
    assertEquals(
      shouldAutoFocusInput({
        isMobile: false,
        disableAutoFocus: false,
        isTouchDevice: false,
      }),
      true,
    );
    assertEquals(
      shouldAutoFocusInput({
        isMobile: true,
        disableAutoFocus: false,
        isTouchDevice: false,
      }),
      false,
    );
    assertEquals(
      shouldAutoFocusInput({
        isMobile: false,
        disableAutoFocus: true,
        isTouchDevice: false,
      }),
      false,
    );
    assertEquals(
      shouldAutoFocusInput({
        isMobile: false,
        disableAutoFocus: false,
        isTouchDevice: true,
      }),
      false,
    );
  },
);

Deno.test(
  "chat-box renders back arrow button when onBack is provided and connected-chat forwards onBack and disableAutoFocus",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const connectedChatCode = Deno.readTextFileSync(
      new URL("./connected-chat.ts", import.meta.url).pathname,
    );
    assertMatch(
      chatBoxCode,
      /data-testid="back-to-chats-button"[\s\S]*?style="\$\{headerButtonStyle\}"[\s\S]*?\$\{faArrowLeft\}/,
    );
    assertMatch(
      connectedChatCode,
      /\.onBack="\$\{this\.onBack\}"/,
    );
    assertMatch(
      connectedChatCode,
      /\.disableAutoFocus="\$\{this\.disableAutoFocus\}"/,
    );
  },
);

Deno.test(
  "chat-box message input styles placeholder, focus ring, and contrast-aware text/icon colors",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertStringIncludes(chatBoxCode, "defaultInputBackground(isDark)");
    assertStringIncludes(chatBoxCode, "inputTextColor(isDark, custom)");
    assertStringIncludes(chatBoxCode, "inputBorderColor(isDark, custom)");
    assertStringIncludes(
      chatBoxCode,
      '[data-testid="message-input"]::placeholder',
    );
    assertStringIncludes(chatBoxCode, '[data-testid="message-input"]:focus');
  },
);

Deno.test(
  "chat-box gates playNotificationSound behind enableNotificationSound and PWA disables Alice ding sound",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const connectedChatCode = Deno.readTextFileSync(
      new URL("./connected-chat.ts", import.meta.url).pathname,
    );
    const pwaChatCode = Deno.readTextFileSync(
      new URL("../../landing/src/chat.ts", import.meta.url).pathname,
    );
    assertMatch(
      chatBoxCode,
      /if\s*\(\s*this\.enableNotificationSound\s*&&\s*justCompleted\.length\s*>\s*0\s*\)\s*\{\s*playNotificationSound\(\);/,
    );
    assertMatch(
      chatBoxCode,
      /if\s*\(\s*this\.enableNotificationSound\s*&&\s*document\.hidden\s*&&\s*newIncoming\.length\s*>\s*0\s*\)\s*\{\s*playNotificationSound\(\);/,
    );
    assertMatch(
      connectedChatCode,
      /\.enableNotificationSound="\$\{this\.enableNotificationSound\}"/,
    );
    assertMatch(
      pwaChatCode,
      /\.enableNotificationSound="\$\{false\}"/,
    );
    assertMatch(
      chatBoxCode,
      /data-testid="menu-toggle-mute-notifications"/,
    );
    assertMatch(
      chatBoxCode,
      /data-testid="header-toggle-mute-button"/,
    );
  },
);

Deno.test(
  "shouldApplyInitialInput prefills empty input once without overwriting user typing and connected-chat forwards initialInput",
  () => {
    assertEquals(
      shouldApplyInitialInput({
        initialInput: "I want to automate my business",
        lastAppliedInitialInput: "",
        currentInput: "",
      }),
      true,
    );
    assertEquals(
      shouldApplyInitialInput({
        initialInput: "I want to automate my business",
        lastAppliedInitialInput: "I want to automate my business",
        currentInput: "",
      }),
      false,
    );
    assertEquals(
      shouldApplyInitialInput({
        initialInput: "I want to automate my business",
        lastAppliedInitialInput: "",
        currentInput: "already typing",
      }),
      false,
    );
    assertEquals(
      shouldApplyInitialInput({
        initialInput: "",
        lastAppliedInitialInput: "",
        currentInput: "",
      }),
      false,
    );

    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const connectedChatCode = Deno.readTextFileSync(
      new URL("./connected-chat.ts", import.meta.url).pathname,
    );
    assertMatch(chatBoxCode, /initialInput:\s*\{\s*type:\s*String\s*\}/);
    assertMatch(
      connectedChatCode,
      /\.initialInput="\$\{this\.initialInput\}"/,
    );
  },
);

Deno.test(
  "spinner and progress indicators wrap long unbroken text and constrain width to prevent mobile overflow",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertMatch(
      chatBoxCode,
      /const indicatorTextStyle =[\s\S]*?max-width:100%[\s\S]*?overflow-wrap:anywhere/,
    );
    assertMatch(
      chatBoxCode,
      /const linearBarTrackStyle =[\s\S]*?max-width:100%/,
    );
  },
);

Deno.test(
  "chat-box does not snap to bottom while user is touching the message list and guards deferred rAF scroll",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertStringIncludes(chatBoxCode, "_userTouchingMessages");
    assertStringIncludes(chatBoxCode, "isNearBottom(");
    assertMatch(
      chatBoxCode,
      /requestAnimationFrame\(\(\)\s*=>\s*\{[\s\S]*?if\s*\(\s*!this\._userTouchingMessages[\s\S]*?this\._scrollToBottom\(\)/,
    );
  },
);

Deno.test(
  "chat-box resets scroll state on conversationId change, ignores programmatic scroll echoes, and connected-chat forwards conversationId and scrollToBottom",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const connectedChatCode = Deno.readTextFileSync(
      new URL("./connected-chat.ts", import.meta.url).pathname,
    );
    assertMatch(chatBoxCode, /conversationId:\s*\{\s*type:\s*String\s*\}/);
    assertStringIncludes(chatBoxCode, "isProgrammaticScrollEvent(");
    assertStringIncludes(chatBoxCode, "public scrollToBottom =");
    assertMatch(
      chatBoxCode,
      /changed\.has\("conversationId"\)[\s\S]*?this\._initialLoad = true[\s\S]*?this\._stuckToBottom = true/,
    );
    assertMatch(
      connectedChatCode,
      /\.conversationId="\$\{targetId\}"/,
    );
    assertStringIncludes(connectedChatCode, "public scrollToBottom =");
  },
);

Deno.test(
  "chat-box syncs silently without a top loading bar, Syncing pill, or chunky 40px spinner",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertEquals(chatBoxCode.includes("Syncing…"), false);
    assertEquals(chatBoxCode.includes("width:40px;height:40px"), false);
    assertEquals(
      chatBoxCode.includes('data-testid="messages-syncing-indicator"'),
      false,
    );
    assertStringIncludes(chatBoxCode, "spinnerFadeIn");
  },
);

Deno.test(
  "chat-box applies optimistic reactions, edits, reply quotes, locations, and attachments immediately",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertStringIncludes(chatBoxCode, "_optimisticReactions");
    assertStringIncludes(chatBoxCode, "_optimisticEdits");
    assertStringIncludes(chatBoxCode, "applyOptimisticReactions(");
    assertStringIncludes(chatBoxCode, "applyOptimisticEdits(");
    assertStringIncludes(chatBoxCode, "createLocalAttachment(");
    assertStringIncludes(chatBoxCode, "this._handleReact(");
    assertStringIncludes(chatBoxCode, "this._handleEdit(");
  },
);

Deno.test(
  "chat-box keeps pasted oversized text in input and confirms cut-on-send or sending as a .txt file",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertEquals(chatBoxCode.includes("_oversizedPaste"), false);
    assertStringIncludes(chatBoxCode, "_confirmOversizedSend");
    assertStringIncludes(chatBoxCode, "truncateTextToFit(");
    assertStringIncludes(chatBoxCode, "resolveOversizedTextOffer(");
    assertStringIncludes(chatBoxCode, "createTxtFileFromText(");
    assertStringIncludes(chatBoxCode, 'data-testid="oversized-text-offer"');
    assertStringIncludes(chatBoxCode, 'data-testid="send-as-txt-button"');
    assertStringIncludes(chatBoxCode, 'data-testid="attach-as-txt-button"');
    assertStringIncludes(chatBoxCode, 'data-testid="cut-and-send-button"');
    assertStringIncludes(chatBoxCode, 'data-testid="dismiss-txt-offer-button"');
  },
);

Deno.test(
  "chat-box disables CSS scroll anchoring and keeps initial bottom-pinning across syncing history updates",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const landingChatCode = Deno.readTextFileSync(
      new URL("../../landing/src/chat.ts", import.meta.url).pathname,
    );
    assertStringIncludes(chatBoxCode, "overflow-anchor:none");
    assertMatch(
      chatBoxCode,
      /if\s*\(\s*this\.messages\.length > 0 && !this\.isLoading && !this\.isSyncing\s*\)\s*\{\s*this\._initialLoad = false;/,
    );
    assertStringIncludes(landingChatCode, "pendingNotificationScroll");
  },
);

Deno.test(
  "chat-box renders typing indicator in a non-shifting overlay and preserves auto-scroll across child renders and shrink-clamped scroll events",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    const typingCode = Deno.readTextFileSync(
      new URL("./chat-typing-indicator.ts", import.meta.url).pathname,
    );
    assertStringIncludes(chatBoxCode, 'data-testid="typing-indicator-overlay"');
    assertStringIncludes(chatBoxCode, "typingSlotPaddingPx");
    assertStringIncludes(chatBoxCode, "_pendingAutoScroll");
    assertStringIncludes(chatBoxCode, "lastLitChild");
    assertStringIncludes(chatBoxCode, "_onMessagesWheel");
    assertStringIncludes(chatBoxCode, "_onMessagesPointerDown");
    assertStringIncludes(typingCode, "typingFadeIn");
    assertStringIncludes(typingCode, "typingDotWave");
    assertStringIncludes(typingCode, "prefers-reduced-motion");
    assertEquals(typingCode.includes("backdrop-filter"), false);
    assertEquals(typingCode.includes("border:1px"), false);
  },
);

Deno.test(
  "chat-box uses tighter mobile list horizontal padding, reacts to viewport width changes, and forwards mobile/group flags to stream messages",
  () => {
    const chatBoxCode = Deno.readTextFileSync(
      new URL("./chat-box.ts", import.meta.url).pathname,
    );
    assertMatch(
      chatBoxCode,
      /messageListHorizontalPadding\(\s*this\._isMobile,?\s*\)/,
    );
    assertMatch(chatBoxCode, /_isMobile:\s*\{\s*state:\s*true\s*\}/);
    assertStringIncludes(chatBoxCode, "_mobileMediaQuery");
    assertStringIncludes(chatBoxCode, "_handleMobileMediaChange");
    assertMatch(
      chatBoxCode,
      /<chat-message[\s\S]*?\.streamActive="\$\{entry\.stream\.active\}"[\s\S]*?\.isMobile="\$\{this\._isMobile\}"[\s\S]*?\.isGroupChat="\$\{this\.isGroupChat\}"/,
    );
  },
);
