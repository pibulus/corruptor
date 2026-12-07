<script>
  // Full-screen cursed texture: VHS scanlines (drifting) + film grain (jittering)
  // + soft vignette + high-chaos CRT tracking tear. Driven by Options `crtGlow`
  // and the live chaos dial (while respecting prefers-reduced-motion).
  export let crtGlow = "subtle"; // "off" | "subtle" | "heavy"
  export let chaos = 0; // 0..1
  export let selfGlitch = true;

  $: hot = selfGlitch ? Math.max(0, (chaos - 0.35) / 0.65) : 0;
  $: showTear = selfGlitch && crtGlow !== "off" && chaos >= 0.68;
</script>

<div
  class="glitch-texture"
  class:crt-off={crtGlow === "off"}
  class:crt-heavy={crtGlow === "heavy"}
  style="--gt-hot: {hot.toFixed(3)};"
  aria-hidden="true"
>
  {#if crtGlow !== "off"}
    <div class="scanlines"></div>
    <div class="grain"></div>
  {/if}
  {#if showTear}
    <div class="tracking-bar"></div>
  {/if}
  <div class="vignette"></div>
</div>

<style>
  .glitch-texture {
    position: fixed;
    inset: 0;
    z-index: 50;
    pointer-events: none;
    overflow: hidden;
    contain: strict;
    --scan-alpha: 0.04;
    --grain-alpha: 0.04;
    --vig-alpha: 0.44;
  }
  .glitch-texture.crt-off {
    --vig-alpha: 0.28;
  }
  .glitch-texture.crt-heavy {
    --scan-alpha: 0.085;
    --grain-alpha: 0.08;
    --vig-alpha: 0.58;
  }

  .glitch-texture > div {
    position: absolute;
    inset: -10px;
  }

  /* VHS scanlines — thin horizontal lines that slowly drift downward */
  .scanlines {
    background: repeating-linear-gradient(
      0deg,
      transparent,
      transparent 3px,
      rgba(255, 255, 255, calc(var(--scan-alpha) + var(--gt-hot, 0) * 0.045)) 3px,
      rgba(255, 255, 255, calc(var(--scan-alpha) + var(--gt-hot, 0) * 0.045)) 6px
    );
    will-change: transform;
    animation: gt-scan 8s linear infinite;
  }
  @keyframes gt-scan {
    0% {
      transform: translate3d(0, 0, 0);
    }
    100% {
      transform: translate3d(0, 6px, 0);
    }
  }

  /* Film grain — pre-painted SVG turbulence tile shifted on GPU */
  .grain {
    opacity: calc(var(--grain-alpha) + var(--gt-hot, 0) * 0.055);
    mix-blend-mode: screen;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E");
    will-change: transform;
    animation: gt-noise 0.25s steps(8) infinite;
  }
  @keyframes gt-noise {
    0%,
    100% {
      transform: translate3d(0, 0, 0);
    }
    20% {
      transform: translate3d(-1%, 1%, 0);
    }
    40% {
      transform: translate3d(1%, -1%, 0);
    }
    60% {
      transform: translate3d(-1%, -1%, 0);
    }
    80% {
      transform: translate3d(1%, 1%, 0);
    }
  }

  /* Subtle CRT horizontal tracking sweep at high chaos */
  .tracking-bar {
    inset: 0 !important;
    height: 3px;
    top: 0;
    left: 0;
    right: 0;
    opacity: calc(var(--gt-hot, 0) * 0.45);
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.7) 25%,
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.85) 60%,
      transparent 100%
    );
    box-shadow: 0 0 12px rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.45);
    will-change: transform, opacity;
    animation: gt-tear 4.6s linear infinite;
  }
  @keyframes gt-tear {
    0% {
      transform: translate3d(0, -10vh, 0);
      opacity: 0;
    }
    8% {
      opacity: calc(var(--gt-hot, 0) * 0.42);
    }
    50% {
      transform: translate3d(0, 52vh, 0);
      opacity: calc(var(--gt-hot, 0) * 0.25);
    }
    86% {
      transform: translate3d(0, 108vh, 0);
      opacity: 0;
    }
    100% {
      transform: translate3d(0, 108vh, 0);
      opacity: 0;
    }
  }

  /* Soft vignette to pull focus to center and deepen the void */
  .vignette {
    background: radial-gradient(
      circle at center,
      transparent 44%,
      rgba(0, 0, 0, calc(var(--vig-alpha) + var(--gt-hot, 0) * 0.14)) 100%
    );
  }

  @media (prefers-reduced-motion: reduce) {
    .scanlines,
    .grain,
    .tracking-bar {
      animation: none;
      will-change: auto;
    }
    .grain,
    .tracking-bar {
      display: none;
    }
  }
</style>
