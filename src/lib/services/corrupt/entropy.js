// ===================================================================
// entropy.js — real-world entropy for the corruptor
// ===================================================================
// Corruptor doesn't roll dice, it consults the cosmos. Each corruption
// draws from the actual state of the world at the instant you hit it:
// time of day, moon phase, battery, device motion, hardware noise.
//
// Philosophy: NEVER block the drop zone. Cheap/instant sources (time,
// moon, crypto-random) are synchronous. Network/async sources (weather)
// warm a cache in the background and fail silent. The entropy should
// feel like magic that's already there, not a loading spinner.
// ===================================================================

// ── Seeded RNG (mulberry32) ────────────────────────────────────────
// Lets a cosmic seed produce a *reproducible* curse — same moment, same
// sky, same mangle. Re-roll bumps the seed so each roll is a fresh draw.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── True-ish entropy seed from the OS CSPRNG ───────────────────────
export function cryptoSeed() {
  const buf = new Uint32Array(1);
  (globalThis.crypto || {}).getRandomValues?.(buf);
  return buf[0] || (Date.now() * 2654435761) >>> 0;
}

// ── Moon phase (no network — pure orbital math) ────────────────────
// 0 = new, 0.5 = full. illum 0..1, voidPull 1 at new moon → 0 at full.
export function moon(date = new Date()) {
  const lp = 2551443; // synodic month, seconds
  const refNew = new Date(1970, 0, 7, 20, 35, 0).getTime() / 1000;
  let phase = ((date.getTime() / 1000 - refNew) % lp) / lp;
  if (phase < 0) phase += 1;
  const illum = 1 - Math.abs(0.5 - phase) * 2; // 0 new .. 1 full
  const names = [
    "🌑 new",
    "🌒 waxing crescent",
    "🌓 first quarter",
    "🌔 waxing gibbous",
    "🌕 full",
    "🌖 waning gibbous",
    "🌗 last quarter",
    "🌘 waning crescent",
  ];
  return {
    phase,
    illum,
    voidPull: 1 - illum,
    name: names[Math.round(phase * 8) % 8],
  };
}

// ── Time-of-day witching multiplier ────────────────────────────────
// 1.0 at midnight, 0.0 at noon — corruption peaks in the small hours.
export function witchingHour(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  return (Math.cos((h / 24) * 2 * Math.PI) + 1) / 2;
}

// ── Battery (async, optional) — low charge = more decay ────────────
export async function battery() {
  try {
    const b = await navigator.getBattery?.();
    if (!b) return { level: 1, charging: true };
    return { level: b.level, charging: b.charging, decay: 1 - b.level };
  } catch {
    return { level: 1, charging: true, decay: 0 };
  }
}

// ── Gather everything into one reading ─────────────────────────────
// Returns { seed, intensityScale, sources } — multiply your base chaos
// by intensityScale to fold the cosmos into the corruption.
export async function gather(date = new Date(), input = {}) {
  const m = moon(date);
  const wh = witchingHour(date);
  const bat = await battery();

  // Gather viewport & drop timing jitter
  const viewW = typeof window !== "undefined" ? window.innerWidth : 0;
  const viewH = typeof window !== "undefined" ? window.innerHeight : 0;
  const px = input.x || 0;
  const py = input.y || 0;
  const modifierMult = (input.shift ? 1.4 : 1.0) * (input.alt ? 1.8 : 1.0);
  const timeJitter = typeof performance !== "undefined" ? performance.now() : 0;

  const seed =
    (cryptoSeed() ^
      Math.imul(px, 12345) ^
      Math.imul(py, 67890) ^
      Math.imul(viewW, 345) ^
      Math.imul(viewH, 678) ^
      Math.imul(Math.round(timeJitter * 1000), 98765) ^
      Math.imul(Math.round(m.phase * 1e6), 2654435761) ^
      Math.imul(date.getHours() * 60 + date.getMinutes(), 40503)) >>>
    0;

  // Cosmic modulation of base chaos. Tuned so a clear-sky noon ≈ 1.0×,
  // and a new-moon witching-hour low-battery moment can ~3.5× the wreckage.
  const intensityScale =
    (1 + wh * 0.8) *
    (1 + m.voidPull * 0.5) *
    (1 + bat.decay * 0.3) *
    modifierMult;

  return {
    seed,
    intensityScale,
    sources: {
      moon: m,
      witchingHour: wh,
      battery: bat,
      localTime: date.toTimeString().slice(0, 5),
    },
  };
}

// ── Human-readable omen for the UI ─────────────────────────────────
export function omen(reading) {
  const { moon: m, witchingHour: wh, battery: bat } = reading.sources;
  const bits = [];
  bits.push(m.name);
  if (wh > 0.85) bits.push("the witching hour amplifies");
  else if (wh > 0.5) bits.push("dusk feeds it");
  else bits.push("daylight tempers it");
  if (m.voidPull > 0.7) bits.push("the void pulls hard");
  if (bat.decay > 0.7) bits.push("dying battery, desperate decay");
  bits.push(`→ ${reading.intensityScale.toFixed(2)}× chaos`);
  return bits.join(" · ");
}
