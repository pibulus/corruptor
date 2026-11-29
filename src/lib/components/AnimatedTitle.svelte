<script>
  import { AppSuffix } from "$lib/components/ui";

  export let title = "Corruptor";
  export let subtitle =
    "Drag anything in. It comes out wrong. No settings, no mercy.";
  export let showAppSuffix = true;

  $: titleCharacters = Array.from(title);

  function getLetterDelay(index) {
    return `${0.05 + index * 0.05}s`;
  }
</script>

<div class="title-container relative">
  <!-- Extended breathing glow that goes way beyond text width (hexbloop style) -->
  <span
    class="absolute opacity-30 blur-2xl title-glow-bg -z-10"
    style="left: -120px; right: -120px; top: -10px; bottom: -10px; pointer-events: none;"
  ></span>
  <h1
    class="staggered-text title-ink mb-1 cursor-default select-none text-center text-[clamp(3rem,9vmin_+_1.1rem,8rem)] font-black tracking-normal [font-feature-settings:'kern'_1] [font-kerning:normal] [font-variation-settings:'wght'_900,'opsz'_32] [letter-spacing:0] relative group transition-all duration-300 hover:scale-[1.02] chromatic-title electric-flicker text-glitch-hover"
    data-text={title}
    aria-label={title}
  >
    <span class="title-main-word">
      {#each titleCharacters as character, index}
        <span
          class="stagger-letter"
          style={`--letter-delay:${getLetterDelay(index)}`}
          aria-hidden="true">{character === " " ? "\u00A0" : character}</span
        >
      {/each}
    </span>

    {#if showAppSuffix}
      <span
        class="app-suffix-container stagger-letter relative"
        style={`--letter-delay:${getLetterDelay(titleCharacters.length)}`}
        aria-hidden="true"
      >
        <span class="suffix-wrapper">
          <AppSuffix
            color="inherit"
            size="35%"
            offsetX="-0.6em"
            offsetY="8px"
            position="bottom-right"
            customClass="title-suffix"
          />
        </span>
      </span>
    {/if}
  </h1>
</div>

<p
  class="slide-in-subtitle mx-auto mb-6 mt-3 max-w-prose cursor-default select-none text-center text-sm font-medium leading-relaxed tracking-normal sm:mb-7 sm:mt-6 sm:text-lg md:text-xl lg:text-2xl"
>
  {subtitle}
</p>

<style>
  .staggered-text {
    opacity: 1;
    font-feature-settings: "kern" 1;
    font-kerning: normal;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  .title-ink {
    color: var(--ds-ink, #1f2937);
  }

  .stagger-letter {
    display: inline-block;
    opacity: 0;
    transform: translateY(15px) translateZ(0);
    animation: staggerFadeIn 0.6s cubic-bezier(0.19, 1, 0.22, 1) forwards;
    animation-delay: var(--letter-delay, 0s);
    will-change: transform, opacity;
    backface-visibility: hidden;
  }

  @keyframes staggerFadeIn {
    0% {
      opacity: 0;
      transform: translateY(15px) translateZ(0);
    }
    100% {
      opacity: 1;
      transform: translateY(0) translateZ(0);
    }
  }

  .slide-in-subtitle {
    color: var(--footer-text-color, #b4b4c4);
    opacity: 0;
    transform: translateY(10px);
    animation: slideIn 0.8s cubic-bezier(0.19, 1, 0.22, 1) forwards;
    animation-delay: 0.6s;
    will-change: transform, opacity;
    backface-visibility: hidden;
    max-inline-size: 40ch;
    text-wrap: balance;
    line-height: 1.4;
  }

  @keyframes slideIn {
    0% {
      opacity: 0;
      transform: translateY(10px);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .title-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
  }

  .title-main-word {
    display: inline-block;
    position: relative;
  }

  .app-suffix-container {
    display: inline-block;
    width: 0;
    height: 0;
    overflow: visible;
  }

  .suffix-wrapper {
    position: absolute;
    display: inline-block;
    bottom: 0;
    right: 0.25em;
    z-index: 1;
  }

  :global(.title-suffix) {
    letter-spacing: 0;
    font-variation-settings: inherit;
  }

  /* Breathing backdrop glow (Hexbloop style) */
  .title-glow-bg {
    background: linear-gradient(
      to right,
      rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.22),
      rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.22),
      rgba(255, 110, 0, 0.15)
    );
    animation: breathingGlow 3.5s ease-in-out infinite alternate;
    will-change: transform, opacity;
  }

  @keyframes breathingGlow {
    0% {
      opacity: 0.25;
      transform: scale(0.95);
    }
    100% {
      opacity: 0.6;
      transform: scale(1.05);
    }
  }

  /* Chromatic Aberration for Title (Hexbloop style, using CSS vars - subtled down) */
  .chromatic-title {
    position: relative;
    display: inline-block;
    animation: titleGlitchPulse 12s infinite;
    overflow: visible;
  }

  .chromatic-title::before,
  .chromatic-title::after {
    content: attr(data-text);
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 100%;
    z-index: -1;
    overflow: visible;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0; /* initial opacity, fades in after stagger finishes */
  }

  .chromatic-title::before {
    left: -1px;
    text-shadow:
      0.5px 0 var(--ds-accent-color, #ff00ff),
      1px 0 rgba(var(--ds-accent-color-rgb, 255, 0, 255), 0.2);
    animation:
      aberration-1 1.5s steps(4) infinite,
      fadeInAberration 0.6s ease-out 0.6s forwards;
    mix-blend-mode: screen;
    color: var(--ds-accent-color, #ff00ff);
    transform: translateZ(0);
    will-change: transform, clip-path;
  }

  .chromatic-title::after {
    left: 1px;
    text-shadow:
      -1px 0 var(--ds-primary-color, #00ffff),
      -1.5px 0 rgba(var(--ds-primary-color-rgb, 0, 255, 255), 0.2);
    animation:
      aberration-2 1.5s steps(4) infinite,
      fadeInAberration 0.6s ease-out 0.6s forwards;
    mix-blend-mode: screen;
    color: var(--ds-primary-color, #00ffff);
    transform: translateZ(0);
    will-change: transform, clip-path;
  }

  @keyframes fadeInAberration {
    to {
      opacity: 0.55;
    }
  }

  /* Glitch on hover */
  .chromatic-title:hover {
    animation: textGlitchHover 0.18s infinite;
  }

  .chromatic-title:hover::before,
  .chromatic-title:hover::after {
    animation-duration: 0.12s;
    opacity: 0.75;
  }

  .electric-flicker {
    animation: flickerEffect 8s infinite;
  }

  /* Aberration keyframes from Hexbloop (subtled down) */
  @keyframes aberration-1 {
    0%,
    100% {
      transform: translateX(-0.75px) translateY(0);
      clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%);
    }
    25% {
      transform: translateX(-0.25px) translateY(-0.25px);
      clip-path: polygon(0 0, 100% 0, 100% 45%, 0 50%);
    }
    50% {
      transform: translateX(0.5px) translateY(0.25px);
      clip-path: polygon(0 20%, 100% 15%, 100% 85%, 0 80%);
    }
    75% {
      transform: translateX(-0.5px) translateY(0.25px);
      clip-path: polygon(0 40%, 100% 42%, 100% 100%, 0 100%);
    }
  }

  @keyframes aberration-2 {
    0%,
    100% {
      transform: translateX(0.75px) translateY(0);
      clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%);
    }
    25% {
      transform: translateX(0.5px) translateY(0.25px);
      clip-path: polygon(0 55%, 100% 50%, 100% 100%, 0 100%);
    }
    50% {
      transform: translateX(-0.25px) translateY(-0.25px);
      clip-path: polygon(70% 0, 100% 0, 100% 100%, 65% 100%);
    }
    75% {
      transform: translateX(0.75px) translateY(-0.25px);
      clip-path: polygon(0 0, 100% 0, 100% 58%, 0 60%);
    }
  }

  @keyframes flickerEffect {
    0%,
    100% {
      opacity: 1;
    }
    92% {
      opacity: 1;
    }
    93% {
      opacity: 0.8;
      filter: brightness(1.1) contrast(1.05);
    }
    94% {
      opacity: 1;
    }
    95% {
      opacity: 0.9;
      filter: brightness(0.97);
    }
    96% {
      opacity: 1;
      filter: brightness(1.03);
    }
  }

  @keyframes titleGlitchPulse {
    0%,
    100% {
      transform: scale(1);
    }
    93% {
      transform: scale(1.003) skewX(0.5deg);
    }
    94% {
      transform: scale(0.997) skewX(-0.5deg);
    }
    95% {
      transform: scale(1);
    }
  }

  @keyframes textGlitchHover {
    0%,
    100% {
      text-shadow:
        0.5px 0 var(--ds-accent-color),
        -0.5px 0 var(--ds-primary-color),
        0 0 3px rgba(255, 255, 255, 0.3);
      transform: skew(0deg);
    }
    10% {
      text-shadow:
        -1px 0 var(--ds-accent-color),
        1px 0 var(--ds-primary-color),
        0 0 5px rgba(var(--ds-accent-color-rgb), 0.3);
      transform: skew(-0.5deg) translateX(-0.5px);
    }
    20% {
      text-shadow:
        0.75px 0.25px var(--ds-accent-color),
        -0.75px -0.25px var(--ds-primary-color),
        0 0 6px rgba(var(--ds-primary-color-rgb), 0.3);
      transform: skew(0.25deg);
    }
    30% {
      text-shadow:
        -0.75px -0.25px var(--ds-accent-color),
        0.75px 0.25px var(--ds-primary-color),
        0 0 4px rgba(255, 255, 255, 0.4);
      transform: skew(0deg) translateX(0.5px);
    }
    40% {
      text-shadow:
        1.25px 0 var(--ds-accent-color),
        -1.25px 0 var(--ds-primary-color),
        0 0 8px rgba(255, 255, 0, 0.3);
      transform: skew(-0.25deg) scale(1.005);
    }
    55% {
      text-shadow:
        -0.5px 0.5px var(--ds-accent-color),
        0.5px -0.5px var(--ds-primary-color),
        0 0 5px rgba(0, 255, 0, 0.3);
      transform: skew(0.5deg) translateY(-0.25px);
    }
  }

  /* Compact desktop viewports (≤820px tall): smaller wordmark + tighter
     subtitle so mascot + title + drop zone share one screen. */
  @media (min-width: 768px) and (max-height: 820px) {
    h1.staggered-text {
      font-size: 4rem;
      line-height: 1.05;
    }
    .slide-in-subtitle {
      margin-bottom: 0.875rem;
    }
  }

  /* Squat laptops: smaller still, subtitle tucked right in. */
  @media (min-width: 768px) and (max-height: 740px) {
    h1.staggered-text {
      font-size: 3.25rem;
    }
    .slide-in-subtitle {
      margin-top: 0.5rem;
      margin-bottom: 0.75rem;
    }
  }

  @media (max-width: 640px) {
    /* NOTE: no h1 font-size override here — the family fluid clamp
       (3rem, 9vmin + 1.1rem, 8rem) owns the title at every width */
    .suffix-wrapper {
      transform: scale(0.98);
    }
    .slide-in-subtitle {
      max-inline-size: 28ch;
      font-size: 1rem;
      line-height: 1.6;
    }
  }

  @media (max-width: 480px) {
    .suffix-wrapper {
      transform: scale(0.95);
      right: 0.05em;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .stagger-letter,
    .slide-in-subtitle {
      opacity: 1;
      transform: none;
      animation: none;
      will-change: auto;
    }
    .chromatic-title::before,
    .chromatic-title::after {
      display: none;
    }
    .title-glow-bg {
      display: none;
    }
  }
</style>
