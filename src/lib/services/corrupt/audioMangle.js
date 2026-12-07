// ===================================================================
// audioMangle.js — instant stereo DSP audio corruption (+ ffmpeg fallback)
// ===================================================================
// Primary engine: Web Audio `decodeAudioData` → sample-level Float32 stereo
// DSP (cached per File so slider drags & re-curses run in ~25ms!) → 16-bit
// stereo WAV. Falls back to lazy @ffmpeg/ffmpeg ONLY if browser decode fails.

import { encodeWavChannels } from "./wav.js";
import { forkRng } from "./entropy.js";

const MAX_AUDIO_SECONDS = 24;
const decodedCache = new WeakMap();

export const AUDIO_CHANNELS = [
  { id: "wild", label: "◎ wild" },
  { id: "tape", label: "▤ chewed tape" },
  { id: "digital", label: "◈ cd skip" },
  { id: "ghost", label: "☾ ghost radio" },
];

const CHANNEL_POOLS = {
  tape: ["tapeChew", "tapeSplice", "choppedScrewed"],
  digital: ["cdSkip", "circuitBend", "bitcrush"],
  ghost: ["hauntedEvp", "shortwaveEvp", "echomelt"],
};
CHANNEL_POOLS.wild = [
  "tapeChew",
  "cdSkip",
  "tapeSplice",
  "hauntedEvp",
  "circuitBend",
  "choppedScrewed",
  "shortwaveEvp",
  "echomelt",
];

const EFFECT_LABELS = {
  tapeChew: "chewed cassette",
  cdSkip: "scratched discman",
  tapeSplice: "burroughs tape-cut",
  hauntedEvp: "haunted pre-echo",
  circuitBend: "circuit-bent clock",
  bitcrush: "lo-fi bitcrush",
  choppedScrewed: "chopped & screwed",
  shortwaveEvp: "3am shortwave",
  echomelt: "space-echo melt",
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function readInterp(buf, pos) {
  const len = buf.length;
  if (pos <= 0) return buf[0] || 0;
  if (pos >= len - 1) return buf[len - 1] || 0;
  const i = pos | 0;
  const f = pos - i;
  return buf[i] + (buf[i + 1] - buf[i]) * f;
}

// Soft-clip & peak-normalize stereo channels so curses hit hard without nasty digital brickwalling
function normalizeChannels(channels) {
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      // Gentle soft-knee above 0.92
      const s = ch[i];
      const v = Math.abs(s) > 0.92 ? Math.tanh(s * 0.95) : s;
      ch[i] = v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
  }
  if (peak > 0.01) {
    const gain = 0.94 / peak;
    for (const ch of channels) {
      for (let i = 0; i < ch.length; i++) ch[i] *= gain;
    }
  }
  return channels;
}

async function decodeFileToChannels(file) {
  if (decodedCache.has(file)) return decodedCache.get(file);

  const AC =
    typeof window !== "undefined" &&
    (window.AudioContext || window.webkitAudioContext);
  if (!AC) throw new Error("Web Audio unavailable");

  const ctx = new AC();
  try {
    const arrayBuf = await file.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
    const sr = audioBuf.sampleRate;
    const capLen = Math.min(
      audioBuf.length,
      Math.round(sr * MAX_AUDIO_SECONDS),
    );
    const numCh = Math.min(2, Math.max(1, audioBuf.numberOfChannels));
    const raw = [];
    for (let c = 0; c < numCh; c++) {
      raw.push(audioBuf.getChannelData(c).slice(0, capLen));
    }
    // Always work in stereo so spatial glitches can pan/widen!
    if (raw.length === 1) raw.push(new Float32Array(raw[0]));
    const entry = { channels: raw, sampleRate: sr };
    decodedCache.set(file, entry);
    return entry;
  } finally {
    ctx.close().catch(() => {});
  }
}

// ── DSP EFFECTS (each takes (channels, sr, chaos, rnd) => Float32Array[2]) ──
const DSP = {
  // 1. Chewed Walkman Cassette: wow + flutter + motor-stall tape-stops + oxide dropouts + warm hiss
  tapeChew(srcCh, sr, chaos, rnd) {
    const len = srcCh[0].length;
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);

    const wowRate = 0.55 + rnd() * 1.4;
    const flutterRate = 6.5 + rnd() * 7.5;
    const wowDepth = (0.0015 + chaos * 0.012) * sr;
    const flutterDepth = (0.0003 + chaos * 0.0025) * sr;

    // Schedule 1..4 dramatic motor-stall pitch dips
    const stalls = [];
    const numStalls = 1 + Math.floor(chaos * 3.2);
    for (let s = 0; s < numStalls; s++) {
      stalls.push({
        start: Math.floor(rnd() * len * 0.85),
        dur: Math.round(sr * (0.14 + rnd() * (0.18 + chaos * 0.45))),
        depth: 0.28 + chaos * 0.62,
      });
    }

    // Oxide dropouts (brief muffled dips)
    const dropouts = [];
    const numDrops = Math.floor(chaos * 8);
    for (let d = 0; d < numDrops; d++) {
      dropouts.push({
        pos: Math.floor(rnd() * len),
        dur: Math.round(sr * (0.02 + rnd() * 0.09)),
        side: rnd() < 0.4 ? 0 : rnd() < 0.8 ? 1 : 2, // L, R, or both
      });
    }

    let head = 0;
    const drive = 1.15 + chaos * 2.1;
    const hissAmp = 0.0015 + chaos * 0.012;
    let lpL = 0,
      lpR = 0;
    const cutoff = clamp(0.58 - chaos * 0.3, 0.16, 0.7);

    for (let i = 0; i < len; i++) {
      let speed = 1.0;
      for (const st of stalls) {
        const dt = i - st.start;
        if (dt >= 0 && dt < st.dur) {
          const env = Math.sin((dt / st.dur) * Math.PI);
          speed *= 1 - st.depth * env;
        }
      }
      head += Math.max(0.08, speed);

      const t = i / sr;
      const mod =
        Math.sin(t * wowRate * Math.PI * 2) * wowDepth +
        Math.sin(t * flutterRate * Math.PI * 2) * flutterDepth;

      let sL = readInterp(srcCh[0], head + mod);
      let sR = readInterp(srcCh[1], head + mod * 1.08 + chaos * 14);

      // Tape head high-end roll-off + warm saturation + subtle hiss
      lpL += cutoff * (Math.tanh(sL * drive) - lpL);
      lpR += cutoff * (Math.tanh(sR * drive) - lpR);
      sL = lpL + (rnd() - 0.5) * hissAmp;
      sR = lpR + (rnd() - 0.5) * hissAmp;

      for (const dr of dropouts) {
        const dd = i - dr.pos;
        if (dd >= 0 && dd < dr.dur) {
          const dip =
            1 - Math.sin((dd / dr.dur) * Math.PI) * (0.55 + chaos * 0.4);
          if (dr.side === 0 || dr.side === 2) sL *= dip;
          if (dr.side === 1 || dr.side === 2) sR *= dip;
        }
      }

      outL[i] = sL;
      outR[i] = sR;
    }
    return [outL, outR];
  },

  // 2. Scratched 90s Discman / Aphex Bouncing-Ball Buffer Freeze
  cdSkip(srcCh, sr, chaos, rnd) {
    const len = srcCh[0].length;
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);

    const stepSamples = Math.round(sr * (0.14 - chaos * 0.06));
    const skipOdds = 0.14 + chaos * 0.48;
    const fadeLen = Math.min(48, Math.round(sr * 0.002));

    let inPos = 0;
    let outPos = 0;

    while (outPos < len && inPos < len) {
      if (rnd() < skipOdds) {
        const grainMs = 16 + rnd() * (115 - chaos * 60);
        const baseGrain = Math.max(128, Math.round((sr * grainMs) / 1000));
        const repeats = 3 + Math.floor(rnd() * (3 + chaos * 12));
        // Bouncing-ball shrink/pitch ramp on ~45% of stutters
        const bounce = rnd() < 0.48 ? (rnd() < 0.65 ? 0.88 : 1.12) : 1.0;
        const stereoSplit = rnd() < 0.35 * chaos;

        let curGrain = baseGrain;
        for (let r = 0; r < repeats && outPos < len; r++) {
          const gLen = Math.max(96, Math.round(curGrain));
          const pitch = baseGrain / gLen;
          for (let k = 0; k < gLen && outPos < len; k++) {
            const readIdx = inPos + k * pitch;
            const env =
              k < fadeLen
                ? k / fadeLen
                : k > gLen - fadeLen
                  ? (gLen - k) / fadeLen
                  : 1;
            outL[outPos] = readInterp(srcCh[0], readIdx) * env;
            const rIdx = stereoSplit ? inPos + (gLen - 1 - k) * pitch : readIdx;
            outR[outPos] = readInterp(srcCh[1], rIdx) * env;
            outPos++;
          }
          curGrain *= bounce;
        }
        // Advance playhead slightly so song keeps moving forward
        inPos += Math.round(baseGrain * (0.5 + rnd() * 1.2));
      } else {
        const chunk = Math.min(stepSamples, len - outPos, len - inPos);
        outL.set(srcCh[0].subarray(inPos, inPos + chunk), outPos);
        outR.set(srcCh[1].subarray(inPos, inPos + chunk), outPos);
        outPos += chunk;
        inPos += chunk;
      }
    }

    // Wrap remaining tail if needed
    while (outPos < len) {
      const copy = Math.min(len - outPos, srcCh[0].length);
      outL.set(srcCh[0].subarray(0, copy), outPos);
      outR.set(srcCh[1].subarray(0, copy), outPos);
      outPos += copy;
    }
    return [outL, outR];
  },

  // 3. Burroughs Magnetic Tape Cut-Up: slices audio into phrases, shuffles & flips
  tapeSplice(srcCh, sr, chaos, rnd) {
    const len = srcCh[0].length;
    const sliceDur = Math.max(
      Math.round(sr * 0.16),
      Math.round(sr * (0.72 - chaos * 0.46)),
    );
    const slices = [];
    for (let p = 0; p < len; p += sliceDur) {
      const end = Math.min(len, p + sliceDur);
      slices.push({ start: p, end, rev: false });
    }

    // Swap a chaos-scaled fraction of tape segments
    const swaps = Math.max(
      1,
      Math.round(slices.length * (0.25 + chaos * 0.75)),
    );
    for (let s = 0; s < swaps && slices.length > 1; s++) {
      const a = Math.floor(rnd() * slices.length);
      const b = Math.floor(rnd() * slices.length);
      const tmp = slices[a];
      slices[a] = slices[b];
      slices[b] = tmp;
    }

    // Reverse random segments (classic backwards tape splice)
    for (const sl of slices) {
      if (rnd() < 0.12 + chaos * 0.36) sl.rev = true;
    }

    const outL = new Float32Array(len);
    const outR = new Float32Array(len);
    const xfade = Math.min(160, Math.round(sr * 0.004));
    let wp = 0;

    for (const sl of slices) {
      const sLen = sl.end - sl.start;
      const thump = rnd() < 0.35 ? (rnd() - 0.5) * 0.18 * chaos : 0;
      for (let k = 0; k < sLen && wp < len; k++) {
        const si = sl.rev ? sl.end - 1 - k : sl.start + k;
        const fade =
          k < xfade ? k / xfade : k > sLen - xfade ? (sLen - k) / xfade : 1;
        const click = k < 12 ? thump * (1 - k / 12) : 0;
        outL[wp] = srcCh[0][si] * fade + click;
        outR[wp] = srcCh[1][si] * fade + click;
        wp++;
      }
    }
    return [outL, outR];
  },

  // 4. Haunted Pre-Echo EVP: reverse → multi-tap ghost echo + spectral ring shimmer → reverse!
  hauntedEvp(srcCh, sr, chaos, rnd) {
    const len = srcCh[0].length;
    const out = [new Float32Array(len), new Float32Array(len)];

    const d1 = Math.round(sr * (0.085 + rnd() * 0.09 + chaos * 0.12));
    const d2 = Math.round(d1 * 1.618);
    const fb = 0.38 + chaos * 0.42;
    const wet = 0.38 + chaos * 0.48;
    const spiritHz = 55 + rnd() * 140;
    const ringAmt = 0.08 + chaos * 0.28;

    for (let c = 0; c < 2; c++) {
      const src = srcCh[c];
      const rev = new Float32Array(len);
      for (let i = 0; i < len; i++) rev[i] = src[len - 1 - i];

      const buf1 = new Float32Array(d1);
      const buf2 = new Float32Array(d2);
      let p1 = 0,
        p2 = 0,
        lp = 0;

      for (let i = 0; i < len; i++) {
        const t1 = buf1[p1];
        const t2 = buf2[p2];
        const ghostMix = t1 * 0.65 + t2 * 0.55;
        lp += 0.35 * (ghostMix - lp); // darken ghost tails
        buf1[p1] = Math.tanh(rev[i] + lp * fb);
        buf2[p2] = Math.tanh(t1 * 0.7 + lp * fb * 0.85);
        p1 = (p1 + 1) % d1;
        p2 = (p2 + 1) % d2;

        // Subtle spectral EVP ring modulation on the ghost tail only!
        const carrier = Math.sin(
          ((i / sr) * spiritHz + c * 0.25) * Math.PI * 2,
        );
        const hauntedTail = lp * (1 - ringAmt + carrier * ringAmt);
        const combined = rev[i] * (1 - wet * 0.35) + hauntedTail * wet;
        // Write back un-reversed so pre-echo swells BEFORE every transient!
        out[c][len - 1 - i] = combined;
      }
    }
    return out;
  },

  // 5. Circuit-Bent Speak & Spell: LFO-swept sample-and-hold clock + bitfold
  circuitBend(srcCh, sr, chaos, rnd) {
    const len = srcCh[0].length;
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);

    const lfoRate = 0.8 + rnd() * 5.5;
    const baseHold = 2 + chaos * 26;
    const levels = Math.pow(2, clamp(11 - chaos * 8.2, 2.2, 12));
    const foldGain = 1 + chaos * 1.65;

    let holdCounter = 0;
    let heldL = 0,
      heldR = 0;

    for (let i = 0; i < len; i++) {
      if (holdCounter <= 0) {
        const t = i / sr;
        const lfo = 0.5 + 0.5 * Math.sin(t * lfoRate * Math.PI * 2);
        // Occasional clock-crystal glitch spike
        const spike = rnd() < 0.004 * chaos ? 3.5 : 1.0;
        holdCounter = Math.max(
          1,
          Math.round(baseHold * (0.35 + lfo * 1.4) * spike),
        );

        let vL = srcCh[0][i] * foldGain;
        let vR = srcCh[1][i] * foldGain;
        // Wavefold reflections past ±1
        if (vL > 1) vL = 2 - vL;
        else if (vL < -1) vL = -2 - vL;
        if (vR > 1) vR = 2 - vR;
        else if (vR < -1) vR = -2 - vR;

        heldL = Math.round(vL * levels) / levels;
        heldR = Math.round(vR * levels) / levels;
      }
      holdCounter--;
      outL[i] = heldL;
      outR[i] = heldR;
    }
    return [outL, outR];
  },

  // 6. Bitcrush Classic: warm log-style crush + decimation
  bitcrush(srcCh, sr, chaos, rnd) {
    return DSP.circuitBend(srcCh, sr, clamp(chaos * 0.85, 0.08, 1), rnd);
  },

  // 7. Chopped & Screwed: pitched-down syrup drag + DJ Screw double-up beat chops
  choppedScrewed(srcCh, sr, chaos, rnd) {
    const srcLen = srcCh[0].length;
    const pitchRatio = clamp(0.89 - chaos * 0.31, 0.54, 0.9); // pitched down!
    const outLen = Math.min(
      Math.round(sr * MAX_AUDIO_SECONDS),
      Math.round(srcLen / pitchRatio),
    );
    const slowL = new Float32Array(outLen);
    const slowR = new Float32Array(outLen);

    let subL = 0,
      subR = 0;
    for (let i = 0; i < outLen; i++) {
      const pos = i * pitchRatio;
      const sL = readInterp(srcCh[0], pos);
      const sR = readInterp(srcCh[1], pos);
      // Warm sub-bass shelf boost
      subL += 0.04 * (sL - subL);
      subR += 0.04 * (sR - subR);
      slowL[i] = sL + subL * (0.25 + chaos * 0.35);
      slowR[i] = sR + subR * (0.25 + chaos * 0.35);
    }

    // Apply DJ Screw double-back beat chops
    const beatSamples = Math.round(sr * (0.32 + rnd() * 0.22));
    const chopOdds = 0.12 + chaos * 0.42;
    const xfade = Math.min(220, Math.round(sr * 0.005));

    for (let b = beatSamples; b + beatSamples < outLen; b += beatSamples * 2) {
      if (rnd() < chopOdds) {
        // Copy previous beat into current beat with slight stereo lag ("chop")
        const lag = Math.round(sr * 0.018);
        for (let k = 0; k < beatSamples && b + k < outLen; k++) {
          const fade =
            k < xfade
              ? k / xfade
              : k > beatSamples - xfade
                ? (beatSamples - k) / xfade
                : 1;
          const prevIdx = Math.max(0, b - beatSamples + k);
          slowL[b + k] = slowL[b + k] * (1 - fade) + slowL[prevIdx] * fade;
          const rPrev = Math.max(0, prevIdx - lag);
          slowR[b + k] = slowR[b + k] * (1 - fade) + slowR[rPrev] * fade;
        }
      }
    }
    return [slowL, slowR];
  },

  // 8. 3am Shortwave Number Station: sweeping AM bandpass + heterodyne whistle + static fades
  shortwaveEvp(srcCh, sr, chaos, rnd) {
    const len = srcCh[0].length;
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);

    // State-variable bandpass filter
    let low = 0,
      band = 0;
    const q = 0.38 - chaos * 0.14;
    const whistleBase = 780 + rnd() * 1100;
    const driftRate = 0.22 + rnd() * 0.55;
    let whistlePhase = 0;
    let pink = 0;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const mono = (srcCh[0][i] + srcCh[1][i]) * 0.5;

      // Ionosphere fading envelope
      const carrierFade =
        0.55 +
        0.45 * Math.sin(t * driftRate * Math.PI * 2) * (0.4 + chaos * 0.6);

      // Sweeping resonant AM radio bandpass
      const centerHz =
        1150 + Math.sin(t * 0.45 * Math.PI * 2 + 1.2) * (350 + chaos * 450);
      const f = clamp(2 * Math.sin((Math.PI * centerHz) / sr), 0.04, 0.65);
      low += f * band;
      const high = mono - low - q * band;
      band += f * high;

      const radioVoice = Math.tanh(band * (1.8 + chaos * 2.4)) * carrierFade;

      // Subtle heterodyne carrier tuning whistle
      const wFreq =
        whistleBase + Math.sin(t * 0.31 * Math.PI * 2) * (40 + chaos * 260);
      whistlePhase += (wFreq / sr) * Math.PI * 2;
      const whistle =
        Math.sin(whistlePhase) *
        (0.012 + chaos * 0.045) *
        Math.max(0, Math.sin(t * 0.9));

      // Warm shortwave crackle/static rising when carrier dips
      const white = (rnd() - 0.5) * 2;
      pink = pink * 0.86 + white * 0.14;
      const crackle = rnd() < 0.0025 * (1 + chaos * 3) ? white * 0.35 : 0;
      const staticBed =
        (pink * (0.04 + chaos * 0.16) + crackle) * (1.25 - carrierFade * 0.6);

      const sig = radioVoice + whistle + staticBed;
      outL[i] = sig;
      outR[i] = sig * 0.96 + staticBed * 0.15;
    }
    return [outL, outR];
  },

  // 9. Dub Space-Echo Melt: stereo ping-pong tape delay spiraling into saturated self-oscillation
  echomelt(srcCh, sr, chaos, rnd) {
    const len = srcCh[0].length;
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);

    const baseDelay = Math.round(sr * (0.11 + rnd() * 0.22));
    const maxDelay = baseDelay + 512;
    const bufL = new Float32Array(maxDelay);
    const bufR = new Float32Array(maxDelay);
    const fb = 0.38 + chaos * 0.54; // up to ~0.92 self-oscillation!
    const wet = 0.28 + chaos * 0.54;
    const wowHz = 0.6 + rnd() * 1.8;
    const wowSamples = 8 + chaos * 85;

    let wp = 0;
    let filtL = 0,
      filtR = 0;

    for (let i = 0; i < len; i++) {
      const mod = Math.sin((i / sr) * wowHz * Math.PI * 2) * wowSamples;
      const dSamp = clamp(baseDelay + mod, 32, maxDelay - 4);
      let rp = wp - dSamp;
      if (rp < 0) rp += maxDelay;

      const dL = readInterp(bufL, rp);
      const dR = readInterp(bufR, rp);

      // Tape delay head darkening + cross-coupled ping-pong saturation
      filtL += 0.32 * (dL - filtL);
      filtR += 0.32 * (dR - filtR);

      bufL[wp] = Math.tanh((srcCh[0][i] + filtR * fb) * 1.08);
      bufR[wp] = Math.tanh((srcCh[1][i] * 0.85 + filtL * fb) * 1.08);
      wp = (wp + 1) % maxDelay;

      outL[i] = srcCh[0][i] * (1 - wet * 0.45) + filtL * wet;
      outR[i] = srcCh[1][i] * (1 - wet * 0.45) + filtR * wet;
    }
    return [outL, outR];
  },
};

// ── FFmpeg fallback ONLY for exotic audio containers Web Audio rejects ──
const CORE_BASE = "/ffmpeg";
let _ffmpeg = null;

async function mangleAudioFallbackFFmpeg(file, { rnd, chaos, onProgress }) {
  if (!_ffmpeg) {
    const { FFmpeg } = await import("@ffmpeg/ffmpeg");
    const ff = new FFmpeg();
    if (onProgress) ff.on("progress", ({ progress }) => onProgress(progress));
    const v = "0.12.6-esm";
    await ff.load({
      coreURL: `${CORE_BASE}/ffmpeg-core.js?v=${v}`,
      wasmURL: `${CORE_BASE}/ffmpeg-core.wasm?v=${v}`,
    });
    _ffmpeg = ff;
  }
  const { fetchFile } = await import("@ffmpeg/util");
  const inName = "in_" + file.name.replace(/[^\w.]/g, "_");
  const outName = "cursed.wav";
  const bits = Math.max(2, Math.round(9 - chaos * 6));
  const af = `vibrato=f=${(1 + rnd() * 3).toFixed(2)}:d=${(0.2 + chaos * 0.4).toFixed(2)},acrusher=bits=${bits}:mode=log`;
  await _ffmpeg.writeFile(inName, await fetchFile(file));
  try {
    await _ffmpeg.exec(["-t", "12", "-i", inName, "-af", af, outName]);
    const data = await _ffmpeg.readFile(outName);
    const blob = new Blob([data.buffer], { type: "audio/wav" });
    await _ffmpeg.deleteFile(inName).catch(() => {});
    await _ffmpeg.deleteFile(outName).catch(() => {});
    return { blob, type: "audio/wav", note: "tape-crushed" };
  } catch (e) {
    await _ffmpeg.deleteFile(inName).catch(() => {});
    throw new Error("audio mangle failed: " + e.message);
  }
}

/**
 * Mangle an audio file into something gloriously cursed.
 * Seed-locked & channel-aware so slider adjustments dial smoothly in ~25ms!
 */
export async function mangleAudio(
  file,
  { rnd, seed, chaos = 0.4, channel = "wild", onProgress } = {},
) {
  const recipeSeed =
    typeof seed === "number" && seed
      ? seed >>> 0
      : Math.floor((rnd ? rnd() : Math.random()) * 0xffffffff) >>> 0;

  try {
    onProgress?.(0.2);
    const { channels, sampleRate } = await decodeFileToChannels(file);
    onProgress?.(0.55);

    const pickRnd = forkRng(recipeSeed, 801);
    const pool = CHANNEL_POOLS[channel] || CHANNEL_POOLS.wild;
    const primary = pool[Math.floor(pickRnd() * pool.length)];

    let out = DSP[primary](
      channels,
      sampleRate,
      chaos,
      forkRng(recipeSeed, 902),
    );
    let note = EFFECT_LABELS[primary] || primary;

    // Compatible subtle secondary grit at high chaos
    if (
      chaos > 0.68 &&
      primary !== "circuitBend" &&
      primary !== "shortwaveEvp"
    ) {
      const secChaos = ((chaos - 0.68) / 0.32) * 0.42;
      out = DSP.tapeChew(out, sampleRate, secChaos, forkRng(recipeSeed, 953));
      note += " + tape-rot";
    }

    normalizeChannels(out);
    onProgress?.(0.9);
    const blob = encodeWavChannels(out, sampleRate);
    return { blob, type: "audio/wav", note };
  } catch {
    return mangleAudioFallbackFFmpeg(file, {
      rnd: forkRng(recipeSeed, 999),
      chaos,
      onProgress,
    });
  }
}
