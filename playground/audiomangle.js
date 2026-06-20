// ===================================================================
// audiomangle.js — Web Audio API corruption effects
// ===================================================================
// Eight audio corruption modes that bend, crush, and haunt anything
// you drop. All work on decoded Float32 samples via Web Audio API.
// Outputs WAV so the cursed result plays anywhere.
// ===================================================================

// ── WAV encoder (Float32[] per channel → WAV blob) ────────────────
function encodeWAV(channels, sampleRate) {
  const numChannels = channels.length;
  const numSamples = channels[0].length;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const headerSize = 44;
  const buf = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buf);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');

  // fmt chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);                     // chunk size
  view.setUint16(20, 1, true);                      // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Interleave and write samples as Int16
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let c = 0; c < numChannels; c++) {
      let s = channels[c][i];
      s = Math.max(-1, Math.min(1, s));             // clamp
      s = s < 0 ? s * 0x8000 : s * 0x7FFF;          // Float32 → Int16
      view.setInt16(offset, s | 0, true);
      offset += 2;
    }
  }

  return new Blob([buf], { type: 'audio/wav' });
}

function writeString(view, offset, str) {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}

// ===================================================================
// EFFECTS — each mutates Float32Array in-place
// ===================================================================

// ── Bitcrush: quantize to fewer bits ──────────────────────────────
function bitcrush(samples, intensity, rng) {
  const bits = Math.max(2, Math.round(16 - intensity * 30));
  const levels = Math.pow(2, bits - 1);
  const step = 1 / levels;
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.round(samples[i] / step) * step;
  }
}

// ── Downsample: sample-and-hold at reduced rate ───────────────────
function downsample(samples, intensity, rng) {
  const hold = Math.max(1, Math.round(intensity * 80));
  for (let i = hold; i < samples.length; i += hold) {
    const val = samples[i];
    for (let j = 1; j < hold && i + j < samples.length; j++) {
      samples[i + j] = val;
    }
  }
}

// ── Stutter: grain-based chop, repeat, and skip ───────────────────
function stutter(samples, sampleRate, intensity, rng) {
  const grainMs = 5 + (1 - intensity) * 200;              // 5–200ms grains
  const grainLen = Math.max(1, Math.round(sampleRate * grainMs / 1000));
  const repeatProb = intensity * 0.6;                      // how often to stutter
  const maxRepeats = 1 + Math.floor(intensity * 8);        // repeats per stutter

  const output = new Float32Array(samples.length);
  let outPos = 0;

  for (let pos = 0; pos < samples.length && outPos < samples.length; ) {
    const grainEnd = Math.min(pos + grainLen, samples.length);
    const grain = samples.subarray(pos, grainEnd);

    if (rng() < repeatProb) {
      // Repeat this grain N times (stutter)
      const repeats = 1 + Math.floor(rng() * maxRepeats);
      for (let r = 0; r < repeats && outPos < samples.length; r++) {
        const copyLen = Math.min(grain.length, samples.length - outPos);
        output.set(grain.subarray(0, copyLen), outPos);
        outPos += copyLen;
      }
    } else if (rng() < intensity * 0.3) {
      // Skip this grain entirely (glitch drop-out)
      // (don't copy anything)
    } else {
      // Normal: copy grain once
      const copyLen = Math.min(grain.length, samples.length - outPos);
      output.set(grain.subarray(0, copyLen), outPos);
      outPos += copyLen;
    }
    pos = grainEnd;
  }

  // Fill remaining with silence if output is shorter
  if (outPos < samples.length) {
    output.fill(0, outPos);
  }
  samples.set(output.subarray(0, samples.length));
}

// ── Reverse: flip random chunks backward ──────────────────────────
function reverse(samples, sampleRate, intensity, rng) {
  const chunkMs = 20 + (1 - intensity) * 500;             // 20–500ms chunks
  const chunkLen = Math.max(4, Math.round(sampleRate * chunkMs / 1000));
  const prob = intensity * 0.8;

  for (let pos = 0; pos < samples.length; pos += chunkLen) {
    if (rng() < prob) {
      const end = Math.min(pos + chunkLen, samples.length);
      const sub = samples.subarray(pos, end);
      // Reverse in-place
      for (let i = 0; i < sub.length / 2; i++) {
        const tmp = sub[i];
        sub[i] = sub[sub.length - 1 - i];
        sub[sub.length - 1 - i] = tmp;
      }
    }
  }
}

// ── Ringmod: multiply by carrier sine → robot/alien ───────────────
function ringmod(samples, sampleRate, intensity, rng) {
  // Carrier frequency sweeps with intensity
  const baseFreq = 30 + intensity * 2000;                  // 30–2030 Hz
  const wobble = intensity * 20;                           // FM wobble depth
  const wobbleRate = 0.5 + intensity * 15;

  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    const freq = baseFreq + Math.sin(t * wobbleRate * Math.PI * 2) * wobble;
    const carrier = Math.sin(t * freq * Math.PI * 2);
    // Blend: mix between dry and full ringmod
    const mix = 0.3 + intensity * 0.7;
    samples[i] = samples[i] * (1 - mix) + samples[i] * carrier * mix;
  }
}

// ── Distort: soft-clip waveshaping + hard clip cascading ──────────
function distort(samples, intensity, rng) {
  const drive = 1 + intensity * 25;                        // 1–26x gain
  const mix = 0.3 + intensity * 0.7;

  for (let i = 0; i < samples.length; i++) {
    const driven = samples[i] * drive;
    // Cascade: tanh soft-clip → hard clip for aggressive high-end
    const soft = Math.tanh(driven);
    const hard = Math.max(-1, Math.min(1, driven * 0.7));
    const distorted = intensity < 0.3 ? soft : soft * 0.5 + hard * 0.5;
    samples[i] = samples[i] * (1 - mix) + distorted * mix;
  }
}

// ── Echomelt: feedback delay that spirals into noise ──────────────
function echomelt(samples, sampleRate, intensity, rng) {
  const delayMs = 30 + intensity * 400;                    // 30–430ms
  const delaySamps = Math.round(sampleRate * delayMs / 1000);
  const feedback = 0.3 + intensity * 0.65;                 // 0.3–0.95
  const wet = 0.2 + intensity * 0.8;

  const output = new Float32Array(samples.length);
  const delayBuf = new Float32Array(delaySamps);
  let delayIdx = 0;

  for (let i = 0; i < samples.length; i++) {
    const delayed = delayBuf[delayIdx];
    // Feedback loop with slight saturation to prevent runaway
    delayBuf[delayIdx] = samples[i] + delayed * feedback;
    // Apply gentle saturation in feedback path
    if (Math.abs(delayBuf[delayIdx]) > 0.95) {
      delayBuf[delayIdx] = Math.sign(delayBuf[delayIdx]) * 0.95;
    }
    delayIdx = (delayIdx + 1) % delaySamps;
    output[i] = samples[i] * (1 - wet) + delayed * wet;
  }

  samples.set(output);
}

// ── Speedwarp: variable-speed sections (tape-stop / chipmunk) ────
function speedwarp(samples, sampleRate, intensity, rng) {
  const sectionMs = 50 + (1 - intensity) * 800;            // 50–800ms sections
  const sectionLen = Math.max(1, Math.round(sampleRate * sectionMs / 1000));
  const output = new Float32Array(samples.length);
  let outPos = 0;

  for (let pos = 0; pos < samples.length && outPos < output.length; pos += sectionLen) {
    const section = samples.subarray(pos, Math.min(pos + sectionLen, samples.length));
    // Speed factor: 0.25x (slow-down) to 4x (chipmunk)
    const speed = 0.25 + rng() * intensity * 15;
    const clamped = Math.max(0.1, Math.min(10, speed));
    const newLen = Math.round(section.length / clamped);

    if (clamped < 1) {
      // Slow down: stretch by interpolating (simple linear)
      for (let j = 0; j < newLen && outPos < output.length; j++) {
        const srcIdx = j * clamped;
        const lo = Math.floor(srcIdx);
        const hi = Math.min(lo + 1, section.length - 1);
        const frac = srcIdx - lo;
        output[outPos++] = section[lo] + (section[hi] - section[lo]) * frac;
      }
    } else {
      // Speed up: nearest-neighbor decimation (aliasing = feature)
      for (let j = 0; j < newLen && outPos < output.length; j++) {
        const srcIdx = Math.min(Math.floor(j * clamped), section.length - 1);
        output[outPos++] = section[srcIdx];
      }
    }
  }

  // Fill remaining
  if (outPos < output.length) output.fill(0, outPos);
  samples.set(output.subarray(0, samples.length));
}

// ===================================================================
// PUBLIC API
// ===================================================================

export const AUDIO_EFFECTS = [
  'bitcrush',
  'downsample',
  'stutter',
  'reverse',
  'ringmod',
  'distort',
  'echomelt',
  'speedwarp'
];

const EFFECTS_NEEDING_SAMPLERATE = new Set(['stutter', 'reverse', 'ringmod', 'echomelt', 'speedwarp']);

// Corrupt an audio file using Web Audio API. Returns { blob, type, audioEffect }.
// Output is always WAV (16-bit PCM) for universal playability.
export async function audioCorrupt(file, intensity, effect = null, rng = Math.random) {
  if (intensity <= 0) {
    return { blob: file, type: file.type, audioEffect: 'none' };
  }

  const ctx = new AudioContext();
  let channels, sampleRate;

  try {
    const arrayBuf = await file.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    sampleRate = audioBuf.sampleRate;
    channels = [];
    for (let c = 0; c < audioBuf.numberOfChannels; c++) {
      channels.push(new Float32Array(audioBuf.getChannelData(c)));
    }
  } finally {
    ctx.close();
  }

  const chosen = effect || AUDIO_EFFECTS[Math.floor(rng() * AUDIO_EFFECTS.length)];

  // Apply the chosen effect to every channel identically
  for (const ch of channels) {
    switch (chosen) {
      case 'bitcrush':   bitcrush(ch, intensity, rng); break;
      case 'downsample': downsample(ch, intensity, rng); break;
      case 'stutter':    stutter(ch, sampleRate, intensity, rng); break;
      case 'reverse':    reverse(ch, sampleRate, intensity, rng); break;
      case 'ringmod':    ringmod(ch, sampleRate, intensity, rng); break;
      case 'distort':    distort(ch, intensity, rng); break;
      case 'echomelt':   echomelt(ch, sampleRate, intensity, rng); break;
      case 'speedwarp':  speedwarp(ch, sampleRate, intensity, rng); break;
    }
  }

  const blob = encodeWAV(channels, sampleRate);
  return { blob, type: 'audio/wav', audioEffect: chosen };
}
