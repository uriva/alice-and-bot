import { computeVelocity, type SwipeSample } from "./swipe.ts";

export const swipeBackLockSlop = 10;
export const swipeBackHorizontalBias = 1.25;
export const swipeBackCommitRatio = 0.32;
export const swipeBackFlickMinDistance = 36;
export const swipeBackFlickMinVelocity = 0.45;
export const swipeBackCancelReverseVelocity = -0.35;
export const swipeBackParallaxRatio = 0.24;
export const swipeBackMaxScrimLight = 0.14;
export const swipeBackMaxScrimDark = 0.34;
export const swipeBackTransitionMs = 240;
export const swipeBackMinFinishMs = 130;

const velocityWindowMs = 80;
const transitionEasing = "cubic-bezier(0.22, 1, 0.36, 1)";

export type SwipeBackAxis = "x" | "y" | null;

export const resolveSwipeBackAxis = (dx: number, dy: number): SwipeBackAxis => {
  if (Math.hypot(dx, dy) < swipeBackLockSlop) return null;
  return dx > 0 && dx > Math.abs(dy) * swipeBackHorizontalBias ? "x" : "y";
};

export const computeSwipeBackProgress = (
  offsetX: number,
  viewportWidth: number,
): number =>
  viewportWidth <= 0 ? 0 : Math.min(1, Math.max(0, offsetX / viewportWidth));

export const computeSwipeBackMetrics = (
  offsetX: number,
  viewportWidth: number,
  isDark: boolean,
) => {
  const safeWidth = Math.max(1, viewportWidth);
  const clampedX = Math.max(0, Math.min(safeWidth, offsetX));
  const progress = computeSwipeBackProgress(clampedX, safeWidth);
  const maxScrim = isDark ? swipeBackMaxScrimDark : swipeBackMaxScrimLight;
  return {
    clampedX,
    progress,
    listTranslateX: -safeWidth * swipeBackParallaxRatio * (1 - progress),
    scrimOpacity: maxScrim * (1 - progress),
  };
};

export const shouldCommitSwipeBack = ({
  offsetX,
  viewportWidth,
  velocityX,
}: {
  offsetX: number;
  viewportWidth: number;
  velocityX: number;
}): boolean => {
  if (velocityX <= swipeBackCancelReverseVelocity) return false;
  if (offsetX >= viewportWidth * swipeBackCommitRatio) return true;
  return (
    offsetX >= swipeBackFlickMinDistance &&
    velocityX >= swipeBackFlickMinVelocity
  );
};

export const computeSwipeBackFinishDurationMs = (
  remainingRatio: number,
): number => {
  const clamped = Math.min(1, Math.max(0, remainingRatio));
  return Math.round(
    swipeBackMinFinishMs +
      (swipeBackTransitionMs - swipeBackMinFinishMs) * clamped,
  );
};

export type SwipeBackPathNode = {
  tagName?: string;
  isContentEditable?: boolean;
  role?: string | null;
  testId?: string;
  scrollWidth: number;
  clientWidth: number;
  scrollLeft: number;
};

const ignoredTestIds = new Set([
  "mobile-context-menu",
  "reaction-picker-sheet",
  "reaction-picker-backdrop",
  "send-button",
]);

export const shouldIgnoreSwipeBackPath = (
  nodes: readonly SwipeBackPathNode[],
): boolean =>
  nodes.some(
    (node) =>
      node.tagName === "INPUT" ||
      node.tagName === "TEXTAREA" ||
      node.tagName === "SELECT" ||
      Boolean(node.isContentEditable) ||
      node.role === "dialog" ||
      (node.testId !== undefined && ignoredTestIds.has(node.testId)) ||
      (node.scrollWidth > node.clientWidth + 2 && node.scrollLeft > 0),
  );

const extractPathNodes = (event: TouchEvent): SwipeBackPathNode[] => {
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

const findTouch = (
  touches: TouchList,
  identifier: number,
): Touch | null =>
  Array.from(touches).find((t) => t.identifier === identifier) ?? null;

export type MobileSwipeBackElements = {
  listPanel: HTMLElement | null;
  scrim: HTMLElement | null;
  chatPanel: HTMLElement | null;
};

type ActiveDrag = {
  touchId: number;
  startX: number;
  startY: number;
  originX: number;
  viewportWidth: number;
  axis: SwipeBackAxis;
  offsetX: number;
  samples: SwipeSample[];
};

type TransitionTimer = ReturnType<typeof setTimeout>;

const applyRestingClosed = ({
  listPanel,
  scrim,
  chatPanel,
}: MobileSwipeBackElements) => {
  if (listPanel) {
    listPanel.style.transition = "";
    listPanel.style.transform = "";
    listPanel.style.visibility = "";
    listPanel.style.pointerEvents = "";
  }
  if (scrim) {
    scrim.style.transition = "";
    scrim.style.opacity = "0";
  }
  if (chatPanel) {
    chatPanel.dataset.swipeBackState = "idle";
    chatPanel.style.transition = "";
    chatPanel.style.transform = "";
    chatPanel.style.pointerEvents = "";
  }
};

const applyRestingOpen = ({
  listPanel,
  scrim,
  chatPanel,
}: MobileSwipeBackElements) => {
  if (listPanel) {
    listPanel.style.transition = "";
    listPanel.style.transform = "";
    listPanel.style.visibility = "";
    listPanel.style.pointerEvents = "";
  }
  if (scrim) {
    scrim.style.transition = "";
    scrim.style.opacity = "0";
  }
  if (chatPanel) {
    chatPanel.dataset.swipeBackState = "idle";
    chatPanel.style.transition = "";
    chatPanel.style.transform = "";
    chatPanel.style.pointerEvents = "";
  }
};

const applyDragFrame = (
  els: MobileSwipeBackElements,
  offsetX: number,
  viewportWidth: number,
  isDark: boolean,
) => {
  const { clampedX, listTranslateX, scrimOpacity } = computeSwipeBackMetrics(
    offsetX,
    viewportWidth,
    isDark,
  );
  if (els.listPanel) {
    els.listPanel.style.visibility = "visible";
    els.listPanel.style.transition = "none";
    els.listPanel.style.transform = `translate3d(${
      listTranslateX.toFixed(1)
    }px, 0, 0)`;
  }
  if (els.scrim) {
    els.scrim.style.transition = "none";
    els.scrim.style.opacity = scrimOpacity.toFixed(3);
  }
  if (els.chatPanel) {
    els.chatPanel.dataset.swipeBackState = "dragging";
    els.chatPanel.style.transition = "none";
    els.chatPanel.style.transform = `translate3d(${
      clampedX.toFixed(1)
    }px, 0, 0)`;
  }
};

export const createMobileSwipeBackController = ({
  getElements,
  isDark,
  canSwipeBack,
  onStartClosing,
  onFinishClosing,
}: {
  getElements: () => MobileSwipeBackElements;
  isDark: () => boolean;
  canSwipeBack: () => boolean;
  onStartClosing: () => void;
  onFinishClosing: () => void;
}) => {
  const state: {
    drag: ActiveDrag | null;
    closing: boolean;
    timer: TransitionTimer | null;
    cleanupTransition: (() => void) | null;
    rafId: number | null;
  } = {
    drag: null,
    closing: false,
    timer: null,
    cleanupTransition: null,
    rafId: null,
  };

  const clearScheduled = () => {
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    if (state.timer !== null) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    if (state.cleanupTransition) {
      const fn = state.cleanupTransition;
      state.cleanupTransition = null;
      fn();
    }
  };

  const runPanelTransition = ({
    durationMs,
    chatTransform,
    listTransform,
    scrimOpacity,
    onDone,
  }: {
    durationMs: number;
    chatTransform: string;
    listTransform: string;
    scrimOpacity: number;
    onDone: () => void;
  }) => {
    clearScheduled();
    const els = getElements();
    const chatPanel = els.chatPanel;
    if (!chatPanel || prefersReducedMotion() || durationMs <= 0) {
      onDone();
      return;
    }
    const transformTransition = `transform ${durationMs}ms ${transitionEasing}`;
    const opacityTransition = `opacity ${durationMs}ms ease-out`;
    if (els.listPanel) {
      els.listPanel.style.visibility = "visible";
      els.listPanel.style.transition = transformTransition;
      els.listPanel.style.transform = listTransform;
    }
    if (els.scrim) {
      els.scrim.style.transition = opacityTransition;
      els.scrim.style.opacity = scrimOpacity.toFixed(3);
    }
    chatPanel.dataset.swipeBackState = "animating";
    chatPanel.style.transition = transformTransition;
    chatPanel.style.transform = chatTransform;

    const finished = { done: false };
    const finish = () => {
      if (finished.done) return;
      finished.done = true;
      clearScheduled();
      onDone();
    };
    const onEnd = (e: TransitionEvent) => {
      if (e.target === chatPanel && e.propertyName === "transform") {
        finish();
      }
    };
    chatPanel.addEventListener("transitionend", onEnd);
    state.cleanupTransition = () => {
      chatPanel.removeEventListener("transitionend", onEnd);
    };
    state.timer = setTimeout(finish, durationMs + 70);
  };

  const commitCloseFrom = (offsetX: number, viewportWidth: number) => {
    const els = getElements();
    if (els.chatPanel) els.chatPanel.style.pointerEvents = "none";
    if (els.listPanel) {
      els.listPanel.inert = false;
      els.listPanel.style.pointerEvents = "auto";
    }
    state.closing = true;
    onStartClosing();
    const remainingRatio = 1 - computeSwipeBackProgress(offsetX, viewportWidth);
    const durationMs = computeSwipeBackFinishDurationMs(remainingRatio);
    runPanelTransition({
      durationMs,
      chatTransform: "translate3d(100%, 0, 0)",
      listTransform: "translate3d(0, 0, 0)",
      scrimOpacity: 0,
      onDone: () => {
        state.closing = false;
        applyRestingClosed(getElements());
        onFinishClosing();
      },
    });
  };

  const springBackToOpen = (offsetX: number, viewportWidth: number) => {
    const progress = computeSwipeBackProgress(offsetX, viewportWidth);
    const durationMs = computeSwipeBackFinishDurationMs(progress);
    const maxScrim = isDark() ? swipeBackMaxScrimDark : swipeBackMaxScrimLight;
    runPanelTransition({
      durationMs,
      chatTransform: "translate3d(0, 0, 0)",
      listTransform: `translate3d(-${
        Math.round(swipeBackParallaxRatio * 100)
      }%, 0, 0)`,
      scrimOpacity: maxScrim,
      onDone: () => {
        applyRestingOpen(getElements());
      },
    });
  };

  const onTouchStart = (e: TouchEvent) => {
    if (
      state.closing ||
      !canSwipeBack() ||
      e.defaultPrevented ||
      e.touches.length !== 1 ||
      shouldIgnoreSwipeBackPath(extractPathNodes(e))
    ) {
      return;
    }
    const els = getElements();
    if (!els.chatPanel) return;
    const touch = e.touches[0];
    const viewportWidth = els.chatPanel.getBoundingClientRect().width ||
      globalThis.innerWidth || 390;
    state.drag = {
      touchId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      originX: touch.clientX,
      viewportWidth,
      axis: null,
      offsetX: 0,
      samples: [{ x: touch.clientX, t: performance.now() }],
    };
  };

  const onTouchMove = (e: TouchEvent) => {
    const drag = state.drag;
    if (!drag || state.closing) return;
    const touch = findTouch(e.touches, drag.touchId);
    if (!touch) return;
    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    if (drag.axis === null) {
      const locked = resolveSwipeBackAxis(dx, dy);
      if (locked === null) return;
      drag.axis = locked;
      if (locked === "x") {
        clearScheduled();
        drag.originX = drag.startX + swipeBackLockSlop;
      }
    }
    if (drag.axis !== "x") return;
    if (e.cancelable) e.preventDefault();

    const now = performance.now();
    drag.samples = [
      ...drag.samples.filter((s) => now - s.t <= velocityWindowMs * 2),
      { x: touch.clientX, t: now },
    ];
    drag.offsetX = Math.max(0, touch.clientX - drag.originX);
    applyDragFrame(getElements(), drag.offsetX, drag.viewportWidth, isDark());
  };

  const onTouchEnd = () => {
    const drag = state.drag;
    state.drag = null;
    if (!drag || drag.axis !== "x" || state.closing) return;
    const velocityX = computeVelocity(drag.samples);
    if (
      shouldCommitSwipeBack({
        offsetX: drag.offsetX,
        viewportWidth: drag.viewportWidth,
        velocityX,
      })
    ) {
      commitCloseFrom(drag.offsetX, drag.viewportWidth);
      return;
    }
    springBackToOpen(drag.offsetX, drag.viewportWidth);
  };

  const onTouchCancel = () => {
    const drag = state.drag;
    state.drag = null;
    if (!drag || drag.axis !== "x" || state.closing) return;
    springBackToOpen(drag.offsetX, drag.viewportWidth);
  };

  const animateOpen = () => {
    clearScheduled();
    state.drag = null;
    state.closing = false;
    const els = getElements();
    if (!els.chatPanel) return;
    if (prefersReducedMotion()) {
      applyRestingOpen(els);
      return;
    }
    const maxScrim = isDark() ? swipeBackMaxScrimDark : swipeBackMaxScrimLight;
    if (els.listPanel) {
      els.listPanel.style.visibility = "visible";
      els.listPanel.style.transition = "none";
      els.listPanel.style.transform = "translate3d(0, 0, 0)";
    }
    if (els.scrim) {
      els.scrim.style.transition = "none";
      els.scrim.style.opacity = "0";
    }
    els.chatPanel.dataset.swipeBackState = "animating";
    els.chatPanel.style.transition = "none";
    els.chatPanel.style.transform = "translate3d(100%, 0, 0)";
    els.chatPanel.getBoundingClientRect();
    state.rafId = requestAnimationFrame(() => {
      state.rafId = null;
      runPanelTransition({
        durationMs: swipeBackTransitionMs,
        chatTransform: "translate3d(0, 0, 0)",
        listTransform: `translate3d(-${
          Math.round(swipeBackParallaxRatio * 100)
        }%, 0, 0)`,
        scrimOpacity: maxScrim,
        onDone: () => {
          applyRestingOpen(getElements());
        },
      });
    });
  };

  const animateClose = () => {
    const els = getElements();
    if (!els.chatPanel || prefersReducedMotion()) {
      clearScheduled();
      state.drag = null;
      state.closing = false;
      onStartClosing();
      applyRestingClosed(els);
      onFinishClosing();
      return;
    }
    const width = els.chatPanel.getBoundingClientRect().width ||
      globalThis.innerWidth || 390;
    const maxScrim = isDark() ? swipeBackMaxScrimDark : swipeBackMaxScrimLight;
    if (els.listPanel) {
      els.listPanel.style.visibility = "visible";
      els.listPanel.style.transition = "none";
      els.listPanel.style.transform = `translate3d(-${
        Math.round(swipeBackParallaxRatio * 100)
      }%, 0, 0)`;
    }
    if (els.scrim) {
      els.scrim.style.transition = "none";
      els.scrim.style.opacity = maxScrim.toFixed(3);
    }
    els.chatPanel.style.transition = "none";
    els.chatPanel.style.transform = "translate3d(0, 0, 0)";
    els.chatPanel.getBoundingClientRect();
    commitCloseFrom(0, width);
  };

  const cancelTransitions = () => {
    clearScheduled();
    state.drag = null;
    state.closing = false;
  };

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    animateOpen,
    animateClose,
    cancelTransitions,
    isClosing: () => state.closing,
    settleOpen: () => applyRestingOpen(getElements()),
    settleClosed: () => applyRestingClosed(getElements()),
    reset: () => {
      clearScheduled();
      state.drag = null;
      state.closing = false;
      applyRestingClosed(getElements());
    },
  };
};
