// Calibrates two constants against two clinical observations on light skin
// (Monk tone 2), so everything else the model says about darker skin is a
// prediction, not a fit:
//  1. VIS.tampak: lips look cyanotic at SpO2 ~80% (Comroe & Botelho 1947).
//  2. CAL.biliTissue: sclera looks yellow at serum bilirubin ~3 mg/dL.
import { TONES } from '../js/tones.js';
import { CAL } from '../js/model.js';
import { VIS, visibility } from '../js/analysis.js';
import { NORMAL } from '../js/model.js';

const tone = TONES[1];
const tampak = visibility(tone, 'bibir', { ...NORMAL, spo2: 80 });
VIS.tampak = tampak;
let a = 0.01, b = 10;
for (let i = 0; i < 60; i++) {
  const m = Math.sqrt(a * b); CAL.biliTissue = m;
  if (visibility(tone, 'sklera', { ...NORMAL, bili: 3 }) > tampak) b = m; else a = m;
}
console.log('VIS.tampak =', tampak.toFixed(3), '  CAL.biliTissue =', Math.sqrt(a * b).toFixed(4));
