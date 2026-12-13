import { assert, assertEquals } from "@std/assert";
import {
  computeArmedState,
  computeRevealMetrics,
  computeSwipeOffset,
  computeVelocity,
  resolveAxisLock,
  resolveSwipeOutcome,
  swipeBlockedMaxTravel,
  swipeCancelHysteresis,
  swipeCommitThreshold,
  swipeMaxOvershoot,
} from "./src/swipe.ts";

Deno.test("resolveAxisLock respects slop and biases slightly toward vertical scrolling", () => {
  assertEquals(resolveAxisLock(4, 2), null);
  assertEquals(resolveAxisLock(12, 4), "x");
  assertEquals(resolveAxisLock(10, 10), "y");
  assertEquals(resolveAxisLock(3, 14), "y");
  assertEquals(resolveAxisLock(-14, 5), "x");
});

Deno.test("computeSwipeOffset tracks 1:1 up to threshold and rubber-bands smoothly beyond", () => {
  assertEquals(computeSwipeOffset(0, true), 0);
  assertEquals(computeSwipeOffset(40, true), 40);
  assertEquals(
    computeSwipeOffset(-swipeCommitThreshold, true),
    -swipeCommitThreshold,
  );

  const overRight = computeSwipeOffset(260, true);
  assert(overRight > swipeCommitThreshold);
  assert(overRight < swipeCommitThreshold + swipeMaxOvershoot);

  const overLeft = computeSwipeOffset(-300, true);
  assert(overLeft < -swipeCommitThreshold);
  assert(overLeft > -(swipeCommitThreshold + swipeMaxOvershoot));

  const blockedRight = computeSwipeOffset(200, false);
  assert(blockedRight > 0);
  assert(blockedRight < swipeBlockedMaxTravel);
});

Deno.test("computeArmedState applies hysteresis so threshold does not flicker", () => {
  assertEquals(computeArmedState(swipeCommitThreshold - 1, false, true), false);
  assertEquals(computeArmedState(swipeCommitThreshold, false, true), true);
  assertEquals(computeArmedState(swipeCancelHysteresis, true, true), true);
  assertEquals(computeArmedState(swipeCancelHysteresis - 1, true, true), false);
  assertEquals(computeArmedState(100, false, false), false);
  assertEquals(computeArmedState(-swipeCommitThreshold, false, false), true);
});

Deno.test("computeRevealMetrics ramps opacity and pops scale when armed", () => {
  const early = computeRevealMetrics(15, false);
  assertEquals(early.badgeOpacity, 0.5);
  assert(early.badgeScale < 1);
  assertEquals(early.badgeShift, 0);

  const armed = computeRevealMetrics(100, true);
  assertEquals(armed.badgeOpacity, 1);
  assert(armed.badgeScale > 1);
  assert(armed.badgeShift > 0);
});

Deno.test("resolveSwipeOutcome supports armed release, fast flicks, and blocked right swipe", () => {
  assertEquals(
    resolveSwipeOutcome({
      offset: 80,
      armed: true,
      velocity: 0,
      allowRight: true,
    }),
    "right",
  );
  assertEquals(
    resolveSwipeOutcome({
      offset: -80,
      armed: true,
      velocity: 0,
      allowRight: false,
    }),
    "left",
  );
  assertEquals(
    resolveSwipeOutcome({
      offset: 50,
      armed: false,
      velocity: 0.6,
      allowRight: true,
    }),
    "right",
  );
  assertEquals(
    resolveSwipeOutcome({
      offset: -50,
      armed: false,
      velocity: -0.6,
      allowRight: true,
    }),
    "left",
  );
  assertEquals(
    resolveSwipeOutcome({
      offset: 50,
      armed: false,
      velocity: 0.6,
      allowRight: false,
    }),
    null,
  );
  assertEquals(
    resolveSwipeOutcome({
      offset: 50,
      armed: false,
      velocity: 0.1,
      allowRight: true,
    }),
    null,
  );
});

Deno.test("computeVelocity measures recent horizontal speed in px/ms", () => {
  assertEquals(computeVelocity([]), 0);
  assertEquals(computeVelocity([{ x: 10, t: 0 }]), 0);
  const v = computeVelocity([
    { x: 0, t: 0 },
    { x: 10, t: 100 },
    { x: 50, t: 150 },
  ]);
  assertEquals(v, 0.8);
});
