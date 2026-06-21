// ===================================================================
// mutations.js — canvas-based image corruption (the primary path)
// ===================================================================
// For images, we decode to a canvas and apply pixel-level effects that
// preserve recognizability while producing artistic, shareable cursed
// output. The byte-mangler is reserved for high-chaos deep glitch.
//
// Approach: the cosmos picks presets from a deck (like audioMangle.js),
// so no two corruptions feel the same. Each preset is a pure function
// (ctx, w, h, rnd, chaos) that mutates the canvas in place.

function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
    img.src = url;
  });
}

// ── Pixel buffer helpers ──
function getPixels(ctx, w, h) { return ctx.getImageData(0, 0, w, h); }
function putPixels(ctx, d) { ctx.putImageData(d, 0, 0); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// ── THE PRESET DECK ──
// Each is (ctx, w, h, rnd, chaos) => void. Add new effects freely.
const EFFECTS = {
  // Invert — classic "negative" look. At low chaos, only partial invert.
  invert(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const t = 0.3 + chaos * 0.7; // partial→full invert
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i]     = d.data[i]     + (255 - 2 * d.data[i])     * t;
      d.data[i + 1] = d.data[i + 1] + (255 - 2 * d.data[i + 1]) * t;
      d.data[i + 2] = d.data[i + 2] + (255 - 2 * d.data[i + 2]) * t;
    }
    putPixels(ctx, d);
  },

  // Flip — horizontal or vertical mirror
  flip(ctx, w, h, rnd) {
    const img = getPixels(ctx, w, h);
    const tmp = document.createElement("canvas");
    tmp.width = w; tmp.height = h;
    tmp.getContext("2d").putImageData(img, 0, 0);
    ctx.save();
    if (rnd() < 0.5) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    else { ctx.translate(0, h); ctx.scale(1, -1); }
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
  },

  // RGB shift — split red/blue channels horizontally (chromatic aberration)
  rgbShift(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const shift = Math.max(1, Math.round(chaos * w * 0.12));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const rx = clamp(x + shift, 0, w - 1);
        const bx = clamp(x - shift, 0, w - 1);
        const ri = (y * w + rx) * 4;
        const bi = (y * w + bx) * 4;
        out.data[i]     = src.data[ri];      // R: shifted right
        out.data[i + 1] = src.data[i + 1];   // G: stays
        out.data[i + 2] = src.data[bi + 2];  // B: shifted left
        out.data[i + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // Chromatic split — full RGB channel separation with varying offsets
  chromaticSplit(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const rxShift = Math.round(chaos * w * 0.1 + rnd() * 6 - 3);
    const bxShift = Math.round(-chaos * w * 0.1 + rnd() * 6 - 3);
    for (let y = 0; y < h; y++) {
      const ryOff = Math.round(Math.sin(y * 0.05 + rnd() * 6) * chaos * 4);
      const byOff = Math.round(Math.cos(y * 0.05 + rnd() * 6) * chaos * 4);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const rx = clamp(x + rxShift + ryOff, 0, w - 1);
        const bx = clamp(x + bxShift + byOff, 0, w - 1);
        out.data[i]     = src.data[(y * w + rx) * 4];
        out.data[i + 1] = src.data[i + 1];
        out.data[i + 2] = src.data[(y * w + bx) * 4 + 2];
        out.data[i + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // Scan tear — slice random horizontal bands and shove them sideways
  scanTear(ctx, w, h, rnd, chaos) {
    const bands = 4 + Math.floor(chaos * 12);
    for (let b = 0; b < bands; b++) {
      const y = Math.floor(rnd() * h);
      const bh = 2 + Math.floor(rnd() * (h / 10));
      const shift = Math.round((rnd() - 0.5) * w * chaos * 0.8);
      const slice = ctx.getImageData(clamp(shift, -w, w), y, w, Math.min(bh, h - y));
      ctx.putImageData(slice, shift, y);
    }
  },

  // Glitch sort — sort pixel columns within horizontal bands by brightness
  glitchSort(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const bands = 4 + Math.floor(chaos * 20);
    const bandH = Math.max(4, Math.floor(h / bands));

    // Precompute brightness per row
    const brightness = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const off = i * 4;
      brightness[i] = src.data[off] * 0.299 + src.data[off + 1] * 0.587 + src.data[off + 2] * 0.114;
    }

    for (let band = 0; band < bands; band++) {
      const y0 = band * bandH;
      const y1 = Math.min(h, y0 + bandH);
      const threshold = 30 + rnd() * (chaos * 180);

      for (let y = y0; y < y1; y++) {
        const row = y * w;
        // Find contiguous bright/dark runs
        let runStart = -1;
        for (let x = 0; x <= w; x++) {
          const bright = x < w && brightness[row + x] > threshold;
          if (bright && runStart < 0) runStart = x;
          if ((!bright || x === w) && runStart >= 0) {
            // Sort this run
            const len = x - runStart;
            if (len > 1) {
              const vals = new Array(len);
              for (let j = 0; j < len; j++) {
                const si = (row + runStart + j) * 4;
                vals[j] = [
                  src.data[si], src.data[si + 1], src.data[si + 2], src.data[si + 3]
                ];
              }
              vals.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
              for (let j = 0; j < len; j++) {
                const di = (row + runStart + j) * 4;
                out.data[di]     = vals[j][0];
                out.data[di + 1] = vals[j][1];
                out.data[di + 2] = vals[j][2];
                out.data[di + 3] = vals[j][3];
              }
            }
            runStart = -1;
          }
          // Copy unsorted pixels
          if (x < w && !bright) {
            const di = (row + x) * 4;
            out.data[di]     = src.data[di];
            out.data[di + 1] = src.data[di + 1];
            out.data[di + 2] = src.data[di + 2];
            out.data[di + 3] = src.data[di + 3];
          }
        }
      }
    }
    putPixels(ctx, out);
  },

  // Pixel drift — push rows sideways using sine waves
  pixelDrift(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const amp = Math.round(chaos * w * 0.15);
    const freq = 0.01 + rnd() * 0.04;
    const phase = rnd() * Math.PI * 2;

    for (let y = 0; y < h; y++) {
      const dx = Math.round(Math.sin(y * freq + phase) * amp);
      for (let x = 0; x < w; x++) {
        const sx = clamp(x + dx, 0, w - 1);
        const si = (y * w + sx) * 4;
        const di = (y * w + x) * 4;
        out.data[di]     = src.data[si];
        out.data[di + 1] = src.data[si + 1];
        out.data[di + 2] = src.data[si + 2];
        out.data[di + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // Grain — add noise scaled by chaos
  grain(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const amount = Math.round(chaos * 80);
    for (let i = 0; i < d.data.length; i += 4) {
      const n = Math.round((rnd() - 0.5) * 2 * amount);
      d.data[i]     = clamp(d.data[i] + n, 0, 255);
      d.data[i + 1] = clamp(d.data[i + 1] + n, 0, 255);
      d.data[i + 2] = clamp(d.data[i + 2] + n, 0, 255);
    }
    putPixels(ctx, d);
  },

  // Solarize — invert pixels above threshold (overexposure look)
  solarize(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const threshold = Math.round(255 - chaos * 150);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
      if (v > threshold) {
        d.data[i]     = 255 - d.data[i];
        d.data[i + 1] = 255 - d.data[i + 1];
        d.data[i + 2] = 255 - d.data[i + 2];
      }
    }
    putPixels(ctx, d);
  },

  // Quantize — reduce color bit depth per channel (vga/8bit/cga vibes)
  quantize(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const bits = Math.max(1, Math.round(8 - chaos * 6)); // 8→2 bits
    const levels = 1 << bits;
    const factor = 255 / (levels - 1);
    for (let i = 0; i < d.data.length; i++) {
      if (i % 4 === 3) continue;
      d.data[i] = Math.round(Math.round(d.data[i] / factor) * factor);
    }
    putPixels(ctx, d);
  },

  // Posterize — poster-like banded look (fewer levels than quantize)
  posterize(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const levels = Math.max(2, Math.round(12 - chaos * 9)); // 12→3
    const step = 255 / (levels - 1);
    for (let i = 0; i < d.data.length; i++) {
      if (i % 4 === 3) continue;
      d.data[i] = Math.round(Math.round(d.data[i] / step) * step);
    }
    putPixels(ctx, d);
  },

  // Colour drain — desaturate partially or fully
  drain(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const t = 0.2 + chaos * 0.8;
    for (let i = 0; i < d.data.length; i += 4) {
      const gray = d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114;
      d.data[i]     = d.data[i]     + (gray - d.data[i])     * t;
      d.data[i + 1] = d.data[i + 1] + (gray - d.data[i + 1]) * t;
      d.data[i + 2] = d.data[i + 2] + (gray - d.data[i + 2]) * t;
    }
    putPixels(ctx, d);
  },

  // Hue warp — rotate hue by a random amount
  hueWarp(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const angle = rnd() * Math.PI * 2 * chaos;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    for (let i = 0; i < d.data.length; i += 4) {
      let r = d.data[i] / 255, g = d.data[i + 1] / 255, b = d.data[i + 2] / 255;
      // Simple hue rotation via matrix
      const rr = 0.299, rg = 0.587, rb = 0.114;
      const u = -0.14713, v = 0.615;
      const u2 = -0.28886, v2 = -0.51499;
      const y = rr * r + rg * g + rb * b;
      const cb = u * r + u2 * g + v * b;
      const cr = v * r + v2 * g + u * b;
      const cb2 = cb * cosA - cr * sinA;
      const cr2 = cb * sinA + cr * cosA;
      r = y + v * cr2 + u * cb2;
      g = y + v2 * cr2 + u2 * cb2;
      b = y + u * cr2 + v * cb2;
      d.data[i]     = clamp(Math.round(r * 255), 0, 255);
      d.data[i + 1] = clamp(Math.round(g * 255), 0, 255);
      d.data[i + 2] = clamp(Math.round(b * 255), 0, 255);
    }
    putPixels(ctx, d);
  },

  // Warp — bulge/pinch distortion at a random point
  warp(ctx, w, h, rnd, chaos) {
    const cx = w * (0.25 + rnd() * 0.5);
    const cy = h * (0.25 + rnd() * 0.5);
    const radius = Math.min(w, h) * (0.2 + chaos * 0.6);
    const strength = (chaos - 0.5) * 2; // -1 (pinch) to +1 (bulge), biased by chaos
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const di = (y * w + x) * 4;

        if (dist > radius || dist < 1) {
          out.data[di]     = src.data[di];
          out.data[di + 1] = src.data[di + 1];
          out.data[di + 2] = src.data[di + 2];
          out.data[di + 3] = src.data[di + 3];
        } else {
          const t = dist / radius;
          const factor = Math.sin(t * Math.PI * 0.5) * (1 - t);
          const sx = clamp(Math.round(x + dx * factor * strength), 0, w - 1);
          const sy = clamp(Math.round(y + dy * factor * strength), 0, h - 1);
          const si = (sy * w + sx) * 4;
          out.data[di]     = src.data[si];
          out.data[di + 1] = src.data[si + 1];
          out.data[di + 2] = src.data[si + 2];
          out.data[di + 3] = 255;
        }
      }
    }
    putPixels(ctx, out);
  },
};

const EFFECT_NAMES = Object.keys(EFFECTS);

/**
 * Apply canvas-based mutations to an image blob. This is the PRIMARY image
 * corruption path — byte-mangling is only layered on top at high chaos.
 *
 * @param {Blob} blob — raw image blob
 * @param {string} type — MIME type
 * @param {object} opts
 * @param {Function} opts.rnd — seeded cosmos RNG
 * @param {number} opts.chaos — 0..1 chaos amount
 * @returns {{ blob: Blob, mutations: string[] }}
 */
export async function mutateImage(blob, type, { rnd, chaos } = {}) {
  let img;
  try { img = await loadImage(blob); } catch { return { blob, mutations: [] }; }

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  if (!canvas.width || !canvas.height) return { blob, mutations: [] };
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);

  // Mutation count scales with chaos: 1 at rest → up to 3 at max
  const count = chaos < 0.3 ? 1 : chaos < 0.7 ? (rnd() < chaos ? 2 : 1) : 2 + Math.floor(rnd() * 2);
  const fired = [];

  for (let n = 0; n < count; n++) {
    // Avoid repeating the same effect
    const available = EFFECT_NAMES.filter(e => !fired.includes(e));
    if (!available.length) break;
    const name = available[Math.floor(rnd() * available.length)];
    try { EFFECTS[name](ctx, canvas.width, canvas.height, rnd, chaos); fired.push(name); }
    catch { /* tainted canvas / other error — skip */ }
  }

  if (!fired.length) return { blob, mutations: [] };

  const outType = type === "image/png" ? "image/png" : "image/jpeg";
  const outBlob = await new Promise((r) => canvas.toBlob(r, outType, 0.9));
  return { blob: outBlob || blob, mutations: fired };
}

// Keep the old export name for backward compat (used as bonus layer at high chaos)
export { mutateImage as maybeMutateImage };
