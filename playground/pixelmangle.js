// ===================================================================
// pixelmangle.js — canvas-based pixel corruption
// ===================================================================
// Complements byte-level mangle.js with visual effects that work on
// decoded pixel data. These effects preserve image structure while
// creating classic glitch-art looks. Browser-only (needs canvas).
// ===================================================================

function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(blob);
  });
}

function canvasToBlob(canvas, type) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type || "image/png", 0.92);
  });
}

// ── Channel shift — classic RGB-split / chromatic aberration ──────
function channelShift(data, w, h, intensity, rng) {
  // Shift red channel right, blue channel left (or vice versa)
  const shiftR = Math.max(1, Math.floor(intensity * 80 * (0.5 + rng())));
  const shiftB = Math.max(1, Math.floor(intensity * 80 * (0.5 + rng())));
  const shifted = new Uint8ClampedArray(data);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const src = (y * w + x) * 4;
      // Red: shift horizontally
      const rx = Math.min(w - 1, Math.max(0, x - shiftR));
      const rsrc = (y * w + rx) * 4;
      // Blue: shift opposite direction
      const bx = Math.min(w - 1, Math.max(0, x + shiftB));
      const bsrc = (y * w + bx) * 4;

      // Keep green channel in place, shift R and B from neighbors
      data[src] = shifted[rsrc]; // R from shifted position
      data[src + 1] = shifted[src + 1]; // G stays
      data[src + 2] = shifted[bsrc + 2]; // B from shifted position
      // Alpha unchanged
    }
  }

  // Randomly also do a vertical shift on one channel
  if (rng() > 0.5) {
    const shiftY = Math.max(1, Math.floor(intensity * 40 * (0.3 + rng())));
    const vshifted = new Uint8ClampedArray(data);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(h - 1, Math.max(0, y + shiftY));
      for (let x = 0; x < w; x++) {
        const src = (y * w + x) * 4;
        const ssrc = (sy * w + x) * 4;
        data[src] = vshifted[ssrc]; // Shift R from another row
      }
    }
  }
}

// ── Scanline duplication — horizontal smears & tears ───────────────
function scanlineDup(data, w, h, intensity, rng) {
  const rowBytes = w * 4;
  const maxShift = Math.max(1, Math.floor(intensity * 60));

  for (let y = 0; y < h; y++) {
    if (rng() < intensity * 3) {
      // Pick a source row and smear it across the next N rows
      const srcY = Math.max(
        0,
        Math.min(
          h - 1,
          y + (rng() > 0.5 ? -1 : 1) * Math.floor(rng() * maxShift),
        ),
      );
      const srcRow = new Uint8ClampedArray(
        data.buffer,
        srcY * rowBytes,
        rowBytes,
      );
      const dstRow = new Uint8ClampedArray(data.buffer, y * rowBytes, rowBytes);
      dstRow.set(srcRow);
    }
  }
}

// ── Block displacement — databend-style block shift ────────────────
function blockShift(data, w, h, intensity, rng) {
  const blockW = Math.max(4, Math.floor(w * (0.05 + rng() * 0.15)));
  const blockH = Math.max(4, Math.floor(h * (0.05 + rng() * 0.15)));
  const cols = Math.floor(w / blockW);
  const rows = Math.floor(h / blockH);
  const rowBytes = w * 4;

  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      if (rng() < intensity * 2) {
        // Shift this block
        const shiftX = Math.floor((rng() - 0.5) * blockW * 3);
        const shiftY = Math.floor((rng() - 0.5) * blockH * 3);

        // Extract block
        const blockData = new Uint8ClampedArray(blockW * blockH * 4);
        for (let py = 0; py < blockH; py++) {
          const srcOff = ((by * blockH + py) * w + bx * blockW) * 4;
          const dstOff = py * blockW * 4;
          blockData.set(
            new Uint8ClampedArray(data.buffer, srcOff, blockW * 4),
            dstOff,
          );
        }

        // Write back at shifted position with clamping
        const newBX = Math.max(
          0,
          Math.min(cols - 1, bx + Math.round(shiftX / blockW)),
        );
        const newBY = Math.max(
          0,
          Math.min(rows - 1, by + Math.round(shiftY / blockH)),
        );
        for (let py = 0; py < blockH; py++) {
          const dstY = newBY * blockH + py;
          if (dstY >= h) break;
          const dstOff = (dstY * w + newBX * blockW) * 4;
          const srcOff = py * blockW * 4;
          const copyLen = Math.min(blockW * 4, rowBytes - newBX * blockW * 4);
          const srcSlice = new Uint8ClampedArray(
            blockData.buffer,
            srcOff,
            copyLen,
          );
          new Uint8ClampedArray(data.buffer, dstOff, copyLen).set(srcSlice);
        }
      }
    }
  }
}

// ── Pixel sort — sort pixel rows/cols by brightness ────────────────
function pixelSort(data, w, h, intensity, rng) {
  // Sort random horizontal rows by brightness
  const sortedRows = Math.floor(intensity * h * 2);
  for (let i = 0; i < sortedRows; i++) {
    const y = Math.floor(rng() * h);
    const rowStart = y * w * 4;
    // Build array of {brightness, pixelData}
    const pixels = [];
    for (let x = 0; x < w; x++) {
      const off = rowStart + x * 4;
      const bright =
        data[off] * 0.299 + data[off + 1] * 0.587 + data[off + 2] * 0.114;
      pixels.push({
        bright,
        r: data[off],
        g: data[off + 1],
        b: data[off + 2],
        a: data[off + 3],
      });
    }
    pixels.sort((a, b) => a.bright - b.bright);
    // Write back sorted
    for (let x = 0; x < w; x++) {
      const off = rowStart + x * 4;
      data[off] = pixels[x].r;
      data[off + 1] = pixels[x].g;
      data[off + 2] = pixels[x].b;
      data[off + 3] = pixels[x].a;
    }
  }

  // Also do some vertical columns
  const sortedCols = Math.floor(intensity * w * 0.5);
  for (let i = 0; i < sortedCols; i++) {
    const x = Math.floor(rng() * w);
    const pixels = [];
    for (let y = 0; y < h; y++) {
      const off = (y * w + x) * 4;
      const bright =
        data[off] * 0.299 + data[off + 1] * 0.587 + data[off + 2] * 0.114;
      pixels.push({
        bright,
        r: data[off],
        g: data[off + 1],
        b: data[off + 2],
        a: data[off + 3],
      });
    }
    pixels.sort((a, b) => a.bright - b.bright);
    for (let y = 0; y < h; y++) {
      const off = (y * w + x) * 4;
      data[off] = pixels[y].r;
      data[off + 1] = pixels[y].g;
      data[off + 2] = pixels[y].b;
      data[off + 3] = pixels[y].a;
    }
  }
}

// ===================================================================
// PUBLIC API
// ===================================================================

export const PIXEL_EFFECTS = [
  "channelShift",
  "scanlineDup",
  "blockShift",
  "pixelSort",
];

// Corrupt an image at the pixel level. Returns { blob, type, effect }.
// `effect` is the chosen pixel effect name.
export async function pixelCorrupt(
  file,
  intensity,
  effect = null,
  rng = Math.random,
) {
  if (intensity <= 0) {
    return { blob: file, type: file.type, effect: "none" };
  }

  const img = await blobToImage(file);
  const canvas = document.createElement("canvas");
  const maxDim = 2048;
  let w = img.width,
    h = img.height;
  if (w > maxDim || h > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Pick a random effect if none specified
  const chosen =
    effect || PIXEL_EFFECTS[Math.floor(rng() * PIXEL_EFFECTS.length)];

  switch (chosen) {
    case "channelShift":
      channelShift(data, w, h, intensity, rng);
      break;
    case "scanlineDup":
      scanlineDup(data, w, h, intensity, rng);
      break;
    case "blockShift":
      blockShift(data, w, h, intensity, rng);
      break;
    case "pixelSort":
      pixelSort(data, w, h, intensity, rng);
      break;
  }

  ctx.putImageData(imageData, 0, 0);
  // Export as PNG to preserve pixel-level corruption losslessly
  const blob = await canvasToBlob(canvas, "image/png");
  return { blob, type: "image/png", pixelEffect: chosen };
}
