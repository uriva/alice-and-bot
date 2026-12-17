import {
  assertEquals,
  assertFalse,
  assertMatch,
  assertNotEquals,
  assertStringIncludes,
} from "@std/assert";
import {
  attachmentPrimaryColor,
  defaultOtherBubble,
  defaultPrimary,
  isLightColor,
  messageBubbleColor,
  messageParticipantColor,
  quoteBarColor,
  shouldShowAvatar,
  shouldShowName,
  suggestionTextColor,
} from "./design.ts";
import { renderMarkdown, textDirection } from "./markdown.ts";

Deno.test("attachmentPrimaryColor uses custom primary when provided", () => {
  assertEquals(attachmentPrimaryColor(true, { primary: "#ff0000" }), "#ff0000");
});

Deno.test("attachmentPrimaryColor falls back to defaultPrimary for dark", () => {
  assertEquals(attachmentPrimaryColor(true), defaultPrimary(true));
});

Deno.test("attachmentPrimaryColor does not use otherBubble color even when set", () => {
  const otherBubble = defaultOtherBubble(true);
  assertNotEquals(
    attachmentPrimaryColor(true, { otherBubble, primary: "#00ff00" }),
    otherBubble,
  );
});

Deno.test("attachmentPrimaryColor ignores otherBubble when primary not set", () => {
  const otherBubble = defaultOtherBubble(true);
  assertEquals(
    attachmentPrimaryColor(true, { otherBubble }),
    defaultPrimary(true),
  );
});

Deno.test(
  "1:1 chat other message bubble and name have different colors",
  () => {
    const bubble = messageBubbleColor({
      isOwn: false,
      isDark: false,
      customColors: undefined,
    });
    const participant = messageParticipantColor({
      isGroupChat: false,
      isDark: false,
      customColors: undefined,
      authorId: "x",
    });
    assertNotEquals(bubble, participant);
  },
);

Deno.test(
  "1:1 chat other message bubble and name differ with custom primary",
  () => {
    const customColors = { primary: "#ff0000" };
    const bubble = messageBubbleColor({
      isOwn: false,
      isDark: false,
      customColors,
    });
    const participant = messageParticipantColor({
      isGroupChat: false,
      isDark: false,
      customColors,
      authorId: "x",
    });
    assertNotEquals(bubble, participant);
  },
);

Deno.test("other message text color is dark in light mode", () => {
  const bubble = messageBubbleColor({
    isOwn: false,
    isDark: false,
    customColors: undefined,
  });
  const textColor = isLightColor(bubble) ? "#222" : "#fff";
  assertEquals(textColor, "#222");
});

Deno.test("quote bar color uses primary not blue", () => {
  const color = quoteBarColor(false);
  assertFalse(
    color.startsWith("#4f") || color.startsWith("#63") ||
      color.startsWith("#81"),
  );
});

Deno.test("avatar hidden in 1:1 chat", () => {
  assertFalse(
    shouldShowAvatar({
      isStartOfSequence: true,
      isOwn: false,
      isGroupChat: false,
    }),
  );
});

Deno.test("avatar shown in group chat", () => {
  assertEquals(
    shouldShowAvatar({
      isStartOfSequence: true,
      isOwn: false,
      isGroupChat: true,
    }),
    true,
  );
});

Deno.test("name hidden in 1:1 chat", () => {
  assertFalse(
    shouldShowName({
      isStartOfSequence: true,
      isOwn: false,
      isGroupChat: false,
      hideNames: false,
    }),
  );
});

Deno.test("name shown in group chat", () => {
  assertEquals(
    shouldShowName({
      isStartOfSequence: true,
      isOwn: false,
      isGroupChat: true,
      hideNames: false,
    }),
    true,
  );
});

Deno.test("fenced code block has fenced-code-wrap class for copy handler", () => {
  const html = renderMarkdown("```ts\nconst x = 1;\n```", "#222", false);
  assertEquals(html.includes('class="fenced-code-wrap'), true);
});

Deno.test("inline code has user-select: text and -webkit-user-select: text styling", () => {
  const html = renderMarkdown("This is `code` inline.", "#222", false);
  assertEquals(html.includes("user-select:text"), true);
  assertEquals(html.includes("-webkit-user-select:text"), true);
});

Deno.test("renderMarkdown strips wrapping p/span tags for single-paragraph messages to prevent trailing newlines on copy", () => {
  const html = renderMarkdown("Hello World", "#222", false);
  assertEquals(html, "Hello World");
});

Deno.test("renderMarkdown preserves span tags with bottom margin for multi-paragraph messages", () => {
  const html = renderMarkdown("Hello World\n\nSecond Paragraph", "#222", false);
  assertEquals(html.startsWith('<span dir="ltr"'), true);
  assertEquals(html.endsWith("</span>"), true);
});

Deno.test("renderMarkdown list items do not contain double line breaks between bullets", () => {
  const html = renderMarkdown("* first\n* second\n* third", "#222", false);
  assertFalse(/<li[\s\S]*?<br\s*\/?>\s*<br\s*\/?>[\s\S]*?<\/li>/i.test(html));
});

Deno.test("renderMarkdown renders unclosed anchor tag as a link during streaming without escaping to raw html", () => {
  const html = renderMarkdown(
    'Visit <a href="https://example.com">Google',
    "#222",
    false,
  );
  assertEquals(html.includes('<a href="https://example.com"'), true);
  assertEquals(html.includes("&lt;a"), false);
  assertEquals(html.includes("Google</a>"), true);
});

Deno.test("renderMarkdown does not display incomplete trailing tag during streaming", () => {
  const html = renderMarkdown(
    'Visit <a href="https://example.c',
    "#222",
    false,
  );
  assertEquals(html.includes("&lt;a"), false);
  assertEquals(html.includes("<a href="), false);
  assertEquals(html, "Visit ");
});

Deno.test("renderMarkdown renders RTL text with bullet points as an RTL list", () => {
  const input = `אספתי את כל המידע מהאתר של Social Dental Clinic:

• כתובת: לוינסקי 81, תל אביב-יפו
• טלפון: 03-6996544 | אימייל: office@clinic.org.il
• זמינות: פתוח 7 ימים בשבוע (כולל שישי, שבת ומקרי חירום)
• שירותים עיקריים: יישור שיניים, שיננית, הלבנות, ציפויי חרסינה, השתלות, כתרים וגשרים, סתימות, טיפולי שורש, עקירות ושיקום פה מלא
• שפות שירות: עברית, English, Tagalog
• אינטגרציה: מערכת RapidOne לניהול וזימון תורים, טיפול בלידים ומעקב מטופלים (נשתמש ב-API Key שהעברת)

אז אתה מעוניין בסוכן חכם לקליניקה שיספק מענה ושירות למטופלים, יקלוט פניות ויתממשק למערכת RapidOne. להמשיך ולבנות אותו עבורך?`;

  const html = renderMarkdown(input, "#222", false);
  assertEquals(html.includes('<ul dir="rtl"'), true);
  assertEquals(
    html.includes(
      '<li style="margin:2px 0"><span dir="rtl">כתובת: לוינסקי 81, תל אביב-יפו</span></li>',
    ),
    true,
  );
});

Deno.test("renderMarkdown renders RTL paragraphs and bullets starting with English words with dir=rtl", () => {
  const input = `הסוכן של Social Dental Clinic נוצר בהצלחה! 🦷✨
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

  const html = renderMarkdown(input, "#222", false);
  assertEquals(html.includes('<span dir="rtl">WhatsApp ייעודי'), true);
  assertEquals(html.includes('<ul dir="rtl"'), true);
  assertEquals(
    html.includes(
      '<li style="margin:2px 0"><span dir="rtl">צ&#39;אט ישיר ב-Alice &amp; Bot</span></li>',
    ),
    true,
  );
  assertEquals(
    html.includes(
      '<li style="margin:2px 0"><span dir="rtl">התנסות ב-Telegram Demo</span></li>',
    ),
    true,
  );
});

Deno.test(
  "textDirection detects Hebrew greeting with English bot name as rtl",
  () => {
    const text =
      "שלום אורי! נעים להכיר, אני כאן כדי לעזור לך לבנות ולהגדיר את האייג'נט שלך ב-prompt2bot.";
    assertEquals(textDirection(text), "rtl");
  },
);

Deno.test(
  "chat-message template assigns dir=auto to timeAgo span to avoid reversing in RTL chats",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-message.ts", import.meta.url).pathname,
    );
    assertMatch(
      code,
      /<span[^>]*dir="auto"[^>]*>\s*\$\{this\._timeAgo\}\s*<\/span>/,
    );
  },
);

Deno.test(
  "renderMarkdown renders <button> tags as styled quick-reply buttons themed with primary color",
  () => {
    const input =
      'Would you like weekly updates?\n<button id="yes">Yes</button>\n<button id="no">No</button>';
    const html = renderMarkdown(input, "#fff", true, "#16a34a");
    assertEquals(html.includes('class="chat-quick-replies"'), true);
    assertEquals(html.includes('class="chat-quick-reply-btn"'), true);
    assertEquals(html.includes('data-button-id="yes"'), true);
    assertEquals(html.includes(">Yes</button>"), true);
    assertEquals(html.includes('data-button-id="no"'), true);
    assertEquals(html.includes(">No</button>"), true);
    assertEquals(html.includes(suggestionTextColor("#16a34a", true)), true);
    assertEquals(html.includes("#93c5fd"), false);

    const defaultLightHtml = renderMarkdown(input, "#222", false);
    assertEquals(
      defaultLightHtml.includes(
        suggestionTextColor(defaultPrimary(false), false),
      ),
      true,
    );
    assertEquals(defaultLightHtml.includes("#1d4ed8"), false);
  },
);

Deno.test(
  "renderMarkdown handles <buttons> container and preserves clean text",
  () => {
    const input =
      "רוצה לקבל עדכונים?\n<buttons>\n  <button>כן</button>\n  <button>לא</button>\n</buttons>";
    const html = renderMarkdown(input, "#000", false);
    assertEquals(html.includes("רוצה לקבל עדכונים?"), true);
    assertEquals(html.includes(">כן</button>"), true);
    assertEquals(html.includes(">לא</button>"), true);
    assertEquals(html.includes("&lt;button&gt;"), false);
  },
);

Deno.test(
  "renderMarkdown omits quick-reply buttons and strips tags when showButtons is false",
  () => {
    const input =
      "Here is your clip!\n<buttons><button>Make it 9:16</button><button>Add captions</button></buttons>";
    const html = renderMarkdown(input, "#fff", true, "#311d2b", false);
    assertEquals(html.includes("Here is your clip!"), true);
    assertEquals(html.includes("chat-quick-replies"), false);
    assertEquals(html.includes("chat-quick-reply-btn"), false);
    assertEquals(html.includes("Make it 9:16"), false);
    assertEquals(html.includes("&lt;button"), false);
  },
);

Deno.test(
  "renderMarkdown decodes HTML entities in quick-reply buttons without double-escaping",
  () => {
    const html = renderMarkdown(
      'How would you like to proceed?\n<buttons><button>Free cash &amp; add</button><button>Raw &amp; plain &amp; don&apos;t &amp; can&#x27;t & more</button><button id="buy&amp;sell" title="Buy &amp; sell &quot;now&quot;" /><button>1 &lt; 2 &amp; 3 &gt; 0</button></buttons>',
      "#fff",
      true,
    );
    assertEquals(html.includes("&amp;amp;"), false);
    assertEquals(html.includes(">Free cash &amp; add</button>"), true);
    assertEquals(html.includes('data-button-id="Free cash &amp; add"'), true);
    assertEquals(
      html.includes(
        ">Raw &amp; plain &amp; don&#39;t &amp; can&#39;t &amp; more</button>",
      ),
      true,
    );
    assertEquals(html.includes('data-button-id="buy&amp;sell"'), true);
    assertEquals(
      html.includes(">Buy &amp; sell &quot;now&quot;</button>"),
      true,
    );
    assertEquals(html.includes(">1 &lt; 2 &amp; 3 &gt; 0</button>"), true);
  },
);

Deno.test("renderMarkdown renders video url as chat-video-player", () => {
  const html = renderMarkdown(
    '<video src="https://example.com/clip.mp4"></video>',
    "#222",
    false,
  );
  assertEquals(
    html.includes('<chat-video-player src="https://example.com/clip.mp4"'),
    true,
  );
});

Deno.test(
  "renderMarkdown renders video link with isdark attribute when dark mode",
  () => {
    const html = renderMarkdown(
      "Check this https://example.com/clip.mp4",
      "#fff",
      true,
    );
    assertEquals(
      html.includes(
        '<chat-video-player src="https://example.com/clip.mp4" isdark',
      ),
      true,
    );
  },
);

Deno.test(
  "reactionBtnStyle in chat-message prevents text selection, callout, tap highlight, and focus outline",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-message.ts", import.meta.url).pathname,
    );
    const match = code.match(/reactionBtnStyle\s*=\s*["'`]([^"'`]+)["'`]/);
    const style = match?.[1] ?? "";
    assertStringIncludes(style, "user-select:none");
    assertStringIncludes(style, "-webkit-user-select:none");
    assertStringIncludes(style, "-webkit-touch-callout:none");
    assertStringIncludes(
      style,
      "-webkit-tap-highlight-color:transparent",
    );
    assertStringIncludes(style, "outline:none");
  },
);

Deno.test(
  "mobileContextMenuStyle in chat-message prevents text selection, touch callouts, and tap highlight",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-message.ts", import.meta.url).pathname,
    );
    const match = code.match(
      /mobileContextMenuStyle\s*=\s*\([^)]*\)\s*=>\s*\{[\s\S]*?return\s*`([^`]+)`/,
    );
    const style = match?.[1] ?? "";
    assertStringIncludes(style, "user-select:none");
    assertStringIncludes(style, "-webkit-user-select:none");
    assertStringIncludes(style, "-webkit-touch-callout:none");
    assertStringIncludes(style, "-webkit-tap-highlight-color:transparent");
  },
);

Deno.test(
  "mobileContextEmojiRowStyle in chat-message prevents text selection and touch callouts",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-message.ts", import.meta.url).pathname,
    );
    const match = code.match(
      /mobileContextEmojiRowStyle\s*=\s*\([^)]*\)\s*=>\s*`([^`]+)`/,
    );
    const style = match?.[1] ?? "";
    assertStringIncludes(style, "user-select:none");
    assertStringIncludes(style, "-webkit-user-select:none");
    assertStringIncludes(style, "-webkit-touch-callout:none");
  },
);

Deno.test(
  "chat-message clears window selection when long press triggers mobile context",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-message.ts", import.meta.url).pathname,
    );
    assertStringIncludes(code, "clearSelection");
    assertMatch(code, /clearSelection\s*=\s*\(\)\s*=>[\s\S]*removeAllRanges/);
    assertMatch(code, /_showMobileContext\s*=\s*true[\s\S]*clearSelection/);
  },
);

Deno.test(
  "chat-message long-press highlight avoids transform scaling and delays activation past initial touch",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-message.ts", import.meta.url).pathname,
    );
    const keyframeMatch = code.match(/longPressHighlightCss\s*=\s*`([^`]+)`/);
    const keyframeCss = keyframeMatch?.[1] ?? "";
    assertFalse(
      keyframeCss.includes("transform:scale"),
      "long-press highlight must not scale tall bubbles vertically on touch",
    );
    assertStringIncludes(code, "_longPressHighlightTimer");
    assertStringIncludes(code, "longPressMoveSlopPx");
    assertMatch(
      code,
      /data-testid="message-text"[\s\S]*?user-select:\$\{this\.isMobile\s*\?\s*"none"\s*:\s*"text"\}/,
    );
  },
);

Deno.test(
  "chat-message widens mobile bubbles, passes avatar offset to messageWrapMaxWidth, and indents .msg-wrap in group chats",
  () => {
    const code = Deno.readTextFileSync(
      new URL("./chat-message.ts", import.meta.url).pathname,
    );
    assertStringIncludes(code, "groupAvatarOffsetPx");
    assertMatch(
      code,
      /messageWrapMaxWidth\(\s*noBubble,\s*this\.isMobile,\s*avatarOffset\s*,?\s*\)/,
    );
    assertMatch(
      code,
      /padding:\$\{messageBubblePadding\(\s*noBubble,\s*this\.isMobile,?\s*\)\}/,
    );
    assertMatch(
      code,
      /class="msg-wrap"[\s\S]*?margin-left:\$\{avatarOffset\}px[\s\S]*?class="msg-bubble"/,
    );
    assertFalse(
      /class="msg-bubble"[\s\S]*?margin-left:/.test(code),
      "group-chat indent must sit on .msg-wrap rather than .msg-bubble",
    );
  },
);
