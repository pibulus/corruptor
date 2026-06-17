// ===================================================================
// CORRUPT SERVICE — the "wreck anything" engine (inverse of DrShrink)
// ===================================================================
//
// Philosophy: one option (a chaos slider), pure entropy. Drop a file → get a
// gloriously cursed one back. One file → the most-shareable corruption for its
// type. The cosmos (moon, hour, battery) modulates every curse — no two alike.
//
// Engine: format-aware byte mangler (mangle.js, from willbearfruits/wrong, MIT)
// handles image + video (datamosh). Text gets zalgo'd. Audio falls back to
// byte-rot until a real bitcrush lands. All client-side, zero network.

import { mangle, setRng } from "./corrupt/mangle.js";
import { gather, makeRng } from "./corrupt/entropy.js";

// ── slider → intensity ──
// wrong's proven band: subtle 0.003 → datamosh 0.06, cap ~0.12. Quadratic so the
// low end stays gentle and the top end annihilates.
const MIN_I = 0.0015;
const MAX_I = 0.12;
export function sliderToIntensity(amount) {
  const t = Math.max(0, Math.min(99, amount)) / 99;
  return MIN_I + (MAX_I - MIN_I) * (t * t);
}

// ── type detection ──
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

// Result shape mirrors DrShrink's so the page consumes it unchanged. `saved`
// is meaningless for corruption (the file's the same size), so we repurpose the
// card to show the curse kind + omen instead. Keep the fields for compatibility.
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

// ── zalgo (text) — pools + density from willbearfruits/wrong ──
const ZALGO_UP = ["̍","̎","̄","̅","̿","̑","̆","̐","͒","͗","͑","̇","̈","̊","͂","̓","̈́","͊","͋","͌","̃","̂","̌","͐","̀","́","̋","̏","̒","̔","̽","̉","ͣ","ͤ","ͥ","ͦ","ͧ","ͨ","ͩ","ͪ","ͫ","ͬ","ͭ","ͮ","ͯ","̾","͛","͆","̚"];
const ZALGO_DOWN = ["̖","̗","̘","̙","̜","̝","̞","̟","̠","̤","̥","̦","̩","̪","̫","̬","̭","̮","̯","̰","̱","̲","̳","̹","̺","̻","̼","ͅ","͇","͈","͉","͍","͎","͓","͔","͕","͖","͙","͚","̣"];
const ZALGO_MID = ["̕","̛","͘","̡","̢","̧","̨","̴","̵","̶","͏","͡","҉"];

function zalgoize(s, density, rnd) {
  if (density <= 0) return s;
  let out = "";
  for (const ch of s) {
    out += ch;
    if (ch === " " || ch === "\n") continue;
    const n = (rnd() * density * 14) | 0;
    for (let i = 0; i < n; i++) {
      const r = rnd();
      const pool = r < 0.45 ? ZALGO_UP : r < 0.9 ? ZALGO_DOWN : ZALGO_MID;
      out += pool[(rnd() * pool.length) | 0];
    }
  }
  return out;
}

// ── corrupt one file ──
async function corruptOne(file, intensity, kind, rnd, chaos, onProgress) {
  if (kind === "text") {
    const raw = await file.text();
    const density = Math.min(1, intensity / MAX_I); // map intensity → 0..1 density
    const text = zalgoize(raw, density, rnd);
    return result(
      new Blob([text], { type: "text/plain" }),
      cursedName(file.name),
      "text/plain",
      file.size,
      "zalgo'd",
      { kind, text },
    );
  }
  if (kind === "audio") {
    // ffmpeg preset deck — the cosmos picks + tunes one. Lazy-loaded.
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
  // image / video / binary → format-aware byte mangler
  const buf = new Uint8Array(await file.arrayBuffer());
  mangle(buf, file.type || "application/octet-stream", intensity);
  const type = file.type || "application/octet-stream";
  let blob = new Blob([buf], { type });
  let note = kind === "video" ? "datamoshed" : kind === "image" ? "databent" : "byte-rotted";

  // RARE BONUS MUTATIONS — images might get unannounced extra weirdness on top
  // (invert / flip / rgb-shift / scan-tear / posterize), cosmos-seeded.
  if (kind === "image") {
    try {
      const { maybeMutateImage } = await import("./corrupt/mutations.js");
      const m = await maybeMutateImage(blob, type, { rnd, chaos });
      if (m.mutations.length) {
        blob = m.blob;
        note += " + " + m.mutations.join("+");
      }
    } catch { /* mutation is a bonus; never let it break the core curse */ }
  }

  return result(blob, cursedName(file.name), blob.type || type, file.size, note, { kind });
}

/**
 * Top-level entry. `amount` is the chaos slider 0–99; `roll` bumps the cosmic
 * seed for a fresh draw (re-roll). Returns { results, reading } so the UI can
 * show the omen. Each file corrupts independently.
 */
export async function corrupt(fileList, { amount = 40, roll = 0, onProgress } = {}) {
  const files = [...fileList];
  if (files.length === 0) return { results: [], reading: null };

  // Consult the cosmos once per batch, seed the mangler.
  const reading = await gather();
  const rnd = makeRng((reading.seed + roll * 0x9e3779b1) >>> 0);
  setRng(rnd);
  const intensity = sliderToIntensity(amount) * reading.intensityScale;
  const chaos = Math.max(0, Math.min(1, amount / 99)); // 0..1 for effect tuning

  const out = [];
  let i = 0;
  for (const file of files) {
    onProgress?.(i / files.length);
    const kind = kindOf(file);
    try {
      out.push(await corruptOne(file, intensity, kind, rnd, chaos, onProgress));
    } catch (err) {
      // graceful degradation: a curse that throws shouldn't kill the batch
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

// re-export so the page can read the omen
export { omen } from "./corrupt/entropy.js";
