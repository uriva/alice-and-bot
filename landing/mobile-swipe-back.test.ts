import { assertEquals } from "@std/assert";
import {
  computeSwipeBackFinishDurationMs,
  computeSwipeBackMetrics,
  resolveSwipeBackAxis,
  shouldCommitSwipeBack,
  shouldIgnoreSwipeBackPath,
  swipeBackCommitRatio,
  swipeBackMaxScrimDark,
  swipeBackMaxScrimLight,
  swipeBackParallaxRatio,
} from "./src/mobileSwipeBack.ts";

Deno.test("resolveSwipeBackAxis locks only on clear rightward drag and ignores leftward or vertical motion", () => {
  assertEquals(resolveSwipeBackAxis(4, 1), null);
  assertEquals(resolveSwipeBackAxis(20, 4), "x");
  assertEquals(resolveSwipeBackAxis(-24, 2), "y");
  assertEquals(resolveSwipeBackAxis(14, 18), "y");
  assertEquals(resolveSwipeBackAxis(14, -18), "y");
});

Deno.test("computeSwipeBackMetrics tracks panel position, list parallax, and light/dark scrim opacity", () => {
  const startLight = computeSwipeBackMetrics(0, 400, false);
  assertEquals(startLight.clampedX, 0);
  assertEquals(startLight.progress, 0);
  assertEquals(startLight.listTranslateX, -400 * swipeBackParallaxRatio);
  assertEquals(startLight.scrimOpacity, swipeBackMaxScrimLight);

  const halfDark = computeSwipeBackMetrics(200, 400, true);
  assertEquals(halfDark.clampedX, 200);
  assertEquals(halfDark.progress, 0.5);
  assertEquals(halfDark.listTranslateX, -400 * swipeBackParallaxRatio * 0.5);
  assertEquals(halfDark.scrimOpacity, swipeBackMaxScrimDark * 0.5);

  const end = computeSwipeBackMetrics(500, 400, false);
  assertEquals(end.clampedX, 400);
  assertEquals(end.progress, 1);
  assertEquals(end.listTranslateX, 0);
  assertEquals(end.scrimOpacity, 0);
});

Deno.test("shouldCommitSwipeBack commits on sufficient distance or crisp rightward flick", () => {
  const width = 390;
  assertEquals(
    shouldCommitSwipeBack({
      offsetX: width * swipeBackCommitRatio,
      viewportWidth: width,
      velocityX: 0.05,
    }),
    true,
  );
  assertEquals(
    shouldCommitSwipeBack({
      offsetX: 48,
      viewportWidth: width,
      velocityX: 0.6,
    }),
    true,
  );
  assertEquals(
    shouldCommitSwipeBack({
      offsetX: 60,
      viewportWidth: width,
      velocityX: 0.1,
    }),
    false,
  );
  assertEquals(
    shouldCommitSwipeBack({
      offsetX: 20,
      viewportWidth: width,
      velocityX: 1.2,
    }),
    false,
  );
  assertEquals(
    shouldCommitSwipeBack({
      offsetX: 140,
      viewportWidth: width,
      velocityX: -0.5,
    }),
    false,
  );
});

Deno.test("computeSwipeBackFinishDurationMs scales smoothly with remaining travel", () => {
  const shortDur = computeSwipeBackFinishDurationMs(0.1);
  const fullDur = computeSwipeBackFinishDurationMs(1);
  assertEquals(shortDur < fullDur, true);
  assertEquals(shortDur >= 130, true);
  assertEquals(fullDur <= 240, true);
});

Deno.test("shouldIgnoreSwipeBackPath respects inputs, open dialogs/menus, and horizontally scrolled code blocks", () => {
  assertEquals(
    shouldIgnoreSwipeBackPath([
      {
        tagName: "TEXTAREA",
        scrollWidth: 100,
        clientWidth: 100,
        scrollLeft: 0,
      },
    ]),
    true,
  );
  assertEquals(
    shouldIgnoreSwipeBackPath([
      {
        tagName: "DIV",
        role: "dialog",
        scrollWidth: 100,
        clientWidth: 100,
        scrollLeft: 0,
      },
    ]),
    true,
  );
  assertEquals(
    shouldIgnoreSwipeBackPath([
      {
        tagName: "PRE",
        scrollWidth: 600,
        clientWidth: 300,
        scrollLeft: 40,
      },
    ]),
    true,
  );
  assertEquals(
    shouldIgnoreSwipeBackPath([
      {
        tagName: "PRE",
        scrollWidth: 600,
        clientWidth: 300,
        scrollLeft: 0,
      },
    ]),
    false,
  );
  assertEquals(
    shouldIgnoreSwipeBackPath([
      {
        tagName: "DIV",
        scrollWidth: 300,
        clientWidth: 300,
        scrollLeft: 0,
      },
    ]),
    false,
  );
});
