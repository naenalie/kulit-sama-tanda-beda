// Procedural geometry for each body site: per pixel a tissue region, local
// melanin and blood multipliers, a height field (turned into normals) and a
// gloss value. Built once per tile size; the clinical state never changes it.

// --- noise ---------------------------------------------------------------
function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const fade = t => t * t * (3 - 2 * t);
export function vnoise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = fade(x - xi), yf = fade(y - yi);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}
export function fbm(x, y, s = 0, oct = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let o = 0; o < oct; o++) { v += amp * vnoise(x * f, y * f, s + o * 17); f *= 2.03; amp *= 0.5; }
  return v; // ~0..1
}
// distance to nearest jittered cell point (pores)
function cells(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let d = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const px = xi + i + hash(xi + i, yi + j, s), py = yi + j + hash(xi + i, yi + j, s + 1);
    d = Math.min(d, Math.hypot(x - px, y - py));
  }
  return d;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// thin branching vessel: ridge of a warped noise
function vessel(u, v, s, scale, width) {
  const n = fbm(u * scale + 3.1 * fbm(u * 2, v * 2, s + 9), v * scale, s, 3);
  return smooth(width, 0, Math.abs(n - 0.5));
}

// --- sites -------------------------------------------------------------------
// Each function returns, for (u, v) in [0,1]^2:
// [regionName, melMul, bloodMul, height, gloss]
const SITE_FN = {
  pipi(u, v) {
    const blush = Math.exp(-((u - 0.55) ** 2 + (v - 0.55) ** 2) / 0.08);
    const mel = 1 + 0.12 * (fbm(u * 5, v * 5, 1) - 0.5) + 0.25 * smooth(0.62, 0.7, fbm(u * 14, v * 14, 4)) * 0.4;
    const blood = 0.9 + 0.45 * blush + 0.3 * (fbm(u * 4, v * 4, 2) - 0.5);
    const pore = smooth(0.12, 0.02, cells(u * 38, v * 38, 3));
    const h = 0.5 * fbm(u * 9, v * 9, 5) - 0.35 * pore - 0.05 * smooth(0.2, 0, Math.abs(Math.sin((u * 0.4 + v) * 34 + 9 * fbm(u * 2, v * 2, 6))));
    return ['kulit', mel, blood, h, 0.18];
  },
  mata(u, v) {
    // lower eyelid gently pulled down: sclera above, wet lid margin, palpebral
    // conjunctiva, lashes, then eyelid skin
    const edge = 0.44 + 0.06 * Math.sin(u * Math.PI) ;
    const conjEnd = edge + 0.24 - 0.04 * Math.sin(u * Math.PI);
    const lash = conjEnd + 0.05;
    if (v < edge) {
      const irisD = Math.hypot(u - 0.5, v + 0.02);
      if (irisD < 0.3) {
        const fib = fbm(Math.atan2(v + 0.02, u - 0.5) * 6, irisD * 8, 11);
        return irisD < 0.11 ? ['rambut', 1, 0, 0.2, 0.9] : ['iris', 0.8 + 0.5 * fib, 1, 0.2 + 0.2 * fib, 0.9];
      }
      const vs = Math.max(vessel(u, v, 21, 4, 0.025), vessel(u * 1.3, v, 33, 6, 0.018));
      return ['sklera', 1, 1 + 7 * vs, 0.3 * fbm(u * 6, v * 6, 7) - 0.1 * vs, 0.85];
    }
    if (v < conjEnd) {
      const t = (v - edge) / (conjEnd - edge);
      const vs = vessel(u, v, 41, 7, 0.04);
      const bump = 0.25 * fbm(u * 30, v * 30, 8);
      return ['konj', 1, 0.8 + 0.5 * t + 1.6 * vs, bump - 0.3 * smooth(0.0, 0.08, t) * (1 - t), 0.9];
    }
    if (v < lash) {
      const strand = smooth(0.3, 0.0, Math.abs(Math.sin(u * 70 + (v - conjEnd) * 60 + 4 * vnoise(u * 9, 0, 3))));
      if (strand > 0.4) return ['rambut', 1, 0, 0.6, 0.4];
    }
    const crease = Math.abs(Math.sin((v - lash) * 26 + 2 * fbm(u * 3, v * 3, 9)));
    return ['kulit', 1.08 + 0.1 * (fbm(u * 6, v * 6, 10) - 0.5), 1.1, 0.4 * fbm(u * 10, v * 10, 12) - 0.08 * smooth(0.25, 0, crease), 0.2];
  },
  mulut(u, v) {
    const cx = u - 0.5;
    const upTop = 0.24 + 0.08 * Math.abs(Math.sin(cx * 5)) + 0.25 * cx * cx; // cupid's bow
    const mouth = 0.47 + 0.15 * cx * cx;
    const lowBot = 0.8 - 0.55 * cx * cx;
    const lines = Math.abs(Math.sin(u * 70 + 3 * fbm(u * 4, v * 4, 2)));
    if (v > upTop && v < lowBot && Math.abs(v - mouth) > 0.012) {
      const inUpper = v < mouth;
      const t = inUpper ? (v - upTop) / (mouth - upTop) : (lowBot - v) / (lowBot - mouth);
      const h = 0.9 * Math.sqrt(Math.max(0, t)) - 0.12 * smooth(0.35, 0, lines);
      return ['bibir', 1 + 0.15 * (fbm(u * 6, v * 6, 3) - 0.5), 0.9 + 0.2 * fbm(u * 5, v * 5, 4), h, 0.75];
    }
    if (Math.abs(v - mouth) <= 0.012 && v > upTop && v < lowBot) return ['bibir', 1.3, 1.6, -0.8, 0.1];
    const pore = smooth(0.12, 0.02, cells(u * 34, v * 34, 5));
    const nearLip = smooth(0.06, 0, Math.min(Math.abs(v - upTop), Math.abs(v - lowBot)));
    return ['kulit', 1 + 0.12 * (fbm(u * 5, v * 5, 6) - 0.5), 1, 0.5 * fbm(u * 9, v * 9, 7) - 0.4 * pore + 0.25 * nearLip, 0.18];
  },
  kuku(u, v) {
    const nx = (u - 0.5) / 0.24, top = 0.12, base = 0.82;
    const inNail = Math.abs(nx) < 1 && v > top + 0.1 * nx * nx && v < base - 0.05 * (1 - nx * nx) * 0 - 0.04 * nx * nx;
    if (inNail) {
      const t = (v - top) / (base - top);
      const ridge = 0.05 * Math.sin(u * 160 + 2 * vnoise(u * 20, v * 4, 2));
      const dome = 0.8 * Math.sqrt(Math.max(0, 1 - nx * nx));
      if (t < 0.12) return ['putih', 1, 1, dome + ridge, 0.9];                    // free edge
      const lunula = Math.hypot(nx * 0.9, (v - base) / 0.11) < 1;
      return ['kuku', 1, lunula ? 0.35 : 1 + 0.15 * (fbm(u * 8, v * 3, 4) - 0.5), dome + ridge, 0.95];
    }
    const nearNail = Math.abs(nx) < 1.25 && v > top && v < base + 0.06;
    const finger = 1 - Math.abs(u - 0.5) * 1.6;
    const knuckle = Math.abs(Math.sin(v * 40 + 3 * fbm(u * 3, v * 3, 7))) * smooth(0.86, 1, v);
    return ['kulit', 1.1 + 0.1 * (fbm(u * 6, v * 6, 8) - 0.5) + 0.15 * smooth(0.9, 1, v), nearNail ? 1.3 : 1,
      0.9 * Math.max(0, finger) + 0.2 * fbm(u * 12, v * 12, 9) - 0.25 * smooth(0.3, 0, knuckle), 0.2];
  },
  tangan(u, v) {
    const dorsal = u > 0.86 + 0.03 * Math.sin(v * 9);
    if (dorsal) return ['kulit', 1 + 0.1 * (fbm(u * 5, v * 5, 3) - 0.5), 1, 0.3 * fbm(u * 8, v * 8, 4) - 0.3, 0.2];
    // three main palmar creases
    const c1 = Math.abs(v - (0.28 + 0.12 * Math.sin(u * 2.5) + 0.02 * fbm(u * 8, 0, 1)));
    const c2 = Math.abs(v - (0.45 + 0.08 * u + 0.02 * fbm(u * 8, 1, 2)));
    const c3 = Math.abs(u - (0.28 + 0.35 * (v - 0.4) ** 2 + 0.02 * fbm(0, v * 8, 3))) + (v < 0.4 ? 1 : 0);
    const crease = smooth(0.018, 0, Math.min(c1, c2, c3));
    const fine = smooth(0.2, 0, Math.abs(Math.sin(u * 70 + v * 45 + 8 * fbm(u * 3, v * 3, 5))));
    const mound = Math.exp(-((u - 0.18) ** 2 + (v - 0.8) ** 2) / 0.06);
    return ['telapak', 1 + 0.9 * crease + 0.1 * (fbm(u * 6, v * 6, 6) - 0.5), 1 + 0.3 * mound + 0.2 * (fbm(u * 3, v * 3, 7) - 0.5),
      0.5 * mound + 0.25 * fbm(u * 10, v * 10, 8) - 0.5 * crease - 0.04 * fine, 0.25];
  },
};

export function buildGeometry(siteId, size) {
  const fn = SITE_FN[siteId];
  const n = size * size;
  const names = [], index = new Map();
  const region = new Uint8Array(n), mel = new Float32Array(n), blood = new Float32Array(n);
  const height = new Float32Array(n), gloss = new Float32Array(n);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const [r, m, b, h, g] = fn((x + 0.5) / size, (y + 0.5) / size);
    if (!index.has(r)) { index.set(r, names.length); names.push(r); }
    region[i] = index.get(r); mel[i] = m; blood[i] = b; height[i] = h; gloss[i] = g;
  }
  // normals from the height field (central differences)
  const normal = new Float32Array(n * 3), ao = new Float32Array(n);
  const k = size / 64;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const hx = height[y * size + Math.min(size - 1, x + 1)] - height[y * size + Math.max(0, x - 1)];
    const hy = height[Math.min(size - 1, y + 1) * size + x] - height[Math.max(0, y - 1) * size + x];
    const nx = -hx * k, ny = -hy * k, nz = 1, l = Math.hypot(nx, ny, nz);
    normal[3 * i] = nx / l; normal[3 * i + 1] = ny / l; normal[3 * i + 2] = nz / l;
    ao[i] = 0.75 + 0.25 * Math.max(-1, Math.min(1, height[i]));
  }
  return { siteId, size, names, region, mel, blood, normal, gloss, ao };
}
