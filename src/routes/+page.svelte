<script>
  import { notePwaMoment } from "$lib/components/PwaInstallCard.svelte";
  import { Mascot } from "$lib/components/mascot";
  import PageLayout from "$lib/components/layout/PageLayout.svelte";
  import AnimatedTitle from "$lib/components/AnimatedTitle.svelte";
  import FooterComponent from "$lib/components/FooterComponent.svelte";
  import {
    corrupt,
    kindOf,
    channelsForKind,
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
    nextTextSample,
    TICKLE_THRESHOLD,
    TICKLE_WINDOW,
  } from "$lib/services/delightService.js";

  let mascot;
  let confetti;
  let mascotSlotEl;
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

  $: if (typeof document !== "undefined") {
    document.body.classList.toggle(
      "modal-open",
      showUnlock || showAbout || showOptions || showIntro,
    );
  }

  /** @type {Array<any>} */
  let results = [];

  // Seed-locked chaos dial (0..99) + channel selector + cosmic re-roll
  let amount = 38;
  let roll = 0;
  let channel = "wild";
  let sessionSeed = 0; // keeps recipe locked while dragging the slider!
  let dialTimer = null;

  const METER_CELLS = 12;
  $: meter = (() => {
    const filled = Math.round((amount / 99) * METER_CELLS);
    const edge = "▓▒░"[(roll + amount) % 3];
    let s = "";
    for (let i = 0; i < METER_CELLS; i++) {
      s += i < filled - 1 ? "█" : i === filled - 1 ? edge : "░";
    }
    return s;
  })();

  let lastFiles = null;
  let omenText = "";

  $: activeKind = lastFiles?.[0] ? kindOf(lastFiles[0]) : hero?.kind || "";
  $: activeChannels = channelsForKind(activeKind);

  // Inline Burroughs / text workbench drawer
  let showTextPad = false;
  let draftText = "";
  let copiedText = false;
  let copyTimer = null;

  function toggleTextPad() {
    showTextPad = !showTextPad;
    if (showTextPad && !draftText.trim()) {
      draftText = nextTextSample();
    }
  }

  function loadAnotherSample() {
    draftText = nextTextSample();
  }

  async function curseDraftText() {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const file = new File([trimmed], "cutup.txt", { type: "text/plain" });
    await handleFiles([file], {
      x: typeof window !== "undefined" ? window.innerWidth * 0.5 : 400,
      y: typeof window !== "undefined" ? window.innerHeight * 0.5 : 300,
    });
  }

  async function copyHeroText() {
    if (!hero?.text) return;
    try {
      await navigator.clipboard.writeText(hero.text);
      copiedText = true;
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => (copiedText = false), 1600);
    } catch {
      error = "clipboard refused the curse — keep the .txt instead";
    }
  }

  // Hero object URLs (main blob + optional binary byte-vision bitmap)
  $: hero = results[0] || null;
  $: isBoxArt = Boolean(hero?.text && /[╔╗╚╝║╒╕╘╛]/.test(hero.text));
  let heroUrl = "";
  let visionUrl = "";
  $: {
    if (heroUrl) URL.revokeObjectURL(heroUrl);
    heroUrl =
      hero && hero.blob && !hero.error ? URL.createObjectURL(hero.blob) : "";
  }
  $: {
    if (visionUrl) URL.revokeObjectURL(visionUrl);
    visionUrl = hero?.visionBlob ? URL.createObjectURL(hero.visionBlob) : "";
  }

  // Intentional cross-media transmutations (hear image, animate glitch-loop, render zine card)
  let heardUrl = "";
  let heardBlob = null;
  let hearing = false;
  let loopUrl = "";
  let loopBlob = null;
  let looping = false;
  let zineUrl = "";
  let zineBlob = null;
  let zining = false;
  let transmutedForHero = null;

  $: if (hero !== transmutedForHero) {
    if (heardUrl) URL.revokeObjectURL(heardUrl);
    if (loopUrl) URL.revokeObjectURL(loopUrl);
    if (zineUrl) URL.revokeObjectURL(zineUrl);
    heardUrl = "";
    heardBlob = null;
    loopUrl = "";
    loopBlob = null;
    zineUrl = "";
    zineBlob = null;
    transmutedForHero = hero;
  }

  async function hearIt() {
    if (!hero?.blob || hearing) return;
    hearing = true;
    try {
      const { sonifyImage } = await import("$lib/services/corrupt/sonify.js");
      const { blob } = await sonifyImage(hero.blob, { seconds: 4 });
      if (heardUrl) URL.revokeObjectURL(heardUrl);
      heardBlob = blob;
      heardUrl = URL.createObjectURL(blob);
      transmutedForHero = hero;
    } catch (e) {
      error = "couldn't hear that image: " + e.message;
    }
    hearing = false;
  }

  async function makeGlitchLoop() {
    if (!hero?.blob || looping) return;
    looping = true;
    error = "";
    try {
      const { imageToGlitchLoop } = await import(
        "$lib/services/corrupt/transmute.js"
      );
      const { blob } = await imageToGlitchLoop(hero.sourceBlob || hero.blob, {
        chaos: hero.chaos ?? amount / 99,
        seed: hero.seed || sessionSeed || 0x1337,
      });
      if (loopUrl) URL.revokeObjectURL(loopUrl);
      loopBlob = blob;
      loopUrl = URL.createObjectURL(blob);
      transmutedForHero = hero;
    } catch (e) {
      error = "couldn't spin a glitch loop: " + e.message;
    }
    looping = false;
  }

  async function makeZineCard() {
    if (!hero?.text || zining) return;
    zining = true;
    error = "";
    try {
      const { textToZineCard } = await import(
        "$lib/services/corrupt/transmute.js"
      );
      const { blob } = await textToZineCard(hero.text, {
        note: hero.note || "cut-up",
        theme: $theme,
        chaos: hero.chaos ?? amount / 99,
        seed: hero.seed || sessionSeed || 0x4242,
      });
      if (zineUrl) URL.revokeObjectURL(zineUrl);
      zineBlob = blob;
      zineUrl = URL.createObjectURL(blob);
      transmutedForHero = hero;
    } catch (e) {
      error = "couldn't press zine card: " + e.message;
    }
    zining = false;
  }

  function promoteResult(idx) {
    if (idx <= 0 || idx >= results.length) return;
    const picked = results[idx];
    results = [picked, ...results.slice(0, idx), ...results.slice(idx + 1)];
  }

  // Fused drop-zone state: idle | busy | done
  let phase = "idle";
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
        /* non-fatal */
      }
    }, 250);
  }

  let busyLabel = "channeling…";
  let progress = 0;
  let determinate = false;
  let toast = "";
  let toastTimer = null;

  let popping = false;
  let popScale = 1;
  let popTimer = null;

  let eggQuip = "";
  let eggTimer = null;
  let tickleCount = 0;
  let tickleResetTimer = null;

  $: busy = phase === "busy";
  $: squeezing = busy;

  function flashEgg(msg, ms = 1400) {
    eggQuip = msg;
    if (eggTimer) clearTimeout(eggTimer);
    eggTimer = setTimeout(() => (eggQuip = ""), ms);
  }

  function celebrate() {
    const el = mascotSlotEl;
    if (!el) return;
    const r = el.getBoundingClientRect();
    confetti?.burst(r.left + r.width / 2, r.top + r.height * 0.35);
  }

  let lastPokeAt = 0;
  function onMascotPoke() {
    const now = performance.now();
    const fast = now - lastPokeAt < 450;
    lastPokeAt = now;

    if (fast) tickleCount += 1;
    else tickleCount = 1;
    if (tickleResetTimer) clearTimeout(tickleResetTimer);
    tickleResetTimer = setTimeout(() => (tickleCount = 0), TICKLE_WINDOW);

    if (tickleCount >= TICKLE_THRESHOLD) {
      tickleCount = 0;
      soundTickle();
      flashEgg(tickleQuip());
      mascot?.react(120);
      return false;
    }
    return !fast;
  }

  async function popMascot(chaos, isBig) {
    popScale = 1 + Math.max(0, Math.min(1, chaos)) * 0.18 + (isBig ? 0.12 : 0);
    popping = false;
    await tick();
    popping = true;
    if (popTimer) clearTimeout(popTimer);
    popTimer = setTimeout(() => (popping = false), 720);
  }

  function setToast(msg) {
    toast = msg;
    phase = "done";
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (phase === "done") phase = "idle";
    }, 2400);
  }

  let lastInputContext = {};

  // Fresh drop, pick, or clipboard paste → draw a new cosmic sessionSeed!
  async function handleFiles(fileList, input = {}) {
    const files = [...fileList];
    if (!files.length) return;
    error = "";

    const gate = checkDrop(files, $isSupporter);
    if (!gate.ok) {
      error = gate.reason;
      soundError();
      if (gate.gated) showUnlock = true;
      return;
    }

    const newKind = kindOf(files[0]);
    if (newKind !== activeKind) {
      channel = "wild";
    }

    lastInputContext = input;
    lastFiles = files;
    sessionSeed = 0; // draw fresh cosmic seed
    roll = 0;
    await runCorrupt({ mode: "drop" });
  }

  // Re-roll the void: same file & channel, fresh recipe!
  async function reroll() {
    if (!lastFiles || phase === "busy") return;
    roll += 1;
    await runCorrupt({ mode: "reroll" });
  }

  async function selectChannel(nextChannel) {
    if (channel === nextChannel) return;
    channel = nextChannel;
    if (lastFiles && phase !== "busy") {
      await runCorrupt({ mode: "dial" });
    }
  }

  function onSliderInput() {
    if (!lastFiles || activeKind === "video") return;
    if (dialTimer) clearTimeout(dialTimer);
    dialTimer = setTimeout(() => {
      dialTimer = null;
      if (phase !== "busy") runCorrupt({ mode: "dial" });
    }, 75);
  }

  function onSliderChange() {
    if (!lastFiles) return;
    if (activeKind === "video") {
      if (phase !== "busy") runCorrupt({ mode: "dial" });
    }
  }

  /**
   * Execute corruption pass.
   * mode: "drop" (prepend to session strip) | "reroll" (prepend so old rolls stay rescues!) | "dial" (in-place tune of hero!)
   */
  async function runCorrupt({ mode = "drop" } = {}) {
    const files = lastFiles;
    if (!files?.length) return;

    const isDial = mode === "dial";
    if (!isDial) {
      soundDrop();
      soundShrink();
      phase = "busy";
      progress = 0;
      determinate = false;
      busyLabel = "consulting the cosmos…";
      mascot?.startThinking();
    }

    const quip = maybeCrunchQuip();

    try {
      const { results: out, reading } = await corrupt(files, {
        amount,
        roll,
        channel,
        input: {
          ...lastInputContext,
          baseSeed: sessionSeed || undefined,
        },
        onProgress: isDial
          ? undefined
          : (p) => {
              determinate = true;
              progress = p;
              busyLabel = crunchLabel(Math.round(p * 100), quip);
            },
      });

      if (reading?.baseSeed && !sessionSeed) {
        sessionSeed = reading.baseSeed;
      }

      if (isDial && results.length > 0) {
        // Replace current hero in-place while dialing so slider feels like a live pedal!
        results = [...out, ...results.slice(out.length)].slice(0, 10);
      } else {
        // Keep previous rolls in the strip so a favorite roll is never lost!
        results = [...out, ...results].slice(0, 10);
      }

      if (!isDial) {
        for (const r of out) {
          recordHistory(r);
          mascot?.react(Math.round(amount));
        }
        progress = 1;
        omenText = reading ? "🔮 " + omen(reading) : "";
        const chaos = amount / 99;
        const bigCurse = chaos > 0.82 || (reading?.intensityScale ?? 1) > 2.3;
        const allFailed = out.length > 0 && out.every((r) => r.error);
        setToast(allFailed ? "some files won't break. stubborn." : "cursed ✦");
        if (bigCurse) {
          flashEgg("🤯", 1600);
          celebrate();
        }
        soundDone(chaos);
        notePwaMoment();
        popMascot(chaos, bigCurse);
      } else if (reading) {
        omenText = "🔮 " + omen(reading);
      }
    } catch (e) {
      error = e.message;
      phase = "idle";
      soundError();
    }

    if (!isDial) {
      mascot?.stopThinking();
    }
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
      x: typeof window !== "undefined" ? window.innerWidth / 2 : 400,
      y: typeof window !== "undefined" ? window.innerHeight / 2 : 300,
      shift: e.shiftKey,
      alt: e.altKey,
    });
    e.target.value = "";
  }

  function onWindowPaste(e) {
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "textarea" || tag === "input" || e.target?.isContentEditable) {
      return;
    }
    const dt = e.clipboardData;
    if (!dt) return;
    if (dt.files && dt.files.length > 0) {
      e.preventDefault();
      handleFiles(dt.files);
      return;
    }
    const pasted = dt.getData("text/plain");
    if (pasted && pasted.trim()) {
      e.preventDefault();
      draftText = pasted;
      const f = new File([pasted], "pasted.txt", { type: "text/plain" });
      handleFiles([f]);
    }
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
    if (dialTimer) clearTimeout(dialTimer);
    if (copyTimer) clearTimeout(copyTimer);
    if (heroUrl) URL.revokeObjectURL(heroUrl);
    if (visionUrl) URL.revokeObjectURL(visionUrl);
    if (heardUrl) URL.revokeObjectURL(heardUrl);
    if (loopUrl) URL.revokeObjectURL(loopUrl);
    if (zineUrl) URL.revokeObjectURL(zineUrl);
  });
</script>

<svelte:window on:paste={onWindowPaste} />

<GlitchTexture />

<PageLayout>
  <div
    class="flex w-full flex-col items-center gap-4 md:gap-5 app-chaos-container"
    style="--chaos: {amount / 99}"
    role="region"
    aria-label="Drop zone — drag or paste a file or text anywhere to corrupt it"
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

    <!-- Unified Control Deck: Drop zone + Text Cut-Up Drawer + Seed-Locked Chaos Dial -->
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

        <span
          class="drop-fill"
          class:indeterminate={phase === "busy" && !determinate}
          aria-hidden="true"
        ></span>

        <span class="drop-content" aria-live="polite">
          {#if phase === "busy"}
            <span class="drop-text">{busyLabel}</span>
          {:else if phase === "done"}
            <span class="drop-text">{toast}</span>
          {:else}
            <span class="drop-text">drop or paste anything</span>
            <span class="drop-sub">images · audio · text · video</span>
          {/if}
        </span>
      </label>

      <div class="quick-strip">
        <button
          type="button"
          class="quick-pill"
          class:active={showTextPad}
          aria-expanded={showTextPad}
          on:click={toggleTextPad}
        >
          <span aria-hidden="true">✂️</span> {showTextPad ? "hide text workbench" : "cut up words"}
        </button>
        <span class="quick-hint">⌘V pastes clipboard anywhere</span>
      </div>

      {#if showTextPad}
        <div class="text-pad">
          <textarea
            rows="3"
            bind:value={draftText}
            placeholder="Paste prose, lyrics, manifestos, or emails to cut up & haunt…"
            aria-label="Text to corrupt"
          ></textarea>
          <div class="text-pad-actions">
            <button
              type="button"
              class="sample-btn"
              on:click={loadAnotherSample}
            >
              <span aria-hidden="true">📜</span> load sample transmission
            </button>
            <button
              type="button"
              class="curse-text-btn"
              disabled={!draftText.trim() || phase === "busy"}
              on:click={curseDraftText}
            >
              <span aria-hidden="true">⚡</span> channel text
            </button>
          </div>
        </div>
      {/if}

      <div class="chaos-controls">
        {#if activeChannels.length > 0}
          <div class="channel-row" role="group" aria-label="Curse channel">
            {#each activeChannels as ch}
              <button
                type="button"
                class="channel-pill"
                class:on={channel === ch.id}
                aria-pressed={channel === ch.id}
                on:click={() => selectChannel(ch.id)}
              >
                {ch.label}
              </button>
            {/each}
          </div>
        {/if}

        <label class="chaos-label" for="chaos">
          chaos — gentle wonk ↔ total annihilation
        </label>
        <input
          id="chaos"
          type="range"
          min="0"
          max="99"
          bind:value={amount}
          on:input={onSliderInput}
          on:change={onSliderChange}
          aria-label="Chaos amount"
        />
        <div class="chaos-row">
          <span class="chaos-meter" aria-hidden="true">{meter}</span>
          <span style="flex:1"></span>
          <button
            class="reroll"
            on:click={reroll}
            disabled={!lastFiles || phase === "busy"}><span aria-hidden="true">🎲</span> re-curse</button
          >
        </div>
        {#if omenText}
          <p class="omen">{omenText}</p>
        {/if}
      </div>
    </div>

    {#if error}
      <p class="error-box" role="alert" aria-live="polite">
        {error}
      </p>
    {/if}

    {#if hero}
      <!-- THE CURSED ONE — hero stage + intentional gremlin transmutations -->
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
              on:error={(e) => (e.currentTarget.style.display = "none")}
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
            <div class="cursed-audio w-full">
              {#key heroUrl}
                <Spectrogram src={heroUrl} />
              {/key}
            </div>
          {:else if hero.kind === "text"}
            <pre class="cursed-text" class:box-art={isBoxArt}>{hero.text}</pre>
          {:else if visionUrl}
            <div class="binary-vision">
              <img
                class="cursed-media"
                src={visionUrl}
                alt="raw byte-vision memory dump"
              />
              <span class="vision-caption"
                >👁️ raw byte-vision of {hero.name}</span
              >
            </div>
          {:else}
            <p class="cursed-fail">
              📦 cursed binary — too raw to preview. keep it and open it
              somewhere brave.
            </p>
          {/if}
        </div>

        <div class="cursed-bar">
          <div class="min-w-0 flex-1">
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
              on:click={makeGlitchLoop}
              disabled={looping}
              title="turn this cursed still into a looping animated glitch video"
            >
              {looping ? "🎞️ looping…" : "🎞️ glitch-loop"}
            </button>
            <button
              class="reroll-sm"
              on:click={hearIt}
              disabled={hearing}
              title="hear this image as sound — its spectrogram paints the picture"
            >
              {hearing ? "🔊 …" : "🔊 hear it"}
            </button>
          {/if}

          {#if hero.kind === "text" && !hero.error}
            <button
              class="reroll-sm"
              on:click={copyHeroText}
              title="copy cursed text to clipboard"
            >
              {copiedText ? "✓ copied" : "📋 copy"}
            </button>
            <button
              class="reroll-sm"
              on:click={makeZineCard}
              disabled={zining}
              title="press this cut-up onto a shareable punk zine / CRT card"
            >
              {zining ? "🖼️ pressing…" : "🖼️ zine card"}
            </button>
          {/if}

          {#if hero.kind === "binary" && visionBlobSafe(hero)}
            <button
              class="reroll-sm"
              on:click={() =>
                downloadBlob(
                  hero.visionBlob,
                  hero.name.replace(/\.[^.]+$/, "") + ".bytevision.png",
                )}
              title="save the raw byte-vision glitch bitmap"
            >
              🖼️ save vision
            </button>
          {/if}

          <button
            class="reroll-sm"
            on:click={reroll}
            disabled={phase === "busy"}
            title="same file, fresh recipe">🎲 re-curse</button
          >
          <button
            class="dl"
            on:click={() => downloadBlob(hero.blob, hero.name)}
          >
            💾 keep it
          </button>
        </div>

        {#if loopUrl}
          <div class="transmute-card">
            <div class="transmute-head">
              <span class="heard-label">🎞️ animated glitch-loop (.webm)</span>
              {#if loopBlob}
                <button
                  class="reroll-sm"
                  on:click={() =>
                    downloadBlob(
                      loopBlob,
                      hero.name.replace(/\.[^.]+$/, "") + ".loop.webm",
                    )}>💾 save loop</button
                >
              {/if}
            </div>
            <video
              class="cursed-media mx-auto"
              src={loopUrl}
              controls
              autoplay
              muted
              loop
              playsinline
            ></video>
          </div>
        {/if}

        {#if zineUrl}
          <div class="transmute-card">
            <div class="transmute-head">
              <span class="heard-label"
                >🖼️ pressed zine / terminal artifact (.png)</span
              >
              {#if zineBlob}
                <button
                  class="reroll-sm"
                  on:click={() =>
                    downloadBlob(
                      zineBlob,
                      hero.name.replace(/\.[^.]+$/, "") + ".zine.png",
                    )}>💾 save card</button
                >
              {/if}
            </div>
            <img
              class="cursed-media mx-auto"
              src={zineUrl}
              alt="cursed text zine card"
            />
          </div>
        {/if}

        {#if heardUrl}
          <div class="transmute-card">
            <div class="transmute-head">
              <span class="heard-label"
                >🔮 aphex spectrogram — play to watch the sound paint the image</span
              >
              {#if heardBlob}
                <button
                  class="reroll-sm"
                  on:click={() =>
                    downloadBlob(
                      heardBlob,
                      hero.name.replace(/\.[^.]+$/, "") + ".sonified.wav",
                    )}>💾 save wav</button
                >
              {/if}
            </div>
            {#key heardUrl}
              <Spectrogram src={heardUrl} />
            {/key}
          </div>
        {/if}
      </div>

      <!-- Earlier rolls in this session — click to restore to stage & compare! -->
      {#if results.length > 1}
        <ul class="prev-strip" aria-label="Previous rolls in this session">
          {#each results.slice(1, 8) as r, idx}
            <li>
              <button
                class="prev-chip"
                on:click={() => promoteResult(idx + 1)}
                title="Bring '{r.note || r.kind}' back on stage"
              >
                ↺ {r.note || r.kind}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}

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

<script context="module">
  function visionBlobSafe(h) {
    return Boolean(h && h.visionBlob);
  }
</script>

<style>
  .cursed {
    scroll-margin-bottom: 7rem;
  }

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
    position: relative;
    width: clamp(150px, 22vmin, 208px);
    height: clamp(150px, 22vmin, 208px);
    transform-origin: center bottom;
    will-change: transform;
    --mascot-float-y: -7px;
    --mascot-float-x: 1.5px;
    --mascot-float-tilt: 0.9deg;
    --mascot-float-scale: 1.012;
    --mascot-float-speed: 4.6s;
  }

  .mascot-slot :global(.mascot-svg) {
    transition: filter 0.35s ease;
  }

  .mascot-slot.drag-hover {
    transform: scale(1.06);
    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .mascot-slot.drag-hover .ab-echo {
    opacity: 0.75;
    animation-duration: 0.55s;
  }
  .mascot-slot.drag-hover :global(.mascot-svg) {
    filter: drop-shadow(
        calc(-5px - var(--chaos, 0) * 8px) 0 0 rgba(0, 255, 255, 0.85)
      )
      drop-shadow(calc(5px + var(--chaos, 0) * 8px) 0 0 rgba(255, 0, 255, 0.85))
      drop-shadow(0 0 28px rgba(0, 255, 255, 0.5))
      drop-shadow(0 0 12px rgba(255, 0, 255, 0.35));
    animation: corrupt-twitch 2.4s steps(1) infinite;
  }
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

  .ab-echo {
    position: absolute;
    inset: 8%;
    width: 84%;
    height: 84%;
    object-fit: contain;
    pointer-events: none;
    mix-blend-mode: screen;
    opacity: calc(0.25 + var(--chaos, 0) * 0.5);
    z-index: 0;
    will-change: transform, clip-path;
  }
  .ab-cyan {
    animation: ab-1 1.4s steps(6) infinite;
  }
  .ab-magenta {
    animation: ab-2 1.1s steps(6) infinite;
  }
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

  .mascot-slot.glitchy :global(.mascot-container) {
    position: relative;
    z-index: 1;
  }
  .mascot-slot.glitchy :global(.mascot-svg) {
    filter: drop-shadow(
        calc(-2px - var(--chaos, 0) * 6px) 0 0 rgba(0, 255, 255, 0.55)
      )
      drop-shadow(calc(2px + var(--chaos, 0) * 6px) 0 0 rgba(255, 0, 255, 0.55));
    animation: corrupt-twitch calc(7s - var(--chaos, 0) * 5s) steps(1) infinite;
    will-change: filter, transform;
  }
  .mascot-slot.glitchy:hover :global(.mascot-svg),
  .mascot-slot.glitchy.squeezing :global(.mascot-svg) {
    filter: drop-shadow(
        calc(-3px - var(--chaos, 0) * 7px) 0 0 rgba(0, 255, 255, 0.7)
      )
      drop-shadow(calc(3px + var(--chaos, 0) * 7px) 0 0 rgba(255, 0, 255, 0.7))
      drop-shadow(0 0 22px rgba(0, 255, 255, 0.35));
  }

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

  /* ── Unified Control Deck ── */
  .control-deck {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    padding: 1.05rem;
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
    min-height: 82px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    cursor: crosshair;
    border-radius: 12px;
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
    font-size: 0.8rem;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    color: var(--ds-accent-color, #ff00ff);
    text-shadow:
      -1px 0 rgba(0, 255, 255, 0.4),
      1px 0 rgba(255, 0, 255, 0.4);
  }

  /* ── Quick Text Cut-Up Strip & Inline Workbench ── */
  .quick-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .quick-pill {
    border-radius: 999px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.06);
    color: var(--ds-primary-color, #00ffff);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.74rem;
    font-weight: 700;
    min-height: 36px;
    padding: 0 0.75rem;
    transition:
      background 0.15s ease,
      border-color 0.15s ease;
  }
  .quick-pill:hover,
  .quick-pill.active {
    border-color: var(--ds-accent-color, #ff00ff);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.14);
    color: #fff;
  }

  .quick-hint {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.7rem;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.78);
  }

  .text-pad {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.65rem;
    border-radius: 12px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.22);
    background: rgba(4, 6, 10, 0.65);
  }

  .text-pad textarea {
    width: 100%;
    border-radius: 8px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.22);
    background: rgba(0, 0, 0, 0.45);
    color: var(--ds-ink, #e8e8f0);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.82rem;
    line-height: 1.45;
    padding: 0.55rem 0.7rem;
    resize: vertical;
  }
  .text-pad textarea:focus {
    border-color: var(--ds-accent-color, #ff00ff);
  }
  .text-pad textarea:focus-visible {
    outline: 2px solid var(--ds-accent-color, #ff00ff);
    outline-offset: 2px;
  }

  .text-pad-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .sample-btn {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--ds-primary-color, #00ffff);
    min-height: 38px;
    padding: 0 0.65rem;
    border-radius: 999px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.28);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.06);
  }
  .sample-btn:hover {
    filter: brightness(1.25);
  }

  .curse-text-btn {
    border-radius: 999px;
    background: var(--ds-accent-color, #ff00ff);
    color: #fff;
    font-size: 0.8rem;
    font-weight: 800;
    min-height: 38px;
    padding: 0 0.95rem;
    transition: filter 0.15s ease;
  }
  .curse-text-btn:hover:not(:disabled) {
    filter: brightness(1.15);
  }
  .curse-text-btn:disabled {
    opacity: 0.4;
  }

  /* ── Channel Pills & Seed-Locked Chaos Dial ── */
  .channel-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
    padding-bottom: 0.15rem;
  }

  .channel-pill {
    border-radius: 999px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.25);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.05);
    color: rgba(var(--ds-ink-rgb, 232, 232, 240), 0.78);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.72rem;
    font-weight: 700;
    min-height: 36px;
    padding: 0 0.68rem;
    transition:
      border-color 0.14s ease,
      background 0.14s ease,
      color 0.14s ease,
      transform 0.12s ease;
  }
  .channel-pill:hover {
    border-color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.55);
    color: #fff;
  }
  .channel-pill.on {
    border-color: var(--ds-accent-color, #ff00ff);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.22);
    color: #fff;
    box-shadow: 0 0 12px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.25);
  }

  .chaos-controls {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .chaos-label {
    font-size: 0.76rem;
    letter-spacing: 0.02em;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.82);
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

  /* ── THE CURSED ONE — hero stage ── */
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
    max-height: 460px;
    border-radius: 8px;
  }
  .cursed-audio {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    padding: 1.25rem;
  }
  .cursed-text {
    margin: 0;
    width: 100%;
    max-height: 380px;
    overflow: auto;
    padding: 1.1rem;
    white-space: pre-wrap;
    word-break: break-word;
    line-height: 1.68;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.88rem;
    color: var(--ds-ink, #e8e8f0);
  }
  .cursed-text.box-art {
    line-height: 1.25;
    white-space: pre;
    overflow-x: auto;
    text-align: center;
  }
  .binary-vision {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.45rem;
    padding: 0.75rem;
  }
  .vision-caption {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.74rem;
    color: var(--ds-primary-color, #00ffff);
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
    gap: 0.5rem;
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
    min-height: 44px;
    padding: 0 0.82rem;
    font-size: 0.78rem;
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

  .transmute-card {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    padding: 0.75rem;
    border-radius: 12px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.25);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.04);
  }
  .transmute-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .heard-label {
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--ds-primary-color, #00ffff);
    letter-spacing: 0.02em;
  }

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
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.65);
    min-height: 40px;
    padding: 0 0.75rem;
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
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.78);
    font-weight: 700;
    user-select: none;
    transition: color 0.15s ease;
  }
  .history summary:hover {
    color: var(--ds-primary-color, #00ffff);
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
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.78);
  }
  .h-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }
  .h-stat {
    flex-shrink: 0;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.82);
  }
  .h-pct {
    font-weight: 700;
    color: rgba(57, 255, 20, 0.9);
  }

  .error-box {
    width: 100%;
    border-radius: 12px;
    border: 1px solid rgba(245, 158, 176, 0.55);
    background: rgba(196, 96, 122, 0.16);
    padding: 0.6rem 1rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: #f59eb0;
  }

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
