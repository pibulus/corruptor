# 💀 Corruptor — the anti-DrShrink

> Drag anything in. It comes out **wrong**.

The glitched-out, occult sibling of DrShrink. Same drag-into-the-mascot interaction, same modular SoftStack kit — but instead of making your file smaller/cleaner, it **wrecks** it in a fun, shareable way. Pure chaos. A divination machine, not just a glitch toy.

---

## The Wreckage Table

Corruptor applies format-aware, client-side corruption based on your file type:

| Drop this                    | Get this                            | How it breaks                                                                                                                                                   |
| ---------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **image** (jpg/png/webp)     | **canvas-cursed** / **databent**    | tiered effect deck (`mutations.js` — subtle→drastic gated by chaos), true JPEG databend layered past ~55 chaos with a decode-check so the output always renders |
| **image** (gif)              | **palette-cursed**                  | global-color-table byte glitches (`mangle.js`) — animation survives, colors don't                                                                               |
| **text** (txt/md/code/json)  | **cut-up / zalgo / vaporwave / …**  | 10-preset deck (`textMangle.js` — Burroughs cut-up, homoglyph, leetspeak, scramble, stutter, static, mirror, repetition), two stacked at high chaos             |
| **audio** (mp3/wav/m4a/ogg)  | **bitcrushed** / **glitched** audio | ffmpeg preset deck (`audioMangle.js` — bitcrush, vinyl-warp, reversed, pitch-tear, robot-ring, stutter, drowned, haunted pre-echo), two stacked at high chaos   |
| **video** (mp4/webm/mov)     | **frame-glitched** webm             | re-filmed through the canvas deck per frame (`videoMangle.js` — chaos breathes, burst frames) — always PLAYABLE, ≤20s; raw byte datamosh is the fallback        |
| **image** ("hear it" option) | **sonified** WAV                    | "hear your image" additive synthesis (spectrogram reveals the image)                                                                                            |
| **svg**                      | **vector-warped**                   | geometry jitter on path/shape coordinates — output is still a living SVG; palette possession past ~50 chaos                                                     |
| **docx**                     | **exorcised** text                  | mammoth pulls the words out of the corpse, then the text deck curses them                                                                                       |
| **anything else**            | **byte-rotted**                     | flip slider% of bytes ("too cursed to open, that's the point")                                                                                                  |

---

## Features

- **Uniform Chaos Slider**: One control to ease across the entire band (gentle wonk ←——→ total annihilation).
- **Cosmic Entropy**: Every curse is modulated by the actual state of the world at that instant (moon phase, battery level, time of day / witching hour). No two curses are alike.
- **Re-curse**: Hit "consult the void" to run another roll on the same file for a fresh drawing.
- **Mascot**: A glitchy, melty ghost guy with live chromatic aberration.
- **100% Client-Side**: Files never leave your browser. Zero tracking.

---

## Stack

- **Framework**: SvelteKit · Svelte 5 · Tailwind + DaisyUI · `@sveltejs/adapter-node`
- **Core Engine**: `mangle.js` (byte mangler, adapted from `willbearfruits/wrong`, MIT)
- **Sonifier**: `sonify.js` (adapted from `alexadam/img-encode`, MIT)
- **Audio Processing**: `@ffmpeg/ffmpeg` (lazy-loaded single-thread core, hosted locally in `/static/ffmpeg/`)
- **Mascot**: `softstack-mascot` (glitch-ghost vector traced in `iconmakeit`)

---

## Dev

```bash
npm install
npm run dev      # http://localhost:3007
npm run build    # production build (adapter-node → ./build)
npm run check    # svelte-check (0 errors, 0 warnings)
npm run lint     # prettier + eslint checks (completely clean)
```

## Deploy

Live on **Netlify** at **https://corruptor.app** (`DEPLOY_TARGET=netlify`), with `@sveltejs/adapter-node` retained for self-hosted **CHONK** (`pibulus.local`) deploys. Mascot golden source lives at `~/Projects/active/_shared-modules/mascot/`.

---

Part of the drag-into-mascot micro-app family (DrShrink · metaflush · cryptkeep · iconmakeit · Corruptor).
Built with the SoftStack philosophy: one thing, done well, runs locally, sparks joy.
