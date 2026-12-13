// How visible is a clinical sign? Colour difference (CIEDE2000) between the
// same patient's tissue in the normal state and in the sign's state, under
// the room light, for an observer adapted to that light.
import { reflectance, tissueParams, NORMAL } from './model.js';
import { spectrumToLab, deltaE00 } from './color.js';
import { REGIONS } from './sites.js';

// dE00 at which a sign counts as noticed. Calibrated in
// tools/calibrate-signs.mjs so lips of a light-skinned patient look cyanotic
// at SpO2 80%, as observers did in Comroe & Botelho (1947).
export const VIS = { tampak: 1.64 };

export const SIGNS = {
  pucat:    { nama: 'Pucat (anemia)', key: 'hb', unit: 'g/dL', from: 14, to: 4 },
  sianosis: { nama: 'Sianosis (kebiruan)', key: 'spo2', unit: '%', from: 98, to: 55 },
  ikterus:  { nama: 'Ikterus (kuning)', key: 'bili', unit: 'mg/dL', from: 0.6, to: 25 },
  merah:    { nama: 'Kemerahan', key: 'flow', unit: 'x', from: 1, to: 4 },
};

const buf = new Float64Array(41);
export function tissueLab(tone, region, state, illum = 'D65') {
  return spectrumToLab(reflectance(tissueParams(tone, REGIONS[region], state), buf), illum);
}

export function visibility(tone, region, state, illum = 'D65', base = NORMAL) {
  return deltaE00(tissueLab(tone, region, base, illum), tissueLab(tone, region, state, illum));
}

// Value of the sign's variable at which the sign first reaches `limit` dE00,
// or null if it never does within the sign's range. Assumes dE grows
// monotonically from `from` to `to` (checked in the tests).
export function threshold(tone, region, sign, illum = 'D65', extra = {}, limit = VIS.tampak) {
  const s = SIGNS[sign];
  const base = { ...NORMAL, ...extra };
  const dE = v => visibility(tone, region, { ...base, [s.key]: v }, illum, base);
  if (dE(s.to) < limit) return null;
  let a = s.from, b = s.to;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (dE(m) >= limit) b = m; else a = m; }
  return (a + b) / 2;
}
