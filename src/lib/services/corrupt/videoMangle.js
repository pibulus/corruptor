// ===================================================================
// videoMangle.js — re-film a video through the curse (playable output)
// ===================================================================
// Byte-flipping an MP4 usually makes a file that won't open — dead file,
// not art. Instead: decode with a <video> element, run every frame through
// a cheap subset of the shared canvas effect deck (chaos breathes over
// time, occasional burst frames), and record the canvas in real time with
// MediaRecorder. Output is a webm that always plays. Audio rides along
// when the browser lets us capture it.
//
// Cost model: this runs in real time (a 10s clip takes 10s), so we cap at
// 20s and process at ≤640px wide. Heavy per-pixel effects (liquidDisplace,
// liquidMelt, recursiveSort, warp…) are image-only; the VIDEO_DECK is the
// cheap cuts.

import { EFFECTS } from "./mutations.js";

// per-frame-affordable effects from the shared deck
const VIDEO_DECK = [
  "vhsTracking",
  "crtScan",
  "chromaticSplit",
  "scanTear",
  "sliceCollage",
  "jpegChunky",
  "shimmer",
  "feedbackLoops",
  "rgbShift",
  "pixelDrift",
];

const MAX_SECONDS = 20;
const MAX_WIDTH = 640;

function pickMime() {
  const candidates = [
    'video/webm;codecs="vp9,opus"',
    'video/webm;codecs="vp8,opus"',
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const c of candidates) {
    if (
      typeof MediaRecorder !== "undefined" &&
      MediaRecorder.isTypeSupported(c)
    )
      return c;
  }
  throw new Error("MediaRecorder webm unsupported");
}

function loadVideo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => resolve({ v, url });
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("video decode"));
    };
    v.src = url;
  });
}

/**
 * Frame-glitch a video. Runs in real time (capped at 20s), returns a
 * PLAYABLE webm. Throws on undecodable input / unsupported recorder so the
 * caller can fall back to the raw byte datamosh.
 *
 * @param {File|Blob} file
 * @param {{ rnd: Function, chaos: number, input: object, onProgress?: Function }} opts
 * @returns {{ blob: Blob, note: string, seconds: number }}
 */
export async function mangleVideo(
  file,
  { rnd, chaos, input = {}, onProgress } = {},
) {
  const mime = pickMime();
  const { v, url } = await loadVideo(file);

  try {
    // MediaRecorder-authored webms report duration=Infinity — treat those as
    // "record until the ended event fires", bounded by the cap.
    const seconds = isFinite(v.duration)
      ? Math.min(v.duration || MAX_SECONDS, MAX_SECONDS)
      : MAX_SECONDS;
    if (!v.videoWidth || !v.videoHeight || seconds <= 0)
      throw new Error("empty video");

    const scale = Math.min(1, MAX_WIDTH / v.videoWidth);
    const w = Math.max(2, Math.round(v.videoWidth * scale));
    const h = Math.max(2, Math.round(v.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    // cosmos deals 1–3 effects for the whole clip; params re-roll per frame,
    // so the glitch flickers and evolves instead of sitting still
    const count = chaos > 0.8 ? 3 : chaos > 0.4 ? 2 : 1;
    const deck = [...VIDEO_DECK];
    const chosen = [];
    for (let n = 0; n < count && deck.length; n++) {
      chosen.push(deck.splice(Math.floor(rnd() * deck.length), 1)[0]);
    }

    const stream = canvas.captureStream(24);
    // try to bring the original audio along (works in Chromium; harmless if not)
    try {
      for (const t of v.captureStream().getAudioTracks()) stream.addTrack(t);
    } catch {
      /* no audio track — silent curse */
    }

    const rec = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 2_500_000,
    });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((resolve, reject) => {
      rec.onstop = () => resolve();
      rec.onerror = (e) => reject(e.error || new Error("recorder"));
    });

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      try {
        rec.state !== "inactive" && rec.stop();
      } catch {
        /* already stopped */
      }
      v.pause();
    };

    const drawFrame = () => {
      if (stopped) return;
      ctx.drawImage(v, 0, 0, w, h);
      // chaos breathes: slow sine swell so the curse pulses over the clip
      const t = v.currentTime;
      const breathing = chaos * (0.55 + 0.45 * Math.sin(t * 1.7 + chaos * 9));
      for (const name of chosen) {
        try {
          EFFECTS[name](ctx, w, h, rnd, breathing, input);
        } catch {
          /* a frame may fail; keep rolling */
        }
      }
      // burst frames: brief full-glitch spikes, the datamosh heartbeat
      if (rnd() < 0.03 + chaos * 0.06) {
        try {
          EFFECTS.scanTear(ctx, w, h, rnd, Math.min(1, chaos + 0.4), input);
          EFFECTS.invert(ctx, w, h, rnd, 0.3, input);
        } catch {
          /* burst is a bonus */
        }
      }
      onProgress?.(Math.min(1, t / seconds));
      if (v.ended || t >= seconds) {
        stop();
        return;
      }
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(drawFrame);
      else requestAnimationFrame(drawFrame);
    };

    // rVFC stops firing after the last frame, so the in-loop ended check can
    // never run past the end — the event is the only reliable stop signal
    v.addEventListener("ended", stop, { once: true });

    v.currentTime = 0;
    await v.play();
    rec.start(250);
    drawFrame();
    // hard safety: never record longer than the cap + slack
    const guard = setTimeout(stop, (seconds + 3) * 1000);
    await done;
    clearTimeout(guard);

    if (!chunks.length) throw new Error("no frames recorded");
    const blob = new Blob(chunks, { type: "video/webm" });
    return {
      blob,
      note: `frame-glitched: ${chosen.join("+")}`,
      seconds,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
