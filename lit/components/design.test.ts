import {
  assertEquals,
  assertFalse,
  assertMatch,
  assertStringIncludes,
} from "@std/assert";
import {
  avatarColor,
  defaultInputBackground,
  defaultOtherBubble,
  defaultPrimary,
  groupAvatarOffsetPx,
  inputBorderColor,
  inputFocusBorderColor,
  inputPlaceholderColor,
  inputSurfaceIsLight,
  inputTextColor,
  isLightColor,
  messageBubblePadding,
  messageBubbleRadius,
  messageListHorizontalPadding,
  messageWrapMaxWidth,
  primaryHue,
  quoteBarColor,
  suggestedMessageButtonStyle,
  titleStyle,
  widgetColors,
} from "./design.ts";

Deno.test("primary hue is a calm dusk slate instead of green/teal", () => {
  assertEquals(primaryHue, 215);
});

Deno.test("default primary matches warm landing palette in light and dark mode", () => {
  assertEquals(defaultPrimary(false), "hsl(215, 38%, 36%)");
  assertEquals(defaultPrimary(true), "hsl(215, 36%, 32%)");
});

Deno.test("chat surfaces match warm paper and carbon landing palette", () => {
  assertEquals(widgetColors(false).backgroundColor, "#f6f4ee");
  assertEquals(widgetColors(true).backgroundColor, "#0c0c0b");
  assertEquals(defaultOtherBubble(false), "#ffffff");
  assertEquals(defaultOtherBubble(true), "#252420");
  const darkBubbleRgb = resolveCssRgb(defaultOtherBubble(true));
  const darkBgRgb = resolveCssRgb(widgetColors(true).backgroundColor);
  assertEquals(contrastRatio(darkBubbleRgb, darkBgRgb) >= 1.25, true);
});

Deno.test("chat header uses clean neutral surface even with custom primary and supports explicit headerBackground", () => {
  const lightCss = titleStyle(false, { primary: "#1b1c1f" });
  const darkCss = titleStyle(true, { primary: "#e5e6eb" });
  assertStringIncludes(lightCss, "background:#faf9f5");
  assertStringIncludes(lightCss, "color:#181715");
  assertStringIncludes(darkCss, "background:#141412");
  assertStringIncludes(darkCss, "color:#f3f1ea");
  assertFalse(lightCss.includes("#1b1c1f"));
  assertFalse(darkCss.includes("#e5e6eb"));

  const customHeaderCss = titleStyle(false, { headerBackground: "#181715" });
  assertMatch(customHeaderCss, /background:#181715/);
  assertMatch(customHeaderCss, /color:#fff/);
});

Deno.test("titleStyle does not clip dropdown menus rendered inside the header", () => {
  const cases = [
    titleStyle(false),
    titleStyle(true),
    titleStyle(false, { headerBackground: "#181715" }),
    titleStyle(true, { headerBackground: "#faf9f5" }),
  ];
  cases.forEach((css) => {
    assertFalse(css.includes("overflow:hidden"));
    assertFalse(css.includes("overflow-y:hidden"));
  });
});

Deno.test("avatar palette avoids harsh green hues", () => {
  const sampleColors = ["alice", "bob", "coder", "qa", "deploy", "ops"].map(
    (name) => avatarColor(name, false),
  );
  sampleColors.forEach((c) => {
    assertFalse(c.startsWith("hsl(105,") || c.startsWith("hsl(150,"));
  });
});

Deno.test("quote bar color matches primary in light and dark mode", () => {
  assertEquals(quoteBarColor(false), "hsl(215, 38%, 36%)");
  assertEquals(quoteBarColor(true), "hsl(215, 36%, 32%)");
});

Deno.test("suggested message buttons are themed with primary color in light and dark mode", () => {
  const defaultLight = suggestedMessageButtonStyle(false);
  const defaultDark = suggestedMessageButtonStyle(true);
  assertMatch(defaultLight, /hsl\(215,/);
  assertMatch(defaultDark, /hsl\(215,/);

  const customLight = suggestedMessageButtonStyle(false, {
    primary: "#16a34a",
    inputBackground: "#ffffff",
  });
  const customDark = suggestedMessageButtonStyle(true, {
    primary: "#16a34a",
    inputBackground: "#131816",
  });
  assertMatch(customLight, /hsl\(142,|#16a34a/);
  assertMatch(customDark, /hsl\(142,|#16a34a/);
});

const hexRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

const hslChan = (h: number, s: number, l: number) => (n: number) => {
  const k = (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
};

const resolveCssRgb = (css: string): [number, number, number] => {
  const trimmed = css.trim();
  if (trimmed.startsWith("#")) return hexRgb(trimmed);
  const hsl = trimmed.match(
    /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/i,
  );
  if (hsl) {
    const h = Number(hsl[1]);
    const s = Number(hsl[2]) / 100;
    const l = Number(hsl[3]) / 100;
    return [hslChan(h, s, l)(0), hslChan(h, s, l)(8), hslChan(h, s, l)(4)];
  }
  const rgb = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i,
  );
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const mix = trimmed.match(
    /^color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*(.+)\)$/i,
  );
  if (mix) {
    const c1 = resolveCssRgb(mix[1]);
    const p = Number(mix[2]) / 100;
    const c2 = resolveCssRgb(mix[3]);
    return [
      Math.round(c1[0] * p + c2[0] * (1 - p)),
      Math.round(c1[1] * p + c2[1] * (1 - p)),
      Math.round(c1[2] * p + c2[2] * (1 - p)),
    ];
  }
  throw new Error(`Unsupported CSS color in test: ${css}`);
};

const srgbLin = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const contrastRatio = (
  a: [number, number, number],
  b: [number, number, number],
) => {
  const la = 0.2126 * srgbLin(a[0]) + 0.7152 * srgbLin(a[1]) +
    0.0722 * srgbLin(a[2]);
  const lb = 0.2126 * srgbLin(b[0]) + 0.7152 * srgbLin(b[1]) +
    0.0722 * srgbLin(b[2]);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const extractColorProp = (style: string) =>
  style.match(/(?:^|;)color:([^;]+)/)?.[1] ?? "";

Deno.test("suggestion and quick-reply button text maintains high WCAG contrast across dark, vivid, and pastel primaries", () => {
  const darkSurface: [number, number, number] = [26, 26, 26];
  const lightSurface: [number, number, number] = [246, 244, 238];

  const findSceneDark = resolveCssRgb(
    extractColorProp(
      suggestedMessageButtonStyle(true, {
        primary: "#311d2b",
        background: "#1a1a1a",
      }),
    ),
  );
  assertEquals(
    contrastRatio(findSceneDark, darkSurface) >= 7,
    true,
    `Expected >= 7:1 contrast for #311d2b in dark mode, got ${
      contrastRatio(findSceneDark, darkSurface).toFixed(2)
    }`,
  );

  const nearBlackDark = resolveCssRgb(
    extractColorProp(
      suggestedMessageButtonStyle(true, { primary: "#181715" }),
    ),
  );
  assertEquals(contrastRatio(nearBlackDark, darkSurface) >= 7, true);

  const defaultDarkRgb = resolveCssRgb(
    extractColorProp(suggestedMessageButtonStyle(true)),
  );
  assertEquals(contrastRatio(defaultDarkRgb, darkSurface) >= 7, true);

  const pastelLight = resolveCssRgb(
    extractColorProp(
      suggestedMessageButtonStyle(false, { primary: "#fde047" }),
    ),
  );
  assertEquals(
    contrastRatio(pastelLight, lightSurface) >= 5.5,
    true,
    `Expected >= 5.5:1 contrast for #fde047 in light mode, got ${
      contrastRatio(pastelLight, lightSurface).toFixed(2)
    }`,
  );

  const greenLight = resolveCssRgb(
    extractColorProp(
      suggestedMessageButtonStyle(false, { primary: "#16a34a" }),
    ),
  );
  assertEquals(contrastRatio(greenLight, lightSurface) >= 5.5, true);
});

Deno.test("isLightColor detects light and dark values across hex, rgb, hsl, and keywords", () => {
  assertEquals(isLightColor("#fff"), true);
  assertEquals(isLightColor("#ffffff"), true);
  assertEquals(isLightColor("#e5e6eb"), true);
  assertEquals(isLightColor("white"), true);
  assertEquals(isLightColor("rgb(240, 240, 240)"), true);
  assertEquals(isLightColor("#000"), false);
  assertEquals(isLightColor("#171614"), false);
  assertEquals(isLightColor("#23221f"), false);
  assertEquals(isLightColor("var(--widget-start-button-bg)", true), true);
  assertEquals(isLightColor("var(--widget-start-button-bg)", false), false);
});

Deno.test("dark input surface lifts clearly above dark background and adapts text/placeholder for light overrides", () => {
  assertEquals(defaultInputBackground(false), "#ffffff");
  assertEquals(defaultInputBackground(true), "#2c2b27");
  assertFalse(defaultInputBackground(true) === defaultOtherBubble(true));

  const darkInputBg = resolveCssRgb(defaultInputBackground(true));
  const darkChatBg = resolveCssRgb(widgetColors(true).backgroundColor);
  assertEquals(contrastRatio(darkInputBg, darkChatBg) >= 1.35, true);
  const darkPlaceholder = resolveCssRgb(inputPlaceholderColor(true));
  assertEquals(contrastRatio(darkPlaceholder, darkInputBg) >= 5.5, true);

  const lightInputBg = resolveCssRgb(defaultInputBackground(false));
  const lightPlaceholder = resolveCssRgb(inputPlaceholderColor(false));
  assertEquals(contrastRatio(lightPlaceholder, lightInputBg) >= 6.5, true);

  assertEquals(inputSurfaceIsLight(true), false);
  assertEquals(inputTextColor(true), "#f3f1ea");
  assertEquals(inputSurfaceIsLight(false), true);
  assertEquals(inputTextColor(false), "#181715");

  const whiteOverride = { inputBackground: "#e5e6eb" };
  assertEquals(inputSurfaceIsLight(true, whiteOverride), true);
  assertEquals(inputTextColor(true, whiteOverride), "#181715");
  const lightOverrideBg = resolveCssRgb("#e5e6eb");
  const lightOverridePlaceholder = resolveCssRgb(
    inputPlaceholderColor(true, whiteOverride),
  );
  assertEquals(
    contrastRatio(lightOverridePlaceholder, lightOverrideBg) >= 5.5,
    true,
  );
  assertStringIncludes(inputBorderColor(true), "rgba(255,255,255,0.22)");
  assertStringIncludes(inputFocusBorderColor(true), "rgba(255,255,255,0.4)");
  assertStringIncludes(
    inputBorderColor(true, whiteOverride),
    "rgba(24,23,21,0.22)",
  );
});

Deno.test("chat bubbles cap width on wide screens and use crisp 12px corners", () => {
  assertEquals(messageWrapMaxWidth(false), "min(80%, 600px)");
  assertEquals(messageWrapMaxWidth(true), "100%");
  assertEquals(messageWrapMaxWidth(false, true), "min(90%, 600px)");
  assertEquals(
    messageWrapMaxWidth(false, true, groupAvatarOffsetPx),
    "min(calc(92% - 38px), 600px)",
  );
  assertEquals(
    messageWrapMaxWidth(false, false, groupAvatarOffsetPx),
    "min(calc(80% - 38px), 600px)",
  );
  assertEquals(
    messageWrapMaxWidth(true, true, groupAvatarOffsetPx),
    "calc(100% - 38px)",
  );
  assertEquals(groupAvatarOffsetPx, 38);
  assertEquals(messageListHorizontalPadding(false), "12px");
  assertEquals(messageListHorizontalPadding(true), "8px");
  assertEquals(messageBubblePadding(false, false), "8px 13px");
  assertEquals(messageBubblePadding(false, true), "8px 11px");
  assertEquals(messageBubblePadding(true, true), "2px 0");
  assertEquals(
    messageBubbleRadius({
      noBubble: false,
      isOwn: true,
      isStartOfSequence: true,
    }),
    "12px 4px 12px 12px",
  );
  assertEquals(
    messageBubbleRadius({
      noBubble: false,
      isOwn: false,
      isStartOfSequence: true,
    }),
    "4px 12px 12px 12px",
  );
  assertEquals(
    messageBubbleRadius({
      noBubble: false,
      isOwn: false,
      isStartOfSequence: false,
    }),
    "12px",
  );
  assertEquals(
    messageBubbleRadius({
      noBubble: true,
      isOwn: false,
      isStartOfSequence: true,
    }),
    "0",
  );
});

Deno.test("chat background provides a subtle multi-motif wallpaper in both light and dark mode", () => {
  const lightBg = decodeURIComponent(widgetColors(false).background);
  const darkBg = decodeURIComponent(widgetColors(true).background);
  assertStringIncludes(lightBg, "data:image/svg+xml");
  assertStringIncludes(darkBg, "data:image/svg+xml");
  assertStringIncludes(lightBg, "<path");
  assertStringIncludes(darkBg, "<path");
  assertStringIncludes(lightBg, "#f6f4ee");
  assertStringIncludes(darkBg, "#0c0c0b");
  const darkStrokeOpacity = Number(
    darkBg.match(/stroke-linejoin="round" opacity="([\d.]+)"/)?.[1] ?? "0",
  );
  assertEquals(darkStrokeOpacity >= 0.11, true);
  assertFalse(lightBg === darkBg);
});

Deno.test("desktop chats panel scales wider on wide screens via clamp", async () => {
  const chatCode = await Deno.readTextFile(
    new URL("../../landing/src/chat.ts", import.meta.url),
  );
  assertMatch(
    chatCode,
    /desktopChatsPanelStyle[\s\S]*?clamp\(320px,\s*24vw,\s*460px\)/,
  );
});
