import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TONES } from '../js/tones.js';
import { toneError } from '../tools/fit-tones.mjs';
import { hexToLab } from '../js/color.js';

test('stored tones reproduce their Monk swatch within the recorded error', () => {
  for (const t of TONES) {
    const e = toneError(t, hexToLab(t.hex));
    assert.ok(Math.abs(e - t.dE) < 0.02, `MST ${t.mst}: ${e} vs ${t.dE}`);
    assert.ok(e < 5, `MST ${t.mst} dE ${e}`);
  }
});
test('melanin never decreases along the scale', () => {
  for (let i = 1; i < TONES.length; i++) assert.ok(TONES[i].mel >= TONES[i - 1].mel);
});
