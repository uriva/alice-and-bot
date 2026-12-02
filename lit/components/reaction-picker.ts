import { html } from "lit";
import { faPlus } from "./icons.ts";
import { quickReactionEmojis } from "./emoji.ts";

export type RectLike = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, Math.max(min, max)));

const viewportMargin = 12;
const anchorGap = 8;
const mobileAnchorGap = 10;
const quickBarHeight = 46;
const quickBarWidth = 242;
const mobilePillHeight = 52;
const mobilePillMaxWidth = 276;
const mobileMenuMaxWidth = 236;
const mobileActionRowHeight = 46;
const desktopPopoverMaxWidth = 352;
const desktopPopoverMaxHeight = 416;

export const computeQuickBarPosition = (
  { anchor, isOwn, vpWidth, vpHeight }: {
    anchor: RectLike;
    isOwn: boolean;
    vpWidth: number;
    vpHeight: number;
  },
) => {
  const width = Math.min(quickBarWidth, vpWidth - viewportMargin * 2);
  const aboveTop = anchor.top - quickBarHeight - anchorGap;
  const fitsAbove = aboveTop >= viewportMargin;
  const placement = fitsAbove ? ("above" as const) : ("below" as const);
  const rawTop = fitsAbove ? aboveTop : anchor.bottom + anchorGap;
  const top = clamp(
    rawTop,
    viewportMargin,
    vpHeight - quickBarHeight - viewportMargin,
  );
  const rawLeft = isOwn ? anchor.right - width : anchor.left;
  const left = clamp(rawLeft, viewportMargin, vpWidth - width - viewportMargin);
  return { top, left, width, placement };
};

export const computeEmojiPopoverPosition = (
  { anchor, isOwn, vpWidth, vpHeight }: {
    anchor: RectLike;
    isOwn: boolean;
    vpWidth: number;
    vpHeight: number;
  },
) => {
  const width = Math.min(desktopPopoverMaxWidth, vpWidth - viewportMargin * 2);
  const height = Math.min(
    desktopPopoverMaxHeight,
    vpHeight - viewportMargin * 2,
  );
  const fitsAbove = anchor.top - anchorGap - viewportMargin >= height;
  const fitsBelow = vpHeight - anchor.bottom - anchorGap - viewportMargin >=
    height;

  if (fitsAbove) {
    const left = clamp(
      isOwn ? anchor.right - width : anchor.left,
      viewportMargin,
      vpWidth - width - viewportMargin,
    );
    return {
      top: anchor.top - height - anchorGap,
      left,
      width,
      height,
      placement: "above" as const,
    };
  }

  if (fitsBelow) {
    const left = clamp(
      isOwn ? anchor.right - width : anchor.left,
      viewportMargin,
      vpWidth - width - viewportMargin,
    );
    return {
      top: anchor.bottom + anchorGap,
      left,
      width,
      height,
      placement: "below" as const,
    };
  }

  const sideLeft = isOwn
    ? anchor.left - width - anchorGap
    : anchor.right + anchorGap;
  const fitsSide = sideLeft >= viewportMargin &&
    sideLeft + width <= vpWidth - viewportMargin;
  const left = fitsSide ? sideLeft : clamp(
    isOwn ? anchor.right - width : anchor.left,
    viewportMargin,
    vpWidth - width - viewportMargin,
  );
  const top = clamp(
    anchor.top,
    viewportMargin,
    vpHeight - height - viewportMargin,
  );
  return { top, left, width, height, placement: "side" as const };
};

export const computeMobileContextLayout = (
  { anchor, isOwn, hasReactions, actionCount, vpWidth, vpHeight }: {
    anchor: RectLike;
    isOwn: boolean;
    hasReactions: boolean;
    actionCount: number;
    vpWidth: number;
    vpHeight: number;
  },
) => {
  const topSafe = 16;
  const bottomSafe = 16;
  const pillWidth = Math.min(mobilePillMaxWidth, vpWidth - viewportMargin * 2);
  const menuWidth = Math.min(mobileMenuMaxWidth, vpWidth - viewportMargin * 2);
  const menuHeight = Math.max(1, actionCount) * mobileActionRowHeight + 8;

  const pillLeft = clamp(
    isOwn ? anchor.right - pillWidth : anchor.left,
    viewportMargin,
    vpWidth - pillWidth - viewportMargin,
  );
  const menuLeft = clamp(
    isOwn ? anchor.right - menuWidth : anchor.left,
    viewportMargin,
    vpWidth - menuWidth - viewportMargin,
  );

  const idealPillTop = anchor.top - mobilePillHeight - mobileAnchorGap;
  const idealMenuTop = anchor.bottom + mobileAnchorGap;
  const fitsSplit = (!hasReactions || idealPillTop >= topSafe) &&
    idealMenuTop + menuHeight <= vpHeight - bottomSafe;
  if (fitsSplit) {
    return {
      pillTop: idealPillTop,
      pillLeft,
      pillWidth,
      menuTop: idealMenuTop,
      menuLeft,
      menuWidth,
      pillPlacement: "above" as const,
    };
  }

  const stackedHeight = menuHeight +
    (hasReactions ? mobilePillHeight + mobileAnchorGap : 0);
  const fitsAllAbove = anchor.top - mobileAnchorGap - stackedHeight >= topSafe;
  if (fitsAllAbove) {
    const menuTop = anchor.top - menuHeight - mobileAnchorGap;
    const pillTop = menuTop - mobilePillHeight - mobileAnchorGap;
    return {
      pillTop,
      pillLeft,
      pillWidth,
      menuTop,
      menuLeft,
      menuWidth,
      pillPlacement: "above" as const,
    };
  }

  const fitsAllBelow = anchor.bottom + mobileAnchorGap + stackedHeight <=
    vpHeight - bottomSafe;
  if (fitsAllBelow) {
    const pillTop = anchor.bottom + mobileAnchorGap;
    const menuTop = hasReactions
      ? pillTop + mobilePillHeight + mobileAnchorGap
      : anchor.bottom + mobileAnchorGap;
    return {
      pillTop,
      pillLeft,
      pillWidth,
      menuTop,
      menuLeft,
      menuWidth,
      pillPlacement: "below" as const,
    };
  }

  const centeredTop = clamp(
    Math.round((vpHeight - stackedHeight) / 2),
    topSafe,
    vpHeight - bottomSafe - stackedHeight,
  );
  const pillTop = centeredTop;
  const menuTop = hasReactions
    ? pillTop + mobilePillHeight + mobileAnchorGap
    : centeredTop;
  return {
    pillTop,
    pillLeft,
    pillWidth,
    menuTop,
    menuLeft,
    menuWidth,
    pillPlacement: "above" as const,
  };
};

export const reactionPickerCss = (isDark: boolean) => `
@keyframes emoji-tray-in{from{opacity:0;transform:scale(.92) translateY(4px)}to{opacity:1;transform:scale(1) translateY(0)}}
@keyframes emoji-popover-in{from{opacity:0;transform:scale(.95) translateY(6px)}to{opacity:1;transform:scale(1) translateY(0)}}
@keyframes emoji-sheet-up{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes emoji-fade-in{from{opacity:0}to{opacity:1}}
@keyframes emoji-item-pop{0%{opacity:0;transform:scale(.6) translateY(4px)}100%{opacity:1;transform:scale(1) translateY(0)}}
.msg-emoji-btn{transition:transform .14s cubic-bezier(0.2,0.9,0.3,1.2),background .14s ease}
@media (hover:hover) and (pointer:fine){
  .msg-emoji-btn:hover{transform:scale(1.24) translateY(-2px);background:${
  isDark ? "rgba(255,255,255,0.08)" : "rgba(24,23,21,0.06)"
}!important}
  .msg-emoji-expand-btn:hover{transform:scale(1.08);background:${
  isDark ? "rgba(255,255,255,0.16)" : "rgba(24,23,21,0.12)"
}!important;color:${isDark ? "#f3f1ea" : "#181715"}!important}
}
.msg-emoji-btn:active{transform:scale(.88)!important}
.msg-emoji-expand-btn{transition:transform .14s ease,background .14s ease,color .14s ease}
.msg-emoji-expand-btn:active{transform:scale(.92)!important}
.msg-mobile-action{transition:background .12s ease}
.msg-mobile-action:active{background:${
  isDark ? "rgba(255,255,255,0.09)" : "rgba(24,23,21,0.06)"
}!important}
`;

const pickerSurface = (isDark: boolean) => (isDark ? "#1c1b19" : "#ffffff");
const pickerBorder = (isDark: boolean) =>
  isDark ? "rgba(255,255,255,0.10)" : "rgba(24,23,21,0.09)";
const pillShadow = (isDark: boolean) =>
  isDark
    ? "0 10px 30px rgba(0,0,0,0.52),0 2px 8px rgba(0,0,0,0.3)"
    : "0 8px 28px rgba(24,23,21,0.14),0 2px 6px rgba(24,23,21,0.06)";

export const quickEmojiPillStyle = (
  { isDark, top, left, isMobile, placement }: {
    isDark: boolean;
    top: number;
    left: number;
    isMobile: boolean;
    placement: "above" | "below";
  },
) =>
  `position:fixed;top:${top}px;left:${left}px;display:inline-flex;align-items:center;gap:${
    isMobile ? "3px" : "2px"
  };background:${pickerSurface(isDark)};border:1px solid ${
    pickerBorder(isDark)
  };border-radius:999px;padding:${
    isMobile ? "5px 8px" : "4px 6px"
  };box-shadow:${pillShadow(isDark)};z-index:10001;transform-origin:${
    placement === "above" ? "bottom center" : "top center"
  };animation:emoji-tray-in .18s cubic-bezier(0.16, 1, 0.3, 1);user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent`;

export const quickEmojiItemStyle = (
  baseStyle: string,
  { isDark, isActive, isMobile, index }: {
    isDark: boolean;
    isActive: boolean;
    isMobile: boolean;
    index: number;
  },
) => {
  const size = isMobile ? "40px" : "36px";
  const fontSize = isMobile ? "24px" : "21px";
  const activeBg = isDark ? "rgba(125,162,207,0.22)" : "rgba(57,88,127,0.13)";
  const activeRing = isDark
    ? "inset 0 0 0 1px rgba(125,162,207,0.34)"
    : "inset 0 0 0 1px rgba(57,88,127,0.24)";
  return `${baseStyle};width:${size};height:${size};font-size:${fontSize};padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:${
    isActive ? activeBg : "transparent"
  };box-shadow:${
    isActive ? activeRing : "none"
  };animation:emoji-item-pop .2s cubic-bezier(0.16, 1, 0.3, 1) ${
    index * 20
  }ms backwards`;
};

export const quickEmojiDividerStyle = (isDark: boolean) =>
  `width:1px;height:20px;margin:0 3px;flex-shrink:0;background:${
    isDark ? "rgba(255,255,255,0.11)" : "rgba(24,23,21,0.09)"
  }`;

export const quickEmojiExpandBtnStyle = (
  baseStyle: string,
  isDark: boolean,
  isMobile: boolean,
) => {
  const size = isMobile ? "36px" : "32px";
  const fontSize = isMobile ? "17px" : "15px";
  return `${baseStyle};width:${size};height:${size};font-size:${fontSize};padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:${
    isDark ? "rgba(255,255,255,0.09)" : "rgba(24,23,21,0.065)"
  };color:${isDark ? "#c7c2b8" : "#57534e"}`;
};

const emojiPickerState: { loaded: Promise<unknown> | null } = { loaded: null };

export const ensureEmojiPickerLoaded = (): Promise<unknown> => {
  if (!emojiPickerState.loaded) {
    emojiPickerState.loaded = import("emoji-picker-element").catch((err) => {
      emojiPickerState.loaded = null;
      console.error("Failed to load emoji picker", err);
    });
  }
  return emojiPickerState.loaded;
};

export const emojiPickerCssVars = (
  isDark: boolean,
  isMobile: boolean,
  accentColor: string,
) =>
  [
    `width:100%`,
    `height:${isMobile ? "min(56vh, 420px)" : "100%"}`,
    `--background:${pickerSurface(isDark)}`,
    `--border-color:${
      isDark ? "rgba(255,255,255,0.08)" : "rgba(24,23,21,0.08)"
    }`,
    `--border-size:0px`,
    `--border-radius:0px`,
    `--button-hover-background:${
      isDark ? "rgba(255,255,255,0.09)" : "rgba(24,23,21,0.065)"
    }`,
    `--button-active-background:${
      isDark ? "rgba(255,255,255,0.16)" : "rgba(24,23,21,0.12)"
    }`,
    `--indicator-color:${accentColor}`,
    `--indicator-height:2.5px`,
    `--input-border-color:${
      isDark ? "rgba(255,255,255,0.10)" : "rgba(24,23,21,0.10)"
    }`,
    `--input-border-radius:999px`,
    `--input-border-size:1px`,
    `--input-font-color:${isDark ? "#f3f1ea" : "#181715"}`,
    `--input-font-size:13.5px`,
    `--input-padding:7px 12px`,
    `--input-placeholder-color:${isDark ? "#8c877d" : "#78736a"}`,
    `--category-font-color:${isDark ? "#9c968c" : "#6b665d"}`,
    `--category-font-size:11.5px`,
    `--emoji-size:${isMobile ? "1.6rem" : "1.4rem"}`,
    `--emoji-padding:${isMobile ? "0.42rem" : "0.38rem"}`,
    `--category-emoji-size:${isMobile ? "1.2rem" : "1.12rem"}`,
    `--category-emoji-padding:0.42rem`,
    `--num-columns:${isMobile ? "7" : "8"}`,
    `--outline-color:${accentColor}`,
    `--skintone-border-radius:14px`,
  ].join(";");

const searchIconDataUri = (isDark: boolean) => {
  const stroke = isDark ? "%238c877d" : "%2378736a";
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${stroke}' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.6-3.6'/%3E%3C/svg%3E")`;
};

const emojiShadowPolishCss = (
  isDark: boolean,
  isMobile: boolean,
  accentColor: string,
) => {
  const searchBg = isDark ? "rgba(255,255,255,0.07)" : "rgba(24,23,21,0.05)";
  const searchFocusBg = isDark
    ? "rgba(255,255,255,0.10)"
    : "rgba(24,23,21,0.03)";
  const scrollThumb = isDark ? "rgba(255,255,255,0.18)" : "rgba(24,23,21,0.16)";
  const skinShadow = isDark
    ? "0 8px 24px rgba(0,0,0,0.5)"
    : "0 8px 24px rgba(24,23,21,0.14)";
  return `
.picker{border:0}
.pad-top{height:${isMobile ? "4px" : "10px"}}
.search-row{padding:0 12px 8px 12px;gap:6px}
input.search{background:${searchBg} ${
    searchIconDataUri(isDark)
  } no-repeat 12px center / 14px 14px;padding:7px 12px 7px 34px;border-radius:999px;transition:border-color .15s,background-color .15s}
input.search:focus{outline:none;border-color:${accentColor};background-color:${searchFocusBg}}
.nav{padding:0 8px}
.nav-button{opacity:.56;border-radius:8px;transition:opacity .15s}
.nav-button:hover{opacity:.88}
.nav-button[aria-selected="true"]{opacity:1}
.indicator-wrapper{margin:0 8px}
.indicator{border-radius:999px}
.tabpanel{padding:4px 8px 8px;scrollbar-width:thin;scrollbar-color:${scrollThumb} transparent}
.category{font-weight:600;letter-spacing:.03em;text-transform:uppercase;opacity:.7;padding:8px 6px 4px}
.emoji,button.emoji{border-radius:10px;transition:transform .12s cubic-bezier(0.2,0.8,0.2,1),background .12s ease}
@media (hover:hover) and (pointer:fine){.emoji:hover,button.emoji:hover{transform:scale(1.14)}}
.emoji:active,button.emoji:active{transform:scale(.9)}
.skintone-button-wrapper button.emoji{border-radius:50%;background:${searchBg};width:34px;height:34px;font-size:18px}
.skintone-list{border-radius:14px;box-shadow:${skinShadow};border:1px solid var(--border-color)}
.favorites{padding:6px 8px;justify-content:space-around;scrollbar-width:thin}
`;
};

export const applyEmojiPickerShadowPolish = (
  picker: Element,
  isDark: boolean,
  isMobile: boolean,
  accentColor: string,
  shouldAutoFocus: boolean,
) => {
  const root = picker.shadowRoot;
  if (!root) return false;
  const existing = root.querySelector("style[data-alice-emoji-polish]");
  const css = emojiShadowPolishCss(isDark, isMobile, accentColor);
  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
  } else {
    const styleEl = document.createElement("style");
    styleEl.setAttribute("data-alice-emoji-polish", "");
    styleEl.textContent = css;
    root.appendChild(styleEl);
  }
  if (shouldAutoFocus && !isMobile) {
    const searchInput = root.querySelector("input.search");
    if (searchInput instanceof HTMLInputElement) {
      searchInput.focus({ preventScroll: true });
    }
  }
  return true;
};

const desktopBackdropStyle =
  "position:fixed;inset:0;background:transparent;z-index:10002";

const mobileSheetBackdropStyle =
  "position:fixed;inset:0;background:rgba(0,0,0,0.42);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:flex;align-items:flex-end;justify-content:center;z-index:10002;animation:emoji-fade-in .18s ease-out";

const mobileSheetStyle = (isDark: boolean, dragOffset: number) =>
  `width:100%;max-width:520px;background:${
    pickerSurface(isDark)
  };border-radius:22px 22px 0 0;border-top:1px solid ${
    pickerBorder(isDark)
  };box-shadow:0 -10px 36px rgba(0,0,0,${
    isDark ? "0.6" : "0.24"
  });overflow:hidden;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom,0px);${
    dragOffset > 0
      ? `transform:translateY(${dragOffset}px);transition:none`
      : "animation:emoji-sheet-up .24s cubic-bezier(0.16, 1, 0.3, 1);transition:transform .2s ease"
  }`;

const sheetHandleWrapStyle =
  "display:flex;align-items:center;justify-content:center;padding:10px 0 6px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none";

const sheetHandleBarStyle = (isDark: boolean) =>
  `width:38px;height:4px;border-radius:999px;background:${
    isDark ? "rgba(255,255,255,0.22)" : "rgba(24,23,21,0.16)"
  }`;

const desktopPopoverStyle = (
  isDark: boolean,
  pos: {
    top: number;
    left: number;
    width: number;
    height: number;
    placement: "above" | "below" | "side";
  },
) =>
  `position:fixed;top:${pos.top}px;left:${pos.left}px;width:${pos.width}px;height:${pos.height}px;background:${
    pickerSurface(isDark)
  };border-radius:18px;border:1px solid ${pickerBorder(isDark)};box-shadow:${
    isDark
      ? "0 14px 44px rgba(0,0,0,0.62),0 2px 10px rgba(0,0,0,0.36)"
      : "0 12px 40px rgba(24,23,21,0.18),0 2px 8px rgba(24,23,21,0.07)"
  };overflow:hidden;display:flex;flex-direction:column;transform-origin:${
    pos.placement === "above"
      ? "bottom center"
      : pos.placement === "below"
      ? "top center"
      : "center"
  };animation:emoji-popover-in .16s cubic-bezier(0.16, 1, 0.3, 1)`;

export const renderQuickEmojiBar = ({
  isDark,
  isMobile,
  top,
  left,
  placement,
  ownReactions,
  baseBtnStyle,
  onPick,
  onExpand,
}: {
  isDark: boolean;
  isMobile: boolean;
  top: number;
  left: number;
  placement: "above" | "below";
  ownReactions: ReadonlySet<string>;
  baseBtnStyle: string;
  onPick: (emoji: string) => void;
  onExpand: () => void;
}) =>
  html`
    <div
      class="msg-quick-emojis"
      data-testid="quick-emoji-bar"
      style="${quickEmojiPillStyle({ isDark, top, left, isMobile, placement })}"
      @click="${(e: Event) => e.stopPropagation()}"
    >
      ${quickReactionEmojis.map(
        (emoji, index) => {
          const isActive = ownReactions.has(emoji);
          return html`
            <button
              type="button"
              class="msg-emoji-btn"
              aria-pressed="${isActive}"
              @click="${() => onPick(emoji)}"
              style="${quickEmojiItemStyle(baseBtnStyle, {
                isDark,
                isActive,
                isMobile,
                index,
              })}"
            >
              ${emoji}
            </button>
          `;
        },
      )}
      <span aria-hidden="true" style="${quickEmojiDividerStyle(isDark)}"></span>
      <button
        type="button"
        class="msg-emoji-expand-btn"
        data-testid="emoji-expand-btn"
        @click="${onExpand}"
        style="${quickEmojiExpandBtnStyle(baseBtnStyle, isDark, isMobile)}"
        title="More reactions"
        aria-label="More reactions"
      >
        ${faPlus}
      </button>
    </div>
  `;

export const renderEmojiPickerPanel = ({
  isDark,
  isMobile,
  accentColor,
  anchor,
  isOwn,
  sheetDragOffset,
  onSheetTouchStart,
  onSheetTouchMove,
  onSheetTouchEnd,
  onPick,
  onClose,
}: {
  isDark: boolean;
  isMobile: boolean;
  accentColor: string;
  anchor: RectLike;
  isOwn: boolean;
  sheetDragOffset: number;
  onSheetTouchStart: (e: TouchEvent) => void;
  onSheetTouchMove: (e: TouchEvent) => void;
  onSheetTouchEnd: () => void;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) => {
  ensureEmojiPickerLoaded();
  const handleKeydown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };
  const pickerEl = html`
    <emoji-picker
      class="${isDark ? "dark" : "light"}"
      style="${emojiPickerCssVars(isDark, isMobile, accentColor)}"
      @emoji-click="${(e: CustomEvent) => {
        onPick(e.detail.unicode);
        onClose();
      }}"
    ></emoji-picker>
  `;

  if (isMobile) {
    return html`
      <div
        data-testid="emoji-picker-backdrop"
        style="${mobileSheetBackdropStyle}"
        @click="${onClose}"
        @keydown="${handleKeydown}"
      >
        <div
          data-testid="emoji-picker-panel"
          data-presentation="sheet"
          style="${mobileSheetStyle(isDark, sheetDragOffset)}"
          @click="${(e: Event) => e.stopPropagation()}"
        >
          <div
            data-testid="emoji-sheet-handle"
            style="${sheetHandleWrapStyle}"
            @touchstart="${onSheetTouchStart}"
            @touchmove="${onSheetTouchMove}"
            @touchend="${onSheetTouchEnd}"
            @touchcancel="${onSheetTouchEnd}"
          >
            <div style="${sheetHandleBarStyle(isDark)}"></div>
          </div>
          ${pickerEl}
        </div>
      </div>
    `;
  }

  const pos = computeEmojiPopoverPosition({
    anchor,
    isOwn,
    vpWidth: globalThis.innerWidth || 1024,
    vpHeight: globalThis.innerHeight || 768,
  });

  return html`
    <div
      data-testid="emoji-picker-backdrop"
      style="${desktopBackdropStyle}"
      @click="${onClose}"
      @keydown="${handleKeydown}"
    >
      <div
        data-testid="emoji-picker-panel"
        data-presentation="popover"
        style="${desktopPopoverStyle(isDark, pos)}"
        @click="${(e: Event) => e.stopPropagation()}"
      >
        ${pickerEl}
      </div>
    </div>
  `;
};
