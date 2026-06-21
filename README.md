# 💀 Corruptor — the anti-DrShrink

> Drag anything in. It comes out **wrong**.

The glitched-out, occult sibling of DrShrink. Same drag-into-the-mascot interaction, same modular SoftStack kit — but instead of making your file smaller/cleaner, it **wrecks** it in a fun, shareable way. Pure chaos. A divination machine, not just a glitch toy.

---

## The Wreckage Table

Corruptor applies format-aware, client-side corruption based on your file type:

| Drop this                    | Get this                            | How it breaks                                                                         |
| ---------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------- |
| **image** (jpg/png/webp/gif) | **JPEG databend**                   | format-aware byte-shifting (`mangle.js` + optional canvas RGB-shift/pixel-sort/etc.)  |
| **text** (txt/md/code/json)  | **zalgo** text                      | insert combining diacritics                                                           |
| **audio** (mp3/wav/m4a/ogg)  | **bitcrushed** / **glitched** audio | ffmpeg preset deck (`audioMangle.js` - vibrato, chorus, tremolo, pitch tear, stutter) |
| **image** ("hear it" option) | **sonified** WAV                    | "hear your image" additive synthesis (spectrogram reveals the image)                  |
| **anything else**            | **byte-rotted**                     | flip slider% of bytes ("too cursed to open, that's the point")                        |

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

Self-hosted on a Raspberry Pi via the `pibulus-os` `deploy_app.sh` node-build pattern (systemd service + cloudflared). Target domain: **corruptor.app**.

---

Part of the drag-into-mascot micro-app family (DrShrink · metaflush · cryptkeep · iconmakeit · Corruptor).
Built with the SoftStack philosophy: one thing, done well, runs locally, sparks joy.
