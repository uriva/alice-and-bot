export const overscrollLockSlop = 6;
export const overscrollVerticalBias = 1.2;
export const overscrollEdgeEpsilon = 1;
export const overscrollMaxTranslateY = 26;
export const overscrollMaxStretch = 0.06;
export const overscrollDamping = 180;
export const overscrollMinSpringMs = 200;
export const overscrollMaxSpringMs = 360;

const springEasing = "cubic-bezier(0.22, 1, 0.36, 1)";

export type OverscrollAxis = "x" | "y" | null;
export type OverscrollEdge = "top" | "bottom";

export type OverscrollMetrics = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
};

export type OverscrollPathNode = {
  tagName?: string;
  isContentEditable?: boolean;
  role?: string | null;
  testId?: string;
  isVerticallyScrollable?: boolean;
};

export type OverscrollStepResult = {
  pull: number;
  edge: OverscrollEdge | null;
};

const ignoredTestIds = new Set([
  "mobile-context-menu",
  "reaction-picker-sheet",
  "reaction-picker-backdrop",
  "mention-autocomplete",
]);

const ignoredRoles = new Set(["dialog", "menu", "listbox"]);

export const resolveOverscrollAxis = (
  dx: number,
  dy: number,
): OverscrollAxis => {
  if (Math.hypot(dx, dy) < overscrollLockSlop) return null;
  return Math.abs(dy) > Math.abs(dx) * overscrollVerticalBias ? "y" : "x";
};

export const readScrollBounds = ({
  scrollTop,
  scrollHeight,
  clientHeight,
}: OverscrollMetrics) => ({
  atTop: scrollTop <= overscrollEdgeEpsilon,
  atBottom: scrollTop + clientHeight >= scrollHeight - overscrollEdgeEpsilon,
});

export const rubberBandOverscroll = (
  absPull: number,
  max: number,
  damping = overscrollDamping,
): number => absPull <= 0 ? 0 : (absPull * max) / (absPull + damping);

export type OverscrollTransform = {
  edge: OverscrollEdge | null;
  translateY: number;
  scaleY: number;
  origin: string;
  transform: string;
};

const restingTransform: OverscrollTransform = {
  edge: null,
  translateY: 0,
  scaleY: 1,
  origin: "",
  transform: "",
};

export const computeOverscrollTransform = (
  rawPull: number,
): OverscrollTransform => {
  if (rawPull === 0) return restingTransform;
  const edge: OverscrollEdge = rawPull > 0 ? "top" : "bottom";
  const abs = Math.abs(rawPull);
  const translateY = Math.sign(rawPull) *
    rubberBandOverscroll(abs, overscrollMaxTranslateY);
  const scaleY = 1 + rubberBandOverscroll(abs, overscrollMaxStretch);
  return {
    edge,
    translateY,
    scaleY,
    origin: edge === "top" ? "center top" : "center bottom",
    transform: `translate3d(0, ${translateY.toFixed(2)}px, 0) scaleY(${
      scaleY.toFixed(4)
    })`,
  };
};

export const computeOverscrollSpringDurationMs = (rawPull: number): number => {
  const progress = Math.min(1, Math.abs(rawPull) / (overscrollDamping * 1.5));
  return Math.round(
    overscrollMinSpringMs +
      (overscrollMaxSpringMs - overscrollMinSpringMs) * progress,
  );
};

export const stepOverscrollPull = ({
  currentPull,
  edge,
  stepDy,
  atTop,
  atBottom,
}: {
  currentPull: number;
  edge: OverscrollEdge | null;
  stepDy: number;
  atTop: boolean;
  atBottom: boolean;
}): OverscrollStepResult => {
  if (stepDy === 0) return { pull: currentPull, edge };
  if (edge === null || currentPull === 0) {
    if (stepDy > 0 && atTop) return { pull: stepDy, edge: "top" };
    if (stepDy < 0 && atBottom) return { pull: stepDy, edge: "bottom" };
    return { pull: 0, edge: null };
  }
  const next = currentPull + stepDy;
  if (edge === "top") {
    if (next > 0) return { pull: next, edge: "top" };
    if (next < 0 && atBottom) return { pull: next, edge: "bottom" };
    return { pull: 0, edge: null };
  }
  if (next < 0) return { pull: next, edge: "bottom" };
  if (next > 0 && atTop) return { pull: next, edge: "top" };
  return { pull: 0, edge: null };
};

export const shouldIgnoreOverscrollPath = (
  nodes: readonly OverscrollPathNode[],
): boolean =>
  nodes.some(
    (node) =>
      node.tagName === "INPUT" ||
      node.tagName === "TEXTAREA" ||
      node.tagName === "SELECT" ||
      Boolean(node.isContentEditable) ||
      (node.role != null && ignoredRoles.has(node.role)) ||
      (node.testId !== undefined && ignoredTestIds.has(node.testId)) ||
      Boolean(node.isVerticallyScrollable),
  );

const extractPathNodes = (
  event: TouchEvent,
  scrollEl: HTMLElement,
): OverscrollPathNode[] => {
  const rawPath = typeof event.composedPath === "function"
    ? event.composedPath()
    : [];
  const stopIdx = rawPath.indexOf(scrollEl);
  const relevant = stopIdx >= 0 ? rawPath.slice(0, stopIdx) : rawPath;
  return relevant
    .filter((entry): entry is HTMLElement => entry instanceof HTMLElement)
    .map((el) => {
      const overflowY = typeof globalThis.getComputedStyle === "function"
        ? globalThis.getComputedStyle(el).overflowY
        : "";
      return {
        tagName: el.tagName,
        isContentEditable: el.isContentEditable,
        role: el.getAttribute("role"),
        testId: el.dataset.testid,
        isVerticallyScrollable:
          (overflowY === "auto" || overflowY === "scroll") &&
          el.scrollHeight > el.clientHeight + 2,
      };
    });
};

const prefersReducedMotion = (): boolean =>
  typeof globalThis.matchMedia === "function" &&
  globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;

const findTouch = (
  touches: TouchList,
  identifier: number,
): Touch | null =>
  Array.from(touches).find((t) => t.identifier === identifier) ?? null;

const resetElementVisuals = (el: HTMLElement | null) => {
  if (!el) return;
  el.dataset.overscrollState = "idle";
  delete el.dataset.overscrollEdge;
  el.style.transition = "";
  el.style.transform = "";
  el.style.transformOrigin = "";
  el.style.willChange = "";
};

const applyPullFrame = (el: HTMLElement, rawPull: number) => {
  const { edge, origin, transform } = computeOverscrollTransform(rawPull);
  if (!edge) {
    resetElementVisuals(el);
    return;
  }
  el.dataset.overscrollState = "pulling";
  el.dataset.overscrollEdge = edge;
  el.style.willChange = "transform";
  el.style.transition = "none";
  el.style.transformOrigin = origin;
  el.style.transform = transform;
};

type ActiveDrag = {
  touchId: number;
  startX: number;
  startY: number;
  lastY: number;
  axis: OverscrollAxis;
  pull: number;
  edge: OverscrollEdge | null;
};

type SettleTimer = ReturnType<typeof setTimeout>;

export const createOverscrollStretchController = ({
  getElement,
  canOverscroll = () => true,
}: {
  getElement: () => HTMLElement | null;
  canOverscroll?: () => boolean;
}) => {
  const state: {
    drag: ActiveDrag | null;
    settling: boolean;
    timer: SettleTimer | null;
    cleanupTransition: (() => void) | null;
  } = {
    drag: null,
    settling: false,
    timer: null,
    cleanupTransition: null,
  };

  const clearScheduled = () => {
    state.settling = false;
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

  const springBack = (rawPull: number) => {
    clearScheduled();
    const el = getElement();
    if (!el || rawPull === 0 || prefersReducedMotion()) {
      resetElementVisuals(el);
      return;
    }
    const durationMs = computeOverscrollSpringDurationMs(rawPull);
    state.settling = true;
    el.dataset.overscrollState = "settling";
    el.style.willChange = "transform";
    el.style.transition = `transform ${durationMs}ms ${springEasing}`;
    el.style.transform = "translate3d(0, 0, 0) scaleY(1)";

    const finished = { done: false };
    const finish = () => {
      if (finished.done) return;
      finished.done = true;
      clearScheduled();
      resetElementVisuals(getElement());
    };
    const onEnd = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === "transform") finish();
    };
    el.addEventListener("transitionend", onEnd);
    state.cleanupTransition = () => {
      el.removeEventListener("transitionend", onEnd);
    };
    state.timer = setTimeout(finish, durationMs + 60);
  };

  const onTouchStart = (e: TouchEvent) => {
    const el = getElement();
    if (state.settling) {
      clearScheduled();
      resetElementVisuals(el);
    }
    if (
      !el ||
      prefersReducedMotion() ||
      !canOverscroll() ||
      e.defaultPrevented ||
      e.touches.length !== 1 ||
      shouldIgnoreOverscrollPath(extractPathNodes(e, el))
    ) {
      state.drag = null;
      return;
    }
    const touch = e.touches[0];
    state.drag = {
      touchId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      lastY: touch.clientY,
      axis: null,
      pull: 0,
      edge: null,
    };
  };

  const onTouchMove = (e: TouchEvent) => {
    const drag = state.drag;
    if (!drag) return;
    const el = getElement();
    if (!el || !canOverscroll() || e.touches.length > 1) {
      state.drag = null;
      if (drag.pull !== 0) springBack(drag.pull);
      return;
    }
    if (e.defaultPrevented) {
      state.drag = null;
      if (drag.pull !== 0) springBack(drag.pull);
      return;
    }
    const touch = findTouch(e.touches, drag.touchId);
    if (!touch) return;

    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    const justLocked = drag.axis === null;
    if (justLocked) {
      const locked = resolveOverscrollAxis(dx, dy);
      if (locked === null) return;
      drag.axis = locked;
      if (locked !== "y") return;
    }
    if (drag.axis !== "y") return;

    const rawStep = justLocked
      ? dy - Math.sign(dy) * Math.min(Math.abs(dy), overscrollLockSlop)
      : touch.clientY - drag.lastY;
    drag.lastY = touch.clientY;

    const { atTop, atBottom } = readScrollBounds(el);
    const next = stepOverscrollPull({
      currentPull: drag.pull,
      edge: drag.edge,
      stepDy: rawStep,
      atTop,
      atBottom,
    });
    if (next.pull !== 0) {
      if (e.cancelable) e.preventDefault();
      drag.pull = next.pull;
      drag.edge = next.edge;
      applyPullFrame(el, next.pull);
      return;
    }
    if (drag.pull !== 0) {
      drag.pull = 0;
      drag.edge = null;
      resetElementVisuals(el);
    }
  };

  const finishDrag = () => {
    const drag = state.drag;
    state.drag = null;
    if (!drag || drag.pull === 0) return;
    springBack(drag.pull);
  };

  const reset = () => {
    clearScheduled();
    state.drag = null;
    resetElementVisuals(getElement());
  };

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd: finishDrag,
    onTouchCancel: finishDrag,
    reset,
  };
};
