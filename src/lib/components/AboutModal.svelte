<script>
  import Modal from "./Modal.svelte";
  import { Mascot } from "./mascot";
  import { theme } from "$lib";
  import ghostCyan from "$lib/assets/ghost-cyan.svg?url";
  import ghostMagenta from "$lib/assets/ghost-magenta.svg?url";
  export let open = false;
</script>

<Modal {open} title="The corrupt-anything thing" icon="💀" on:close>
  <div class="space-y-3">
    <div class="mb-1 flex justify-center">
      <div class="mascot-wrapper">
        <img class="echo echo-c" src={ghostCyan} alt="" aria-hidden="true" />
        <img class="echo echo-m" src={ghostMagenta} alt="" aria-hidden="true" />
        <Mascot
          character="ghost"
          eyes="twitchy"
          externalTheme={$theme}
          width="72px"
          height="72px"
          interactive={false}
        />
      </div>
    </div>

    <p class="lede">
      Corruptor takes whatever drops in and channels it through the glitch — what
      comes back is gloriously wrong. No sign-up, no upload — the whole ritual
      runs right in the browser.
    </p>

    <h3>What it channels:</h3>
    <ul class="list">
      <li><span>⬩</span> Photos → datamoshed, smeared, cursed</li>
      <li><span>⬩</span> A pile of files → one corrupted bundle</li>
      <li><span>⬩</span> Audio → bitcrushed and haunted</li>
      <li><span>⬩</span> Docs &amp; text → scrambled and possessed</li>
    </ul>

    <p class="quote">"Drag it in. It comes out wrong."</p>

    <p class="privacy">
      <svg class="lock-ico" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <rect x="4" y="11" width="16" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
      <span>Files never leave the device. Nothing is uploaded, logged, or kept.</span>
    </p>

    <div class="links">
      <a href="https://ko-fi.com/madebypablo" target="_blank" rel="noopener noreferrer">☕ Coffee jar</a>
      <a href="https://github.com/pibulus" target="_blank" rel="noopener noreferrer">GitHub</a>
    </div>

    <div class="foot">
      <span>Melbourne, Australia</span>
      <span>Pablo</span>
    </div>
  </div>
</Modal>

<style>
  .space-y-3 > * + * { margin-top: 0.75rem; }
  .mascot-wrapper {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 76px;
    height: 76px;
    animation: portalPulse 3s ease-in-out infinite alternate;
    filter: drop-shadow(-2px 0 0 rgba(0, 255, 255, 0.45))
      drop-shadow(2px 0 0 rgba(255, 0, 255, 0.45))
      drop-shadow(0 0 10px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.35));
  }
  .mascot-wrapper :global(.mascot-container) {
    position: relative;
    z-index: 1;
  }
  .echo {
    position: absolute;
    inset: 4px;
    width: calc(100% - 8px);
    height: calc(100% - 8px);
    object-fit: contain;
    pointer-events: none;
    mix-blend-mode: screen;
    opacity: 0.4;
    z-index: 0;
  }
  .echo-c {
    transform: translateX(-3px);
  }
  .echo-m {
    transform: translateX(3px);
  }
  .lede {
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.07);
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.22);
    padding: 0.85rem;
    border-radius: 12px;
  }
  h3 {
    font-weight: 800;
    font-size: 0.9rem;
    color: var(--ds-ink, #e8e8f0);
  }
  .list { display: flex; flex-direction: column; gap: 0.35rem; }
  .list li { display: flex; gap: 0.5rem; }
  .list span { color: var(--ds-accent-color, #ff00ff); }
  .quote {
    border-left: 3px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.45);
    padding-left: 0.9rem;
    font-style: italic;
    color: rgba(232, 232, 240, 0.72);
  }
  .privacy {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.84rem;
    color: rgba(232, 232, 240, 0.72);
  }
  .lock-ico {
    flex-shrink: 0;
    color: var(--ds-primary-color, #00ffff);
  }
  .links { display: flex; gap: 0.75rem; font-size: 0.8rem; flex-wrap: wrap; }
  .links a {
    color: var(--ds-accent-color, #c026d3);
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 0.25rem;
  }
  .links a:hover { text-decoration: underline; }
  .foot {
    display: flex;
    justify-content: space-between;
    font-size: 0.75rem;
    color: #9b9199;
    padding-top: 0.3rem;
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
  }
</style>
