// ===================================================================
// textMangle.js — text corruption preset deck
// ===================================================================
// Like audioMangle.js, we provide a DECK of text corruption presets and
// let the cosmos pick + tune one (or two at high chaos). Each preset is
// a pure function (text, rnd, chaos) => { text, name }.
//
// Presets: zalgo, burroughs (cut-up), vaporwave, homoglyph, scramble,
//          leetspeak, stutter, static-noise, mirror-reverse.

// ── Zalgo ──────────────────────────────────────────────────────────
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

function zalgo(s, density, rnd) {
  if (density <= 0) return s;
  let out = "";
  for (const ch of s) {
    out += ch;
    if (ch === " " || ch === "\n") continue;
    const n = (rnd() * density * 14) | 0;
    for (let i = 0; i < n; i++) {
      const r = rnd();
      const pool = r < 0.45 ? ZALGO_UP : r < 0.9 ? ZALGO_DOWN : ZALGO_MID;
      out += pool[(rnd() * pool.length) | 0];
    }
  }
  return out;
}

// ── Burroughs cut-up — the William S. Burroughs technique ──────────
// Split text into chunks (words, lines, or sentences), shuffle segments,
// optionally overlay random fragments. The result is surreal collage prose.
function burroughs(s, chaos, rnd) {
  // Split into lines first, then each line into words
  const lines = s.split("\n");
  const result = [];

  for (const line of lines) {
    if (!line.trim()) {
      result.push("");
      continue;
    }

    // Split into word chunks of random size
    const words = line.split(/\s+/);
    if (words.length < 2) {
      result.push(line);
      continue;
    }

    const chunkSize = Math.max(
      1,
      Math.floor((1 - chaos * 0.8) * words.length * 0.3),
    );
    const chunks = [];
    for (let i = 0; i < words.length; i += chunkSize) {
      chunks.push(words.slice(i, Math.min(i + chunkSize, words.length)));
    }

    // Fisher-Yates shuffle
    for (let i = chunks.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [chunks[i], chunks[j]] = [chunks[j], chunks[i]];
    }

    // High chaos: inject random fragments from elsewhere in the text
    if (chaos > 0.5 && rnd() < chaos) {
      const allWords = s.split(/\s+/);
      const fragmentLen = 1 + Math.floor(rnd() * 4);
      const start = Math.floor(
        rnd() * Math.max(0, allWords.length - fragmentLen),
      );
      const fragment = allWords.slice(start, start + fragmentLen);
      const insertPos = Math.floor(rnd() * (chunks.length + 1));
      chunks.splice(insertPos, 0, fragment);
    }

    // High chaos: randomly delete some chunks for "torn" effect
    if (chaos > 0.65) {
      for (let i = chunks.length - 1; i >= 0; i--) {
        if (rnd() < chaos * 0.3) chunks.splice(i, 1);
      }
      if (!chunks.length) chunks.push(["[...]"]);
    }

    result.push(chunks.map((c) => c.join(" ")).join(" "));
  }

  // High chaos: swap entire lines
  if (chaos > 0.6 && lines.length > 2) {
    for (let i = result.length - 1; i > 0; i--) {
      if (rnd() < chaos * 0.4) {
        const j = Math.floor(rnd() * i);
        [result[i], result[j]] = [result[j], result[i]];
      }
    }
  }

  return result.join("\n");
}

// ── Vaporwave — fullwidth characters + aesthetic spacing ───────────
function vaporwave(s, chaos, rnd) {
  const fullwidthMap = {};
  const base = 0xff01;
  for (let c = 33; c <= 126; c++)
    fullwidthMap[String.fromCharCode(c)] = String.fromCodePoint(base + c - 33);
  // Space → ideographic space
  fullwidthMap[" "] = "\u3000";

  // High chaos puts spaces between every character
  const spacer = chaos > 0.5 ? (rnd() < 0.5 ? " " : "\u3000") : "";

  let out = "";
  for (const ch of s) {
    const fw = fullwidthMap[ch] || ch;
    out += fw;
    if (spacer && ch !== "\n") out += spacer;
  }

  // Sometimes add aesthetic brackets
  if (chaos > 0.4 && rnd() < chaos * 0.6) {
    const surrounds = [
      ["【", "】"],
      ["〖", "〗"],
      ["〔", "〕"],
      ["「", "」"],
      ["≪", "≫"],
    ];
    const [left, right] = surrounds[Math.floor(rnd() * surrounds.length)];
    out = left + " " + out + " " + right;
  }

  return out;
}

// ── Homoglyph substitution — replace Latin chars with lookalikes ───
const HOMOGLYPHS = {
  a: ["\u0430", "4", "@"],
  b: ["\u042C", "6", "8"],
  c: ["\u0441", "\u03F2", "("],
  d: ["\u0501", "\u0257"],
  e: ["\u0435", "3", "\u025B"],
  f: ["\u0192"],
  g: ["\u0261", "9", "6"],
  h: ["\u04BB", "#"],
  i: ["\u0456", "1", "|"],
  j: ["\u0458", "\u0378"],
  k: ["\u043A", "\u0138"],
  l: ["\u217C", "1", "|"],
  m: ["\u043C", "\u217F"],
  n: ["\u0578", "\u03B7", "\u03C0"],
  o: ["\u043E", "0", "\u03BF"],
  p: ["\u0440", "\u03C1"],
  q: ["\u051B"],
  r: ["\u0433", "\u0433"],
  s: ["\u0455", "5", "$"],
  t: ["\u0442", "7", "+"],
  u: ["\u03C5", "\u057D"],
  v: ["\u03BD", "\u0475"],
  w: ["\u051D", "\u0448"],
  x: ["\u0445", "\u00D7"],
  y: ["\u0443", "\u03B3"],
  z: ["\u1D22", "2"],
  A: ["\u0410", "\u0391", "4"],
  B: ["\u0412", "\u0392", "8"],
  C: ["\u0421", "\u2102", "("],
  D: ["\u13A0"],
  E: ["\u0415", "\u0395", "3"],
  F: ["\u03DC"],
  G: ["\u050C"],
  H: ["\u041D", "\u0397", "#"],
  I: ["\u0406", "1", "|"],
  J: ["\u0408", "\u0408"],
  K: ["\u041A", "\u039A"],
  L: ["\u216E", "1"],
  M: ["\u041C", "\u039C", "\u216F"],
  N: ["\u039D", "\u2C9A"],
  O: ["\u041E", "0", "\u039F"],
  P: ["\u0420", "\u03A1"],
  Q: ["\u051A", "0"],
  R: ["\u211E", "\u042F"],
  S: ["\u0405", "5", "$"],
  T: ["\u0422", "\u03A4", "7"],
  U: ["\u0548", "\u0474"],
  V: ["\u0474", "\u2164"],
  W: ["\u051C", "\u0428"],
  X: ["\u0425", "\u03A7", "\u00D7"],
  Y: ["\u04AE", "\u03A5", "\u03D2"],
  Z: ["\u2124", "2"],
  0: ["O", "\u039F"],
  1: ["I", "\u0406"],
  2: ["Z", "\u2124"],
  3: ["E", "\u0415"],
  4: ["A", "\u0410"],
  5: ["S", "\u0405"],
  6: ["b", "G"],
  7: ["T", "\u03A4"],
  8: ["B", "\u0412"],
  9: ["g", "\u0261"],
};

function homoglyph(s, chaos, rnd) {
  const p = chaos * 0.85; // max ~85% chance per eligible char
  let out = "";
  for (const ch of s) {
    const options = HOMOGLYPHS[ch];
    if (options && rnd() < p) {
      out += options[Math.floor(rnd() * options.length)];
    } else {
      out += ch;
    }
  }
  return out;
}

// ── Scramble — keep first/last letter, shuffle middle of each word ──
function scramble(s, chaos, rnd) {
  return s.replace(/\b\w{3,}\b/g, (word) => {
    if (rnd() > chaos) return word;
    const middle = word.slice(1, -1).split("");
    for (let i = middle.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [middle[i], middle[j]] = [middle[j], middle[i]];
    }
    // Avoid returning same word
    const result = word[0] + middle.join("") + word.slice(-1);
    return result === word ? scrambleWord(word, rnd) : result;
  });
}

function scrambleWord(word, rnd) {
  const chars = word.split("");
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

// ── Leetspeak ──────────────────────────────────────────────────────
const LEET_MAP = {
  a: ["4", "@"],
  b: ["8", "13"],
  c: ["(", "["],
  d: ["|)", "|]"],
  e: ["3"],
  f: ["|=", "ph"],
  g: ["6", "9"],
  h: ["#", "|-|"],
  i: ["1", "!"],
  j: ["]", "_|"],
  k: ["|<", "|{"],
  l: ["1", "|_"],
  m: ["/\\/\\", "|v|"],
  n: ["/\\/", "|\\|"],
  o: ["0"],
  p: ["|*", "|o"],
  q: ["0_", "()_"],
  r: ["2", "|2"],
  s: ["5", "$"],
  t: ["7", "+"],
  u: ["|_|", "(_)"],
  v: ["\\/"],
  w: ["\\/\\/", "vv"],
  x: ["><", "}{"],
  y: ["`/", "'/"],
  z: ["2", "7_"],
};

function leetspeak(s, chaos, rnd) {
  const p = chaos * 0.9;
  let out = "";
  for (const ch of s) {
    const options = LEET_MAP[ch.toLowerCase()];
    if (options && rnd() < p) {
      const pick = options[Math.floor(rnd() * options.length)];
      out += ch === ch.toUpperCase() ? pick.toUpperCase() : pick;
    } else {
      out += ch;
    }
  }
  return out;
}

// ── Stutter — repeat characters/words glitch-style ─────────────────
function stutter(s, chaos, rnd) {
  const lines = s.split("\n");
  const result = [];
  for (const line of lines) {
    if (!line.trim()) {
      result.push("");
      continue;
    }
    let out = "";
    const words = line.split(/\s+/);
    for (const word of words) {
      if (rnd() < chaos * 0.15) {
        // stutter a word by repeating its first syllable-ish
        const cut = Math.max(1, Math.floor(word.length * (0.3 + rnd() * 0.3)));
        const repeats = 1 + Math.floor(rnd() * 2);
        out += (word.slice(0, cut) + "-").repeat(repeats) + word + " ";
      } else if (rnd() < chaos * 0.08) {
        // character-level stutter
        let stuttered = "";
        for (const ch of word) {
          stuttered += ch;
          if (rnd() < chaos * 0.12) stuttered += ch + ch;
        }
        out += stuttered + " ";
      } else {
        out += word + " ";
      }
    }
    result.push(out.trim());
  }
  return result.join("\n");
}

// ── Static noise — insert random garbage characters ─────────────────
const STATIC_CHARS =
  "!@#$%^&*()_+-=[]{}|;':\",./<>?`~\\\u2591\u2592\u2593\u2588\u00AC\u00B1\u00D7\u00F7\u2020\u2021";
function staticNoise(s, chaos, rnd) {
  if (chaos < 0.2) return s;
  let out = "";
  for (const ch of s) {
    out += ch;
    if (ch === "\n") continue;
    if (rnd() < chaos * 0.2) {
      out += STATIC_CHARS[Math.floor(rnd() * STATIC_CHARS.length)];
    }
  }

  // Sometimes insert whole lines of static at random points
  if (chaos > 0.5 && rnd() < chaos * 0.5) {
    const lines = out.split("\n");
    const staticLine = Array.from(
      { length: 4 + Math.floor(rnd() * 20) },
      () => STATIC_CHARS[Math.floor(rnd() * STATIC_CHARS.length)],
    ).join("");
    const pos = Math.floor(rnd() * (lines.length + 1));
    lines.splice(pos, 0, staticLine);
    out = lines.join("\n");
  }

  return out;
}

// ── Mirror — reverse text segments ─────────────────────────────────
function mirror(s, chaos, rnd) {
  const lines = s.split("\n");
  const result = [];
  for (const line of lines) {
    if (rnd() < chaos * 0.4) {
      // Reverse entire line
      result.push([...line].reverse().join(""));
    } else if (rnd() < chaos * 0.3) {
      // Reverse words within line
      result.push(
        line
          .split(/\s+/)
          .map((w) => [...w].reverse().join(""))
          .join(" "),
      );
    } else if (rnd() < chaos * 0.2 && line.length > 5) {
      // Split at random point, reverse order of halves
      const cut = Math.floor(line.length * (0.3 + rnd() * 0.4));
      result.push(line.slice(cut) + line.slice(0, cut));
    } else {
      result.push(line);
    }
  }

  // High chaos: reverse order of lines
  if (chaos > 0.7 && rnd() < chaos * 0.6) {
    result.reverse();
  }

  return result.join("\n");
}

// ── Repetition — lines repeat like a broken record ─────────────────
function repetition(s, chaos, rnd) {
  const lines = s.split("\n");
  const result = [];
  for (const line of lines) {
    if (!line.trim()) {
      result.push("");
      continue;
    }
    const repeats = rnd() < chaos ? 1 + Math.floor(rnd() * 3) : 1;
    for (let r = 0; r < repeats; r++) {
      if (r > 0 && rnd() < chaos * 0.5) {
        // Corrupt the repeated line slightly
        result.push(line + (rnd() < 0.5 ? "..." : " (again)"));
      } else {
        result.push(line);
      }
    }
  }
  return result.join("\n");
}

// ── THE PRESET DECK ────────────────────────────────────────────────
// Two families, so stacking never ruins a legible rearrangement with
// symbol-noise soup: REARRANGE presets stay readable (words/lines move,
// nothing is replaced with garbage glyphs); NOISE presets inject/replace
// characters. A stacked second preset is always drawn from the SAME
// family as the first — "burroughs cut-up+scrambled" stays legible,
// "static+zalgo" still goes full chaos, but "burroughs cut-up+static"
// (readable collage drowned in symbol noise) can no longer happen.
const REARRANGE = [
  (rnd, chaos) => ({
    name: "burroughs cut-up",
    fn: (s) => burroughs(s, chaos, rnd),
  }),
  (rnd, chaos) => ({
    name: "scrambled",
    fn: (s) => scramble(s, chaos, rnd),
  }),
  (rnd, chaos) => ({
    name: "stutter",
    fn: (s) => stutter(s, chaos, rnd),
  }),
  (rnd, chaos) => ({
    name: "mirrored",
    fn: (s) => mirror(s, chaos, rnd),
  }),
  (rnd, chaos) => ({
    name: "repeating",
    fn: (s) => repetition(s, chaos, rnd),
  }),
];

const NOISE = [
  (rnd, chaos) => ({
    name: "zalgo",
    fn: (s) => zalgo(s, Math.min(1, chaos + 0.15), rnd),
  }),
  (rnd, chaos) => ({
    name: "vaporwave",
    fn: (s) => vaporwave(s, chaos, rnd),
  }),
  (rnd, chaos) => ({
    name: "homoglyph",
    fn: (s) => homoglyph(s, chaos, rnd),
  }),
  (rnd, chaos) => ({
    name: "leetspeak",
    fn: (s) => leetspeak(s, chaos, rnd),
  }),
  (rnd, chaos) => ({
    name: "static",
    fn: (s) => staticNoise(s, chaos, rnd),
  }),
];

const PRESETS = [...REARRANGE, ...NOISE];
// [start, end) index range within PRESETS for whichever family idx falls in.
function familyRange(idx) {
  return idx < REARRANGE.length
    ? [0, REARRANGE.length]
    : [REARRANGE.length, PRESETS.length];
}

/**
 * Mangle text using a cosmos-picked preset. At high chaos, a second preset
 * may be stacked on top.
 *
 * @param {string} raw - the original text
 * @param {{ rnd: Function, chaos: number }} opts
 * @returns {{ text: string, note: string }}
 */
export function mangleText(raw, { rnd, chaos } = {}) {
  if (!raw.trim()) return { text: raw, note: "untouched" };

  // Draw presets until one actually changes the text — at low chaos some
  // presets can no-op, and a curse that does nothing isn't a curse.
  let idx = Math.floor(rnd() * PRESETS.length);
  let preset = PRESETS[idx](rnd, chaos);
  let text = preset.fn(raw);
  for (let guard = 0; text === raw && guard < 6; guard++) {
    idx = Math.floor(rnd() * PRESETS.length);
    preset = PRESETS[idx](rnd, chaos);
    text = preset.fn(raw);
  }
  let note = preset.name;

  // High chaos: stack a second preset — genuinely different from the first,
  // but drawn from the SAME family (rearrange vs noise) so a legible
  // collage never gets buried under symbol noise, and pure noise can still
  // stack noise-on-noise for full chaos.
  if (chaos > 0.6 && rnd() < chaos) {
    const [start, end] = familyRange(idx);
    if (end - start > 1) {
      let secondIdx = start + Math.floor(rnd() * (end - start - 1));
      if (secondIdx >= idx) secondIdx++;
      const second = PRESETS[secondIdx](rnd, chaos);
      text = second.fn(text);
      note = `${preset.name}+${second.name}`;
    }
  }

  return { text, note };
}
