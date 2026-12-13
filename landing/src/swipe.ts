export const swipeLockSlop = 8;
export const swipeCommitThreshold = 76;
export const swipeCancelHysteresis = 64;
export const swipeMaxOvershoot = 48;
export const swipeBlockedMaxTravel = 16;
export const swipeFlickMinDistance = 42;
export const swipeFlickMinVelocity = 0.45;
export const swipeLongPressMs = 450;

const velocityWindowMs = 80;
const axisHorizontalBias = 1.15;
const springBackMs = 300;
const archiveExitMs = 220;

export type SwipeAxis = "x" | "y" | null;
export type SwipeDirection = "left" | "right";
export type SwipeSample = { x: number; t: number };

export const resolveAxisLock = (dx: number, dy: number): SwipeAxis => {
  if (Math.hypot(dx, dy) < swipeLockSlop) return null;
  return Math.abs(dx) > Math.abs(dy) * axisHorizontalBias ? "x" : "y";
};

export const rubberBand = (excess: number, limit: number): number =>
  excess <= 0 ? 0 : (excess * limit) / (excess + limit * 1.6);

export const computeSwipeOffset = (
  rawDx: number,
  allowRight: boolean,
): number => {
  if (rawDx === 0) return 0;
  if (rawDx > 0 && !allowRight) {
    return rubberBand(rawDx, swipeBlockedMaxTravel);
  }
  const abs = Math.abs(rawDx);
  if (abs <= swipeCommitThreshold) return rawDx;
  return Math.sign(rawDx) * (
    swipeCommitThreshold +
    rubberBand(abs - swipeCommitThreshold, swipeMaxOvershoot)
  );
};

export const computeArmedState = (
  offset: number,
  wasArmed: boolean,
  allowRight: boolean,
): boolean => {
  if (offset === 0 || (offset > 0 && !allowRight)) return false;
  const abs = Math.abs(offset);
  return wasArmed ? abs >= swipeCancelHysteresis : abs >= swipeCommitThreshold;
};

export const computeRevealMetrics = (offset: number, armed: boolean) => {
  const abs = Math.abs(offset);
  const progress = Math.min(1, abs / swipeCommitThreshold);
  const badgeOpacity = Math.min(1, abs / 30);
  const badgeScale = armed ? 1.12 : 0.76 + 0.24 * progress;
  const badgeShift = Math.sign(offset) *
    Math.max(0, (abs - swipeCommitThreshold) * 0.35);
  return { progress, badgeOpacity, badgeScale, badgeShift };
};

export const computeVelocity = (
  samples: ReadonlyArray<SwipeSample>,
): number => {
  if (samples.length < 2) return 0;
  const latest = samples[samples.length - 1];
  const cutoff = latest.t - velocityWindowMs;
  const anchor = samples.find((s) => s.t >= cutoff) ?? samples[0];
  const dt = latest.t - anchor.t;
  return dt > 0 ? (latest.x - anchor.x) / dt : 0;
};

export const resolveSwipeOutcome = ({
  offset,
  armed,
  velocity,
  allowRight,
}: {
  offset: number;
  armed: boolean;
  velocity: number;
  allowRight: boolean;
}): SwipeDirection | null => {
  if (offset > 0 && !allowRight) return null;
  if (armed) return offset > 0 ? "right" : "left";
  if (
    allowRight &&
    offset >= swipeFlickMinDistance &&
    velocity >= swipeFlickMinVelocity
  ) {
    return "right";
  }
  if (
    offset <= -swipeFlickMinDistance &&
    velocity <= -swipeFlickMinVelocity
  ) {
    return "left";
  }
  return null;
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

type RowElements = {
  wrapper: HTMLElement;
  listItem: HTMLElement | null;
  card: HTMLElement;
  rightTray: HTMLElement | null;
  leftTray: HTMLElement | null;
};

const queryRowElements = (wrapper: EventTarget | null): RowElements | null => {
  if (!(wrapper instanceof HTMLElement)) return null;
  const card = wrapper.querySelector<HTMLElement>("[data-swipe-card]");
  if (!card) return null;
  const listItem = wrapper.closest("li");
  return {
    wrapper,
    listItem: listItem instanceof HTMLElement ? listItem : null,
    card,
    rightTray: wrapper.querySelector<HTMLElement>("[data-swipe-tray='right']"),
    leftTray: wrapper.querySelector<HTMLElement>("[data-swipe-tray='left']"),
  };
};

const clearTrayVisuals = (tray: HTMLElement | null) => {
  if (!tray) return;
  tray.dataset.active = "false";
  tray.dataset.armed = "false";
  tray.style.opacity = "0";
  const badge = tray.querySelector<HTMLElement>("[data-swipe-badge]");
  if (badge) {
    badge.style.opacity = "0";
    badge.style.transform = "translate3d(0, 0, 0) scale(0.76)";
  }
};

const applyTrayVisuals = (
  tray: HTMLElement | null,
  offset: number,
  armed: boolean,
) => {
  if (!tray) return;
  const { badgeOpacity, badgeScale, badgeShift } = computeRevealMetrics(
    offset,
    armed,
  );
  tray.dataset.active = "true";
  tray.dataset.armed = armed ? "true" : "false";
  tray.style.opacity = "1";
  const badge = tray.querySelector<HTMLElement>("[data-swipe-badge]");
  if (badge) {
    badge.style.opacity = String(badgeOpacity);
    badge.style.transform = `translate3d(${
      badgeShift.toFixed(1)
    }px, 0, 0) scale(${badgeScale.toFixed(3)})`;
  }
};

const resetCardImmediately = (els: RowElements) => {
  els.card.dataset.swipeState = "idle";
  els.card.style.transition = "";
  els.card.style.transform = "";
  clearTrayVisuals(els.rightTray);
  clearTrayVisuals(els.leftTray);
};

type TimerHandle = ReturnType<typeof setTimeout>;

const springBackRow = (
  els: RowElements,
  timers: Map<HTMLElement, TimerHandle>,
) => {
  const existing = timers.get(els.card);
  if (existing !== undefined) clearTimeout(existing);

  if (prefersReducedMotion()) {
    resetCardImmediately(els);
    return;
  }

  els.card.dataset.swipeState = "settling";
  els.card.style.transition =
    `transform ${springBackMs}ms cubic-bezier(0.22, 1.12, 0.36, 1), box-shadow 220ms ease`;
  els.card.style.transform = "translate3d(0, 0, 0)";
  if (els.rightTray) {
    els.rightTray.dataset.armed = "false";
    els.rightTray.style.opacity = "0";
  }
  if (els.leftTray) {
    els.leftTray.dataset.armed = "false";
    els.leftTray.style.opacity = "0";
  }

  const cleanup = () => {
    const id = timers.get(els.card);
    if (id !== undefined) {
      clearTimeout(id);
      timers.delete(els.card);
    }
    els.card.removeEventListener("transitionend", onEnd);
    if (els.card.dataset.swipeState === "settling") {
      resetCardImmediately(els);
    }
  };
  const onEnd = (e: TransitionEvent) => {
    if (e.target === els.card && e.propertyName === "transform") cleanup();
  };
  els.card.addEventListener("transitionend", onEnd);
  timers.set(els.card, setTimeout(cleanup, springBackMs + 60));
};

const animateFlipRow = (listItem: HTMLElement | null, prevTop: number) => {
  if (!listItem || prefersReducedMotion()) return;
  requestAnimationFrame(() => {
    const nextTop = listItem.getBoundingClientRect().top;
    const deltaY = prevTop - nextTop;
    if (Math.abs(deltaY) < 1) return;
    listItem.style.transition = "none";
    listItem.style.transform = `translate3d(0, ${deltaY}px, 0)`;
    listItem.getBoundingClientRect();
    listItem.style.transition =
      "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)";
    listItem.style.transform = "translate3d(0, 0, 0)";
    const clearFlip = () => {
      listItem.style.transition = "";
      listItem.style.transform = "";
      listItem.removeEventListener("transitionend", clearFlip);
    };
    listItem.addEventListener("transitionend", clearFlip);
    setTimeout(clearFlip, 340);
  });
};

const animateArchiveExit = (
  els: RowElements,
  onCommit: () => void,
) => {
  if (prefersReducedMotion()) {
    resetCardImmediately(els);
    onCommit();
    return;
  }

  els.card.dataset.swipeState = "exiting";
  els.card.style.transition =
    `transform ${archiveExitMs}ms cubic-bezier(0.32, 0, 0.2, 1), opacity ${archiveExitMs}ms ease-out`;
  els.card.style.transform = "translate3d(-105%, 0, 0)";
  els.card.style.opacity = "0.9";

  const li = els.listItem;
  if (li) {
    const height = li.getBoundingClientRect().height;
    li.style.height = `${height}px`;
    li.style.overflow = "hidden";
    li.getBoundingClientRect();
    li.style.transition =
      `height ${archiveExitMs}ms cubic-bezier(0.32, 0, 0.2, 1), padding ${archiveExitMs}ms cubic-bezier(0.32, 0, 0.2, 1), opacity 180ms ease-out 40ms`;
    li.style.height = "0px";
    li.style.paddingTop = "0px";
    li.style.paddingBottom = "0px";
    li.style.opacity = "0";
  }

  setTimeout(() => {
    if (li) {
      li.style.transition = "";
      li.style.height = "";
      li.style.paddingTop = "";
      li.style.paddingBottom = "";
      li.style.opacity = "";
      li.style.overflow = "";
    }
    els.card.style.opacity = "";
    resetCardImmediately(els);
    onCommit();
  }, archiveExitMs + 20);
};

export type SwipeCallbacks = {
  canPin: (convId: string) => boolean;
  onPinToggle: (convId: string) => void;
  onArchiveToggle: (convId: string) => void;
  isSelectionMode?: () => boolean;
  onLongPress?: (convId: string) => void;
};

type ActiveGesture = {
  convId: string;
  touchId: number;
  startX: number;
  startY: number;
  originX: number;
  axis: SwipeAxis;
  offset: number;
  armed: boolean;
  samples: SwipeSample[];
  els: RowElements;
};

const clearBrowserSelection = () => {
  globalThis.getSelection?.()?.removeAllRanges();
};

export const createRowSwipeController = (callbacks: SwipeCallbacks) => {
  let active: ActiveGesture | null = null;
  let suppressClickUntil = 0;
  let longPressTimer: TimerHandle | null = null;
  const exitingIds = new Set<string>();
  const settleTimers = new Map<HTMLElement, TimerHandle>();

  const clearLongPressTimer = () => {
    if (longPressTimer === null) return;
    clearTimeout(longPressTimer);
    longPressTimer = null;
  };

  const cancelActive = () => {
    clearLongPressTimer();
    if (!active) return;
    const { els, axis } = active;
    active = null;
    if (axis === "x") {
      suppressClickUntil = Date.now() + 250;
      springBackRow(els, settleTimers);
    }
  };

  const onTouchStart = (e: TouchEvent, convId: string) => {
    clearLongPressTimer();
    if (
      e.touches.length !== 1 ||
      exitingIds.has(convId) ||
      callbacks.isSelectionMode?.()
    ) return;
    const els = queryRowElements(e.currentTarget);
    if (!els) return;

    const existingTimer = settleTimers.get(els.card);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
      settleTimers.delete(els.card);
    }

    const touch = e.touches[0];
    const now = performance.now();
    active = {
      convId,
      touchId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      originX: touch.clientX,
      axis: null,
      offset: 0,
      armed: false,
      samples: [{ x: touch.clientX, t: now }],
      els,
    };

    if (callbacks.onLongPress) {
      longPressTimer = setTimeout(() => {
        longPressTimer = null;
        if (!active || active.convId !== convId || active.axis !== null) return;
        active = null;
        suppressClickUntil = Date.now() + 450;
        clearBrowserSelection();
        triggerHapticTick();
        callbacks.onLongPress?.(convId);
      }, swipeLongPressMs);
    }
  };

  const onTouchMove = (e: TouchEvent, convId: string) => {
    if (!active || active.convId !== convId) return;
    const touch = findTouch(e.touches, active.touchId);
    if (!touch) return;

    const dx = touch.clientX - active.startX;
    const dy = touch.clientY - active.startY;

    if (active.axis === null) {
      const locked = resolveAxisLock(dx, dy);
      if (locked === null) return;
      clearLongPressTimer();
      active.axis = locked;
      if (locked === "x") {
        active.originX = active.startX + Math.sign(dx) * swipeLockSlop;
        active.els.card.dataset.swipeState = "dragging";
        active.els.card.style.transition = "none";
      }
    }

    if (active.axis !== "x") return;
    if (e.cancelable) e.preventDefault();

    const now = performance.now();
    active.samples = [
      ...active.samples.filter((s) => now - s.t <= velocityWindowMs * 2),
      { x: touch.clientX, t: now },
    ];

    const allowRight = callbacks.canPin(convId);
    const rawDx = touch.clientX - active.originX;
    const offset = computeSwipeOffset(rawDx, allowRight);
    const armed = computeArmedState(offset, active.armed, allowRight);

    if (armed && !active.armed) triggerHapticTick();

    active.offset = offset;
    active.armed = armed;

    active.els.card.style.transform = `translate3d(${
      offset.toFixed(1)
    }px, 0, 0)`;

    if (offset > 0 && allowRight) {
      applyTrayVisuals(active.els.rightTray, offset, armed);
      clearTrayVisuals(active.els.leftTray);
    } else if (offset < 0) {
      applyTrayVisuals(active.els.leftTray, offset, armed);
      clearTrayVisuals(active.els.rightTray);
    } else {
      clearTrayVisuals(active.els.rightTray);
      clearTrayVisuals(active.els.leftTray);
    }
  };

  const onTouchEnd = (_e: TouchEvent, convId: string) => {
    clearLongPressTimer();
    if (!active || active.convId !== convId) return;
    const gesture = active;
    active = null;

    if (gesture.axis !== "x") return;

    suppressClickUntil = Date.now() + 250;
    const allowRight = callbacks.canPin(convId);
    const velocity = computeVelocity(gesture.samples);
    const outcome = resolveSwipeOutcome({
      offset: gesture.offset,
      armed: gesture.armed,
      velocity,
      allowRight,
    });

    if (outcome === "right") {
      const prevTop = gesture.els.listItem?.getBoundingClientRect().top ?? 0;
      springBackRow(gesture.els, settleTimers);
      callbacks.onPinToggle(convId);
      animateFlipRow(gesture.els.listItem, prevTop);
      return;
    }

    if (outcome === "left") {
      exitingIds.add(convId);
      animateArchiveExit(gesture.els, () => {
        exitingIds.delete(convId);
        callbacks.onArchiveToggle(convId);
      });
      return;
    }

    springBackRow(gesture.els, settleTimers);
  };

  const onTouchCancel = (_e: TouchEvent, convId: string) => {
    if (!active || active.convId !== convId) return;
    cancelActive();
  };

  const shouldSuppressClick = () => Date.now() < suppressClickUntil;

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    shouldSuppressClick,
    reset: () => {
      cancelActive();
      exitingIds.clear();
    },
  };
};
