# Corruptor

Drag a file in, drag it out wonderfully broken. Local glitch and databend toy that runs right in your browser.

Nothing gets uploaded. No accounts, no tracking.

**[Try it live at corruptor.app](https://corruptor.app)**

## What gets wrecked

| Drop this | Get this | How it breaks |
|---|---|---|
| **Images** (jpg, png, webp) | Glitched or databent image | Layered visual curses plus true JPEG byte-bending that stays viewable |
| **GIFs** | Palette-cursed GIF | Animated frames survive while the color table melts |
| **Text & Docs** (txt, md, code, docx) | Cut-up, zalgo, static, or mirror text | Ten text-mangle presets that stack at higher chaos |
| **Audio** (mp3, wav, m4a, ogg) | Bitcrushed or warped audio | Local ffmpeg presets: vinyl warp, stutter, pitch tear, drowned echo |
| **Video** (mp4, webm, mov) | Frame-glitched clip | Re-filmed frame by frame through the glitch deck |
| **SVGs** | Vector-warped SVG | Shakes up path geometry and swaps palettes while keeping valid SVG |
| **Anything else** | Byte-rotted file | Flips raw bytes by your chaos slider |

Plus a single **Chaos Slider**, live **Cosmic Entropy** modulation (moon phase, battery level, time of day), and a **"Hear it"** option that turns images into sound.

## Run it locally
```bash
git clone https://github.com/pibulus/corruptor.git
cd corruptor
npm install
npm run dev
```

Runs at `http://localhost:3007`. Built with SvelteKit, Svelte 5, Tailwind CSS, and local `@ffmpeg/ffmpeg`.

## Deep dive
- See [`TECH.md`](./TECH.md) and [`BUILD.md`](./BUILD.md) for the glitch engines (`mangle.js`, `sonify.js`) and build details.

## License
[MIT](LICENSE). Built by [Pablo](https://madebypablo.app) in Melbourne and Bangkok.
