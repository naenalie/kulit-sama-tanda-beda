import { TONES } from './tones.js';
import { NORMAL, reflectance, tissueParams } from './model.js';
import { REGIONS, SITES } from './sites.js';
import { spectrumToSRGB, toHex } from './color.js';
import { VIS, visibility } from './analysis.js';
import { buildGeometry } from './textures.js';
import { buildLUT, renderTile } from './render.js';

const $ = s => document.querySelector(s);
const fmt = (v, d = 1) => v.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d });

const PRESETS = {
  normal: { ...NORMAL },
  pucat: { ...NORMAL, hb: 7 },
  ikterus: { ...NORMAL, bili: 10 },
  sianosis: { ...NORMAL, spo2: 78 },
  merah: { ...NORMAL, flow: 2.5 },
};
const S = { tone: 7, state: { ...PRESETS.ikterus }, illum: 'D65', compare: true };
const TILE = 240;
const geoms = SITES.map(s => buildGeometry(s.id, TILE));
const DRAWN = [...new Set(geoms.flatMap(g => g.names))];

function luts(tone, state, illum) {
  const o = {};
  for (const n of DRAWN) o[n] = buildLUT(n, tone, state, illum);
  return o;
}
function draw(canvas, geom, cur, base) {
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(geom.size, geom.size);
  renderTile(geom, cur, base, img.data);
  ctx.putImageData(img, 0, 0);
}
function level(dE) {
  const t = VIS.tampak;
  return dE < 0.5 * t ? 'tidak terlihat' : dE < t ? 'samar' : dE < 2.5 * t ? 'terlihat' : 'jelas';
}

// --- skin tone buttons: colour of each tone's own facial skin, rendered by the model
const R = new Float64Array(41);
$('#tones').innerHTML = TONES.map((t, i) => {
  const hex = toHex(spectrumToSRGB(reflectance(tissueParams(t, REGIONS.kulit, NORMAL), R), 'D65'));
  return `<button type="button" data-tone="${i + 1}" style="background:${hex};color:${i < 5 ? '#1b1b1f' : '#faf8f4'}" aria-label="Warna kulit ${i + 1}">${i + 1}</button>`;
}).join('');

// --- tiles
$('#tiles').innerHTML = SITES.map(s => `
  <figure class="tile" id="t-${s.id}" style="margin:0">
    <h3>${s.nama}</h3>
    <div class="frame"><canvas width="${TILE}" height="${TILE}" aria-label="${s.nama}"></canvas>
      <span class="split"></span><span class="tag l">normal</span><span class="tag r">sekarang</span></div>
    <ul class="readout"></ul>
  </figure>`).join('');

const SLIDERS = {
  hb: v => `${fmt(v)} g/dL`, spo2: v => `${fmt(v, 0)}%`, bili: v => `${fmt(v)} mg/dL`, flow: v => `${fmt(v)}x`,
};

function syncControls() {
  for (const k in SLIDERS) { $('#' + k).value = S.state[k]; $('#o-' + k).textContent = SLIDERS[k](S.state[k]); }
  document.querySelectorAll('#tones button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.tone === S.tone));
  document.querySelectorAll('#presets button').forEach(b => {
    const p = PRESETS[b.dataset.preset];
    b.setAttribute('aria-pressed', Object.keys(p).every(k => Math.abs(p[k] - S.state[k]) < 1e-9));
  });
}

let pending = false;
function update() {
  syncControls();
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; renderAll(); });
}

function renderAll() {
  const tone = TONES[S.tone - 1];
  const cur = luts(tone, S.state, S.illum);
  const base = S.compare ? luts(tone, NORMAL, S.illum) : null;
  SITES.forEach((s, i) => {
    const fig = $('#t-' + s.id);
    draw(fig.querySelector('canvas'), geoms[i], cur, base);
    fig.querySelectorAll('.split,.tag').forEach(e => { e.hidden = !S.compare; });
    fig.querySelector('.readout').innerHTML = s.regions.map(r => {
      const dE = visibility(tone, r, S.state, S.illum);
      const lv = level(dE);
      const w = Math.min(100, dE / (3 * VIS.tampak) * 100), m = VIS.tampak / (3 * VIS.tampak) * 100;
      return `<li><span>${REGIONS[r].nama}</span><span class="${lv === 'jelas' ? 'jelas' : ''}">${lv}, &Delta;E ${fmt(dE)}</span>
        <span class="bar" aria-hidden="true"><i style="width:${w}%"></i><b style="left:${m}%"></b></span></li>`;
    }).join('');
  });
  renderHeat();
}

// --- "where to look" table
const HEAT_REGIONS = ['kulit', 'bibir', 'sklera', 'konj', 'kuku', 'telapak'];
$('#o-vis').textContent = VIS.tampak.toFixed(2).replace('.', ',');
function renderHeat() {
  const isNormal = Object.keys(NORMAL).every(k => S.state[k] === NORMAL[k]);
  const swatches = [...document.querySelectorAll('#tones button')].map(b => b.style.background);
  const vals = HEAT_REGIONS.map(r => TONES.map(t => visibility(t, r, S.state, S.illum)));
  const max = Math.max(3 * VIS.tampak, ...vals.flat());
  $('#heat').innerHTML = `<thead><tr><th scope="col">Bagian tubuh</th>${TONES.map((t, i) =>
    `<th scope="col">${i + 1}<span style="background:${swatches[i]}"></span></th>`).join('')}</tr></thead><tbody>` +
    HEAT_REGIONS.map((r, ri) => `<tr><th scope="row">${REGIONS[r].nama}</th>${vals[ri].map((v, ti) => {
      const a = Math.min(1, v / max);
      const bg = `rgba(27,27,31,${(a * 0.85).toFixed(3)})`;
      return `<td class="${v >= VIS.tampak ? 'ok' : ''}" style="background:${bg};color:${a > 0.45 ? '#faf8f4' : '#1b1b1f'}" title="${REGIONS[r].nama}, warna kulit ${ti + 1}">${fmt(v)}</td>`;
    }).join('')}</tr>`).join('') + '</tbody>';
  $('#summary').textContent = isNormal ? 'Pilih salah satu kondisi di simulator untuk melihat di mana tandanya paling mudah terlihat.' : summary(vals);
}
function summary(vals) {
  const t = VIS.tampak;
  const skin = vals[0];
  const lastSkin = skin.reduce((acc, v, i) => (v >= t ? i + 1 : acc), 0);
  const others = HEAT_REGIONS.slice(1).map((r, i) => ({ r, all: vals[i + 1].every(v => v >= t), min: Math.min(...vals[i + 1]) }))
    .filter(o => o.all).sort((a, b) => b.min - a.min).map(o => REGIONS[o.r].nama.toLowerCase());
  let s = lastSkin === 10 ? 'Di kulit wajah tanda ini masih terlihat pada semua warna kulit.'
    : lastSkin === 0 ? 'Di kulit wajah tanda ini belum terlihat pada warna kulit mana pun.'
    : `Di kulit wajah tanda ini terlihat sampai warna kulit ${lastSkin}; pada warna ${lastSkin + 1} sampai 10 hampir tidak terlihat.`;
  s += others.length ? ` Pada semua warna kulit, periksa: ${others.join(', ')}.` : ' Tidak ada bagian tubuh yang menunjukkannya jelas pada semua warna kulit; coba nilai yang lebih berat.';
  return s;
}

// --- events
$('#tones').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.tone = +b.dataset.tone; update(); } });
$('#presets').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.state = { ...PRESETS[b.dataset.preset] }; update(); } });
for (const k in SLIDERS) $('#' + k).addEventListener('input', e => { S.state[k] = +e.target.value; update(); });
$('#lights').addEventListener('change', e => { S.illum = e.target.value; update(); });
$('#compare').addEventListener('change', e => { S.compare = e.target.checked; update(); });

// --- quiz
const QSIZE = 160;
const qgeoms = SITES.map(s => buildGeometry(s.id, QSIZE));
const QSTATES = {
  normal: () => ({ ...NORMAL }),
  pucat: () => ({ ...NORMAL, hb: 6 + Math.random() * 2.5 }),
  ikterus: () => ({ ...NORMAL, bili: 6 + Math.random() * 10 }),
  sianosis: () => ({ ...NORMAL, spo2: 70 + Math.round(Math.random() * 10) }),
};
const NAMA = { normal: 'normal', pucat: 'pucat (anemia)', ikterus: 'ikterus (kuning)', sianosis: 'sianosis (kebiruan)' };
const LAMPU = { D65: 'cahaya siang', LED: 'lampu LED putih', TL: 'lampu neon', A: 'lampu pijar kuning' };
const Q = { benar: 0, total: 0, cur: null };
$('#qtiles').innerHTML = SITES.map(s => `<figure><canvas width="${QSIZE}" height="${QSIZE}" aria-label="${s.nama}"></canvas><figcaption>${s.nama}</figcaption></figure>`).join('');

function newQuestion() {
  const kinds = Object.keys(QSTATES);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const tone = Math.random() < 0.6 ? 6 + Math.floor(Math.random() * 5) : 1 + Math.floor(Math.random() * 5);
  const illum = Math.random() < 0.7 ? 'D65' : ['LED', 'TL', 'A'][Math.floor(Math.random() * 3)];
  const state = QSTATES[kind]();
  Q.cur = { kind, tone, illum, state };
  $('#qmeta').textContent = `Pasien dengan warna kulit ${tone}, di bawah ${LAMPU[illum]}.`;
  const L = luts(TONES[tone - 1], state, illum);
  document.querySelectorAll('#qtiles canvas').forEach((c, i) => draw(c, qgeoms[i], L, null));
  document.querySelectorAll('#answers button').forEach(b => { b.disabled = false; b.classList.remove('dipilih'); });
  $('#feedback').textContent = '';
}
$('#answers').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || !Q.cur || b.disabled) return;
  const { kind, tone, illum, state } = Q.cur;
  const ok = b.dataset.a === kind;
  Q.total++; if (ok) Q.benar++;
  document.querySelectorAll('#answers button').forEach(x => { x.disabled = true; });
  b.classList.add('dipilih');
  $('#score').textContent = `${Q.benar} dari ${Q.total} benar`;
  let why = '';
  if (kind !== 'normal') {
    const t = TONES[tone - 1];
    const ranked = HEAT_REGIONS.map(r => ({ r, dE: visibility(t, r, state, illum) })).sort((a, b) => b.dE - a.dE);
    const best = ranked[0], skin = ranked.find(x => x.r === 'kulit');
    const val = kind === 'pucat' ? `Hb ${fmt(state.hb)} g/dL` : kind === 'ikterus' ? `bilirubin ${fmt(state.bili)} mg/dL` : `SpO2 ${fmt(state.spo2, 0)}%`;
    why = ` (${val}). Paling jelas di ${REGIONS[best.r].nama.toLowerCase()} (ΔE ${fmt(best.dE)}); di kulit wajah ${level(skin.dE)} (ΔE ${fmt(skin.dE)}).`;
  } else why = '. Tidak ada tanda yang disimulasikan.';
  $('#feedback').innerHTML = `<b class="${ok ? 'benar' : 'salah'}">${ok ? 'Benar.' : 'Belum tepat.'}</b> Kondisinya ${NAMA[kind]}${why}`;
});
$('#next').addEventListener('click', newQuestion);

update();
newQuestion();
