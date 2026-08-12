# Corruptor engine — playground notes (built 2026-06-18, vampire session)

Scratch validation of the corrupt engine BEFORE stamping the dr_shrink mold.
Throwaway folder — the real build lives in `apps/corruptor` (see ../BUILD.md).

## What's here

- **mangle.js** — format-aware byte mangler. Lifted from `willbearfruits/wrong`
  (MIT, © 2026 willbearfruits, https://github.com/willbearfruits/wrong),
  converted CommonJS→ESM. THE engine. Zero deps.
- **corruptService.js** — dispatch layer (the `compressService.js` inverse).
  `corrupt(files, {amount}) -> [{name, blob, type, kind, text?}]`.
  Adds hand-rolled zalgo (pools from `wrong`). Audio bitcrush = STUB (falls
  back to byte-rot for now).
- **index.html** — drop zone + chaos slider + re-roll + download + live preview.
  Run: `python3 -m http.server 3007` then open http://localhost:3007/

## KEY FINDING — the plan changed

`mangle.js` makes **format-aware byte-rot the HERO**, not the fallback TECH.md
feared. It covers JPEG + PNG + WebP + GIF + **MP4/WebM (= datamosh)** in one
~11kb zero-dep module. This is _better_ than glitch-canvas:

- no npm dep (TECH.md wanted "1 dep" — this is ZERO)
- handles PNG natively (recomputes CRC32 so decoder accepts it — the thing
  TECH.md said was impossible)
- video datamosh falls out free (corrupts only mdat/SimpleBlock frames)

glitch-canvas still complements it (iterative re-encode = chunky JPEG blocks).
Keep as optional v1.1 "flavor", not core.

## Verified working ✅

- JPEG @ 0.02: 83 bytes flipped, still decodes. Visible databend (gradient →
  shattered glitch bands). The money shot.
- PNG @ 0.02: 8254 bytes flipped + CRC recomputed, still decodes.

## Slider calibration (the "uniform slider" problem — SOLVED by data)

`sliderToIntensity()` maps 0..99 → 0.0015..0.12 quadratic. Per-format band:

- **JPEG**: robust, glitches hard, rarely dies. Can push high.
- **PNG**: reliable ≤0.03; above that deflate corruption probabilistically
  kills it (re-roll = roll again, slot-machine behavior = fine).
- **GIF/WebP**: mangle.js already tunes them down (*0.2, *0.4).
- **zalgo**: density = amount/99, n = random*density*14 marks/char.

`wrong`'s own preset band for reference: subtle 0.003 · heavy 0.02 ·
datamosh 0.06 · cap 0.2.

## TODO before/during the real stamp

1. Audio bitcrush — implement for real (lazy Web Audio: decodeAudioData →
   quantize Float32 to 2^(16-amount\*0.14) levels → WAV export).
2. Video: corrupted blob plays in-browser fine. SHARING is the hard part —
   re-encode to MP4 needs ffmpeg.wasm (heavy, v1.1). v1 = play + screen-record
   or download raw cursed file ("plays in VLC, that's the point").
3. Per-format slider curves (JPEG can go harder than PNG).
4. Mascot reacts to slider: mild twitch low → full zalgo-meltdown at 99.
5. Attribution: credit willbearfruits/wrong (MIT) in the real app's NOTICE/README.

## License

mangle.js + zalgo pools from willbearfruits/wrong, MIT. Free to use with
attribution. Keep the credit header in mangle.js.
