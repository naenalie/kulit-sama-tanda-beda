import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deltaE00, spectrumToLab, spectrumToSRGB, hexToLab, weights } from '../js/color.js';

// Sharma, Wu & Dalal (2005) CIEDE2000 test data, selected pairs.
const PAIRS = [
  [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [[50, 0, 0], [50, -1, 2], 2.3669],
  [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[50, 2.5, 0], [61, -5, 29], 22.8977],
  [[50, 2.5, 0], [56, -27, -3], 31.903],
  [[50, 2.5, 0], [58, 24, 15], 19.4535],
];
test('CIEDE2000 matches published test pairs', () => {
  for (const [a, b, want] of PAIRS) assert.ok(Math.abs(deltaE00(a, b) - want) < 1e-3, `${a} ${b}: ${deltaE00(a, b)} vs ${want}`);
});
test('CIEDE2000 is symmetric and zero for equal colours', () => {
  assert.equal(deltaE00([40, 10, 5], [40, 10, 5]), 0);
  assert.ok(Math.abs(deltaE00([40, 10, 5], [55, -3, 20]) - deltaE00([55, -3, 20], [40, 10, 5])) < 1e-9);
});
test('perfect white is L*=100, neutral, under every light', () => {
  const white = new Float64Array(41).fill(1);
  for (const il of ['D65', 'A', 'LED', 'TL']) {
    const [L, a, b] = spectrumToLab(white, il);
    assert.ok(Math.abs(L - 100) < 1e-6 && Math.abs(a) < 1e-6 && Math.abs(b) < 1e-6, il);
    assert.ok(Math.abs(weights(il).white[1] - 1) < 1e-9);
  }
});
test('sRGB round trip of a hex colour', () => {
  const lab = hexToLab('#ffffff');
  assert.ok(Math.abs(lab[0] - 100) < 0.01 && Math.abs(lab[1]) < 0.01 && Math.abs(lab[2]) < 0.01);
});
test('a grey spectrum is shown grey under an adapted warm lamp', () => {
  const grey = new Float64Array(41).fill(0.18);
  for (const il of ['D65', 'A']) {
    const [r, g, b] = spectrumToSRGB(grey, il);
    assert.ok(Math.abs(r - g) < 0.01 && Math.abs(g - b) < 0.01, `${il}: ${r} ${g} ${b}`);
  }
});
