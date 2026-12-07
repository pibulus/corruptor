// ===================================================================
// entropy.js — real-world entropy for the corruptor
// ===================================================================
// Corruptor doesn't roll dice, it consults the cosmos. Each corruption
// draws from the actual state of the world at the instant you hit it:
// time of day, moon phase, battery, viewport geometry, hardware noise.
//
// Crucially: when dialing the chaos slider on an already-dropped file,
// callers pass `input.baseSeed` so the cosmic recipe STAYS LOCKED while
// intensity scales smoothly from gentle wonk to total annihilation.
// ===================================================================

// ── Seeded RNG (mulberry32) ────────────────────────────────────────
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

// Derive a child RNG stream from a parent seed + salt so sub-effects
// never shift each other's random draws when chaos changes loop counts.
export function forkRng(seed, salt = 1) {
  const mixed =
    ((seed >>> 0) ^ Math.imul(salt | 1, 0x85ebca6b) ^ 0xc2b2ae35) >>> 0;
  const r = makeRng(mixed);
  r(); // warm first draw
  return r;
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
    if (!b) return { level: 1, charging: true, decay: 0 };
    return { level: b.level, charging: b.charging, decay: 1 - b.level };
  } catch {
    return { level: 1, charging: true, decay: 0 };
  }
}

/**
 * Calibrate slider (0..99) + cosmic intensityScale into a smooth 0.03..1.0
 * chaos parameter. Unlike the old formula (which pinned slider >=42 to 1.0
 * on new-moon nights and capped noon at 0.66), this keeps the FULL 0..99
 * dial responsive at all hours while still breathing with the sky.
 */
const CURVE_EXPONENTS = {
  smooth: 1.28,
  linear: 1.0,
  feral: 0.72,
};

export function computeChaos(amount, intensityScale = 1.2, curve = "smooth") {
  const t = Math.max(0, Math.min(99, amount)) / 99;
  const exp = CURVE_EXPONENTS[curve] ?? 1.28;
  const curved = Math.pow(t, exp);
  const base = 0.035 + 0.965 * curved;
  // Subtle ±10% cosmic breath that still converges cleanly at both ends
  const skyBias = Math.max(
    -0.08,
    Math.min(0.12, (intensityScale - 1.35) * 0.1),
  );
  const envelope = Math.sin(t * Math.PI); // 0 at ends, 1 in middle → 0 stays gentle, 99 hits 1.0
  return Math.max(0.025, Math.min(1.0, base + skyBias * envelope));
}

// ── Gather everything into one reading ─────────────────────────────
export async function gather(date = new Date(), input = {}) {
  const m = moon(date);
  const wh = witchingHour(date);
  const bat = await battery();

  const viewW = typeof window !== "undefined" ? window.innerWidth : 1280;
  const viewH = typeof window !== "undefined" ? window.innerHeight : 800;
  const px = input.x ?? Math.round(viewW * 0.5);
  const py = input.y ?? Math.round(viewH * 0.5);
  const modifierMult = (input.shift ? 1.2 : 1.0) * (input.alt ? 1.35 : 1.0);

  // Preserve baseSeed when dialing the slider on the same drop!
  let baseSeed = input.baseSeed;
  if (typeof baseSeed !== "number" || !baseSeed) {
    const timeJitter =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    baseSeed =
      (cryptoSeed() ^
        Math.imul(Math.round(px), 12345) ^
        Math.imul(Math.round(py), 67890) ^
        Math.imul(viewW, 345) ^
        Math.imul(viewH, 678) ^
        Math.imul(Math.round(timeJitter * 1000), 98765) ^
        Math.imul(Math.round(m.phase * 1e6), 2654435761)) >>>
      0;
    if (baseSeed === 0) baseSeed = 0xdeadbeef;
  }

  const intensityScale =
    (1 + wh * 0.6) *
    (1 + m.voidPull * 0.4) *
    (1 + (bat.decay || 0) * 0.25) *
    modifierMult;

  return {
    seed: baseSeed,
    baseSeed,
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
  if (wh > 0.85) bits.push("witching hour peaks");
  else if (wh > 0.5) bits.push("night static rises");
  else bits.push("daylight tempers the signal");
  if (m.voidPull > 0.7) bits.push("void pulls hard");
  if (bat.decay > 0.7) bits.push("low battery decay");
  bits.push(`→ ${reading.intensityScale.toFixed(2)}× omen`);
  return bits.join(" · ");
}
