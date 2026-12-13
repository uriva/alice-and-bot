import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const WORK = import.meta.dirname;
const BUILD_DIR = path.join(WORK, ".build");
const REPO_ROOT = path.resolve(WORK, "../..");
const PUBLIC_DIR = path.join(REPO_ROOT, "landing/public");
const SCENE_URL = `file://${path.join(WORK, "scene.html")}`;

const { chromium } = await import(process.env.PLAYWRIGHT_PATH || "playwright");
const timeline = JSON.parse(fs.readFileSync(path.join(BUILD_DIR, "timeline.json"), "utf8"));
const FPS = timeline.fps;
const TOTAL_FRAMES = timeline.totalFrames;
const ONLY_PREVIEW = process.argv.includes("--preview");

const launchBrowser = () =>
  chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ["--no-sandbox", "--disable-gpu-sandbox", "--font-render-hinting=none"],
  });

if (ONLY_PREVIEW) {
  const prevDir = path.join(BUILD_DIR, "preview");
  fs.mkdirSync(prevDir, { recursive: true });
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(SCENE_URL, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((tl) => window.initTimeline(tl), timeline);

  const picks = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 15, 16, 17, 20, 23, 24, 27, 28, 30, 32, 33, 34];
  for (let i = 0; i < picks.length; i++) {
    const b = timeline.beats[picks[i]];
    const sec = b.start + (b.end - b.start) * 0.68;
    await page.evaluate((s) => window.renderAt(s), sec);
    await page.screenshot({ path: path.join(prevDir, `p_${String(i + 1).padStart(2, "0")}.png`), type: "png" });
  }
  await browser.close();
  console.log(`Saved ${picks.length} preview frames to ${prevDir}`);
  process.exit(0);
}

const WORKERS = Number(process.env.WORKERS || 4);
const segDir = path.join(BUILD_DIR, "segments");
fs.mkdirSync(segDir, { recursive: true });
const t0 = Date.now();

const renderChunk = async (workerIdx, startFrame, endFrame) => {
  const segPath = path.join(segDir, `seg_${workerIdx}.mp4`);
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(SCENE_URL, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((tl) => window.initTimeline(tl), timeline);

  const ff = spawn("ffmpeg", [
    "-y", "-v", "error",
    "-f", "image2pipe", "-vcodec", "png", "-r", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
    segPath,
  ], { stdio: ["pipe", "inherit", "inherit"] });

  const ffDone = new Promise((resolve, reject) => {
    ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`W${workerIdx} exit ${code}`))));
    ff.on("error", reject);
  });

  const count = endFrame - startFrame;
  for (let f = startFrame; f < endFrame; f++) {
    await page.evaluate((s) => window.renderAt(s), f / FPS);
    const pngBuf = await page.screenshot({ type: "png" });
    if (!ff.stdin.write(pngBuf)) await new Promise((r) => ff.stdin.once("drain", r));
    const done = f - startFrame + 1;
    if (done % 300 === 0 || done === count) {
      console.log(`[W${workerIdx}] ${done}/${count} frames (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
  }
  ff.stdin.end();
  await ffDone;
  await browser.close();
  return segPath;
};

const chunkSize = Math.ceil(TOTAL_FRAMES / WORKERS);
const tasks = [];
for (let w = 0; w < WORKERS; w++) {
  const s = w * chunkSize;
  const e = Math.min(TOTAL_FRAMES, (w + 1) * chunkSize);
  if (s < e) tasks.push(renderChunk(w, s, e));
}
const segPaths = await Promise.all(tasks);
const listFile = path.join(segDir, "concat.txt");
fs.writeFileSync(listFile, segPaths.map((p) => `file '${p}'`).join("\n") + "\n");

const outMp4 = path.join(PUBLIC_DIR, "explainer.mp4");
const outPoster = path.join(PUBLIC_DIR, "explainer-poster.jpg");
execFileSync("ffmpeg", [
  "-y", "-v", "error",
  "-f", "concat", "-safe", "0", "-i", listFile,
  "-i", path.join(BUILD_DIR, "master-audio.wav"),
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
  "-movflags", "+faststart", "-shortest",
  outMp4,
]);
execFileSync("ffmpeg", [
  "-y", "-v", "error",
  "-ss", "3.55", "-i", outMp4,
  "-vframes", "1", "-q:v", "2",
  outPoster,
]);
console.log(`Rendered ${outMp4} + ${outPoster} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
