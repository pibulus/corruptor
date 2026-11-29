<script>
  import Modal from "./Modal.svelte";
  import { Mascot } from "./mascot";
  import { theme } from "$lib";
  export let open = false;
</script>

<Modal {open} title="The corrupt-anything thing" icon="🧠" on:close>
  <div class="space-y-3">
    <div class="mb-1 flex justify-center">
      <div class="mascot-wrapper">
        <Mascot
          character="brain"
          externalTheme={$theme}
          width="64px"
          height="64px"
          interactive={false}
        />
      </div>
    </div>

    <p class="lede">
      Corruptor takes the thing you drop and channels it through the glitch — what
      comes back is gloriously wrong. No settings, no sign-up, no upload — the whole
      ritual happens right here in your browser.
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
      🔒 Your files never leave your device. Nothing is uploaded, logged, or kept.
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
    display: inline-block;
    animation: portalPulse 3s ease-in-out infinite alternate;
    filter: drop-shadow(0 0 8px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.3));
  }
  .lede {
    background: rgba(var(--ds-primary-color-rgb, 147, 51, 234), 0.08);
    border: 1px solid rgba(var(--ds-primary-color-rgb, 147, 51, 234), 0.18);
    padding: 0.85rem;
    border-radius: 12px;
  }
  h3 {
    font-weight: 800;
    font-size: 0.9rem;
    color: var(--ds-ink, #1f2937);
  }
  .list { display: flex; flex-direction: column; gap: 0.35rem; }
  .list li { display: flex; gap: 0.5rem; }
  .list span { color: var(--ds-accent-color, #c026d3); }
  .quote {
    border-left: 3px solid rgba(var(--ds-primary-color-rgb, 147, 51, 234), 0.4);
    padding-left: 0.9rem;
    font-style: italic;
    color: #6b6671;
  }
  .privacy { font-size: 0.85rem; color: #6b6671; }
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
