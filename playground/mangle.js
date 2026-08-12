// ===================================================================
// mangle.js — format-aware byte mangler
// ===================================================================
// Adapted from willbearfruits/wrong (MIT, © 2026 willbearfruits)
// https://github.com/willbearfruits/wrong  · glitch/mangle.js
//
// Goal: produce partial-render glitches, not "broken image" icons.
// Strategy varies per format because each decoder rejects on different
// invariants. Changed from CommonJS to ESM for browser use; mangle()
// now takes a MIME type string + intensity (0..~0.2) and mutates `bytes`
// (a Uint8Array) in place. Re-roll = call again on a fresh copy.
//
// SPATIAL PATTERNS (v2): Instead of uniform byte-flipping, corruption
// is concentrated using spatial strategies so the result keeps parts
// of the original recognizable — the contrast makes it art.
// ===================================================================

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(bytes, start, length) {
  let c = 0xffffffff;
  const end = start + length;
  for (let i = start; i < end; i++)
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Entropy hook: corruptService injects a seeded RNG (cosmic seed) so a given
// moment-under-a-given-sky yields a reproducible curse. Defaults to Math.random.
let RND = Math.random;
export function setRng(fn) {
  RND = fn || Math.random;
}

function randomBitFlip() {
  return 1 << ((RND() * 8) | 0);
}

// ===================================================================
// CORRUPTION STRATEGIES — spatial patterns that concentrate damage
// ===================================================================
export const STRATEGIES = [
  "uniform",
  "blocks",
  "gradient",
  "burst",
  "wave",
  "stripes",
];

// Returns a position→intensity-multiplier function for a given range.
// Uses the seeded RNG so the pattern is deterministic for a given seed.
function makePattern(strategy, rangeLen) {
  if (!rangeLen || rangeLen <= 0) return () => 1;

  switch (strategy) {
    // ── uniform: current behaviour, full coverage ─────────────────
    case "uniform":
      return () => 1;

    // ── blocks: checkerboard of clean/cursed blocks ───────────────
    case "blocks": {
      const count = 4 + Math.floor(RND() * 20); // 4–23 blocks
      const ratio = 0.3 + RND() * 0.5; // 30–80% active
      const blockLen = rangeLen / count;
      const active = new Set();
      for (let i = 0; i < count; i++) {
        if (RND() < ratio) active.add(i);
      }
      // Fallback: at least one block must be active
      if (active.size === 0) active.add(Math.floor(RND() * count));
      return (pos) => {
        const idx = Math.min(count - 1, Math.floor(pos / blockLen));
        return active.has(idx) ? 1 : 0;
      };
    }

    // ── gradient: ramps up (or down) across the byte range ───────
    case "gradient": {
      const dir = RND() > 0.5 ? 1 : -1; // forward or reverse
      const curve = 0.5 + RND() * 3.0; // power curve 0.5–3.5
      return (pos) => {
        const t = dir > 0 ? pos / rangeLen : 1 - pos / rangeLen;
        return Math.pow(t, curve);
      };
    }

    // ── burst: 1–3 intense corruption zones ──────────────────────
    case "burst": {
      const count = 1 + Math.floor(RND() * 3); // 1–3 bursts
      const bursts = [];
      for (let i = 0; i < count; i++) {
        bursts.push({
          center: 0.1 + RND() * 0.8, // avoid extreme edges
          radius: 0.03 + RND() * 0.28, // 3–31% of range
        });
      }
      return (pos) => {
        const t = pos / rangeLen;
        let max = 0;
        for (const b of bursts) {
          const dist = Math.abs(t - b.center) / b.radius;
          if (dist < 1) max = Math.max(max, 1 - dist * dist); // smooth falloff
        }
        return max;
      };
    }

    // ── wave: sine-wave bands of intensity ───────────────────────
    case "wave": {
      const freq = 1 + RND() * 12; // 1–13 waves
      const phase = RND() * Math.PI * 2;
      const floor = 0.05 + RND() * 0.3; // base intensity 5–35%
      return (pos) => {
        const t = (pos / rangeLen) * freq * Math.PI * 2 + phase;
        return floor + (1 - floor) * ((Math.sin(t) + 1) / 2);
      };
    }

    // ── stripes: thin periodic bands ─────────────────────────────
    case "stripes": {
      const count = 3 + Math.floor(RND() * 18); // 3–20 stripes
      const width = 0.03 + RND() * 0.25; // stripe width %
      return (pos) => {
        const stripeLen = rangeLen / count;
        const t = (pos % stripeLen) / stripeLen;
        return t < width ? 1 : 0;
      };
    }

    default:
      return () => 1;
  }
}

// ── Apply a corruption effect to a single byte ────────────────────
// More interesting than always bit-flipping. Effect chosen randomly per byte.
function corruptByte(b) {
  const roll = RND();
  if (roll < 0.5) {
    // 50% — classic bit flip (single random bit)
    const flip = randomBitFlip();
    const flipped = b ^ flip;
    // For JPEG safety: never manufacture 0xFF
    return flipped;
  } else if (roll < 0.75) {
    // 25% — bit shift left (colors bleed right, data shifts)
    return (b << 1) & 0xff;
  } else if (roll < 0.9) {
    // 15% — bit shift right (logical, no sign-extension)
    return b >>> 1;
  } else if (roll < 0.95) {
    // 5% — zero fill (creates black bands in affected regions)
    return 0;
  } else {
    // 5% — full saturation (creates white/max-value bands)
    return 0xff;
  }
}

// ===================================================================
// FORMAT HANDLERS — each accepts (bytes, intensity, patternFn)
// ===================================================================

// JPEG: markers (FF xx) + segments. Quant/Huffman tables + frame header all
// come BEFORE entropy data, which starts AFTER the SOS (FF DA) marker. In
// entropy data, 0xFF must stay byte-stuffed (FF 00) and any NEW 0xFF reads as
// a fake marker — so we never produce or destroy 0xFF.
function mangleJPEG(bytes, intensity, pattern) {
  let sos = -1;
  for (let i = 0; i < bytes.length - 3; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xda) {
      const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
      sos = i + 2 + segLen;
      break;
    }
  }
  if (sos < 0) return;

  let eoi = bytes.length;
  for (let i = bytes.length - 2; i > sos; i--) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      eoi = i;
      break;
    }
  }

  const range = eoi - sos;
  for (let i = sos; i < eoi; i++) {
    if (bytes[i] === 0xff) continue;
    if (i > 0 && bytes[i - 1] === 0xff) continue;
    const mult = pattern(i - sos, range);
    if (mult <= 0) continue;
    if (RND() < intensity * mult) {
      const flipped = corruptByte(bytes[i]);
      if (flipped === 0xff) continue; // don't manufacture markers
      bytes[i] = flipped;
    }
  }
}

// PNG: 8-byte sig, then chunks [len(4)][type(4)][data][crc32(4)]. CRC over
// type+data is strictly checked. Mangle IDAT deflate data, recompute CRC so
// the chunk is accepted. Deflate is fragile -> rare but dramatic results.
function manglePNG(bytes, intensity, pattern) {
  if (bytes.length < 8) return;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50) return;

  let off = 8;
  while (off + 12 <= bytes.length) {
    const len =
      (bytes[off] << 24) |
      (bytes[off + 1] << 16) |
      (bytes[off + 2] << 8) |
      bytes[off + 3];
    if (len < 0 || off + 8 + len + 4 > bytes.length) break;
    const t0 = bytes[off + 4],
      t1 = bytes[off + 5],
      t2 = bytes[off + 6],
      t3 = bytes[off + 7];
    const isIDAT = t0 === 0x49 && t1 === 0x44 && t2 === 0x41 && t3 === 0x54;
    const isIEND = t0 === 0x49 && t1 === 0x45 && t2 === 0x4e && t3 === 0x44;
    const dataStart = off + 8;
    const dataEnd = dataStart + len;
    if (isIDAT && len > 4) {
      const flipStart = dataStart + 2;
      const range = dataEnd - flipStart;
      let touched = false;
      for (let i = flipStart; i < dataEnd; i++) {
        const mult = pattern(i - flipStart, range);
        if (mult <= 0) continue;
        if (RND() < intensity * mult) {
          bytes[i] = corruptByte(bytes[i]);
          touched = true;
        }
      }
      if (touched) {
        const crc = crc32(bytes, off + 4, 4 + len);
        bytes[dataEnd] = (crc >>> 24) & 0xff;
        bytes[dataEnd + 1] = (crc >>> 16) & 0xff;
        bytes[dataEnd + 2] = (crc >>> 8) & 0xff;
        bytes[dataEnd + 3] = crc & 0xff;
      }
    }
    if (isIEND) break;
    off = dataEnd + 4;
  }
}

// WebP: RIFF container. Skip RIFF header + first chunk header (~30 bytes).
function mangleWebP(bytes, intensity, pattern) {
  if (bytes.length < 30) return;
  if (bytes[0] !== 0x52 || bytes[1] !== 0x49) return;
  const start = 30;
  const range = bytes.length - start;
  for (let i = start; i < bytes.length; i++) {
    const mult = pattern(i - start, range);
    if (mult <= 0) continue;
    if (RND() < intensity * 0.4 * mult) bytes[i] = corruptByte(bytes[i]);
  }
}

// GIF: LZW is brittle. Low intensity, skip first ~800 bytes.
function mangleGIF(bytes, intensity, pattern) {
  if (bytes.length < 1000) return;
  const start = 800;
  const range = bytes.length - 1 - start;
  for (let i = start; i < bytes.length - 1; i++) {
    const mult = pattern(i - start, range);
    if (mult <= 0) continue;
    if (RND() < intensity * 0.2 * mult) bytes[i] = corruptByte(bytes[i]);
  }
}

// Generic: skip a header window, flip the rest.
function mangleGeneric(bytes, intensity, skipFront, pattern) {
  const start = Math.min(skipFront, bytes.length);
  const range = bytes.length - start;
  for (let i = start; i < bytes.length; i++) {
    const mult = pattern(i - start, range);
    if (mult <= 0) continue;
    if (RND() < intensity * mult) bytes[i] = corruptByte(bytes[i]);
  }
}

// MP4 / fragmented MP4. Boxes: [size:4 BE][type:4 ascii][data]; size==1 ->
// 64-bit size follows. Only flip inside mdat; everything else is structural.
// Corrupting only mdat codec frames === DATAMOSH.
function mangleMP4(bytes, intensity, pattern) {
  let off = 0;
  while (off + 8 <= bytes.length) {
    let size =
      bytes[off] * 0x1000000 +
      (bytes[off + 1] << 16) +
      (bytes[off + 2] << 8) +
      bytes[off + 3];
    const type = String.fromCharCode(
      bytes[off + 4],
      bytes[off + 5],
      bytes[off + 6],
      bytes[off + 7],
    );
    let dataStart = off + 8;
    if (size === 1) {
      if (off + 16 > bytes.length) break;
      const hi =
        bytes[off + 8] * 0x1000000 +
        (bytes[off + 9] << 16) +
        (bytes[off + 10] << 8) +
        bytes[off + 11];
      if (hi !== 0) break;
      size =
        bytes[off + 12] * 0x1000000 +
        (bytes[off + 13] << 16) +
        (bytes[off + 14] << 8) +
        bytes[off + 15];
      dataStart = off + 16;
    }
    if (size < 8) break;
    const end = Math.min(off + size, bytes.length);
    if (type === "mdat") {
      const flipStart = Math.min(dataStart + 32, end);
      const range = end - flipStart;
      for (let i = flipStart; i < end; i++) {
        const mult = pattern(i - flipStart, range);
        if (mult <= 0) continue;
        if (RND() < intensity * mult) bytes[i] = corruptByte(bytes[i]);
      }
    }
    if (end <= off) break;
    off = end;
  }
}

// EBML variable-length integer. Returns [value, byteLen] or null.
function readVint(bytes, pos) {
  const first = bytes[pos];
  if (first === undefined || first === 0) return null;
  let len = 1,
    mask = 0x80;
  while (len <= 8 && !(first & mask)) {
    len++;
    mask >>= 1;
  }
  if (len > 8 || pos + len > bytes.length) return null;
  let value = first & (mask - 1);
  for (let i = 1; i < len; i++) value = value * 256 + bytes[pos + i];
  return [value, len];
}

function readEbmlId(bytes, pos) {
  const first = bytes[pos];
  if (first === undefined || first === 0) return null;
  let len = 1,
    mask = 0x80;
  while (len <= 4 && !(first & mask)) {
    len++;
    mask >>= 1;
  }
  if (len > 4 || pos + len > bytes.length) return null;
  let id = 0;
  for (let i = 0; i < len; i++) id = id * 256 + bytes[pos + i];
  return [id, len];
}

// WebM / Matroska: find first Cluster (1F 43 B6 75), corrupt ONLY the encoded
// frame payload of (Simple)Block elements. Touching IDs/sizes desyncs the
// demuxer; leaving structure intact yields the intended partial-render smear.
function mangleWebM(bytes, intensity, pattern) {
  let i = -1;
  for (let p = 0; p < bytes.length - 4; p++) {
    if (
      bytes[p] === 0x1f &&
      bytes[p + 1] === 0x43 &&
      bytes[p + 2] === 0xb6 &&
      bytes[p + 3] === 0x75
    ) {
      i = p;
      break;
    }
  }
  if (i < 0) return;
  let pos = i + 4;
  const clusterSize = readVint(bytes, pos);
  if (!clusterSize) return;
  pos += clusterSize[1];
  let end = bytes.length;
  if (clusterSize[0] > 0 && pos + clusterSize[0] <= bytes.length)
    end = pos + clusterSize[0];

  let guard = 0;
  while (pos < end && guard++ < 200000) {
    const idR = readEbmlId(bytes, pos);
    if (!idR) break;
    const sizeR = readVint(bytes, pos + idR[1]);
    if (!sizeR) break;
    const dataStart = pos + idR[1] + sizeR[1];
    let dataEnd = dataStart + sizeR[0];
    if (dataEnd > end || dataEnd < dataStart) dataEnd = end;
    if (idR[0] === 0xa3 || idR[0] === 0xa1) {
      const tn = readVint(bytes, dataStart);
      const hdr = (tn ? tn[1] : 1) + 3;
      const flipStart = dataStart + hdr;
      const range = dataEnd - flipStart;
      for (let j = flipStart; j < dataEnd; j++) {
        const mult = pattern(j - flipStart, range);
        if (mult <= 0) continue;
        if (RND() < intensity * 0.6 * mult) bytes[j] = corruptByte(bytes[j]);
      }
    }
    if (dataEnd <= pos) break;
    pos = dataEnd;
  }
}

function isMP4(bytes) {
  if (bytes.length < 12) return false;
  for (let off = 0; off < Math.min(64, bytes.length - 8); off += 4) {
    const t0 = bytes[off + 4],
      t1 = bytes[off + 5],
      t2 = bytes[off + 6],
      t3 = bytes[off + 7];
    if (t0 === 0x66 && t1 === 0x74 && t2 === 0x79 && t3 === 0x70) return true;
    if (t0 === 0x73 && t1 === 0x74 && t2 === 0x79 && t3 === 0x70) return true;
    if (t0 === 0x6d && t1 === 0x6f && t2 === 0x6f && t3 === 0x66) return true;
  }
  return false;
}

function isWebM(bytes) {
  return (
    bytes.length > 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  );
}

// Dispatch on MIME type. Mutates `bytes` in place.
// `strategy` selects the spatial pattern (default 'uniform').
export function mangle(bytes, contentType, intensity, strategy = "uniform") {
  if (intensity <= 0) return;
  const ct = contentType || "";

  // Build a pattern function once for this corruption pass.
  // Estimate the corruptible range so the pattern spans it.
  let rangeEstimate = bytes.length;
  if (ct.startsWith("image/gif"))
    rangeEstimate = Math.max(0, bytes.length - 801);
  const pattern = makePattern(strategy, rangeEstimate);

  if (ct.startsWith("image/jpeg") || ct.startsWith("image/jpg")) {
    mangleJPEG(bytes, intensity, pattern);
  } else if (ct.startsWith("image/png")) {
    manglePNG(bytes, intensity, pattern);
  } else if (ct.startsWith("image/webp")) {
    mangleWebP(bytes, intensity, pattern);
  } else if (ct.startsWith("image/gif")) {
    mangleGIF(bytes, intensity, pattern);
  } else if (ct.startsWith("image/avif") || ct.startsWith("image/heic")) {
    mangleGeneric(bytes, intensity * 0.3, 4096, pattern);
  } else if (ct.startsWith("image/svg")) {
    // XML — byte flipping just produces parse errors. Skip.
  } else if (ct.startsWith("image/")) {
    mangleGeneric(bytes, intensity * 0.5, 256, pattern);
  } else if (ct.startsWith("video/") || ct === "application/octet-stream") {
    if (isMP4(bytes)) mangleMP4(bytes, intensity * 0.8, pattern);
    else if (isWebM(bytes)) mangleWebM(bytes, intensity * 0.6, pattern);
    else if (ct.startsWith("video/"))
      mangleGeneric(bytes, intensity * 0.2, 16384, pattern);
  } else if (ct.startsWith("audio/")) {
    if (isMP4(bytes)) mangleMP4(bytes, intensity * 0.6, pattern);
    else mangleGeneric(bytes, intensity * 0.25, 4096, pattern);
  }
}
