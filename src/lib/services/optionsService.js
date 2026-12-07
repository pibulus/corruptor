// ===================================================================
// OPTIONS — persisted fine-tuning preferences for Corruptor
// ===================================================================
// Local-only localStorage store. Every knob maps directly to real
// engine or CRT shell behavior — zero decorative toggles.

import { writable } from "svelte/store";
import { browser } from "$app/environment";

const KEY = "corruptor-options";

export const CHAOS_CURVES = [
  { id: "smooth", label: "Smooth", hint: "fine control low, surges late" },
  { id: "linear", label: "Linear", hint: "direct 1:1 dial response" },
  { id: "feral", label: "Feral", hint: "escalates fast and early" },
];

export const CRT_GLOW_LEVELS = [
  { id: "off", label: "Off" },
  { id: "subtle", label: "Subtle" },
  { id: "heavy", label: "Heavy" },
];

export const DEFAULT_OPTIONS = {
  chaosCurve: "smooth",
  crtGlow: "subtle",
  selfGlitch: true,
  preserveResolution: false,
  autoHear: false,
};

const VALID_CURVES = new Set(CHAOS_CURVES.map((c) => c.id));
const VALID_CRT = new Set(CRT_GLOW_LEVELS.map((c) => c.id));

function sanitize(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    chaosCurve: VALID_CURVES.has(src.chaosCurve)
      ? src.chaosCurve
      : DEFAULT_OPTIONS.chaosCurve,
    crtGlow: VALID_CRT.has(src.crtGlow) ? src.crtGlow : DEFAULT_OPTIONS.crtGlow,
    selfGlitch:
      typeof src.selfGlitch === "boolean"
        ? src.selfGlitch
        : DEFAULT_OPTIONS.selfGlitch,
    preserveResolution:
      typeof src.preserveResolution === "boolean"
        ? src.preserveResolution
        : DEFAULT_OPTIONS.preserveResolution,
    autoHear:
      typeof src.autoHear === "boolean"
        ? src.autoHear
        : DEFAULT_OPTIONS.autoHear,
  };
}

function loadInitial() {
  if (!browser) return { ...DEFAULT_OPTIONS };
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? sanitize(JSON.parse(raw)) : { ...DEFAULT_OPTIONS };
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
}

export const options = writable(loadInitial());

function persist(next) {
  if (!browser) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode */
  }
}

export function setOption(key, value) {
  options.update((cur) => {
    const next = sanitize({ ...cur, [key]: value });
    persist(next);
    return next;
  });
}

export function toggleOption(key) {
  options.update((cur) => {
    const next = sanitize({ ...cur, [key]: !cur[key] });
    persist(next);
    return next;
  });
}

export function resetOptions() {
  const next = { ...DEFAULT_OPTIONS };
  options.set(next);
  persist(next);
}
