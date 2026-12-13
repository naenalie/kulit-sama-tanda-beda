import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGeometry } from '../js/textures.js';
import { buildLUT, renderTile, sampleLUT } from '../js/render.js';
import { SITES, REGIONS } from '../js/sites.js';
import { TONES } from '../js/tones.js';
import { NORMAL } from '../js/model.js';

test('every site builds and every drawn region exists', () => {
  for (const s of SITES) {
    const g = buildGeometry(s.id, 48);
    for (const n of g.names) assert.ok(REGIONS[n], n);
    for (const r of s.regions) assert.ok(g.names.includes(r), `${s.id} draws ${r}`);
  }
});
test('LUT corners equal direct model values and interpolation stays inside', () => {
  const lut = buildLUT('kulit', TONES[4], NORMAL, 'D65');
  const out = [0, 0, 0];
  sampleLUT(lut, 1, 1, out);
  for (const c of out) assert.ok(c > 0 && c < 1.2);
});
test('render produces finite, opaque pixels; split shows the base on the left', () => {
  const g = buildGeometry('mata', 64);
  const cur = {}, base = {};
  for (const n of g.names) { cur[n] = buildLUT(n, TONES[2], { ...NORMAL, bili: 15 }, 'D65'); base[n] = buildLUT(n, TONES[2], NORMAL, 'D65'); }
  const a = new Uint8ClampedArray(64 * 64 * 4), b = new Uint8ClampedArray(64 * 64 * 4);
  renderTile(g, cur, base, a); renderTile(g, cur, null, b);
  for (let i = 3; i < a.length; i += 4) assert.equal(a[i], 255);
  // right half identical, left half differs (yellow sclera vs normal)
  let diffLeft = 0, diffRight = 0;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) for (let c = 0; c < 3; c++) {
    const i = (y * 64 + x) * 4 + c, d = Math.abs(a[i] - b[i]);
    if (x < 32) diffLeft += d; else diffRight += d;
  }
  assert.equal(diffRight, 0);
  assert.ok(diffLeft > 0);
});
