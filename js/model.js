// Two-layer Kubelka-Munk skin model: an epidermis with melanin over a thick
// dermis with blood (oxy/deoxy hemoglobin) and bilirubin. Wavelength grid
// 380-780 nm, 10 nm steps. Units: absorption/scattering in cm^-1, depth in cm.
import { DATA } from './data.js';
import { WL, N } from './color.js';

const HB_MW = 64500;          // g/mol, hemoglobin tetramer
const BILI_MW = 584.66;       // g/mol
const L10 = Math.LN10;

// Chromophore spectra (Jacques 2013, "Optical properties of biological tissues").
export const SPEC = {
  eumel: WL.map(l => 6.6e11 * Math.pow(l, -3.33)),
  pheomel: WL.map(l => 2.9e14 * Math.pow(l, -4.75)),
  base: WL.map(l => 0.244 + 85.3 * Math.exp(-(l - 154) / 66.2)),
  scat: WL.map(l => 46.0 * Math.pow(l / 500, -1.421)),           // reduced scattering, skin
  // bilirubin bound to albumin: band near 453 nm, 55 000 cm^-1/M at the peak
  // (PhotochemCAD / Agati 1990). Shape approximated by a Gaussian.
  epsBili: WL.map(l => 55000 * Math.exp(-0.5 * ((l - 453) / 32) ** 2)),
  epsHbO2: DATA.epsHbO2,
  epsHb: DATA.epsHb,
};


// Global constants.
// baseK, scatK: scale of the bloodless-tissue baseline absorption and of
//   reduced scattering. Checked against the Monk Skin Tone scale in
//   tools/calibrate.mjs; both stay at the published values (1).
// biliTissue: bilirubin in tissue relative to plasma. Calibrated in
//   tools/calibrate-signs.mjs so a light-skinned sclera turns visibly yellow
//   at 3 mg/dL, the textbook threshold.
export const CAL = { baseK: 1, scatK: 1, biliTissue: 0.0631 };

function kmLayer(K, S, d) {
  // Reflectance and transmittance of a finite Kubelka-Munk layer.
  const a = (S + K) / S, b = Math.sqrt(a * a - 1), bSd = b * S * d;
  const sh = Math.sinh(bSd), ch = Math.cosh(bSd), den = a * sh + b * ch;
  return [sh / den, b / den];
}

/**
 * Diffuse reflectance spectrum of tissue.
 * p = { mel: melanin volume fraction in epidermis, eu: eumelanin share (0..1),
 *       dEpi: epidermis thickness (cm), epiScat: epidermis scattering factor,
 *       blood: dermal blood volume fraction, hb: hemoglobin g/dL, sat: capillary O2 saturation (0..1),
 *       bili: serum bilirubin mg/dL, biliK: site factor for bilirubin binding,
 *       scat: dermis scattering factor }
 */
export function reflectance(p, out = new Float64Array(N)) {
  const mel = p.mel ?? 0, eu = p.eu ?? 0.85, dEpi = p.dEpi ?? 0.006;
  const blood = p.blood ?? 0.005, sat = p.sat ?? 0.86, hb = p.hb ?? 14;
  // mg/dL -> mol/L, then the tissue/plasma ratio
  const biliM = ((p.bili ?? 0.5) * 0.01 / BILI_MW) * CAL.biliTissue * (p.biliK ?? 1);
  const hbM = hb * 10 / HB_MW;                      // g/dL -> mol/L
  const sD = p.scat ?? 1, sE = p.epiScat ?? 1;
  for (let i = 0; i < N; i++) {
    const muMel = eu * SPEC.eumel[i] + (1 - eu) * SPEC.pheomel[i];
    const base = CAL.baseK * SPEC.base[i];
    const muaE = mel * muMel + (1 - mel) * base;
    const muBlood = L10 * hbM * (sat * SPEC.epsHbO2[i] + (1 - sat) * SPEC.epsHb[i]);
    const muaD = blood * muBlood + L10 * biliM * SPEC.epsBili[i] + (1 - blood) * base;
    const sc = CAL.scatK * SPEC.scat[i];
    const [Re, Te] = kmLayer(2 * muaE, 0.75 * sc * sE, dEpi);
    const Kd = 2 * muaD, Sd = 0.75 * sc * sD, a = (Sd + Kd) / Sd;
    const Rd = a - Math.sqrt(a * a - 1);              // semi-infinite dermis
    out[i] = Re + (Te * Te * Rd) / (1 - Re * Rd);
  }
  return out;
}

// Physiological state -> tissue parameters.
export const NORMAL = { hb: 14, spo2: 98, bili: 0.6, flow: 1 };

// Capillary blood sits between arterial and venous saturation; with a normal
// a-v difference the capillary average is roughly 12 points below SpO2.
export const capSat = spo2 => Math.max(0.05, Math.min(1, (spo2 - 12) / 100));

export function tissueParams(tone, site, state) {
  return {
    mel: site.fixedMel ?? tone.mel * site.melK,
    eu: tone.eu,
    dEpi: site.dEpi,
    epiScat: site.epiScat ?? 1,
    blood: tone.blood * site.bloodK * state.flow,
    hb: state.hb,
    sat: capSat(state.spo2),
    bili: state.bili,
    biliK: site.biliK,
    scat: site.scat ?? 1,
  };
}
