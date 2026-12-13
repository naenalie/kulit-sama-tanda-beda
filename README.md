# Kulit Sama, Tanda Beda

**Same skin, different signs.** A physically based simulator that shows how pallor, cyanosis, jaundice and redness look on ten skin tones, from very light to very dark, so nursing students learn where to look on every patient.

**Live:** https://naenalie.github.io/kulit-sama-tanda-beda/ (interface in Bahasa Indonesia)

![Kulit Sama, Tanda Beda](docs/screenshot.png)

> Educational tool for nursing students. It is not a diagnostic tool and not a medical device. Colours are a physical model, not photographs of patients.

## Why

Nursing and medical textbooks teach clinical signs mostly with photos of light skin. Cyanosis is described as "blue lips", jaundice as "yellow skin", pallor as "pale skin". On dark skin those descriptions fail: the skin itself hides the change, and the sign has to be looked for in the sclera, the inner eyelid, the nail beds, the palms or the lips. Studies of medical textbooks have repeatedly found that dark skin is badly under-represented (Louie & Wilkes 2018), and pulse-oximetry research since 2020 has shown how skin tone can hide hypoxaemia in practice.

The simulator lets a student pick a skin tone, set a sign by its clinical number (Hb in g/dL, SpO2 in %, bilirubin in mg/dL), and see the same patient at normal values and with the sign, side by side, at five body sites and under four kinds of room light. A second view tells them, for every skin tone, which site shows the sign first. A quiz asks them to spot the sign on random patients, biased towards darker skin.

## What it does

| View | What the student gets |
|---|---|
| **Simulator** | Ten Monk Skin Tone patients; cheek, eye, lips, fingernail and palm rendered with the sign on the right and the same patient at normal values on the left; four light sources (daylight, white LED, fluorescent tube, warm bulb); a per-site readout of how visible the change is. |
| **Lihat di mana?** (Where to look) | A table of six sites × ten skin tones marking where the current sign is visible, with a sentence naming the best site for each tone. |
| **Kuis** | Random patient, random sign and severity, light source; the answer names the site where it was easiest to see. |

## Architecture

```mermaid
flowchart LR
  subgraph data["Measured data (build time)"]
    CIE["CIE 1931 2° CMFs,<br/>D65 / A / LED-B3 / FL2"] --> D[js/data.js]
    Prahl["HbO2 / Hb extinction<br/>(Prahl)"] --> D
  end
  subgraph model["Spectral tissue model"]
    D --> M["js/model.js<br/>two-layer Kubelka-Munk<br/>melanin · blood · bilirubin"]
    S["js/sites.js<br/>per-site tissue (lips, sclera,<br/>conjunctiva, nail bed, palm)"] --> M
    MST["Monk Skin Tone swatches"] --> F["tools/fit-tones.mjs"] --> T["js/tones.js<br/>melanin per tone"]
    T --> M
  end
  M --> C["js/color.js<br/>spectrum → XYZ → CIELAB / sRGB<br/>Bradford adaptation, CIEDE2000"]
  C --> A["js/analysis.js<br/>visibility & thresholds"]
  C --> L["js/render.js<br/>LUT over melanin × blood,<br/>CPU shading"]
  G["js/textures.js<br/>procedural geometry per site"] --> L
  A --> UI["js/app.js (UI, quiz)"]
  L --> UI
  A --> E["tools/eval.mjs → docs/hasil.md"]
```

Everything runs in the browser with no server, no build step and no dependencies. The renderer is a small software rasteriser, so it also works where WebGL is unavailable.

## Method

**Tissue optics.** Each site is a two-layer Kubelka-Munk slab: a thin epidermis containing melanin over a semi-infinite dermis containing blood and bilirubin, computed every 10 nm from 380 to 780 nm. Absorption follows Jacques (2013): eumelanin 6.6·10¹¹·λ⁻³·³³, pheomelanin 2.9·10¹⁴·λ⁻⁴·⁷⁵, the tissue baseline, and reduced scattering 46·(λ/500)⁻¹·⁴²¹ cm⁻¹. Oxy- and deoxyhaemoglobin use Prahl's molar extinction table; bilirubin is a Gaussian band at 453 nm (55 000 M⁻¹cm⁻¹). K = 2μa and S = 0.75μs′.

**Skin tones.** The ten Monk Skin Tone swatches (Monk 2019, CC BY 4.0) are matched by fitting one number per tone, the epidermal melanin fraction. Blood volume and the eumelanin share (0.74, constant across skin types per Del Bino et al. 2015) are shared by everyone, so tones differ only in melanin, as real people do. Mean CIEDE2000 between model and swatch: **2.63**.

**From numbers to tissue.** Hb sets haemoglobin concentration, SpO2 sets capillary saturation (arterial minus ~12 points), bilirubin is scaled by a single tissue factor, and redness multiplies dermal blood volume. Each site has its own melanin, epidermal thickness, blood and bilirubin multipliers (the sclera has no melanin and binds bilirubin strongly; lips and the inner eyelid are thin and blood-rich; the nail plate is a nearly clear layer over a capillary bed).

**Colour.** Spectra are integrated against the CIE 1931 observer under the chosen light, converted to CIELAB relative to that light's white (the eye adapts), and to sRGB through a Bradford transform to D65. Visibility is CIEDE2000 between the tissue with the sign and the same tissue at normal values.

**Calibration with two clinical facts, both from light skin.**
1. Observers start to agree on lip cyanosis at about SpO2 80% (Comroe & Botelho 1947). The colour difference the model gives there, **ΔE00 1.64**, becomes the "visible" threshold for every sign.
2. Scleral icterus appears at about 2–3 mg/dL bilirubin. The tissue bilirubin factor is set so a light sclera crosses the threshold at 3 mg/dL.

Nothing is tuned on dark skin. Every dark-skin result is a prediction of the physics.

## Results

Full tables: [docs/hasil.md](docs/hasil.md) (generated by `node tools/eval.mjs`; CI fails if they drift from the code).

Value at which each sign becomes visible, MST 2 (light) / 6 (medium) / 10 (very dark), D65:

| Sign | Facial skin | Best other site |
|---|---|---|
| Jaundice (bilirubin, mg/dL) | 7 / never / never | Sclera: 3 / 3 / 3 |
| Cyanosis (SpO2, %) | never / never / never | Conjunctiva: 78.4 / 78.2 / 77.1; lips: 80 / 77.2 / 65.7 |
| Pallor (Hb, g/dL) | 7.9 / 4.4 / never | Conjunctiva and nail bed: 11.5 and 11 on all tones |
| Redness (× blood flow) | 1.5 / 2.0 / never | Conjunctiva, lips, nail bed: ~1.2–1.3 on all tones |

What the model says, in plain words:
- On skin of tone 6 and darker, **jaundice and pallor cannot be judged from the face at all**; the sclera, the inner eyelid and the nail bed show them at the same values on every tone.
- **Lip cyanosis needs a much lower SpO2 on dark skin** (65.7% at MST 10 against 80% at MST 2); the inner eyelid and nail bed keep almost the same threshold on every tone.
- **Anaemia hides cyanosis.** At Hb 8 g/dL the lips of the darkest tone never look cyanotic in the simulated range.
- **Room light matters little after adaptation.** A white LED moves the scleral jaundice threshold from 3.0 to 2.7 mg/dL; a warm bulb moves lip cyanosis on light skin from 80% to 76.9%.
- Render cost: five 240×240 tiles in about 160 ms on the CPU of the cloud test machine, after a one-off 250 ms geometry build.

How this compares with clinical teaching: facial jaundice in the model shows at 7 mg/dL on light skin, where textbooks say about 5; conjunctival pallor at 11.5 g/dL is earlier than the 9–10 often quoted, because the threshold here is "a trained eye comparing with normal", not "a doctor noticing unprompted".

## Research

**Background.** Aliaga, Sun, Jensen et al. (Meta Reality Labs & EPFL, *A Hyperspectral Space of Skin Tones for Inverse Rendering of Biophysical Skin Properties*, EGSR 2023) showed that a compact spectral model of melanin and blood can reproduce real skin tones across the full range. Their goal was digital humans. This project takes the same idea in a different direction: a small, open, physically grounded model of a few chromophores is enough to *teach* where clinical signs remain visible on darker skin.

**What already exists, and how this is different** (searched December 2026):

| Found | What it is | Difference |
|---|---|---|
| AR filters for skin-tone education, University of Florida (Frontiers in VR, 2024) | Image overlays on a camera feed | Not physics-based, not open, no clinical units |
| Instructional videos on skin assessment (J. of Professional Nursing / JPAR, 2025) | Video | Not interactive |
| Virtual dermatology agents (Frontiers, 2025) | Unity patients for rashes | No cyanosis, jaundice or pallor; not open |
| Jaundice moulage, cyanosis neonatal mannequins | Physical simulation | Fixed colours, one skin tone per kit |
| Mind the Gap (Mukwende et al.) handbook | Photo atlas of conditions on dark skin | Static photos, not parameterised |
| Spectral skin papers (Jacques 2013; Aliaga 2023; a BIT paper simulating blood on skin spectra) | Models in papers | No tool for students, no clinical signs |
| Neonatal jaundice detection apps on GitHub | Classify photos | Detection, not teaching |

No open simulator was found that turns clinical numbers (Hb, SpO2, bilirubin) into a physically based picture across skin tones and body sites.

**Where we searched:** Google and Bing (English and Indonesian), Google Scholar, GitHub (code and repositories), CodePen, Itch.io, Product Hunt, YouTube, Reddit, X (through search), patent search, Indonesian university skripsi repositories (through search), and Chinese and Japanese terms for skin-tone clinical sign simulation.

## Limits

- Two calibration points, both on light skin. The dark-skin predictions are physics, not validated observations; a study with nurses rating real patients would be the next step.
- MST 1 and 2 land on the model's lowest melanin and look the same; MST 10 needs more melanin (0.60) than the usual published range (up to 0.43).
- Bilirubin absorption is a Gaussian approximation, not a measured spectrum.
- The sclera has no melanin in the model; scleral melanosis in some dark-skinned people is not simulated.
- Textures are procedural and stylised so that colour, not anatomy, carries the lesson.
- A display tone curve (Y′ = 1.3·Y¹·²⁵) is applied for the screen only; visibility is computed without it. Real monitors differ.

## Run it

```bash
python3 -m http.server   # then open http://localhost:8000
npm test                 # 22 tests: CIEDE2000 reference pairs, tissue physics, tones, rendering
npm run eval             # regenerate docs/hasil.md and docs/hasil.json
npm run fit              # refit the ten skin tones
```

Node 22, no packages. `tools/build-data.py` regenerates `js/data.js` from the CIE tables (needs `colour-science`).

## Credits

- Aliaga C. et al., *A Hyperspectral Space of Skin Tones for Inverse Rendering of Biophysical Skin Properties*, Computer Graphics Forum (EGSR) 2023: the idea this builds on.
- Jacques S. L., *Optical properties of biological tissues: a review*, Phys. Med. Biol. 2013: melanin, baseline and scattering.
- Prahl S., hemoglobin molar extinction compilation, Oregon Medical Laser Center.
- Monk E., Monk Skin Tone scale, released by Google under CC BY 4.0.
- Del Bino S. et al., *Chemical analysis of constitutive pigmentation of human epidermis*, Pigment Cell Melanoma Res. 2015.
- Comroe J. H. & Botelho S., *The unreliability of cyanosis in the recognition of arterial anoxemia*, Am. J. Med. Sci. 1947.
- Sharma G., Wu W. & Dalal E., CIEDE2000 test data, 2005.

Code: MIT. Made by naenalie.
