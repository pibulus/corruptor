// ===================================================================
// corruptService.js — the corrupt engine (inverse of dr_shrink's compress)
// ===================================================================
// Dispatch shape mirrors compressService: corrupt(files, { amount }) ->
// [{ name, blob, type, kind, text? }]. `amount` is the chaos slider, 0..99.
//
// Engines:
//   image/video  -> mangle() (format-aware byte corruption + datamosh)
//   text         -> zalgo (hand-rolled combining-mark insertion)
//   audio        -> bitcrush (TODO: lazy Web Audio, stub for now)
//   anything else-> mangle() generic byte-rot
//
// Re-roll = corrupt() again. Entropy is random, fresh curse each call.
// Strategies auto-rotate from the cosmic seed for visual variety.
// ===================================================================

import { mangle, setRng, STRATEGIES } from "./mangle.js";
import { pixelCorrupt, PIXEL_EFFECTS } from "./pixelmangle.js";
import { audioCorrupt, AUDIO_EFFECTS } from "./audiomangle.js";
import { applyTextEffect, TEXT_EFFECTS } from "./textmangle.js";
import { gather, makeRng } from "./entropy.js";

// ── Slider → intensity ─────────────────────────────────────────────
// wrong's proven band: subtle 0.003 -> heavy 0.02 -> datamosh 0.06, hard
// cap 0.2 for total annihilation. We ease the 0..99 slider across that
// band with a curve so the low end stays usable and the top end wrecks.
// v2: slightly higher ceiling for more dramatic results with patterns.
const MIN_I = 0.002;
const MAX_I = 0.15;
function sliderToIntensity(amount) {
  const t = Math.max(0, Math.min(99, amount)) / 99;
  return MIN_I + (MAX_I - MIN_I) * (t * t);
}

// ── Strategy picker — seeded for reproducible chaos ─────────────────
function pickStrategy(rng) {
  return STRATEGIES[Math.floor(rng() * STRATEGIES.length)];
}

// ── Type sniffing ──────────────────────────────────────────────────
function kindOf(file) {
  const t = (file.type || "").toLowerCase();
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  if (
    t.startsWith("text/") ||
    /\.(txt|md|json|csv|js|html|css|xml)$/i.test(file.name)
  )
    return "text";
  return "binary";
}

// ── Byte-level path (image/video/binary) ───────────────────────────
async function mangleBlob(file, intensity, strategy) {
  const buf = new Uint8Array(await file.arrayBuffer());
  mangle(buf, file.type || "application/octet-stream", intensity, strategy);
  const blob = new Blob([buf], {
    type: file.type || "application/octet-stream",
  });
  return { blob, type: file.type || "application/octet-stream" };
}

// ── Engine picker — auto-rotate corruption engines per file type ──
function pickEngine(rng, kind) {
  if (kind === "text") {
    const effect = TEXT_EFFECTS[Math.floor(rng() * TEXT_EFFECTS.length)];
    return { engine: "text", textEffect: effect };
  }
  if (kind === "image" && rng() < 0.45) {
    const effect = PIXEL_EFFECTS[Math.floor(rng() * PIXEL_EFFECTS.length)];
    return { engine: "pixel", pixelEffect: effect };
  }
  if (kind === "audio") {
    const effect = AUDIO_EFFECTS[Math.floor(rng() * AUDIO_EFFECTS.length)];
    return { engine: "audio", audioEffect: effect };
  }
  return { engine: "byte", strategy: pickStrategy(rng) };
}

// ── Main dispatch ──────────────────────────────────────────────────
export async function corrupt(fileList, { amount = 40, roll = 0 } = {}) {
  const files = Array.from(fileList);
  const out = [];

  const reading = await gather();
  const rng = makeRng((reading.seed + roll * 0x9e3779b1) >>> 0);
  setRng(rng);
  const intensity = sliderToIntensity(amount) * reading.intensityScale;

  for (const file of files) {
    const kind = kindOf(file);
    const base = { name: cursedName(file.name), kind };
    try {
      if (kind === "text") {
        const engine = pickEngine(rng, kind);
        const raw = await file.text();
        const density = Math.min(1, (amount / 99) * reading.intensityScale);
        const text = applyTextEffect(engine.textEffect, raw, density, rng);
        const blob = new Blob([text], { type: "text/plain" });
        out.push({
          ...base,
          blob,
          type: "text/plain",
          text,
          engine: "text",
          textEffect: engine.textEffect,
        });
      } else if (kind === "audio") {
        const engine = pickEngine(rng, kind);
        const r = await audioCorrupt(file, intensity, engine.audioEffect, rng);
        const name = base.name.replace(/\.[^.]+$/, ".wav");
        out.push({
          ...base,
          name,
          ...r,
          engine: "audio",
          audioEffect: engine.audioEffect,
        });
      } else {
        const engine = pickEngine(rng, kind);
        if (engine.engine === "pixel") {
          const r = await pixelCorrupt(
            file,
            intensity,
            engine.pixelEffect,
            rng,
          );
          out.push({
            ...base,
            ...r,
            engine: "pixel",
            pixelEffect: engine.pixelEffect,
          });
        } else {
          const r = await mangleBlob(file, intensity, engine.strategy);
          out.push({
            ...base,
            ...r,
            engine: "byte",
            strategy: engine.strategy,
          });
        }
      }
    } catch (err) {
      console.warn("corrupt failed for", file.name, err);
      out.push({
        ...base,
        blob: file,
        type: file.type,
        error: String(err),
        engine: "failed",
      });
    }
  }
  return { results: out, reading };
}

function cursedName(name) {
  const dot = name.lastIndexOf(".");
  if (dot < 1) return name + ".cursed";
  return name.slice(0, dot) + ".cursed" + name.slice(dot);
}

export { sliderToIntensity, kindOf };
