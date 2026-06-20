# 💀 Corruptor — the anti-DrShrink

> Drag anything in. It comes out **fucked up** — gloriously, entropically mangled.

The joyful mirror of DrShrink. Same drag-into-the-mascot interaction, same modular
SoftStack kit — but instead of making your file smaller/cleaner, it **wrecks** it in a
fun, shareable way. Pure chaos. A toy, not a tool.

DrShrink shrinks · metaflush scrubs · cryptkeep locks · **Corruptor wrecks.**

📁 **Status: docs only, not scaffolded.** This folder holds the plan. Build it by
stamping from the DrShrink mold once you're ready — see `BUILD.md`.

---

## The vibe
Not "ruin your important files" — you feed it a *copy* of something and get back a
cursed artifact to laugh at and post. The ONE option is a **chaos slider** (gentle wonk
→ total annihilation); otherwise zero settings, like the rest of the family. A "re-roll"
button (entropy is random → new cursed result each click) and a "save the cursed one"
download round it out.

Mascot: a glitchy / melty / unhinged little guy (make it in iconmakeit).

## Why it fits the factory
- Same drag-into-mascot UX, same shell/footer/theme system, same supporter card.
- **Inverse of DrShrink** — cheeky sibling link ("too small? now make it worse →").
- Genuinely shareable output = built-in virality (people post cursed images / zalgo).
- Trivially client-side, no storage, no scale — peak "can't scale is the feature".

## Name candidates
- **corruptor.app** (clear, does-what-it-says) ← lead
- glitchbox / glitchpit / mangle / borked / datamosh / cursed (lol)

## Prior art in this repo
`experiments/corrupt-js/` is an **older, separate** Fresh/Deno glitch experiment
(Sept 2025) — not the family Corruptor, but worth raiding for any working glitch code
before rebuilding. Corruptor proper is a fresh SvelteKit stamp from the DrShrink mold.

## Docs in this folder
- **BUILD.md** — how to build it (stamp from DrShrink, the `corruptService.js` dispatch).
- **TECH.md** — researched implementation details (libs, the uniform slider, byte-rot gotchas).
