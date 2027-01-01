import { assert, assertEquals } from "@std/assert";
import {
  computeOverscrollSpringDurationMs,
  computeOverscrollTransform,
  overscrollLockSlop,
  overscrollMaxSpringMs,
  overscrollMaxStretch,
  overscrollMaxTranslateY,
  overscrollMinSpringMs,
  readScrollBounds,
  resolveOverscrollAxis,
  rubberBandOverscroll,
  shouldIgnoreOverscrollPath,
  stepOverscrollPull,
} from "./overscroll-stretch.ts";

Deno.test("resolveOverscrollAxis waits for slop and locks y only on vertical-dominant drags", () => {
  assertEquals(resolveOverscrollAxis(2, 3), null);
  assertEquals(resolveOverscrollAxis(0, overscrollLockSlop + 2), "y");
  assertEquals(resolveOverscrollAxis(0, -(overscrollLockSlop + 2)), "y");
  assertEquals(resolveOverscrollAxis(14, 4), "x");
  assertEquals(resolveOverscrollAxis(-14, 4), "x");
  assertEquals(resolveOverscrollAxis(10, 10), "x");
});

Deno.test("readScrollBounds detects top, bottom, mid-scroll, and non-overflowing containers", () => {
  assertEquals(
    readScrollBounds({ scrollTop: 0, scrollHeight: 1000, clientHeight: 400 }),
    { atTop: true, atBottom: false },
  );
  assertEquals(
    readScrollBounds({ scrollTop: 250, scrollHeight: 1000, clientHeight: 400 }),
    { atTop: false, atBottom: false },
  );
  assertEquals(
    readScrollBounds({ scrollTop: 600, scrollHeight: 1000, clientHeight: 400 }),
    { atTop: false, atBottom: true },
  );
  assertEquals(
    readScrollBounds({ scrollTop: 0, scrollHeight: 320, clientHeight: 400 }),
    { atTop: true, atBottom: true },
  );
});

Deno.test("rubberBandOverscroll grows monotonically and stays strictly below max", () => {
  assertEquals(rubberBandOverscroll(0, overscrollMaxTranslateY), 0);
  assertEquals(rubberBandOverscroll(-10, overscrollMaxTranslateY), 0);
  const small = rubberBandOverscroll(30, overscrollMaxTranslateY);
  const medium = rubberBandOverscroll(120, overscrollMaxTranslateY);
  const huge = rubberBandOverscroll(2000, overscrollMaxTranslateY);
  assert(small > 0 && small < medium);
  assert(medium < huge && huge < overscrollMaxTranslateY);
});

Deno.test("computeOverscrollTransform anchors at top for downward pulls and bottom for upward pulls", () => {
  const idle = computeOverscrollTransform(0);
  assertEquals(idle.edge, null);
  assertEquals(idle.translateY, 0);
  assertEquals(idle.scaleY, 1);
  assertEquals(idle.transform, "");

  const topPull = computeOverscrollTransform(120);
  assertEquals(topPull.edge, "top");
  assertEquals(topPull.origin, "center top");
  assert(
    topPull.translateY > 0 && topPull.translateY < overscrollMaxTranslateY,
  );
  assert(topPull.scaleY > 1 && topPull.scaleY < 1 + overscrollMaxStretch);
  assert(topPull.transform.includes("translate3d(0,"));
  assert(topPull.transform.includes("scaleY("));

  const bottomPull = computeOverscrollTransform(-120);
  assertEquals(bottomPull.edge, "bottom");
  assertEquals(bottomPull.origin, "center bottom");
  assertEquals(bottomPull.translateY, -topPull.translateY);
  assertEquals(bottomPull.scaleY, topPull.scaleY);
});

Deno.test("computeOverscrollSpringDurationMs scales smoothly between min and max", () => {
  assertEquals(computeOverscrollSpringDurationMs(0), overscrollMinSpringMs);
  const mid = computeOverscrollSpringDurationMs(120);
  assert(mid > overscrollMinSpringMs && mid < overscrollMaxSpringMs);
  assertEquals(computeOverscrollSpringDurationMs(800), overscrollMaxSpringMs);
});

Deno.test("stepOverscrollPull engages at edges, unwinds back to native scroll, and crosses over on short lists", () => {
  assertEquals(
    stepOverscrollPull({
      currentPull: 0,
      edge: null,
      stepDy: 20,
      atTop: false,
      atBottom: false,
    }),
    { pull: 0, edge: null },
  );

  assertEquals(
    stepOverscrollPull({
      currentPull: 0,
      edge: null,
      stepDy: 24,
      atTop: true,
      atBottom: false,
    }),
    { pull: 24, edge: "top" },
  );

  assertEquals(
    stepOverscrollPull({
      currentPull: 0,
      edge: null,
      stepDy: -18,
      atTop: false,
      atBottom: true,
    }),
    { pull: -18, edge: "bottom" },
  );

  assertEquals(
    stepOverscrollPull({
      currentPull: 24,
      edge: "top",
      stepDy: -10,
      atTop: true,
      atBottom: false,
    }),
    { pull: 14, edge: "top" },
  );

  assertEquals(
    stepOverscrollPull({
      currentPull: 14,
      edge: "top",
      stepDy: -20,
      atTop: true,
      atBottom: false,
    }),
    { pull: 0, edge: null },
  );

  assertEquals(
    stepOverscrollPull({
      currentPull: 14,
      edge: "top",
      stepDy: -20,
      atTop: true,
      atBottom: true,
    }),
    { pull: -6, edge: "bottom" },
  );

  assertEquals(
    stepOverscrollPull({
      currentPull: -12,
      edge: "bottom",
      stepDy: 20,
      atTop: true,
      atBottom: true,
    }),
    { pull: 8, edge: "top" },
  );
});

Deno.test("shouldIgnoreOverscrollPath blocks inputs, dialogs, overlays, and nested vertical scrollers", () => {
  assertEquals(shouldIgnoreOverscrollPath([{ tagName: "DIV" }]), false);
  assertEquals(shouldIgnoreOverscrollPath([{ tagName: "BUTTON" }]), false);
  assertEquals(shouldIgnoreOverscrollPath([{ tagName: "TEXTAREA" }]), true);
  assertEquals(shouldIgnoreOverscrollPath([{ tagName: "INPUT" }]), true);
  assertEquals(
    shouldIgnoreOverscrollPath([{ tagName: "DIV", isContentEditable: true }]),
    true,
  );
  assertEquals(
    shouldIgnoreOverscrollPath([{ tagName: "DIV", role: "dialog" }]),
    true,
  );
  assertEquals(
    shouldIgnoreOverscrollPath([{
      tagName: "DIV",
      testId: "mobile-context-menu",
    }]),
    true,
  );
  assertEquals(
    shouldIgnoreOverscrollPath([{
      tagName: "PRE",
      isVerticallyScrollable: true,
    }]),
    true,
  );
});
