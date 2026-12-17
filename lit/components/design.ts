import type { CustomColors } from "./types.ts";

const chatWallpaperSvg = (isDarkMode: boolean) => {
  const bg = isDarkMode ? "#0c0c0b" : "#f6f4ee";
  const stroke = isDarkMode ? "#ded8cc" : "#8d8270";
  const opacity = isDarkMode ? "0.115" : "0.145";
  const dotOpacity = isDarkMode ? "0.15" : "0.18";
  const svg =
    `<svg width="280" height="280" viewBox="0 0 280 280" xmlns="http://www.w3.org/2000/svg">` +
    `<rect width="280" height="280" fill="${bg}"/>` +
    `<g fill="none" stroke="${stroke}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}">` +
    `<g transform="translate(36 38) rotate(-11)"><path d="M-12 -9h20a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5h-11l-6 5v-5h-3a5 5 0 0 1-5-5v-8a5 5 0 0 1 5-5z"/></g>` +
    `<g transform="translate(198 42) rotate(14)"><path d="M-11 -6l22 7-9 4-4 9-9-20zM-2 5l13-4"/></g>` +
    `<g transform="translate(118 28) rotate(8)"><path d="M0 -8l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></g>` +
    `<g transform="translate(46 138) rotate(9)"><rect x="-8" y="-3" width="16" height="13" rx="3"/><path d="M-4 -3v-4a4 4 0 0 1 8 0v4"/></g>` +
    `<g transform="translate(148 118) rotate(-13)"><path d="M-10 -8h18a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5h-3v4l-5-4h-10a5 5 0 0 1-5-5v-7a5 5 0 0 1 5-5z"/></g>` +
    `<g transform="translate(242 132) rotate(-7)"><path d="M-10 -5v10M-5 -8v16M0 -4v8M5 -7v14M10 -3v6"/></g>` +
    `<g transform="translate(82 224) rotate(-10)"><rect x="-9" y="-6" width="18" height="14" rx="4"/><path d="M0 -11v5M-4 1h.01M4 1h.01"/></g>` +
    `<g transform="translate(208 218) rotate(16)"><circle cx="-7" cy="0" r="4.5"/><path d="M-2.5 0h13M6.5 0v4M10 0v3"/></g>` +
    `<g transform="translate(152 246) rotate(-15)"><path d="M0 -6.5l1.6 4.9 4.9 1.6-4.9 1.6-1.6 4.9-1.6-4.9-4.9-1.6 4.9-1.6z"/></g>` +
    `<g transform="translate(256 264) rotate(12)"><path d="M-3 0h6M0 -3v6"/></g>` +
    `<path d="M96 82h6M99 79v6M248 76h6M251 73v6M186 172h6M189 169v6M20 202h6M23 199v6"/>` +
    `</g>` +
    `<g fill="${stroke}" opacity="${dotOpacity}">` +
    `<circle cx="158" cy="64" r="1.35"/>` +
    `<circle cx="76" cy="108" r="1.35"/>` +
    `<circle cx="204" cy="104" r="1.25"/>` +
    `<circle cx="108" cy="176" r="1.35"/>` +
    `<circle cx="256" cy="186" r="1.25"/>` +
    `<circle cx="34" cy="256" r="1.35"/>` +
    `<circle cx="132" cy="196" r="1.2"/>` +
    `<circle cx="18" cy="92" r="1.25"/>` +
    `</g>` +
    `</svg>`;
  return `url('data:image/svg+xml,${encodeURIComponent(svg)}')`;
};

const chatBackgroundPattern = (isDarkMode: boolean) =>
  chatWallpaperSvg(isDarkMode);

export const groupAvatarOffsetPx = 38;

export const messageListHorizontalPadding = (isMobile = false) =>
  isMobile ? "8px" : "12px";

export const messageBubblePadding = (noBubble: boolean, isMobile = false) =>
  noBubble ? "2px 0" : isMobile ? "8px 11px" : "8px 13px";

export const messageWrapMaxWidth = (
  noBubble: boolean,
  isMobile = false,
  avatarOffsetPx = 0,
) =>
  noBubble
    ? avatarOffsetPx > 0 ? `calc(100% - ${avatarOffsetPx}px)` : "100%"
    : isMobile
    ? avatarOffsetPx > 0
      ? `min(calc(92% - ${avatarOffsetPx}px), 600px)`
      : "min(90%, 600px)"
    : avatarOffsetPx > 0
    ? `min(calc(80% - ${avatarOffsetPx}px), 600px)`
    : "min(80%, 600px)";

export const messageBubbleRadius = (
  { noBubble, isOwn, isStartOfSequence }: {
    noBubble: boolean;
    isOwn: boolean;
    isStartOfSequence: boolean;
  },
) =>
  noBubble
    ? "0"
    : isStartOfSequence
    ? (isOwn ? "12px 4px 12px 12px" : "4px 12px 12px 12px")
    : "12px";

export const widgetColors = (isDarkMode: boolean, custom?: CustomColors) => ({
  background: custom?.background ?? chatBackgroundPattern(isDarkMode),
  backgroundColor: custom?.background ?? (isDarkMode ? "#0c0c0b" : "#f6f4ee"),
  color: custom?.text ?? (isDarkMode ? "#f3f1ea" : "#181715"),
});

export const chatContainerStyle = (
  isDarkMode: boolean,
  custom?: CustomColors,
) => {
  const w = widgetColors(isDarkMode, custom);
  return [
    "position:relative",
    "display:flex",
    "overflow:hidden",
    "flex-direction:column",
    "flex-grow:1",
    "min-height:0",
    "min-width:0",
    "width:100%",
    "max-width:100%",
    "box-sizing:border-box",
    "transition:background 0.2s,color 0.2s,border-color 0.2s",
    `background:${w.background}`,
    `background-color:${w.backgroundColor}`,
    `color:${w.color}`,
  ].join(";");
};

export const contentMaxWidthStyle = (custom?: CustomColors) =>
  `max-width:${
    custom?.chatMaxWidth || "860px"
  };margin:0 auto;width:100%;box-sizing:border-box`;

export const loadingStyle = "font-size:12px;color:#9c968c";

export const centerFillStyle = (isDarkMode: boolean) =>
  `display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;color:${
    isDarkMode ? "#9c968c" : "#78736a"
  }`;

export const defaultOtherBubble = (isDark: boolean) =>
  isDark ? "#252420" : "#ffffff";

export const defaultInputBackground = (isDark: boolean) =>
  isDark ? "#2c2b27" : "#ffffff";

export const primaryHue = 215;
const avatarHues = [primaryHue, 16, 36, 258, 342, 198, 28, 236];

const hashString = (str: string) =>
  Array.from(str).reduce(
    (hash, ch) => ch.charCodeAt(0) + ((hash << 5) - hash),
    0,
  );

export const avatarColor = (str: string, isDark: boolean) => {
  const h = avatarHues[Math.abs(hashString(str)) % avatarHues.length];
  return `hsl(${h}, ${isDark ? 48 : 44}%, ${isDark ? 56 : 42}%)`;
};

export const isLightColor = (color: string, isDark?: boolean) => {
  const trimmed = color.trim().toLowerCase();
  if (trimmed === "var(--widget-start-button-bg)") return isDark === true;
  if (trimmed === "white") return true;
  const parsed = parseCssHsl(trimmed);
  return parsed ? parsed.l > 60 : false;
};

export const inputSurfaceIsLight = (
  isDark: boolean,
  custom?: CustomColors,
) => {
  const bg = custom?.inputBackground;
  if (!bg || bg === "transparent") return !isDark;
  return isLightColor(bg, isDark);
};

export const inputTextColor = (isDark: boolean, custom?: CustomColors) =>
  inputSurfaceIsLight(isDark, custom) ? "#181715" : "#f3f1ea";

export const inputPlaceholderColor = (
  isDark: boolean,
  custom?: CustomColors,
) => (inputSurfaceIsLight(isDark, custom) ? "#59554d" : "#b5afa5");

export const inputBorderColor = (isDark: boolean, custom?: CustomColors) =>
  inputSurfaceIsLight(isDark, custom)
    ? "rgba(24,23,21,0.22)"
    : "rgba(255,255,255,0.22)";

export const inputFocusBorderColor = (
  isDark: boolean,
  custom?: CustomColors,
) =>
  inputSurfaceIsLight(isDark, custom)
    ? "rgba(24,23,21,0.4)"
    : "rgba(255,255,255,0.4)";

export const defaultPrimary = (isDark: boolean) =>
  isDark ? `hsl(${primaryHue}, 36%, 32%)` : `hsl(${primaryHue}, 38%, 36%)`;

export const attachmentPrimaryColor = (
  isDark: boolean,
  customColors?: CustomColors,
) => customColors?.primary ?? defaultPrimary(isDark);

export const messageBubbleColor = (
  { isOwn, isDark, customColors }: {
    isOwn: boolean;
    isDark: boolean;
    customColors: CustomColors | undefined;
  },
) =>
  isOwn
    ? (customColors?.primary ?? defaultPrimary(isDark))
    : (customColors?.otherBubble ?? defaultOtherBubble(isDark));

export const messageParticipantColor = (
  { isGroupChat, isDark, customColors, authorId }: {
    isGroupChat: boolean;
    isDark: boolean;
    customColors: CustomColors | undefined;
    authorId: string;
  },
) => {
  const primary = customColors?.primary ?? defaultPrimary(isDark);
  return !isGroupChat ? primary : avatarColor(authorId, isDark);
};

export const quoteBarColor = (
  isDark: boolean,
  customColors?: CustomColors,
) => customColors?.primary ?? defaultPrimary(isDark);

export const shouldShowAvatar = (
  { isStartOfSequence, isOwn, isGroupChat }: {
    isStartOfSequence: boolean;
    isOwn: boolean;
    isGroupChat: boolean;
  },
) => isStartOfSequence && !isOwn && isGroupChat;

export const shouldShowName = (
  { isStartOfSequence, isOwn, isGroupChat, hideNames }: {
    isStartOfSequence: boolean;
    isOwn: boolean;
    isGroupChat: boolean;
    hideNames: boolean | undefined;
  },
) => isStartOfSequence && !isOwn && !hideNames && isGroupChat;

export const titleStyle = (isDark: boolean, custom?: CustomColors) => {
  if (custom?.headerBackground) {
    return `display:flex;align-items:center;justify-content:center;width:100%;max-width:100%;box-sizing:border-box;font-weight:600;padding:13px 0;font-size:15px;letter-spacing:-0.01em;background:${custom.headerBackground};color:${
      isLightColor(custom.headerBackground, isDark) ? "#222" : "#fff"
    };transition:background 0.2s,color 0.2s`;
  }
  const bg = isDark ? "#141412" : "#faf9f5";
  const fg = isDark ? "#f3f1ea" : "#181715";
  const border = isDark ? "rgba(255,255,255,0.07)" : "rgba(24,23,21,0.08)";
  return `display:flex;align-items:center;justify-content:center;width:100%;max-width:100%;box-sizing:border-box;font-weight:600;padding:13px 0;font-size:15px;letter-spacing:-0.01em;background:${bg};color:${fg};border-bottom:1px solid ${border};transition:background 0.2s,color 0.2s,border-color 0.2s`;
};

export const emptySuggestionsWrapStyle =
  "max-width:680px;width:100%;padding:20px 12px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:20px";

export const emptyHeadingStyle = (isDark: boolean, textColor?: string) =>
  `font-size:15px;font-weight:500;line-height:1.5;max-width:520px;color:${
    textColor ?? (isDark ? "#d6d3cb" : "#57534e")
  }`;

export const suggestedGridStyle =
  "display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;width:100%";

const parseHexRgb = (hex: string): [number, number, number] | null => {
  const raw = hex.replace("#", "").trim();
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw)) return null;
  const full = raw.length === 3
    ? raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2]
    : raw;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

const hslChannel = (h: number, s: number, l: number) => (n: number) => {
  const k = (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
};

const hslToRgb = (
  h: number,
  s: number,
  l: number,
): [number, number, number] => [
  hslChannel(h, s / 100, l / 100)(0),
  hslChannel(h, s / 100, l / 100)(8),
  hslChannel(h, s / 100, l / 100)(4),
];

const rgbToHsl = ([r255, g255, b255]: [number, number, number]) => {
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const rawHue = max === r
    ? ((g - b) / d + (g < b ? 6 : 0))
    : max === g
    ? ((b - r) / d + 2)
    : ((r - g) / d + 4);
  return { h: Math.round(rawHue * 60) % 360, s: s * 100, l: l * 100 };
};

const parseCssHsl = (
  color: string,
): { h: number; s: number; l: number } | null => {
  const trimmed = color.trim();
  if (trimmed.startsWith("#")) {
    const rgb = parseHexRgb(trimmed);
    return rgb ? rgbToHsl(rgb) : null;
  }
  const hslMatch = trimmed.match(
    /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/i,
  );
  if (hslMatch) {
    return {
      h: ((Number(hslMatch[1]) % 360) + 360) % 360,
      s: Number(hslMatch[2]),
      l: Number(hslMatch[3]),
    };
  }
  const rgbMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i,
  );
  return rgbMatch
    ? rgbToHsl([
      Number(rgbMatch[1]),
      Number(rgbMatch[2]),
      Number(rgbMatch[3]),
    ])
    : null;
};

const linearChannel = (c255: number) => {
  const c = c255 / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const relativeLuminance = ([r, g, b]: [number, number, number]) =>
  0.2126 * linearChannel(r) +
  0.7152 * linearChannel(g) +
  0.0722 * linearChannel(b);

const wcagContrast = (
  a: [number, number, number],
  b: [number, number, number],
) => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const fitContrastLightness = (
  h: number,
  s: number,
  l: number,
  isDark: boolean,
): number => {
  const bg: [number, number, number] = isDark ? [34, 34, 34] : [236, 240, 238];
  const target = isDark ? 7 : 5.5;
  if (wcagContrast(hslToRgb(h, s, l), bg) >= target) return l;
  if (isDark && l >= 96) return 96;
  if (!isDark && l <= 12) return 12;
  return fitContrastLightness(h, s, isDark ? l + 2 : l - 2, isDark);
};

const suggestionAccentColor = (primary: string, isDark: boolean) => {
  const parsed = parseCssHsl(primary);
  if (!parsed) return primary;
  const sat = parsed.s < 6
    ? 0
    : Math.round(Math.min(76, Math.max(parsed.s, 38)));
  const light = isDark
    ? Math.round(Math.min(72, Math.max(parsed.l, 60)))
    : Math.round(Math.min(48, Math.max(parsed.l, 32)));
  return `hsl(${parsed.h}, ${sat}%, ${light}%)`;
};

export const suggestionTextColor = (primary: string, isDark: boolean) => {
  const parsed = parseCssHsl(primary);
  if (!parsed) {
    return isDark
      ? `color-mix(in srgb, ${primary} 25%, #f3f1ea)`
      : `color-mix(in srgb, ${primary} 45%, #181715)`;
  }
  const sat = parsed.s < 6 ? 0 : Math.round(
    isDark
      ? Math.min(72, Math.max(parsed.s, 38))
      : Math.min(80, Math.max(parsed.s, 38)),
  );
  const initialL = isDark
    ? Math.min(88, Math.max(parsed.l, 78))
    : Math.max(16, Math.min(parsed.l, 30));
  const finalL = Math.round(
    fitContrastLightness(parsed.h, sat, initialL, isDark),
  );
  return `hsl(${parsed.h}, ${sat}%, ${finalL}%)`;
};

export const suggestionBorderColor = (primary: string, isDark: boolean) => {
  const accent = suggestionAccentColor(primary, isDark);
  return isDark
    ? `color-mix(in srgb, ${accent} 45%, rgba(255,255,255,0.14))`
    : `color-mix(in srgb, ${accent} 34%, transparent)`;
};

const suggestionSurfaceBase = (isDark: boolean, custom?: CustomColors) =>
  custom?.inputBackground && custom.inputBackground !== "transparent"
    ? custom.inputBackground
    : isDark
    ? "rgba(255,255,255,0.04)"
    : "rgba(255,255,255,0.88)";

export const suggestedMessageButtonStyle = (
  isDark: boolean,
  custom?: CustomColors,
) => {
  const primary = custom?.primary ?? defaultPrimary(isDark);
  const accent = suggestionAccentColor(primary, isDark);
  return [
    "padding:12px 15px",
    "border-radius:14px",
    `border:1px solid ${suggestionBorderColor(primary, isDark)}`,
    `background:color-mix(in srgb, ${accent} ${isDark ? "14%" : "8%"}, ${
      suggestionSurfaceBase(isDark, custom)
    })`,
    `color:${suggestionTextColor(primary, isDark)}`,
    `box-shadow:${
      isDark ? "0 1px 2px rgba(0,0,0,0.25)" : "0 1px 2px rgba(24,23,21,0.04)"
    }`,
    "font-size:13.5px",
    "font-weight:500",
    "line-height:1.4",
    "text-align:start",
    "cursor:pointer",
    "font-family:inherit",
    "transition:transform 0.14s ease,border-color 0.14s ease,filter 0.14s ease",
  ].join(";");
};

export const typingAccentColor = (isDark: boolean, custom?: CustomColors) =>
  suggestionAccentColor(custom?.primary ?? defaultPrimary(isDark), isDark);

export const typingTextColor = (isDark: boolean, custom?: CustomColors) =>
  custom?.text
    ? `color-mix(in srgb, ${custom.text} 74%, transparent)`
    : (isDark ? "#b8b2a6" : "#57534a");

export const typingHaloColor = (isDark: boolean, custom?: CustomColors) => {
  const bg = custom?.background;
  if (bg === "transparent") return "";
  return bg ?? (isDark ? "#0c0c0b" : "#f6f4ee");
};

export const quickReplyButtonStyle = (
  isDark: boolean,
  primary = defaultPrimary(isDark),
) => {
  const accent = suggestionAccentColor(primary, isDark);
  return [
    "display:inline-flex",
    "align-items:center",
    "justify-content:center",
    "padding:6px 14px",
    "margin:4px 4px 4px 0",
    "border-radius:18px",
    `border:1px solid ${suggestionBorderColor(primary, isDark)}`,
    `background:color-mix(in srgb, ${accent} ${
      isDark ? "16%" : "10%"
    }, transparent)`,
    `color:${suggestionTextColor(primary, isDark)}`,
    "font-size:13px",
    "font-weight:500",
    "cursor:pointer",
    "line-height:1.4",
    "transition:all .15s ease",
    "-webkit-tap-highlight-color:transparent",
  ].join(";");
};
