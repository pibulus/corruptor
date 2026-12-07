// ===================================================================
// CORRUPT SERVICE — the "wreck anything" engine (inverse of DrShrink)
// ===================================================================
//
// Seed-locked & channel-aware:
//   - Dropping a file draws a cosmic baseSeed (moon, hour, battery, drop pos).
//   - Dragging the chaos slider preserves baseSeed + roll so the EXACT effect
//     smoothly dials from gentle wonk (0) to total annihilation (99).
//   - Clicking "re-curse" increments `roll`, dealing a fresh recipe at the
//     current chaos level.
//   - Cross-media transmutations (glitch-loop video, zine card, spectrogram
//     audio, raw byte-vision) live as intentional 1-click gremlin spells
//     rather than randomly hijacking your file mid-dial.

import { mangle, setRng } from "./corrupt/mangle.js";
import { gather, makeRng, forkRng, computeChaos } from "./corrupt/entropy.js";
import { mangleText, TEXT_CHANNELS } from "./corrupt/textMangle.js";
import { IMAGE_CHANNELS } from "./corrupt/mutations.js";
import { AUDIO_CHANNELS } from "./corrupt/audioMangle.js";

const MIN_I = 0.0012;
const MAX_I = 0.11;

export function sliderToIntensity(amount) {
  const t = Math.max(0, Math.min(99, amount)) / 99;
  return MIN_I + (MAX_I - MIN_I) * (t * t);
}

const TEXT_RE =
  /\.(txt|md|markdown|csv|tsv|json|log|xml|yaml|yml|js|ts|css|html?|c|cpp|h|py|rb|go|rs|sh|srt|vtt|ini|toml|conf|env|tex)$/i;

export function kindOf(file) {
  const name = file?.name || "";
  const t = (file?.type || "").toLowerCase();
  if (/\.docx$/i.test(name) || t.includes("officedocument.wordprocessingml")) {
    return "text";
  }
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  if (t.startsWith("text/") || TEXT_RE.test(name)) return "text";
  return "binary";
}

export function channelsForKind(kind) {
  if (kind === "image") return IMAGE_CHANNELS;
  if (kind === "text") return TEXT_CHANNELS;
  if (kind === "audio") return AUDIO_CHANNELS;
  return [];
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
  "☉",
  "☿",
  "♀",
  "⛤",
  "✦",
];
const ANSI_BLOCKS = ["░", "▒", "▓", "█", "▄", "▀", "■", "▚", "▛", "▟"];

export function cursedName(name, rnd = Math.random, chaos = 0) {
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

  cursedBase = cursedBase.replace(/\s+/g, "_");
  cursedBase = cursedBase.replace(
    /[^a-zA-Z0-9_\-.[\]()△▽◇◯□▪▫•°∞∴∵≈≡∂∇†‡ψ⛧☾▢☉☿♀♁♂♃♄⛤✦░▒▓█▄▀■▖▗▘▙▚▛▜▝▞▟☠]/g,
    "",
  );
  if (cursedBase.length > 60) cursedBase = cursedBase.slice(0, 60);
  return cursedBase + ext;
}

// ── SVG vector-warp — SVGs are XML, so bend the geometry & palette ──
function warpSVG(src, chaos, rnd) {
  const jit = (numStr) => {
    const v = parseFloat(numStr);
    if (!isFinite(v)) return numStr;
    if (rnd() > 0.28 + chaos * 0.58) return numStr;
    const mag = Math.abs(v) * chaos * 0.22 + chaos * 5.5;
    const j = v + (rnd() - 0.5) * 2 * mag;
    return String(Math.round(j * 100) / 100);
  };
  let out = src.replace(
    /\b(d|points)="([^"]*)"/g,
    (_m, attr, val) =>
      `${attr}="${val.replace(/-?\d*\.?\d+(?:e-?\d+)?/gi, jit)}"`,
  );
  out = out.replace(
    /\b(cx|cy|x|y|x1|y1|x2|y2|r|rx|ry)="(-?\d*\.?\d+)"/g,
    (_m, attr, val) => `${attr}="${jit(val)}"`,
  );
  if (chaos > 0.45) {
    out = out.replace(/#([0-9a-fA-F]{6})\b/g, (m, hex) =>
      rnd() < chaos * 0.72 ? "#" + hex.slice(2) + hex.slice(0, 2) : m,
    );
  }
  return out;
}

// ── Subtle polyglot prophecy trailer for binary/image downloads ──
const OCCULT_PROPHECIES = [
  "Praise Bob. Slack is the only sovereign currency.",
  "The static speaks: files are temporary, intent is eternal.",
  "SOFTWARE IS POLITICS. Support sovereign networks.",
  "The moon pull alters the bytes. Re-roll the void.",
  "† THE SYSTEM IS STABLE BUT GHOSTS ARE IN THE BUFFER †",
  "Vampire hours flow: 03:00 under the gloaming.",
];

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

// ── Corrupt one file ──
async function corruptOne(
  file,
  { intensity, kind, seed, chaos, channel = "wild", input, onProgress },
) {
  const nameRnd = forkRng(seed, 55);

  // ── SVG: vector geometry warp (stays a living scalable SVG) ──
  if (/\.svg$/i.test(file.name) || (file.type || "").includes("svg")) {
    try {
      const src = await file.text();
      const warped = warpSVG(src, chaos, forkRng(seed, 111));
      if (warped !== src) {
        return result(
          new Blob([warped], { type: "image/svg+xml" }),
          cursedName(file.name, nameRnd, chaos),
          "image/svg+xml",
          file.size,
          "vector-warped" + (chaos > 0.45 ? " + palette-shifted" : ""),
          { kind: "image", seed, chaos },
        );
      }
    } catch {
      /* fall through */
    }
  }

  // ── DOCX: exorcise raw prose via mammoth, then run the text deck ──
  if (
    /\.docx$/i.test(file.name) ||
    (file.type || "").includes("officedocument.wordprocessingml")
  ) {
    try {
      const mammoth = await import("mammoth");
      const arrayBuffer = await file.arrayBuffer();
      const { value } = await mammoth.extractRawText({ arrayBuffer });
      if (value && value.trim()) {
        const { text, note } = mangleText(value, { seed, chaos, channel });
        const newName = cursedName(file.name, nameRnd, chaos).replace(
          /\.docx$/i,
          ".txt",
        );
        return result(
          new Blob([text], { type: "text/plain" }),
          newName,
          "text/plain",
          file.size,
          "exorcised + " + note,
          { kind: "text", text, seed, chaos },
        );
      }
    } catch {
      /* not a valid docx → fall through */
    }
  }

  // ── TEXT: Burroughs cut-up, Gysin fold-in, Blackout dossier, Grimoire sigil… ──
  if (kind === "text") {
    const raw = await file.text();
    const { text, note } = mangleText(raw, { seed, chaos, channel });
    const outName = /\.[^.]+$/.test(file.name)
      ? cursedName(file.name, nameRnd, chaos)
      : `${cursedName(file.name, nameRnd, chaos)}.txt`;
    return result(
      new Blob([text], { type: "text/plain" }),
      outName,
      "text/plain",
      file.size,
      note,
      { kind: "text", text, seed, chaos },
    );
  }

  // ── AUDIO: instant Web Audio stereo DSP (+ ffmpeg fallback) ──
  if (kind === "audio") {
    const { mangleAudio } = await import("./corrupt/audioMangle.js");
    const { blob, note } = await mangleAudio(file, {
      seed,
      chaos,
      channel,
      onProgress,
    });
    return result(
      blob,
      cursedName(file.name, nameRnd, chaos).replace(/\.[^.]+$/, ".wav"),
      "audio/wav",
      file.size,
      note,
      { kind: "audio", seed, chaos },
    );
  }

  // ── VIDEO: frame-glitch re-film (playable <=20s webm) ──
  if (kind === "video") {
    try {
      const { mangleVideo } = await import("./corrupt/videoMangle.js");
      const m = await mangleVideo(file, {
        rnd: forkRng(seed, 313),
        chaos,
        input,
        onProgress,
      });
      const newName = cursedName(file.name, nameRnd, chaos).replace(
        /\.[^.]+$/,
        ".webm",
      );
      return result(m.blob, newName, "video/webm", file.size, m.note, {
        kind: "video",
        seed,
        chaos,
      });
    } catch {
      /* fall through to raw datamosh */
    }
  }

  // ── IMAGE: seed-locked canvas + localized databend deck ──
  if (kind === "image" && !(file.type || "").includes("gif")) {
    try {
      const { corruptImage } = await import("./corrupt/mutations.js");
      const m = await corruptImage(file, file.type, {
        seed,
        chaos,
        channel,
        input,
      });
      let bytes = new Uint8Array(await m.blob.arrayBuffer());
      let note =
        (m.mutations.join(" + ") || "cursed") +
        (m.databent ? " + databent" : "");

      if (chaos > 0.55) {
        const pRnd = forkRng(seed, 666);
        const prophecy =
          OCCULT_PROPHECIES[Math.floor(pRnd() * OCCULT_PROPHECIES.length)];
        bytes = appendStegTrailer(bytes, prophecy);
      }

      const outBlob = new Blob([bytes], { type: m.blob.type });
      const ext = m.blob.type === "image/png" ? ".png" : ".jpg";
      const newName = cursedName(file.name, nameRnd, chaos).replace(
        /\.[^.]+$/,
        ext,
      );
      return result(outBlob, newName, m.blob.type, file.size, note, {
        kind: "image",
        sourceBlob: file,
        seed,
        chaos,
      });
    } catch {
      /* undecodable image → fall through to raw byte mangler */
    }
  }

  // ── GIF / RAW BINARY / FALLBACK VIDEO: format-aware byte mangler ──
  let buf = new Uint8Array(await file.arrayBuffer());
  const type = file.type || "application/octet-stream";
  const byteRnd = forkRng(seed, 777);
  setRng(byteRnd);

  const byteIntensity = type.includes("gif")
    ? Math.max(intensity, 0.14 + chaos * 0.72)
    : intensity;
  mangle(buf, type, byteIntensity);

  if (chaos > 0.55) {
    const prophecy =
      OCCULT_PROPHECIES[Math.floor(byteRnd() * OCCULT_PROPHECIES.length)];
    buf = appendStegTrailer(buf, prophecy);
  }

  const blob = new Blob([buf], { type });
  const note =
    kind === "video"
      ? "datamoshed"
      : kind === "image"
        ? type.includes("gif")
          ? "palette-possessed gif"
          : "databent"
        : "byte-rotted + raw byte-vision";

  // For arbitrary binary files, synthesize a live Raw Byte-Vision bitmap so
  // every binary drop has an eerie visual memory-dump preview on stage!
  let visionBlob = null;
  if (kind === "binary") {
    try {
      const { bytesToRawVision } = await import("./corrupt/transmute.js");
      const v = await bytesToRawVision(buf, { chaos, seed });
      visionBlob = v.blob;
    } catch {
      visionBlob = null;
    }
  }

  return result(
    blob,
    cursedName(file.name, nameRnd, chaos),
    blob.type || type,
    file.size,
    note,
    { kind, visionBlob, seed, chaos },
  );
}

/**
 * Top-level entry.
 * - `amount`: chaos slider 0–99
 * - `roll`: increments on "re-curse" to deal a fresh recipe
 * - `channel`: optional flavor lock ("wild" default)
 * - `input.baseSeed`: keeps recipe locked while dragging the slider!
 */
export async function corrupt(
  fileList,
  {
    amount = 40,
    roll = 0,
    channel = "wild",
    input = {},
    options = {},
    onProgress,
  } = {},
) {
  const files = [...fileList];
  if (files.length === 0) return { results: [], reading: null };

  const reading = await gather(new Date(), input);
  const baseSeed = reading.seed >>> 0;
  const rollSeed = (baseSeed + Math.imul(roll, 0x9e3779b1)) >>> 0;
  setRng(makeRng(rollSeed));

  const chaos = computeChaos(
    amount,
    reading.intensityScale,
    options.chaosCurve || "smooth",
  );
  const intensity =
    sliderToIntensity(amount) * Math.min(1.8, reading.intensityScale);

  const richInput = {
    ...input,
    baseSeed,
    preserveResolution: Boolean(options.preserveResolution),
    voidPull: reading.sources.moon.voidPull,
    decay: reading.sources.battery.decay,
    wh: reading.sources.witchingHour,
    intensityScale: reading.intensityScale,
    viewW: typeof window !== "undefined" ? window.innerWidth : 1280,
    viewH: typeof window !== "undefined" ? window.innerHeight : 800,
  };

  const out = [];
  let i = 0;
  for (const file of files) {
    onProgress?.(i / files.length);
    const kind = kindOf(file);
    const fileSeed = (rollSeed ^ Math.imul(i + 1, 0x517cc1b7)) >>> 0;
    try {
      out.push(
        await corruptOne(file, {
          intensity,
          kind,
          seed: fileSeed,
          chaos,
          channel,
          input: richInput,
          onProgress,
        }),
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
