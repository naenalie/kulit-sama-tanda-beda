// Software renderer. Albedo comes from the spectral skin model through a
// small lookup table per tissue region (local melanin x local blood); light
// and gloss are shaded per pixel from the procedural normal map.
import { reflectance, tissueParams } from './model.js';
import { displayLinear, gamma, N } from './color.js';
import { REGIONS } from './sites.js';

export const MEL_STEPS = [0.3, 0.5, 0.7, 0.85, 1, 1.15, 1.3, 1.6, 2, 2.6];
export const BLOOD_STEPS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5.5, 7, 9];
const lerpIndex = (steps, v) => {
  if (v <= steps[0]) return [0, 0];
  const last = steps.length - 1;
  if (v >= steps[last]) return [last - 1, 1];
  let i = 0; while (steps[i + 1] < v) i++;
  return [i, (v - steps[i]) / (steps[i + 1] - steps[i])];
};

const spec = new Float64Array(N);
// Linear display RGB of one region over the (melanin, blood) grid.
export function buildLUT(regionName, tone, state, illum) {
  const site = REGIONS[regionName];
  const nm = MEL_STEPS.length, nb = BLOOD_STEPS.length;
  const lut = new Float32Array(nm * nb * 3);
  for (let a = 0; a < nm; a++) for (let b = 0; b < nb; b++) {
    if (site.flat) spec.fill(site.flat);
    else {
      const p = tissueParams(tone, site, state);
      p.mel *= MEL_STEPS[a]; p.blood *= BLOOD_STEPS[b];
      reflectance(p, spec);
    }
    const rgb = displayLinear(spec, illum);
    lut.set(rgb, (a * nb + b) * 3);
  }
  return lut;
}

export function sampleLUT(lut, mel, blood, out) {
  const nb = BLOOD_STEPS.length;
  const [a, fa] = lerpIndex(MEL_STEPS, mel), [b, fb] = lerpIndex(BLOOD_STEPS, blood);
  for (let c = 0; c < 3; c++) {
    const v00 = lut[(a * nb + b) * 3 + c], v01 = lut[(a * nb + b + 1) * 3 + c];
    const v10 = lut[((a + 1) * nb + b) * 3 + c], v11 = lut[((a + 1) * nb + b + 1) * 3 + c];
    out[c] = (v00 * (1 - fb) + v01 * fb) * (1 - fa) + (v10 * (1 - fb) + v11 * fb) * fa;
  }
  return out;
}

const L = (() => { const v = [-0.42, -0.55, 0.72], l = Math.hypot(...v); return v.map(x => x / l); })();
const H = (() => { const v = [L[0], L[1], L[2] + 1], l = Math.hypot(...v); return v.map(x => x / l); })();

/**
 * geom: from buildGeometry. luts: region name -> LUT for the current state.
 * baseLuts: same for the patient's normal state, drawn on the left half
 * (or null for no comparison). out: Uint8ClampedArray RGBA, size*size*4.
 */
export function renderTile(geom, luts, baseLuts, out) {
  const { size, names, region, mel, blood, normal, gloss, ao } = geom;
  const cur = names.map(n => luts[n]), base = baseLuts ? names.map(n => baseLuts[n]) : null;
  const half = size >> 1, alb = [0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const lut = base && x < half ? base[region[i]] : cur[region[i]];
    sampleLUT(lut, mel[i], blood[i], alb);
    const nx = normal[3 * i], ny = normal[3 * i + 1], nz = normal[3 * i + 2];
    const ndl = nx * L[0] + ny * L[1] + nz * L[2];
    const diff = Math.max(0, (ndl + 0.6) / 1.6);            // wrap light: soft, skin-like
    const ndh = Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]);
    const g = gloss[i];
    const sp = 0.32 * g * Math.pow(ndh, 12 + 140 * g);
    const amb = 0.28 * ao[i];
    for (let c = 0; c < 3; c++) out[4 * i + c] = 255 * gamma(alb[c] * (amb + 0.9 * diff) + sp);
    out[4 * i + 3] = 255;
  }
  return out;
}
