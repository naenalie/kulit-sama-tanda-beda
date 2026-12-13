// Colour science: spectrum -> XYZ -> CIELAB / sRGB, and CIEDE2000.
import { DATA } from './data.js';

export const WL = DATA.wl;
export const N = WL.length;

// Per-illuminant weights so that XYZ = sum R(l) * W(l), with Y(white) = 1.
const weightCache = new Map();
export function weights(illum) {
  if (weightCache.has(illum)) return weightCache.get(illum);
  const S = DATA.illuminants[illum];
  if (!S) throw new Error('unknown illuminant ' + illum);
  let k = 0;
  for (let i = 0; i < N; i++) k += S[i] * DATA.ybar[i];
  const wx = new Float64Array(N), wy = new Float64Array(N), wz = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    wx[i] = S[i] * DATA.xbar[i] / k;
    wy[i] = S[i] * DATA.ybar[i] / k;
    wz[i] = S[i] * DATA.zbar[i] / k;
  }
  let Xw = 0, Zw = 0;
  for (let i = 0; i < N; i++) { Xw += wx[i]; Zw += wz[i]; }
  const w = { wx, wy, wz, white: [Xw, 1, Zw] };
  weightCache.set(illum, w);
  return w;
}

export function spectrumToXYZ(R, illum) {
  const { wx, wy, wz } = weights(illum);
  let X = 0, Y = 0, Z = 0;
  for (let i = 0; i < N; i++) { X += R[i] * wx[i]; Y += R[i] * wy[i]; Z += R[i] * wz[i]; }
  return [X, Y, Z];
}

const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
export function xyzToLab([X, Y, Z], white) {
  const fx = f(X / white[0]), fy = f(Y / white[1]), fz = f(Z / white[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

// Colour of a reflectance spectrum as seen by an observer adapted to the room
// light (CIELAB relative to the illuminant's own white).
export function spectrumToLab(R, illum) {
  return xyzToLab(spectrumToXYZ(R, illum), weights(illum).white);
}

// Bradford chromatic adaptation from a source white to D65, so a scene under
// a warm lamp is shown the way an adapted eye sees it.
const BRAD = [[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]];
const BRAD_INV = [[0.9869929, -0.1470543, 0.1599627], [0.4323053, 0.5183603, 0.0492912], [-0.0085287, 0.0400428, 0.9684867]];
const D65W = [0.95047, 1, 1.08883];
const mul = (M, v) => [0, 1, 2].map(r => M[r][0] * v[0] + M[r][1] * v[1] + M[r][2] * v[2]);
const adaptCache = new Map();
export function adaptMatrix(illum) {
  if (adaptCache.has(illum)) return adaptCache.get(illum);
  const src = mul(BRAD, weights(illum).white), dst = mul(BRAD, D65W);
  const D = [[dst[0] / src[0], 0, 0], [0, dst[1] / src[1], 0], [0, 0, dst[2] / src[2]]];
  const m3 = (A, B) => A.map((row, r) => [0, 1, 2].map(c => row[0] * B[0][c] + row[1] * B[1][c] + row[2] * B[2][c]));
  const M = m3(BRAD_INV, m3(D, BRAD));
  adaptCache.set(illum, M);
  return M;
}

const XYZ2RGB = [[3.2404542, -1.5371385, -0.4985314], [-0.969266, 1.8760108, 0.041556], [0.0556434, -0.2040259, 1.0572252]];
export function xyzToLinearSRGB(xyz, illum = 'D65') {
  const a = illum === 'D65' ? xyz : mul(adaptMatrix(illum), xyz);
  // D65 white from the CMF table is not exactly [0.95047,1,1.08883]; rescale.
  const w = weights('D65').white;
  const n = illum === 'D65' ? [a[0] * D65W[0] / w[0], a[1], a[2] * D65W[2] / w[2]] : a;
  return mul(XYZ2RGB, n);
}
export const gamma = c => {
  c = c <= 0 ? 0 : c >= 1 ? 1 : c;
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
};
export const ungamma = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

// Display tone curve. Skin-tone swatches (and photos) are shown with more
// contrast than colorimeter readings of real skin, so the picture is tone
// mapped like a camera would: Y' = E * Y^G, chromaticity kept. Fitted together
// with the tone parameters in tools/calibrate.mjs. Colour differences that
// measure how visible a sign is are computed WITHOUT this curve.
export const DISPLAY = { E: 1.3, G: 1.25 };
export function toneMap(xyz) {
  const k = DISPLAY.E * Math.pow(Math.max(xyz[1], 1e-9), DISPLAY.G - 1);
  return [xyz[0] * k, xyz[1] * k, xyz[2] * k];
}
export function displayLinear(R, illum) {
  return xyzToLinearSRGB(toneMap(spectrumToXYZ(R, illum)), illum);
}
export function spectrumToSRGB(R, illum) {
  return displayLinear(R, illum).map(gamma);
}
export function displayLab(R) {
  return xyzToLab(toneMap(spectrumToXYZ(R, 'D65')), weights('D65').white);
}

export function hexToLab(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(c => ungamma(c / 255));
  const M = [[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.072175], [0.0193339, 0.119192, 0.9503041]];
  return xyzToLab(mul(M, rgb), D65W);
}
export const toHex = rgb => '#' + rgb.map(c => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0')).join('');

// CIEDE2000 colour difference (Sharma, Wu & Dalal 2005).
export function deltaE00(lab1, lab2) {
  const [L1, a1, b1] = lab1, [L2, a2, b2] = lab2;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2, Cm7 = Math.pow(Cm, 7);
  const G = 0.5 * (1 - Math.sqrt(Cm7 / (Cm7 + Math.pow(25, 7))));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (b, a) => { if (a === 0 && b === 0) return 0; const t = Math.atan2(b, a) / rad; return t < 0 ? t + 360 : t; };
  const h1p = h(b1, a1p), h2p = h(b2, a2p);
  const dL = L2 - L1, dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p !== 0) { dh = h2p - h1p; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh * rad / 2);
  const Lm = (L1 + L2) / 2, Cmp = (C1p + C2p) / 2;
  let hm = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hm = hm < 360 ? (hm + 360) / 2 : (hm - 360) / 2; else hm /= 2;
  }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const dTheta = 30 * Math.exp(-Math.pow((hm - 275) / 25, 2));
  const Cmp7 = Math.pow(Cmp, 7);
  const Rc = 2 * Math.sqrt(Cmp7 / (Cmp7 + Math.pow(25, 7)));
  const Sl = 1 + 0.015 * Math.pow(Lm - 50, 2) / Math.sqrt(20 + Math.pow(Lm - 50, 2));
  const Sc = 1 + 0.045 * Cmp, Sh = 1 + 0.015 * Cmp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}
