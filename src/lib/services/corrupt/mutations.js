// ===================================================================
// mutations.js — rare bonus curse mutations for images
// ===================================================================
// "You never know which roll gets the extra weirdness." After the byte-mangle,
// an image MIGHT (cosmos-seeded dice) get an unannounced bonus effect on top:
// invert, flip, RGB-shift, scanline-tear, etc. Higher chaos → higher odds and
// more stacked mutations. Returns the original blob untouched if nothing fires.
//
// We provide the deck + the dice; emergence does the rest. Add effects freely.

function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
    img.src = url;
  });
}

// each effect mutates the canvas in place; named for the result note
const EFFECTS = {
  invert(ctx, w, h) {
    const d = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = 255 - d.data[i];
      d.data[i + 1] = 255 - d.data[i + 1];
      d.data[i + 2] = 255 - d.data[i + 2];
    }
    ctx.putImageData(d, 0, 0);
  },
  flip(ctx, w, h, rnd) {
    const img = ctx.getImageData(0, 0, w, h);
    const tmp = document.createElement("canvas");
    tmp.width = w; tmp.height = h;
    tmp.getContext("2d").putImageData(img, 0, 0);
    ctx.save();
    if (rnd() < 0.5) { ctx.translate(w, 0); ctx.scale(-1, 1); } // horizontal
    else { ctx.translate(0, h); ctx.scale(1, -1); } // vertical
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
  },
  rgbShift(ctx, w, h, rnd) {
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    const dx = Math.round((rnd() - 0.5) * w * 0.08) || 5;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const rx = Math.min(w - 1, Math.max(0, x + dx));
        const bx = Math.min(w - 1, Math.max(0, x - dx));
        out.data[i] = src.data[(y * w + rx) * 4];       // R shifted +
        out.data[i + 1] = src.data[i + 1];               // G stays
        out.data[i + 2] = src.data[(y * w + bx) * 4 + 2]; // B shifted -
        out.data[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  },
  scanTear(ctx, w, h, rnd) {
    // slice random horizontal bands and shove them sideways
    const bands = 6 + Math.floor(rnd() * 10);
    for (let b = 0; b < bands; b++) {
      const y = Math.floor(rnd() * h);
      const bh = 2 + Math.floor(rnd() * (h / 12));
      const shift = Math.round((rnd() - 0.5) * w * 0.5);
      const slice = ctx.getImageData(0, y, w, Math.min(bh, h - y));
      ctx.putImageData(slice, shift, y);
    }
  },
  posterize(ctx, w, h, rnd) {
    const d = ctx.getImageData(0, 0, w, h);
    const levels = 2 + Math.floor(rnd() * 3); // 2..4 bands → toxic poster look
    const step = 255 / (levels - 1);
    for (let i = 0; i < d.data.length; i++) {
      if (i % 4 === 3) continue;
      d.data[i] = Math.round(Math.round(d.data[i] / step) * step);
    }
    ctx.putImageData(d, 0, 0);
  },
};
const EFFECT_NAMES = Object.keys(EFFECTS);

/**
 * Maybe apply bonus mutations to an already-cursed image blob.
 * @returns { blob, mutations: string[] } — mutations empty if nothing fired.
 */
export async function maybeMutateImage(blob, type, { rnd, chaos } = {}) {
  // odds scale with chaos: ~12% at rest → ~70% at max annihilation
  const odds = 0.12 + chaos * 0.58;
  if (rnd() > odds) return { blob, mutations: [] };

  let img;
  try { img = await loadImage(blob); } catch { return { blob, mutations: [] }; }

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  if (!canvas.width || !canvas.height) return { blob, mutations: [] };
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);

  // 1 mutation usually; high chaos can stack a 2nd
  const fired = [];
  const count = chaos > 0.65 && rnd() < chaos ? 2 : 1;
  for (let n = 0; n < count; n++) {
    const name = EFFECT_NAMES[Math.floor(rnd() * EFFECT_NAMES.length)];
    if (fired.includes(name)) continue;
    try { EFFECTS[name](ctx, canvas.width, canvas.height, rnd); fired.push(name); }
    catch { /* skip a mutation that throws (e.g. tainted canvas) */ }
  }
  if (!fired.length) return { blob, mutations: [] };

  // re-encode (jpeg keeps it small + can itself look glitchy)
  const outType = type === "image/png" ? "image/png" : "image/jpeg";
  const outBlob = await new Promise((r) => canvas.toBlob(r, outType, 0.9));
  return { blob: outBlob || blob, mutations: fired };
}
