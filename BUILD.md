# Corruptor — build-out plan

Stamp from the **DrShrink mold** — shell, mascot kit, theme system, drop zone, supporter
card are all proven there. Corruptor is DrShrink with the compress engine inverted into a
corrupt engine plus one chaos slider.

## Step 1 — clone the mold

```bash
cp -r ~/Projects/active/apps/dr_shrink ~/Projects/active/apps/corruptor
cd ~/Projects/active/apps/corruptor
rm -rf .git node_modules build .svelte-kit
```

(Build it in `apps/`, not `experiments/` — this folder is just the plan.)

## Step 2 — copy unchanged ✅

The whole shared kit: `mascot/**` (swap art only), `ui/**`, `layout/PageLayout`,
`FooterComponent`, `AnimatedTitle`, `lib/index.js` (theme store), `theme-variables.css`,
all the config (incl. the `assetsInlineLimit` mascot-art exclude). The delight layer
(ShrinkConfetti, soundService, the squeeze/pop/spring) is _gravy here_ — keep it, it
suits chaos even better.

## Step 3 — the one real swap: the engine 🔧

`compressService.js` → `corruptService.js`. Same dispatch shape, inverse intent:
`corrupt(fileList, { amount }) -> [{ name, blob, type, ... }]`, where `amount` is the
chaos slider 0–99. See **TECH.md** for the per-type corruption + the uniform slider math.

## Step 4 — the page

Drop → run corruption → show the cursed result + download + **re-roll** button. The drop
zone, mascot, history, sounds, modals, supporter all carry over. The only new control is
the **chaos slider** (this app's one allowed option) + re-roll.

## Step 5 — rebrand

- Names/meta: `dr_shrink`/`drshrink` → `corruptor` in package.json (dev port → **3007**),
  app.html (title/og/canonical → corruptor.app), PageLayout, footer, AnimatedTitle,
  constants STORAGE_KEYS (`corruptor-*`).
- New mascot art (glitchy/melty guy) in `mascot/art/`; set default character + palette.
- Themes can stay or get cursed names (acid/vapor/static/void) — mechanism is identical.
- Icons via `rsvg-convert` (not ImageMagick). dr_shrink has the recipe.

## Step 6 — ship

`npm install` (+ `glitch-canvas`), `npm run check` (0 errors), dev :3007. Then
`gh repo create pibulus/corruptor --private --source=. --push`, and deploy: a `corruptor)`
case in the Pi `deploy_app.sh` (free port via `ss -tlnp`), systemd unit, cloudflared →
corruptor.app (register on Porkbun → Cloudflare).

## Build order (joy ranking)

1. **Text zalgo** — pure string fns, instant, hilarious. Fastest first win.
2. **Image databend** — the money shot, most shareable (glitch-canvas).
3. **Audio bitcrush** — still plays, satisfying (Web Audio, lazy).
4. **Generic byte-rot** — novelty fallback ("may not open, that's the point").
