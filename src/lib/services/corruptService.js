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

const MIN_I = 0.0015;
const MAX_I = 0.12;

export function sliderToIntensity(amount) {
  const t = Math.max(0, Math.min(99, amount)) / 99;
  return MIN_I + (MAX_I - MIN_I) * (t * t);
}

const TEXT_RE =
  /\.(txt|md|markdown|csv|tsv|json|log|xml|yaml|yml|js|ts|css|html?|c|cpp|h|py|rb|go|rs|sh)$/i;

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

function cursedName(name) {
  const dot = name.lastIndexOf(".");
  if (dot < 1) return name + ".cursed";
  return name.slice(0, dot) + ".cursed" + name.slice(dot);
}

// ── corrupt one file ──
async function corruptOne(file, intensity, kind, rnd, chaos, onProgress) {
  // ── TEXT: preset deck (zalgo / burroughs / vaporwave / homoglyph / …) ──
  if (kind === "text") {
    const { mangleText } = await import("./corrupt/textMangle.js");
    const raw = await file.text();
    const { text, note } = mangleText(raw, { rnd, chaos });
    return result(
      new Blob([text], { type: "text/plain" }),
      cursedName(file.name),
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
      cursedName(file.name).replace(/\.[^.]+$/, ".wav"),
      "audio/wav",
      file.size,
      note,
      { kind },
    );
  }

  // ── IMAGE: canvas mutations first (primary artistic path) ──
  // The approach: decode → apply canvas mutation deck (always fires) → at high
  // chaos, optionally layer byte-mangle on top as "deep glitch." This keeps the
  // original recognizable at low/medium chaos while giving true wreckage at max.
  if (kind === "image") {
    let blob = new Blob([await file.arrayBuffer()], { type: file.type || "image/jpeg" });
    const type = file.type || "image/jpeg";
    let noteParts = [];

    // Primary: canvas-based mutations (always fires)
    try {
      const { mutateImage } = await import("./corrupt/mutations.js");
      const m = await mutateImage(blob, type, { rnd, chaos });
      if (m.mutations.length) {
        blob = m.blob;
        noteParts.push(...m.mutations);
      }
    } catch { /* canvas path is primary; if it fails, fall through to byte-mangle */ }

    // Deep glitch layer: byte-mangle the (already-mutated) result at high chaos
    // Byte intensity is reduced because canvas mutations already provide the
    // primary wreckage — this is just the extra dimension of glitch.
    if (chaos > 0.55) {
      const byteIntensity = intensity * chaos * 0.4;
      const buf = new Uint8Array(await blob.arrayBuffer());
      mangle(buf, blob.type || "image/jpeg", byteIntensity);
      blob = new Blob([buf], { type: blob.type || "image/jpeg" });
      noteParts.push("deep-glitch");
    }

    const note = noteParts.length ? noteParts.join("+") : "cursed";
    return result(blob, cursedName(file.name), blob.type || type, file.size, note, { kind });
  }

  // ── VIDEO / BINARY: format-aware byte mangler ──
  const buf = new Uint8Array(await file.arrayBuffer());
  mangle(buf, file.type || "application/octet-stream", intensity);
  const type = file.type || "application/octet-stream";
  const blob = new Blob([buf], { type });
  const note = kind === "video" ? "datamoshed" : "byte-rotted";

  return result(blob, cursedName(file.name), blob.type || type, file.size, note, { kind });
}

/**
 * Top-level entry. `amount` is the chaos slider 0–99; `roll` bumps the cosmic
 * seed for a fresh draw (re-roll). Returns { results, reading }.
 */
export async function corrupt(fileList, { amount = 40, roll = 0, onProgress } = {}) {
  const files = [...fileList];
  if (files.length === 0) return { results: [], reading: null };

  const reading = await gather();
  const rnd = makeRng((reading.seed + roll * 0x9e3779b1) >>> 0);
  setRng(rnd);
  const intensity = sliderToIntensity(amount) * reading.intensityScale;
  const chaos = Math.max(0, Math.min(1, amount / 99));

  const out = [];
  let i = 0;
  for (const file of files) {
    onProgress?.(i / files.length);
    const kind = kindOf(file);
    try {
      out.push(await corruptOne(file, intensity, kind, rnd, chaos, onProgress));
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
