# Alice&Bot Manifesto Explainer Video

Source artifacts for the kinetic whiteboard explainer served at `/explainer.mp4` (poster `/explainer-poster.jpg`).

## Files

- `scene.html` — 1920x1080 single-hero kinetic whiteboard animation renderer (35 beats synced to narration).
- `all_words.json` — chapter metadata, script copy, and word-level timestamps.
- `audio/ch01.mp3` .. `ch08.mp3` — generated narration tracks (ElevenLabs `eleven-v4`, `Matilda` voice).
- `build-audio.mjs` — applies 1.3x pitch-preserved pacing (`atempo=1.3`), synthesizes the C-major marimba bed and beat whoosh/pop SFX, and emits `.build/master-audio.wav` + `.build/timeline.json`.
- `render.mjs` — 4-worker Playwright + FFmpeg frame renderer outputting `landing/public/explainer.mp4` and `landing/public/explainer-poster.jpg`.

## Re-rendering

Requires `node`, `ffmpeg`/`ffprobe`, and Playwright Chromium:

```sh
node scripts/explainer/build-audio.mjs
node scripts/explainer/render.mjs --preview   # quick keyframe check
node scripts/explainer/render.mjs             # full 1080p render -> landing/public/
```

Optional environment overrides: `PLAYWRIGHT_PATH`, `CHROME_PATH`, `WORKERS`.
