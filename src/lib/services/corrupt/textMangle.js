// ===================================================================
// textMangle.js — literary, occult & signal-rot text corruption deck
// ===================================================================
// Seed-locked & chaos-calibrated: dragging the slider smoothly escalates
// the active text ritual from subtle uncanny drift to full transmission
// breakdown, while "re-curse" deals a fresh preset/arrangement.

import { forkRng } from "./entropy.js";

export const TEXT_CHANNELS = [
  { id: "wild", label: "◎ wild" },
  { id: "cutup", label: "✂ cut-up" },
  { id: "redacted", label: "█ redacted" },
  { id: "occult", label: "⛧ grimoire" },
  { id: "intercept", label: "≋ shortwave" },
];

// ── 1. WILLIAM S. BURROUGHS SCISSOR & TAPE CUT-UP ──────────────────
// Cuts prose along syntactic hinges (conjunctions, prepositions, punctuation)
// into 2..6-word paper strips so recombined clauses hallucinate new grammar
// instead of degenerating into unreadable word-salad.
const HINGE_RE =
  /^(and|but|or|nor|yet|so|while|when|where|into|through|under|over|across|behind|between|without|within|beneath|against|before|after|until|because|that|which|whose|from|with|upon|toward|around)$/i;

function sliceIntoPaperStrips(text, chaos, rnd) {
  // Normalize whitespace while remembering paragraph breaks
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 3) return [tokens.join(" ")];

  const minWords = chaos > 0.7 ? 2 : 3;
  const maxWords = chaos > 0.7 ? 4 : chaos > 0.35 ? 6 : 8;

  const strips = [];
  let buf = [];

  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    const prevEndedPunct =
      buf.length > 0 && /[,.;:!?—–-]$/.test(buf[buf.length - 1]);
    const isHinge =
      buf.length >= minWords && HINGE_RE.test(w.replace(/\W/g, ""));
    const hitMax =
      buf.length >= minWords + Math.floor(rnd() * (maxWords - minWords + 1));

    if (buf.length >= minWords && (prevEndedPunct || isHinge || hitMax)) {
      strips.push(buf.join(" "));
      buf = [w];
    } else {
      buf.push(w);
    }
  }
  if (buf.length) {
    if (buf.length === 1 && strips.length > 0) {
      strips[strips.length - 1] += " " + buf[0];
    } else {
      strips.push(buf.join(" "));
    }
  }

  // If short input yielded only 1 strip, cut it in half
  if (strips.length < 2 && tokens.length >= 2) {
    const mid = Math.ceil(tokens.length / 2);
    return [tokens.slice(0, mid).join(" "), tokens.slice(mid).join(" ")];
  }
  return strips;
}

function burroughsCutup(raw, chaos, rnd) {
  const strips = sliceIntoPaperStrips(raw, chaos, rnd);
  if (strips.length < 2) return raw;

  // Quartered-page cut-up: swap a chaos-scaled fraction of strips so low chaos
  // feels subtly rearranged and high chaos goes full Nova Express tape splice.
  const working = [...strips];
  const swaps = Math.max(1, Math.round(working.length * (0.25 + chaos * 0.85)));
  for (let s = 0; s < swaps; s++) {
    const a = Math.floor(rnd() * working.length);
    let b = Math.floor(rnd() * working.length);
    if (b === a) b = (a + 1) % working.length;
    const tmp = working[a];
    working[a] = working[b];
    working[b] = tmp;
  }

  // Extract 2 haunting 2-3 word motifs from the text itself as tape-loop echoes
  const contentWords = raw
    .split(/\s+/)
    .map((w) => w.replace(/^[^\w]+|[^\w]+$/g, ""))
    .filter((w) => w.length >= 4);

  const makeMotif = () => {
    if (contentWords.length < 2) return null;
    const idx = Math.floor(rnd() * (contentWords.length - 1));
    return `${contentWords[idx]} ${contentWords[idx + 1]}`.toLowerCase();
  };
  const motifA = makeMotif();
  const motifB = makeMotif();

  // Assemble with Burroughsian splice cadence & line breaks
  const SEAMS = [" / ", " — ", " … ", " // "];
  const outLines = [];
  let currentLine = "";
  const stripsPerLine = chaos > 0.65 ? 2 : 3;

  let countInLine = 0;
  for (let i = 0; i < working.length; i++) {
    let chunk = working[i].trim();
    if (!chunk) continue;

    // Mid-to-high chaos: rub out trailing punctuation so clauses bleed together
    if (chaos > 0.35 && rnd() < 0.65) {
      chunk = chunk.replace(/[.,;:]+$/, "");
    }

    // Tape-loop echo injection from the text's own vocabulary
    if (chaos > 0.45 && motifA && i > 0 && rnd() < chaos * 0.28) {
      const m = rnd() < 0.5 ? motifA : motifB || motifA;
      chunk += rnd() < 0.5 ? ` — (${m}…)` : ` [${m.toUpperCase()}]`;
    }

    if (!currentLine) {
      currentLine = chunk;
    } else if (chaos > 0.3 && rnd() < 0.25 + chaos * 0.45) {
      const seam = SEAMS[Math.floor(rnd() * SEAMS.length)];
      currentLine += seam + chunk;
    } else {
      currentLine += " " + chunk;
    }

    countInLine++;
    if (countInLine >= stripsPerLine) {
      outLines.push(currentLine);
      currentLine = "";
      countInLine = 0;
    }
  }
  if (currentLine) outLines.push(currentLine);

  return outLines.join("\n\n");
}

// ── 2. BRION GYSIN FOLD-IN (Vertical Two-Page Splice) ──────────────
// Splits text into Sheet A (top half) and Sheet B (bottom half), folds each
// vertically down the center, and splices left-half A into right-half B.
function gysinFoldIn(raw, chaos, rnd) {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  if (words.length < 4) return burroughsCutup(raw, chaos, rnd);

  // Build uniform ~7-9 word lines so we have two pages to fold together
  const lineWords = Math.max(4, Math.round(9 - chaos * 3));
  const allLines = [];
  for (let i = 0; i < words.length; i += lineWords) {
    allLines.push(words.slice(i, i + lineWords));
  }
  if (allLines.length < 2) {
    const mid = Math.ceil(words.length / 2);
    allLines.length = 0;
    allLines.push(words.slice(0, mid), words.slice(mid));
  }

  const half = Math.ceil(allLines.length / 2);
  const sheetA = allLines.slice(0, half);
  const sheetB = allLines.slice(half);
  if (!sheetB.length) sheetB.push([...sheetA[0]].reverse());

  // Optional row shift on Sheet B determined by rnd + chaos
  const offset = Math.max(1, Math.floor(rnd() * sheetB.length));
  const showSeam = chaos > 0.45;
  const twinColumn = chaos > 0.78 && words.length >= 16;

  const folded = [];
  for (let i = 0; i < sheetA.length; i++) {
    const rowA = sheetA[i];
    const rowB = sheetB[(i + offset) % sheetB.length];

    const cutA = Math.max(
      1,
      Math.min(
        rowA.length - 1 || 1,
        Math.round(rowA.length * (0.4 + rnd() * 0.25)),
      ),
    );
    const cutB = Math.floor(rowB.length * (0.35 + rnd() * 0.25));

    const leftHalf = rowA
      .slice(0, cutA)
      .join(" ")
      .replace(/[,.;:]+$/, "");
    const rightHalf = rowB.slice(cutB).join(" ");

    if (twinColumn) {
      const colW = 24;
      folded.push(
        `${leftHalf.slice(0, colW).padEnd(colW)} ⋮ ${rightHalf.slice(0, colW)}`,
      );
    } else if (showSeam && rnd() < chaos * 0.65) {
      folded.push(`${leftHalf} ⋮ ${rightHalf}`);
    } else {
      folded.push(`${leftHalf} ${rightHalf}`);
    }

    // Interleave the inverse fold so no words vanish into nothingness
    if (i < sheetB.length && (chaos < 0.7 || rnd() < 0.65)) {
      const invLeft = rowB
        .slice(0, Math.max(1, cutB))
        .join(" ")
        .replace(/[,.;:]+$/, "");
      const invRight = rowA.slice(cutA).join(" ");
      if (invLeft && invRight) {
        if (twinColumn) {
          const colW = 24;
          folded.push(
            `${invLeft.slice(0, colW).padEnd(colW)} ⋮ ${invRight.slice(0, colW)}`,
          );
        } else {
          folded.push(
            showSeam && rnd() < chaos * 0.45
              ? `${invLeft} ⋮ ${invRight}`
              : `${invLeft} ${invRight}`,
          );
        }
      }
    }
  }

  return folded.join("\n");
}

// ── 3. PUNK RANSOM CUT-OUT COLLAGE ─────────────────────────────────
// Clipped magazine / zine ransom headline collage + phrase swaps.
const RANSOM_WRAPS = [
  ["[", "]"],
  ["【", "】"],
  ["⌈", "⌋"],
  ["«", "»"],
  ["░", "░"],
];

function ransomCollage(raw, chaos, rnd) {
  const base = chaos > 0.35 ? burroughsCutup(raw, chaos * 0.75, rnd) : raw;
  return base.replace(/\b([A-Za-z]{2,})\b/g, (word) => {
    const roll = rnd();
    if (roll > 0.22 + chaos * 0.62) return word;
    const style = rnd();
    if (style < 0.32) {
      const [l, r] = RANSOM_WRAPS[Math.floor(rnd() * RANSOM_WRAPS.length)];
      return `${l}${word.toUpperCase()}${r}`;
    }
    if (style < 0.62) {
      // Alternating clipped ransom casing
      let mixed = "";
      for (let i = 0; i < word.length; i++) {
        mixed += i % 2 === 0 ? word[i].toUpperCase() : word[i].toLowerCase();
      }
      return mixed;
    }
    if (style < 0.84) {
      return `_${word.toLowerCase()}_`;
    }
    return [...word.toUpperCase()].join(" ");
  });
}

// ── 4. BLACKOUT DOSSIER / ERASURE POETRY ───────────────────────────
// CIA FOIA declassified leak meets erasure poetry: redacts stretches of filler
// with solid █ blocks while sparing evocative anchor words so a haunting new
// sentence emerges out of the black bars.
const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "is",
  "was",
  "are",
  "were",
  "be",
  "been",
  "to",
  "of",
  "in",
  "for",
  "on",
  "with",
  "at",
  "by",
  "this",
  "that",
  "it",
  "as",
  "from",
  "or",
  "have",
  "has",
  "had",
]);

function blackoutPoetry(raw, chaos, rnd) {
  const STAMPS = [
    "[DECLASSIFIED // EYES ONLY]",
    "[REDACTED — FILE 09-VOID]",
    "[SECTION EXCISED BY CENSOR]",
    "[CLEARANCE: ULTRA // STATIC]",
  ];
  const redactRate = 0.22 + chaos * 0.56; // keeps ~22..45% words alive even at max!

  const lines = raw.split("\n");
  const out = [];
  if (chaos > 0.45) {
    out.push(STAMPS[Math.floor(rnd() * STAMPS.length)]);
    out.push("");
  }

  let sinceSurvivor = 0;
  for (const line of lines) {
    if (!line.trim()) {
      out.push("");
      continue;
    }
    const parts = line.split(/(\s+)/);
    let built = "";
    for (const part of parts) {
      if (/^\s+$/.test(part) || !part) {
        built += part;
        continue;
      }
      const clean = part.replace(/\W/g, "").toLowerCase();
      const trailingPunct = (part.match(/[.,!?;:]+$/) || [""])[0];
      const isVivid = clean.length >= 5 && !STOP_WORDS.has(clean);
      // Guarantee rhythmic poetic survivors so whole paragraphs never turn solid black
      const forceKeep = sinceSurvivor >= Math.round(5 - chaos * 1.5);
      const odds = isVivid ? redactRate * 0.72 : redactRate * 1.12;

      if (!forceKeep && rnd() < odds) {
        const barLen = Math.max(2, part.length - trailingPunct.length);
        built += "█".repeat(barLen) + trailingPunct;
        sinceSurvivor++;
      } else {
        built += part;
        sinceSurvivor = 0;
      }
    }
    out.push(built);
  }

  return out.join("\n");
}

// ── 5. OCCULT GRIMOIRE SIGIL (Rescued & Upgraded from playground!) ─
const SIGIL_MARKS = ["†", "‡", "◈", "⬥", "◆", "◇", "◉", "◎", "◬", "⛧", "⛤"];
const BOX_DOUBLE = { tl: "╔", tr: "╗", bl: "╚", br: "╝", h: "═", v: "║" };
const BOX_SINGLE = { tl: "╒", tr: "╕", bl: "╘", br: "╛", h: "═", v: "│" };
const RUNE_HEADERS = [
  "V O I D   T R A N S M I S S I O N",
  "S I G I L   O F   S T A T I C",
  "T H I R D   M I N D   R I T U A L",
  "C H A N N E L   O P E N",
];

function charsOf(s) {
  return Array.from(String(s).replace(/[\r\t]/g, " "));
}

function sliceCols(s, max) {
  const arr = charsOf(s);
  return arr.length <= max ? arr.join("") : arr.slice(0, max).join("");
}

function padCols(s, width) {
  const arr = charsOf(s);
  if (arr.length >= width) return arr.slice(0, width).join("");
  return arr.join("") + " ".repeat(width - arr.length);
}

function centerPad(s, width) {
  const arr = charsOf(s);
  if (arr.length >= width) return arr.slice(0, width).join("");
  const pad = width - arr.length;
  const left = Math.floor(pad / 2);
  return " ".repeat(left) + arr.join("") + " ".repeat(pad - left);
}

function grimoireSigil(raw, chaos, rnd) {
  const safeChaos = Math.max(0, Math.min(1, Number.isFinite(chaos) ? chaos : 0.4));
  const strips = sliceIntoPaperStrips(raw, safeChaos, rnd);
  // Shuffle strips
  for (let i = strips.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [strips[i], strips[j]] = [strips[j], strips[i]];
  }
  const words = strips.join(" ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return raw;

  const mark = SIGIL_MARKS[Math.floor(rnd() * SIGIL_MARKS.length)];
  const mark2 = SIGIL_MARKS[Math.floor(rnd() * SIGIL_MARKS.length)];
  // 47 cols guarantees exact symmetry across all 3 stages:
  // Stage 1: 1 + 1 + 43 + 1 + 1 = 47
  // Stage 2: 1 + 1 + 1 + 41 + 1 + 1 + 1 = 47
  // Stage 3: 1 + 1 + 20 + 1 + 1 + 1 + 20 + 1 + 1 = 47
  const width = 47;

  if (safeChaos < 0.36) {
    // Stage 1: Whisper Incantation — centered verses with occult glyphs
    const lines = [centerPad(`${mark}   ${mark}   ${mark}`, width), ""];
    let idx = 0;
    while (idx < words.length && lines.length < 26) {
      let row = "";
      const rowCap = 24 + Math.floor(rnd() * 14);
      while (
        idx < words.length &&
        charsOf(row).length + charsOf(words[idx]).length + (row ? 1 : 0) <= rowCap
      ) {
        row += (row ? " " : "") + words[idx++];
      }
      if (!row && idx < words.length) row = sliceCols(words[idx++], rowCap);
      const edge = rnd() < 0.3 ? mark : " ";
      lines.push(`${edge} ${centerPad(row, width - 4)} ${edge}`);
    }
    lines.push("", centerPad(`${mark}   ${mark}   ${mark}`, width));
    return lines.join("\n");
  }

  if (safeChaos < 0.72) {
    // Stage 2: Diamond Talisman Box
    const box = BOX_SINGLE;
    const inner = width - 4;
    const rows = Math.max(5, Math.min(15, Math.ceil(words.length / 2.6)));
    const lines = [`${box.tl}${box.h.repeat(width - 2)}${box.tr}`];
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const t = rows === 1 ? 0.5 : r / (rows - 1);
      const span = Math.max(
        8,
        Math.floor(8 + (inner - 10) * Math.sin(t * Math.PI)),
      );
      let chunk = "";
      while (
        idx < words.length &&
        charsOf(chunk).length + charsOf(words[idx]).length + (chunk ? 1 : 0) <= span
      ) {
        chunk += (chunk ? " " : "") + words[idx++];
      }
      if (!chunk && idx < words.length) chunk = sliceCols(words[idx++], span);
      if (!chunk && idx >= words.length) {
        chunk = r === rows - 1 ? `${mark} ${mark}` : words[r % words.length];
      }
      const centered = centerPad(chunk, inner - 2);
      const g = r === 0 || r === rows - 1 ? mark : rnd() < 0.25 ? mark : " ";
      lines.push(`${box.v} ${g}${centered}${g} ${box.v}`);
    }
    lines.push(`${box.bl}${box.h.repeat(width - 2)}${box.br}`);
    return lines.join("\n");
  }

  // Stage 3: Twin-Pillar Grimoire Ritual (escalates with altar seal at max chaos)
  const box = BOX_DOUBLE;
  const header = RUNE_HEADERS[Math.floor(rnd() * RUNE_HEADERS.length)];
  const colW = Math.floor((width - 7) / 2); // 20
  const leftPool = [];
  const rightPool = [];
  if (words.length === 1) {
    leftPool.push(words[0]);
    rightPool.push(words[0].split("").reverse().join(""));
  } else {
    words.forEach((w, i) => (i % 2 === 0 ? leftPool.push(w) : rightPool.push(w)));
  }

  const lines = [
    centerPad(`${mark} ${header} ${mark}`, width),
    `${box.tl}${box.h.repeat(width - 2)}${box.tr}`,
  ];

  const isMaxChaos = safeChaos >= 0.85;
  let li = 0;
  let ri = 0;
  let guard = 0;
  while ((li < leftPool.length || ri < rightPool.length) && guard++ < 22) {
    let lStr = "";
    let rStr = "";
    while (
      li < leftPool.length &&
      charsOf(lStr).length + charsOf(leftPool[li]).length + (lStr ? 1 : 0) <= colW
    ) {
      lStr += (lStr ? " " : "") + leftPool[li++];
    }
    if (!lStr && li < leftPool.length) lStr = sliceCols(leftPool[li++], colW);

    while (
      ri < rightPool.length &&
      charsOf(rStr).length + charsOf(rightPool[ri]).length + (rStr ? 1 : 0) <= colW
    ) {
      rStr += (rStr ? " " : "") + rightPool[ri++];
    }
    if (!rStr && ri < rightPool.length) rStr = sliceCols(rightPool[ri++], colW);

    if (isMaxChaos && !lStr && words.length > 0) {
      lStr = sliceCols(`${mark} ${words[guard % words.length]}`, colW);
    }
    if (isMaxChaos && !rStr && words.length > 0) {
      rStr = sliceCols(`${words[(guard + 1) % words.length]} ${mark2}`, colW);
    }

    const gutter =
      rnd() < (isMaxChaos ? 0.55 : 0.35)
        ? SIGIL_MARKS[Math.floor(rnd() * SIGIL_MARKS.length)]
        : "│";
    lines.push(
      `${box.v} ${padCols(lStr, colW)} ${gutter} ${padCols(rStr, colW)} ${box.v}`,
    );
  }

  if (isMaxChaos) {
    const halfBar = box.h.repeat(colW + 2);
    lines.push(`╠${halfBar}╬${halfBar}╣`);
    const seal = `${mark}  ${mark2}  A N N I H I L A T I O N  ${mark2}  ${mark}`;
    lines.push(`${box.v} ${centerPad(seal, width - 4)} ${box.v}`);
  }

  lines.push(`${box.bl}${box.h.repeat(width - 2)}${box.br}`);
  return lines.join("\n");
}

// ── 6. ERGODIC DRIFT (House of Leaves Spatial Marginalia) ──────────
const FOOTNOTES = [
  "¹ Manuscript water-damaged; three lines illegible.",
  "² Audio tape stops abruptly here; 14s of 60Hz hum follows.",
  "³ Crossed out in blue pencil by unknown hand.",
  "⁴ Cf. Appendix C (missing from archive).",
  "⁵ Echoed verbatim on the reverse side of the page.",
];

function strikeWord(w) {
  return [...w].map((c) => c + "\u0336").join("");
}

function ergodicDrift(raw, chaos, rnd) {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return raw;

  const lines = [];
  const notesUsed = [];
  let idx = 0;
  let step = 0;

  while (idx < words.length) {
    const chunkLen = Math.max(2, Math.round(7 - chaos * 4 + rnd() * 3));
    const slice = words.slice(idx, idx + chunkLen);
    idx += chunkLen;

    const mutated = slice.map((w) => {
      if (rnd() < chaos * 0.16 && w.length > 3) return strikeWord(w);
      if (rnd() < chaos * 0.1 && notesUsed.length < FOOTNOTES.length) {
        const n = notesUsed.length;
        notesUsed.push(FOOTNOTES[n]);
        return `${w}${"¹²³⁴⁵"[n]}`;
      }
      return w;
    });

    // Spatial staircase drift across the page
    const indent = Math.max(
      0,
      Math.round(
        (Math.sin(step * 0.75 + rnd() * 0.8) * 0.5 + 0.5) * (4 + chaos * 26),
      ),
    );
    lines.push(" ".repeat(indent) + mutated.join(" "));
    if (chaos > 0.6 && rnd() < 0.25) lines.push("");
    step++;
  }

  if (notesUsed.length > 0) {
    lines.push("", "─".repeat(28));
    for (const fn of notesUsed) lines.push(fn);
  }
  return lines.join("\n");
}

// ── 7. UVB-76 SHORTWAVE NUMBER STATION INTERCEPT ───────────────────
const PHONETICS = [
  "NOVEMBER",
  "ZULU",
  "SIERRA",
  "ECHO",
  "XRAY",
  "DELTA",
  "KILO",
  "TANGO",
];

function shortwaveIntercept(raw, chaos, rnd) {
  const freq = (3820 + Math.floor(rnd() * 5400)).toFixed(1);
  const words = raw.trim().split(/\s+/).filter(Boolean);
  const out = [`[INTERCEPT ${freq} kHz · USB · S9+10dB]`];

  let line = [];
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    // Static carrier fade nibbling characters
    if (rnd() < chaos * 0.35 && w.length > 2) {
      const pos = Math.floor(rnd() * w.length);
      const gl = "░▒▓"[Math.floor(rnd() * 3)];
      w = w.slice(0, pos) + gl + w.slice(pos + 1);
    }
    line.push(w);

    // Inject 5-digit Cold War cipher group
    if (rnd() < 0.06 + chaos * 0.18) {
      const group = String(Math.floor(10000 + rnd() * 89999));
      line.push(group);
    }

    if (line.length >= 7) {
      out.push(line.join(" "));
      line = [];
      if (chaos > 0.45 && rnd() < chaos * 0.35) {
        const call = PHONETICS[Math.floor(rnd() * PHONETICS.length)];
        const g1 = String(Math.floor(10000 + rnd() * 89999));
        const g2 = String(Math.floor(10000 + rnd() * 89999));
        out.push(`░░ ${call} · ${g1} ${g2} ░░`);
      }
    }
  }
  if (line.length) out.push(line.join(" "));
  if (chaos > 0.5) out.push("[CARRIER LOST ▓▓▒░░]");
  return out.join("\n");
}

// ── 8. TYPEWRITER ROT & INK DRIP (Rescued & Upgraded!) ─────────────
const DRIP_HEAVY = ["▼", "▾", "▓", "▒", "▄"];
const DRIP_LIGHT = ["┊", "┋", "│", "╵", "·", ":"];

function typewriterRot(raw, chaos, rnd) {
  const chars = [...raw];
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === "\n" || ch === " ") {
      out.push(ch);
      continue;
    }
    const r = rnd();
    if (r < chaos * 0.12) {
      // Stuck mechanical key double-strike
      out.push(`${ch}-${ch}`);
    } else if (r < chaos * 0.24) {
      // Ink drip glyph
      const pool = rnd() < 0.4 ? DRIP_HEAVY : DRIP_LIGHT;
      out.push(ch + pool[Math.floor(rnd() * pool.length)]);
    } else if (r < chaos * 0.34) {
      // Faded dry ribbon
      out.push(rnd() < 0.5 ? "." : "_");
    } else {
      out.push(ch);
    }
  }
  return out.join("");
}

// ── 9. PHANTOM TAPE ECHO (Groove Lock & Parenthetical Trails) ──────
function phantomEcho(raw, chaos, rnd) {
  const lines = raw.split("\n");
  const out = [];
  for (const line of lines) {
    if (!line.trim()) {
      out.push("");
      continue;
    }
    const words = line.trim().split(/\s+/);
    const built = [];
    for (const w of words) {
      built.push(w);
      const clean = w.replace(/\W/g, "");
      if (clean.length >= 5 && rnd() < 0.08 + chaos * 0.24) {
        const tail1 = clean
          .slice(Math.floor(clean.length * 0.35))
          .toLowerCase();
        const tail2 = clean.slice(Math.floor(clean.length * 0.6)).toLowerCase();
        built.push(chaos > 0.5 ? `(${tail1}… ${tail2}…)` : `(${tail1}…)`);
      }
    }
    const rendered = built.join(" ");
    out.push(rendered);
    if (chaos > 0.55 && rnd() < chaos * 0.3) {
      const ghost = words.slice(-Math.min(4, words.length)).join(" ");
      out.push(`   ↳ …${ghost.toLowerCase()}…`);
    }
  }
  return out.join("\n");
}

// ── 10. HAUNTED ZALGO (Calibrated curve — readable low, eldritch high) ──
const ZALGO_UP = [
  "̍",
  "̎",
  "̄",
  "̅",
  "̑",
  "̆",
  "̐",
  "͒",
  "̇",
  "̈",
  "̊",
  "̃",
  "̂",
  "̌",
  "̀",
  "́",
  "̋",
  "ͣ",
  "ͤ",
  "ͥ",
  "ͦ",
  "ͧ",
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
];
const ZALGO_MID = ["̴", "̵", "̶", "̡", "̢", "̧", "̨"];

function hauntedZalgo(raw, chaos, rnd) {
  const safeChaos = Math.max(0, Math.min(1, Number.isFinite(chaos) ? chaos : 0.4));
  const maxMarks = 1 + Math.round(Math.pow(safeChaos, 1.45) * 6);
  const charOdds = 0.2 + safeChaos * 0.72;
  let out = "";
  for (const ch of raw) {
    out += ch;
    if (ch === " " || ch === "\n" || rnd() > charOdds) continue;
    const n = 1 + Math.floor(rnd() * maxMarks);
    for (let i = 0; i < n; i++) {
      const r = rnd();
      const pool = r < 0.44 ? ZALGO_UP : r < 0.88 ? ZALGO_DOWN : ZALGO_MID;
      out += pool[Math.floor(rnd() * pool.length)];
    }
  }
  return out;
}

// ── PRESET REGISTRY & CHANNEL POOLS ────────────────────────────────
const PRESET_MAP = {
  burroughs: { name: "burroughs cut-up", fn: burroughsCutup },
  foldIn: { name: "gysin fold-in", fn: gysinFoldIn },
  ransom: { name: "ransom cut-out", fn: ransomCollage },
  blackout: { name: "blackout dossier", fn: blackoutPoetry },
  ergodic: { name: "ergodic drift", fn: ergodicDrift },
  sigil: { name: "grimoire sigil", fn: grimoireSigil },
  zalgo: { name: "haunted zalgo", fn: hauntedZalgo },
  typewriter: { name: "typewriter rot", fn: typewriterRot },
  shortwave: { name: "shortwave intercept", fn: shortwaveIntercept },
  phantom: { name: "phantom echo", fn: phantomEcho },
};

const CHANNEL_POOLS = {
  cutup: ["burroughs", "foldIn", "ransom", "phantom"],
  redacted: ["blackout", "ergodic"],
  occult: ["sigil", "sigil", "sigil", "zalgo"],
  intercept: ["shortwave", "typewriter", "phantom"],
};
// Weight Burroughs & Fold-In generously in wild mode!
CHANNEL_POOLS.wild = [
  "burroughs",
  "burroughs",
  "foldIn",
  "ransom",
  "blackout",
  "sigil",
  "ergodic",
  "shortwave",
  "typewriter",
  "phantom",
  "zalgo",
];

const COMPATIBLE_SECOND = {
  burroughs: ["phantom", "ransom", "ergodic"],
  foldIn: ["phantom", "typewriter"],
  ransom: ["typewriter"],
  blackout: ["shortwave"],
  ergodic: ["phantom"],
  shortwave: ["typewriter"],
  phantom: ["typewriter"],
  typewriter: ["zalgo"],
};

/**
 * Mangle text using a seed-locked preset from `channel`.
 * @param {string} raw
 * @param {{ rnd?: Function, seed?: number, chaos?: number, channel?: string }} opts
 */
export function mangleText(
  raw,
  { rnd, seed, chaos = 0.4, channel = "wild" } = {},
) {
  if (!raw || !raw.trim()) return { text: raw, note: "untouched" };

  const recipeSeed =
    typeof seed === "number" && seed
      ? seed >>> 0
      : Math.floor((rnd ? rnd() : Math.random()) * 0xffffffff) >>> 0;

  const pickRnd = forkRng(recipeSeed, 501);
  const pool = CHANNEL_POOLS[channel] || CHANNEL_POOLS.wild;
  const primaryKey = pool[Math.floor(pickRnd() * pool.length)];
  const primary = PRESET_MAP[primaryKey];

  let text = primary.fn(raw, chaos, forkRng(recipeSeed, 602));
  let note = primary.name;

  // Stack a compatible subtle accent at very high chaos (never burying sigils/blackout!)
  const secPool = COMPATIBLE_SECOND[primaryKey];
  if (chaos > 0.72 && secPool && secPool.length) {
    const secKey = secPool[Math.floor(pickRnd() * secPool.length)];
    const sec = PRESET_MAP[secKey];
    if (sec) {
      const secChaos = ((chaos - 0.72) / 0.28) * 0.5;
      text = sec.fn(text, secChaos, forkRng(recipeSeed, 703));
      note = `${primary.name} + ${sec.name}`;
    }
  }

  return { text, note };
}
