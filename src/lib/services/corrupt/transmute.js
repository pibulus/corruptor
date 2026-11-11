// ===================================================================
// transmute.js — intentional cross-media gremlin transmutations
// ===================================================================
// Rather than randomly hijacking a file mid-slider-drag, Corruptor lets
// any cursed artifact jump mediums on demand:
//   - Still Image → Animated Glitch Loop (.webm)
//   - Cursed Text → Punk Zine / CRT Share Card (.png)
//   - Raw Binary  → Hardware Memory Byte-Vision (.png)

import { EFFECTS } from "./mutations.js";
import { forkRng } from "./entropy.js";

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

function pickVideoMime() {
  const candidates = [
    'video/webm;codecs="vp9"',
    'video/webm;codecs="vp8"',
    "video/webm",
  ];
  for (const c of candidates) {
    if (
      typeof MediaRecorder !== "undefined" &&
      MediaRecorder.isTypeSupported(c)
    ) {
      return c;
    }
  }
  throw new Error("Animated loop recording unsupported in this browser");
}

/**
 * Turn a still image into a 2.2s looping animated glitch WebM!
 */
export async function imageToGlitchLoop(
  sourceBlob,
  { chaos = 0.5, seed = 0x1337 } = {},
) {
  const mime = pickVideoMime();
  const img = await loadImage(sourceBlob);
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(2, Math.round(img.width * scale) & ~1);
  const h = Math.max(2, Math.round(img.height * scale) & ~1);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const stream = canvas.captureStream(16);
  const rec = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 2_800_000,
  });
  const chunks = [];
  rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
  const stopped = new Promise((resolve, reject) => {
    rec.onstop = resolve;
    rec.onerror = (e) => reject(e.error || new Error("recorder failed"));
  });

  const totalFrames = 32; // ~2.0s at 16fps
  const frameMs = 62;
  const rnd = forkRng(seed, 1201);
  const baseEffects = ["vhsTracking", "chromaticSplit", "crtScan", "shimmer"];
  const chosen = baseEffects[Math.floor(rnd() * baseEffects.length)];

  rec.start(200);
  for (let f = 0; f < totalFrames; f++) {
    const phase = f / totalFrames;
    // Seamless sine loop (0 at start/end, peaks mid-loop + two sharp glitch bursts)
    const pulse = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    const isBurst = f === 9 || f === 10 || f === 23;
    const frameChaos = Math.min(
      1,
      chaos * (0.45 + pulse * 0.65) + (isBurst ? 0.35 : 0),
    );

    ctx.drawImage(img, 0, 0, w, h);
    EFFECTS[chosen](ctx, w, h, forkRng(seed, 1300 + f * 7), frameChaos);
    if (isBurst || rnd() < 0.25) {
      EFFECTS.scanTear(ctx, w, h, forkRng(seed, 1600 + f * 13), frameChaos);
    }
    await new Promise((r) => setTimeout(r, frameMs));
  }

  rec.stop();
  await stopped;
  if (!chunks.length) throw new Error("no frames captured");
  return {
    blob: new Blob(chunks, { type: "video/webm" }),
    type: "video/webm",
    note: `glitch-loop (${chosen})`,
  };
}

/**
 * Render corrupted text (Burroughs cut-up, Blackout poem, Sigil, Shortwave)
 * onto a crisp 1080x1080 Punk Zine / CRT Terminal shareable PNG card!
 */
export async function textToZineCard(
  text,
  { note = "cut-up", theme = "void", chaos = 0.45, seed = 0x4242 } = {},
) {
  const S = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const rnd = forkRng(seed, 1701);

  const PALETTES = {
    void: {
      bg: "#0b0914",
      ink: "#f2effa",
      primary: "#00f0ff",
      accent: "#ff2a9d",
      muted: "rgba(0, 240, 255, 0.26)",
      paper: false,
    },
    acid: {
      bg: "#070d08",
      ink: "#d8ffe0",
      primary: "#39ff14",
      accent: "#00d26a",
      muted: "rgba(57, 255, 20, 0.24)",
      paper: false,
    },
    static: {
      bg: "#f2ece1",
      ink: "#161414",
      primary: "#161414",
      accent: "#ff3355",
      muted: "rgba(22, 20, 20, 0.22)",
      paper: true,
    },
    vapor: {
      bg: "#160d29",
      ink: "#fff6eb",
      primary: "#ffd166",
      accent: "#ff5d8f",
      muted: "rgba(255, 209, 102, 0.25)",
      paper: false,
    },
  };
  const pal = PALETTES[theme] || PALETTES.void;

  // Background fill + tactile paper/scanline texture
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, S, S);

  ctx.fillStyle = pal.paper ? "rgba(0,0,0,0.035)" : "rgba(255,255,255,0.022)";
  for (let y = 0; y < S; y += 4) {
    ctx.fillRect(0, y, S, 1.5);
  }

  // Outer misregistered zine frame
  const pad = 68;
  const mis = Math.round(3 + chaos * 7);
  ctx.lineWidth = 3;
  ctx.strokeStyle = pal.accent;
  ctx.strokeRect(pad + mis, pad - mis, S - pad * 2, S - pad * 2);
  ctx.strokeStyle = pal.primary;
  ctx.strokeRect(pad, pad, S - pad * 2, S - pad * 2);

  // Registration crop crosses in corners
  const drawCross = (cx, cy) => {
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy);
    ctx.lineTo(cx + 12, cy);
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx, cy + 12);
    ctx.stroke();
  };
  drawCross(36, 36);
  drawCross(S - 36, 36);
  drawCross(36, S - 36);
  drawCross(S - 36, S - 36);

  // Stamped header bar
  const headerText = `CORRUPTOR // ${String(note).toUpperCase()}`;
  ctx.font = "800 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = pal.accent;
  ctx.fillText(headerText, pad + 36 + 2, pad + 52);
  ctx.fillStyle = pal.primary;
  ctx.fillText(headerText, pad + 36, pad + 50);

  ctx.strokeStyle = pal.muted;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad + 32, pad + 72);
  ctx.lineTo(S - pad - 32, pad + 72);
  ctx.stroke();

  // Layout body text cleanly inside [pad+40 .. S-pad-40]
  const isBoxArt = /[╔╗╚╝║╒╕╘╛]/.test(text);
  const maxBoxW = S - (pad + 42) * 2;
  const maxBoxH = S - pad * 2 - 155;

  // Choose font size based on character length so short cut-ups punch BIG!
  const charLen = text.length;
  let fontSize = isBoxArt
    ? 22
    : charLen < 180
      ? 36
      : charLen < 420
        ? 29
        : charLen < 850
          ? 23
          : 19;
  const lineHeightMult = isBoxArt ? 1.28 : 1.52;

  const wrapParagraphs = (fSize) => {
    ctx.font = `${isBoxArt ? "600" : "700"} ${fSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const rawLines = text.replace(/\r/g, "").split("\n");
    const wrapped = [];
    for (const rl of rawLines) {
      if (!rl.trim()) {
        wrapped.push("");
        continue;
      }
      if (isBoxArt || ctx.measureText(rl).width <= maxBoxW) {
        wrapped.push(rl);
        continue;
      }
      const words = rl.split(" ");
      let cur = "";
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width > maxBoxW && cur) {
          wrapped.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) wrapped.push(cur);
    }
    return wrapped;
  };

  let lines = wrapParagraphs(fontSize);
  while (lines.length * fontSize * lineHeightMult > maxBoxH && fontSize > 16) {
    fontSize -= 2;
    lines = wrapParagraphs(fontSize);
  }
  const maxVisibleLines = Math.floor(maxBoxH / (fontSize * lineHeightMult));
  if (lines.length > maxVisibleLines) {
    lines = lines.slice(0, maxVisibleLines - 1);
    lines.push("… [SIGNAL TRUNCATED]");
  }

  const lh = Math.round(fontSize * lineHeightMult);
  const totalTextH = lines.length * lh;
  const startY =
    pad + 96 + Math.max(0, Math.floor((maxBoxH - totalTextH) * 0.38));

  ctx.font = `${isBoxArt ? "600" : "700"} ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const x = isBoxArt
      ? Math.max(pad + 36, Math.round((S - ctx.measureText(line).width) / 2))
      : pad + 42;
    const y = startY + i * lh;

    // Subtle chromatic ghost behind text
    ctx.fillStyle = pal.paper
      ? "rgba(255, 51, 85, 0.28)"
      : "rgba(255, 42, 157, 0.42)";
    ctx.fillText(line, x + 2, y + 1);
    ctx.fillStyle = pal.ink;
    ctx.fillText(line, x, y);
  }

  // Footer sigil stamp
  ctx.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = pal.primary;
  ctx.fillText("† CORRUPTOR.APP", pad + 38, S - pad - 42);
  const seedHex = `0x${(seed >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;
  const sw = ctx.measureText(seedHex).width;
  ctx.fillStyle = pal.accent;
  ctx.fillText(seedHex, S - pad - 38 - sw, S - pad - 42);

  // Subtle tactile grain + 1..2 razor-thin scanline tears so text stays 100% crisp
  EFFECTS.grain(ctx, S, S, rnd, 0.08 + chaos * 0.12);
  if (chaos > 0.35) {
    const bandY = Math.floor(S * (0.2 + rnd() * 0.65));
    const band = ctx.getImageData(0, bandY, S, 6);
    ctx.putImageData(band, Math.round((rnd() - 0.5) * 14), bandY);
  }

  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  return { blob, type: "image/png", note: "zine artifact card" };
}

/**
 * Raw Byte-Vision: interpret arbitrary binary file bytes as an RGB/palette
 * hardware memory dump bitmap (classic "open .exe in Photoshop Raw" glitch art!).
 */
export async function bytesToRawVision(
  bytes,
  { chaos = 0.5, seed = 0x7777 } = {},
) {
  const rnd = forkRng(seed, 1901);
  const side = Math.max(
    128,
    Math.min(768, Math.floor(Math.sqrt(Math.max(bytes.length, 49152) / 3))),
  );
  const w = side;
  const h = side;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const img = ctx.createImageData(w, h);
  const d = img.data;

  // Stride mismatch creates classic diagonal databend sync stripes!
  const strideOffset = Math.floor((rnd() - 0.5) * 6 * chaos);
  const len = bytes.length || 1;

  for (let y = 0; y < h; y++) {
    const rowSkew = y * strideOffset;
    for (let x = 0; x < w; x++) {
      const bi = Math.abs((y * w + x) * 3 + rowSkew) % len;
      const r = bytes[bi];
      const g = bytes[(bi + 1) % len];
      const b = bytes[(bi + 2) % len];
      const di = (y * w + x) * 4;
      d[di] = r;
      d[di + 1] = g;
      d[di + 2] = b;
      d[di + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  EFFECTS.vhsTracking(ctx, w, h, rnd, 0.25 + chaos * 0.45);

  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  return { blob, type: "image/png", note: "raw byte-vision" };
}
