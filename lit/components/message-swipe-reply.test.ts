import { assert, assertEquals } from "@std/assert";
import {
  computeMessageSwipeArmed,
  computeMessageSwipeOffset,
  computeMessageSwipeVelocity,
  computeReplyBadgeMetrics,
  messageSwipeCancelHysteresis,
  messageSwipeCancelReverseVelocity,
  messageSwipeCommitThreshold,
  messageSwipeFlickMinDistance,
  messageSwipeFlickMinVelocity,
  messageSwipeLockSlop,
  messageSwipeMaxOvershoot,
  resolveMessageSwipeAxis,
  shouldCommitMessageSwipe,
  shouldIgnoreMessageSwipePath,
} from "./message-swipe-reply.ts";

Deno.test("resolveMessageSwipeAxis locks x only for dominant leftward drags", () => {
  assertEquals(resolveMessageSwipeAxis(-4, 0), null);
  assertEquals(resolveMessageSwipeAxis(-(messageSwipeLockSlop + 4), 2), "x");
  assertEquals(resolveMessageSwipeAxis(messageSwipeLockSlop + 12, 0), "y");
  assertEquals(resolveMessageSwipeAxis(-10, 12), "y");
  assertEquals(resolveMessageSwipeAxis(-10, -12), "y");
});

Deno.test("computeMessageSwipeOffset clamps rightward drags to 0 and applies rubber-band past threshold", () => {
  assertEquals(computeMessageSwipeOffset(0), 0);
  assertEquals(computeMessageSwipeOffset(30), 0);
  assertEquals(computeMessageSwipeOffset(-24), -24);
  assertEquals(
    computeMessageSwipeOffset(-messageSwipeCommitThreshold),
    -messageSwipeCommitThreshold,
  );
  const past = computeMessageSwipeOffset(-200);
  assert(past < -messageSwipeCommitThreshold);
  assert(past > -(messageSwipeCommitThreshold + messageSwipeMaxOvershoot));
});

Deno.test("computeMessageSwipeArmed applies hysteresis between arm and disarm", () => {
  assertEquals(computeMessageSwipeArmed(0, false), false);
  assertEquals(
    computeMessageSwipeArmed(-(messageSwipeCommitThreshold - 1), false),
    false,
  );
  assertEquals(
    computeMessageSwipeArmed(-messageSwipeCommitThreshold, false),
    true,
  );
  assertEquals(
    computeMessageSwipeArmed(-messageSwipeCancelHysteresis, true),
    true,
  );
  assertEquals(
    computeMessageSwipeArmed(-(messageSwipeCancelHysteresis - 1), true),
    false,
  );
});

Deno.test("computeReplyBadgeMetrics fades in, scales up, and pops when armed", () => {
  const start = computeReplyBadgeMetrics(0, false);
  assertEquals(start.opacity, 0);
  assertEquals(start.progress, 0);

  const mid = computeReplyBadgeMetrics(-28, false);
  assertEquals(mid.opacity, 1);
  assert(mid.scale > start.scale && mid.scale < 1);

  const armed = computeReplyBadgeMetrics(-messageSwipeCommitThreshold, true);
  assertEquals(armed.progress, 1);
  assertEquals(armed.scale, 1.12);
});

Deno.test("computeMessageSwipeVelocity and shouldCommitMessageSwipe support armed release, flicks, and reverse cancel", () => {
  const velocity = computeMessageSwipeVelocity([
    { x: 240, t: 100 },
    { x: 180, t: 150 },
  ]);
  assertEquals(velocity, -1.2);

  assertEquals(
    shouldCommitMessageSwipe({
      offset: -messageSwipeCommitThreshold,
      armed: true,
      velocityX: 0,
    }),
    true,
  );
  assertEquals(
    shouldCommitMessageSwipe({
      offset: -messageSwipeCommitThreshold,
      armed: true,
      velocityX: messageSwipeCancelReverseVelocity,
    }),
    false,
  );
  assertEquals(
    shouldCommitMessageSwipe({
      offset: -messageSwipeFlickMinDistance,
      armed: false,
      velocityX: messageSwipeFlickMinVelocity,
    }),
    true,
  );
  assertEquals(
    shouldCommitMessageSwipe({
      offset: -(messageSwipeFlickMinDistance - 4),
      armed: false,
      velocityX: -1,
    }),
    false,
  );
  assertEquals(
    shouldCommitMessageSwipe({
      offset: -40,
      armed: false,
      velocityX: -0.1,
    }),
    false,
  );
});

Deno.test("shouldIgnoreMessageSwipePath blocks interactive controls, overlays, and scrollable containers with remaining right scroll", () => {
  const plain = { scrollWidth: 300, clientWidth: 300, scrollLeft: 0 };
  assertEquals(shouldIgnoreMessageSwipePath([plain]), false);
  assertEquals(
    shouldIgnoreMessageSwipePath([{ ...plain, tagName: "BUTTON" }]),
    true,
  );
  assertEquals(
    shouldIgnoreMessageSwipePath([{ ...plain, tagName: "TEXTAREA" }]),
    true,
  );
  assertEquals(
    shouldIgnoreMessageSwipePath([{ ...plain, role: "dialog" }]),
    true,
  );
  assertEquals(
    shouldIgnoreMessageSwipePath([{
      ...plain,
      testId: "mobile-context-menu",
    }]),
    true,
  );
  assertEquals(
    shouldIgnoreMessageSwipePath([{
      scrollWidth: 600,
      clientWidth: 300,
      scrollLeft: 0,
    }]),
    true,
  );
  assertEquals(
    shouldIgnoreMessageSwipePath([{
      scrollWidth: 600,
      clientWidth: 300,
      scrollLeft: 300,
    }]),
    false,
  );
});
