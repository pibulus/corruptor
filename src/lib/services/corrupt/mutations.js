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

import { mangle } from "./mangle.js";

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
      reject(new Error("decode"));
    };
    img.src = url;
  });
}

// ── Pixel buffer helpers ──
function getPixels(ctx, w, h) {
  return ctx.getImageData(0, 0, w, h);
}
function putPixels(ctx, d) {
  ctx.putImageData(d, 0, 0);
}
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// ── 2D Simplex noise (Ashima/webgl-noise algorithm, ported to plain JS) ──
// Ported from the GLSL `snoise` in collidingScopes/liquid-logo
// (fragment-shader.glsl, MIT) — organic blob noise instead of a sine grid,
// so displacement fields feel like flowing liquid rather than a wave pool.
// Kept self-contained (no deps) since this is the only place it's used.
const _grad3 = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0, 1],
  [0, -1],
];
function makeSimplex2D(rnd) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const F2 = 0.5 * (Math.sqrt(3) - 1);
  const G2 = (3 - Math.sqrt(3)) / 6;

  return function snoise2(xin, yin) {
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = xin - X0;
    const y0 = yin - Y0;

    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;

    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;

    const ii = i & 255;
    const jj = j & 255;
    const gi0 = perm[ii + perm[jj]] % 12;
    const gi1 = perm[ii + i1 + perm[jj + j1]] % 12;
    const gi2 = perm[ii + 1 + perm[jj + 1]] % 12;

    let n0 = 0,
      n1 = 0,
      n2 = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      t0 *= t0;
      n0 = t0 * t0 * (_grad3[gi0][0] * x0 + _grad3[gi0][1] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      t1 *= t1;
      n1 = t1 * t1 * (_grad3[gi1][0] * x1 + _grad3[gi1][1] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      t2 *= t2;
      n2 = t2 * t2 * (_grad3[gi2][0] * x2 + _grad3[gi2][1] * y2);
    }
    return 70 * (n0 + n1 + n2); // roughly -1..1
  };
}

// ── THE PRESET DECK ──
// Each is (ctx, w, h, rnd, chaos) => void. Add new effects freely.
const EFFECTS = {
  // Invert — negative look. Low chaos inverts a single channel (trippy colour
  // wash, structure intact); high chaos goes full negative. NOTE: never blend
  // toward the negative — the linear midpoint is flat gray (kills the image).
  invert(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const channel = chaos > 0.7 ? -1 : (rnd() * 3) | 0; // -1 = all three
    for (let i = 0; i < d.data.length; i += 4) {
      if (channel < 0) {
        d.data[i] = 255 - d.data[i];
        d.data[i + 1] = 255 - d.data[i + 1];
        d.data[i + 2] = 255 - d.data[i + 2];
      } else {
        d.data[i + channel] = 255 - d.data[i + channel];
      }
    }
    putPixels(ctx, d);
  },

  // Flip — horizontal or vertical mirror
  flip(ctx, w, h, rnd) {
    const img = getPixels(ctx, w, h);
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    tmp.getContext("2d").putImageData(img, 0, 0);
    ctx.save();
    if (rnd() < 0.5) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    } // horizontal
    else {
      ctx.translate(0, h);
      ctx.scale(1, -1);
    } // vertical
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
  },

  // RGB shift — split red/blue channels horizontally (chromatic aberration)
  rgbShift(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const dx = Math.max(1, Math.round(chaos * w * 0.12));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const rx = Math.min(w - 1, Math.max(0, x + dx));
        const bx = Math.min(w - 1, Math.max(0, x - dx));
        out.data[i] = src.data[(y * w + rx) * 4]; // R shifted +
        out.data[i + 1] = src.data[i + 1]; // G stays
        out.data[i + 2] = src.data[(y * w + bx) * 4 + 2]; // B shifted -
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
        out.data[i] = src.data[(y * w + rx) * 4];
        out.data[i + 1] = src.data[i + 1];
        out.data[i + 2] = src.data[(y * w + bx) * 4 + 2];
        out.data[i + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // Scan tear — slice random horizontal bands and shove them sideways,
  // wrapping around so no blank edges appear (paint the band twice, offset by ±w)
  scanTear(ctx, w, h, rnd, chaos) {
    const bands = 4 + Math.floor(chaos * 12);
    for (let b = 0; b < bands; b++) {
      const y = Math.floor(rnd() * h);
      const bh = 2 + Math.floor(rnd() * (h / 10));
      const shift = Math.round((rnd() - 0.5) * w * (0.08 + chaos * 0.7));
      if (!shift) continue;
      const band = ctx.getImageData(0, y, w, Math.min(bh, h - y));
      ctx.putImageData(band, shift, y);
      ctx.putImageData(band, shift + (shift > 0 ? -w : w), y);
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
      brightness[i] =
        src.data[off] * 0.299 +
        src.data[off + 1] * 0.587 +
        src.data[off + 2] * 0.114;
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
            // Sort this run (len 1 runs must still be copied or they'd
            // become transparent holes in the fresh output buffer)
            const len = x - runStart;
            if (len > 0) {
              const vals = new Array(len);
              for (let j = 0; j < len; j++) {
                const si = (row + runStart + j) * 4;
                vals[j] = [
                  src.data[si],
                  src.data[si + 1],
                  src.data[si + 2],
                  src.data[si + 3],
                ];
              }
              vals.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
              for (let j = 0; j < len; j++) {
                const di = (row + runStart + j) * 4;
                out.data[di] = vals[j][0];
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
            out.data[di] = src.data[di];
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
        out.data[di] = src.data[si];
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
      d.data[i] = clamp(d.data[i] + n, 0, 255);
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
        d.data[i] = 255 - d.data[i];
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
      const gray =
        d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114;
      d.data[i] = d.data[i] + (gray - d.data[i]) * t;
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
      let r = d.data[i] / 255,
        g = d.data[i + 1] / 255,
        b = d.data[i + 2] / 255;
      // Simple hue rotation via matrix
      const rr = 0.299,
        rg = 0.587,
        rb = 0.114;
      const u = -0.14713,
        v = 0.615;
      const u2 = -0.28886,
        v2 = -0.51499;
      const y = rr * r + rg * g + rb * b;
      const cb = u * r + u2 * g + v * b;
      const cr = v * r + v2 * g + u * b;
      const cb2 = cb * cosA - cr * sinA;
      const cr2 = cb * sinA + cr * cosA;
      r = y + v * cr2 + u * cb2;
      g = y + v2 * cr2 + u2 * cb2;
      b = y + u * cr2 + v * cb2;
      d.data[i] = clamp(Math.round(r * 255), 0, 255);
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
    // random pinch or bulge, always strong enough to see — the old
    // (chaos - 0.5) * 2 formula was ~zero exactly at mid chaos
    const strength = (rnd() < 0.5 ? -1 : 1) * (0.35 + chaos * 0.65);
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const di = (y * w + x) * 4;

        if (dist > radius || dist < 1) {
          out.data[di] = src.data[di];
          out.data[di + 1] = src.data[di + 1];
          out.data[di + 2] = src.data[di + 2];
          out.data[di + 3] = src.data[di + 3];
        } else {
          const t = dist / radius;
          const factor = Math.sin(t * Math.PI * 0.5) * (1 - t);
          const sx = clamp(Math.round(x + dx * factor * strength), 0, w - 1);
          const sy = clamp(Math.round(y + dy * factor * strength), 0, h - 1);
          const si = (sy * w + sx) * 4;
          out.data[di] = src.data[si];
          out.data[di + 1] = src.data[si + 1];
          out.data[di + 2] = src.data[si + 2];
          out.data[di + 3] = 255;
        }
      }
    }
    putPixels(ctx, out);
  },
  pixelSort(ctx, w, h, rnd, chaos = 0.5) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    // threshold drops with chaos so dark images still get sorted runs
    const threshold = 100 + Math.floor(rnd() * 80) - chaos * 70;

    function getBrightness(x, y) {
      const idx = (y * w + x) * 4;
      return (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
    }

    function sortCol(col, start, end) {
      const run = [];
      for (let y = start; y < end; y++) {
        const i = (y * w + col) * 4;
        run.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
      }
      run.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
      for (let y = start; y < end; y++) {
        const i = (y * w + col) * 4;
        const p = run[y - start];
        data[i] = p[0];
        data[i + 1] = p[1];
        data[i + 2] = p[2];
        data[i + 3] = p[3];
      }
    }

    const step = w > 1000 ? 2 : 1;
    for (let x = 0; x < w; x += step) {
      let y = 0;
      while (y < h) {
        while (y < h && getBrightness(x, y) < threshold) y++;
        let start = y;
        while (y < h && getBrightness(x, y) >= threshold) y++;
        let end = y;
        if (start < end - 1) {
          sortCol(x, start, end);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  },
  retroDither(ctx, w, h, rnd, _chaos, input = {}) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // A collection of nostalgic 4-color palettes (Game Boy, Matrix neon, Amber, Cyberpunk, Monochrome)
    const PALETTES = [
      // Game Boy classic green
      [
        [15, 56, 15],
        [48, 98, 48],
        [139, 172, 15],
        [155, 188, 15],
      ],
      // CRT Matrix neon green
      [
        [0, 10, 0],
        [0, 80, 0],
        [0, 160, 0],
        [50, 255, 50],
      ],
      // Amber CRT terminal
      [
        [10, 5, 0],
        [100, 50, 0],
        [180, 90, 0],
        [255, 150, 0],
      ],
      // Cyberpunk (dark blue, hot pink, neon cyan, bright white)
      [
        [10, 10, 30],
        [220, 0, 110],
        [0, 220, 220],
        [245, 245, 245],
      ],
      // Monochrome paper (retro Mac / BBS)
      [
        [0, 0, 0],
        [70, 70, 70],
        [170, 170, 170],
        [255, 255, 255],
      ],
    ];

    // Synth routing: Mouse X + moon phase void pull selects the color palette!
    const dx = (input.x || 0) / (input.viewW || w || 1);
    const voidPull = input.voidPull || 0;
    const paletteIndex =
      Math.floor((dx + voidPull * 0.45) * PALETTES.length) % PALETTES.length;
    const palette = PALETTES[paletteIndex >= 0 ? paletteIndex : 0];

    // Synth routing: Mouse Y controls color dither separation/spread!
    const dy = (input.y || 0) / (input.viewH || h || 1);
    const spread = 20 + dy * 120;

    const BAYER_4X4 = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5],
    ];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        // Bayer offset with spread
        const bayerVal = BAYER_4X4[y % 4][x % 4] / 16.0 - 0.5;
        const gray = Math.max(
          0,
          Math.min(255, (r + g + b) / 3 + bayerVal * spread),
        );

        // Map to 4 color steps
        const index = Math.max(0, Math.min(3, Math.round(gray / 85.0)));
        const col = palette[index];

        data[i] = col[0];
        data[i + 1] = col[1];
        data[i + 2] = col[2];
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  },
  shimmer(ctx, w, h, rnd, chaos = 0.5, input = {}) {
    const src = ctx.getImageData(0, 0, w, h);
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    tmp.getContext("2d").putImageData(src, 0, 0);

    ctx.clearRect(0, 0, w, h);

    // Synth routing: Mouse X controls wave frequency!
    const dx = (input.x || 0) / (input.viewW || w || 1);
    const frequency = 0.005 + dx * 0.08;

    // Synth routing: Mouse Y controls wave amplitude (height)!
    const dy = (input.y || 0) / (input.viewH || h || 1);
    const amplitude = (2 + dy * 45) * (0.5 + (input.voidPull || 0));

    const phase = rnd() * Math.PI * 2;

    const step = 2; // slice height
    const voidPull = input.voidPull || 0;

    for (let y = 0; y < h; y += step) {
      // FM Synthesis: Moon phase void pull acts as an LFO phase-modulator index
      const fmModulator = Math.sin(y * 0.004 + phase * 1.6) * voidPull * 8;
      let shift = Math.sin(y * frequency + phase + fmModulator) * amplitude;

      // occasional scanline tear
      if (rnd() < 0.04) {
        shift += (rnd() - 0.5) * w * 0.25 * chaos;
      }
      ctx.drawImage(tmp, 0, y, w, step, shift, y, w, step);
    }
  },
  asciiMatrix(ctx, w, h, rnd, _chaos, input = {}) {
    const src = ctx.getImageData(0, 0, w, h);
    const data = src.data;

    ctx.fillStyle = "#0a0a0f"; // pure void/occult black background
    ctx.fillRect(0, 0, w, h);

    // Synth routing: Mouse Y controls ASCII font density / cell grid size!
    const dy = (input.y || 0) / (input.viewH || h || 1);
    const cellSize = Math.round(6 + dy * 18); // 6px (high-res) to 24px (blocky ANSI)

    const cols = Math.floor(w / cellSize);
    const rows = Math.floor(h / cellSize);

    // Raided Glyph Sets: Mouse Y selects the visual theme
    const GLYPH_SETS = [
      " ░▒▓█", // blocks
      " .:-=+*#%@", // classic
      " .,;:clodxkO0KXNWM", // retro
      " ▁▂▃▄▅▆▇█", // shades
      " ◦▫▪■", // geometric
      " ♡♥", // hearts
      " ░▒▓█†‡ψ⛧☾△▽◇◯☠", // occult
    ];
    const glyphSetIndex =
      Math.floor(dy * GLYPH_SETS.length) % GLYPH_SETS.length;
    const glyphs = GLYPH_SETS[glyphSetIndex >= 0 ? glyphSetIndex : 0];

    ctx.font = `bold ${cellSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;

    // Synth routing: Mouse X + Moon void pull sweeps color modes
    const dx = (input.x || 0) / (input.viewW || w || 1);
    const MODES = [
      "color",
      "green",
      "amber",
      "vaporwave",
      "vampire",
      "cyberpunk",
      "fire",
    ];
    const modeIndex =
      Math.floor((dx + (input.voidPull || 0) * 0.45) * MODES.length) %
      MODES.length;
    let selectedMode = MODES[modeIndex >= 0 ? modeIndex : 0];

    // Modifier keys act as instant overrides
    if (input.shift) selectedMode = "green";
    else if (input.alt) selectedMode = "amber";

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = Math.min(w - 1, Math.floor((c + 0.5) * cellSize));
        const py = Math.min(h - 1, Math.floor((r + 0.5) * cellSize));
        const i = (py * w + px) * 4;

        const R = data[i];
        const G = data[i + 1];
        const B = data[i + 2];
        const A = data[i + 3];

        if (A === 0) continue; // transparent

        const gray = (R + G + B) / 3;
        const charIdx = Math.floor((gray / 255) * (glyphs.length - 1));
        const char = glyphs[charIdx];

        if (selectedMode === "green") {
          const bright = 45 + Math.sin((c + r) * 0.8) * 18;
          ctx.fillStyle = `hsl(132, 100%, ${bright}%)`;
        } else if (selectedMode === "amber") {
          const bright = 45 + Math.sin((c + r) * 0.8) * 18;
          ctx.fillStyle = `hsl(38, 100%, ${bright * 0.8}%)`;
        } else if (selectedMode === "vaporwave") {
          const progress = r / rows;
          const hue = 280 + progress * 80;
          const sat = 80 + Math.sin((c + r) * 0.3) * 15;
          const bright = 55 + Math.sin(c * 0.4) * 15;
          ctx.fillStyle = `hsl(${hue}, ${sat}%, ${bright}%)`;
        } else if (selectedMode === "vampire") {
          const progress = (c + r) / (cols + rows || 1);
          const sat = 90 + Math.sin(progress * 6) * 10;
          const bright = 20 + Math.sin(progress * 8) * 25;
          ctx.fillStyle = `hsl(0, ${sat}%, ${bright}%)`;
        } else if (selectedMode === "cyberpunk") {
          const progress = (c + r) / (cols + rows || 1);
          const hue = 320 - progress * 140;
          ctx.fillStyle = `hsl(${hue}, 100%, 60%)`;
        } else if (selectedMode === "fire") {
          const hue = 60 - (r * 60) / (rows || 1);
          const sat = 100 - (r * 20) / (rows || 1);
          ctx.fillStyle = `hsl(${hue}, ${sat}%, 55%)`;
        } else {
          ctx.fillStyle = `rgb(${R}, ${G}, ${B})`;
        }
        ctx.fillText(char, c * cellSize, r * cellSize + cellSize * 0.85);
      }
    }
  },
  jpegChunky(ctx, w, h, rnd, chaos = 0.5, input = {}) {
    const src = ctx.getImageData(0, 0, w, h);
    const data = src.data;

    // Synth routing: Mouse X controls downsampling block scale!
    const dx = (input.x || 0) / (input.viewW || w || 1);
    const blockSize = Math.round(4 + dx * 28); // 4px to 32px

    const cols = Math.floor(w / blockSize);
    const rows = Math.floor(h / blockSize);

    // Synth routing: Mouse Y + battery decay control block corrupt odds!
    const dy = (input.y || 0) / (input.viewH || h || 1);
    const decay = input.decay || 0;
    const blockGlitchOdds = 0.02 + dy * 0.4 + decay * 0.25;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rnd() < blockGlitchOdds) {
          const bx = c * blockSize;
          const by = r * blockSize;

          const roll = rnd();
          if (roll < 0.4) {
            // average colors (downsample)
            let sumR = 0,
              sumG = 0,
              sumB = 0,
              count = 0;
            for (let dy = 0; dy < blockSize; dy++) {
              for (let dx = 0; dx < blockSize; dx++) {
                const px = bx + dx;
                const py = by + dy;
                if (px < w && py < h) {
                  const idx = (py * w + px) * 4;
                  sumR += data[idx];
                  sumG += data[idx + 1];
                  sumB += data[idx + 2];
                  count++;
                }
              }
            }
            const avgR = Math.round(sumR / count);
            const avgG = Math.round(sumG / count);
            const avgB = Math.round(sumB / count);

            for (let dy = 0; dy < blockSize; dy++) {
              for (let dx = 0; dx < blockSize; dx++) {
                const px = bx + dx;
                const py = by + dy;
                if (px < w && py < h) {
                  const idx = (py * w + px) * 4;
                  data[idx] = avgR;
                  data[idx + 1] = avgG;
                  data[idx + 2] = avgB;
                }
              }
            }
          } else if (roll < 0.7) {
            // color shift / invert block
            const rOffset = (rnd() - 0.5) * 120 * chaos;
            const gOffset = (rnd() - 0.5) * 120 * chaos;
            const bOffset = (rnd() - 0.5) * 120 * chaos;
            for (let dy = 0; dy < blockSize; dy++) {
              for (let dx = 0; dx < blockSize; dx++) {
                const px = bx + dx;
                const py = by + dy;
                if (px < w && py < h) {
                  const idx = (py * w + px) * 4;
                  data[idx] = Math.max(0, Math.min(255, data[idx] + rOffset));
                  data[idx + 1] = Math.max(
                    0,
                    Math.min(255, data[idx + 1] + gOffset),
                  );
                  data[idx + 2] = Math.max(
                    0,
                    Math.min(255, data[idx + 2] + bOffset),
                  );
                }
              }
            }
          } else {
            // block duplication / copy neighbor
            const sourceCol = Math.max(
              0,
              Math.min(cols - 1, c + (rnd() < 0.5 ? -1 : 1)),
            );
            const sbx = sourceCol * blockSize;
            for (let dy = 0; dy < blockSize; dy++) {
              for (let dx = 0; dx < blockSize; dx++) {
                const px = bx + dx;
                const py = by + dy;
                const spx = sbx + dx;
                if (px < w && py < h && spx < w) {
                  const idx = (py * w + px) * 4;
                  const sIdx = (py * w + spx) * 4;
                  data[idx] = data[sIdx];
                  data[idx + 1] = data[sIdx + 1];
                  data[idx + 2] = data[sIdx + 2];
                }
              }
            }
          }
        }
      }
    }
    ctx.putImageData(src, 0, 0);
  },
  feedbackLoops(ctx, w, h, rnd, chaos, input = {}) {
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tCtx = tmp.getContext("2d");
    tCtx.drawImage(ctx.canvas, 0, 0);

    const steps = 3 + Math.floor(chaos * 8);
    const scale = 0.95 - chaos * 0.08;
    const angle = (rnd() - 0.5) * 0.15 * chaos;
    const opacity = 0.4 + chaos * 0.45;
    const voidPull = input.voidPull || 0;

    const blendModes = [
      "source-over",
      "difference",
      "screen",
      "color-dodge",
      "multiply",
    ];
    const modeIdx = Math.floor(rnd() * blendModes.length);
    ctx.globalCompositeOperation = blendModes[modeIdx];

    ctx.save();
    for (let i = 0; i < steps; i++) {
      ctx.globalAlpha = opacity * Math.pow(0.85, i);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(angle + voidPull * 0.05);
      ctx.scale(scale, scale);
      ctx.translate(-w / 2, -h / 2);
      ctx.drawImage(tmp, 0, 0);
    }
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1.0;
  },
  liquidDisplace(ctx, w, h, rnd, chaos, input = {}) {
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    const srcData = src.data;
    const outData = out.data;

    const dx = (input.x || 0) / (input.viewW || w || 1);
    const dy = (input.y || 0) / (input.viewH || h || 1);
    const voidPull = input.voidPull || 0;

    const frequency = 0.01 + dx * 0.05;
    const amplitude = (5 + dy * 40) * (1 + voidPull);

    const phaseR = rnd() * Math.PI * 2;
    const phaseG = rnd() * Math.PI * 2;
    const phaseB = rnd() * Math.PI * 2;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;

        const offsetXR = Math.sin(y * frequency + phaseR) * amplitude;
        const offsetYR = Math.cos(x * frequency + phaseR) * amplitude;

        const offsetXG =
          Math.sin(y * (frequency * 1.2) + phaseG) * (amplitude * 0.9);
        const offsetYG =
          Math.cos(x * (frequency * 0.8) + phaseG) * (amplitude * 0.9);

        const offsetXB =
          Math.sin(y * (frequency * 0.7) + phaseB) * (amplitude * 1.1);
        const offsetYB =
          Math.cos(x * (frequency * 1.3) + phaseB) * (amplitude * 1.1);

        const rx = Math.min(w - 1, Math.max(0, Math.round(x + offsetXR)));
        const ry = Math.min(h - 1, Math.max(0, Math.round(y + offsetYR)));
        const rIdx = (ry * w + rx) * 4;

        const gx = Math.min(w - 1, Math.max(0, Math.round(x + offsetXG)));
        const gy = Math.min(h - 1, Math.max(0, Math.round(y + offsetYG)));
        const gIdx = (gy * w + gx) * 4;

        const bx = Math.min(w - 1, Math.max(0, Math.round(x + offsetXB)));
        const by = Math.min(h - 1, Math.max(0, Math.round(y + offsetYB)));
        const bIdx = (by * w + bx) * 4;

        outData[i] = srcData[rIdx];
        outData[i + 1] = srcData[gIdx + 1];
        outData[i + 2] = srcData[bIdx + 2];
        outData[i + 3] = srcData[i + 3];
      }
    }
    ctx.putImageData(out, 0, 0);
  },
  // Liquid melt — simplex-noise-driven pixel displacement (liquidDisplace's
  // organic cousin: blob noise instead of sine waves, so it flows like
  // molten metal instead of rippling like a wave pool). Ported technique
  // from collidingScopes/liquid-logo's applyNoiseDistortion, minus WebGL —
  // runs straight on the 2D canvas buffer like every other effect here.
  liquidMelt(ctx, w, h, rnd, chaos, input = {}) {
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    const srcData = src.data;
    const outData = out.data;
    const snoise2 = makeSimplex2D(rnd);

    // Synth routing: mouse X sets noise frequency (tight ripples <-> big blobs)
    const dxIn = (input.x || 0) / (input.viewW || w || 1);
    const freq = 0.006 + dxIn * 0.02;
    // Mouse Y + void pull set displacement amplitude — dying moon melts harder
    const dyIn = (input.y || 0) / (input.viewH || h || 1);
    const voidPull = input.voidPull || 0;
    const amp = (10 + dyIn * 50 + chaos * 40) * (1 + voidPull * 0.5);

    const t = rnd() * 100; // per-channel time offsets so RGB melt out of sync
    const scale = 1 / Math.max(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const nx = x * scale;
        const ny = y * scale;

        const nR = snoise2(nx * (1 / freq) * 0.02 + t, ny * (1 / freq) * 0.02);
        const nG = snoise2(
          nx * (1 / freq) * 0.02 + t + 31.7,
          ny * (1 / freq) * 0.02 + 17.3,
        );
        const nB = snoise2(
          nx * (1 / freq) * 0.02 + t + 71.1,
          ny * (1 / freq) * 0.02 + 53.9,
        );

        const rx = clamp(Math.round(x + nR * amp), 0, w - 1);
        const ry = clamp(Math.round(y + nR * amp * 0.7), 0, h - 1);
        const gx = clamp(Math.round(x + nG * amp), 0, w - 1);
        const gy = clamp(Math.round(y + nG * amp * 0.7), 0, h - 1);
        const bx = clamp(Math.round(x + nB * amp), 0, w - 1);
        const by = clamp(Math.round(y + nB * amp * 0.7), 0, h - 1);

        outData[i] = srcData[(ry * w + rx) * 4];
        outData[i + 1] = srcData[(gy * w + gx) * 4 + 1];
        outData[i + 2] = srcData[(by * w + bx) * 4 + 2];
        outData[i + 3] = srcData[i + 3];
      }
    }
    ctx.putImageData(out, 0, 0);
  },

  recursiveSort(ctx, w, h, rnd, chaos) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    function getBrightness(x, y) {
      const idx = (y * w + x) * 4;
      return (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
    }

    function sortRow(y, startX, endX) {
      const run = [];
      for (let x = startX; x < endX; x++) {
        const i = (y * w + x) * 4;
        run.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
      }
      run.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
      for (let x = startX; x < endX; x++) {
        const i = (y * w + x) * 4;
        const p = run[x - startX];
        data[i] = p[0];
        data[i + 1] = p[1];
        data[i + 2] = p[2];
        data[i + 3] = p[3];
      }
    }

    function sortCol(x, startY, endY) {
      const run = [];
      for (let y = startY; y < endY; y++) {
        const i = (y * w + x) * 4;
        run.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
      }
      run.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
      for (let y = startY; y < endY; y++) {
        const i = (y * w + x) * 4;
        const p = run[y - startY];
        data[i] = p[0];
        data[i + 1] = p[1];
        data[i + 2] = p[2];
        data[i + 3] = p[3];
      }
    }

    function sortBlock(bx, by, bw, bh, depth) {
      if (depth > 4 || bw < 16 || bh < 16) return;

      let sum = 0;
      const sampleCount = 10;
      for (let s = 0; s < sampleCount; s++) {
        const sx = bx + Math.floor(rnd() * bw);
        const sy = by + Math.floor(rnd() * bh);
        sum += getBrightness(Math.min(w - 1, sx), Math.min(h - 1, sy));
      }
      const avg = sum / sampleCount;

      const sortThreshold = (90 + (5 - depth) * 15) * (1 - chaos * 0.45);

      if (avg > sortThreshold) {
        const sortDirection = rnd() < 0.5;
        if (sortDirection) {
          for (let y = by; y < by + bh; y += 2) {
            if (y >= h) break;
            sortRow(y, bx, Math.min(w, bx + bw));
          }
        } else {
          for (let x = bx; x < bx + bw; x += 2) {
            if (x >= w) break;
            sortCol(x, by, Math.min(h, by + bh));
          }
        }
      }

      const hw = Math.floor(bw / 2);
      const hh = Math.floor(bh / 2);
      sortBlock(bx, by, hw, hh, depth + 1);
      sortBlock(bx + hw, by, hw, hh, depth + 1);
      sortBlock(bx, by + hh, hw, hh, depth + 1);
      sortBlock(bx + hw, by + hh, hw, hh, depth + 1);
    }

    sortBlock(0, 0, w, h, 0);
    ctx.putImageData(imgData, 0, 0);
  },
};

const EFFECT_NAMES = Object.keys(EFFECTS);

// Shared with videoMangle.js — the per-frame video loop draws from this same
// deck (its own cheap subset; heavy per-pixel effects are too slow at 24fps).
export { EFFECTS };

// ── TIERED DECK — which effects the cosmos may draw at a given chaos ──
// Subtle keeps the image clearly itself (gentle wonk). Medium bends it but you
// still know what you're looking at. Drastic re-styles the whole frame — only
// on the table past ~55 chaos so a low slider never nukes recognizability.
const TIERS = {
  subtle: [
    "grain",
    "drain",
    "rgbShift",
    "pixelDrift",
    "quantize",
    "hueWarp",
    "solarize",
  ],
  medium: [
    "chromaticSplit",
    "scanTear",
    "glitchSort",
    "pixelSort",
    "warp",
    "flip",
    "jpegChunky",
    "shimmer",
    "posterize",
    "feedbackLoops",
    "liquidDisplace",
    "liquidMelt",
  ],
  drastic: ["invert", "asciiMatrix", "retroDither", "recursiveSort"],
};

function pickEffects(rnd, chaos) {
  const pool = [...TIERS.subtle];
  if (chaos >= 0.25) pool.push(...TIERS.medium);
  if (chaos >= 0.55) pool.push(...TIERS.drastic);
  const count = chaos > 0.85 ? 3 : chaos > 0.45 && rnd() < chaos ? 2 : 1;
  const picks = [];
  let guard = 0;
  while (picks.length < count && guard++ < 16) {
    const name = pool[(rnd() * pool.length) | 0];
    if (!picks.includes(name)) picks.push(name);
  }
  return picks;
}

/**
 * The PRIMARY image corruption path: decode → tiered canvas effects → encode,
 * then (past deep-glitch chaos) true databending on the JPEG re-encode with a
 * decode-check so the output is ALWAYS a renderable image. Byte-mangling the
 * original file is the caller's fallback for images that won't decode at all.
 *
 * @param {Blob} blob — raw image blob
 * @param {string} type — source MIME type
 * @param {object} opts — { rnd, chaos (0..1), input (synth-routing context) }
 * @returns {{ blob: Blob, mutations: string[], databent: boolean }}
 */
export async function corruptImage(
  blob,
  type,
  { rnd, chaos = 0.4, input = {} } = {},
) {
  const img = await loadImage(blob); // throws → caller falls back to byte path
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  if (!canvas.width || !canvas.height) throw new Error("empty image");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);

  const fired = [];
  for (const name of pickEffects(rnd, chaos)) {
    try {
      EFFECTS[name](ctx, canvas.width, canvas.height, rnd, chaos, input);
      fired.push(name);
    } catch {
      /* skip a mutation that throws (e.g. tainted canvas) */
    }
  }

  // Encode. JPEG quality decays with chaos (authentic crunch); PNG inputs stay
  // PNG below deep-glitch so transparency survives a gentle wonk.
  const deep = chaos > 0.55;
  const outType = type === "image/png" && !deep ? "image/png" : "image/jpeg";
  const quality = 0.92 - chaos * 0.35;
  let out = await new Promise((r) => canvas.toBlob(r, outType, quality));
  if (!out) throw new Error("encode failed");

  // Deep glitch: byte-mangle the JPEG re-encode (JPEGs smear beautifully where
  // PNG/WebP just die). Halve intensity until it still decodes — never ship a
  // broken-image icon.
  let databent = false;
  if (deep && outType === "image/jpeg") {
    let bendI = 0.0015 + (chaos - 0.55) * 0.018;
    for (let attempt = 0; attempt < 3 && !databent; attempt++) {
      const bytes = new Uint8Array(await out.arrayBuffer());
      mangle(bytes, "image/jpeg", bendI);
      const bent = new Blob([bytes], { type: "image/jpeg" });
      try {
        await loadImage(bent);
        out = bent;
        databent = true;
      } catch {
        bendI /= 2;
      }
    }
  }

  return { blob: out, mutations: fired, databent };
}

/**
 * Bonus-mutation path kept for cross-talk callers (e.g. text→image render):
 * odds scale with chaos, silently no-ops on undecodable input.
 */
export async function maybeMutateImage(blob, type, { rnd, chaos, input } = {}) {
  const odds = 0.15 + chaos * 0.85;
  if (rnd() > odds) return { blob, mutations: [] };

  let img;
  try {
    img = await loadImage(blob);
  } catch {
    return { blob, mutations: [] };
  }

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  if (!canvas.width || !canvas.height) return { blob, mutations: [] };
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);

  const fired = [];
  const count = chaos > 0.85 ? 3 : chaos > 0.5 && rnd() < chaos ? 2 : 1;
  for (let n = 0; n < count; n++) {
    const name = EFFECT_NAMES[Math.floor(rnd() * EFFECT_NAMES.length)];
    if (fired.includes(name)) continue;
    try {
      EFFECTS[name](ctx, canvas.width, canvas.height, rnd, chaos, input);
      fired.push(name);
    } catch {
      /* skip a mutation that throws (e.g. tainted canvas) */
    }
  }

  if (!fired.length) return { blob, mutations: [] };

  const outType = type === "image/png" ? "image/png" : "image/jpeg";
  const outBlob = await new Promise((r) => canvas.toBlob(r, outType, 0.9));
  return { blob: outBlob || blob, mutations: fired };
}

// Keep the old export name for backward compat
export { maybeMutateImage as mutateImage };
