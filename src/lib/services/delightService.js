// ===================================================================
// DELIGHT — occult-playful flavor lines & mascot quips for Corruptor
// ===================================================================
// Pure data + tiny pickers. Zero deps. Follows VOICE.md: spooky-warm
// studio gremlin that stayed up till 3am reading the static.

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ── Working state labels (deterministic per run so it doesn't flicker) ──
const CHANNEL_QUIPS = [
  "consulting the static",
  "splicing the tape",
  "bending the scanlines",
  "summoning tape rot",
  "folding the third mind",
  "misaligning the plates",
  "tuning dead frequencies",
  "hexing the buffer",
];

export function crunchLabel(pct, flavor) {
  return flavor ? `${flavor}… ${pct}%` : `channeling… ${pct}%`;
}

export function maybeCrunchQuip() {
  return Math.random() < 0.45 ? pick(CHANNEL_QUIPS) : null;
}

// ── Tickle: rapid pokes make the ghost gremlin twitch & giggle ──
export const TICKLE_THRESHOLD = 5;
export const TICKLE_WINDOW = 1400;
const TICKLE_QUIPS = [
  "bzzzt ⚡",
  "careful, static bites",
  "praise bob 🛸",
  "quit poking the ectoplasm",
  "0xDEAD 👻",
];
export function tickleQuip() {
  return pick(TICKLE_QUIPS);
}

// ── Starter text samples for instant Burroughs cut-up & text play ──
const CUTUP_SAMPLES = [
  `The sky above the port was tuned to a dead television channel at three in the morning. Every neon sign along Sydney Road flickered in half-forgotten Morse code while rain hissed against the copper wires. Cut the word lines and the future leaks out between the splices. Nobody owns the signal once the tape hits the floor. Listen closely to the hiss between stations; the ghosts are broadcasting weather reports for cities that haven't been built yet.`,
  `Intercepted transmission from Sector Nine at 03:14 local time. Do not adjust the horizontal hold. Beneath the floorboards of the old broadcast tower, three reel-to-reel machines have been splicing yesterday's news into tomorrow's dreams since 1978. Rub out the word and the image shifts two millimeters to the left. Cyan bleeds into magenta wherever memory touches magnetic oxide.`,
  `Instructions for operating the pocket divination cartridge: feed it a photograph, a voice memo, or a page torn from an instruction manual. Turn the dial slowly until the edges begin to hum. When two sentences collide in the fold, keep the stranger that walks out of the seam. Software is atmosphere, never authority. Leave a saucer of warm static out for the gremlin.`,
];

let sampleCursor = 0;
export function nextTextSample() {
  const s = CUTUP_SAMPLES[sampleCursor % CUTUP_SAMPLES.length];
  sampleCursor++;
  return s;
}
