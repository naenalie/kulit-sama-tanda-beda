// Body sites a nurse inspects. Each region scales the patient's skin-tone
// parameters: melK (melanin vs facial skin), bloodK (capillary blood),
// biliK (bilirubin binding; sclera is rich in elastin), dEpi (cm).
export const REGIONS = {
  kulit:  { nama: 'Kulit wajah', melK: 1, dEpi: 0.008, bloodK: 1, biliK: 1 },
  bibir:  { nama: 'Bibir', melK: 0.45, dEpi: 0.003, bloodK: 15, biliK: 0.8 },
  sklera: { nama: 'Sklera (putih mata)', melK: 0, dEpi: 0.002, bloodK: 0.25, biliK: 3, scat: 5 },
  konj:   { nama: 'Konjungtiva kelopak bawah', melK: 0.03, dEpi: 0.003, bloodK: 10, biliK: 1.5 },
  telapak:{ nama: 'Telapak tangan', melK: 0.15, dEpi: 0.02, bloodK: 3, biliK: 1.2 },
  kuku:   { nama: 'Bantalan kuku', melK: 0, dEpi: 0.03, epiScat: 0.3, bloodK: 8, biliK: 1 },
  // Not inspected, only drawn. fixedMel ignores the patient's skin tone.
  iris:   { nama: 'Iris', fixedMel: 0.35, melK: 1, dEpi: 0.01, bloodK: 0.3, biliK: 0 },
  rambut: { nama: 'Bulu mata', fixedMel: 0.9, melK: 1, dEpi: 0.03, bloodK: 0, biliK: 0 },
  putih:  { nama: 'Ujung kuku', flat: 0.72 },
};

// What each tile shows and which regions are worth checking there.
export const SITES = [
  { id: 'pipi', nama: 'Pipi', regions: ['kulit'] },
  { id: 'mata', nama: 'Mata', regions: ['sklera', 'konj', 'kulit'] },
  { id: 'mulut', nama: 'Bibir', regions: ['bibir', 'kulit'] },
  { id: 'kuku', nama: 'Kuku jari', regions: ['kuku', 'kulit'] },
  { id: 'tangan', nama: 'Telapak tangan', regions: ['telapak', 'kulit'] },
];

// Where textbooks for dark skin say to look, per sign.
export const LIHAT = {
  pucat: ['konj', 'telapak', 'kuku', 'bibir'],
  ikterus: ['sklera', 'telapak'],
  sianosis: ['bibir', 'kuku', 'konj'],
  merah: ['kulit'],
};
