import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reflectance, tissueParams, NORMAL, capSat } from '../js/model.js';
import { REGIONS } from '../js/sites.js';
import { TONES } from '../js/tones.js';
import { tissueLab, visibility, threshold, SIGNS, VIS } from '../js/analysis.js';

test('reflectance stays physical (0..1) for extreme tissue', () => {
  for (const p of [{ mel: 0 }, { mel: 0.6 }, { blood: 0.2, hb: 20, sat: 0 }, { bili: 40, biliK: 3 }, { dEpi: 0.1 }]) {
    for (const r of reflectance(p)) assert.ok(r > 0 && r < 1, JSON.stringify(p) + ' ' + r);
  }
});
test('more melanin is darker', () => {
  let prev = Infinity;
  for (const t of TONES) { const L = tissueLab(t, 'kulit', NORMAL)[0]; assert.ok(L < prev + 1e-9); prev = L; }
});
test('the ten tones span light to dark', () => {
  assert.ok(tissueLab(TONES[0], 'kulit', NORMAL)[0] > 70);
  assert.ok(tissueLab(TONES[9], 'kulit', NORMAL)[0] < 35);
});
test('bilirubin turns tissue yellow (b* up)', () => {
  const t = TONES[2];
  assert.ok(tissueLab(t, 'sklera', { ...NORMAL, bili: 10 })[2] > tissueLab(t, 'sklera', NORMAL)[2] + 3);
});
test('low SpO2 makes lips less red (a* down) and bluer (b* down)', () => {
  const t = TONES[2], n = tissueLab(t, 'bibir', NORMAL), c = tissueLab(t, 'bibir', { ...NORMAL, spo2: 70 });
  assert.ok(c[1] < n[1] && c[2] < n[2]);
});
test('anaemia makes the conjunctiva paler (L* up, a* down)', () => {
  const t = TONES[5], n = tissueLab(t, 'konj', NORMAL), p = tissueLab(t, 'konj', { ...NORMAL, hb: 7 });
  assert.ok(p[0] > n[0] && p[1] < n[1]);
});
test('visibility grows monotonically with severity (threshold search is valid)', () => {
  for (const sign of Object.keys(SIGNS)) {
    const s = SIGNS[sign];
    for (const r of ['kulit', 'bibir', 'sklera', 'konj', 'kuku', 'telapak']) for (const t of [TONES[1], TONES[6], TONES[9]]) {
      let prev = -1;
      for (let i = 0; i <= 20; i++) {
        const v = s.from + (s.to - s.from) * i / 20;
        const dE = visibility(t, r, { ...NORMAL, [s.key]: v });
        assert.ok(dE >= prev - 1e-6, `${sign} ${r} step ${i}`); prev = dE;
      }
    }
  }
});
test('calibration points hold on light skin', () => {
  assert.ok(Math.abs(threshold(TONES[1], 'bibir', 'sianosis') - 80) < 0.5);
  assert.ok(Math.abs(threshold(TONES[1], 'sklera', 'ikterus') - 3) < 0.1);
});
test('jaundice: skin hides it on dark tones, sclera does not', () => {
  assert.ok(visibility(TONES[9], 'kulit', { ...NORMAL, bili: 10 }) < VIS.tampak);
  assert.ok(visibility(TONES[9], 'sklera', { ...NORMAL, bili: 10 }) > 2 * VIS.tampak);
});
test('anaemia masks cyanosis (needs a lower SpO2 to show)', () => {
  const normalHb = threshold(TONES[1], 'bibir', 'sianosis');
  const lowHb = threshold(TONES[1], 'bibir', 'sianosis', 'D65', { hb: 8 });
  assert.ok(lowHb === null || lowHb < normalHb);
});
test('capillary saturation clamps', () => {
  assert.equal(capSat(100), 0.88);
  assert.ok(capSat(0) > 0);
});
test('tissue parameters scale with the site', () => {
  const p = tissueParams(TONES[7], REGIONS.sklera, NORMAL);
  assert.equal(p.mel, 0);
  assert.ok(tissueParams(TONES[7], REGIONS.bibir, NORMAL).blood > tissueParams(TONES[7], REGIONS.kulit, NORMAL).blood);
});
