<script>
  import { onMount } from "svelte";

  let hexagons = [];

  onMount(() => {
    hexagons = Array.from({ length: 8 }, (_, i) => {
      const x = Math.random() * window.innerWidth;
      const y = Math.random() * window.innerHeight;
      const delay = Math.random() * 5;
      const duration = 15 + Math.random() * 10;
      const size = 30 + Math.random() * 50; // varied sizes 30px to 80px
      const opacity = 0.05 + Math.random() * 0.08; // subtle opacity (5% to 13%)
      
      return {
        id: i,
        style: `left: ${x}px; top: ${y}px; animation-delay: ${delay}s; animation-duration: ${duration}s; width: ${size}px; height: ${size}px; opacity: ${opacity};`
      };
    });
  });
</script>

<div class="floating-hexagons-container" aria-hidden="true">
  {#each hexagons as hex (hex.id)}
    <div class="hexagon-float" style={hex.style}>
      <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <polygon
          points="50,5 90,25 90,75 50,95 10,75 10,25"
          fill="none"
          stroke="url(#hexFloatGradient)"
          stroke-width="1.5"
        />
        <defs>
          <linearGradient id="hexFloatGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--ds-primary-color, #00ffff)" />
            <stop offset="50%" stop-color="var(--ds-accent-color, #ff00ff)" />
            <stop offset="100%" stop-color="rgba(255, 110, 0, 0.8)" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  {/each}
</div>

<style>
  .floating-hexagons-container {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 1;
    overflow: hidden;
  }

  .hexagon-float {
    position: absolute;
    pointer-events: none;
    will-change: transform;
    animation: float-drift 20s ease-in-out infinite;
  }

  @keyframes float-drift {
    0%, 100% {
      transform: translateY(0) translateX(0) rotate(0deg);
    }
    25% {
      transform: translateY(-100px) translateX(50px) rotate(90deg);
    }
    50% {
      transform: translateY(-50px) translateX(-30px) rotate(180deg);
    }
    75% {
      transform: translateY(-80px) translateX(20px) rotate(270deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hexagon-float {
      animation: none;
      display: none;
    }
  }
</style>
