<script>
  import Modal from "./Modal.svelte";
  import { theme, applyTheme } from "$lib";
  import { THEME_LIST } from "$lib/constants.js";
  import { muted, toggleMuted } from "$lib/services/soundService.js";
  import { history, clearHistory } from "$lib/services/historyService.js";
  import {
    options,
    setOption,
    toggleOption,
    resetOptions,
    CHAOS_CURVES,
    CRT_GLOW_LEVELS,
    DEFAULT_OPTIONS,
  } from "$lib/services/optionsService.js";
  import { Mascot } from "./mascot";

  export let open = false;

  $: activeCurve =
    CHAOS_CURVES.find((c) => c.id === $options.chaosCurve) || CHAOS_CURVES[0];

  $: hasCustomOptions =
    $options.chaosCurve !== DEFAULT_OPTIONS.chaosCurve ||
    $options.crtGlow !== DEFAULT_OPTIONS.crtGlow ||
    $options.selfGlitch !== DEFAULT_OPTIONS.selfGlitch ||
    $options.preserveResolution !== DEFAULT_OPTIONS.preserveResolution ||
    $options.autoHear !== DEFAULT_OPTIONS.autoHear;
</script>

<Modal {open} title="Options" icon="🎛️" on:close>
  <div class="rows">
    <!-- Vibe (theme picker with Corruptor's glitch skull) -->
    <div class="row col">
      <span class="label">Vibe</span>
      <div class="vibes" role="group" aria-label="Theme">
        {#each THEME_LIST as t}
          <button
            type="button"
            class="vibe"
            class:on={$theme === t.id}
            title={t.label}
            aria-label="{t.label} vibe"
            aria-pressed={$theme === t.id}
            on:click={() => applyTheme(t.id)}
          >
            <span class="vibe-art">
              <Mascot
                character="ghost"
                externalTheme={t.id}
                width="38px"
                height="38px"
                interactive={false}
              />
            </span>
            <span class="vibe-name">{t.label}</span>
            {#if $theme === t.id}
              <span class="vibe-check" aria-hidden="true">✓</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>

    <!-- Chaos intensity curve -->
    <div class="row col">
      <div class="label-line">
        <span class="label">Intensity curve</span>
        <span class="hint">{activeCurve.hint}</span>
      </div>
      <div class="seg" role="group" aria-label="Chaos intensity curve">
        {#each CHAOS_CURVES as c}
          <button
            type="button"
            class="seg-btn"
            class:on={$options.chaosCurve === c.id}
            aria-pressed={$options.chaosCurve === c.id}
            on:click={() => setOption("chaosCurve", c.id)}
          >
            {c.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- CRT scanlines & phosphor glow -->
    <div class="row col">
      <div class="label-line">
        <span class="label">CRT scanlines</span>
        <span class="hint">shell texture &amp; grain</span>
      </div>
      <div class="seg" role="group" aria-label="CRT scanline intensity">
        {#each CRT_GLOW_LEVELS as lvl}
          <button
            type="button"
            class="seg-btn"
            class:on={$options.crtGlow === lvl.id}
            aria-pressed={$options.crtGlow === lvl.id}
            on:click={() => setOption("crtGlow", lvl.id)}
          >
            {lvl.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Fine-tuning toggles -->
    <div class="toggle-group">
      <div class="row">
        <div class="toggle-copy">
          <span class="label">Sounds</span>
          <span class="sub">synthesized clicks &amp; curse chimes</span>
        </div>
        <button
          type="button"
          class="switch"
          class:on={!$muted}
          role="switch"
          aria-checked={!$muted}
          aria-label="Toggle sounds"
          on:click={toggleMuted}
        >
          <span class="knob"></span>
        </button>
      </div>

      <div class="row">
        <div class="toggle-copy">
          <span class="label">Self-glitch UI</span>
          <span class="sub">chrome fractures at high chaos</span>
        </div>
        <button
          type="button"
          class="switch"
          class:on={$options.selfGlitch}
          role="switch"
          aria-checked={$options.selfGlitch}
          aria-label="Toggle self-glitching UI"
          on:click={() => toggleOption("selfGlitch")}
        >
          <span class="knob"></span>
        </button>
      </div>

      <div class="row">
        <div class="toggle-copy">
          <span class="label">Preserve resolution</span>
          <span class="sub">poster-grade output up to 3000px</span>
        </div>
        <button
          type="button"
          class="switch"
          class:on={$options.preserveResolution}
          role="switch"
          aria-checked={$options.preserveResolution}
          aria-label="Toggle preserve high resolution"
          on:click={() => toggleOption("preserveResolution")}
        >
          <span class="knob"></span>
        </button>
      </div>

      <div class="row">
        <div class="toggle-copy">
          <span class="label">Auto-hear images</span>
          <span class="sub">sonify dropped photos into spectrogram wav</span>
        </div>
        <button
          type="button"
          class="switch"
          class:on={$options.autoHear}
          role="switch"
          aria-checked={$options.autoHear}
          aria-label="Toggle automatic image sonification"
          on:click={() => toggleOption("autoHear")}
        >
          <span class="knob"></span>
        </button>
      </div>
    </div>

    <!-- History + reset -->
    <div class="foot-row">
      <div class="hist-left">
        <span class="label">Recent <em>({$history.length})</em></span>
        <button
          type="button"
          class="link"
          on:click={clearHistory}
          disabled={!$history.length}
        >
          clear
        </button>
      </div>
      {#if hasCustomOptions}
        <button type="button" class="reset-btn" on:click={resetOptions}>
          reset knobs
        </button>
      {/if}
    </div>
  </div>
</Modal>

<style>
  .rows {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .row.col {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.45rem;
  }
  .label-line {
    width: 100%;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .label {
    font-weight: 700;
    font-size: 0.88rem;
    color: var(--ds-ink, #e8e8f0);
  }
  .label em {
    font-style: normal;
    color: rgba(232, 232, 240, 0.55);
    font-weight: 500;
  }
  .hint,
  .sub {
    font-size: 0.72rem;
    color: rgba(232, 232, 240, 0.58);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
  }
  .toggle-group {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding: 0.75rem 0.85rem;
    border-radius: 14px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.16);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.03);
  }
  .toggle-copy {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
  }

  .vibes {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.5rem;
    width: 100%;
  }
  .vibe {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    padding: 0.5rem 0.25rem 0.4rem;
    border-radius: 14px;
    border: 2px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.18);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.05);
    cursor: pointer;
    transition:
      transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1),
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }
  .vibe:hover {
    transform: translateY(-2px);
    border-color: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.45);
  }
  .vibe.on {
    border-color: var(--ds-primary-color, #00ffff);
    box-shadow: 0 0 0 2px
      rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.28);
  }
  .vibe-art {
    transition: transform 0.2s ease;
    line-height: 0;
  }
  .vibe:hover .vibe-art {
    transform: scale(1.08);
  }
  .vibe-name {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--ds-ink, #e8e8f0);
  }
  .vibe-check {
    position: absolute;
    top: -6px;
    right: -6px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 999px;
    background: var(--ds-primary-color, #00ffff);
    color: var(--ds-bg, #0a0a0a);
    font-size: 0.65rem;
    font-weight: 900;
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.28);
  }

  /* 3-way CRT segmented controls */
  .seg {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.35rem;
    width: 100%;
    padding: 0.25rem;
    border-radius: 12px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.2);
    background: rgba(0, 0, 0, 0.32);
  }
  .seg-btn {
    min-height: 36px;
    border-radius: 9px;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.76rem;
    font-weight: 700;
    color: rgba(232, 232, 240, 0.72);
    background: transparent;
    border: 1px solid transparent;
    cursor: pointer;
    transition:
      background 0.14s ease,
      color 0.14s ease,
      border-color 0.14s ease;
  }
  .seg-btn:hover {
    color: var(--ds-ink, #e8e8f0);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.08);
  }
  .seg-btn.on {
    color: var(--ds-ink, #e8e8f0);
    background: rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.24);
    border-color: var(--ds-accent-color, #ff00ff);
    box-shadow: 0 0 10px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.22);
  }

  .switch {
    flex-shrink: 0;
    width: 46px;
    height: 26px;
    border-radius: 999px;
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.12);
    position: relative;
    transition:
      background 0.18s ease,
      border-color 0.18s ease;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.28);
    cursor: pointer;
  }
  .switch.on {
    background: var(--ds-primary-color, #00ffff);
    border-color: var(--ds-primary-color, #00ffff);
  }
  .knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 20px;
    height: 20px;
    border-radius: 999px;
    background: var(--ds-ink, #e8e8f0);
    transition: transform 0.18s ease;
  }
  .switch.on .knob {
    transform: translateX(20px);
    background: var(--ds-bg, #0a0a0a);
  }

  .foot-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 0.25rem;
    border-top: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.12);
  }
  .hist-left {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .link,
  .reset-btn {
    font-size: 0.8rem;
    font-weight: 700;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    color: var(--ds-accent-color, #ff00ff);
    text-decoration: underline;
    cursor: pointer;
  }
  .reset-btn {
    color: var(--ds-primary-color, #00ffff);
  }
  .link:disabled {
    color: rgba(232, 232, 240, 0.35);
    text-decoration: none;
    cursor: default;
  }

  @media (prefers-reduced-motion: reduce) {
    .vibe,
    .vibe-art,
    .seg-btn,
    .switch,
    .knob {
      transition: none;
    }
    .vibe:hover,
    .vibe:hover .vibe-art {
      transform: none;
    }
  }
</style>
