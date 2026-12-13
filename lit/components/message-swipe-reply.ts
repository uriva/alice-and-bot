export const messageSwipeLockSlop = 8;
export const messageSwipeHorizontalBias = 1.2;
export const messageSwipeCommitThreshold = 56;
export const messageSwipeCancelHysteresis = 46;
export const messageSwipeMaxOvershoot = 24;
export const messageSwipeFlickMinDistance = 32;
export const messageSwipeFlickMinVelocity = -0.45;
export const messageSwipeCancelReverseVelocity = 0.35;
export const messageSwipeSpringBackMs = 240;

const velocityWindowMs = 80;
const clickSuppressMs = 350;
const springEasing = "cubic-bezier(0.22, 1, 0.36, 1)";

export type MessageSwipeAxis = "x" | "y" | null;
export type MessageSwipeSample = { x: number; t: number };
export type MessageSwipePathNode = {
  tagName?: string;
  isContentEditable?: boolean;
  role?: string | null;
  testId?: string;
  scrollWidth: number;
  clientWidth: number;
  scrollLeft: number;
};

export type MessageSwipeElements = {
  row: HTMLElement | null;
  content: HTMLElement | null;
  badge: HTMLElement | null;
};

const ignoredTestIds = new Set([
  "mobile-context-menu",
  "reaction-picker-sheet",
  "reaction-picker-backdrop",
]);

export const resolveMessageSwipeAxis = (
  dx: number,
  dy: number,
): MessageSwipeAxis => {
  if (Math.hypot(dx, dy) < messageSwipeLockSlop) return null;
  return dx < 0 && Math.abs(dx) > Math.abs(dy) * messageSwipeHorizontalBias
    ? "x"
    : "y";
};

export const rubberBand = (excess: number, limit: number): number =>
  excess <= 0 ? 0 : (excess * limit) / (excess + limit * 1.6);

export const computeMessageSwipeOffset = (rawDx: number): number => {
  if (rawDx >= 0) return 0;
  const abs = -rawDx;
  if (abs <= messageSwipeCommitThreshold) return -abs;
  return -(
    messageSwipeCommitThreshold +
    rubberBand(abs - messageSwipeCommitThreshold, messageSwipeMaxOvershoot)
  );
};

export const computeMessageSwipeArmed = (
  offset: number,
  wasArmed: boolean,
): boolean => {
  if (offset >= 0) return false;
  const abs = -offset;
  return wasArmed
    ? abs >= messageSwipeCancelHysteresis
    : abs >= messageSwipeCommitThreshold;
};

export const computeReplyBadgeMetrics = (offset: number, armed: boolean) => {
  const abs = Math.max(0, -offset);
  const progress = Math.min(1, abs / messageSwipeCommitThreshold);
  const opacity = Math.min(1, abs / 20);
  const scale = armed ? 1.12 : 0.6 + 0.4 * progress;
  const shiftX = (1 - progress) * 12 -
    Math.max(0, abs - messageSwipeCommitThreshold) * 0.25;
  return { progress, opacity, scale, shiftX };
};

export const computeMessageSwipeVelocity = (
  samples: readonly MessageSwipeSample[],
): number => {
  if (samples.length < 2) return 0;
  const latest = samples[samples.length - 1];
  const cutoff = latest.t - velocityWindowMs;
  const anchor = samples.find((s) => s.t >= cutoff) ?? samples[0];
  const dt = latest.t - anchor.t;
  return dt > 0 ? (latest.x - anchor.x) / dt : 0;
};

export const shouldCommitMessageSwipe = ({
  offset,
  armed,
  velocityX,
}: {
  offset: number;
  armed: boolean;
  velocityX: number;
}): boolean => {
  if (offset >= 0 || velocityX >= messageSwipeCancelReverseVelocity) {
    return false;
  }
  if (armed) return true;
  return (
    offset <= -messageSwipeFlickMinDistance &&
    velocityX <= messageSwipeFlickMinVelocity
  );
};

export const shouldIgnoreMessageSwipePath = (
  nodes: readonly MessageSwipePathNode[],
): boolean =>
  nodes.some(
    (node) =>
      node.tagName === "INPUT" ||
      node.tagName === "TEXTAREA" ||
      node.tagName === "SELECT" ||
      node.tagName === "BUTTON" ||
      Boolean(node.isContentEditable) ||
      node.role === "dialog" ||
      (node.testId !== undefined && ignoredTestIds.has(node.testId)) ||
      (node.scrollWidth > node.clientWidth + 2 &&
        node.scrollLeft + node.clientWidth < node.scrollWidth - 2),
  );

const extractPathNodes = (event: TouchEvent): MessageSwipePathNode[] => {
  const rawPath = typeof event.composedPath === "function"
    ? event.composedPath()
    : [];
  return rawPath
    .filter((entry): entry is HTMLElement => entry instanceof HTMLElement)
    .map((el) => ({
      tagName: el.tagName,
      isContentEditable: el.isContentEditable,
      role: el.getAttribute("role"),
      testId: el.dataset.testid,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollLeft: el.scrollLeft,
    }));
};

const prefersReducedMotion = (): boolean =>
  typeof globalThis.matchMedia === "function" &&
  globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;

const triggerHapticTick = () => {
  if (
    typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
  ) {
    navigator.vibrate(10);
  }
};

const findTouch = (
  touches: TouchList,
  identifier: number,
): Touch | null =>
  Array.from(touches).find((t) => t.identifier === identifier) ?? null;

const resetVisualsImmediately = ({
  row,
  content,
  badge,
}: MessageSwipeElements) => {
  if (row) row.dataset.swipeReplyState = "idle";
  if (content) {
    content.style.transition = "";
    content.style.transform = "";
  }
  if (badge) {
    badge.dataset.armed = "false";
    badge.style.transition = "";
    badge.style.opacity = "0";
    badge.style.transform = "translate3d(12px, -50%, 0) scale(0.6)";
  }
};

const applyDragFrame = (
  { row, content, badge }: MessageSwipeElements,
  offset: number,
  armed: boolean,
) => {
  if (row) row.dataset.swipeReplyState = "dragging";
  if (content) {
    content.style.transition = "none";
    content.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
  }
  if (badge) {
    const { opacity, scale, shiftX } = computeReplyBadgeMetrics(offset, armed);
    badge.dataset.armed = armed ? "true" : "false";
    badge.style.transition = "none";
    badge.style.opacity = opacity.toFixed(3);
    badge.style.transform = `translate3d(${
      shiftX.toFixed(1)
    }px, -50%, 0) scale(${scale.toFixed(3)})`;
  }
};

type ActiveDrag = {
  touchId: number;
  startX: number;
  startY: number;
  originX: number;
  axis: MessageSwipeAxis;
  offset: number;
  armed: boolean;
  samples: MessageSwipeSample[];
};

type SettleTimer = ReturnType<typeof setTimeout>;

export const createMessageSwipeReplyController = ({
  getElements,
  canSwipe,
  onLockHorizontal,
  onCommitReply,
}: {
  getElements: () => MessageSwipeElements;
  canSwipe: () => boolean;
  onLockHorizontal: () => void;
  onCommitReply: () => void;
}) => {
  const state: {
    drag: ActiveDrag | null;
    settleTimer: SettleTimer | null;
    suppressClickUntil: number;
  } = {
    drag: null,
    settleTimer: null,
    suppressClickUntil: 0,
  };

  const clearSettleTimer = () => {
    if (state.settleTimer !== null) {
      clearTimeout(state.settleTimer);
      state.settleTimer = null;
    }
  };

  const springBack = () => {
    clearSettleTimer();
    const els = getElements();
    if (prefersReducedMotion()) {
      resetVisualsImmediately(els);
      return;
    }
    if (els.row) els.row.dataset.swipeReplyState = "settling";
    if (els.content) {
      els.content.style.transition =
        `transform ${messageSwipeSpringBackMs}ms ${springEasing}`;
      els.content.style.transform = "translate3d(0, 0, 0)";
    }
    if (els.badge) {
      els.badge.dataset.armed = "false";
      els.badge.style.transition =
        `opacity ${messageSwipeSpringBackMs}ms ease-out, transform ${messageSwipeSpringBackMs}ms ${springEasing}`;
      els.badge.style.opacity = "0";
      els.badge.style.transform = "translate3d(12px, -50%, 0) scale(0.6)";
    }
    state.settleTimer = setTimeout(() => {
      state.settleTimer = null;
      resetVisualsImmediately(getElements());
    }, messageSwipeSpringBackMs + 30);
  };

  const onTouchStart = (e: TouchEvent) => {
    if (
      !canSwipe() ||
      e.defaultPrevented ||
      e.touches.length !== 1 ||
      shouldIgnoreMessageSwipePath(extractPathNodes(e))
    ) {
      return;
    }
    const touch = e.touches[0];
    state.drag = {
      touchId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      originX: touch.clientX,
      axis: null,
      offset: 0,
      armed: false,
      samples: [{ x: touch.clientX, t: performance.now() }],
    };
  };

  const onTouchMove = (e: TouchEvent) => {
    const drag = state.drag;
    if (!drag) return;
    if (!canSwipe()) {
      state.drag = null;
      if (drag.axis === "x") springBack();
      return;
    }
    const touch = findTouch(e.touches, drag.touchId);
    if (!touch) return;
    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    if (drag.axis === null) {
      const locked = resolveMessageSwipeAxis(dx, dy);
      if (locked === null) return;
      drag.axis = locked;
      if (locked === "x") {
        clearSettleTimer();
        drag.originX = drag.startX - messageSwipeLockSlop;
        onLockHorizontal();
      }
    }
    if (drag.axis !== "x") return;
    if (e.cancelable) e.preventDefault();

    const now = performance.now();
    drag.samples = [
      ...drag.samples.filter((s) => now - s.t <= velocityWindowMs * 2),
      { x: touch.clientX, t: now },
    ];
    const nextOffset = computeMessageSwipeOffset(touch.clientX - drag.originX);
    const nextArmed = computeMessageSwipeArmed(nextOffset, drag.armed);
    if (nextArmed && !drag.armed) triggerHapticTick();
    drag.offset = nextOffset;
    drag.armed = nextArmed;
    applyDragFrame(getElements(), nextOffset, nextArmed);
  };

  const onTouchEnd = () => {
    const drag = state.drag;
    state.drag = null;
    if (!drag || drag.axis !== "x") return;
    state.suppressClickUntil = performance.now() + clickSuppressMs;
    const velocityX = computeMessageSwipeVelocity(drag.samples);
    const commit = shouldCommitMessageSwipe({
      offset: drag.offset,
      armed: drag.armed,
      velocityX,
    });
    springBack();
    if (commit) onCommitReply();
  };

  const onTouchCancel = () => {
    const drag = state.drag;
    state.drag = null;
    if (!drag || drag.axis !== "x") return;
    springBack();
  };

  const onClickCapture = (e: Event) => {
    if (performance.now() < state.suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const reset = () => {
    clearSettleTimer();
    state.drag = null;
    resetVisualsImmediately(getElements());
  };

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    onClickCapture,
    reset,
  };
};
