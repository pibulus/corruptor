# Corruptor — tech notes (researched 2026-06-17)

Build when ready. ~10kb gzipped total, 1 npm dep, rest hand-rolled. All in-browser.

## v1 dispatch (file type → the ONE most-shareable corruption)

| Type                         | Corruption           | How                                                                                    | Lazy?                    |
| ---------------------------- | -------------------- | -------------------------------------------------------------------------------------- | ------------------------ |
| **image** (jpg/png/webp/gif) | **JPEG databend**    | `glitch-canvas` (npm), `amount`=slider. PNG/WebP re-encoded to JPEG first.             | no (~6kb core)           |
| **text**                     | **zalgo**            | hand-rolled, insert combining diacritics, density=slider/10                            | no (<1kb)                |
| **audio**                    | **bitcrush**         | Web Audio: decodeAudioData → quantize Float32 → WAV export. levels=2^(16-slider\*0.14) | **yes** (dynamic import) |
| **anything else**            | **byte-rot novelty** | flip slider% of bytes → download cursed file. "may not open, that's the point"         | no (<1kb)                |

Joy ranking: 1) image databend (the hero, gets screenshotted) 2) text zalgo (iconic) 3) audio bitcrush (still plays) 4) generic byte-rot (concept-funny).

## Key details

- **glitch-canvas**: `import glitch from 'glitch-canvas/dist/glitch-canvas-browser.es6.js'` (explicit browser ESM path — avoids the node `canvas` native dep). API: `glitch({seed, quality, amount, iterations}).fromImage(img).toDataURL()`, all params 0–99. It does the safe JPEG databend internally (encode JPEG → byte-shift after header → reload), so we don't risk non-decodable files.
- **PNG/ZIP/PDF/MP3 byte-rot just dies** (CRC/DEFLATE/checksums) — only JPEG/BMP/WAV/TXT stay "openable but cursed". So generic byte-rot = novelty fallback, NOT the headline.
- **Slider is uniform**: glitch.amount=slider · zalgo density=slider/10 · bitcrush levels=2^(16-slider\*0.14) · byteRot=slider% bytes. One control, four behaviors.
- Hand-roll: zalgo, fullwidth/vaporwave, homoglyph, leetspeak, bitcrush, stutter, byte-rot (all tiny pure fns).
- v1.1 extras (free, just more pure fns): RGB-shift + pixel-sort image modes, fullwidth/homoglyph text, audio stutter — add as a "flavor" picker after slider-only v1 ships.

Stamp from the DrShrink mold (shell/mascot/theme/drop-zone all proven). Mascot: a glitchy/melty guy from iconmakeit.
