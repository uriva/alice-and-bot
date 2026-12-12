import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const WORK = import.meta.dirname;
const AUDIO_DIR = path.join(WORK, "audio");
const BUILD_DIR = path.join(WORK, ".build");
fs.mkdirSync(BUILD_DIR, { recursive: true });

const allWords = JSON.parse(fs.readFileSync(path.join(WORK, "all_words.json"), "utf8"));
const chapterIds = ["ch01", "ch02", "ch03", "ch04", "ch05", "ch06", "ch07", "ch08"];

const TEMPO = 1.3;
const LEAD_IN = 0.30;
const CHAPTER_GAP = 0.28;
const END_CARD_HOLD = 2.9;

const probeDur = (file) =>
  parseFloat(
    execFileSync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", file,
    ]).toString().trim(),
  );

let cursor = LEAD_IN;
const chapters = [];
const captions = [];

for (let i = 0; i < chapterIds.length; i++) {
  const id = chapterIds[i];
  const meta = allWords[id];
  const mp3Path = path.join(AUDIO_DIR, `${id}.mp3`);
  const rawDur = probeDur(mp3Path);
  const firstS = meta.words[0].s;
  const lastE = meta.words[meta.words.length - 1].e;
  const trimStart = Math.max(0, firstS - 0.06);
  const trimEnd = Math.min(rawDur, lastE + 0.12);
  const rawClipDur = trimEnd - trimStart;

  const wavPath = path.join(BUILD_DIR, `${id}_fast.wav`);
  execFileSync("ffmpeg", [
    "-y", "-v", "error", "-i", mp3Path,
    "-ss", trimStart.toFixed(4), "-t", rawClipDur.toFixed(4),
    "-af", `atempo=${TEMPO},highpass=f=80`,
    "-ar", "48000", "-ac", "2", wavPath,
  ]);
  const clipDur = probeDur(wavPath);
  const scale = clipDur / rawClipDur;

  const chapterStart = i === 0 ? 0 : cursor - 0.14;
  const speechStart = cursor;
  const speechEnd = cursor + clipDur;
  const chapterEnd = i === chapterIds.length - 1 ? speechEnd + END_CARD_HOLD : speechEnd + CHAPTER_GAP - 0.14;

  const shiftedWords = meta.words.map((w) => ({
    t: w.t,
    s: Number((speechStart + (w.s - trimStart) * scale).toFixed(3)),
    e: Number((speechStart + (w.e - trimStart) * scale).toFixed(3)),
    relS: Number(((w.s - trimStart) * scale).toFixed(3)),
    relE: Number(((w.e - trimStart) * scale).toFixed(3)),
  }));

  chapters.push({
    id, index: i, eyebrow: meta.eyebrow, title: meta.title, accent: meta.accent,
    start: Number(chapterStart.toFixed(3)),
    speechStart: Number(speechStart.toFixed(3)),
    speechEnd: Number(speechEnd.toFixed(3)),
    end: Number(chapterEnd.toFixed(3)),
    duration: Number((chapterEnd - chapterStart).toFixed(3)),
    wavPath,
    words: shiftedWords,
  });

  const sentences = [];
  let cur = [];
  for (let wi = 0; wi < shiftedWords.length; wi++) {
    const w = shiftedWords[wi];
    cur.push(w);
    const endsSent = /[.?!]$/.test(w.t);
    const endsClause = /[,;:]$/.test(w.t) && cur.map((x) => x.t).join(" ").length >= 24;
    if (endsSent || endsClause) { sentences.push(cur); cur = []; }
  }
  if (cur.length) sentences.push(cur);

  for (const seg of sentences) {
    const full = seg.map((x) => x.t).join(" ");
    if (full.length <= 58 || seg.length <= 4) {
      captions.push({ start: seg[0].s, end: seg[seg.length - 1].e + 0.12, text: full, chapter: id });
    } else {
      const halfChars = full.length / 2;
      let acc = 0, splitAt = Math.floor(seg.length / 2), bestDiff = 9999;
      for (let k = 2; k <= seg.length - 2; k++) {
        acc += seg[k - 1].t.length + 1;
        const diff = Math.abs(acc - halfChars);
        if (diff < bestDiff) { bestDiff = diff; splitAt = k; }
      }
      const a = seg.slice(0, splitAt), b = seg.slice(splitAt);
      captions.push({ start: a[0].s, end: a[a.length - 1].e + 0.06, text: a.map((x) => x.t).join(" "), chapter: id });
      captions.push({ start: b[0].s, end: b[b.length - 1].e + 0.12, text: b.map((x) => x.t).join(" "), chapter: id });
    }
  }
  cursor = speechEnd + CHAPTER_GAP;
}

for (let i = 0; i < captions.length - 1; i++) {
  if (captions[i].end > captions[i + 1].start - 0.025) {
    captions[i].end = Number((captions[i + 1].start - 0.025).toFixed(3));
  }
}

const totalDuration = Number(chapters[chapters.length - 1].end.toFixed(3));

const wordTime = (chIdx, match) => {
  const ch = chapters[chIdx];
  const w = ch.words.find((x) => x.t.toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(match.toLowerCase()));
  return w ? w.s : ch.speechStart;
};

const beats = [
  { id: "b01", ch: 0, start: 0.0, label: "MONOPOLY CROWN CRACKS" },
  { id: "b02", ch: 0, start: wordTime(0, "natural"), label: "NATURAL LANGUAGE WORLD" },
  { id: "b03", ch: 0, start: wordTime(0, "yet"), label: "AI + LOGIC COMBINE" },
  { id: "b04", ch: 0, start: wordTime(0, "bottleneck"), label: "BRICK WALL BONK!" },
  { id: "b05", ch: 1, start: chapters[1].start, label: "DIY VS WHATSAPP" },
  { id: "b06", ch: 1, start: wordTime(1, "phone"), label: "RED TAPE STAMPS FLY IN" },
  { id: "b07", ch: 1, start: wordTime(1, "accounts"), label: "ACCOUNT CLOSED OVERNIGHT" },
  { id: "b08", ch: 1, start: wordTime(1, "whatsapp"), label: "150 DESIGNERS + 1600 DEVS" },
  { id: "b09", ch: 1, start: wordTime(1, "they"), label: "PRESERVING THE MONOPOLY" },
  { id: "b10", ch: 2, start: chapters[2].start, label: "ENTER ALICE&BOT!" },
  { id: "b11", ch: 2, start: wordTime(2, "open"), label: "OPEN + PQ E2EE + BOTS" },
  { id: "b12", ch: 2, start: wordTime(2, "think"), label: "WHATSAPP MINUS RED TAPE" },
  { id: "b13", ch: 3, start: chapters[3].start, label: "PHONE -> KEYPAIR MORPH" },
  { id: "b14", ch: 3, start: wordTime(3, "one"), label: "CREATEIDENTITY() FREE" },
  { id: "b15", ch: 3, start: wordTime(3, "give"), label: "REP + BURNER IDENTITIES" },
  { id: "b16", ch: 3, start: wordTime(3, "create"), label: "1,000 BOTS SWARM!" },
  { id: "b17", ch: 3, start: wordTime(3, "provider"), label: "SUITCASE MOVES RELAYS" },
  { id: "b18", ch: 4, start: chapters[4].start, label: "CROSS-HARNESS MAGNET" },
  { id: "b19", ch: 4, start: wordTime(4, "all"), label: "PROGRESS + VOICE + FILES" },
  { id: "b20", ch: 4, start: wordTime(4, "embed"), label: "EMBED ON BANK WEBSITE" },
  { id: "b21", ch: 4, start: wordTime(4, "pull"), label: "SPOUSE + PHONE TIN-CAN" },
  { id: "b22", ch: 4, start: wordTime(4, "apis"), label: "APIS & WEBHOOKS $0 TAX" },
  { id: "b23", ch: 5, start: chapters[5].start, label: "DEVICES SYNC NO KEYS" },
  { id: "b24", ch: 5, start: wordTime(5, "every"), label: "X-WING LOCK SCRAMBLER" },
  { id: "b25", ch: 5, start: wordTime(5, "server"), label: "BLINDFOLDED CLOUD" },
  { id: "b26", ch: 5, start: wordTime(5, "hosted"), label: "30-DAY AUTO-DELETE" },
  { id: "b27", ch: 6, start: chapters[6].start, label: "WHAT ABOUT SPAM?" },
  { id: "b28", ch: 6, start: wordTime(6, "captchas"), label: "AI SOLVES CAPTCHA -> OBSOLETE" },
  { id: "b29", ch: 6, start: wordTime(6, "instead"), label: "PAID INBOX PRICE TAG" },
  { id: "b30", ch: 6, start: wordTime(6, "approved"), label: "FRIENDS FREE ($0)" },
  { id: "b31", ch: 6, start: wordTime(6, "strangers"), label: "STRANGERS PAY TO KNOCK" },
  { id: "b32", ch: 7, start: chapters[7].start, label: "SWITCHING APPS IS BRUTAL" },
  { id: "b33", ch: 7, start: wordTime(7, "wedge"), label: "DEVELOPER WEDGE LAUNCH" },
  { id: "b34", ch: 7, start: wordTime(7, "once"), label: "AGENTS -> HUMANS FOLLOW" },
  { id: "b35", ch: 7, start: wordTime(7, "everything"), label: "END CARD: ALICEANDBOT.COM" },
];

const wa2 = chapters[1].words.filter((w) => w.t.toLowerCase().startsWith("whatsapp"))[1];
if (wa2) beats.find((b) => b.id === "b08").start = wa2.s;
const srv2 = chapters[5].words.filter((w) => w.t.toLowerCase().startsWith("server"))[1];
if (srv2) beats.find((b) => b.id === "b25").start = srv2.s;

for (let i = 0; i < beats.length; i++) {
  beats[i].end = i < beats.length - 1 ? beats[i + 1].start : totalDuration;
}

const inputs = [];
const filterParts = [];
for (let i = 0; i < chapters.length; i++) {
  inputs.push("-i", chapters[i].wavPath);
  const delayMs = Math.round(chapters[i].speechStart * 1000);
  filterParts.push(`[${i}:a]adelay=${delayMs}|${delayMs},apad=whole_dur=${totalDuration.toFixed(3)}[a${i}]`);
}
const mixLabels = chapters.map((_, i) => `[a${i}]`).join("");
const voWav = path.join(BUILD_DIR, "vo_norm.wav");
execFileSync("ffmpeg", [
  "-y", "-v", "error", ...inputs,
  "-filter_complex", `${filterParts.join(";")};${mixLabels}amix=inputs=${chapters.length}:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5:LRA=11[vo]`,
  "-map", "[vo]", "-t", totalDuration.toFixed(3), "-ar", "48000", "-ac", "2", voWav,
]);

const sr = 48000;
const totalSamples = Math.ceil(totalDuration * sr);
const bedBuf = new Float32Array(totalSamples * 2);

const stepSec = 60 / 128 / 2;
const prog = [
  [261.63, 329.63, 392.00, 493.88, 587.33],
  [220.00, 261.63, 329.63, 392.00, 493.88],
  [174.61, 261.63, 329.63, 392.00, 440.00],
  [196.00, 293.66, 329.63, 392.00, 493.88],
];
const arp = [0, 2, 1, 3, 2, 4, 3, 1];
const totalSteps = Math.ceil(totalDuration / stepSec);

for (let s = 0; s < totalSteps; s++) {
  const st = s * stepSec;
  if (st > totalDuration - 0.9) break;
  const chord = prog[Math.floor(s / 8) % prog.length];
  const freq = chord[arp[s % 8]];
  const startN = Math.floor(st * sr);
  const noteDur = Math.floor(0.36 * sr);
  const pan = s % 2 === 0 ? 0.42 : 0.58;
  const amp = (s % 4 === 0 ? 0.022 : 0.014) * (st > chapters[7].speechEnd ? 1.5 : 1.0);
  const env = st < 0.8 ? st / 0.8 : st > totalDuration - 1.6 ? Math.max(0, (totalDuration - st) / 1.6) : 1.0;

  for (let k = 0; k < noteDur && startN + k < totalSamples; k++) {
    const lt = k / sr;
    const sig = (Math.sin(2 * Math.PI * freq * lt) * 0.84 + Math.sin(2 * Math.PI * freq * 2 * lt) * 0.16 * Math.exp(-lt * 18)) * Math.min(1, lt / 0.005) * Math.exp(-lt * 10) * amp * env;
    bedBuf[(startN + k) * 2] += sig * (1 - pan) * 1.4;
    bedBuf[(startN + k) * 2 + 1] += sig * pan * 1.4;
  }
}

let rng = 1337;
const rand = () => { rng = (rng * 16807) % 2147483647; return (rng / 1073741824) - 1; };

for (let i = 1; i < beats.length; i++) {
  const bt = beats[i].start;
  const isChapterStart = beats[i].ch !== beats[i - 1].ch;
  const startN = Math.max(0, Math.floor((bt - 0.10) * sr));
  const len = Math.floor(0.24 * sr);
  let lp = 0;
  for (let k = 0; k < len && startN + k < totalSamples; k++) {
    const p = k / len;
    const bell = Math.sin(p * Math.PI);
    const cutoff = 0.03 + 0.14 * bell;
    lp += (rand() - lp) * cutoff;
    const wGain = isChapterStart ? 0.055 : 0.032;
    const whoosh = lp * bell * bell * wGain;
    const popT = k / sr - 0.08;
    let popSig = 0;
    if (popT >= 0 && popT < 0.075) {
      const f = (isChapterStart ? 560 : 420) * (1 + popT * 6);
      popSig = Math.sin(2 * Math.PI * f * popT) * Math.exp(-popT * 45) * (isChapterStart ? 0.032 : 0.018);
    }
    const sig = whoosh + popSig;
    bedBuf[(startN + k) * 2] += sig;
    bedBuf[(startN + k) * 2 + 1] += sig * 0.94;
  }
}

const bedWav = path.join(BUILD_DIR, "bed.wav");
const pcm = Buffer.alloc(44 + totalSamples * 4);
pcm.write("RIFF", 0);
pcm.writeUInt32LE(36 + totalSamples * 4, 4);
pcm.write("WAVE", 8);
pcm.write("fmt ", 12);
pcm.writeUInt32LE(16, 16);
pcm.writeUInt16LE(1, 20);
pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(sr, 24);
pcm.writeUInt32LE(sr * 4, 28);
pcm.writeUInt16LE(4, 32);
pcm.writeUInt16LE(16, 34);
pcm.write("data", 36);
pcm.writeUInt32LE(totalSamples * 4, 40);
for (let i = 0; i < totalSamples * 2; i++) {
  const v = Math.max(-1, Math.min(1, bedBuf[i]));
  pcm.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
}
fs.writeFileSync(bedWav, pcm);

const masterWav = path.join(BUILD_DIR, "master-audio.wav");
execFileSync("ffmpeg", [
  "-y", "-v", "error", "-i", voWav, "-i", bedWav,
  "-filter_complex", "[0:a][1:a]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.92[out]",
  "-map", "[out]", "-ar", "48000", "-ac", "2", masterWav,
]);

const timeline = {
  fps: 30,
  totalDuration,
  totalFrames: Math.ceil(totalDuration * 30),
  chapters: chapters.map(({ wavPath, ...rest }) => rest),
  beats,
  captions,
};
fs.writeFileSync(path.join(BUILD_DIR, "timeline.json"), JSON.stringify(timeline, null, 2));
console.log(`Built audio & timeline (${totalDuration.toFixed(2)}s, ${timeline.totalFrames} frames, ${beats.length} beats)`);
