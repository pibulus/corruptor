// ===================================================================
// sonify.js — "hear an image" (the Aphex-Twin trick)
// ===================================================================
// Adapted from alexadam/img-encode (MIT). Additive synthesis: each image
// COLUMN maps to a slice of time, each ROW to a frequency (top = high pitch),
// and a pixel's BRIGHTNESS sets that sine's volume. Sum the sines per column
// → a WAV. Play that WAV through a spectrogram and the image reappears.
//
// We downscale to a manageable grid first (summing N sines per sample over a
// full-res photo is O(samples × height) and would hang the tab).

import { encodeWav } from "./wav.js";

const SAMPLE_RATE = 44100;
const MAX_FREQ = 12000; // top of the image lands here; bottom near 0
const GRID_W = 256; // time resolution (columns)
const GRID_H = 160; // frequency bins (rows)

function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("could not decode image"));
    };
    img.src = url;
  });
}

/**
 * Turn an image file into a WAV blob whose spectrogram IS the image.
 * `seconds` controls the clip length. Returns { blob, type, seconds }.
 */
export async function sonifyImage(file, { seconds = 4 } = {}) {
  const img = await loadImage(file);

  // draw downscaled into an offscreen canvas, read pixels
  const canvas = document.createElement("canvas");
  canvas.width = GRID_W;
  canvas.height = GRID_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, GRID_W, GRID_H);
  const { data } = ctx.getImageData(0, 0, GRID_W, GRID_H);

  // precompute each row's frequency (top row = high pitch)
  const C = MAX_FREQ / GRID_H;
  const rowFreq = new Float32Array(GRID_H);
  for (let y = 0; y < GRID_H; y++) rowFreq[y] = C * (GRID_H - y);

  const numSamples = Math.round(SAMPLE_RATE * seconds);
  const samplesPerCol = numSamples / GRID_W;
  const out = new Float32Array(numSamples);
  const twoPiOverSr = (2 * Math.PI) / SAMPLE_RATE;
  let peak = 0;

  for (let x = 0; x < numSamples; x++) {
    const col = Math.min(GRID_W - 1, Math.floor(x / samplesPerCol));
    let acc = 0;
    for (let y = 0; y < GRID_H; y++) {
      const i = (y * GRID_W + col) * 4;
      // brightness 0..1, squared so bright pixels dominate (more contrast)
      const bright = (data[i] + data[i + 1] + data[i + 2]) / 765;
      if (bright < 0.06) continue; // skip near-black → cleaner, faster
      const vol = bright * bright;
      acc += vol * Math.cos(rowFreq[y] * twoPiOverSr * x);
    }
    out[x] = acc;
    const a = Math.abs(acc);
    if (a > peak) peak = a;
  }

  // normalize to full scale
  if (peak > 0) {
    const k = 0.98 / peak;
    for (let x = 0; x < numSamples; x++) out[x] *= k;
  }

  return { blob: encodeWav(out, SAMPLE_RATE), type: "audio/wav", seconds };
}
