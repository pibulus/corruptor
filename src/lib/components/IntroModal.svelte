<script>
  import { createEventDispatcher } from "svelte";
  import Modal from "./Modal.svelte";
  import { Mascot } from "./mascot";
  import { theme } from "$lib";

  export let open = false;

  const dispatch = createEventDispatcher();

  let modal;

  // Mark seen, then play the modal's close-out animation before unmount
  // (falls back to instant dispatch if the ref isn't ready).
  function proceed() {
    if (modal && typeof modal.requestClose === "function") {
      modal.requestClose();
    } else {
      dispatch("seen");
    }
  }
</script>

<Modal bind:this={modal} {open} title="Corruptor" icon="🧠" on:close={() => dispatch("seen")}>
  <div class="space-y-4">
    <div class="mb-2 flex justify-center">
      <div class="mascot-wrapper">
        <Mascot
          character="ghost"
          externalTheme={$theme}
          width="72px"
          height="72px"
          interactive={false}
        />
      </div>
    </div>

    <h2 class="intro-headline">
      Drag it in.<br />It comes out wrong.
    </h2>

    <div class="space-y-3 pt-1">
      <p class="feature">
        <span aria-hidden="true">🔒</span> <strong>Local-first privacy</strong> — Files never leave your device. The entropic pipeline runs 100% in your browser. No sign-ups, no logging.
      </p>

      <p class="feature">
        <span aria-hidden="true">⚡</span> <strong>Total Annihilation</strong> — Set off organic feedback loops, ordered Bayer dithering, or blocky sorting using the chaos dial.
      </p>

      <p class="feature">
        <span aria-hidden="true">✨</span> <strong>Format Agnostic</strong> — Feed it images, audio, text documents, or binary chunks. Let the glitch do the work.
      </p>
    </div>

    <p class="quip">
      It's fast, it's fun, it's gloriously cursed.
    </p>

    <div>
      <button
        type="button"
        class="cta-btn"
        on:click={proceed}
      >
        bless the mess
      </button>
    </div>
  </div>
</Modal>

<style>
  .space-y-4 > * + * { margin-top: 1rem; }
  .space-y-3 > * + * { margin-top: 0.75rem; }
  
  .mascot-wrapper {
    display: inline-block;
    animation: portalPulse 3s ease-in-out infinite alternate;
    filter: drop-shadow(0 0 8px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3));
  }

  .intro-headline {
    text-align: center;
    font-size: 1.5rem;
    font-weight: 900;
    line-height: 1.25;
    letter-spacing: -0.015em;
    color: var(--ds-ink, #e8e8f0);
  }

  .feature {
    font-size: 0.9rem;
    line-height: 1.5;
    color: #b5adc0;
  }
  
  .feature strong {
    color: var(--ds-ink, #e8e8f0);
  }

  .quip {
    text-align: center;
    font-size: 0.95rem;
    font-weight: 800;
    color: var(--ds-primary-color, #00ffff);
    padding: 0.25rem 0;
  }

  .cta-btn {
    width: 100%;
    border-radius: 999px;
    background: linear-gradient(
      90deg,
      var(--ds-accent-color, #ff00ff),
      var(--ds-primary-color, #00ffff)
    );
    color: #0a0a0a;
    font-weight: 900;
    font-size: 0.95rem;
    padding: 0.75rem 1rem;
    box-shadow: 0 4px 15px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.2);
    transition: transform 0.15s ease, filter 0.15s ease, box-shadow 0.15s ease;
  }

  .cta-btn:hover {
    transform: translateY(-1px);
    box-shadow: 0 6px 20px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.35);
    filter: brightness(1.08);
  }
  
  .cta-btn:active {
    transform: translateY(1px);
  }

  @keyframes portalPulse {
    0% {
      transform: scale(0.96);
      filter: drop-shadow(0 0 6px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.2));
    }
    100% {
      transform: scale(1.04);
      filter: drop-shadow(0 0 14px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.45));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mascot-wrapper {
      animation: none;
    }
    .cta-btn {
      transition: none;
    }
    .cta-btn:hover {
      transform: none;
    }
  }
</style>
