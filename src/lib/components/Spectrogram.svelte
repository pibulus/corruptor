<script>
  // See-sounds: scrolling spectrogram of an audio source. Pass `src` (a URL).
  // Web Audio AnalyserNode → FFT magnitudes → draw a column per frame, scroll
  // left. Toxic cyan→magenta heatmap. Pure decoration; tears down cleanly.
  import { onMount, onDestroy } from "svelte";

  export let src = "";

  let canvas;
  let audioEl;
  let ctx2d;
  let audioCtx;
  let analyser;
  let raf = 0;
  let started = false;
  let playing = false; // tracks audio play/pause to gate rAF

  const W = 320;
  const H = 120;

  // map a 0..1 magnitude to the toxic cyan→magenta→white ramp
  function color(v) {
    if (v < 0.02) return "rgba(8,8,12,1)";
    const r = Math.round(255 * Math.min(1, v * 1.6));
    const g = Math.round(255 * Math.min(1, (1 - v) * 1.4));
    const b = Math.round(255 * Math.min(1, 0.5 + v));
    return `rgb(${r},${g},${b})`;
  }

  function startAnalysis() {
    if (started || !audioEl) return;
    started = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    const sourceNode = audioCtx.createMediaElementSource(audioEl);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    sourceNode.connect(analyser);
    analyser.connect(audioCtx.destination);
    const bins = analyser.frequencyBinCount;
    const data = new Uint8Array(bins);

    const draw = () => {
      // Stop burning CPU when audio is paused/ended — resume on next play event
      if (!playing) { raf = 0; return; }
      raf = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(data);
      // scroll the existing image 1px left
      const prev = ctx2d.getImageData(1, 0, W - 1, H);
      ctx2d.putImageData(prev, 0, 0);
      // draw newest column at the right edge (low freq bottom)
      for (let y = 0; y < H; y++) {
        const bin = Math.floor((y / H) * bins);
        const v = data[bins - 1 - bin] / 255;
        ctx2d.fillStyle = color(v);
        ctx2d.fillRect(W - 1, y, 1, 1);
      }
    };
    draw();
  }

  function onAudioPause() {
    playing = false;
    // raf loop self-exits next frame; cancelAnimationFrame for immediate stop
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function onAudioPlay() {
    playing = true;
    if (started && raf === 0) {
      // re-enter the loop without re-creating the AudioContext
      const bins = analyser.frequencyBinCount;
      const data = new Uint8Array(bins);
      const draw = () => {
        if (!playing) { raf = 0; return; }
        raf = requestAnimationFrame(draw);
        analyser.getByteFrequencyData(data);
        const prev = ctx2d.getImageData(1, 0, W - 1, H);
        ctx2d.putImageData(prev, 0, 0);
        for (let y = 0; y < H; y++) {
          const bin = Math.floor((y / H) * bins);
          const v = data[bins - 1 - bin] / 255;
          ctx2d.fillStyle = color(v);
          ctx2d.fillRect(W - 1, y, 1, 1);
        }
      };
      draw();
    } else {
      startAnalysis();
    }
  }

  onMount(() => {
    ctx2d = canvas.getContext("2d");
    ctx2d.fillStyle = "rgba(8,8,12,1)";
    ctx2d.fillRect(0, 0, W, H);
  });

  onDestroy(() => {
    cancelAnimationFrame(raf);
    audioCtx?.close?.();
  });
</script>

<div class="spectro">
  <canvas bind:this={canvas} width={W} height={H}></canvas>
  <!-- svelte-ignore a11y-media-has-caption -->
  <audio
    bind:this={audioEl}
    {src}
    controls
    crossorigin="anonymous"
    on:play={onAudioPlay}
    on:pause={onAudioPause}
    on:ended={onAudioPause}
  ></audio>
  <span class="spectro-hint">▶ play to watch the sound get wrecked</span>
</div>

<style>
  .spectro {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: center;
    width: 100%;
  }
  canvas {
    width: 100%;
    max-width: 480px;
    height: auto;
    image-rendering: pixelated;
    border-radius: 8px;
    border: 1px solid rgba(0, 255, 255, 0.2);
    background: #08080c;
    /* Own compositor layer — prevents canvas repaints from dirtying page tiles */
    will-change: contents;
  }
  audio {
    width: min(100%, 360px);
  }
  .spectro-hint {
    font-size: 0.72rem;
    color: rgba(0, 255, 255, 0.6);
    letter-spacing: 0.02em;
  }
</style>
