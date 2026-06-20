<script>
  // Full-screen cursed texture: VHS scanlines (drifting) + film grain (jittering)
  // + a soft vignette. Fixed, behind everything, pointer-events: none. Recipes
  // lifted from hexbloop.app. Purely decorative — hidden for reduced-motion.
</script>

<div class="glitch-texture" aria-hidden="true">
  <div class="scanlines"></div>
  <div class="grain"></div>
  <div class="vignette"></div>
</div>

<style>
  .glitch-texture {
    position: fixed;
    inset: 0;
    /* above the page's opaque gradient bg + content, but click-through. The
       scanlines/grain reading over the whole UI IS the VHS look. */
    z-index: 50;
    pointer-events: none;
    overflow: hidden;
    /* Isolate the overlay into its own stacking/compositing context so the
       scanline + grain repaints never dirty the page layer beneath. */
    contain: strict;
  }
  .glitch-texture > div {
    position: absolute;
    inset: -10px; /* bleed past edges so the drift/jitter never shows a seam */
  }

  /* VHS scanlines — thin horizontal lines that slowly drift downward.
     translate3d promotes to its own compositor layer → zero-repaint scroll. */
  .scanlines {
    background: repeating-linear-gradient(
      0deg,
      transparent,
      transparent 3px,
      rgba(255, 255, 255, 0.04) 3px,
      rgba(255, 255, 255, 0.04) 6px
    );
    will-change: transform;
    animation: gt-scan 8s linear infinite;
  }
  @keyframes gt-scan {
    0%   { transform: translate3d(0, 0, 0); }
    100% { transform: translate3d(0, 6px, 0); }
  }

  /* Film grain — SVG turbulence tile, jittered for a living-noise feel.
     The tile is pre-painted; we only shift it via transform (compositor-only),
     so there is NO per-frame SVG feTurbulence recalc or repaint cost.
     will-change: transform keeps it on its own GPU layer. */
  .grain {
    opacity: 0.04;
    mix-blend-mode: screen;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E");
    will-change: transform;
    animation: gt-noise 0.25s steps(8) infinite;
  }
  @keyframes gt-noise {
    0%, 100% { transform: translate3d(0, 0, 0); }
    20%       { transform: translate3d(-1%, 1%, 0); }
    40%       { transform: translate3d(1%, -1%, 0); }
    60%       { transform: translate3d(-1%, -1%, 0); }
    80%       { transform: translate3d(1%, 1%, 0); }
  }

  /* Soft vignette to pull focus to center and deepen the void */
  .vignette {
    background: radial-gradient(
      circle at center,
      transparent 45%,
      rgba(0, 0, 0, 0.45) 100%
    );
  }

  @media (prefers-reduced-motion: reduce) {
    .scanlines,
    .grain {
      animation: none;
      will-change: auto;
    }
    .grain {
      display: none;
    }
  }
</style>
