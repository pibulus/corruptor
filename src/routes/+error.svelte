<!--
  Branded error page — every sibling app has one and Corruptor was falling
  through to SvelteKit's bare "404 / Not Found", the only cold framework error
  left in the fleet. For an app whose whole premise is "it comes out wrong", a
  missing page is the easiest joke in the world to land.
-->
<script>
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';

  $: status = $page.status;
  $: isNotFound = status === 404;
  $: heading = isNotFound ? 'It came out wrong' : 'Something got mangled';
  $: blurb = isNotFound
    ? "This page went through the glitch and never came back. Happens to the best of them. Nothing you dragged in is lost — it never left your browser."
    : 'A hiccup on our end rather than an artistic choice. Give it another go.';
</script>

<svelte:head>
  <title>{isNotFound ? 'It came out wrong' : 'Something got mangled'} | Corruptor</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="ck-error-wrap">
  <div class="ck-error-card" role="alert">
    <div class="ck-error-glyph" aria-hidden="true">▓▒░</div>
    <h1>{heading}</h1>
    <p>{blurb}</p>
    <button type="button" class="ck-error-btn" on:click={() => goto('/')}>
      Take me back
    </button>
  </div>
</div>

<style>
  .ck-error-wrap {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5rem;
    /* Warm near-white, never #fff — house law. */
    background: #fffef7;
    color: #1e1714;
  }

  .ck-error-card {
    max-width: 30rem;
    text-align: center;
    border: 3px solid #1e1714;
    border-radius: 20px;
    padding: 2.25rem 1.75rem;
    background: #fbf1e4;
    box-shadow: 8px 8px 0 0 #1e1714;
  }

  .ck-error-glyph {
    font-family: ui-monospace, Menlo, monospace;
    font-size: 2.5rem;
    letter-spacing: 0.15em;
    margin-bottom: 0.75rem;
    opacity: 0.75;
  }

  h1 {
    font-size: 1.6rem;
    font-weight: 900;
    letter-spacing: -0.02em;
    margin: 0 0 0.6rem;
  }

  p {
    font-size: 0.98rem;
    line-height: 1.5;
    opacity: 0.78;
    margin: 0 0 1.5rem;
  }

  .ck-error-btn {
    font: inherit;
    font-weight: 800;
    min-height: 44px;
    padding: 0.6rem 1.4rem;
    border-radius: 999px;
    border: 3px solid #1e1714;
    background: #ffb000;
    color: #1e1714;
    cursor: pointer;
    box-shadow: 4px 4px 0 0 #1e1714;
    transition: transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .ck-error-btn:active {
    transform: translate(2px, 2px);
    box-shadow: 2px 2px 0 0 #1e1714;
  }

  @media (prefers-reduced-motion: reduce) {
    .ck-error-btn {
      transition: none;
    }
  }
</style>
