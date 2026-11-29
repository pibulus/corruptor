<!--
  Branded dark-glitch error page — stays native to Corruptor's #0a0a0a CRT
  palette instead of flattening into cream, with clean landmarks, skip link,
  WCAG AA/AAA contrast, and distinct 404 vs 500+ Sovereign copy.
-->
<script>
  import { page } from "$app/stores";
  import { goto } from "$app/navigation";

  $: status = $page.status || 500;
  $: isNotFound = status === 404;
  $: heading = isNotFound ? "It came out wrong" : "Something got mangled";
  $: blurb = isNotFound
    ? "This page went through the glitch and never came back. Happens to the best of them. Nothing dragged in is lost — it never left the browser."
    : "A hiccup in the pipeline rather than an artistic choice. Fresh reload ready.";

  function reloadPage() {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  }
</script>

<svelte:head>
  <title>{status} · {heading} | Corruptor</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<a class="skip-link" href="#main-content">Skip to content</a>

<main id="main-content" class="ck-error-wrap">
  <section class="ck-error-card" aria-labelledby="error-heading">
    <div class="ck-error-glyph" aria-hidden="true">▓▒░</div>
    <div class="ck-error-code">ERR // {status}</div>
    <h1 id="error-heading">{heading}</h1>
    <p>{blurb}</p>
    <div class="ck-error-actions">
      <button type="button" class="ck-error-btn" on:click={() => goto("/")}>
        Take me back
      </button>
      {#if !isNotFound}
        <button type="button" class="ck-retry-btn" on:click={reloadPage}>
          Reload
        </button>
      {/if}
    </div>
  </section>
</main>

<style>
  .skip-link {
    position: fixed;
    top: 0.75rem;
    left: 0.75rem;
    z-index: 100;
    padding: 0.6rem 1rem;
    border-radius: 10px;
    border: 2px solid var(--ds-primary-color, #00ffff);
    background: var(--ds-bg-2, #0e0e12);
    color: var(--ds-ink, #e8e8f0);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.85rem;
    font-weight: 700;
    text-decoration: none;
    transform: translateY(-200%);
    transition: transform 0.14s ease;
  }

  .skip-link:focus {
    transform: translateY(0);
    outline: 2px solid #ffb000;
    outline-offset: 2px;
  }

  .ck-error-wrap {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5rem;
    background: var(--ds-bg, #0a0a0a);
    background-image:
      radial-gradient(
        circle at 20% 20%,
        rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.08),
        transparent 52%
      ),
      radial-gradient(
        circle at 80% 80%,
        rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.08),
        transparent 52%
      );
    color: var(--ds-ink, #e8e8f0);
  }

  .ck-error-card {
    width: 100%;
    max-width: 30rem;
    text-align: center;
    border: 3px solid var(--ds-primary-color, #00ffff);
    border-radius: 20px;
    padding: 2.25rem 1.75rem;
    background: var(--ds-bg-3, #14141c);
    box-shadow:
      6px 6px 0 0 var(--ds-accent-color, #ff00ff),
      0 0 36px rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.14);
  }

  .ck-error-glyph {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 2.5rem;
    letter-spacing: 0.18em;
    margin-bottom: 0.5rem;
    color: var(--ds-primary-color, #00ffff);
    text-shadow:
      -2px 0 rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.65),
      2px 0 rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.65);
  }

  .ck-error-code {
    display: inline-block;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.8rem;
    font-weight: 800;
    letter-spacing: 0.12em;
    color: var(--ds-primary-color, #00ffff);
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.12);
    border: 1px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.4);
    border-radius: 999px;
    padding: 0.2rem 0.75rem;
    margin-bottom: 0.85rem;
  }

  h1 {
    font-size: clamp(1.55rem, 4vw, 1.9rem);
    font-weight: 900;
    letter-spacing: -0.02em;
    color: var(--ds-ink, #e8e8f0);
    margin: 0 0 0.65rem;
    text-wrap: balance;
  }

  p {
    font-size: 0.96rem;
    line-height: 1.55;
    color: #c4c4d4;
    margin: 0 auto 1.5rem;
    max-width: 36ch;
    text-wrap: pretty;
  }

  .ck-error-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.75rem;
  }

  .ck-error-btn {
    font: inherit;
    font-weight: 900;
    min-height: 44px;
    padding: 0.65rem 1.5rem;
    border-radius: 999px;
    border: 3px solid #0a0a0a;
    background: #ffb000;
    color: #0a0a0a;
    cursor: pointer;
    box-shadow: 4px 4px 0 0 var(--ds-primary-color, #00ffff);
    transition:
      transform 0.16s cubic-bezier(0.34, 1.56, 0.64, 1),
      box-shadow 0.16s ease;
  }

  .ck-error-btn:hover {
    transform: translate(-1px, -1px);
    box-shadow: 5px 5px 0 0 var(--ds-primary-color, #00ffff);
  }

  .ck-error-btn:active {
    transform: translate(2px, 2px);
    box-shadow: 2px 2px 0 0 var(--ds-primary-color, #00ffff);
  }

  .ck-retry-btn {
    font: inherit;
    font-weight: 800;
    min-height: 44px;
    padding: 0.65rem 1.35rem;
    border-radius: 999px;
    border: 2px solid rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.7);
    background: transparent;
    color: var(--ds-ink, #e8e8f0);
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      transform 0.15s ease;
  }

  .ck-retry-btn:hover {
    background: rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.14);
  }

  .ck-error-btn:focus-visible,
  .ck-retry-btn:focus-visible {
    outline: 3px solid var(--ds-primary-color, #00ffff);
    outline-offset: 3px;
  }

  @media (prefers-reduced-motion: reduce) {
    .skip-link,
    .ck-error-btn,
    .ck-retry-btn {
      transition: none;
    }
  }
</style>
