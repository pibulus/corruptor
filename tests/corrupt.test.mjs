import test from "node:test";
import assert from "node:assert/strict";
import { mangleText, TEXT_CHANNELS } from "../src/lib/services/corrupt/textMangle.js";
import { computeChaos } from "../src/lib/services/corrupt/entropy.js";

const SAMPLE =
  "The sky above the port was tuned to a dead television channel at three in the morning. Every neon sign along Sydney Road flickered in half-forgotten Morse code while rain hissed against the copper wires.";

test("grimoire (occult) mode works reliably across all chaos levels including max chaos", () => {
  const levels = [0, 0.2, 0.5, 0.72, 0.85, 0.99, 1.0];
  let sigilCount = 0;

  for (const chaos of levels) {
    for (let seed = 1; seed <= 30; seed++) {
      const res = mangleText(SAMPLE, {
        seed: seed * 9973,
        chaos,
        channel: "occult",
      });
      assert.ok(res.text && res.text.trim().length > 0, `empty output at chaos=${chaos} seed=${seed}`);
      assert.ok(res.note && res.note.length > 0);
      assert.ok(!res.text.includes("\uFFFD"), "no broken surrogate replacement chars");

      if (res.note.includes("grimoire sigil")) {
        sigilCount++;
        const lines = res.text.split("\n");
        const boxLines = lines.filter((l) => /^[╔╚║╒╘│╠]/.test(l));
        if (chaos >= 0.72) {
          assert.ok(boxLines.length >= 3, "Stage 3 grimoire must render double-bordered ritual box");
          for (const line of boxLines) {
            assert.equal(
              Array.from(line).length,
              47,
              `Stage 3 grimoire box row misaligned (${Array.from(line).length} !== 47): ${line}`,
            );
          }
        }
        if (chaos >= 0.85) {
          assert.ok(
            res.text.includes("A N N I H I L A T I O N"),
            "max chaos grimoire includes annihilation altar seal",
          );
        }
      }
    }
  }

  assert.ok(sigilCount > 0, "occult channel must produce grimoire sigil rituals");
});

test("grimoire handles edge-case inputs (1 word, emoji/tabs, long prose) at max chaos", () => {
  const inputs = [
    "void",
    "💀 neon\tsign\r\nSydney Road ✦",
    Array(120).fill("static signal phantom tape").join(" "),
  ];

  for (const raw of inputs) {
    for (let seed = 1; seed <= 12; seed++) {
      const res = mangleText(raw, {
        seed: seed * 1337,
        chaos: 1.0,
        channel: "occult",
      });
      assert.ok(res.text.trim().length > 0);
      assert.ok(!res.text.includes("\uFFFD"));
    }
  }
});

test("all text channels succeed at max chaos", () => {
  for (const ch of TEXT_CHANNELS) {
    const res = mangleText(SAMPLE, { seed: 424242, chaos: 1.0, channel: ch.id });
    assert.ok(res.text && res.text.trim().length > 0, `channel ${ch.id} returned empty`);
    assert.ok(res.note && res.note.length > 0);
  }
});

test("computeChaos respects intensity curves (feral > linear > smooth at mid dial)", () => {
  const smooth = computeChaos(50, 1.35, "smooth");
  const linear = computeChaos(50, 1.35, "linear");
  const feral = computeChaos(50, 1.35, "feral");

  assert.ok(feral > linear, `expected feral (${feral}) > linear (${linear})`);
  assert.ok(linear > smooth, `expected linear (${linear}) > smooth (${smooth})`);

  for (const curve of ["smooth", "linear", "feral"]) {
    const low = computeChaos(0, 1.2, curve);
    const high = computeChaos(99, 1.2, curve);
    assert.ok(low >= 0.025 && low <= 0.1, `low chaos out of range for ${curve}: ${low}`);
    assert.equal(high, 1.0, `max dial should reach 1.0 for ${curve}`);
  }
});
