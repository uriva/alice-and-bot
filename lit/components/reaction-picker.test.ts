import {
  assertEquals,
  assertGreaterOrEqual,
  assertLessOrEqual,
  assertNotEquals,
  assertStringIncludes,
} from "@std/assert";
import {
  computeEmojiPopoverPosition,
  computeMobileContextLayout,
  computeQuickBarPosition,
  emojiPickerCssVars,
  quickEmojiExpandBtnStyle,
  quickEmojiItemStyle,
} from "./reaction-picker.ts";

Deno.test("computeQuickBarPosition places bar above bubble and aligns to message side", () => {
  const own = computeQuickBarPosition({
    anchor: {
      top: 300,
      bottom: 350,
      left: 600,
      right: 900,
      width: 300,
      height: 50,
    },
    isOwn: true,
    vpWidth: 1024,
    vpHeight: 768,
  });
  assertEquals(own.placement, "above");
  assertEquals(own.left + own.width, 900);
  assertLessOrEqual(own.top + 46, 300);

  const other = computeQuickBarPosition({
    anchor: {
      top: 300,
      bottom: 350,
      left: 80,
      right: 320,
      width: 240,
      height: 50,
    },
    isOwn: false,
    vpWidth: 1024,
    vpHeight: 768,
  });
  assertEquals(other.placement, "above");
  assertEquals(other.left, 80);
});

Deno.test("computeQuickBarPosition flips below near top edge and clamps horizontally", () => {
  const nearTop = computeQuickBarPosition({
    anchor: {
      top: 20,
      bottom: 70,
      left: 950,
      right: 1015,
      width: 65,
      height: 50,
    },
    isOwn: false,
    vpWidth: 1024,
    vpHeight: 768,
  });
  assertEquals(nearTop.placement, "below");
  assertGreaterOrEqual(nearTop.top, 70);
  assertLessOrEqual(nearTop.left + nearTop.width, 1024 - 12);
  assertGreaterOrEqual(nearTop.left, 12);
});

Deno.test("computeEmojiPopoverPosition keeps desktop popover inside viewport across positions", () => {
  const above = computeEmojiPopoverPosition({
    anchor: {
      top: 520,
      bottom: 580,
      left: 600,
      right: 960,
      width: 360,
      height: 60,
    },
    isOwn: true,
    vpWidth: 1200,
    vpHeight: 800,
  });
  assertEquals(above.placement, "above");
  assertLessOrEqual(above.top + above.height, 520);
  assertGreaterOrEqual(above.top, 12);

  const below = computeEmojiPopoverPosition({
    anchor: {
      top: 80,
      bottom: 140,
      left: 60,
      right: 300,
      width: 240,
      height: 60,
    },
    isOwn: false,
    vpWidth: 1200,
    vpHeight: 800,
  });
  assertEquals(below.placement, "below");
  assertGreaterOrEqual(below.top, 140);
  assertLessOrEqual(below.top + below.height, 800 - 12);

  const tallBubble = computeEmojiPopoverPosition({
    anchor: {
      top: 120,
      bottom: 620,
      left: 500,
      right: 900,
      width: 400,
      height: 500,
    },
    isOwn: true,
    vpWidth: 1200,
    vpHeight: 700,
  });
  assertEquals(tallBubble.placement, "side");
  assertLessOrEqual(tallBubble.left + tallBubble.width, 500);
  assertGreaterOrEqual(tallBubble.top, 12);
  assertLessOrEqual(tallBubble.top + tallBubble.height, 700 - 12);
});

Deno.test("computeMobileContextLayout spotlights bubble between reaction pill and action card when room allows", () => {
  const layout = computeMobileContextLayout({
    anchor: {
      top: 260,
      bottom: 340,
      left: 110,
      right: 370,
      width: 260,
      height: 80,
    },
    isOwn: true,
    hasReactions: true,
    actionCount: 3,
    vpWidth: 390,
    vpHeight: 844,
  });
  assertEquals(layout.pillPlacement, "above");
  assertLessOrEqual(layout.pillTop + 52, 260);
  assertGreaterOrEqual(layout.menuTop, 340);
  assertEquals(layout.pillLeft + layout.pillWidth, 370);
  assertEquals(layout.menuLeft + layout.menuWidth, 370);
});

Deno.test("computeMobileContextLayout keeps pill and action card non-overlapping near top, bottom, and on tall bubbles", () => {
  const nearBottom = computeMobileContextLayout({
    anchor: {
      top: 720,
      bottom: 800,
      left: 20,
      right: 260,
      width: 240,
      height: 80,
    },
    isOwn: false,
    hasReactions: true,
    actionCount: 3,
    vpWidth: 390,
    vpHeight: 844,
  });
  assertLessOrEqual(nearBottom.pillTop + 52, nearBottom.menuTop);
  assertLessOrEqual(nearBottom.menuTop + 3 * 46 + 8, 720);
  assertGreaterOrEqual(nearBottom.pillTop, 16);

  const nearTop = computeMobileContextLayout({
    anchor: {
      top: 24,
      bottom: 90,
      left: 20,
      right: 260,
      width: 240,
      height: 66,
    },
    isOwn: false,
    hasReactions: true,
    actionCount: 3,
    vpWidth: 390,
    vpHeight: 844,
  });
  assertEquals(nearTop.pillPlacement, "below");
  assertGreaterOrEqual(nearTop.pillTop, 90);
  assertGreaterOrEqual(nearTop.menuTop, nearTop.pillTop + 52);

  const tall = computeMobileContextLayout({
    anchor: {
      top: 40,
      bottom: 800,
      left: 20,
      right: 370,
      width: 350,
      height: 760,
    },
    isOwn: true,
    hasReactions: true,
    actionCount: 4,
    vpWidth: 390,
    vpHeight: 844,
  });
  assertGreaterOrEqual(tall.pillTop, 16);
  assertGreaterOrEqual(tall.menuTop, tall.pillTop + 52);
  assertLessOrEqual(tall.menuTop + 4 * 46 + 8, 844 - 16);
});

Deno.test("emojiPickerCssVars themes light and dark modes with pill search and responsive columns", () => {
  const lightDesktop = emojiPickerCssVars(false, false, "hsl(215, 38%, 36%)");
  const darkMobile = emojiPickerCssVars(true, true, "hsl(215, 34%, 28%)");

  assertStringIncludes(lightDesktop, "--background:#ffffff");
  assertStringIncludes(lightDesktop, "--border-size:0px");
  assertStringIncludes(lightDesktop, "--input-border-radius:999px");
  assertStringIncludes(lightDesktop, "--num-columns:8");

  assertStringIncludes(darkMobile, "--background:#1c1b19");
  assertStringIncludes(darkMobile, "--num-columns:7");
  assertStringIncludes(darkMobile, "height:min(56vh, 420px)");
});

Deno.test("quickEmojiItemStyle highlights active reactions and expand button is circular", () => {
  const base = "border:none";
  const inactive = quickEmojiItemStyle(base, {
    isDark: false,
    isActive: false,
    isMobile: false,
    index: 0,
  });
  const active = quickEmojiItemStyle(base, {
    isDark: false,
    isActive: true,
    isMobile: false,
    index: 0,
  });
  assertNotEquals(inactive, active);
  assertStringIncludes(active, "border-radius:50%");
  assertStringIncludes(active, "rgba(57,88,127");

  const expandDark = quickEmojiExpandBtnStyle(base, true, true);
  assertStringIncludes(expandDark, "border-radius:50%");
  assertStringIncludes(expandDark, "width:36px;height:36px");
});
