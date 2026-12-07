// ===================================================================
// mutations.js — canvas-based image corruption & databend engine
// ===================================================================
// Built for two things simultaneously:
//   1. Every preset looks like genuine glitch / zine / tape / circuit-bent art
//      (zero flat "2005 photo filter" duds).
//   2. Recipes are SEED-LOCKED with forked RNG streams per layer, so dragging
//      the chaos slider smoothly dials the EXACT effect from subtle wonk (0)
//      to glorious ruin (99), while "re-curse" deals a fresh recipe.

import { mangle, setRng } from "./mangle.js";
import { forkRng } from "./entropy.js";

const MAX_WORK_DIM = 1500;
const MAX_HIRES_DIM = 3000;

export const IMAGE_CHANNELS = [
  { id: "wild", label: "◎ wild" },
  { id: "analog", label: "▤ tape / crt" },
  { id: "print", label: "▒ zine / dither" },
  { id: "melt", label: "≈ melt / sort" },
  { id: "databend", label: "⟁ databend" },
];

const CHANNEL_POOLS = {
  analog: ["vhsTracking", "crtScan", "chromaticSplit", "scanTear", "shimmer"],
  print: ["risoPrint", "xeroxPunk", "retroDither", "asciiMatrix"],
  melt: [
    "pixelSort",
    "slitSmear",
    "liquidMelt",
    "sliceCollage",
    "feedbackLoops",
  ],
  databend: ["jpegChunky", "bitplaneXor", "glitchSort", "scanTear"],
};
CHANNEL_POOLS.wild = [
  ...CHANNEL_POOLS.analog,
  ...CHANNEL_POOLS.print,
  ...CHANNEL_POOLS.melt,
  "jpegChunky",
  "bitplaneXor",
  "glitchSort",
];

// Curated secondary accents that complement each primary effect instead of
// turning two full-screen shaders into muddy soup.
const COMPATIBLE_ACCENTS = {
  vhsTracking: ["scanTear", "chromaticSplit", "sliceCollage"],
  crtScan: ["rgbShift", "scanTear", "shimmer"],
  chromaticSplit: ["scanTear", "pixelSort", "slitSmear", "vhsTracking"],
  scanTear: ["chromaticSplit", "pixelSort", "jpegChunky", "bitplaneXor"],
  shimmer: ["chromaticSplit", "crtScan", "feedbackLoops"],
  risoPrint: ["scanTear", "sliceCollage", "shimmer"],
  xeroxPunk: ["sliceCollage", "scanTear", "rgbShift"],
  retroDither: ["scanTear", "rgbShift", "sliceCollage"],
  asciiMatrix: ["scanTear", "rgbShift"],
  pixelSort: ["chromaticSplit", "scanTear", "vhsTracking", "sliceCollage"],
  slitSmear: ["chromaticSplit", "scanTear", "rgbShift"],
  liquidMelt: ["chromaticSplit", "scanTear", "bitplaneXor"],
  sliceCollage: ["chromaticSplit", "vhsTracking", "pixelSort", "xeroxPunk"],
  feedbackLoops: ["chromaticSplit", "scanTear", "rgbShift"],
  jpegChunky: ["scanTear", "chromaticSplit", "glitchSort"],
  bitplaneXor: ["scanTear", "rgbShift", "jpegChunky"],
  glitchSort: ["chromaticSplit", "jpegChunky", "scanTear"],
};

const EFFECT_LABELS = {
  vhsTracking: "vhs tape-eat",
  crtScan: "trinitron sync",
  chromaticSplit: "prism split",
  scanTear: "scan tear",
  shimmer: "fm wave",
  risoPrint: "risograph zine",
  xeroxPunk: "xerox flyer",
  retroDither: "retro dither",
  asciiMatrix: "ansi matrix",
  pixelSort: "pixel drip",
  slitSmear: "scanner smear",
  liquidMelt: "simplex melt",
  sliceCollage: "cut-up collage",
  feedbackLoops: "droste feedback",
  jpegChunky: "macroblock rot",
  bitplaneXor: "circuit-bent xor",
  glitchSort: "band sort",
  rgbShift: "rgb fringe",
};

const BAYER_8X8 = [
  [0, 48, 12, 60, 3, 51, 15, 63],
  [32, 16, 44, 28, 35, 19, 47, 31],
  [8, 56, 4, 52, 11, 59, 7, 55],
  [40, 24, 36, 20, 43, 27, 39, 23],
  [2, 50, 14, 62, 1, 49, 13, 61],
  [34, 18, 46, 30, 33, 17, 45, 29],
  [10, 58, 6, 54, 9, 57, 5, 53],
  [42, 26, 38, 22, 41, 25, 37, 21],
];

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

function getPixels(ctx, w, h) {
  return ctx.getImageData(0, 0, w, h);
}
function putPixels(ctx, d) {
  ctx.putImageData(d, 0, 0);
}
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ── 2D Simplex noise (Ashima/webgl-noise algorithm, zero deps) ──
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
    return 70 * (n0 + n1 + n2);
  };
}

// ── THE CURATED EFFECT DECK ──
const EFFECTS = {
  // 1. VHS Tracking / Tape Eat — crisp luma + heavy horizontal chroma bleed,
  //    line-by-line sync jitter, interlaced scanlines & head-switching snow bars.
  vhsTracking(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const sd = src.data;
    const od = out.data;

    const chromaShift = Math.max(2, Math.round((0.008 + chaos * 0.045) * w));
    const chromaLagY = Math.max(1, Math.round(chaos * 4));
    const syncPhase = rnd() * Math.PI * 2;
    const tearCount = 1 + Math.floor(chaos * 2.6);
    const tears = [];
    // Always put one classic head-switching bar near the bottom edge
    tears.push({
      y: Math.floor(h * (0.86 + rnd() * 0.1)),
      bh: Math.max(6, Math.round(h * (0.025 + chaos * 0.06))),
      shear: (rnd() < 0.5 ? -1 : 1) * w * (0.04 + chaos * 0.18),
    });
    for (let t = 1; t < tearCount; t++) {
      tears.push({
        y: Math.floor(rnd() * h * 0.82),
        bh: Math.max(4, Math.round(h * (0.015 + chaos * 0.05 * rnd()))),
        shear: (rnd() < 0.5 ? -1 : 1) * w * (0.03 + chaos * 0.22 * rnd()),
      });
    }

    for (let y = 0; y < h; y++) {
      // Base horizontal tape flutter + occasional line jitter
      let jitter =
        Math.sin(y * 0.035 + syncPhase) * (1.5 + chaos * 6) +
        (rnd() < 0.08 + chaos * 0.18 ? (rnd() - 0.5) * chaos * w * 0.03 : 0);

      let inTear = 0;
      for (const tr of tears) {
        const dy = y - tr.y;
        if (dy >= 0 && dy < tr.bh) {
          const env = Math.sin((dy / tr.bh) * Math.PI);
          jitter += tr.shear * env;
          inTear = Math.max(inTear, env);
        }
      }

      const jx = Math.round(jitter);
      const cy = clamp(y - chromaLagY, 0, h - 1);
      const scanDim = y % 2 === 1 ? 0.92 - chaos * 0.1 : 1.0;

      for (let x = 0; x < w; x++) {
        const di = (y * w + x) * 4;
        const lx = clamp(x + jx, 0, w - 1);
        const li = (y * w + lx) * 4;

        // Luma from sharp pixel
        const Y = sd[li] * 0.299 + sd[li + 1] * 0.587 + sd[li + 2] * 0.114;

        // Chroma averaged across a smeared horizontal window (authentic VHS bandwidth)
        const cx1 = clamp(lx - chromaShift, 0, w - 1);
        const cx2 = clamp(lx - (chromaShift >> 1), 0, w - 1);
        const ci1 = (cy * w + cx1) * 4;
        const ci2 = (cy * w + cx2) * 4;

        const rCh = (sd[ci1] + sd[ci2]) * 0.5;
        const gCh = (sd[ci1 + 1] + sd[ci2 + 1]) * 0.5;
        const bCh = (sd[ci1 + 2] + sd[ci2 + 2]) * 0.5;
        const cY = rCh * 0.299 + gCh * 0.587 + bCh * 0.114;

        const satBoost = 1.15 + chaos * 0.35;
        let R = (Y + (rCh - cY) * satBoost) * scanDim;
        let G = (Y + (gCh - cY) * satBoost) * scanDim;
        let B = (Y + (bCh - cY) * satBoost) * scanDim;

        // Tracking bar snow specks
        if (inTear > 0.2 && rnd() < inTear * (0.18 + chaos * 0.45)) {
          const snow = 170 + rnd() * 85;
          R = snow;
          G = snow * (0.9 + rnd() * 0.1);
          B = 255;
        }

        od[di] = clamp(R | 0, 0, 255);
        od[di + 1] = clamp(G | 0, 0, 255);
        od[di + 2] = clamp(B | 0, 0, 255);
        od[di + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // 2. Risograph / Punk Zine Two-Plate Misregistration
  risoPrint(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const sd = src.data;
    const od = out.data;

    // [paperRGB, darkInkRGB, accentInkRGB]
    const RISO_DECK = [
      [
        [247, 240, 226],
        [24, 34, 124],
        [255, 42, 122],
      ], // Indigo + Fluoro Pink on Cream
      [
        [14, 12, 22],
        [0, 232, 214],
        [255, 38, 158],
      ], // Cyber Teal + Hot Magenta on Void
      [
        [242, 234, 216],
        [20, 24, 28],
        [255, 72, 16],
      ], // Black + Blood Orange on Newsprint
      [
        [15, 18, 16],
        [57, 255, 20],
        [182, 66, 255],
      ], // Acid Green + Ultraviolet on Charcoal
      [
        [245, 238, 228],
        [18, 92, 118],
        [245, 158, 11],
      ], // Petrol Teal + Marigold on Warm Paper
      [
        [22, 12, 18],
        [255, 56, 86],
        [250, 226, 95],
      ], // Crimson + Sulfur Yellow on Dark Plum
    ];
    const [paper, inkA, inkB] = RISO_DECK[Math.floor(rnd() * RISO_DECK.length)];
    const isDarkPaper = paper[0] < 60;

    // Plate misregistration grows smoothly with chaos
    const angle = rnd() * Math.PI * 2;
    const shift = Math.max(
      1,
      Math.round((0.003 + chaos * 0.028) * Math.min(w, h)),
    );
    const dx = Math.round(Math.cos(angle) * shift);
    const dy = Math.round(Math.sin(angle) * shift);
    const dotScale = chaos > 0.65 ? 2 : 1;
    const mixWet = Math.min(1, 0.55 + chaos * 0.55);

    for (let y = 0; y < h; y++) {
      const by = Math.floor(y / dotScale) & 7;
      for (let x = 0; x < w; x++) {
        const bx = Math.floor(x / dotScale) & 7;
        const bayer = BAYER_8X8[by][bx] / 64 - 0.5;
        const grain = (rnd() - 0.5) * (0.14 + chaos * 0.22);

        // Plate A samples shifted (-dx, -dy) — carries structure/shadows
        const ax = clamp(x - dx, 0, w - 1);
        const ay = clamp(y - dy, 0, h - 1);
        const ai = (ay * w + ax) * 4;
        const lumA =
          (sd[ai] * 0.299 + sd[ai + 1] * 0.587 + sd[ai + 2] * 0.114) / 255;

        // Plate B samples shifted (+dx, +dy) — carries warmth / mid-highlights
        const cx = clamp(x + dx, 0, w - 1);
        const cy = clamp(y + dy, 0, h - 1);
        const ci = (cy * w + cx) * 4;
        const warmth = clamp(
          (sd[ci] - sd[ci + 2]) / 255 +
            0.45 * (1 - Math.abs(lumA - 0.55) * 1.6),
          0,
          1,
        );

        const densityA = isDarkPaper ? lumA : 1 - lumA;
        const densityB = warmth * (0.55 + chaos * 0.45);

        const hitA =
          densityA + bayer * 0.55 + grain > 0.42
            ? clamp(densityA * 1.25, 0, 1)
            : 0;
        const hitB =
          densityB - bayer * 0.55 + grain > 0.36
            ? clamp(densityB * 1.2, 0, 1)
            : 0;

        let r = paper[0];
        let g = paper[1];
        let b = paper[2];

        if (isDarkPaper) {
          // Additive screen-like fluorescent inks on dark card
          r = clamp(r + inkA[0] * hitA * 0.88 + inkB[0] * hitB * 0.85, 0, 255);
          g = clamp(g + inkA[1] * hitA * 0.88 + inkB[1] * hitB * 0.85, 0, 255);
          b = clamp(b + inkA[2] * hitA * 0.88 + inkB[2] * hitB * 0.85, 0, 255);
        } else {
          // Subtractive multiply-like spot inks on warm paper
          r = r * (1 - hitA * (1 - inkA[0] / 255) * 0.92);
          g = g * (1 - hitA * (1 - inkA[1] / 255) * 0.92);
          b = b * (1 - hitA * (1 - inkA[2] / 255) * 0.92);

          r = r * (1 - hitB * (1 - inkB[0] / 255) * 0.85);
          g = g * (1 - hitB * (1 - inkB[1] / 255) * 0.85);
          b = b * (1 - hitB * (1 - inkB[2] / 255) * 0.85);
        }

        const di = (y * w + x) * 4;
        od[di] = clamp(Math.round(sd[di] * (1 - mixWet) + r * mixWet), 0, 255);
        od[di + 1] = clamp(
          Math.round(sd[di + 1] * (1 - mixWet) + g * mixWet),
          0,
          255,
        );
        od[di + 2] = clamp(
          Math.round(sd[di + 2] * (1 - mixWet) + b * mixWet),
          0,
          255,
        );
        od[di + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // 3. Xerox Punk — 9th-generation photocopier flyer toner crush & roller grit
  xeroxPunk(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const data = d.data;
    const snoise2 = makeSimplex2D(rnd);

    // Classic punk flyer stocks: Hot Pink, Toxic Acid, Stark Newsprint, Sulfur Yellow, Cyber Cyan
    const STOCKS = [
      { paper: [255, 58, 146], toner: [14, 10, 16] },
      { paper: [238, 232, 218], toner: [18, 15, 14] },
      { paper: [57, 255, 90], toner: [10, 16, 12] },
      { paper: [250, 214, 48], toner: [20, 14, 18] },
      { paper: [16, 14, 22], toner: [0, 245, 235] },
    ];
    const stock = STOCKS[Math.floor(rnd() * STOCKS.length)];

    // Drum-roller vertical scratch columns
    const scratches = new Float32Array(w);
    const numScratches = 3 + Math.floor(chaos * 14);
    for (let s = 0; s < numScratches; s++) {
      const sx = Math.floor(rnd() * w);
      scratches[sx] = (rnd() < 0.6 ? 1 : -1) * (0.25 + chaos * 0.55);
    }

    const contrast = 1.6 + chaos * 4.2;
    const threshShift = (chaos - 0.45) * 0.16;
    const wet = Math.min(1, 0.5 + chaos * 0.65);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const lum =
          (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;

        const blotch = snoise2(x * 0.008, y * 0.008) * (0.08 + chaos * 0.2);
        const grit = (rnd() - 0.5) * (0.12 + chaos * 0.32);
        const bayer = (BAYER_8X8[y & 7][x & 7] / 64 - 0.5) * 0.22;

        const v =
          (lum - 0.5 + threshShift + blotch + grit + bayer + scratches[x]) *
            contrast +
          0.5;
        const ink = clamp(1 - v, 0, 1);

        const r = stock.paper[0] + (stock.toner[0] - stock.paper[0]) * ink;
        const g = stock.paper[1] + (stock.toner[1] - stock.paper[1]) * ink;
        const b = stock.paper[2] + (stock.toner[2] - stock.paper[2]) * ink;

        data[i] = clamp(Math.round(data[i] * (1 - wet) + r * wet), 0, 255);
        data[i + 1] = clamp(
          Math.round(data[i + 1] * (1 - wet) + g * wet),
          0,
          255,
        );
        data[i + 2] = clamp(
          Math.round(data[i + 2] * (1 - wet) + b * wet),
          0,
          255,
        );
      }
    }
    putPixels(ctx, d);
  },

  // 4. CRT Trinitron Scan — subpixel RGB phosphor mask + scanlines + H-sync slip
  crtScan(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const sd = src.data;
    const od = out.data;

    const phase = rnd() * Math.PI * 2;
    const syncBandY = rnd() * h;
    const syncBandH = h * (0.08 + chaos * 0.24);
    const grilleStrength = 0.16 + chaos * 0.34;
    const scanDark = 0.18 + chaos * 0.36;
    const chromaPx = Math.max(1, Math.round((0.002 + chaos * 0.012) * w));

    for (let y = 0; y < h; y++) {
      // H-sync hold wave + localized sync-slip bulge
      let hSlip = Math.sin(y * 0.02 + phase) * chaos * w * 0.012;
      const distSync = Math.abs(y - syncBandY);
      if (distSync < syncBandH) {
        const env = Math.cos((distSync / syncBandH) * Math.PI * 0.5);
        hSlip += env * env * chaos * w * 0.14;
      }
      const dx = Math.round(hSlip);
      const scanMult = y % 3 === 2 ? 1 - scanDark : 1.06;

      // Subtle CRT tube vignette per row
      const ny = (y / h) * 2 - 1;

      for (let x = 0; x < w; x++) {
        const nx = (x / w) * 2 - 1;
        const vig = clamp(
          1 - (nx * nx + ny * ny) * (0.12 + chaos * 0.18),
          0.35,
          1,
        );

        const rx = clamp(x + dx + chromaPx, 0, w - 1);
        const gx = clamp(x + dx, 0, w - 1);
        const bx = clamp(x + dx - chromaPx, 0, w - 1);

        let r = sd[(y * w + rx) * 4];
        let g = sd[(y * w + gx) * 4 + 1];
        let b = sd[(y * w + bx) * 4 + 2];

        // Subpixel aperture grille triad (R / G / B vertical stripes)
        const sub = x % 3;
        if (sub === 0) {
          r *= 1 + grilleStrength;
          g *= 1 - grilleStrength * 0.45;
          b *= 1 - grilleStrength * 0.45;
        } else if (sub === 1) {
          g *= 1 + grilleStrength;
          r *= 1 - grilleStrength * 0.45;
          b *= 1 - grilleStrength * 0.45;
        } else {
          b *= 1 + grilleStrength;
          r *= 1 - grilleStrength * 0.45;
          g *= 1 - grilleStrength * 0.45;
        }

        const di = (y * w + x) * 4;
        od[di] = clamp(Math.round(r * scanMult * vig), 0, 255);
        od[di + 1] = clamp(Math.round(g * scanMult * vig), 0, 255);
        od[di + 2] = clamp(Math.round(b * scanMult * vig), 0, 255);
        od[di + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // 5. Slit Smear — broken flatbed scanner freezing & dragging pixel slices
  slitSmear(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = new Uint8ClampedArray(src.data);
    const vertical = rnd() < 0.45;
    const zones = 2 + Math.floor(chaos * 4);

    for (let z = 0; z < zones; z++) {
      const wavePhase = rnd() * Math.PI * 2;
      const waveFreq = 0.015 + rnd() * 0.035;
      const waveAmp = (4 + chaos * 36) * (rnd() < 0.5 ? 1 : -1);

      if (vertical) {
        // Freeze a horizontal row and smear it downward with wavy drift
        const startY = Math.floor(rnd() * h * 0.8);
        const smearLen = Math.max(
          8,
          Math.floor(h * (0.05 + chaos * 0.28 * (0.4 + rnd() * 0.6))),
        );
        const x0 = rnd() < 0.35 ? 0 : Math.floor(rnd() * w * 0.5);
        const x1 =
          x0 === 0 && rnd() < 0.5
            ? w
            : Math.min(w, x0 + Math.floor(w * (0.25 + rnd() * 0.65)));

        for (let dy = 0; dy < smearLen && startY + dy < h; dy++) {
          const y = startY + dy;
          const t = dy / smearLen;
          const blend = Math.sin(t * Math.PI); // smooth entry/exit feather
          const wobble = Math.round(
            Math.sin(dy * waveFreq + wavePhase) * waveAmp * t,
          );
          for (let x = x0; x < x1; x++) {
            const sx = clamp(x + wobble, 0, w - 1);
            const si = (startY * w + sx) * 4;
            const di = (y * w + x) * 4;
            out[di] = Math.round(out[di] * (1 - blend) + src.data[si] * blend);
            out[di + 1] = Math.round(
              out[di + 1] * (1 - blend) + src.data[si + 1] * blend,
            );
            out[di + 2] = Math.round(
              out[di + 2] * (1 - blend) + src.data[si + 2] * blend,
            );
          }
        }
      } else {
        // Freeze a vertical column and drag it sideways like a stuck carriage
        const startX = Math.floor(rnd() * w * 0.8);
        const smearLen = Math.max(
          8,
          Math.floor(w * (0.05 + chaos * 0.3 * (0.4 + rnd() * 0.6))),
        );
        const y0 = rnd() < 0.35 ? 0 : Math.floor(rnd() * h * 0.55);
        const y1 =
          y0 === 0 && rnd() < 0.5
            ? h
            : Math.min(h, y0 + Math.floor(h * (0.2 + rnd() * 0.65)));

        for (let dx = 0; dx < smearLen && startX + dx < w; dx++) {
          const x = startX + dx;
          const t = dx / smearLen;
          const blend = Math.sin(t * Math.PI);
          const wobble = Math.round(
            Math.sin(dx * waveFreq + wavePhase) * waveAmp * t,
          );
          for (let y = y0; y < y1; y++) {
            const sy = clamp(y + wobble, 0, h - 1);
            const si = (sy * w + startX) * 4;
            const di = (y * w + x) * 4;
            out[di] = Math.round(out[di] * (1 - blend) + src.data[si] * blend);
            out[di + 1] = Math.round(
              out[di + 1] * (1 - blend) + src.data[si + 1] * blend,
            );
            out[di + 2] = Math.round(
              out[di + 2] * (1 - blend) + src.data[si + 2] * blend,
            );
          }
        }
      }
    }

    src.data.set(out);
    putPixels(ctx, src);
  },

  // 6. Slice Collage — visual William Burroughs scissor cut-up on the canvas
  sliceCollage(ctx, w, h, rnd, chaos) {
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    tmp.getContext("2d").drawImage(ctx.canvas, 0, 0);

    const cuts = 3 + Math.floor(chaos * 11);
    for (let c = 0; c < cuts; c++) {
      const isStrip = rnd() < 0.6;
      const cw = isStrip
        ? Math.floor(w * (0.35 + rnd() * 0.6))
        : Math.floor(w * (0.12 + rnd() * 0.32));
      const ch = isStrip
        ? Math.floor(h * (0.03 + rnd() * 0.12))
        : Math.floor(h * (0.12 + rnd() * 0.35));
      const sx = Math.floor(rnd() * Math.max(1, w - cw));
      const sy = Math.floor(rnd() * Math.max(1, h - ch));

      const maxShiftX = w * (0.03 + chaos * 0.22);
      const maxShiftY = h * (0.02 + chaos * 0.14);
      const dx = clamp(
        Math.round(sx + (rnd() - 0.5) * 2 * maxShiftX),
        0,
        Math.max(0, w - cw),
      );
      const dy = clamp(
        Math.round(sy + (rnd() - 0.5) * 2 * maxShiftY),
        0,
        Math.max(0, h - ch),
      );

      ctx.save();
      const roll = rnd();
      if (roll < 0.25 && chaos > 0.3) {
        ctx.globalCompositeOperation = "difference";
        ctx.globalAlpha = 0.55 + chaos * 0.35;
      } else if (roll < 0.5) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.65;
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.92;
      }
      ctx.drawImage(tmp, sx, sy, cw, ch, dx, dy, cw, ch);
      ctx.restore();
    }
  },

  // 7. Bitplane XOR — hardware video-synth bitwise corruption in tonal bands
  bitplaneXor(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const data = d.data;
    const shiftA = 2 + Math.floor(rnd() * 3); // 2..4
    const shiftB = 1 + Math.floor(rnd() * 3);
    const maskBits = Math.round(32 + chaos * 160) & 0xf8;
    const bandCenter = 60 + rnd() * 140;
    const bandHalf = 20 + chaos * 95;
    const chanMask = 1 + Math.floor(rnd() * 6); // 1..6 bitmask of R/G/B

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const lum = (data[i] + data[i + 1] + data[i + 2]) * 0.3333;
        const dist = Math.abs(lum - bandCenter);
        if (dist < bandHalf) {
          const strength = (1 - dist / bandHalf) * (0.45 + chaos * 0.55);
          const pattern = (((x >> shiftA) ^ (y >> shiftB)) * 19) & maskBits;
          if (chanMask & 1)
            data[i] = Math.round(
              data[i] * (1 - strength) + (data[i] ^ pattern) * strength,
            );
          if (chanMask & 2)
            data[i + 1] = Math.round(
              data[i + 1] * (1 - strength) +
                (data[i + 1] ^ ((pattern >> 1) & 0xff)) * strength,
            );
          if (chanMask & 4)
            data[i + 2] = Math.round(
              data[i + 2] * (1 - strength) +
                (data[i + 2] ^ ((pattern << 1) & 0xff)) * strength,
            );
        }
      }
    }
    putPixels(ctx, d);
  },

  // 8. Pixel Sort — Kim Asendorf interval sorting (vertical drips or wind streaks)
  //    Smoothly controlled by chaos: tiny highlight drips at low chaos → huge
  //    liquid cascades at high chaos.
  pixelSort(ctx, w, h, rnd, chaos = 0.5) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const horizontal = rnd() < 0.35;
    const reverseSort = rnd() < 0.35;

    // Interval window widens smoothly with chaos
    const loThresh = Math.max(8, Math.round(135 - chaos * 110));
    const hiThresh = Math.min(252, Math.round(215 + chaos * 36));
    const maxRun = Math.max(
      8,
      Math.round((0.03 + Math.pow(chaos, 1.3) * 0.55) * (horizontal ? w : h)),
    );

    const luma = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) {
      const idx = p * 4;
      luma[p] =
        (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
    }

    const dir = reverseSort ? -1 : 1;

    if (!horizontal) {
      for (let x = 0; x < w; x++) {
        const colJitter = Math.round((rnd() - 0.5) * 24);
        const lo = clamp(loThresh + colJitter, 4, 245);
        let y = 0;
        while (y < h) {
          while (y < h && (luma[y * w + x] < lo || luma[y * w + x] > hiThresh))
            y++;
          const start = y;
          const limit = Math.min(h, start + maxRun);
          while (
            y < limit &&
            luma[y * w + x] >= lo &&
            luma[y * w + x] <= hiThresh
          )
            y++;
          const len = y - start;
          if (len > 2) {
            const indices = new Int32Array(len);
            for (let k = 0; k < len; k++) indices[k] = (start + k) * w + x;
            const copy = new Uint8Array(len * 4);
            const order = new Array(len);
            for (let k = 0; k < len; k++) {
              const p = indices[k];
              const si = p * 4;
              copy[k * 4] = data[si];
              copy[k * 4 + 1] = data[si + 1];
              copy[k * 4 + 2] = data[si + 2];
              copy[k * 4 + 3] = data[si + 3];
              order[k] = k;
            }
            order.sort((a, b) => (luma[indices[a]] - luma[indices[b]]) * dir);
            for (let k = 0; k < len; k++) {
              const di = indices[k] * 4;
              const sk = order[k] * 4;
              data[di] = copy[sk];
              data[di + 1] = copy[sk + 1];
              data[di + 2] = copy[sk + 2];
              data[di + 3] = copy[sk + 3];
            }
          }
        }
      }
    } else {
      for (let y = 0; y < h; y++) {
        const rowJitter = Math.round((rnd() - 0.5) * 24);
        const lo = clamp(loThresh + rowJitter, 4, 245);
        let x = 0;
        while (x < w) {
          while (x < w && (luma[y * w + x] < lo || luma[y * w + x] > hiThresh))
            x++;
          const start = x;
          const limit = Math.min(w, start + maxRun);
          while (
            x < limit &&
            luma[y * w + x] >= lo &&
            luma[y * w + x] <= hiThresh
          )
            x++;
          const len = x - start;
          if (len > 2) {
            const rowBase = y * w;
            const copy = new Uint8Array(len * 4);
            const order = new Array(len);
            for (let k = 0; k < len; k++) {
              const si = (rowBase + start + k) * 4;
              copy[k * 4] = data[si];
              copy[k * 4 + 1] = data[si + 1];
              copy[k * 4 + 2] = data[si + 2];
              copy[k * 4 + 3] = data[si + 3];
              order[k] = k;
            }
            order.sort(
              (a, b) =>
                (luma[rowBase + start + a] - luma[rowBase + start + b]) * dir,
            );
            for (let k = 0; k < len; k++) {
              const di = (rowBase + start + k) * 4;
              const sk = order[k] * 4;
              data[di] = copy[sk];
              data[di + 1] = copy[sk + 1];
              data[di + 2] = copy[sk + 2];
              data[di + 3] = copy[sk + 3];
            }
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  },

  // 9. Glitch Band Sort — staggered horizontal bands sorted with chromatic kick
  glitchSort(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = new Uint8ClampedArray(src.data);
    const bands = 3 + Math.floor(chaos * 14);

    for (let b = 0; b < bands; b++) {
      const y0 = Math.floor(rnd() * h);
      const bh = Math.max(
        3,
        Math.floor(h * (0.01 + rnd() * 0.06 * (0.4 + chaos))),
      );
      const y1 = Math.min(h, y0 + bh);
      const threshold = Math.max(15, 150 - chaos * 120 + (rnd() - 0.5) * 40);
      const maxSpan = Math.max(12, Math.floor(w * (0.08 + chaos * 0.55)));

      for (let y = y0; y < y1; y++) {
        const row = y * w;
        let x = 0;
        while (x < w) {
          const i0 = (row + x) * 4;
          const br0 = (out[i0] + out[i0 + 1] + out[i0 + 2]) * 0.3333;
          if (br0 <= threshold) {
            x++;
            continue;
          }
          const start = x;
          const endLim = Math.min(w, start + maxSpan);
          while (x < endLim) {
            const ii = (row + x) * 4;
            if ((out[ii] + out[ii + 1] + out[ii + 2]) * 0.3333 <= threshold)
              break;
            x++;
          }
          const len = x - start;
          if (len > 2) {
            const vals = new Array(len);
            for (let j = 0; j < len; j++) {
              const si = (row + start + j) * 4;
              vals[j] = [
                out[si],
                out[si + 1],
                out[si + 2],
                out[si] + out[si + 1] + out[si + 2],
              ];
            }
            vals.sort((a, b2) => a[3] - b2[3]);
            for (let j = 0; j < len; j++) {
              const di = (row + start + j) * 4;
              out[di] = vals[j][0];
              out[di + 1] = vals[j][1];
              out[di + 2] = vals[j][2];
            }
          }
        }
      }
    }
    src.data.set(out);
    putPixels(ctx, src);
  },

  // 10. Retro Dither — Atkinson error-diffusion & 8x8 Bayer across 7 palettes,
  //     properly driven by `rnd` + `chaos` (pixel scale + wet mix + contrast).
  retroDither(ctx, w, h, rnd, chaos = 0.5) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const PALETTES = [
      // Cyberpunk Void (deep indigo, hot magenta, electric cyan, ice white)
      [
        [12, 10, 28],
        [220, 18, 128],
        [0, 230, 230],
        [246, 244, 252],
      ],
      // Game Boy DMG Classic
      [
        [15, 56, 15],
        [48, 98, 48],
        [139, 172, 15],
        [182, 212, 36],
      ],
      // Acid CRT Phosphor
      [
        [6, 14, 8],
        [12, 96, 32],
        [38, 196, 66],
        [148, 255, 162],
      ],
      // Amber Mainframe
      [
        [16, 8, 2],
        [112, 48, 4],
        [214, 108, 8],
        [255, 204, 82],
      ],
      // Vampire Blood & Bone
      [
        [14, 8, 12],
        [118, 14, 34],
        [218, 44, 72],
        [244, 230, 222],
      ],
      // Vapor Sunset
      [
        [24, 14, 52],
        [142, 44, 156],
        [255, 102, 128],
        [255, 222, 118],
      ],
      // HyperCard / Macintosh 1-Bit Zine
      [
        [20, 18, 18],
        [82, 78, 76],
        [178, 172, 164],
        [248, 244, 234],
      ],
    ];

    const palette = PALETTES[Math.floor(rnd() * PALETTES.length)];
    const useAtkinson = rnd() < 0.58;
    // Pixel block size grows smoothly from crisp 1px stipple to chunky 4px retro grid
    const pxScale = Math.max(1, Math.min(4, 1 + Math.floor(chaos * 3.2)));
    const wet = Math.min(1, 0.55 + chaos * 0.55);
    const gw = Math.ceil(w / pxScale);
    const gh = Math.ceil(h / pxScale);
    const lumBuf = new Float32Array(gw * gh);

    const contrast = 1.05 + chaos * 0.45;
    for (let gy = 0; gy < gh; gy++) {
      const sy = Math.min(h - 1, gy * pxScale);
      for (let gx = 0; gx < gw; gx++) {
        const sx = Math.min(w - 1, gx * pxScale);
        const si = (sy * w + sx) * 4;
        const raw =
          data[si] * 0.299 + data[si + 1] * 0.587 + data[si + 2] * 0.114;
        lumBuf[gy * gw + gx] = clamp((raw - 128) * contrast + 128, 0, 255);
      }
    }

    const idxBuf = new Uint8Array(gw * gh);
    if (useAtkinson) {
      // Bill Atkinson's error-diffusion (distributes 6/8 of quantization error → crisp edges!)
      for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          const p = gy * gw + gx;
          const oldV = lumBuf[p];
          const qIdx = clamp(Math.round((oldV / 255) * 3), 0, 3);
          idxBuf[p] = qIdx;
          const newV = (qIdx / 3) * 255;
          const err = (oldV - newV) / 8;

          if (gx + 1 < gw) lumBuf[p + 1] += err;
          if (gx + 2 < gw) lumBuf[p + 2] += err;
          if (gy + 1 < gh) {
            if (gx > 0) lumBuf[p + gw - 1] += err;
            lumBuf[p + gw] += err;
            if (gx + 1 < gw) lumBuf[p + gw + 1] += err;
          }
          if (gy + 2 < gh) lumBuf[p + gw * 2] += err;
        }
      }
    } else {
      const spread = 42 + chaos * 58;
      for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          const p = gy * gw + gx;
          const bayer = BAYER_8X8[gy & 7][gx & 7] / 64 - 0.5;
          const v = clamp(lumBuf[p] + bayer * spread, 0, 255);
          idxBuf[p] = clamp(Math.round((v / 255) * 3), 0, 3);
        }
      }
    }

    for (let y = 0; y < h; y++) {
      const gy = Math.floor(y / pxScale);
      for (let x = 0; x < w; x++) {
        const gx = Math.floor(x / pxScale);
        const col = palette[idxBuf[gy * gw + gx]];
        const i = (y * w + x) * 4;
        data[i] = Math.round(data[i] * (1 - wet) + col[0] * wet);
        data[i + 1] = Math.round(data[i + 1] * (1 - wet) + col[1] * wet);
        data[i + 2] = Math.round(data[i + 2] * (1 - wet) + col[2] * wet);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  },

  // 11. ANSI / ASCII Matrix — hybrid HUD overlay at low/mid chaos so faces stay
  //     hauntingly legible, escalating to full dense ANSI block/occult terminal art!
  asciiMatrix(ctx, w, h, rnd, chaos = 0.5) {
    const src = ctx.getImageData(0, 0, w, h);
    const data = src.data;

    const GLYPH_SETS = [
      " ░▒▓█",
      " ·:;=+*#%@",
      " ▁▂▃▄▅▆▇█",
      " ·†‡ψ⛧☾△◇◈█",
      " .,;:clodxkO0KXNW",
    ];
    const glyphs = GLYPH_SETS[Math.floor(rnd() * GLYPH_SETS.length)];

    const MODES = ["truecolor", "acid", "amber", "cyberpunk", "crimson"];
    const selectedMode = MODES[Math.floor(rnd() * MODES.length)];

    // Scale cell size relative to image width + chaos so high-res photos stay sharp
    const targetCols = Math.round(clamp(105 - chaos * 58, 36, 110));
    const cellSize = Math.max(7, Math.round(w / targetCols));
    const cols = Math.ceil(w / cellSize);
    const rows = Math.ceil(h / cellSize);

    // Keep darkened ghost of the source image underneath at lower/mid chaos!
    const bgGhostAlpha = clamp(0.45 - chaos * 0.42, 0, 0.45);
    ctx.fillStyle = "#08080e";
    ctx.fillRect(0, 0, w, h);

    if (bgGhostAlpha > 0.02) {
      const ghost = document.createElement("canvas");
      ghost.width = w;
      ghost.height = h;
      ghost.getContext("2d").putImageData(src, 0, 0);
      ctx.save();
      ctx.globalAlpha = bgGhostAlpha;
      ctx.drawImage(ghost, 0, 0);
      ctx.restore();
    }

    ctx.font = `bold ${cellSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "top";

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = Math.min(w - 1, Math.floor((c + 0.5) * cellSize));
        const py = Math.min(h - 1, Math.floor((r + 0.5) * cellSize));
        const i = (py * w + px) * 4;
        const R = data[i];
        const G = data[i + 1];
        const B = data[i + 2];
        if (data[i + 3] === 0) continue;

        const lum = (R * 0.299 + G * 0.587 + B * 0.114) / 255;
        const boosted = clamp(Math.pow(lum, 0.82) * 1.12, 0, 1);
        const charIdx = Math.floor(boosted * (glyphs.length - 1));
        if (charIdx === 0) continue;

        const lPct = Math.round(28 + boosted * 62);
        if (selectedMode === "acid") {
          ctx.fillStyle = `hsl(132, 95%, ${lPct}%)`;
        } else if (selectedMode === "amber") {
          ctx.fillStyle = `hsl(36, 100%, ${lPct}%)`;
        } else if (selectedMode === "cyberpunk") {
          const hue = 315 - ((c + r) / (cols + rows)) * 135;
          ctx.fillStyle = `hsl(${hue}, 100%, ${lPct}%)`;
        } else if (selectedMode === "crimson") {
          ctx.fillStyle = `hsl(${350 + boosted * 18}, 92%, ${lPct}%)`;
        } else {
          // Boost saturation slightly so truecolor glyphs glow on dark ground
          ctx.fillStyle = `rgb(${clamp(R + 24, 0, 255)}, ${clamp(G + 24, 0, 255)}, ${clamp(B + 24, 0, 255)})`;
        }
        ctx.fillText(glyphs[charIdx], c * cellSize, r * cellSize);
      }
    }
  },

  // 12. Liquid Melt — organic 2D Simplex RGB refraction, properly chaos-scaled
  liquidMelt(ctx, w, h, rnd, chaos) {
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    const sd = src.data;
    const od = out.data;
    const snoise2 = makeSimplex2D(rnd);

    const minDim = Math.min(w, h);
    const freq = (2.2 + rnd() * 3.5) / minDim;
    const amp = minDim * (0.008 + Math.pow(chaos, 1.25) * 0.095);
    const rgbSpread = 0.15 + chaos * 0.35;
    const seedOff = rnd() * 50;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const nx = snoise2(x * freq + seedOff, y * freq);
        const ny = snoise2(x * freq + seedOff + 41.3, y * freq + 19.7);

        const rx = clamp(Math.round(x + nx * amp * (1 + rgbSpread)), 0, w - 1);
        const ry = clamp(Math.round(y + ny * amp * (1 + rgbSpread)), 0, h - 1);
        const gx = clamp(Math.round(x + nx * amp), 0, w - 1);
        const gy = clamp(Math.round(y + ny * amp), 0, h - 1);
        const bx = clamp(Math.round(x + nx * amp * (1 - rgbSpread)), 0, w - 1);
        const by = clamp(Math.round(y + ny * amp * (1 - rgbSpread)), 0, h - 1);

        od[i] = sd[(ry * w + rx) * 4];
        od[i + 1] = sd[(gy * w + gx) * 4 + 1];
        od[i + 2] = sd[(by * w + bx) * 4 + 2];
        od[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  },

  // 13. Chromatic Prism Split — wavy horizontal + vertical RGB channel separation
  chromaticSplit(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const angle = rnd() * Math.PI * 2;
    const dist = Math.max(
      2,
      Math.round(Math.min(w, h) * (0.006 + chaos * 0.055)),
    );
    const rxShift = Math.round(Math.cos(angle) * dist);
    const ryShift = Math.round(Math.sin(angle) * dist * 0.55);
    const waveFreq = 0.015 + rnd() * 0.03;
    const wavePhase = rnd() * Math.PI * 2;

    for (let y = 0; y < h; y++) {
      const wobble = Math.round(
        Math.sin(y * waveFreq + wavePhase) * (1 + chaos * 10),
      );
      const ry = clamp(y + ryShift, 0, h - 1);
      const by = clamp(y - ryShift, 0, h - 1);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const rx = clamp(x + rxShift + wobble, 0, w - 1);
        const bx = clamp(x - rxShift - wobble, 0, w - 1);
        out.data[i] = src.data[(ry * w + rx) * 4];
        out.data[i + 1] = src.data[i + 1];
        out.data[i + 2] = src.data[(by * w + bx) * 4 + 2];
        out.data[i + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  // 14. Scan Tear — horizontal wrap-around slices + chromatic channel kick per band
  scanTear(ctx, w, h, rnd, chaos) {
    const bands = 2 + Math.floor(chaos * 12);
    for (let b = 0; b < bands; b++) {
      const y = Math.floor(rnd() * h);
      const bh = Math.max(2, Math.floor(h * (0.008 + rnd() * 0.07)));
      const actualH = Math.min(bh, h - y);
      const shift = Math.round((rnd() - 0.5) * w * (0.04 + chaos * 0.45));
      if (!shift || actualH <= 0) continue;

      const band = ctx.getImageData(0, y, w, actualH);
      // Chromatic kick on half the torn slices so tears gleam
      if (rnd() < 0.6) {
        const bd = band.data;
        const cOff = Math.max(1, Math.min(12, Math.abs(shift >> 2))) * 4;
        for (let row = 0; row < actualH; row++) {
          const base = row * w * 4;
          for (let px = 0; px < (w - 4) * 4; px += 4) {
            if (px + cOff < w * 4) bd[base + px] = bd[base + px + cOff];
          }
        }
      }
      ctx.putImageData(band, shift, y);
      ctx.putImageData(band, shift + (shift > 0 ? -w : w), y);
    }
  },

  // 15. JPEG Macroblock Rot — 8x8/16x16 DCT-style block corruptions, YCbCr swaps & clones
  jpegChunky(ctx, w, h, rnd, chaos = 0.5) {
    const src = ctx.getImageData(0, 0, w, h);
    const data = src.data;
    const blockSize = chaos > 0.65 ? 16 : 8;
    const scale = Math.max(1, Math.round(Math.min(w, h) / 600));
    const bs = blockSize * scale;
    const cols = Math.ceil(w / bs);
    const rows = Math.ceil(h / bs);
    const odds = 0.04 + chaos * 0.36;

    for (let r = 0; r < rows; r++) {
      // Occasional horizontal MCU run shift (classic corrupted JPEG scanline run!)
      if (rnd() < chaos * 0.14) {
        const runCols = 3 + Math.floor(rnd() * Math.max(3, cols * 0.6));
        const startC = Math.floor(rnd() * cols);
        const dcShiftR = (rnd() - 0.5) * 150 * chaos;
        const dcShiftB = (rnd() - 0.5) * 150 * chaos;
        for (let c = startC; c < Math.min(cols, startC + runCols); c++) {
          const bx = c * bs;
          const by = r * bs;
          for (let dy = 0; dy < bs && by + dy < h; dy++) {
            for (let dx = 0; dx < bs && bx + dx < w; dx++) {
              const idx = ((by + dy) * w + (bx + dx)) * 4;
              data[idx] = clamp(data[idx] + dcShiftR, 0, 255);
              data[idx + 2] = clamp(data[idx + 2] + dcShiftB, 0, 255);
            }
          }
        }
      }

      for (let c = 0; c < cols; c++) {
        if (rnd() >= odds) continue;
        const bx = c * bs;
        const by = r * bs;
        const roll = rnd();

        if (roll < 0.38) {
          // Flat macroblock downsample
          let sr = 0,
            sg = 0,
            sb = 0,
            cnt = 0;
          for (let dy = 0; dy < bs && by + dy < h; dy++) {
            for (let dx = 0; dx < bs && bx + dx < w; dx++) {
              const idx = ((by + dy) * w + (bx + dx)) * 4;
              sr += data[idx];
              sg += data[idx + 1];
              sb += data[idx + 2];
              cnt++;
            }
          }
          if (cnt > 0) {
            sr = (sr / cnt) | 0;
            sg = (sg / cnt) | 0;
            sb = (sb / cnt) | 0;
            for (let dy = 0; dy < bs && by + dy < h; dy++) {
              for (let dx = 0; dx < bs && bx + dx < w; dx++) {
                const idx = ((by + dy) * w + (bx + dx)) * 4;
                data[idx] = sr;
                data[idx + 1] = sg;
                data[idx + 2] = sb;
              }
            }
          }
        } else if (roll < 0.72) {
          // High-frequency DCT stripe harmonic inside the macroblock
          const freq = 1 + ((rnd() * 3) | 0);
          const vert = rnd() < 0.5;
          const amp = 35 + chaos * 95;
          for (let dy = 0; dy < bs && by + dy < h; dy++) {
            for (let dx = 0; dx < bs && bx + dx < w; dx++) {
              const idx = ((by + dy) * w + (bx + dx)) * 4;
              const stripe =
                Math.cos(((vert ? dx : dy) / bs) * Math.PI * freq * 2) * amp;
              data[idx] = clamp(data[idx] + stripe, 0, 255);
              data[idx + 1] = clamp(data[idx + 1] - stripe * 0.5, 0, 255);
              data[idx + 2] = clamp(data[idx + 2] + stripe, 0, 255);
            }
          }
        } else {
          // Clone displaced neighbor macroblock
          const sc = clamp(c + Math.round((rnd() - 0.5) * 8), 0, cols - 1);
          const sr2 = clamp(r + Math.round((rnd() - 0.5) * 4), 0, rows - 1);
          const sbx = sc * bs;
          const sby = sr2 * bs;
          for (let dy = 0; dy < bs && by + dy < h && sby + dy < h; dy++) {
            for (let dx = 0; dx < bs && bx + dx < w && sbx + dx < w; dx++) {
              const idx = ((by + dy) * w + (bx + dx)) * 4;
              const sIdx = ((sby + dy) * w + (sbx + dx)) * 4;
              data[idx] = data[sIdx];
              data[idx + 1] = data[sIdx + 1];
              data[idx + 2] = data[sIdx + 2];
            }
          }
        }
      }
    }
    ctx.putImageData(src, 0, 0);
  },

  // 16. Shimmer — FM-modulated scanline wave oscillation
  shimmer(ctx, w, h, rnd, chaos = 0.5) {
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    tmp.getContext("2d").drawImage(ctx.canvas, 0, 0);

    const frequency = (0.008 + rnd() * 0.035) * (0.7 + chaos * 0.8);
    const amplitude = w * (0.006 + Math.pow(chaos, 1.2) * 0.075);
    const phase = rnd() * Math.PI * 2;
    const fmDepth = 1.5 + chaos * 6;
    const step = 2;

    for (let y = 0; y < h; y += step) {
      const fm = Math.sin(y * 0.006 + phase * 1.7) * fmDepth;
      let shift = Math.round(Math.sin(y * frequency + phase + fm) * amplitude);
      if (rnd() < 0.03 * chaos) {
        shift += Math.round((rnd() - 0.5) * w * 0.18 * chaos);
      }
      ctx.drawImage(tmp, 0, y, w, step, shift, y, w, step);
      if (shift > 0) ctx.drawImage(tmp, 0, y, w, step, shift - w, y, w, step);
      else if (shift < 0)
        ctx.drawImage(tmp, 0, y, w, step, shift + w, y, w, step);
    }
  },

  // 17. Feedback Loops — psychedelic Droste tunnel echoes
  feedbackLoops(ctx, w, h, rnd, chaos) {
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    tmp.getContext("2d").drawImage(ctx.canvas, 0, 0);

    const steps = 2 + Math.floor(chaos * 7);
    const scale = 0.965 - chaos * 0.055;
    const angle = (rnd() < 0.5 ? -1 : 1) * (0.012 + chaos * 0.065);
    const opacity = 0.32 + chaos * 0.42;
    const blendModes = ["screen", "lighten", "difference", "source-over"];
    ctx.save();
    ctx.globalCompositeOperation =
      blendModes[Math.floor(rnd() * blendModes.length)];
    for (let i = 0; i < steps; i++) {
      ctx.globalAlpha = opacity * Math.pow(0.82, i);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      ctx.translate(-w / 2, -h / 2);
      ctx.drawImage(tmp, 0, 0);
    }
    ctx.restore();
  },

  // ── Video-deck helpers kept fast & sharp for videoMangle.js ──
  rgbShift(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const dx = Math.max(1, Math.round((0.004 + chaos * 0.045) * w));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const rx = clamp(x + dx, 0, w - 1);
        const bx = clamp(x - dx, 0, w - 1);
        out.data[i] = src.data[(y * w + rx) * 4];
        out.data[i + 1] = src.data[i + 1];
        out.data[i + 2] = src.data[(y * w + bx) * 4 + 2];
        out.data[i + 3] = 255;
      }
    }
    putPixels(ctx, out);
  },

  pixelDrift(ctx, w, h, rnd, chaos) {
    const src = getPixels(ctx, w, h);
    const out = ctx.createImageData(w, h);
    const amp = Math.round(chaos * w * 0.09);
    const freq = 0.012 + rnd() * 0.035;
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

  grain(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const amount = Math.round(12 + chaos * 56);
    for (let i = 0; i < d.data.length; i += 4) {
      const n = Math.round((rnd() - 0.5) * 2 * amount);
      d.data[i] = clamp(d.data[i] + n, 0, 255);
      d.data[i + 1] = clamp(d.data[i + 1] + n, 0, 255);
      d.data[i + 2] = clamp(d.data[i + 2] + n, 0, 255);
    }
    putPixels(ctx, d);
  },

  posterize(ctx, w, h, _rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const levels = Math.max(3, Math.round(10 - chaos * 7));
    const step = 255 / (levels - 1);
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = Math.round(Math.round(d.data[i] / step) * step);
      d.data[i + 1] = Math.round(Math.round(d.data[i + 1] / step) * step);
      d.data[i + 2] = Math.round(Math.round(d.data[i + 2] / step) * step);
    }
    putPixels(ctx, d);
  },

  quantize(ctx, w, h, rnd, chaos) {
    EFFECTS.posterize(ctx, w, h, rnd, chaos);
  },

  invert(ctx, w, h, rnd, chaos) {
    const d = getPixels(ctx, w, h);
    const channel = chaos > 0.75 ? -1 : (rnd() * 3) | 0;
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
};

export { EFFECTS };

/**
 * Surgical localized JPEG databending: flips ONLY 1..3 tiny byte pockets in
 * the JPEG entropy stream, verifies decode, and composites horizontal glitch
 * slices onto the canvas so we get genuine JPEG Huffman block-shift & rainbow
 * runs WITHOUT wiping out 80% of the image into solid grey.
 */
async function applyLocalizedDatabend(ctx, w, h, bendRnd, chaos) {
  const jpegBlob = await new Promise((r) =>
    ctx.canvas.toBlob(r, "image/jpeg", clamp(0.84 - chaos * 0.28, 0.42, 0.88)),
  );
  if (!jpegBlob) return false;
  const raw = new Uint8Array(await jpegBlob.arrayBuffer());

  // Locate Start of Scan (FF DA) and End of Image (FF D9)
  let sos = -1;
  for (let i = 0; i < raw.length - 4; i++) {
    if (raw[i] === 0xff && raw[i + 1] === 0xda) {
      sos = i + 2 + ((raw[i + 2] << 8) | raw[i + 3]);
      break;
    }
  }
  if (sos < 0 || raw.length - sos < 128) return false;
  let eoi = raw.length - 2;
  for (let i = raw.length - 2; i > sos; i--) {
    if (raw[i] === 0xff && raw[i + 1] === 0xd9) {
      eoi = i;
      break;
    }
  }
  const scanLen = eoi - sos;
  if (scanLen < 128) return false;

  const pockets = 1 + Math.floor(chaos * 3);
  for (let attempt = 0; attempt < 3; attempt++) {
    const copy = new Uint8Array(raw);
    let flipped = 0;
    for (let p = 0; p < pockets; p++) {
      // Target mid-to-lower scan pockets so top composition stays grounded
      const pos = sos + Math.floor(scanLen * (0.18 + bendRnd() * 0.74));
      for (let k = 0; k < 12 && pos + k < eoi; k++) {
        const idx = pos + k;
        if (copy[idx] === 0xff || copy[idx - 1] === 0xff) continue;
        const v = copy[idx] ^ (1 << ((bendRnd() * 7) | 0));
        if (v !== 0xff) {
          copy[idx] = v;
          flipped++;
          break;
        }
      }
    }
    if (!flipped) continue;

    try {
      const bentImg = await loadImage(new Blob([copy], { type: "image/jpeg" }));
      // Composite horizontal databent slices back over our canvas so even a
      // runaway JPEG DC shift stays artistically framed in glitch bands!
      const slices = 2 + Math.floor(chaos * 4);
      for (let s = 0; s < slices; s++) {
        const sy = Math.floor(h * (0.12 + bendRnd() * 0.8));
        const sh = Math.min(
          h - sy,
          Math.max(12, Math.floor(h * (0.06 + chaos * 0.22 * bendRnd()))),
        );
        ctx.save();
        ctx.globalAlpha = clamp(0.6 + chaos * 0.4, 0, 1);
        ctx.drawImage(bentImg, 0, sy, w, sh, 0, sy, w, sh);
        ctx.restore();
      }
      return true;
    } catch {
      /* pocket broke Huffman decoder — retry softer */
    }
  }

  // Fallback: light format-aware mangle decode-checked
  try {
    const copy = new Uint8Array(raw);
    setRng(bendRnd);
    mangle(copy, "image/jpeg", 0.0008 + chaos * 0.002);
    const bentImg = await loadImage(new Blob([copy], { type: "image/jpeg" }));
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.drawImage(
      bentImg,
      0,
      Math.floor(h * 0.45),
      w,
      Math.floor(h * 0.4),
      0,
      Math.floor(h * 0.45),
      w,
      Math.floor(h * 0.4),
    );
    ctx.restore();
    return true;
  } catch {
    return false;
  }
}

/**
 * Primary image corruption pipeline:
 *   1. Decode & downscale to crisp working resolution (<=1500px).
 *   2. Pick a SEED-LOCKED primary + compatible secondary recipe from `channel`.
 *   3. Execute each layer with its own forked RNG so dragging `chaos` smoothly
 *      scales the exact effect without jumping recipes or re-rolling palettes!
 *   4. At high chaos (or in the `databend` channel), weave in localized true
 *      JPEG byte-pocket databending.
 */
export async function corruptImage(
  blob,
  type,
  { rnd, seed, chaos = 0.4, channel = "wild", input = {} } = {},
) {
  const img = await loadImage(blob);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error("empty image");

  const maxDim = input?.preserveResolution ? MAX_HIRES_DIM : MAX_WORK_DIM;
  if (w > maxDim || h > maxDim) {
    const s = maxDim / Math.max(w, h);
    w = Math.max(2, Math.round(w * s));
    h = Math.max(2, Math.round(h * s));
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const recipeSeed =
    typeof seed === "number" && seed
      ? seed >>> 0
      : Math.floor((rnd ? rnd() : Math.random()) * 0xffffffff) >>> 0;

  // Pick recipe purely from recipeSeed + channel — NEVER branched on `chaos`!
  const pickRnd = forkRng(recipeSeed, 101);
  const pool = CHANNEL_POOLS[channel] || CHANNEL_POOLS.wild;
  const primary = pool[Math.floor(pickRnd() * pool.length)];
  const accentPool = COMPATIBLE_ACCENTS[primary] || ["scanTear"];
  const secondary = accentPool[Math.floor(pickRnd() * accentPool.length)];

  const fired = [];
  try {
    EFFECTS[primary](ctx, w, h, forkRng(recipeSeed, 202), chaos, input);
    fired.push(EFFECT_LABELS[primary] || primary);
  } catch {
    /* ignore tainted canvas edge case */
  }

  // Smoothly bring in compatible secondary layer past mid-chaos
  if (chaos > 0.42 && secondary && secondary !== primary) {
    const secChaos = clamp(((chaos - 0.42) / 0.58) * 0.78, 0.05, 0.85);
    try {
      EFFECTS[secondary](ctx, w, h, forkRng(recipeSeed, 303), secChaos, input);
      fired.push(EFFECT_LABELS[secondary] || secondary);
    } catch {
      /* optional accent */
    }
  }

  // Localized true JPEG byte-bend kicks in at high chaos or in databend mode
  let databent = false;
  const wantsDatabend = channel === "databend" ? chaos > 0.18 : chaos > 0.68;
  if (wantsDatabend) {
    const bendStrength = channel === "databend" ? chaos : (chaos - 0.68) / 0.32;
    databent = await applyLocalizedDatabend(
      ctx,
      w,
      h,
      forkRng(recipeSeed, 404),
      clamp(bendStrength, 0.1, 1),
    );
  }

  const keepPng = type === "image/png" && !databent && chaos < 0.65;
  const outType = keepPng ? "image/png" : "image/jpeg";
  const quality = clamp(0.92 - chaos * 0.26, 0.55, 0.94);
  const out = await new Promise((r) => canvas.toBlob(r, outType, quality));
  if (!out) throw new Error("encode failed");

  return { blob: out, mutations: fired, databent };
}

/**
 * Light distress helper for cross-media cards (e.g. zine card renderer).
 */
export async function maybeMutateImage(
  blob,
  type,
  { rnd, seed, chaos = 0.35, input = {} } = {},
) {
  return corruptImage(blob, type, {
    rnd,
    seed,
    chaos,
    channel: "analog",
    input,
  });
}

export { maybeMutateImage as mutateImage };
