<script>
  import { createEventDispatcher } from "svelte";

  export let open = false;
  export let title = "";
  export let icon = ""; // emoji or short string

  const dispatch = createEventDispatcher();

  let closing = false;

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Close-out animation: hold a closing flag, then dispatch after the
  // exit anim finishes (instant when reduced-motion is requested).
  // Exported so a skin (e.g. IntroModal's CTA) can trigger the same
  // animated close instead of vanishing instantly.
  export function requestClose() {
    if (closing) return;
    if (prefersReducedMotion()) {
      dispatch("close");
      return;
    }
    closing = true;
    setTimeout(() => {
      closing = false;
      dispatch("close");
    }, 200);
  }

  function onKeydown(e) {
    if (e.key === "Escape") requestClose();
  }
</script>

<svelte:window on:keydown={open ? onKeydown : undefined} />

{#if open}
  <div
    class="overlay"
    class:closing
    role="presentation"
    on:click={requestClose}
  >
    <div
      class="box"
      class:closing
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabindex="-1"
      on:click|stopPropagation
      on:keydown|stopPropagation
    >
      <button class="x" on:click={requestClose} aria-label="Close">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M6 6l12 12M18 6L6 18"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
          />
        </svg>
      </button>

      {#if title}
        <header class="head">
          {#if icon}<span class="ico" aria-hidden="true">{icon}</span>{/if}
          <h2>{title}</h2>
        </header>
      {/if}

      <div class="body">
        <slot />
      </div>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    /* warm-dark backdrop ~45% + blur */
    background: rgba(20, 14, 10, 0.45);
    backdrop-filter: blur(3px);
    -webkit-backdrop-filter: blur(3px);
    animation: fade 0.18s ease-out;
  }
  .overlay.closing {
    animation: fadeOut 0.2s ease-in forwards;
  }
  .box {
    width: 100%;
    /* skeleton frame: compact centered card */
    max-width: min(92vw, 30rem);
    max-height: 85vh;
    overflow-y: auto;
    position: relative;
    border-radius: 24px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 147, 51, 234), 0.22);
    background: var(--ds-bg-2, #0e0e12);
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    padding: clamp(1.25rem, 2.6vw, 1.6rem) clamp(1.1rem, 2.4vw, 1.5rem)
      clamp(1.1rem, 2.4vw, 1.35rem);
    animation: fadeUp 0.32s cubic-bezier(0.19, 1, 0.22, 1);
  }
  .box.closing {
    animation: popOut 0.2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
  }
  .x {
    position: absolute;
    top: 1rem;
    right: 1rem;
    /* 44x44px circular touch target */
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #9a93b5;
    border-radius: 999px;
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.06);
    transition: color 0.15s ease, background 0.15s ease, transform 0.15s ease;
  }
  .x:hover {
    color: var(--ds-ink, #e8e8f0);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.14);
    transform: scale(1.08);
  }
  .x:active {
    transform: scale(0.94);
  }
  .x:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--ds-bg-2, #0e0e12),
      0 0 0 4px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.7);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-bottom: 1rem;
  }
  .ico {
    font-size: 1.5rem;
  }
  .head h2 {
    font-size: 1.3rem;
    font-weight: 900;
    letter-spacing: -0.01em;
    color: var(--ds-ink, #e8e8f0);
  }
  .body {
    color: var(--ds-ink, #e8e8f0);
    font-size: 0.95rem;
    line-height: 1.55;
  }

  /* Mobile bottom-sheet below 640px: full-width docked, rounded-top */
  @media (max-width: 639px) {
    .overlay {
      align-items: flex-end;
      padding: 0;
    }
    .box {
      max-width: 100%;
      max-height: 90vh;
      border-radius: 24px 24px 0 0;
      border-bottom: none;
      padding-bottom: calc(
        clamp(1.1rem, 2.4vw, 1.35rem) + env(safe-area-inset-bottom, 0px)
      );
      animation: sheetUp 0.34s cubic-bezier(0.19, 1, 0.22, 1);
    }
    .box.closing {
      animation: sheetDown 0.2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
    }
  }

  @keyframes fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes fadeOut {
    from { opacity: 1; }
    to { opacity: 0; }
  }
  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes popOut {
    from { opacity: 1; transform: scale(1); }
    to { opacity: 0; transform: scale(0.96); }
  }
  @keyframes sheetUp {
    from { opacity: 0; transform: translateY(100%); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes sheetDown {
    from { opacity: 1; transform: translateY(0); }
    to { opacity: 0; transform: translateY(100%); }
  }

  @media (prefers-reduced-motion: reduce) {
    .overlay,
    .box,
    .overlay.closing,
    .box.closing {
      animation: none;
    }
    .x {
      transition: none;
    }
    .x:hover,
    .x:active {
      transform: none;
    }
  }
</style>
