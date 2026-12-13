// Calibrates the few global constants once: dermal scattering scale, the
// display tone curve and the shared dermal blood fraction. Every skin tone
// gets the SAME physiology; only melanin differs. For each candidate set the
// melanin of each Monk Skin Tone is fitted, and the set with the lowest mean
// CIEDE2000 wins. Prints the ranking; the winner is copied by hand into
// js/model.js (CAL), js/color.js (DISPLAY) and tools/fit-tones.mjs (BLOOD).
import { CAL } from '../js/model.js';
import { DISPLAY, hexToLab } from '../js/color.js';
import { MST, fitMelanin } from './fit-tones.mjs';

const targets = MST.map(hexToLab);
const rows = [];
for (const baseK of [0.5, 1, 1.5]) for (const scatK of [0.75, 1, 1.5, 2]) for (const E of [1, 1.15, 1.3, 1.5]) for (const G of [1, 1.25, 1.5, 1.75, 2])
  for (const blood of [0.002, 0.004, 0.008]) {
    CAL.baseK = baseK; CAL.scatK = scatK; DISPLAY.E = E; DISPLAY.G = G;
    const es = targets.map(t => fitMelanin(t, blood).e);
    rows.push({ mean: es.reduce((a, b) => a + b) / es.length, baseK, scatK, E, G, blood, max: Math.max(...es) });
  }
rows.sort((a, b) => a.mean - b.mean);
console.table(rows.slice(0, 10));
