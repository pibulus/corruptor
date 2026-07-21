<script>
  import { notePwaMoment } from "$lib/components/PwaInstallCard.svelte";
  import { Mascot } from "$lib/components/mascot";
  import PageLayout from "$lib/components/layout/PageLayout.svelte";
  // import FloatingHexagons from "$lib/components/FloatingHexagons.svelte";
  import AnimatedTitle from "$lib/components/AnimatedTitle.svelte";
  import FooterComponent from "$lib/components/FooterComponent.svelte";
  import {
    corrupt,
    formatBytes,
    downloadBlob,
    omen,
  } from "$lib/services/corruptService.js";
  import { theme } from "$lib";
  import { isSupporter, checkDrop } from "$lib/services/supporterService.js";
  import UnlockModal from "$lib/components/UnlockModal.svelte";
  import AboutModal from "$lib/components/AboutModal.svelte";
  import OptionsModal from "$lib/components/OptionsModal.svelte";
  import IntroModal from "$lib/components/IntroModal.svelte";
  import ShrinkConfetti from "$lib/components/ShrinkConfetti.svelte";
  import GlitchTexture from "$lib/components/GlitchTexture.svelte";
  import Spectrogram from "$lib/components/Spectrogram.svelte";
  // flat-color silhouette copies for the chromatic-aberration echo layers
  import ghostCyan from "$lib/assets/ghost-cyan.svg?url";
  import ghostMagenta from "$lib/assets/ghost-magenta.svg?url";
  import {
    history,
    recordHistory,
    clearHistory,
  } from "$lib/services/historyService.js";
  import { tick, onDestroy, onMount } from "svelte";
  import {
    soundDrop,
    soundShrink,
    soundDone,
    soundError,
    soundTickle,
  } from "$lib/services/soundService.js";
  import {
    crunchLabel,
    maybeCrunchQuip,
    tickleQuip,
    TICKLE_THRESHOLD,
    TICKLE_WINDOW,
  } from "$lib/services/delightService.js";

  let mascot;
  let confetti; // ShrinkConfetti instance — burst() on big curses
  let mascotSlotEl; // for locating the burst origin
  let dragOver = false;
  let dragCounter = 0;

  function handleDragEnter(e) {
    e.preventDefault();
    dragCounter++;
    dragOver = true;
  }

  function handleDragLeave() {
    dragCounter--;
    if (dragCounter <= 0) {
      dragOver = false;
      dragCounter = 0;
    }
  }
  let error = "";
  let showUnlock = false;
  let showAbout = false;
  let showOptions = false;
  let showIntro = false;

  // Body scroll-lock while any modal is open — one owner (the page holds the
  // flags), so per-modal instances can't fight over the class. CSS rule:
  // body.modal-open { overflow: hidden; } in app.css.
  $: if (typeof document !== "undefined") {
    document.body.classList.toggle("modal-open", showUnlock || showAbout || showOptions || showIntro);
  }
  /** @type {Array<{name,inputSize,outputSize,blob,note,kind,text?,error?}>} */
  let results = [];

  // The ONE option: the chaos slider (0..99). Plus the cosmic re-roll.
  let amount = 35;
  let roll = 0; // bumps the cosmic seed → fresh curse each re-roll

  // chaos readout as a glitchy block meter (no numbers) — ████░░░░ filling with
  // chaos, the last filled cell flickering between shade glyphs for a live feel.
  const METER_CELLS = 12;
  $: meter = (() => {
    const filled = Math.round((amount / 99) * METER_CELLS);
    const edge = "▓▒░"[(roll + amount) % 3]; // the "live" flickering edge cell
    let s = "";
    for (let i = 0; i < METER_CELLS; i++) {
      s += i < filled - 1 ? "█" : i === filled - 1 ? edge : "░";
    }
    return s;
  })();
  let lastFiles = null; // remember the drop so re-roll / slider re-corrupts it
  let omenText = ""; // "🔮 waxing crescent · the witching hour amplifies · → 3.18× chaos"

  // The hero is the latest cursed result — we show it inline (the whole point).
  // Manage one object URL for it; revoke the old one whenever it changes.
  $: hero = results[0] || null;
  let heroUrl = "";
  $: {
    if (heroUrl) URL.revokeObjectURL(heroUrl);
    heroUrl =
      hero && hero.blob && !hero.error ? URL.createObjectURL(hero.blob) : "";
  }

  // "Hear it" — sonify the dropped image into a WAV whose spectrogram IS the
  // image (the Aphex-Twin trick). Lazy-loaded so it doesn't bloat first paint.
  let heardUrl = ""; // object URL of the generated WAV
  let hearing = false;
  let heardForHero = null; // which hero heardUrl belongs to, so a fresh hero clears it
  // NB: this must read `hero` only, never `heardUrl` — an effect that both reads
  // and writes the same state re-triggers itself and wipes heardUrl the instant
  // hearIt() sets it (Svelte tracks every store read inside as a dependency).
  $: if (hero !== heardForHero) {
    if (heardUrl) URL.revokeObjectURL(heardUrl);
    heardUrl = "";
    heardForHero = hero;
  }
  async function hearIt() {
    if (!hero?.blob || hearing) return;
    hearing = true;
    try {
      const { sonifyImage } = await import("$lib/services/corrupt/sonify.js");
      const { blob } = await sonifyImage(hero.blob, { seconds: 4 });
      if (heardUrl) URL.revokeObjectURL(heardUrl);
      heardUrl = URL.createObjectURL(blob);
      heardForHero = hero; // this heardUrl now belongs to the current hero
    } catch (e) {
      error = "couldn't hear that image: " + e.message;
    }
    hearing = false;
  }

  // Fused drop-zone state: idle | busy | done
  let phase = "idle";

  // The cursed result is the whole payoff, but on ~800px desktops the tall
  // hero pushes it below the fold with no cue. Reveal it with a minimal
  // scroll (family pattern from talktype's waveform fix).
  let cursedEl;
  let cursedRevealTimer = null;
  $: if (hero && cursedEl) scheduleCursedReveal();

  function scheduleCursedReveal() {
    if (cursedRevealTimer) return;
    cursedRevealTimer = setTimeout(() => {
      cursedRevealTimer = null;
      try {
        const reduceMotion = window.matchMedia?.(
          "(prefers-reduced-motion: reduce)",
        )?.matches;
        cursedEl?.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "nearest",
        });
      } catch {
        // Scrolling is a nicety — never let it break the corruption ritual.
      }
    }, 250);
  }
  let busyLabel = "Corrupting…";
  let progress = 0; // 0..1, determinate
  let determinate = false; // true when we have real progress
  let toast = ""; // "cursed ✦"
  let toastTimer = null;

  // ── Shrinking dopamine ──
  // squeeze: mascot squishes while crunching. pop: a scaled bounce on landing.
  // popScale grows with how hard we crushed, so a 90% save feels bigger than 5%.
  let popping = false; // toggles the one-shot bounce on landing
  let popScale = 1; // 1..~1.18 — more chaos, bigger glitch-bounce
  let popTimer = null;

  // ── Delight: randomized copy + the tickle easter egg ──
  let eggQuip = ""; // little speech-bubble over the mascot ("hehe", "🤯 vaporized")
  let eggTimer = null;
  let tickleCount = 0;
  let tickleResetTimer = null;

  $: busy = phase === "busy";
  $: squeezing = busy; // drives the CSS squish on the mascot slot

  function flashEgg(msg, ms = 1400) {
    eggQuip = msg;
    if (eggTimer) clearTimeout(eggTimer);
    eggTimer = setTimeout(() => (eggQuip = ""), ms);
  }

  // Fire confetti from the doctor's head — the big-win payoff.
  function celebrate() {
    const el = mascotSlotEl;
    if (!el) return;
    const r = el.getBoundingClientRect();
    confetti?.burst(r.left + r.width / 2, r.top + r.height * 0.35);
  }

  // A click on the doctor normally opens the file picker. But rapid-fire pokes
  // are a tickle, not "open the dialog 5 times" — so once a fast streak builds,
  // we swallow the picker and giggle instead. Returns true if the picker should
  // still open (i.e. this was a normal, deliberate click).
  let lastPokeAt = 0;
  function onMascotPoke() {
    const now = performance.now();
    const fast = now - lastPokeAt < 450; // came hot on the heels of the last
    lastPokeAt = now;

    if (fast) tickleCount += 1;
    else tickleCount = 1;
    if (tickleResetTimer) clearTimeout(tickleResetTimer);
    tickleResetTimer = setTimeout(() => (tickleCount = 0), TICKLE_WINDOW);

    if (tickleCount >= TICKLE_THRESHOLD) {
      tickleCount = 0;
      soundTickle();
      flashEgg(tickleQuip());
      mascot?.react(120); // a happy blink burst
      return false; // it's a tickle — don't open the picker
    }
    // Suppress the picker for the fast in-between pokes too, so a tickle streak
    // doesn't fling open a stack of dialogs. A calm single click still opens it.
    return !fast;
  }

  async function popMascot(chaos, isBig) {
    // more chaos bounces harder, on top of the big-curse bonus
    popScale = 1 + Math.max(0, Math.min(1, chaos)) * 0.18 + (isBig ? 0.12 : 0);
    popping = false;
    await tick(); // drop the class so re-adding it restarts the animation
    popping = true;
    if (popTimer) clearTimeout(popTimer);
    popTimer = setTimeout(() => (popping = false), 720);
  }

  function setToast(msg) {
    toast = msg;
    phase = "done";
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (phase === "done") {
        phase = "idle";
      }
    }, 2600);
  }

  let lastInputContext = {};

  // Drop or pick → remember the files, then corrupt at roll 0 (fresh draw).
  async function handleFiles(fileList, input = {}) {
    const files = [...fileList];
    if (!files.length) return;
    error = "";

    // Supporter gate (size / batch limits)
    const gate = checkDrop(files, $isSupporter);
    if (!gate.ok) {
      error = gate.reason;
      soundError();
      if (gate.gated) showUnlock = true;
      return;
    }

    lastInputContext = input;
    lastFiles = files;
    roll = 0;
    await runCorrupt();
  }

  // Re-roll the void: same files, fresh cosmic seed → a brand-new curse.
  async function reroll() {
    if (!lastFiles || phase === "busy") return;
    roll += 1;
    await runCorrupt();
  }

  // The actual corruption pass. Uses lastFiles + amount + roll.
  async function runCorrupt() {
    const files = lastFiles;
    if (!files?.length) return;

    soundDrop();
    soundShrink(); // the descending whoosh as the void opens
    phase = "busy";
    progress = 0;
    determinate = false;
    const quip = maybeCrunchQuip(); // 1-in-4 runs get a flavor line
    busyLabel = "consulting the cosmos…";
    mascot?.startThinking();

    try {
      const { results: out, reading } = await corrupt(files, {
        amount,
        roll,
        input: lastInputContext,
        onProgress: (p) => {
          determinate = true;
          progress = p;
          busyLabel = crunchLabel(Math.round(p * 100), quip);
        },
      });
      // re-roll (roll>0) replaces the current hero; a fresh drop (roll==0) prepends.
      if (roll > 0) {
        results = [...out, ...results.slice(out.length)];
      } else {
        results = [...out, ...results];
      }
      for (const r of out) {
        recordHistory(r);
        mascot?.react(Math.round(amount));
      }
      progress = 1;
      omenText = reading ? "🔮 " + omen(reading) : "";
      const chaos = amount / 99;
      const bigCurse = chaos > 0.8 || (reading?.intensityScale ?? 1) > 2.2;
      const allFailed = out.length > 0 && out.every((r) => r.error);
      setToast(allFailed ? "some files won't break. stubborn." : "cursed ✦");
      if (bigCurse) {
        flashEgg("🤯", 1600);
        celebrate();
      }
      soundDone(chaos);
      notePwaMoment(); // a finished corruption earns the install suggestion
      popMascot(chaos, bigCurse);
    } catch (e) {
      error = e.message;
      phase = "idle";
      soundError();
    }

    mascot?.stopThinking();
  }

  function onDrop(e) {
    e.preventDefault();
    dragOver = false;
    dragCounter = 0;
    handleFiles(e.dataTransfer.files, {
      x: e.clientX,
      y: e.clientY,
      shift: e.shiftKey,
      alt: e.altKey,
    });
  }

  function onPick(e) {
    handleFiles(e.target.files, {
      x: typeof window !== "undefined" ? window.innerWidth / 2 : 0,
      y: typeof window !== "undefined" ? window.innerHeight / 2 : 0,
      shift: e.shiftKey,
      alt: e.altKey,
    });
    e.target.value = "";
  }

  onMount(() => {
    if (localStorage.getItem("corruptor_intro_seen") !== "true") {
      showIntro = true;
    }
  });

  function dismissIntro() {
    showIntro = false;
    localStorage.setItem("corruptor_intro_seen", "true");
  }

  onDestroy(() => {
    if (popTimer) clearTimeout(popTimer);
    if (toastTimer) clearTimeout(toastTimer);
    if (eggTimer) clearTimeout(eggTimer);
    if (tickleResetTimer) clearTimeout(tickleResetTimer);
    if (heroUrl) URL.revokeObjectURL(heroUrl);
    if (heardUrl) URL.revokeObjectURL(heardUrl);
  });
</script>

<GlitchTexture />
<!-- <FloatingHexagons /> -->

<PageLayout>
  <div
    class="flex w-full flex-col items-center gap-4 md:gap-5 app-chaos-container"
    style="--chaos: {amount / 99}"
    role="region"
    aria-label="Drop zone — drag a file anywhere to corrupt it"
    on:dragenter={handleDragEnter}
    on:dragleave={handleDragLeave}
    on:dragover|preventDefault
    on:drop={onDrop}
  >
    <div
      bind:this={mascotSlotEl}
      class="mascot-slot glitchy"
      class:squeezing
      class:popping
      class:drag-hover={dragOver}
      style="--pop-scale: {popScale}; --chaos: {amount / 99}"
    >
      {#if eggQuip}
        <span class="egg-bubble" aria-hidden="true">{eggQuip}</span>
      {/if}

      <!-- Chromatic-aberration echoes: two tinted copies of the mascot art,
           sliding/slicing continuously behind the live guy (hexbloop technique).
           This is the ALWAYS-MOVING RGB split; the drop-shadow fringe layers on
           top of it. mix-blend screen makes the cyan+magenta add to white. -->
      <img class="ab-echo ab-cyan" src={ghostCyan} alt="" aria-hidden="true" />
      <img
        class="ab-echo ab-magenta"
        src={ghostMagenta}
        alt=""
        aria-hidden="true"
      />

      <Mascot
        bind:this={mascot}
        character="ghost"
        eyes="twitchy"
        theme={$theme}
        {busy}
        ariaLabel={busy
          ? "Corruptor mascot — corrupting your file"
          : "Corruptor mascot — choose a file to wreck"}
        on:activate={() => {
          if (onMascotPoke()) document.getElementById("file-input")?.click();
        }}
      />
    </div>

    <AnimatedTitle />

    <!-- Unified Control Deck: Drop zone + Chaos options in one board (Vibe Polish) -->
    <div
      class="control-deck"
      class:drag-over={dragOver}
      class:drop-busy={phase === "busy"}
      class:drop-done={phase === "done"}
    >
      <label
        for="file-input"
        class="drop-area"
        style="--progress: {Math.round(progress * 100)}%"
        on:dragover|preventDefault={() => (dragOver = true)}
        on:dragleave={() => (dragOver = false)}
        on:drop={onDrop}
      >
        <input
          id="file-input"
          type="file"
          multiple
          class="sr-only"
          aria-label="Choose files to wreck"
          on:change={onPick}
        />

        <!-- progress fill sweeps across the zone -->
        <span
          class="drop-fill"
          class:indeterminate={phase === "busy" && !determinate}
          aria-hidden="true"
        ></span>

        <!-- center text swaps per phase -->
        <span class="drop-content">
          {#if phase === "busy"}
            <span class="drop-text">{busyLabel}</span>
          {:else if phase === "done"}
            <span class="drop-text">{toast}</span>
          {:else}
            <span class="drop-text">drop a copy of something</span>
            <span class="drop-sub">make it worse</span>
          {/if}
        </span>
      </label>

      <!-- The ONE option: the chaos slider + the cosmic re-roll -->
      <div class="chaos-controls">
        <label class="chaos-label" for="chaos">
          chaos — gentle wonk ↔ total annihilation
        </label>
        <input
          id="chaos"
          type="range"
          min="0"
          max="99"
          bind:value={amount}
          on:change={() => lastFiles && ((roll = 0), runCorrupt())}
          aria-label="Chaos amount"
        />
        <div class="chaos-row">
          <span class="chaos-meter" aria-hidden="true">{meter}</span>
          <span style="flex:1"></span>
          <button
            class="reroll"
            on:click={reroll}
            disabled={!lastFiles || phase === "busy"}>🎲 re-curse</button
          >
        </div>
        {#if omenText}
          <p class="omen">{omenText}</p>
        {/if}
      </div>
    </div>

    {#if error}
      <p class="error-box">
        {error}
      </p>
    {/if}

    {#if hero}
      <!-- THE CURSED ONE — show it big (image/video/audio/text), the payoff -->
      <div class="cursed w-full" bind:this={cursedEl}>
        <div class="cursed-stage">
          {#if hero.error}
            <p class="cursed-fail">
              ☠ this one wouldn't break. some files are stubborn.
            </p>
          {:else if hero.kind === "image"}
            <img
              class="cursed-media"
              src={heroUrl}
              alt="cursed result"
              on:error={(e) => (e.target.style.display = "none")}
            />
          {:else if hero.kind === "video"}
            <video
              class="cursed-media"
              src={heroUrl}
              controls
              autoplay
              muted
              loop
              playsinline
            ></video>
          {:else if hero.kind === "audio"}
            <div class="cursed-audio">
              {#key heroUrl}
                <Spectrogram src={heroUrl} />
              {/key}
            </div>
          {:else if hero.kind === "text"}
            <pre class="cursed-text">{hero.text}</pre>
          {:else}
            <p class="cursed-fail">
              📦 cursed binary — too raw to preview. keep it and open it
              somewhere brave.
            </p>
          {/if}
        </div>

        <div class="cursed-bar">
          <div class="min-w-0">
            <p class="truncate font-bold cursed-name">{hero.name}</p>
            <p class="cursed-meta">
              {#if hero.error}
                <span>wouldn't break</span>
              {:else}
                <span class="text-accent font-bold"
                  >{hero.note || hero.kind}</span
                >
                <span> · {formatBytes(hero.outputSize)}</span>
              {/if}
            </p>
          </div>
          {#if hero.kind === "image" && !hero.error}
            <button
              class="reroll-sm"
              on:click={hearIt}
              disabled={hearing}
              title="hear this image as sound — its spectrogram is the picture"
              >{hearing ? "🔊 …" : "🔊 hear it"}</button
            >
          {/if}
          <button
            class="reroll-sm"
            on:click={reroll}
            disabled={phase === "busy"}
            title="same file, fresh curse">🎲 re-curse</button
          >
          <button
            class="dl"
            on:click={() => downloadBlob(hero.blob, hero.name)}
          >
            💾 keep it
          </button>
        </div>

        {#if heardUrl}
          <div class="heard">
            <span class="heard-label"
              >🔮 this image, as sound — spectrogram it to see the picture</span
            >
            <audio src={heardUrl} controls autoplay></audio>
          </div>
        {/if}
      </div>

      <!-- earlier curses (this session) as a small strip -->
      {#if results.length > 1}
        <ul class="prev-strip">
          {#each results.slice(1, 7) as r}
            <li>
              <button
                class="prev-chip"
                on:click={() => downloadBlob(r.blob, r.name)}
                title="{r.name} — download">{r.note || r.kind}</button
              >
            </li>
          {/each}
        </ul>
      {/if}
    {/if}

    <!-- History — recent jobs (stats persist across reloads; files don't) -->
    {#if $history.length}
      <details class="history">
        <summary>
          <span>Recent ({$history.length})</span>
          <button
            class="clear"
            on:click|preventDefault|stopPropagation={clearHistory}>clear</button
          >
        </summary>
        <ul>
          {#each $history as h}
            <li>
              <span class="h-name" title={h.name}>{h.name}</span>
              <span class="h-stat">
                <span class="h-pct">{h.note}</span>
              </span>
            </li>
          {/each}
        </ul>
      </details>
    {/if}
  </div>

  <svelte:fragment slot="footer-buttons">
    <FooterComponent
      on:showAbout={() => (showAbout = true)}
      on:showOptions={() => (showOptions = true)}
      on:showUnlock={() => (showUnlock = true)}
    />
  </svelte:fragment>
</PageLayout>

<AboutModal open={showAbout} on:close={() => (showAbout = false)} />
<OptionsModal open={showOptions} on:close={() => (showOptions = false)} />
<UnlockModal open={showUnlock} on:close={() => (showUnlock = false)} />
<IntroModal open={showIntro} on:close={dismissIntro} on:seen={dismissIntro} />

<ShrinkConfetti bind:this={confetti} />

<style>
  .cursed {
    /* scrollIntoView respects this (unlike margin) — clears the fixed footer */
    scroll-margin-bottom: 7rem;
  }

  /* Squat desktop viewports: pull the mascot and stack gaps in so the drop
     zone + chaos slider stay above the fold. */
  @media (min-width: 768px) and (max-height: 780px) {
    .mascot-slot {
      width: clamp(120px, 18vmin, 150px) !important;
      height: clamp(120px, 18vmin, 150px) !important;
    }
    :global(.app-chaos-container) {
      gap: 0.65rem !important;
    }
  }

  .mascot-slot {
    /* hero mascot, family scale (talktype ghost: 176→256; we sit one notch
       tighter so title + tagline + slider all fit above the fold at 900px) */
    position: relative;
    width: clamp(150px, 22vmin, 208px);
    height: clamp(150px, 22vmin, 208px);
    transform-origin: center bottom;
    will-change: transform;
    /* breathe more — the portable engine reads these float vars. A bigger,
       slower drift makes the doctor feel alive (hovering / gently breathing). */
    --mascot-float-y: -7px;
    --mascot-float-x: 1.5px;
    --mascot-float-tilt: 0.9deg;
    --mascot-float-scale: 1.012;
    --mascot-float-speed: 4.6s;
  }

  /* smooth the aberration as chaos changes (the glitch filters live below) */
  .mascot-slot :global(.mascot-svg) {
    transition: filter 0.35s ease;
  }

  /* ── DRAG HOVER — the mascot reacts to an incoming file ──
     Leans in with a subtle scale-up + spring, intensifies all glitch layers.
     The aberration ghosts get louder, the twitch speeds up, the chromatic split
     widens, and a glow ring pulses as if the void is hungry. */
  .mascot-slot.drag-hover {
    transform: scale(1.06);
    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .mascot-slot.drag-hover .ab-echo {
    /* ghosts at full intensity regardless of slider chaos */
    opacity: 0.75;
    animation-duration: 0.55s;
  }
  .mascot-slot.drag-hover :global(.mascot-svg) {
    /* wider chromatic aberration drop-shadows + hungry glow */
    filter: drop-shadow(
        calc(-5px - var(--chaos, 0) * 8px) 0 0 rgba(0, 255, 255, 0.85)
      )
      drop-shadow(calc(5px + var(--chaos, 0) * 8px) 0 0 rgba(255, 0, 255, 0.85))
      drop-shadow(0 0 28px rgba(0, 255, 255, 0.5))
      drop-shadow(0 0 12px rgba(255, 0, 255, 0.35));
    /* faster twitch — the void is excited */
    animation: corrupt-twitch 2.4s steps(1) infinite;
  }
  /* pulse ring behind the mascot — the void opens to receive */
  .mascot-slot.drag-hover::after {
    content: "";
    position: absolute;
    inset: -6%;
    border-radius: 50%;
    border: 2px solid rgba(255, 0, 255, 0.35);
    box-shadow:
      0 0 30px rgba(255, 0, 255, 0.2),
      0 0 60px rgba(0, 255, 255, 0.12),
      inset 0 0 20px rgba(0, 255, 255, 0.06);
    pointer-events: none;
    z-index: 0;
    animation: void-pulse 1.2s ease-in-out infinite;
  }
  @keyframes void-pulse {
    0%,
    100% {
      transform: scale(1);
      opacity: 0.6;
    }
    50% {
      transform: scale(1.04);
      opacity: 1;
    }
  }

  /* ── MOVING CHROMATIC ABERRATION (hexbloop technique) ──
     Two flat-color copies of the silhouette, behind the live mascot, each
     CONTINUOUSLY sliding + slicing (clip-path) on its own loop. mix-blend
     screen adds cyan+magenta. This is the always-alive RGB split; the
     drop-shadow fringe + twitch on the real mascot layer on top of it. */
  .ab-echo {
    position: absolute;
    /* match the mascot's interior box — the engine renders the art at ~the
       slot size; nudge to sit under the silhouette */
    inset: 8%;
    width: 84%;
    height: 84%;
    object-fit: contain;
    pointer-events: none;
    mix-blend-mode: screen;
    /* fade in with chaos: ghostly at rest, loud at max */
    opacity: calc(0.25 + var(--chaos, 0) * 0.5);
    z-index: 0; /* behind the live mascot button */
    will-change: transform, clip-path;
  }
  .ab-cyan {
    animation: ab-1 1.4s steps(6) infinite;
  }
  .ab-magenta {
    animation: ab-2 1.1s steps(6) infinite;
  }
  /* offsets widen with chaos via the translate multiplier (the * Npx terms) */
  @keyframes ab-1 {
    0%,
    100% {
      transform: translateX(calc(-3px - var(--chaos, 0) * 7px)) translateY(0);
      clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%);
    }
    25% {
      transform: translateX(calc(-1px - var(--chaos, 0) * 4px)) translateY(-2px);
      clip-path: polygon(0 0, 100% 0, 100% 45%, 0 50%);
    }
    50% {
      transform: translateX(calc(2px + var(--chaos, 0) * 5px)) translateY(1px);
      clip-path: polygon(0 22%, 100% 16%, 100% 84%, 0 78%);
    }
    75% {
      transform: translateX(calc(-2px - var(--chaos, 0) * 5px)) translateY(2px);
      clip-path: polygon(0 40%, 100% 42%, 100% 100%, 0 100%);
    }
  }
  @keyframes ab-2 {
    0%,
    100% {
      transform: translateX(calc(3px + var(--chaos, 0) * 7px)) translateY(0);
      clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%);
    }
    25% {
      transform: translateX(calc(1px + var(--chaos, 0) * 4px)) translateY(2px);
      clip-path: polygon(0 55%, 100% 50%, 100% 100%, 0 100%);
    }
    50% {
      transform: translateX(calc(-2px - var(--chaos, 0) * 5px)) translateY(-1px);
      clip-path: polygon(68% 0, 100% 0, 100% 100%, 64% 100%);
    }
    75% {
      transform: translateX(calc(3px + var(--chaos, 0) * 6px)) translateY(-2px);
      clip-path: polygon(0 0, 100% 0, 100% 58%, 0 60%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ab-echo {
      animation: none;
      opacity: 0.18;
    }
    .mascot-slot.drag-hover {
      transform: none;
      transition: none;
    }
    .mascot-slot.drag-hover :global(.mascot-svg) {
      animation: none;
      filter: drop-shadow(-3px 0 0 rgba(0, 255, 255, 0.35))
        drop-shadow(3px 0 0 rgba(255, 0, 255, 0.35));
    }
    .mascot-slot.drag-hover::after {
      animation: none;
      opacity: 0.5;
    }
  }

  /* ── GLITCH TREATMENT (the cursed mascot) ──
     Chromatic aberration + occasional hue/slice twitch, all scaled by --chaos
     (0..1, bound to the slider). Recipes lifted from hexbloop.app. The mascot
     is barely holding its own data together. */
  /* live mascot sits above the aberration echoes */
  .mascot-slot.glitchy :global(.mascot-container) {
    position: relative;
    z-index: 1;
  }
  .mascot-slot.glitchy :global(.mascot-svg) {
    /* cyan/magenta RGB-split shadows that widen with chaos. The 0.001 keeps a
       hair of fringe even at chaos 0 so he always looks slightly wrong. */
    filter: drop-shadow(
        calc(-2px - var(--chaos, 0) * 6px) 0 0 rgba(0, 255, 255, 0.55)
      )
      drop-shadow(calc(2px + var(--chaos, 0) * 6px) 0 0 rgba(255, 0, 255, 0.55));
    animation: corrupt-twitch calc(7s - var(--chaos, 0) * 5s) steps(1) infinite;
    will-change: filter, transform;
  }
  /* hover/working keeps the glow pulse but layered over the aberration */
  .mascot-slot.glitchy:hover :global(.mascot-svg),
  .mascot-slot.glitchy.squeezing :global(.mascot-svg) {
    filter: drop-shadow(
        calc(-3px - var(--chaos, 0) * 7px) 0 0 rgba(0, 255, 255, 0.7)
      )
      drop-shadow(calc(3px + var(--chaos, 0) * 7px) 0 0 rgba(255, 0, 255, 0.7))
      drop-shadow(0 0 22px rgba(0, 255, 255, 0.35));
  }

  /* the twitch: mostly still, then a brief hue/contrast/slice spasm. More chaos
     → faster loop (above) → he spasms more often. */
  @keyframes corrupt-twitch {
    0%,
    88%,
    100% {
      transform: translateX(0) skewX(0);
      filter: drop-shadow(
          calc(-2px - var(--chaos, 0) * 6px) 0 0 rgba(0, 255, 255, 0.55)
        )
        drop-shadow(
          calc(2px + var(--chaos, 0) * 6px) 0 0 rgba(255, 0, 255, 0.55)
        );
    }
    90% {
      transform: translateX(calc(var(--chaos, 0) * -4px)) skewX(-1deg);
      filter: drop-shadow(-6px 0 0 rgba(0, 255, 255, 0.8))
        drop-shadow(6px 0 0 rgba(255, 0, 255, 0.8)) hue-rotate(40deg)
        saturate(1.4);
    }
    92% {
      transform: translateX(calc(var(--chaos, 0) * 5px)) skewX(1.5deg);
      filter: drop-shadow(-8px 0 0 rgba(0, 255, 255, 0.9))
        drop-shadow(8px 0 0 rgba(255, 0, 255, 0.9)) contrast(1.3)
        brightness(1.15);
    }
    94% {
      transform: translateX(calc(var(--chaos, 0) * -2px));
      filter: drop-shadow(-4px 0 0 rgba(0, 255, 255, 0.7))
        drop-shadow(4px 0 0 rgba(255, 0, 255, 0.7)) hue-rotate(-30deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mascot-slot.glitchy :global(.mascot-svg) {
      animation: none;
    }
  }

  /* little speech bubble that pops over the doctor's head (tickle / 🤯) */
  .egg-bubble {
    position: absolute;
    top: -0.25rem;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    padding: 0.25rem 0.6rem;
    border-radius: 999px;
    background: var(--ds-bg-3, #14141c);
    border: 2px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.4);
    box-shadow:
      0 4px 16px rgba(0, 0, 0, 0.5),
      0 0 8px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.2);
    font-size: 0.85rem;
    font-weight: 800;
    color: var(--ds-ink, #e8e8f0);
    white-space: nowrap;
    pointer-events: none;
    animation: egg-rise 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  @keyframes egg-rise {
    from {
      opacity: 0;
      transform: translate(-50%, 6px) scale(0.8);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
  }

  /* SQUEEZE — while crunching, the little guy gets compressed: squashes wide
     and short, springs back, on a loop. Reads as "pressing the data flat." */
  .mascot-slot.squeezing {
    animation: dr-squeeze 0.7s cubic-bezier(0.45, 0, 0.55, 1) infinite;
  }
  @keyframes dr-squeeze {
    0%,
    100% {
      transform: scale(1, 1) translateY(0);
    }
    45% {
      transform: scale(1.1, 0.82) translateY(6%);
    }
    70% {
      transform: scale(0.97, 1.04) translateY(-2%);
    }
  }

  /* POP — on landing, a real spring (Comeau linear() physics, not a bezier).
     The spring curve drives 0→1 progress with overshoot + wobble; the keyframe
     squishes to --pop-scale at the midpoint then springs home. Bigger crush →
     bigger --pop-scale → a bouncier landing. */
  .mascot-slot.popping {
    animation: dr-pop 0.7s
      linear(
        0,
        0.402 7.4%,
        1.18 18.4%,
        1.298 23.5%,
        1.248 31.5%,
        0.9 47.1%,
        0.965 58.5%,
        1.013 70.1%,
        1.002 89.3%,
        1
      );
  }
  @keyframes dr-pop {
    0% {
      transform: scale(0.92, 1.06);
    }
    45% {
      transform: scale(
        var(--pop-scale, 1.12),
        calc(2 - var(--pop-scale, 1.12))
      );
    }
    100% {
      transform: scale(1, 1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mascot-slot.squeezing,
    .mascot-slot.popping {
      animation: none;
    }
    .control-deck:active,
    .drop-area:active,
    .dl:active,
    .dl:hover {
      transform: none;
    }
    .mascot-slot.squeezing :global(.mascot-svg) {
      animation: none;
    }
  }

  /* ── Unified Control Deck (Vibe Polish & Merged Layout) ── */
  .control-deck {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    padding: 1.1rem;
    border-radius: 20px;
    border: 2px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.25);
    background:
      repeating-linear-gradient(
        0deg,
        transparent,
        transparent 2px,
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.015) 2px,
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.015) 4px
      ),
      rgba(8, 12, 8, 0.55);
    backdrop-filter: blur(2px);
    transition:
      border-color 0.2s ease,
      box-shadow 0.2s ease,
      transform 0.12s ease;
  }

  .control-deck.drag-over {
    border-color: var(--ds-accent-color, #ff00ff);
    box-shadow:
      inset 0 0 24px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.1),
      0 0 20px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.25);
  }

  .drop-area {
    position: relative;
    overflow: hidden;
    width: 100%;
    min-height: 84px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    cursor: crosshair;
    border-radius: 12px;
    /* dashed edge over dark background */
    border: 1.5px dashed rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.35);
    background: rgba(0, 0, 0, 0.25);
    transition:
      border-color 0.18s ease,
      background 0.18s ease;
  }

  .drop-area:hover {
    border-color: var(--ds-primary-color, #00ffff);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.05);
  }

  .control-deck.drag-over .drop-area {
    border-color: var(--ds-accent-color, #ff00ff);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.08);
  }

  .control-deck.drop-busy .drop-area {
    border-style: solid;
    border-color: var(--ds-accent-color, #ff00ff);
  }

  .control-deck.drop-done .drop-area {
    border-style: solid;
    border-color: var(--ds-accent-color, #ff00ff);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.04);
  }

  /* the sweeping progress fill */
  .drop-fill {
    position: absolute;
    inset: 0;
    width: var(--progress, 0%);
    background: linear-gradient(
      90deg,
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.12),
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.22)
    );
    transition: width 0.3s ease;
    pointer-events: none;
  }

  .drop-fill.indeterminate {
    width: 100%;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.15) 50%,
      transparent 100%
    );
    background-size: 220% 100%;
    animation: drop-shimmer 1.1s ease-in-out infinite;
  }

  @keyframes drop-shimmer {
    0% {
      background-position: 120% 0;
    }
    100% {
      background-position: -120% 0;
    }
  }

  .drop-content {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.15rem;
    text-align: center;
    pointer-events: none;
  }

  .drop-text {
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.15em;
    text-transform: uppercase;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    color: var(--ds-primary-color, #00ffff);
  }

  .drop-sub {
    font-size: 0.95rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    color: var(--ds-accent-color, #ff00ff);
    text-shadow:
      -1px 0 rgba(0, 255, 255, 0.4),
      1px 0 rgba(255, 0, 255, 0.4);
  }

  .chaos-controls {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .chaos-label {
    font-size: 0.76rem;
    letter-spacing: 0.02em;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.45);
    font-weight: 600;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
  }

  .chaos-controls input[type="range"] {
    width: 100%;
    accent-color: var(--ds-accent-color, #ff00ff);
    cursor: pointer;
  }

  .chaos-row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  .chaos-meter {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 1.05rem;
    letter-spacing: 0.12em;
    line-height: 1;
    color: color-mix(
      in srgb,
      var(--ds-primary-color, #00ffff) calc(100% - var(--chaos, 0) * 100%),
      var(--ds-accent-color, #ff00ff)
    );
    text-shadow:
      -1px 0 rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.5),
      1px 0 rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.45),
      0 0 8px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3);
    user-select: none;
  }

  .reroll {
    border-radius: 999px;
    background: var(--ds-accent-color, #ff00ff);
    color: #fff;
    min-height: 40px;
    padding: 0 1rem;
    font-size: 0.85rem;
    font-weight: 800;
    transition:
      transform 0.12s cubic-bezier(0.34, 1.56, 0.64, 1),
      filter 0.15s ease;
  }

  .reroll:hover:not(:disabled) {
    transform: translateY(-1px);
    filter: brightness(1.12);
  }

  .reroll:active:not(:disabled) {
    transform: scale(0.94);
  }

  .reroll:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .omen {
    margin: 0;
    font-size: 0.8rem;
    letter-spacing: 0.02em;
    color: var(--ds-primary-color, #00ffff);
  }

  @media (prefers-reduced-motion: reduce) {
    .drop-fill.indeterminate {
      animation: none;
    }
  }

  /* ── THE CURSED ONE — hero preview of the latest output ── */
  .cursed {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    border-radius: 20px;
    border: 2px solid rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.35);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.05);
    padding: 0.85rem;
    box-shadow: 0 0 30px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.08);
  }
  .cursed-stage {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 120px;
    border-radius: 14px;
    overflow: hidden;
    background:
      repeating-linear-gradient(
        0deg,
        transparent,
        transparent 3px,
        rgba(255, 255, 255, 0.025) 3px,
        rgba(255, 255, 255, 0.025) 6px
      ),
      #060608;
  }
  .cursed-media {
    display: block;
    max-width: 100%;
    max-height: 420px;
    border-radius: 8px;
  }
  .cursed-audio {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    padding: 1.5rem;
  }
  .cursed-text {
    margin: 0;
    width: 100%;
    max-height: 360px;
    overflow: auto;
    padding: 1rem;
    white-space: pre-wrap;
    word-break: break-word;
    line-height: 2.2;
    font-size: 0.9rem;
    color: var(--ds-ink, #e8e8f0);
  }
  .cursed-fail {
    margin: 0;
    padding: 1.5rem 1rem;
    text-align: center;
    color: #9a93b5;
    font-size: 0.9rem;
  }
  .cursed-bar {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .cursed-name {
    color: var(--ds-ink, #e8e8f0);
    font-size: 0.9rem;
  }
  .cursed-meta {
    font-size: 0.78rem;
    color: #9a93b5;
    margin: 0;
  }
  .reroll-sm {
    flex-shrink: 0;
    border-radius: 999px;
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.12);
    color: var(--ds-primary-color, #00ffff);
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.35);
    /* 44px minimum touch target */
    min-height: 44px;
    padding: 0 0.85rem;
    font-size: 0.8rem;
    font-weight: 800;
    transition:
      transform 0.12s ease,
      filter 0.15s ease;
  }
  .reroll-sm:hover:not(:disabled) {
    filter: brightness(1.3);
    transform: translateY(-1px);
  }
  .reroll-sm:disabled {
    opacity: 0.4;
  }

  .dl {
    flex-shrink: 0;
    border-radius: 999px;
    background: var(--ds-accent-color, #ff00ff);
    /* 44px minimum touch target */
    min-height: 44px;
    padding: 0 1rem;
    font-size: 0.85rem;
    font-weight: 800;
    color: #fff;
    transition:
      filter 0.15s ease,
      transform 0.12s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .dl:hover {
    filter: brightness(1.15);
    transform: translateY(-1px);
  }
  .dl:active {
    transform: scale(0.94);
  }

  /* "hear it" — the sonified image player */
  .heard {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem;
    border-radius: 12px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.25);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.04);
  }
  .heard-label {
    font-size: 0.75rem;
    color: var(--ds-primary-color, #00ffff);
    letter-spacing: 0.02em;
  }
  .heard audio {
    width: 100%;
  }

  /* earlier curses this session */
  .prev-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    width: 100%;
  }
  .prev-chip {
    border-radius: 999px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.25);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.05);
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.5);
    /* 44px minimum touch target */
    min-height: 44px;
    padding: 0 0.7rem;
    font-size: 0.72rem;
    font-weight: 700;
    transition:
      filter 0.15s ease,
      transform 0.12s ease,
      color 0.15s ease;
  }
  .prev-chip:hover {
    filter: brightness(1.4);
    color: var(--ds-primary-color, #00ffff);
    transform: translateY(-1px);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  /* History */
  .history {
    width: 100%;
    font-size: 0.85rem;
  }
  .history summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    list-style: none;
    padding: 0.5rem 0.25rem;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.35);
    font-weight: 700;
    user-select: none;
    transition: color 0.15s ease;
  }
  .history summary:hover {
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.65);
  }
  .history summary::-webkit-details-marker {
    display: none;
  }
  .history .clear {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ds-accent-color, #ff00ff);
    text-decoration: underline;
    transition: filter 0.15s ease;
  }
  .history .clear:hover {
    filter: brightness(1.25);
  }
  .history ul {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    padding: 0.25rem 0;
  }
  .history li {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.25);
  }
  .h-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }
  .h-stat {
    flex-shrink: 0;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.35);
  }
  .h-pct {
    font-weight: 700;
    /* toxic green is already in the palette (drop zone) — use the var, not a
       bespoke off-theme #16a34a that reads as a Bootstrap success chip */
    color: rgba(57, 255, 20, 0.85);
  }

  /* dark-theme error box — red-on-near-black, not red-on-pink */
  .error-box {
    width: 100%;
    border-radius: 12px;
    border: 1px solid rgba(255, 80, 80, 0.45);
    background: rgba(255, 60, 60, 0.12);
    padding: 0.6rem 1rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: #ff8080;
  }

  /* ── UI Aberration & Jitter ── */
  .app-chaos-container {
    filter: hue-rotate(calc(var(--chaos, 0) * 12deg))
      contrast(calc(1 + var(--chaos, 0) * 0.1));
    transition: filter 0.1s ease;
    animation: ui-jitter calc(12s - var(--chaos, 0) * 11s) steps(1) infinite;
    will-change: transform, filter;
  }

  @keyframes ui-jitter {
    0%,
    94%,
    100% {
      transform: none;
    }
    95% {
      transform: translate(
          calc(var(--chaos, 0) * 2px),
          calc(var(--chaos, 0) * -1px)
        )
        skewX(calc(var(--chaos, 0) * 0.4deg));
    }
    97% {
      transform: translate(
          calc(var(--chaos, 0) * -2px),
          calc(var(--chaos, 0) * 1px)
        )
        skewX(calc(var(--chaos, 0) * -0.4deg));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .app-chaos-container {
      animation: none;
      filter: none;
    }
  }
</style>
