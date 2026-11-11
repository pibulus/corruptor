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

// JPEG: markers (FF xx) + segments. Quant/Huffman tables + frame header all
// come BEFORE entropy data, which starts AFTER the SOS (FF DA) marker. In
// entropy data, 0xFF must stay byte-stuffed (FF 00) and any NEW 0xFF reads as
// a fake marker — so we never produce or destroy 0xFF.
function mangleJPEG(bytes, intensity) {
  let sos = -1;
  for (let i = 0; i < bytes.length - 3; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xda) {
      const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
      sos = i + 2 + segLen;
      break;
    }
  }
  if (sos < 0) return; // malformed; bail

  let eoi = bytes.length;
  for (let i = bytes.length - 2; i > sos; i--) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      eoi = i;
      break;
    }
  }

  for (let i = sos; i < eoi; i++) {
    if (bytes[i] === 0xff) continue; // don't break stuffing
    if (i > 0 && bytes[i - 1] === 0xff) continue; // don't disturb FF 00 stuff bytes
    if (RND() < intensity) {
      const flipped = bytes[i] ^ randomBitFlip();
      if (flipped === 0xff) continue; // don't manufacture markers
      bytes[i] = flipped;
    }
  }
}

// PNG: 8-byte sig, then chunks [len(4)][type(4)][data][crc32(4)]. CRC over
// type+data is strictly checked. Mangle IDAT deflate data, recompute CRC so
// the chunk is accepted. Deflate is fragile -> rare but dramatic results.
function manglePNG(bytes, intensity) {
  if (bytes.length < 8) return;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50) return; // 89 50 4E 47 ...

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
      const flipStart = dataStart + 2; // skip zlib CMF+FLG header
      let touched = false;
      for (let i = flipStart; i < dataEnd; i++) {
        if (RND() < intensity) {
          bytes[i] ^= randomBitFlip();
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
function mangleWebP(bytes, intensity) {
  if (bytes.length < 30) return;
  if (bytes[0] !== 0x52 || bytes[1] !== 0x49) return; // 'RI'FF
  for (let i = 30; i < bytes.length; i++) {
    if (RND() < intensity * 0.4) bytes[i] ^= randomBitFlip();
  }
}

// GIF: target Global Color Table for electric psychedelic palette shifts
// (never dull greyscale — rotate hues, neonize, or swap channels so animated
// GIFs stay alive and punchy).
function mangleGIF(bytes, intensity) {
  if (bytes.length < 13) return;
  const hasGCT = (bytes[10] & 0x80) !== 0;
  if (!hasGCT) return;

  const gctSize = 3 * Math.pow(2, (bytes[10] & 0x07) + 1);
  const start = 13;
  const end = Math.min(start + gctSize, bytes.length);

  for (let i = start; i + 2 < end; i += 3) {
    if (RND() < intensity) {
      const r = bytes[i];
      const g = bytes[i + 1];
      const b = bytes[i + 2];
      const roll = RND();
      if (roll < 0.38) {
        // Channel prism rotation
        bytes[i] = b;
        bytes[i + 1] = r;
        bytes[i + 2] = g;
      } else if (roll < 0.72) {
        // Acid / cyberpunk neon punch
        bytes[i] = Math.min(255, 255 - g);
        bytes[i + 1] = b;
        bytes[i + 2] = Math.min(255, 255 - r);
      } else {
        // Solarized complement
        bytes[i] = r > 128 ? 255 - r : Math.min(255, r * 2);
        bytes[i + 1] = g;
        bytes[i + 2] = b > 128 ? 255 - b : Math.min(255, b * 2);
      }
    }
  }
}

// Generic: skip a header window, flip the rest.
function mangleGeneric(bytes, intensity, skipFront) {
  const start = Math.min(skipFront, bytes.length);
  for (let i = start; i < bytes.length; i++) {
    if (RND() < intensity) bytes[i] ^= randomBitFlip();
  }
}

// MP4 / fragmented MP4. Boxes: [size:4 BE][type:4 ascii][data]; size==1 ->
// 64-bit size follows. Only flip inside mdat; everything else is structural.
// Corrupting only mdat codec frames === DATAMOSH.
function mangleMP4(bytes, intensity) {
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
      if (hi !== 0) break; // > 4 GiB, impossible here -> malformed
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
      const flipStart = Math.min(dataStart + 32, end); // clear NAL/OBU start codes
      for (let i = flipStart; i < end; i++) {
        if (RND() < intensity) bytes[i] ^= randomBitFlip();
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
function mangleWebM(bytes, intensity) {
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
      // SimpleBlock / Block
      const tn = readVint(bytes, dataStart);
      const hdr = (tn ? tn[1] : 1) + 3; // track vint + 2b timecode + 1b flags
      for (let j = dataStart + hdr; j < dataEnd; j++) {
        if (RND() < intensity * 0.6) bytes[j] ^= randomBitFlip();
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
    if (t0 === 0x66 && t1 === 0x74 && t2 === 0x79 && t3 === 0x70) return true; // ftyp
    if (t0 === 0x73 && t1 === 0x74 && t2 === 0x79 && t3 === 0x70) return true; // styp
    if (t0 === 0x6d && t1 === 0x6f && t2 === 0x6f && t3 === 0x66) return true; // moof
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
export function mangle(bytes, contentType, intensity) {
  if (intensity <= 0) return;
  const ct = contentType || "";
  if (ct.startsWith("image/jpeg") || ct.startsWith("image/jpg")) {
    mangleJPEG(bytes, intensity);
  } else if (ct.startsWith("image/png")) {
    manglePNG(bytes, intensity);
  } else if (ct.startsWith("image/webp")) {
    mangleWebP(bytes, intensity);
  } else if (ct.startsWith("image/gif")) {
    mangleGIF(bytes, intensity);
  } else if (ct.startsWith("image/avif") || ct.startsWith("image/heic")) {
    mangleGeneric(bytes, intensity * 0.3, 4096);
  } else if (ct.startsWith("image/svg")) {
    // XML — byte flipping just produces parse errors. Skip.
  } else if (ct.startsWith("image/")) {
    mangleGeneric(bytes, intensity * 0.5, 256);
  } else if (ct.startsWith("video/") || ct === "application/octet-stream") {
    if (isMP4(bytes)) mangleMP4(bytes, intensity * 0.8);
    else if (isWebM(bytes)) mangleWebM(bytes, intensity * 0.6);
    else if (ct.startsWith("video/"))
      mangleGeneric(bytes, intensity * 0.2, 16384);
  } else if (ct.startsWith("audio/")) {
    if (isMP4(bytes)) mangleMP4(bytes, intensity * 0.6);
    else mangleGeneric(bytes, intensity * 0.25, 4096);
  }
}
