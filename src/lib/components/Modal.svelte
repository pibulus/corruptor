<script>
  import { createEventDispatcher } from "svelte";

  export let open = false;
  export let title = "";
  export let icon = ""; // emoji or short string

  const dispatch = createEventDispatcher();
  const close = () => dispatch("close");

  function onKeydown(e) {
    if (e.key === "Escape") close();
  }
</script>

<svelte:window on:keydown={open ? onKeydown : undefined} />

{#if open}
  <div class="overlay" role="presentation" on:click={close}>
    <div
      class="box"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabindex="-1"
      on:click|stopPropagation
      on:keydown|stopPropagation
    >
      <button class="x" on:click={close} aria-label="Close">×</button>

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
    background: rgba(20, 14, 10, 0.42);
    backdrop-filter: blur(3px);
    animation: fade 0.18s ease-out;
  }
  .box {
    width: 100%;
    max-width: 380px;
    max-height: 85vh;
    overflow-y: auto;
    position: relative;
    border-radius: 24px;
    border: 1px solid rgba(var(--ds-primary-color-rgb, 147, 51, 234), 0.22);
    background: var(--ds-bg-2, #0e0e12);
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    padding: 1.6rem 1.5rem 1.35rem;
    animation: fadeUp 0.32s cubic-bezier(0.19, 1, 0.22, 1);
  }
  .x {
    position: absolute;
    top: 0.5rem;
    right: 0.75rem;
    /* 44x44px minimum touch target */
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.5rem;
    line-height: 1;
    color: #9a93b5;
    border-radius: 8px;
    transition: color 0.15s ease, background 0.15s ease;
  }
  .x:hover {
    color: var(--ds-ink, #e8e8f0);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.1);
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

  @keyframes fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @media (prefers-reduced-motion: reduce) {
    .overlay, .box { animation: none; }
  }
</style>
