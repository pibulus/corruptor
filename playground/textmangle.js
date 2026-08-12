// ===================================================================
// textmangle.js — text corruption effects
// ===================================================================
// Eight ways to ruin perfectly good words. Each effect takes
// (text, density) where density is 0..1 from the chaos slider.
// All are pure functions — zero deps, zero side effects.
// ===================================================================

// ===================================================================
// 1. ZALGO — demonic combining diacritics
// ===================================================================
const ZALGO_UP = [
  "̍",
  "̎",
  "̄",
  "̅",
  "̿",
  "̑",
  "̆",
  "̐",
  "͒",
  "͗",
  "͑",
  "̇",
  "̈",
  "̊",
  "͂",
  "̓",
  "̈́",
  "͊",
  "͋",
  "͌",
  "̃",
  "̂",
  "̌",
  "͐",
  "̀",
  "́",
  "̋",
  "̏",
  "̒",
  "̔",
  "̽",
  "̉",
  "ͣ",
  "ͤ",
  "ͥ",
  "ͦ",
  "ͧ",
  "ͨ",
  "ͩ",
  "ͪ",
  "ͫ",
  "ͬ",
  "ͭ",
  "ͮ",
  "ͯ",
  "̾",
  "͛",
  "͆",
  "̚",
];
const ZALGO_DOWN = [
  "̖",
  "̗",
  "̘",
  "̙",
  "̜",
  "̝",
  "̞",
  "̟",
  "̠",
  "̤",
  "̥",
  "̦",
  "̩",
  "̪",
  "̫",
  "̬",
  "̭",
  "̮",
  "̯",
  "̰",
  "̱",
  "̲",
  "̳",
  "̹",
  "̺",
  "̻",
  "̼",
  "ͅ",
  "͇",
  "͈",
  "͉",
  "͍",
  "͎",
  "͓",
  "͔",
  "͕",
  "͖",
  "͙",
  "͚",
  "̣",
];
const ZALGO_MID = ["̕", "̛", "͘", "̡", "̢", "̧", "̨", "̴", "̵", "̶", "͏", "͡", "҉"];

export function zalgo(text, density, rng = Math.random) {
  if (density <= 0) return text;
  let out = "";
  for (const ch of text) {
    out += ch;
    if (ch === " " || ch === "\n") continue;
    const n = Math.floor(rng() * density * 14);
    for (let i = 0; i < n; i++) {
      const r = rng();
      const pool = r < 0.45 ? ZALGO_UP : r < 0.9 ? ZALGO_DOWN : ZALGO_MID;
      out += pool[Math.floor(rng() * pool.length)];
    }
  }
  return out;
}

// ===================================================================
// 2. VAPORWAVE — fullwidth ａｅｓｔｈｅｔｉｃ
// ===================================================================
export function vaporwave(text, density, rng = Math.random) {
  // Fullwidth offset: U+FF01..U+FF5E maps from ASCII 0x21..0x7E
  // Space stays as regular space (U+3000 ideographic space is option)
  let out = "";
  for (const ch of text) {
    if (rng() < density) {
      const code = ch.charCodeAt(0);
      if (code >= 0x21 && code <= 0x7e) {
        out += String.fromCodePoint(code - 0x20 + 0xff00);
        continue;
      }
      // Space → fullwidth space for maximum a e s t h e t i c
      if (code === 0x20) {
        out += "\u3000";
        continue;
      }
    }
    out += ch;
  }
  return out;
}

// ===================================================================
// 3. MOCK — aLtErNaTiNg CaSe (mockery)
// ===================================================================
export function mock(text, density, rng = Math.random) {
  // Random-walk capitalization: flips case based on density
  let out = "";
  let cap = rng() > 0.5;
  for (const ch of text) {
    if (rng() < density) {
      cap = rng() > 0.5;
    }
    if (/[a-zA-Z]/.test(ch)) {
      out += cap ? ch.toUpperCase() : ch.toLowerCase();
      cap = !cap;
    } else {
      out += ch;
    }
  }
  return out;
}

// ===================================================================
// 4. SCRAMBLE — shufle ltetrs wtihin wrods
// ===================================================================
export function scramble(text, density, rng = Math.random) {
  // Fisher-Yates shuffle on the middle of each word (keep first+last)
  const words = text.split(/(\s+)/);
  let out = "";
  for (const w of words) {
    if (w.length < 4 || /^\s+$/.test(w) || rng() > density) {
      out += w;
      continue;
    }
    const chars = [...w];
    const mid = chars.slice(1, -1);
    // Shuffle middle in-place
    for (let i = mid.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [mid[i], mid[j]] = [mid[j], mid[i]];
    }
    out += chars[0] + mid.join("") + chars[chars.length - 1];
  }
  return out;
}

// ===================================================================
// 5. CREEP — glitch artifacts, cursed markers, creeping chaos
// ===================================================================
const CREEP_GLYPHS = [
  "҉",
  "�",
  "▯",
  "░",
  "▒",
  "▓",
  "█",
  "▌",
  "▐",
  "▀",
  "▄",
  "■",
  "□",
];
const CREEP_MARKERS = [
  "[CORRUPTED]",
  "[DATA LOST]",
  "...",
  "---",
  "///",
  "\\\\\\",
  "???",
  "!!!",
];

export function creep(text, density, rng = Math.random) {
  let out = "";
  const chars = [...text];

  for (let i = 0; i < chars.length; i++) {
    out += chars[i];

    // Insert glitch glyphs mid-text
    if (rng() < density * 0.08 && chars[i] !== "\n") {
      out += CREEP_GLYPHS[Math.floor(rng() * CREEP_GLYPHS.length)];
    }

    // Double a character (stutter)
    if (rng() < density * 0.05 && /[a-zA-Z]/.test(chars[i])) {
      out += chars[i];
    }

    // Replace with random capital
    if (rng() < density * 0.06 && /[a-z]/.test(chars[i])) {
      out = out.slice(0, -1) + chars[i].toUpperCase();
    }

    // Random extra space
    if (rng() < density * 0.03 && chars[i] === " ") {
      out += " ";
    }
  }

  // Maybe append a cursed marker at the end
  if (rng() < density * 0.5) {
    out += "\n" + CREEP_MARKERS[Math.floor(rng() * CREEP_MARKERS.length)];
  }

  return out;
}

// ===================================================================
// 6. WIDE — W  I  D  E   T  E  X  T
// ===================================================================
export function wide(text, density, rng = Math.random) {
  let out = "";
  for (const ch of text) {
    out += ch;
    if (ch !== "\n" && rng() < density) {
      out += " "; // single space
      if (rng() < density * 0.4) out += " "; // sometimes double space
    }
  }
  return out;
}

// ===================================================================
// 7. REVERSE — gnihT wohs esrever
// ===================================================================
export function reverse(text, density, rng = Math.random) {
  if (rng() < density) {
    // Reverse entire text
    return [...text].reverse().join("");
  }
  // Reverse each word individually for a more readable curse
  const words = text.split(/(\s+)/);
  let out = "";
  for (const w of words) {
    if (/^\s+$/.test(w) || rng() > density) {
      out += w;
    } else {
      out += [...w].reverse().join("");
    }
  }
  return out;
}

// ===================================================================
// 8. LEET — h4x0r 5p34k
// ===================================================================
const LEET_MAP = {
  a: "4",
  A: "4",
  e: "3",
  E: "3",
  i: "1",
  I: "1",
  o: "0",
  O: "0",
  s: "5",
  S: "5",
  t: "7",
  T: "7",
  b: "8",
  B: "8",
  g: "9",
  G: "6",
  l: "1",
  L: "1",
  z: "2",
  Z: "2",
};

export function leet(text, density, rng = Math.random) {
  let out = "";
  for (const ch of text) {
    if (rng() < density && LEET_MAP[ch]) {
      out += LEET_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

// ===================================================================
// 9. CUTUP — William Burroughs / Brion Gysin fold-in
// ===================================================================
export function cutup(text, density, rng = Math.random) {
  // Split on sentence boundaries
  const sentences = text.split(/(?<=[.!?\n])\s*/);
  if (sentences.length < 3) return text;

  // At low density: shuffle sentences. At high: chop into smaller strips.
  const chunkCount = Math.max(
    2,
    Math.floor(sentences.length * (1 - density * 0.7)),
  );
  const chunks = [];

  if (density < 0.35) {
    // Mild: shuffle sentence-order
    for (const s of sentences) chunks.push(s);
  } else if (density < 0.7) {
    // Medium: cut sentences in half, intermix
    for (const s of sentences) {
      const mid = Math.floor(s.length / 2);
      if (mid > 2 && rng() < 0.6) {
        chunks.push(s.slice(0, mid));
        chunks.push(s.slice(mid));
      } else {
        chunks.push(s);
      }
    }
  } else {
    // Heavy: cut into arbitrary word-group strips, full fold-in
    for (const s of sentences) {
      const words = s.split(/(\s+)/);
      const stripLen = Math.max(1, Math.floor(2 + rng() * 4));
      for (let i = 0; i < words.length; i += stripLen * 2) {
        chunks.push(words.slice(i, i + stripLen * 2).join(""));
      }
    }
  }

  // Shuffle
  for (let i = chunks.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [chunks[i], chunks[j]] = [chunks[j], chunks[i]];
  }

  // Reassemble with Burroughs-style "..." separators at cut points
  let out = "";
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i].trim();
    if (!ch) continue;
    // Add Burroughs fold-in marker between some chunks
    if (i > 0 && rng() < density * 0.4) {
      out += rng() < 0.5 ? "… " : " — ";
    } else if (i > 0 && /[.!?]$/.test(chunks[i - 1].trim())) {
      out += " ";
    } else if (i > 0) {
      out += " ";
    }
    out += ch;
  }

  return out;
}

// ===================================================================
// 10. SIGIL — cut-up fragments in ritual/occult geometric patterns
// ===================================================================
const SIGIL_MARKS = [
  "†",
  "‡",
  "◈",
  "⬥",
  "⧫",
  "◆",
  "◇",
  "○",
  "●",
  "◉",
  "◎",
  "◬",
  "⏾",
  "⛧",
  "⛤",
];
const BOX_CHARS = { tl: "╔", tr: "╗", bl: "╚", br: "╝", h: "═", v: "║" };
const DARK_BOX = { tl: "╒", tr: "╕", bl: "╘", br: "╛", h: "═", v: "│" };
const RUNE_HEADER = [
  "V O I D",
  "S I G I L",
  "R I T U A L",
  "C H A N N E L",
  "C U R S E",
  "W R E C K",
];

export function sigil(text, density, rng = Math.random) {
  // Stage 1: cut up the text into fragments
  const sentences = text.split(/(?<=[.!?\n])\s*/);
  const fragments = [];

  if (density < 0.35) {
    for (const s of sentences) if (s.trim()) fragments.push(s.trim());
  } else if (density < 0.7) {
    for (const s of sentences) {
      const mid = Math.floor(s.length / 2);
      if (mid > 2 && rng() < 0.7) {
        const a = s.slice(0, mid).trim();
        const b = s.slice(mid).trim();
        if (a) fragments.push(a);
        if (b) fragments.push(b);
      } else if (s.trim()) {
        fragments.push(s.trim());
      }
    }
  } else {
    for (const s of sentences) {
      const words = s.split(/\s+/);
      const stripLen = Math.max(1, Math.floor(2 + rng() * 3));
      for (let i = 0; i < words.length; i += stripLen) {
        const chunk = words.slice(i, i + stripLen).join(" ");
        if (chunk.trim()) fragments.push(chunk.trim());
      }
    }
  }

  if (fragments.length < 2) return text;

  // Shuffle fragments
  for (let i = fragments.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [fragments[i], fragments[j]] = [fragments[j], fragments[i]];
  }

  // Decide line width from density
  const maxWidth = Math.max(20, Math.min(62, Math.floor(30 + density * 50)));

  // Stage 2: arrange into sigil shape
  if (density < 0.35) return whisperSigil(fragments, maxWidth, density, rng);
  if (density < 0.7) return invokedSigil(fragments, maxWidth, density, rng);
  return fullRitual(fragments, maxWidth, density, rng);
}

// ── Whisper sigil: centered fragments with sparse occult marks ─────
function whisperSigil(fragments, maxWidth, density, rng) {
  const lines = [];
  const mark = SIGIL_MARKS[Math.floor(rng() * 5)];
  lines.push(center(`${mark} ${mark} ${mark}`, maxWidth));

  for (const f of fragments) {
    // Wrap long fragments
    const wrapped = wrapText(f, maxWidth - 6);
    for (const w of wrapped) {
      const sigilMark =
        rng() < 0.2
          ? ` ${SIGIL_MARKS[Math.floor(rng() * SIGIL_MARKS.length)]} `
          : "   ";
      lines.push(sigilMark + center(w, maxWidth - 6) + sigilMark);
    }
  }

  lines.push(center(`${mark} ${mark} ${mark}`, maxWidth));
  return lines.join("\n");
}

// ── Invoked sigil: box-framed diamond arrangement ──────────────────
function invokedSigil(fragments, maxWidth, density, rng) {
  const lines = [];
  const box = density > 0.5 ? BOX_CHARS : DARK_BOX;
  const mark = SIGIL_MARKS[Math.floor(rng() * SIGIL_MARKS.length)];

  // Collect all words
  const words = fragments
    .join(" ")
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length < 3) return fragments.join(" ");

  // Build diamond shape: N lines, widths go up then down
  const diamondRows = Math.max(3, Math.min(15, Math.floor(maxWidth / 3)));
  const contentWidth = maxWidth - 4;

  // Top border
  lines.push(`${box.tl}${box.h.repeat(maxWidth - 2)}${box.tr}`);

  let wordIdx = 0;
  const diamondLines = [];

  for (let row = 0; row < diamondRows; row++) {
    // Width calculation: narrow -> wide -> narrow
    const t = row / (diamondRows - 1); // 0..1
    const rowWidth = Math.floor(4 + (contentWidth - 8) * Math.sin(t * Math.PI));
    const padding = Math.floor((contentWidth - rowWidth) / 2);

    // Pull words until we fill this row width
    let line = "";
    while (
      wordIdx < words.length &&
      line.length + words[wordIdx].length + 1 <= rowWidth
    ) {
      line += (line ? " " : "") + words[wordIdx];
      wordIdx++;
    }
    if (!line && wordIdx < words.length) {
      line = words[wordIdx].slice(0, rowWidth);
      wordIdx++;
    }

    const padded =
      " ".repeat(Math.max(0, padding)) +
      center(line, rowWidth) +
      " ".repeat(Math.max(0, contentWidth - rowWidth - padding));
    // Add sigil marks at edges
    const leftMark =
      row === 0 || row === diamondRows - 1 ? mark : rng() < 0.25 ? mark : " ";
    const rightMark =
      row === 0 || row === diamondRows - 1 ? mark : rng() < 0.25 ? mark : " ";
    diamondLines.push(`${box.v} ${leftMark}${padded}${rightMark} ${box.v}`);
  }

  lines.push(...diamondLines);

  // Bottom border
  lines.push(`${box.bl}${box.h.repeat(maxWidth - 2)}${box.br}`);

  return lines.join("\n");
}

// ── Full ritual: black metal sigil with rune header ────────────────
function fullRitual(fragments, maxWidth, density, rng) {
  const lines = [];
  const box = BOX_CHARS;
  const mark = SIGIL_MARKS[Math.floor(rng() * SIGIL_MARKS.length)];
  const header = RUNE_HEADER[Math.floor(rng() * RUNE_HEADER.length)];

  // Rune header with sigil marks
  const headerLine = `${mark} ${spaced(header, 2)} ${mark}`;
  lines.push(center(headerLine, maxWidth));
  lines.push(
    center(`${mark} `.repeat(Math.floor(maxWidth / 6)).trim(), maxWidth),
  );

  // Top border
  lines.push(`${box.tl}${box.h.repeat(maxWidth - 2)}${box.tr}`);

  // Split fragments into two interleaved streams
  const leftWords = [];
  const rightWords = [];
  const allWords = fragments
    .join(" ")
    .split(/\s+/)
    .filter((w) => w.length > 0);

  for (let i = 0; i < allWords.length; i++) {
    if (rng() < 0.5) leftWords.push(allWords[i]);
    else rightWords.push(allWords[i]);
  }

  // Interleave streams in ritual columns
  const colWidth = Math.floor((maxWidth - 7) / 2);
  const numRows = Math.min(
    28,
    Math.max(leftWords.length, rightWords.length) + 2,
  );
  let li = 0,
    ri = 0;

  for (let row = 0; row < numRows; row++) {
    let left = "",
      right = "";

    // Accumulate words for left column
    while (
      li < leftWords.length &&
      left.length + leftWords[li].length + 1 <= colWidth
    ) {
      left += (left ? " " : "") + leftWords[li];
      li++;
    }
    // Accumulate words for right column
    while (
      ri < rightWords.length &&
      right.length + rightWords[ri].length + 1 <= colWidth
    ) {
      right += (right ? " " : "") + rightWords[ri];
      ri++;
    }

    // Random sigil marks in the gutter
    const gutterMark =
      rng() < 0.3 ? SIGIL_MARKS[Math.floor(rng() * SIGIL_MARKS.length)] : "│";
    const gutter = ` ${gutterMark} `;

    const leftPadded = left.padEnd(colWidth);
    const rightPadded = right.padEnd(colWidth);

    // Occasionally replace a line with a rune row
    if (rng() < density * 0.15) {
      const runeLine = mark + box.h.repeat(Math.floor(maxWidth / 4)) + mark;
      lines.push(`${box.v} ${center(runeLine, maxWidth - 4)} ${box.v}`);
      continue;
    }

    lines.push(`${box.v} ${leftPadded}${gutter}${rightPadded} ${box.v}`);
  }

  // Bottom border
  lines.push(`${box.bl}${box.h.repeat(maxWidth - 2)}${box.br}`);

  // Closing sigil marks
  lines.push(
    center(`${mark} `.repeat(Math.floor(maxWidth / 6)).trim(), maxWidth),
  );

  return lines.join("\n");
}

// ── Helpers ─────────────────────────────────────────────────────────
function center(s, width) {
  const str = String(s);
  if (str.length >= width) return str.slice(0, width);
  const pad = width - str.length;
  const left = Math.floor(pad / 2);
  return " ".repeat(left) + str + " ".repeat(pad - left);
}

function wrapText(text, width) {
  if (text.length <= width) return [text];
  const lines = [];
  let remaining = text;
  while (remaining.length > width) {
    let breakAt = remaining.lastIndexOf(" ", width);
    if (breakAt < 0 || breakAt > width) breakAt = width;
    lines.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }
  if (remaining) lines.push(remaining);
  return lines.length ? lines : [text];
}

function spaced(s, n) {
  return [...s].join(" ".repeat(n));
}

// ===================================================================
// 11. MATRIX — green-screen terminal substitution
// ===================================================================
const MATRIX_CHARS = [
  "0",
  "1",
  "|",
  "/",
  "\\",
  "-",
  "_",
  "[",
  "]",
  "{",
  "}",
  "(",
  ")",
  "=",
  "+",
  "#",
  "*",
  "&",
  "%",
  "$",
  "@",
  "!",
  ";",
  ":",
  "<",
  ">",
];
const MATRIX_JAPANESE = [
  "日",
  "本",
  "語",
  "漢",
  "字",
  "電",
  "気",
  "回",
  "路",
  "零",
  "壱",
  "弐",
  "参",
  "式",
  "術",
]; // optional

export function matrix(text, density, rng = Math.random) {
  let out = "";
  const chars = [...text];

  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === "\n") {
      out += "\n";
      continue;
    }
    if (chars[i] === " ") {
      out += rng() < density * 0.3 ? "_" : " ";
      continue;
    }

    if (rng() < density) {
      // Matrix substitution
      if (rng() < 0.15 * density) {
        // Occasionally drop in a Japanese character for extra cyberpunk
        out += MATRIX_JAPANESE[Math.floor(rng() * MATRIX_JAPANESE.length)];
      } else {
        out += MATRIX_CHARS[Math.floor(rng() * MATRIX_CHARS.length)];
      }
    } else {
      out += chars[i];
    }
  }

  // At high density: intersperse vertical-feel newlines
  if (density > 0.6) {
    const lines = out.split("\n");
    const vertLines = [];
    for (const line of lines) {
      if (line.trim() && rng() < 0.4) {
        // Insert a matrix-style "rain" line between text
        const rainLen = Math.floor(3 + rng() * 8);
        let rain = "";
        for (let r = 0; r < rainLen; r++) {
          rain += MATRIX_CHARS[Math.floor(rng() * MATRIX_CHARS.length)];
        }
        vertLines.push(rain);
      }
      vertLines.push(line);
    }
    out = vertLines.join("\n");
  }

  return out;
}

// ===================================================================
// 12. DRIP — characters melting into block/pipe glyphs
// ===================================================================
const DRIP_CHARS = [
  "▼",
  "▾",
  "▿",
  "╱",
  "╲",
  "╳",
  "¦",
  "┊",
  "┋",
  "│",
  "╵",
  "╷",
  "╶",
  "╴",
  "▁",
  "▂",
  "▃",
  "▄",
  "▅",
  "▆",
  "▇",
];
const DRIP_SAFE = [
  "|",
  "_",
  "-",
  "=",
  "~",
  "^",
  "v",
  "V",
  "\\",
  "/",
  "'",
  ".",
  ":",
  "·",
];

export function drip(text, density, rng = Math.random) {
  const chars = [...text];
  const len = chars.length;

  // Find "drip sources" — positions where melt cascades from
  const dripSources = new Set();
  const sourceCount = Math.max(1, Math.floor(len * density * 0.3));
  for (let s = 0; s < sourceCount; s++) {
    dripSources.add(Math.floor(rng() * len));
  }

  // Build output: at drip sources, cascade downward
  const output = [...chars];
  const cascadeLen = Math.max(1, Math.floor(2 + density * 8));

  for (const src of dripSources) {
    // Cascade a melt from this source position downward (forward in text)
    for (let c = 0; c < cascadeLen && src + c < len; c++) {
      const pos = src + c;
      if (chars[pos] === "\n") break; // don't cross line boundaries
      if (pos === src) {
        // Source: heavy melt — block character
        output[pos] = DRIP_CHARS[Math.floor(rng() * DRIP_CHARS.length)];
      } else {
        // Cascade: get lighter as we go down
        const fade = 1 - c / cascadeLen;
        if (rng() < density * fade) {
          // Use lighter melt chars (pipe/dot-like) further from source
          const lightChars = DRIP_CHARS.slice(5); // ╱╲╳¦┊┋│ etc
          output[pos] = lightChars[Math.floor(rng() * lightChars.length)];
        }
      }
    }
  }

  // Also sprinkle random isolated drip marks
  for (let i = 0; i < len; i++) {
    if (
      output[i] === chars[i] &&
      chars[i] !== "\n" &&
      chars[i] !== " " &&
      rng() < density * 0.08
    ) {
      output[i] =
        DRIP_CHARS[Math.floor(rng() * Math.min(5, DRIP_CHARS.length))];
    }
  }

  return output.join("");
}

// ===================================================================
// UTILITY — Unicode rendering detection (raided from corrupt-js)
// ===================================================================
let _unicodeCache = null;
export function canRenderUnicode() {
  if (_unicodeCache !== null) return _unicodeCache;
  if (typeof document === "undefined") {
    _unicodeCache = false;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      _unicodeCache = false;
      return false;
    }
    ctx.font = "16px sans-serif";
    ctx.fillText("▓", 0, 16);
    const imageData = ctx.getImageData(0, 0, 16, 16);
    for (let i = 3; i < imageData.data.length; i += 4) {
      if (imageData.data[i] > 0) {
        _unicodeCache = true;
        return true;
      }
    }
    _unicodeCache = false;
    return false;
  } catch {
    _unicodeCache = false;
    return false;
  }
}

// ===================================================================
// EXPORTS
// ===================================================================

export const TEXT_EFFECTS = [
  "zalgo",
  "vaporwave",
  "mock",
  "scramble",
  "creep",
  "wide",
  "reverse",
  "leet",
  "cutup",
  "sigil",
  "matrix",
  "drip",
];

export function applyTextEffect(effect, text, density, rng) {
  switch (effect) {
    case "zalgo":
      return zalgo(text, density, rng);
    case "vaporwave":
      return vaporwave(text, density, rng);
    case "mock":
      return mock(text, density, rng);
    case "scramble":
      return scramble(text, density, rng);
    case "creep":
      return creep(text, density, rng);
    case "wide":
      return wide(text, density, rng);
    case "reverse":
      return reverse(text, density, rng);
    case "leet":
      return leet(text, density, rng);
    case "cutup":
      return cutup(text, density, rng);
    case "sigil":
      return sigil(text, density, rng);
    case "matrix":
      return matrix(text, density, rng);
    case "drip":
      return drip(text, density, rng);
    default:
      return text;
  }
}
