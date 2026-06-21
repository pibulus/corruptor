// ===================================================================
// audioMangle.js — turn audio into cursed weirdness (lazy ffmpeg.wasm)
// ===================================================================
// We don't hand-author one effect — we provide a DECK of mangle presets and
// let the cosmos pick + tune one. Each preset is a function of (rnd, chaos)
// that returns an ffmpeg -af filtergraph string. The seeded RNG (already
// cosmos-derived in corruptService) chooses the preset and rolls its params,
// so the same moment yields the same curse and re-roll yields a fresh one.
//
// ffmpeg core is lazy-loaded from unpkg only when audio is actually dropped
// (~31MB), so it never bloats first paint.

// SINGLE-THREAD core (0.12.6) served from /static/ffmpeg (same-origin) — no CDN
// fetch (CORS-blocked / fails on some hosts) and no SharedArrayBuffer requirement
// (works without COOP/COEP headers, dev or prod, any origin). The two core files
// are copied into static/ffmpeg/ by the prebuild script (see package.json).
const CORE_BASE = "/ffmpeg";

// Race a promise against a timeout so a stuck ffmpeg load/exec fails fast and
// surfaces a graceful "couldn't" instead of hanging the UI forever.
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(`${label} timed out (${ms / 1000}s)`)),
        ms,
      ),
    ),
  ]);
}

let _ffmpeg = null;
async function getFFmpeg(onProgress) {
  if (_ffmpeg) return _ffmpeg;
  const { FFmpeg } = await import("@ffmpeg/ffmpeg");
  const { toBlobURL } = await import("@ffmpeg/util");
  const ff = new FFmpeg();
  if (onProgress) ff.on("progress", ({ progress }) => onProgress(progress));
  await withTimeout(
    ff.load({
      coreURL: await toBlobURL(
        `${CORE_BASE}/ffmpeg-core.js`,
        "text/javascript",
      ),
      wasmURL: await toBlobURL(
        `${CORE_BASE}/ffmpeg-core.wasm`,
        "application/wasm",
      ),
    }),
    20000,
    "ffmpeg load",
  );
  _ffmpeg = ff;
  return ff;
}

// helper: pick a number in [lo,hi] from the seeded rng
const pick = (rnd, lo, hi) => lo + rnd() * (hi - lo);
const pint = (rnd, lo, hi) => Math.round(pick(rnd, lo, hi));

// ── THE PRESET DECK ──
// Each returns { name, af } where af is an ffmpeg audio filtergraph. `chaos`
// is 0..1 (slider × cosmos), so harder chaos = harsher params. Add more here
// freely — the engine shuffles whatever's in the deck.
const PRESETS = [
  // bitcrush: crush bit depth + sample rate → lo-fi/8-bit grime
  (rnd, chaos) => {
    const bits = Math.max(2, Math.round(10 - chaos * 7 - rnd() * 2)); // 2..10
    const rate = pint(rnd, 4000, 11025) - Math.round(chaos * 3000);
    return {
      name: "bitcrush",
      af: `acrusher=bits=${bits}:mode=log:aa=0,aresample=${Math.max(2000, rate)}`,
    };
  },
  // vinyl warp: wow/flutter pitch wobble via vibrato + a little chorus
  (rnd, chaos) => {
    const f = pick(rnd, 0.5, 3 + chaos * 4).toFixed(2);
    const d = pick(rnd, 0.2, 0.4 + chaos * 0.4).toFixed(2);
    return {
      name: "vinyl-warp",
      af: `vibrato=f=${f}:d=${d},aecho=0.8:0.7:${pint(rnd, 20, 90)}:0.4`,
    };
  },
  // reverse: just play it backwards (cursed classic)
  () => ({ name: "reversed", af: "areverse" }),
  // pitch tear: nasty resample pitch shift, optionally down into a demon growl
  (rnd, chaos) => {
    const semis = (rnd() < 0.5 ? -1 : 1) * pick(rnd, 2, 5 + chaos * 7);
    const ratio = Math.pow(2, semis / 12);
    return {
      name: "pitch-tear",
      af: `asetrate=44100*${ratio.toFixed(4)},aresample=44100,atempo=${(1 / ratio).toFixed(4)}`,
    };
  },
  // ring-mod robot: amplitude-modulate against a tone → metallic alien voice
  (rnd, chaos) => {
    const hz = pint(rnd, 40, 120 + chaos * 400);
    return {
      name: "robot-ring",
      af: `tremolo=f=${hz}:d=${(0.6 + chaos * 0.4).toFixed(2)}`,
    };
  },
  // stutter / glitch repeat: chop into grains and echo them
  (rnd) => {
    const delay = pint(rnd, 30, 120);
    return {
      name: "stutter",
      af: `aecho=0.9:0.9:${delay}|${delay * 2}|${delay * 3}:0.6|0.4|0.3,acrusher=bits=${pint(rnd, 4, 8)}:mode=log`,
    };
  },
  // underwater / drowned: heavy lowpass + reverb-ish echo
  (rnd, chaos) => {
    const cut = pint(rnd, 400, 1400 - chaos * 300);
    return { name: "drowned", af: `lowpass=f=${cut},aecho=0.8:0.88:60:0.5` };
  },
];

/**
 * Mangle an audio file into something cursed. `rnd` is the seeded cosmos RNG,
 * `chaos` is 0..1. Returns { blob, type, note }. The note names which preset
 * fired so the UI can show "bitcrushed" / "reversed" / "pitch-tear" etc.
 */
export async function mangleAudio(file, { rnd, chaos, onProgress } = {}) {
  const ff = await getFFmpeg(onProgress);
  const { fetchFile } = await import("@ffmpeg/util");

  // cosmos picks the preset; harder chaos can stack a SECOND preset on top
  const preset = PRESETS[Math.floor(rnd() * PRESETS.length)](rnd, chaos);
  let af = preset.af;
  let note = preset.name;
  if (chaos > 0.6 && rnd() < chaos) {
    const second = PRESETS[Math.floor(rnd() * PRESETS.length)](rnd, chaos);
    af = `${af},${second.af}`;
    note = `${preset.name}+${second.name}`;
  }

  const inName = "in_" + file.name.replace(/[^\w.]/g, "_");
  const outName = "cursed.wav";
  await ff.writeFile(inName, await fetchFile(file));
  try {
    // Cap to a short clip — single-thread wasm re-encoding a full song is too
    // slow for a toy, and a cursed ~8s loop is more shareable anyway.
    await ff.exec(["-t", "8", "-i", inName, "-af", af, "-ac", "1", outName]);
    const data = await ff.readFile(outName);
    const blob = new Blob([data.buffer], { type: "audio/wav" });
    await ff.deleteFile(inName).catch(() => {});
    await ff.deleteFile(outName).catch(() => {});
    return { blob, type: "audio/wav", note };
  } catch (e) {
    await ff.deleteFile(inName).catch(() => {});
    throw new Error("audio mangle failed: " + e.message);
  }
}
