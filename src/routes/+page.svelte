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
    updateHistory,
    loadHistoryItem,
    clearHistory,
  } from "$lib/services/historyService.js";
  import { options } from "$lib/services/optionsService.js";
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
  let activeHistoryId = "";

  // Seed-locked chaos dial (0..99) + channel selector + cosmic re-roll
  let amount = 38;
  let roll = 0;
  let channel = "wild";
  let sessionSeed = 0; // keeps recipe locked while dragging the slider
  let dialTimer = null;

  $: chaosNorm = amount / 99;
  $: chaosHot = $options.selfGlitch
    ? Math.max(0, (chaosNorm - 0.32) / 0.68)
    : 0;
  $: chaosTier =
    !$options.selfGlitch || amount < 40
      ? "calm"
      : amount < 70
        ? "warm"
        : amount < 90
          ? "wild"
          : "annihilate";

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
  let lastSourceText = "";
  let omenText = "";

  // Clean Media / Text flip mode
  /** @type {"media" | "text"} */
  let deckMode = "media";
  let draftText = "";
  let copiedText = false;
  let copyTimer = null;

  $: activeKind =
    deckMode === "text"
      ? "text"
      : lastFiles?.[0]
        ? kindOf(lastFiles[0])
        : hero?.kind || "";
  $: activeChannels = channelsForKind(activeKind);

  // Keep channel valid when activeKind switches
  $: if (
    activeChannels.length > 0 &&
    !activeChannels.some((c) => c.id === channel)
  ) {
    channel = "wild";
  }

  function setDeckMode(mode) {
    if (deckMode === mode) return;
    deckMode = mode;
    if (mode === "text" && !draftText.trim()) {
      draftText = nextTextSample();
    }
  }

  function loadAnotherSample() {
    draftText = nextTextSample();
  }

  async function curseDraftText() {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    lastSourceText = trimmed;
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
  $: isBoxArt = Boolean(hero?.text && /[╔╗╚╝║╒╕╘╛╠╣╬]/.test(hero.text));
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
    }, 220);
  }

  let busyLabel = "channeling…";
  let progress = 0;
  let determinate = false;
  let toast = "";
  let toastTimer = null;
  let restoringId = "";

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

  // Fresh drop, pick, or clipboard paste → draw a new cosmic sessionSeed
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
    if (newKind === "text") {
      deckMode = "text";
      if (!lastSourceText) {
        try {
          lastSourceText = await files[0].text();
          if (lastSourceText.trim()) draftText = lastSourceText;
        } catch {
          /* ignore */
        }
      }
    } else {
      deckMode = "media";
      lastSourceText = "";
    }

    const validNext = channelsForKind(newKind);
    if (!validNext.some((c) => c.id === channel)) {
      channel = "wild";
    }

    lastInputContext = input;
    lastFiles = files;
    sessionSeed = 0; // draw fresh cosmic seed
    roll = 0;
    await runCorrupt({ mode: "drop" });
  }

  // Re-roll the void: same file & channel, fresh recipe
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
   * Click-to-restore any entry from the Recent (25) drawer.
   * Restores both the corrupted preview (image/text/audio/video/binary)
   * AND source state so dialing & re-cursing continue seamlessly.
   */
  async function restoreRecent(entry) {
    if (!entry?.id) {
      error = "older history entry — drop the file again to re-curse";
      soundError();
      return;
    }
    if (restoringId) return;
    restoringId = entry.id;
    error = "";

    try {
      const snap = await loadHistoryItem(entry.id);
      if (!snap) {
        error = "snapshot expired from local cache — drop file again to re-curse";
        soundError();
        restoringId = "";
        return;
      }

      results = [snap];
      activeHistoryId = snap.id;
      amount = typeof snap.amount === "number" ? snap.amount : amount;
      channel = snap.channel || "wild";
      roll = typeof snap.roll === "number" ? snap.roll : 0;
      sessionSeed = snap.sessionSeed || snap.seed || 0;

      if (snap.kind === "text") {
        deckMode = "text";
        const srcText = snap.sourceText || snap.text || "";
        if (srcText) {
          draftText = srcText;
          lastSourceText = srcText;
          lastFiles = [
            new File([srcText], snap.sourceName || "cutup.txt", {
              type: "text/plain",
            }),
          ];
        } else {
          lastFiles = null;
        }
      } else {
        deckMode = "media";
        lastSourceText = "";
        const src = snap.sourceBlob || snap.blob;
        if (src) {
          const fname = snap.sourceName || snap.name || "restored";
          const ftype = src.type || snap.type || "application/octet-stream";
          lastFiles = [
            src instanceof File ? src : new File([src], fname, { type: ftype }),
          ];
        } else {
          lastFiles = null;
        }
      }

      soundDrop();
      await tick();
      scheduleCursedReveal();
    } catch {
      error = "couldn't reload that snapshot from local cache";
      soundError();
    }
    restoringId = "";
  }

  /**
   * Execute corruption pass.
   * mode: "drop" | "reroll" | "dial" (in-place tune of hero)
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
        options: $options,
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

      const metaFor = (r, idx) => ({
        amount,
        channel,
        roll,
        sessionSeed: sessionSeed || reading?.baseSeed || r.seed || 0,
        sourceBlob: r.sourceBlob || files[idx] || files[0] || null,
        sourceName: files[idx]?.name || files[0]?.name || r.name,
        sourceText: r.kind === "text" ? lastSourceText || draftText : undefined,
      });

      if (isDial && results.length > 0 && out.length > 0) {
        const tuned = { ...out[0], historyId: activeHistoryId };
        results = [tuned];
        if (activeHistoryId) {
          updateHistory(activeHistoryId, tuned, metaFor(tuned, 0));
        }
      } else {
        const recorded = out.map((r, idx) => {
          const hid = recordHistory(r, metaFor(r, idx));
          return { ...r, historyId: hid };
        });
        results = recorded;
        activeHistoryId = recorded[0]?.historyId || "";
      }

      if (!isDial) {
        for (let i = 0; i < out.length; i++) {
          mascot?.react(Math.round(amount));
        }
        progress = 1;
        omenText = reading ? "☾ " + omen(reading) : "";
        const chaos = amount / 99;
        const bigCurse = chaos > 0.82 || (reading?.intensityScale ?? 1) > 2.3;
        const allFailed = out.length > 0 && out.every((r) => r.error);
        setToast(allFailed ? "some files won't break. stubborn." : "cursed ✦");
        if (bigCurse) {
          flashEgg("✦ OVERLOAD ✦", 1600);
          celebrate();
        }
        soundDone(chaos);
        notePwaMoment();
        popMascot(chaos, bigCurse);

        if (
          mode === "drop" &&
          $options.autoHear &&
          out[0]?.kind === "image" &&
          !out[0].error
        ) {
          await tick();
          hearIt();
        }
      } else if (reading) {
        omenText = "☾ " + omen(reading);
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
      deckMode = "text";
      draftText = pasted;
      lastSourceText = pasted;
      const f = new File([pasted], "pasted.txt", { type: "text/plain" });
      handleFiles([f]);
    }
  }

  function kindBadge(kind) {
    if (kind === "image") return "IMG";
    if (kind === "text") return "TXT";
    if (kind === "audio") return "AUD";
    if (kind === "video") return "VID";
    return "BIN";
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

<GlitchTexture
  crtGlow={$options.crtGlow}
  chaos={chaosNorm}
  selfGlitch={$options.selfGlitch}
/>

<PageLayout>
  <div
    class="flex w-full flex-col items-center gap-4 md:gap-5 app-chaos-container"
    data-chaos-tier={chaosTier}
    style="--chaos: {chaosNorm.toFixed(3)}; --chaos-hot: {chaosHot.toFixed(3)};"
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
      style="--pop-scale: {popScale}; --chaos: {chaosNorm.toFixed(3)}"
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
          ? "Corruptor mascot — corrupting file"
          : "Corruptor mascot — choose a file to wreck"}
        on:activate={() => {
          if (onMascotPoke()) document.getElementById("file-input")?.click();
        }}
      />
    </div>

    <div class="title-glitch-wrap">
      <AnimatedTitle />
    </div>

    <!-- Unified Control Deck: Media / Text flip + Seed-Locked Chaos Dial -->
    <div
      class="control-deck"
      class:drag-over={dragOver}
      class:drop-busy={phase === "busy"}
      class:drop-done={phase === "done"}
    >
      <div class="deck-head">
        <div class="mode-flip" role="tablist" aria-label="Input mode">
          <button
            type="button"
            role="tab"
            class="mode-tab"
            class:on={deckMode === "media"}
            aria-selected={deckMode === "media"}
            on:click={() => setDeckMode("media")}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <rect
                x="3"
                y="4"
                width="18"
                height="16"
                rx="3"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              />
              <circle cx="8.5" cy="9.5" r="1.5" fill="currentColor" />
              <path
                d="M21 16l-5-5-4 4-2-2-7 7"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linejoin="round"
              />
            </svg>
            <span>Media</span>
          </button>
          <button
            type="button"
            role="tab"
            class="mode-tab"
            class:on={deckMode === "text"}
            aria-selected={deckMode === "text"}
            on:click={() => setDeckMode("text")}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path
                d="M4 6h16M4 12h12M4 18h9"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
              />
            </svg>
            <span>Text</span>
          </button>
        </div>
        <span class="quick-hint">⌘V pastes anywhere</span>
      </div>

      <input
        id="file-input"
        type="file"
        multiple
        class="sr-only"
        aria-label="Choose files to wreck"
        on:change={onPick}
      />

      {#if deckMode === "media"}
        <label
          for="file-input"
          class="drop-area"
          style="--progress: {Math.round(progress * 100)}%"
          on:dragover|preventDefault={() => (dragOver = true)}
          on:dragleave={() => (dragOver = false)}
          on:drop={onDrop}
        >
          <span class="corner tl" aria-hidden="true"></span>
          <span class="corner tr" aria-hidden="true"></span>
          <span class="corner bl" aria-hidden="true"></span>
          <span class="corner br" aria-hidden="true"></span>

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
              <span class="drop-text">
                {dragOver ? "release into the void" : "drop or paste anything"}
              </span>
              <span class="drop-formats" aria-label="Supported formats: images, audio, text, video">
                <span class="fmt-tag">IMAGES</span>
                <span class="fmt-dot" aria-hidden="true">·</span>
                <span class="fmt-tag">AUDIO</span>
                <span class="fmt-dot" aria-hidden="true">·</span>
                <span class="fmt-tag">TEXT</span>
                <span class="fmt-dot" aria-hidden="true">·</span>
                <span class="fmt-tag">VIDEO</span>
              </span>
              <span class="drop-cue">click to browse or drop straight on stage</span>
            {/if}
          </span>
        </label>
      {:else}
        <div class="text-pad">
          <textarea
            rows="4"
            bind:value={draftText}
            placeholder="Paste prose, lyrics, manifestos, or transmissions to cut up & haunt…"
            aria-label="Text to corrupt"
          ></textarea>
          <div class="text-pad-actions">
            <button
              type="button"
              class="sample-btn"
              on:click={loadAnotherSample}
            >
              load sample transmission
            </button>
            <button
              type="button"
              class="curse-text-btn"
              disabled={!draftText.trim() || phase === "busy"}
              on:click={curseDraftText}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <path
                  d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"
                  fill="currentColor"
                />
              </svg>
              <span>channel text</span>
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

        <div class="chaos-header">
          <label class="chaos-label" for="chaos">
            chaos — gentle wonk ↔
            <span class="chaos-max" class:hot={amount >= 85}
              >total annihilation</span
            >
          </label>
          <span class="chaos-readout" class:hot={amount >= 85}>{amount}%</span>
        </div>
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
          {#if omenText}
            <p class="omen">{omenText}</p>
          {:else if $options.chaosCurve !== "smooth"}
            <span class="curve-badge">{$options.chaosCurve} curve</span>
          {/if}
        </div>
      </div>
    </div>

    {#if error}
      <p class="error-box" role="alert" aria-live="polite">
        {error}
      </p>
    {/if}

    {#if hero}
      <!-- THE CURSED ONE — hero stage + unified action bar -->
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
              <span class="vision-caption">raw byte-vision · {hero.name}</span>
            </div>
          {:else}
            <p class="cursed-fail">
              cursed binary — too raw to preview. keep it and open somewhere
              brave.
            </p>
          {/if}
        </div>

        <div class="cursed-bar">
          <div class="cursed-id">
            <p class="truncate font-bold cursed-name">{hero.name}</p>
            <p class="cursed-meta">
              {#if hero.error}
                <span>wouldn't break</span>
              {:else}
                <span class="cursed-recipe">{hero.note || hero.kind}</span>
                <span> · {formatBytes(hero.outputSize)}</span>
              {/if}
            </p>
          </div>

          <div class="cursed-actions" role="group" aria-label="Output actions">
            {#if hero.kind === "image" && !hero.error}
              <button
                type="button"
                class="action-pill"
                on:click={makeGlitchLoop}
                disabled={looping}
                title="turn this cursed still into a looping animated glitch video"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <rect
                    x="3"
                    y="5"
                    width="18"
                    height="14"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  />
                  <path d="M10 9l5 3-5 3V9z" fill="currentColor" />
                </svg>
                <span>{looping ? "looping…" : "glitch-loop"}</span>
              </button>
              <button
                type="button"
                class="action-pill"
                on:click={hearIt}
                disabled={hearing}
                title="hear this image as sound — its spectrogram paints the picture"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path
                    d="M4 10v4h4l5 4V6L8 10H4zM17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
                <span>{hearing ? "sonifying…" : "hear it"}</span>
              </button>
            {/if}

            {#if hero.kind === "text" && !hero.error}
              <button
                type="button"
                class="action-pill"
                on:click={copyHeroText}
                title="copy cursed text to clipboard"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <rect
                    x="9"
                    y="9"
                    width="11"
                    height="11"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  />
                  <path
                    d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  />
                </svg>
                <span>{copiedText ? "copied" : "copy"}</span>
              </button>
              <button
                type="button"
                class="action-pill"
                on:click={makeZineCard}
                disabled={zining}
                title="press this cut-up onto a shareable punk zine / CRT card"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <rect
                    x="4"
                    y="3"
                    width="16"
                    height="18"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  />
                  <path
                    d="M8 8h8M8 12h8M8 16h5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                  />
                </svg>
                <span>{zining ? "pressing…" : "zine card"}</span>
              </button>
            {/if}

            {#if hero.kind === "binary" && visionBlobSafe(hero)}
              <button
                type="button"
                class="action-pill"
                on:click={() =>
                  downloadBlob(
                    hero.visionBlob,
                    hero.name.replace(/\.[^.]+$/, "") + ".bytevision.png",
                  )}
                title="save the raw byte-vision glitch bitmap"
              >
                <span>save vision</span>
              </button>
            {/if}

            <button
              type="button"
              class="action-pill action-recurse"
              on:click={reroll}
              disabled={!lastFiles || phase === "busy"}
              title="same file, fresh recipe"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <path
                  d="M21 12a9 9 0 1 1-2.64-6.36L21 8"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  d="M21 3v5h-5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span>re-curse</span>
            </button>

            <button
              type="button"
              class="dl"
              on:click={() => downloadBlob(hero.blob, hero.name)}
            >
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                <path
                  d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.3"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span>keep it</span>
            </button>
          </div>
        </div>

        {#if loopUrl}
          <div class="transmute-card">
            <div class="transmute-head">
              <span class="heard-label">animated glitch-loop (.webm)</span>
              {#if loopBlob}
                <button
                  type="button"
                  class="action-pill"
                  on:click={() =>
                    downloadBlob(
                      loopBlob,
                      hero.name.replace(/\.[^.]+$/, "") + ".loop.webm",
                    )}>save loop</button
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
                >pressed zine / terminal artifact (.png)</span
              >
              {#if zineBlob}
                <button
                  type="button"
                  class="action-pill"
                  on:click={() =>
                    downloadBlob(
                      zineBlob,
                      hero.name.replace(/\.[^.]+$/, "") + ".zine.png",
                    )}>save card</button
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
                >aphex spectrogram — play to watch sound paint the image</span
              >
              {#if heardBlob}
                <button
                  type="button"
                  class="action-pill"
                  on:click={() =>
                    downloadBlob(
                      heardBlob,
                      hero.name.replace(/\.[^.]+$/, "") + ".sonified.wav",
                    )}>save wav</button
                >
              {/if}
            </div>
            {#key heardUrl}
              <Spectrogram src={heardUrl} />
            {/key}
          </div>
        {/if}
      </div>
    {/if}

    {#if $history.length}
      <details class="history">
        <summary>
          <span class="history-title">
            <span class="history-caret" aria-hidden="true">▸</span>
            <span>Recent ({$history.length})</span>
            <span class="history-sub">click any row to restore</span>
          </span>
          <button
            type="button"
            class="clear"
            on:click|preventDefault|stopPropagation={clearHistory}>clear</button
          >
        </summary>
        <ul>
          {#each $history as h, idx (h.id || `${h.at}-${idx}`)}
            <li>
              <button
                type="button"
                class="h-row"
                class:active={Boolean(h.id && hero?.historyId === h.id)}
                class:legacy={!h.restorable}
                disabled={restoringId === h.id}
                on:click={() => restoreRecent(h)}
                title={h.restorable
                  ? `Restore ${h.name} (${h.note})`
                  : "Metadata from an earlier session"}
              >
                {#if h.thumb}
                  <img class="h-thumb" src={h.thumb} alt="" aria-hidden="true" />
                {:else}
                  <span class="h-kind">{kindBadge(h.kind)}</span>
                {/if}
                <span class="h-main">
                  <span class="h-name">{h.name}</span>
                  <span class="h-note">{h.note}</span>
                </span>
                <span class="h-action">
                  {#if h.id && hero?.historyId === h.id}
                    <span class="h-badge on-stage">on stage</span>
                  {:else if restoringId === h.id}
                    <span class="h-badge">loading…</span>
                  {:else if h.restorable}
                    <span class="h-badge restore-cue">↺ restore</span>
                  {:else}
                    <span class="h-badge archived">old</span>
                  {/if}
                </span>
              </button>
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

  .egg-bubble {
    position: absolute;
    top: -0.25rem;
    left: 50%;
    z-index: 3;
    transform: translateX(-50%);
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    background: var(--ds-bg-3, #14141c);
    border: 2px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.45);
    box-shadow:
      0 4px 16px rgba(0, 0, 0, 0.5),
      0 0 10px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.25);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.78rem;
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

  /* ── Unified Control Deck ── */
  .control-deck {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 1.05rem;
    border-radius: 20px;
    border: 2px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.28);
    background:
      repeating-linear-gradient(
        0deg,
        transparent,
        transparent 2px,
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.018) 2px,
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.018) 4px
      ),
      rgba(10, 12, 16, 0.68);
    backdrop-filter: blur(4px);
    box-shadow:
      calc(var(--chaos-hot, 0) * -2.5px) 0 0
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), calc(var(--chaos-hot, 0) * 0.45)),
      calc(var(--chaos-hot, 0) * 2.5px) 0 0
        rgba(var(--ds-accent-color-rgb, 255, 0, 255), calc(var(--chaos-hot, 0) * 0.45)),
      0 0 calc(16px + var(--chaos-hot, 0) * 24px)
        rgba(var(--ds-accent-color-rgb, 255, 0, 255), calc(0.05 + var(--chaos-hot, 0) * 0.16));
    transition:
      border-color 0.2s ease,
      box-shadow 0.2s ease,
      transform 0.12s ease;
  }

  .control-deck.drag-over {
    border-color: var(--ds-accent-color, #ff00ff);
    box-shadow:
      inset 0 0 28px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.14),
      0 0 24px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.3);
  }

  /* ── Media / Text Flip Header ── */
  .deck-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  .mode-flip {
    display: inline-flex;
    align-items: center;
    padding: 3px;
    border-radius: 999px;
    border: 1.5px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.26);
    background: rgba(0, 0, 0, 0.38);
    gap: 2px;
  }

  .mode-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.38rem;
    min-height: 34px;
    padding: 0 0.85rem;
    border-radius: 999px;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.76rem;
    font-weight: 800;
    letter-spacing: 0.03em;
    color: rgba(232, 232, 240, 0.68);
    background: transparent;
    border: 1px solid transparent;
    cursor: pointer;
    transition:
      background 0.16s ease,
      color 0.16s ease,
      border-color 0.16s ease,
      box-shadow 0.16s ease;
  }
  .mode-tab:hover {
    color: var(--ds-ink, #e8e8f0);
  }
  .mode-tab.on {
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.24);
    border-color: var(--ds-accent-color, #ff00ff);
    color: var(--ds-ink, #e8e8f0);
    box-shadow: 0 0 12px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.26);
  }

  .quick-hint {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.72rem;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.72);
  }

  /* ── Alive, Breathing Dropzone ── */
  .drop-area {
    position: relative;
    overflow: hidden;
    width: 100%;
    min-height: 124px;
    padding: 1.35rem 1.2rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    border-radius: 14px;
    border: 1.5px dashed rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.48);
    background:
      radial-gradient(
        ellipse at 50% 50%,
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.09) 0%,
        rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.05) 55%,
        rgba(0, 0, 0, 0.34) 100%
      );
    animation: drop-breathe 4.2s ease-in-out infinite;
    transition:
      border-color 0.18s ease,
      background 0.2s ease,
      transform 0.16s ease,
      box-shadow 0.2s ease;
  }

  @keyframes drop-breathe {
    0%,
    100% {
      border-color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.42);
      box-shadow:
        inset 0 0 18px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.06),
        0 0 0 rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0);
    }
    50% {
      border-color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.74);
      box-shadow:
        inset 0 0 28px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.13),
        0 0 18px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.12);
    }
  }

  .drop-area:hover {
    border-color: var(--ds-primary-color, #00ffff);
    box-shadow:
      inset 0 0 32px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.14),
      0 0 20px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.16);
    transform: translateY(-1px);
  }

  .control-deck.drag-over .drop-area {
    border-style: solid;
    border-color: var(--ds-accent-color, #ff00ff);
    background: radial-gradient(
      ellipse at 50% 50%,
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.2) 0%,
      rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.08) 70%,
      rgba(0, 0, 0, 0.25) 100%
    );
    transform: scale(1.01);
  }

  .control-deck.drop-busy .drop-area,
  .control-deck.drop-done .drop-area {
    border-style: solid;
    border-color: var(--ds-accent-color, #ff00ff);
  }

  /* CRT viewfinder corners */
  .corner {
    position: absolute;
    width: 11px;
    height: 11px;
    pointer-events: none;
    border-color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.7);
    transition:
      transform 0.18s ease,
      border-color 0.18s ease;
  }
  .corner.tl {
    top: 8px;
    left: 8px;
    border-top: 2px solid;
    border-left: 2px solid;
  }
  .corner.tr {
    top: 8px;
    right: 8px;
    border-top: 2px solid;
    border-right: 2px solid;
  }
  .corner.bl {
    bottom: 8px;
    left: 8px;
    border-bottom: 2px solid;
    border-left: 2px solid;
  }
  .corner.br {
    bottom: 8px;
    right: 8px;
    border-bottom: 2px solid;
    border-right: 2px solid;
  }
  .drop-area:hover .corner.tl,
  .control-deck.drag-over .corner.tl {
    transform: translate(-2px, -2px);
    border-color: var(--ds-accent-color, #ff00ff);
  }
  .drop-area:hover .corner.tr,
  .control-deck.drag-over .corner.tr {
    transform: translate(2px, -2px);
    border-color: var(--ds-accent-color, #ff00ff);
  }
  .drop-area:hover .corner.bl,
  .control-deck.drag-over .corner.bl {
    transform: translate(-2px, 2px);
    border-color: var(--ds-accent-color, #ff00ff);
  }
  .drop-area:hover .corner.br,
  .control-deck.drag-over .corner.br {
    transform: translate(2px, 2px);
    border-color: var(--ds-accent-color, #ff00ff);
  }

  .drop-fill {
    position: absolute;
    inset: 0;
    width: var(--progress, 0%);
    background: linear-gradient(
      90deg,
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.14),
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.26)
    );
    transition: width 0.3s ease;
    pointer-events: none;
  }

  .drop-fill.indeterminate {
    width: 100%;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.18) 50%,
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
    gap: 0.45rem;
    text-align: center;
    pointer-events: none;
  }

  .drop-text {
    font-size: 0.96rem;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    color: var(--ds-ink, #e8e8f0);
    text-shadow:
      calc(-1px - var(--chaos-hot, 0) * 1.5px) 0
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.65),
      calc(1px + var(--chaos-hot, 0) * 1.5px) 0
        rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.65);
  }

  .drop-formats {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.3rem;
  }

  .fmt-tag {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: var(--ds-primary-color, #00ffff);
    padding: 0.16rem 0.5rem;
    border-radius: 6px;
    border: 1px solid rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.42);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.13);
    box-shadow: 0 0 10px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.16);
    transition:
      border-color 0.18s ease,
      background 0.18s ease,
      color 0.18s ease;
  }
  .drop-area:hover .fmt-tag,
  .control-deck.drag-over .fmt-tag {
    border-color: var(--ds-primary-color, #00ffff);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.16);
    color: var(--ds-ink, #e8e8f0);
  }
  .fmt-dot {
    color: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.65);
    font-weight: 800;
  }

  .drop-cue {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.7rem;
    color: rgba(232, 232, 240, 0.56);
    letter-spacing: 0.03em;
  }

  /* ── Text Cut-Up Workbench Face ── */
  .text-pad {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    padding: 0.7rem;
    border-radius: 14px;
    border: 1.5px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3);
    background: rgba(4, 6, 10, 0.65);
    animation: deck-flip-in 0.2s ease-out;
  }

  @keyframes deck-flip-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .text-pad textarea {
    width: 100%;
    border-radius: 9px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.24);
    background: rgba(0, 0, 0, 0.48);
    color: var(--ds-ink, #e8e8f0);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.84rem;
    line-height: 1.5;
    padding: 0.6rem 0.75rem;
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
    padding: 0 0.8rem;
    border-radius: 999px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.32);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.07);
    cursor: pointer;
    transition:
      filter 0.15s ease,
      border-color 0.15s ease;
  }
  .sample-btn:hover {
    filter: brightness(1.22);
    border-color: var(--ds-primary-color, #00ffff);
  }

  .curse-text-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border-radius: 999px;
    background: var(--ds-accent-color, #ff00ff);
    color: var(--ds-accent-ink, #0a0a0a);
    font-size: 0.8rem;
    font-weight: 800;
    min-height: 38px;
    padding: 0 1rem;
    cursor: pointer;
    transition:
      filter 0.15s ease,
      transform 0.12s ease;
  }
  .curse-text-btn:hover:not(:disabled) {
    filter: brightness(1.15);
    transform: translateY(-1px);
  }
  .curse-text-btn:disabled {
    opacity: 0.4;
    cursor: default;
  }

  /* ── Channel Pills & Seed-Locked Chaos Dial ── */
  .channel-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
    padding-bottom: 0.2rem;
  }

  .channel-pill {
    border-radius: 999px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.26);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.05);
    color: rgba(232, 232, 240, 0.78);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.74rem;
    font-weight: 700;
    min-height: 36px;
    padding: 0 0.74rem;
    cursor: pointer;
    transition:
      border-color 0.14s ease,
      background 0.14s ease,
      color 0.14s ease,
      transform 0.12s ease;
  }
  .channel-pill:hover {
    border-color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.6);
    color: var(--ds-ink, #e8e8f0);
  }
  .channel-pill.on {
    border-color: var(--ds-accent-color, #ff00ff);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.22);
    color: var(--ds-ink, #e8e8f0);
    box-shadow: 0 0 12px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.26);
  }

  .chaos-controls {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .chaos-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .chaos-label {
    font-size: 0.76rem;
    letter-spacing: 0.02em;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.84);
    font-weight: 600;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
  }

  .chaos-max.hot {
    color: var(--ds-accent-color, #ff00ff);
    font-weight: 800;
    text-shadow: 0 0 10px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.6);
  }

  .chaos-readout {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.76rem;
    font-weight: 800;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.85);
    min-width: 2.5rem;
    text-align: right;
  }
  .chaos-readout.hot {
    color: var(--ds-accent-color, #ff00ff);
    text-shadow: 0 0 8px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.55);
  }

  .chaos-controls input[type="range"] {
    width: 100%;
    accent-color: var(--ds-accent-color, #ff00ff);
    cursor: pointer;
  }

  .chaos-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .chaos-meter {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 1.02rem;
    letter-spacing: 0.12em;
    line-height: 1;
    color: color-mix(
      in srgb,
      var(--ds-primary-color, #00ffff) calc(100% - var(--chaos, 0) * 100%),
      var(--ds-accent-color, #ff00ff)
    );
    text-shadow:
      calc(-1px - var(--chaos-hot, 0) * 1.5px) 0
        rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.55),
      calc(1px + var(--chaos-hot, 0) * 1.5px) 0
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.5),
      0 0 8px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3);
    user-select: none;
  }

  .omen,
  .curve-badge {
    margin: 0;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.74rem;
    letter-spacing: 0.02em;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.85);
  }

  /* ── THE CURSED ONE — hero stage & unified action bar ── */
  .cursed {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    border-radius: 20px;
    border: 2px solid rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.38);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.05);
    padding: 0.9rem;
    box-shadow:
      calc(var(--chaos-hot, 0) * -2px) 0 0
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), calc(var(--chaos-hot, 0) * 0.4)),
      calc(var(--chaos-hot, 0) * 2px) 0 0
        rgba(var(--ds-accent-color-rgb, 255, 0, 255), calc(var(--chaos-hot, 0) * 0.4)),
      0 0 30px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.1);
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
    max-height: 400px;
    overflow: auto;
    padding: 1.3rem 1.15rem;
    white-space: pre-wrap;
    word-break: break-word;
    line-height: 1.72;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.88rem;
    color: var(--ds-ink, #e8e8f0);
  }
  .cursed-text.box-art {
    line-height: 1.32;
    white-space: pre;
    overflow-x: auto;
    text-align: center;
    font-size: clamp(0.68rem, 1.8vw, 0.86rem);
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
    color: #a59eb8;
    font-size: 0.9rem;
  }

  .cursed-bar {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }
  @media (min-width: 640px) {
    .cursed-bar {
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
    }
  }
  .cursed-id {
    min-width: 0;
    flex: 1;
  }
  .cursed-name {
    color: var(--ds-ink, #e8e8f0);
    font-size: 0.9rem;
    margin: 0;
  }
  .cursed-meta {
    font-size: 0.78rem;
    color: #a59eb8;
    margin: 0.1rem 0 0;
  }
  .cursed-recipe {
    color: var(--ds-accent-color, #ff00ff);
    font-weight: 700;
  }

  .cursed-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .action-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.36rem;
    flex-shrink: 0;
    border-radius: 999px;
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.1);
    color: var(--ds-primary-color, #00ffff);
    border: 1.5px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.35);
    min-height: 40px;
    padding: 0 0.85rem;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.76rem;
    font-weight: 800;
    cursor: pointer;
    transition:
      transform 0.12s ease,
      filter 0.15s ease,
      border-color 0.15s ease,
      background 0.15s ease;
  }
  .action-pill:hover:not(:disabled) {
    filter: brightness(1.22);
    border-color: var(--ds-primary-color, #00ffff);
    transform: translateY(-1px);
  }
  .action-pill:active:not(:disabled) {
    transform: scale(0.95);
  }
  .action-pill:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .action-recurse {
    border-color: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.5);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.14);
    color: var(--ds-ink, #e8e8f0);
  }
  .action-recurse:hover:not(:disabled) {
    border-color: var(--ds-accent-color, #ff00ff);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.24);
  }

  .dl {
    display: inline-flex;
    align-items: center;
    gap: 0.38rem;
    flex-shrink: 0;
    border-radius: 999px;
    background: var(--ds-accent-color, #ff00ff);
    border: 1.5px solid var(--ds-accent-color, #ff00ff);
    min-height: 40px;
    padding: 0 1.05rem;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.8rem;
    font-weight: 800;
    color: var(--ds-accent-ink, #0a0a0a);
    cursor: pointer;
    box-shadow: 0 0 14px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.28);
    transition:
      filter 0.15s ease,
      transform 0.12s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .dl:hover {
    filter: brightness(1.14);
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
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--ds-primary-color, #00ffff);
    letter-spacing: 0.02em;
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

  /* ── Expandable Recent Drawer (Click-to-Restore) ── */
  .history {
    width: 100%;
    font-size: 0.85rem;
    border-radius: 16px;
    border: 1.5px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.18);
    background: rgba(10, 12, 16, 0.5);
    padding: 0.25rem 0.75rem;
  }
  .history summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    list-style: none;
    padding: 0.55rem 0.15rem;
    color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.84);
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
  .history-title {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.8rem;
  }
  .history-caret {
    display: inline-block;
    transition: transform 0.16s ease;
  }
  .history[open] .history-caret {
    transform: rotate(90deg);
  }
  .history-sub {
    font-size: 0.68rem;
    font-weight: 500;
    color: rgba(232, 232, 240, 0.48);
    display: none;
  }
  .history[open] .history-sub {
    display: inline;
  }
  .history .clear {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--ds-accent-color, #ff00ff);
    text-decoration: underline;
    cursor: pointer;
    transition: filter 0.15s ease;
  }
  .history .clear:hover {
    filter: brightness(1.25);
  }
  .history ul {
    display: flex;
    flex-direction: column;
    gap: 0.32rem;
    padding: 0.3rem 0 0.55rem;
    max-height: 320px;
    overflow-y: auto;
  }
  .history li {
    list-style: none;
  }

  .h-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.45rem 0.6rem;
    border-radius: 11px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.14);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.03);
    text-align: left;
    cursor: pointer;
    transition:
      border-color 0.14s ease,
      background 0.14s ease,
      transform 0.12s ease;
  }
  .h-row:hover:not(:disabled) {
    border-color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.52);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.09);
    transform: translateX(2px);
  }
  .h-row.active {
    border-color: var(--ds-accent-color, #ff00ff);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.12);
  }
  .h-row.legacy {
    opacity: 0.62;
  }

  .h-thumb {
    width: 34px;
    height: 34px;
    border-radius: 7px;
    object-fit: cover;
    flex-shrink: 0;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3);
    background: #060608;
  }
  .h-kind {
    width: 34px;
    height: 34px;
    border-radius: 7px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.64rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    color: var(--ds-primary-color, #00ffff);
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3);
    background: rgba(0, 0, 0, 0.45);
  }
  .h-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
    gap: 0.08rem;
  }
  .h-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 700;
    font-size: 0.8rem;
    color: var(--ds-ink, #e8e8f0);
  }
  .h-note {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.7rem;
    color: rgba(57, 255, 20, 0.86);
  }
  .h-action {
    flex-shrink: 0;
  }
  .h-badge {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.68rem;
    font-weight: 700;
    padding: 0.18rem 0.5rem;
    border-radius: 999px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.28);
    color: var(--ds-primary-color, #00ffff);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.07);
  }
  .h-badge.on-stage {
    border-color: var(--ds-accent-color, #ff00ff);
    color: var(--ds-ink, #e8e8f0);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.25);
  }
  .h-badge.archived {
    border-color: rgba(232, 232, 240, 0.2);
    color: rgba(232, 232, 240, 0.48);
    background: transparent;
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

  /* ── Self-Glitching UI (scales subtly with chaos slider, calm at low values) ── */
  .app-chaos-container {
    filter: hue-rotate(calc(var(--chaos-hot, 0) * 14deg))
      contrast(calc(1 + var(--chaos-hot, 0) * 0.1))
      saturate(calc(1 + var(--chaos-hot, 0) * 0.18));
    transition: filter 0.14s ease;
  }

  .title-glitch-wrap {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .app-chaos-container[data-chaos-tier="warm"] .title-glitch-wrap {
    filter: drop-shadow(calc(var(--chaos-hot, 0) * -2px) 0 0 rgba(0, 255, 255, 0.35))
      drop-shadow(calc(var(--chaos-hot, 0) * 2px) 0 0 rgba(255, 0, 255, 0.35));
  }

  .app-chaos-container[data-chaos-tier="wild"] {
    animation: ui-jitter-wild 4.8s steps(1) infinite;
  }
  .app-chaos-container[data-chaos-tier="wild"] .title-glitch-wrap {
    filter: drop-shadow(-2.5px 0 0 rgba(0, 255, 255, 0.55))
      drop-shadow(2.5px 0 0 rgba(255, 0, 255, 0.55));
  }

  .app-chaos-container[data-chaos-tier="annihilate"] {
    animation: ui-jitter-max 2.1s steps(1) infinite;
  }
  .app-chaos-container[data-chaos-tier="annihilate"] .title-glitch-wrap {
    filter: drop-shadow(-4px 0 0 rgba(0, 255, 255, 0.75))
      drop-shadow(4px 0 0 rgba(255, 0, 255, 0.75));
  }
  .app-chaos-container[data-chaos-tier="annihilate"] .control-deck {
    border-color: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.72);
  }

  @keyframes ui-jitter-wild {
    0%,
    93%,
    100% {
      transform: none;
    }
    95% {
      transform: translate(1.5px, -0.5px) skewX(0.25deg);
    }
    97% {
      transform: translate(-1.5px, 0.5px) skewX(-0.25deg);
    }
  }

  @keyframes ui-jitter-max {
    0%,
    84%,
    100% {
      transform: none;
    }
    86% {
      transform: translate(2.5px, -1px) skewX(0.45deg);
    }
    88% {
      transform: translate(-2.5px, 1px) skewX(-0.45deg);
    }
    90% {
      transform: translate(1px, 0) skewX(0.2deg);
    }
    92% {
      transform: none;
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
    .mascot-slot.drag-hover :global(.mascot-svg),
    .mascot-slot.glitchy :global(.mascot-svg),
    .mascot-slot.squeezing,
    .mascot-slot.popping,
    .drop-area,
    .drop-fill.indeterminate,
    .text-pad,
    .app-chaos-container {
      animation: none !important;
      transform: none !important;
    }
    .app-chaos-container {
      filter: none !important;
    }
    .title-glitch-wrap {
      filter: none !important;
    }
    .mascot-slot.drag-hover::after {
      animation: none;
      opacity: 0.5;
    }
    .drop-area:hover,
    .action-pill:hover,
    .dl:hover,
    .h-row:hover {
      transform: none;
    }
  }
</style>
