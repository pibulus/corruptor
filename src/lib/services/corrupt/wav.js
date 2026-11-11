// ===================================================================
// wav.js — minimal 16-bit PCM mono & stereo WAV writer
// ===================================================================
// Tiny RIFF/WAVE encoder. Zero deps. Used by the image sonifier (mono)
// and the Web Audio sample-level corruption engine (mono or stereo).

function writeStr(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encode 1 or N Float32Array channels in [-1, 1] to a 16-bit PCM WAV Blob.
 * @param {Float32Array | Float32Array[]} input - single mono array or array of channel arrays
 * @param {number} sampleRate
 */
export function encodeWavChannels(input, sampleRate = 44100) {
  const channels = Array.isArray(input) ? input : [input];
  const numChannels = Math.max(1, channels.length);
  const numSamples = channels[0]?.length || 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // RIFF header
  writeStr(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(view, 8, "WAVE");
  // fmt chunk
  writeStr(view, 12, "fmt ");
  view.setUint32(16, 16, true); // chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  // data chunk
  writeStr(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i] || 0));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function encodeWav(samples, sampleRate = 44100) {
  return encodeWavChannels([samples], sampleRate);
}
