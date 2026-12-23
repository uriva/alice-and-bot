export type HeroSceneId = "agents" | "encrypted" | "open";

type PixelDot = {
  baseX: number;
  baseY: number;
  size: number;
  tone: "dark" | "light" | "accent";
  drift: number;
  phase: number;
  dissolve: number;
};

const bayer4x4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const drawAgentSignalMask = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: HeroSceneId,
) => {
  ctx.clearRect(0, 0, width, height);

  const isMobile = width < 640;
  const cx = isMobile ? width * 0.68 : width * 0.69;
  const cy = isMobile ? height * 0.4 : height * 0.56;
  const scale = isMobile
    ? Math.min(width, height) * 0.0072
    : Math.min(width, height) * 0.0082;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Shoulders / chassis silhouette
  ctx.fillStyle = "#121824";
  ctx.beginPath();
  ctx.moveTo(-44, 64);
  ctx.quadraticCurveTo(-38, 20, -16, 13);
  ctx.lineTo(20, 13);
  ctx.quadraticCurveTo(44, 20, 52, 64);
  ctx.closePath();
  ctx.fill();

  // Collar / neck ring
  ctx.fillStyle = "#1e2a3b";
  ctx.beginPath();
  ctx.roundRect(-16, 2, 34, 15, 6);
  ctx.fill();

  // Bot head shell (rounded sculptural visor silhouette)
  ctx.fillStyle = "#223247";
  ctx.beginPath();
  ctx.roundRect(-24, -44, 50, 46, 18);
  ctx.fill();

  // Bright rim light along right edge of head
  const rimGrad = ctx.createLinearGradient(-12, -36, 28, -8);
  rimGrad.addColorStop(0, "rgba(255,255,255,0)");
  rimGrad.addColorStop(0.55, "rgba(255,255,255,0.45)");
  rimGrad.addColorStop(1, "rgba(255,255,255,0.96)");
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.roundRect(-16, -42, 41, 42, 16);
  ctx.fill();

  // Dark recessed visor plate
  ctx.fillStyle = "#0b111a";
  ctx.beginPath();
  ctx.roundRect(-17, -33, 36, 22, 9);
  ctx.fill();

  // Twin luminous optical eyes
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-5, -22, 4.4, 0, Math.PI * 2);
  ctx.arc(10, -22, 4.4, 0, Math.PI * 2);
  ctx.fill();

  // Antenna stem & glowing beacon
  ctx.fillStyle = "#101824";
  ctx.fillRect(-1, -59, 4, 16);
  ctx.fillStyle = "#d99564";
  ctx.beginPath();
  ctx.arc(1, -62, 5.2, 0, Math.PI * 2);
  ctx.fill();

  // Earpiece / tin-can relay acoustic cup on left
  ctx.fillStyle = "#d99564";
  ctx.beginPath();
  ctx.roundRect(-31, -29, 8, 16, 4);
  ctx.fill();

  // Scene-specific signal waves & cryptographic rings
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = scene === "encrypted" ? 2.4 : 1.8;
  const ringCount = scene === "encrypted" ? 3 : 2;
  Array.from({ length: ringCount }, (_, i) => {
    ctx.beginPath();
    ctx.arc(33, -20, 17 + i * 11, -0.75, 0.8);
    ctx.stroke();
  });

  if (scene === "open") {
    ctx.fillStyle = "#d99564";
    ctx.beginPath();
    ctx.arc(48, -36, 4.5, 0, Math.PI * 2);
    ctx.arc(54, -4, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
};

const sampleDitherDots = (
  width: number,
  height: number,
  scene: HeroSceneId,
): PixelDot[] => {
  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext("2d");
  if (!offCtx) return [];

  drawAgentSignalMask(offCtx, width, height, scene);
  const { data } = offCtx.getImageData(0, 0, width, height);

  const step = width < 520 ? 5 : 6;
  const dots: PixelDot[] = [];
  const rows = Math.ceil(height / step);
  const cols = Math.ceil(width / step);

  Array.from({ length: rows }, (_, row) => {
    const y = row * step;
    Array.from({ length: cols }, (_, col) => {
      const x = col * step;
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a < 24) return;

      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const bayer = bayer4x4[row & 3][col & 3] / 16;

      const normX = x / width;
      const dissolveStrength = Math.max(0, (0.5 - normX) / 0.25);
      const pseudoRand = Math.abs(Math.sin(x * 12.9898 + y * 78.233)) % 1;

      if (dissolveStrength > 0 && pseudoRand < dissolveStrength * 0.68) {
        return;
      }

      const isAccent = r > 180 && g > 110 && g < 180 && b < 130;
      const tone: PixelDot["tone"] | null = isAccent
        ? "accent"
        : luma > 0.52 + (bayer - 0.5) * 0.35
        ? "light"
        : luma < 0.28 + (bayer - 0.5) * 0.25
        ? "dark"
        : bayer <= 0.55
        ? "dark"
        : null;

      if (!tone) return;

      const scatterX = dissolveStrength > 0
        ? -dissolveStrength * (12 + pseudoRand * 48)
        : 0;
      const scatterY = dissolveStrength > 0
        ? (pseudoRand - 0.5) * dissolveStrength * 22
        : 0;

      dots.push({
        baseX: x + scatterX,
        baseY: y + scatterY,
        size: dissolveStrength > 0.15
          ? step * (0.55 + pseudoRand * 0.35)
          : step * 0.78,
        tone,
        drift: 0.4 + pseudoRand * 1.4,
        phase: pseudoRand * Math.PI * 2,
        dissolve: dissolveStrength,
      });
    });
  });

  return dots;
};

const fillStyleForTone = (tone: PixelDot["tone"]) =>
  tone === "light"
    ? "rgba(243, 241, 234, 0.92)"
    : tone === "accent"
    ? "rgba(217, 149, 100, 0.95)"
    : "rgba(10, 14, 22, 0.88)";

export const mountLandingHeroCanvas = (
  canvas: HTMLCanvasElement,
  initialScene: HeroSceneId,
) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { setScene: (_scene: HeroSceneId) => {}, destroy: () => {} };
  }

  const prefersReducedMotion =
    globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
      false;

  const state = {
    scene: initialScene,
    dots: [] as PixelDot[],
    rafId: 0,
    pointerX: 0,
    pointerY: 0,
    width: 0,
    height: 0,
    destroyed: false,
  };

  const renderFrame = (timeMs: number) => {
    if (state.destroyed) return;
    ctx.clearRect(0, 0, state.width, state.height);
    const t = timeMs * 0.0011;

    state.dots.forEach((dot) => {
      const wave = prefersReducedMotion
        ? 0
        : Math.sin(t * dot.drift + dot.phase) * (1.2 + dot.dissolve * 5.5);
      const shiftX = state.pointerX * (6 + dot.dissolve * 16) +
        (dot.dissolve > 0 ? -Math.abs(wave) * 0.7 : wave * 0.25);
      const shiftY = state.pointerY * (5 + dot.dissolve * 12) + wave * 0.45;
      ctx.fillStyle = fillStyleForTone(dot.tone);
      ctx.fillRect(
        dot.baseX + shiftX,
        dot.baseY + shiftY,
        dot.size,
        dot.size,
      );
    });

    if (!prefersReducedMotion) {
      state.rafId = requestAnimationFrame(renderFrame);
    }
  };

  const resize = () => {
    if (state.destroyed) return;
    const rect = canvas.getBoundingClientRect();
    state.width = Math.max(320, Math.round(rect.width));
    state.height = Math.max(360, Math.round(rect.height));
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    canvas.width = Math.round(state.width * dpr);
    canvas.height = Math.round(state.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.dots = sampleDitherDots(state.width, state.height, state.scene);
    if (prefersReducedMotion) renderFrame(0);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (prefersReducedMotion) return;
    state.pointerX = event.clientX / Math.max(globalThis.innerWidth, 1) - 0.5;
    state.pointerY = event.clientY / Math.max(globalThis.innerHeight, 1) - 0.5;
  };

  resize();
  renderFrame(0);

  globalThis.addEventListener("resize", resize);
  globalThis.addEventListener("pointermove", onPointerMove, { passive: true });

  return {
    setScene: (nextScene: HeroSceneId) => {
      if (state.destroyed || state.scene === nextScene) return;
      state.scene = nextScene;
      state.dots = sampleDitherDots(state.width, state.height, state.scene);
      if (prefersReducedMotion) renderFrame(0);
    },
    destroy: () => {
      state.destroyed = true;
      cancelAnimationFrame(state.rafId);
      globalThis.removeEventListener("resize", resize);
      globalThis.removeEventListener("pointermove", onPointerMove);
    },
  };
};
