// ===================================================================
// CORRUPT SERVICE — the "wreck anything" engine (inverse of DrShrink)
// ===================================================================
//
// Philosophy: one option (a chaos slider), pure entropy. Drop a file → get a
// gloriously cursed one back. The cosmos (moon, hour, battery) modulates every
// curse — no two alike.
//
// Image pipeline: canvas mutations FIRST (the primary artistic path — preserves
// recognizability with range). Byte-mangle is reserved as "deep glitch" layer at
// high chaos (>55 on slider).
//
// Text pipeline: preset deck (zalgo, Burroughs cut-up, vaporwave, homoglyph,
// leetspeak, scramble, stutter, mirror, etc.) — cosmos picks one (or two at
// high chaos).
//
// Audio: preset deck (bitcrush, vinyl warp, reverse, pitch tear, etc.).
// Video: format-aware byte mangler (datamosh). Binary: generic byte-rot.

import { mangle, setRng } from "./corrupt/mangle.js";
import { gather, makeRng } from "./corrupt/entropy.js";
import { mangleText } from "./corrupt/textMangle.js";

const MIN_I = 0.0015;
const MAX_I = 0.12;

export function sliderToIntensity(amount) {
  const t = Math.max(0, Math.min(99, amount)) / 99;
  return MIN_I + (MAX_I - MIN_I) * (t * t);
}

const TEXT_RE =
  /\.(txt|md|markdown|csv|tsv|json|log|xml|yaml|yml|js|ts|css|html?|c|cpp|h|py|rb|go|rs|sh|srt|vtt|ini|toml|conf|env|tex)$/i;

function kindOf(file) {
  const t = (file.type || "").toLowerCase();
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  if (t.startsWith("text/") || TEXT_RE.test(file.name)) return "text";
  return "binary";
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function result(blob, name, type, inputSize, note, extra = {}) {
  return {
    blob,
    name,
    type,
    inputSize,
    outputSize: blob.size,
    saved: 0,
    ratio: 1,
    grew: false,
    note: note || "",
    ...extra,
  };
}

const OCCULT_GLYPHS = [
  "†",
  "‡",
  "ψ",
  "⛧",
  "☾",
  "△",
  "▽",
  "◇",
  "◯",
  "▢",
  "☉",
  "☿",
  "♀",
  "♁",
  "♂",
  "♃",
  "♄",
  "⛤",
  "✦",
];
const ANSI_BLOCKS = [
  "░",
  "▒",
  "▓",
  "█",
  "▄",
  "▀",
  "■",
  "▖",
  "▗",
  "▘",
  "▙",
  "▚",
  "▛",
  "▜",
  "▝",
  "▞",
  "▟",
];

function cursedName(name, rnd = Math.random, chaos = 0) {
  const dot = name.lastIndexOf(".");
  const base = dot < 1 ? name : name.slice(0, dot);
  const ext = dot < 1 ? "" : name.slice(dot);

  let cursedBase = base;
  if (chaos < 0.3) {
    cursedBase = `${base}.cursed`;
  } else if (chaos < 0.7) {
    const marker = rnd() < 0.5 ? "void" : "glitch";
    const roll = rnd();
    if (roll < 0.33) {
      cursedBase = `[${marker}_${base}]`;
    } else if (roll < 0.66) {
      cursedBase = `${base}_${marker}`;
    } else {
      cursedBase = `${base}.cursed`;
    }
  } else {
    // High chaos: Black Metal / ANSI / Occult symbols
    const glyph1 = OCCULT_GLYPHS[Math.floor(rnd() * OCCULT_GLYPHS.length)];
    const glyph2 = OCCULT_GLYPHS[Math.floor(rnd() * OCCULT_GLYPHS.length)];
    const block1 = ANSI_BLOCKS[Math.floor(rnd() * ANSI_BLOCKS.length)];
    const block2 = ANSI_BLOCKS[Math.floor(rnd() * ANSI_BLOCKS.length)];
    const roll = rnd();
    if (roll < 0.4) {
      cursedBase = `${glyph1}_${base.toUpperCase()}_${glyph2}`;
    } else if (roll < 0.8) {
      cursedBase = `${block1}${block2}_${base}_${block2}${block1}`;
    } else {
      cursedBase = `☠_${base.toLowerCase()}_☠`;
    }
  }

  // Sanitize filename safe characters
  cursedBase = cursedBase.replace(/\s+/g, "_");
  // Keep letters, digits, and allowed hexbloop symbols (safe filenames)
  cursedBase = cursedBase.replace(
    /[^a-zA-Z0-9_\-.[\]()△▽◇◯□▪▫•°∞∴∵≈≡∂∇†‡ψ⛧☾▢☉☿♀♁♂♃♄⛤✦░▒▓█▄▀■▖▗▘▙▚▛▜▝▞▟☠]/g,
    "",
  );

  if (cursedBase.length > 60) cursedBase = cursedBase.slice(0, 60);

  return cursedBase + ext;
}

// ── SVG vector-warp — SVGs are text, so bend the geometry itself ──
// Jitter path/shape coordinates (stays valid XML, unlike byte-flipping which
// just kills the parser). At high chaos the palette rots too.
function warpSVG(src, chaos, rnd) {
  const jit = (numStr) => {
    const v = parseFloat(numStr);
    if (!isFinite(v)) return numStr;
    if (rnd() > 0.25 + chaos * 0.55) return numStr;
    const mag = Math.abs(v) * chaos * 0.25 + chaos * 6;
    const j = v + (rnd() - 0.5) * 2 * mag;
    return String(Math.round(j * 100) / 100);
  };
  let out = src.replace(
    /\b(d|points)="([^"]*)"/g,
    (m, attr, val) =>
      `${attr}="${val.replace(/-?\d*\.?\d+(?:e-?\d+)?/gi, jit)}"`,
  );
  out = out.replace(
    /\b(cx|cy|x|y|x1|y1|x2|y2|r|rx|ry)="(-?\d*\.?\d+)"/g,
    (m, attr, val) => `${attr}="${jit(val)}"`,
  );
  if (chaos > 0.5) {
    // rotate hex colors (RGB → GBR) — palette possession
    out = out.replace(/#([0-9a-fA-F]{6})\b/g, (m, hex) =>
      rnd() < chaos * 0.7 ? "#" + hex.slice(2) + hex.slice(0, 2) : m,
    );
  }
  return out;
}

// ── mutagenic cross-talk (render text to image, hex dump binary) ──
async function renderTextToImage(text, rnd, chaos) {
  const canvas = document.createElement("canvas");
  const lines = text.split("\n").slice(0, 40); // limit to 40 lines
  const lineH = 18;
  canvas.width = 640;
  canvas.height = Math.max(120, lines.length * lineH + 30);

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0c0a15";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(0, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  for (let i = 0; i < canvas.width; i += 40) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, canvas.height);
    ctx.stroke();
  }

  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "rgba(57, 255, 20, 0.95)"; // acid green
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i].slice(0, 80), 20, 25 + i * lineH);
  }

  try {
    const { maybeMutateImage } = await import("./corrupt/mutations.js");
    let blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    const m = await maybeMutateImage(blob, "image/png", { rnd, chaos });
    return m.blob;
  } catch {
    return await new Promise((r) => canvas.toBlob(r, "image/png"));
  }
}

function makeCursedHexDump(buf, rnd, chaos) {
  const limit = Math.min(buf.length, 1200);
  let hexLines = [];
  const chars = "░▒▓█☠☣⚡";
  for (let i = 0; i < limit; i += 16) {
    const chunk = buf.slice(i, i + 16);
    const hex = Array.from(chunk)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join(" ");
    let textRep = Array.from(chunk)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : "."))
      .join("");

    if (rnd() < chaos * 0.3) {
      const idx = Math.floor(rnd() * textRep.length);
      const gl = chars[Math.floor(rnd() * chars.length)];
      textRep = textRep.slice(0, idx) + gl + textRep.slice(idx + 1);
    }

    hexLines.push(
      `${i.toString(16).padStart(6, "0")}  ${hex.padEnd(48, " ")}  |${textRep}|`,
    );
  }
  return hexLines.join("\n");
}

// ── occult steganography & polyglot appends ──
const OCCULT_PROPHECIES = [
  "Praise Bob. Slack is the only sovereign currency.",
  "The static speaks: your files are temporary, your soul is in the intent.",
  "We front-load because we are precise and we are deadly.",
  "SOFTWARE IS POLITICS. Support sovereign networks.",
  "The moon pull alters the bytes. Re-roll the void.",
  "† THE SYSTEM IS STABLE BUT GHOSTS ARE IN THE BUFFER †",
  "Vampire hours flow: 02:00 AEST under the gloaming.",
  "Do not let the subscription economy harvest your soul.",
];

function hideSecretText(visibleText, secretText) {
  let binary = "";
  for (let i = 0; i < secretText.length; i++) {
    const binChar = secretText.charCodeAt(i).toString(2).padStart(8, "0");
    binary += binChar + " ";
  }
  const hidden = binary
    .split("")
    .map((char) => {
      if (char === "0") return "\u200B";
      if (char === "1") return "\u200C";
      return "\u200D";
    })
    .join("");

  if (visibleText.length > 1) {
    return visibleText[0] + hidden + visibleText.slice(1);
  }
  return visibleText + hidden;
}

function appendStegTrailer(bytes, secretText) {
  const encoder = new TextEncoder();
  const trailer = encoder.encode(
    `\n--- OCCULT TRANSMISSION ---\n${secretText}\n--- END TRANSMISSION ---\n`,
  );
  const merged = new Uint8Array(bytes.length + trailer.length);
  merged.set(bytes);
  merged.set(trailer, bytes.length);
  return merged;
}

function textToBrainfuck(str) {
  let bf = "";
  let lastVal = 0;
  const limitStr = str.slice(0, 150);
  for (let i = 0; i < limitStr.length; i++) {
    const code = limitStr.charCodeAt(i);
    const diff = code - lastVal;
    if (diff > 0) {
      bf += "+".repeat(diff);
    } else if (diff < 0) {
      bf += "-".repeat(Math.abs(diff));
    }
    bf += ".";
    lastVal = code;
  }
  return bf;
}

async function convertImageToAscii(file) {
  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    image.src = url;
  });

  const cols = 80;
  const rows = Math.round((img.height / img.width) * cols * 0.55);

  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, cols, rows);
  const { data } = ctx.getImageData(0, 0, cols, rows);

  const blockChars = " ░▒▓█";
  let asciiStr = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const gray = (data[i] + data[i + 1] + data[i + 2]) / 3;
      const charIndex = Math.floor((gray / 255) * (blockChars.length - 1));
      asciiStr += blockChars[charIndex];
    }
    asciiStr += "\n";
  }
  return asciiStr;
}

// ── corrupt one file ──
async function corruptOne(
  file,
  intensity,
  kind,
  rnd,
  chaos,
  input,
  onProgress,
) {
  // Mutagenic Roll (Cross-Talk): scales with chaos, max 15% odds at 99
  const triggerCrossTalk = chaos > 0.4 && rnd() < chaos * 0.15;
  if (triggerCrossTalk) {
    if (kind === "text") {
      const raw = await file.text();
      const text = raw.substring(0, 2000); // safety cap
      const imgBlob = await renderTextToImage(text, rnd, chaos);
      const newName = cursedName(file.name, rnd, chaos).replace(
        /\.[^.]+$/,
        ".png",
      );
      return result(
        imgBlob,
        newName,
        "image/png",
        file.size,
        "transmuted to image",
        { kind: "image" },
      );
    }
    if (kind === "image") {
      const roll = rnd();
      if (roll < 0.5) {
        // Cross-Talk: Image ➔ Audio (Synesthetic loop)
        try {
          const { sonifyImage } = await import("./corrupt/sonify.js");
          const { blob } = await sonifyImage(file, { seconds: 4 });
          const newName = cursedName(file.name, rnd, chaos).replace(
            /\.[^.]+$/,
            ".wav",
          );
          return result(
            blob,
            newName,
            "audio/wav",
            file.size,
            "sonified to wave",
            { kind: "audio" },
          );
        } catch {
          // Fall back to standard path
        }
      } else {
        // Cross-Talk: Image ➔ ASCII blocks text!
        try {
          const ascii = await convertImageToAscii(file);
          const newName = cursedName(file.name, rnd, chaos).replace(
            /\.[^.]+$/,
            ".txt",
          );
          return result(
            new Blob([ascii], { type: "text/plain" }),
            newName,
            "text/plain",
            file.size,
            "transmuted to ascii blocks",
            { kind: "text", text: ascii },
          );
        } catch {
          // Fall back
        }
      }
    }
    if (kind === "binary" || kind === "image" || kind === "video") {
      const buf = new Uint8Array(await file.arrayBuffer());
      const hexDump = makeCursedHexDump(buf, rnd, chaos);
      const txtBlob = new Blob([hexDump], { type: "text/plain" });
      const newName = cursedName(file.name, rnd, chaos).replace(
        /\.[^.]+$/,
        ".txt",
      );
      return result(
        txtBlob,
        newName,
        "text/plain",
        file.size,
        "decompiled to static",
        { kind: "text", text: hexDump },
      );
    }
  }

  // ── SVG: vector-warp (geometry jitter — the file stays a living SVG) ──
  if (/\.svg$/i.test(file.name) || (file.type || "").includes("svg")) {
    try {
      const src = await file.text();
      const warped = warpSVG(src, chaos, rnd);
      if (warped !== src) {
        return result(
          new Blob([warped], { type: "image/svg+xml" }),
          cursedName(file.name, rnd, chaos),
          "image/svg+xml",
          file.size,
          "vector-warped" + (chaos > 0.5 ? " + palette-possessed" : ""),
          { kind: "image" },
        );
      }
    } catch {
      /* unreadable svg → fall through */
    }
  }

  // ── DOCX: exorcise the text out (lazy mammoth), then run the deck ──
  if (
    /\.docx$/i.test(file.name) ||
    (file.type || "").includes("officedocument.wordprocessingml")
  ) {
    try {
      const mammoth = await import("mammoth");
      const arrayBuffer = await file.arrayBuffer();
      const { value } = await mammoth.extractRawText({ arrayBuffer });
      if (value && value.trim()) {
        const { text, note } = mangleText(value, { rnd, chaos });
        const newName = cursedName(file.name, rnd, chaos).replace(
          /\.docx$/i,
          ".txt",
        );
        return result(
          new Blob([text], { type: "text/plain" }),
          newName,
          "text/plain",
          file.size,
          "exorcised + " + note,
          { kind: "text", text },
        );
      }
    } catch {
      /* not a real docx → fall through to byte-rot */
    }
  }

  if (kind === "text") {
    const raw = await file.text();
    // Full preset deck: zalgo, Burroughs cut-up, vaporwave, homoglyph,
    // scramble, leetspeak, stutter, static, mirror, repetition — cosmos picks
    // one (two stacked at high chaos).
    let { text, note } = mangleText(raw, { rnd, chaos });

    // OCCULT STEGANOGRAPHY: Hide invisible prophecy at higher chaos (odds scale)
    if (chaos > 0.3 && rnd() < 0.5) {
      const prophecy =
        OCCULT_PROPHECIES[Math.floor(rnd() * OCCULT_PROPHECIES.length)];
      text = hideSecretText(text, prophecy);
      note += " + steganographed";
    }

    // Brainfuck roll: 8% chance at max chaos
    if (chaos > 0.6 && rnd() < chaos * 0.12) {
      text = textToBrainfuck(text);
      note = "brainfuck'd";
    }

    return result(
      new Blob([text], { type: "text/plain" }),
      cursedName(file.name, rnd, chaos),
      "text/plain",
      file.size,
      note,
      { kind, text },
    );
  }

  // ── AUDIO: preset deck (bitcrush / vinyl warp / reverse / …) ──
  if (kind === "audio") {
    const { mangleAudio } = await import("./corrupt/audioMangle.js");
    const { blob, note } = await mangleAudio(file, { rnd, chaos, onProgress });
    return result(
      blob,
      cursedName(file.name, rnd, chaos).replace(/\.[^.]+$/, ".wav"),
      "audio/wav",
      file.size,
      note,
      { kind },
    );
  }
  // ── VIDEO: frame-glitch re-film (always PLAYABLE, ≤20s webm). The raw
  // byte datamosh below stays as the fallback for undecodable input.
  if (kind === "video") {
    try {
      const { mangleVideo } = await import("./corrupt/videoMangle.js");
      const m = await mangleVideo(file, { rnd, chaos, input, onProgress });
      const newName = cursedName(file.name, rnd, chaos).replace(
        /\.[^.]+$/,
        ".webm",
      );
      return result(m.blob, newName, "video/webm", file.size, m.note, {
        kind,
      });
    } catch {
      /* can't decode / no recorder → raw byte datamosh below */
    }
  }

  // ── IMAGE: canvas preset deck first (recognizable-with-range), verified
  // databend layered on top past deep-glitch chaos. GIFs skip this — the
  // canvas would freeze their animation; their palette mangle lives below.
  if (kind === "image" && !(file.type || "").includes("gif")) {
    try {
      const { corruptImage } = await import("./corrupt/mutations.js");
      const m = await corruptImage(file, file.type, { rnd, chaos, input });
      let bytes = new Uint8Array(await m.blob.arrayBuffer());
      let note =
        (m.databent ? "databent + " : "") + (m.mutations.join("+") || "cursed");
      if (chaos > 0.4) {
        const prophecy =
          OCCULT_PROPHECIES[Math.floor(rnd() * OCCULT_PROPHECIES.length)];
        bytes = appendStegTrailer(bytes, prophecy);
        note += " + polyglotted";
      }
      const outBlob = new Blob([bytes], { type: m.blob.type });
      const ext = m.blob.type === "image/png" ? ".png" : ".jpg";
      const newName = cursedName(file.name, rnd, chaos).replace(
        /\.[^.]+$/,
        ext,
      );
      return result(outBlob, newName, m.blob.type, file.size, note, { kind });
    } catch {
      /* undecodable image → fall through to the raw byte mangler */
    }
  }

  // gif / video / binary (and undecodable images) → format-aware byte mangler
  let buf = new Uint8Array(await file.arrayBuffer());
  const type = file.type || "application/octet-stream";
  // GIF palette glitches need chaos-level rates to be visible — the generic
  // intensity band (≤0.12) barely touches the global color table.
  const byteIntensity = type.includes("gif")
    ? Math.max(intensity, 0.1 + chaos * 0.7)
    : intensity;
  mangle(buf, type, byteIntensity);

  // POLYGLOT APPEND: Append invisible prophecy at the end of the byte array!
  if (chaos > 0.4) {
    const prophecy =
      OCCULT_PROPHECIES[Math.floor(rnd() * OCCULT_PROPHECIES.length)];
    buf = appendStegTrailer(buf, prophecy);
  }

  const blob = new Blob([buf], { type });
  let note =
    kind === "video"
      ? "datamoshed"
      : kind === "image"
        ? type.includes("gif")
          ? "palette-cursed"
          : "databent"
        : "byte-rotted";

  if (chaos > 0.4) {
    note += " + polyglotted";
  }

  return result(
    blob,
    cursedName(file.name, rnd, chaos),
    blob.type || type,
    file.size,
    note,
    { kind },
  );
}

/**
 * Top-level entry. `amount` is the chaos slider 0–99; `roll` bumps the cosmic
 * seed for a fresh draw (re-roll). Returns { results, reading }.
 */
export async function corrupt(
  fileList,
  { amount = 40, roll = 0, input = {}, onProgress } = {},
) {
  const files = [...fileList];
  if (files.length === 0) return { results: [], reading: null };

  // Consult the cosmos once per batch, seed the mangler.
  const reading = await gather(new Date(), input);
  const rnd = makeRng((reading.seed + roll * 0x9e3779b1) >>> 0);
  setRng(rnd);
  const intensity = sliderToIntensity(amount) * reading.intensityScale;
  const chaos = Math.max(0, Math.min(1, amount / 99)); // 0..1 base chaos
  // Cosmic scale modifies the visual chaos intensity.
  const cosmicChaos = Math.min(1.0, chaos * (reading.intensityScale / 1.5));

  const richInput = {
    ...input,
    voidPull: reading.sources.moon.voidPull,
    decay: reading.sources.battery.decay,
    wh: reading.sources.witchingHour,
    intensityScale: reading.intensityScale,
    // synth-routing denominators (mouse x/y sweep effect params against these)
    viewW: typeof window !== "undefined" ? window.innerWidth : 0,
    viewH: typeof window !== "undefined" ? window.innerHeight : 0,
  };

  const out = [];
  let i = 0;
  for (const file of files) {
    onProgress?.(i / files.length);
    const kind = kindOf(file);
    try {
      out.push(
        await corruptOne(
          file,
          intensity,
          kind,
          rnd,
          cosmicChaos,
          richInput,
          onProgress,
        ),
      );
    } catch (err) {
      console.warn("corrupt failed for", file.name, err);
      out.push(
        result(file, file.name, file.type, file.size, "wouldn't break", {
          kind,
          error: String(err),
        }),
      );
    }
    i++;
  }
  onProgress?.(1);
  return { results: out, reading };
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { omen } from "./corrupt/entropy.js";
