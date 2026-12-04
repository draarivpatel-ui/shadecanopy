# ShadeCanopy

ShadeCanopy is an offline, deterministic environmental engineering browser studio for heat mitigation planning around schools, transit stops, clinic walks, residential streets, and asphalt lots. It is designed as a contest-grade prototype for The Earth Prize 2027.

The studio compares a naive uniform-spend baseline with a hotspot-targeted cooling portfolio under a hard capital budget in a synthetic planning scenario. Every calculation runs locally in plain JavaScript. There are no external dependencies, no network calls, no external fonts, no analytics, and no build step.

## Important model boundary

ShadeCanopy uses synthetic and illustrative neighborhood blocks. It is a transparent screening model with a simplified surface energy balance and capital allocator. It is not a validated municipal performance, public-health, or engineering tool. It does not use or claim live satellite feeds, real-city sensor measurements, parcel data, or measured health outcomes. All outputs are relative screening estimates that require local engineering, arboricultural, utility, public-health, and community validation before any real installation.

## Quick start

```sh
node serve.mjs
```

Open the printed local address. Do not double-click `index.html` because browsers block module scripts on many `file://` pages. The app also consists of static files, so any offline static file server can host it.

Run the deterministic test suite:

```sh
node --test tests/*.test.mjs
```

or:

```sh
npm test
```

No `npm install` is needed because the project has zero dependencies.

## Judge demo

Open `index.html` through the local server and select **1-Click Run 30s Judge Demo**. The demo:

1. Loads the Heatwave School Corridor preset with a 102 deg F peak air temperature.
2. Uses a fixed `$25,000` capital budget.
3. Runs the real exact hotspot-targeted portfolio optimizer.
4. Compares it with the naive spatially uniform product-rotation baseline.
5. Reports peak surface temperature drop, shaded-walkway coverage change, pedestrian-weighted heat-stress index units avoided, the per-event water screening quotient, and a verified SHA-256 audit digest.

Gallery previews captured after the verified judge demo live at `docs/preview-desktop.png` and `docs/preview-mobile.png`.

## Project structure

```text
index.html                  Offline browser workbench shell
styles.css                  Responsive accessible presentation
favicon.svg                 Local SVG favicon
serve.mjs                   Zero-dependency local static server
src/thermal-engine.js       Surface energy balance, MRT, WBGT proxy, grid, scenarios
src/optimizer.js            Greedy benchmark, exact portfolio solver, Pareto frontier
src/audit.js                SHA-256, canonical JSON, CSV, Markdown, bookmark codec, self-tests
src/app.js                  Browser interface and event wiring
tests/                      Node test suite
EARTH_PRIZE_SUBMISSION.md   Internal student evidence worksheet
LICENSE                     MIT license
```

## Physics implemented

The model uses a simplified steady-state afternoon surface energy balance over two area fractions in each cell: untreated area and intervention-treated area. The untreated fraction keeps the baseline albedo, full solar transmittance, and baseline evapotranspiration. The treated fraction uses the intervention albedo, canopy transmittance, and evapotranspiration cooling.

```text
treated absorbed solar = solar irradiance x solar exposure x treated canopy transmittance x (1 - treated albedo)
cell absorbed solar = untreated fraction x untreated absorbed solar + treated fraction x treated absorbed solar
cell evapotranspiration flux = baseline land-use flux + treated fraction x intervention evapotranspiration cooling
net heating in each area fraction = absorbed solar - evapotranspiration flux - ground conduction
surface excess in each area fraction = net heating / (convective exchange + radiative exchange)
cell-average surface, MRT, and WBGT = untreated fraction x untreated value + treated fraction x treated value
cell heat-stress index = untreated fraction x untreated nonlinear index + treated fraction x treated nonlinear index
MRT proxy = air temperature + 0.58 x (surface temperature - air temperature)
WBGT proxy = 0.7 x wet bulb + 0.2 x globe proxy + 0.1 x dry bulb
```

The wet-bulb approximation uses the Stull formulation. Surface excess is bounded to keep the screening model inside a plausible planning range. Deterministic solar exposure factors represent illustrative orientation and building-shade variation across the synthetic grid. Pedestrian-weighted heat stress is a peak-period person-hour exposure index based on illustrative exposed-person counts, not measured foot traffic. Coverage-weighting means a treated fraction of 0.48 applies canopy and evapotranspiration effects only to 48 percent of the cell; the remaining 52 percent stays at baseline. Outputs are not spatially resolved CFD or parcel-scale canopy simulations.

## Interventions

The model documents upfront cost, annual water and maintenance cost, albedo, treated-area canopy transmittance, treated-area evapotranspiration cooling, annual water use, and direct 10-year CO2e sequestration for:

- Native Shade Tree
- High-Albedo Cool Pavement
- Permeable Bioswale
- Shade Sail Canopy

Direct sequestration only is counted. Reflective pavement and shade sails are assigned zero direct sequestration even though they may have indirect energy benefits in a real city. This avoids overstating carbon impact.

Reference planning assumptions:

| Intervention | Upfront cost | Annual water and maintenance | Albedo | Treated fraction | Treated-area canopy transmittance | Treated-area ET cooling | Water use | Shade gain | 10-year CO2e |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Native Shade Tree | `$3,200` | `$165/year` | 0.30 | 0.48 | 0.22 | 66 W/m2 | 3,200 L/year | 78 m2 | 520 kg |
| High-Albedo Cool Pavement | `$6,800` | `$190/year` | 0.52 | 0.78 | 1.00 | 0 W/m2 | 140 L/year | 0 m2 | 0 kg |
| Permeable Bioswale | `$3,900` | `$260/year` | 0.35 | 0.42 | 0.93 | 48 W/m2 | 1,700 L/year | 16 m2 | 160 kg |
| Shade Sail Canopy | `$4,200` | `$140/year` | 0.50 | 0.38 | 0.16 | 0 W/m2 | 60 L/year | 64 m2 | 0 kg |

These are editable planning assumptions for the synthetic reference district, not vendor quotes or measured performance claims.

## Corrected reference preset output

These deterministic values come from thermal model `shadecanopy-thermal-1.1.0` after coverage-weighted partial-area correction. They are synthetic screening outputs for one heatwave afternoon, not measured field results.

| Metric | Corrected deterministic value |
| --- | ---: |
| Capital used | `$24,400` of `$25,000` (`$600` unspent) |
| Peak modelled surface temperature | 162.8 to 156.6 deg F, a 6.2 deg F drop |
| Mean modelled surface temperature drop | 3.6 deg F |
| Mean modelled MRT proxy drop | 2.1 deg F |
| Mean modelled WBGT proxy drop | 0.4 deg F |
| Heat-stress exposure avoided | 157.7 person-hour index units in this single scenario |
| Shaded-walkway coverage | 12.8 percent to 16.2 percent, up 3.4 percentage points |
| Annual water demand | 16,120 L/year |
| Per-event water screening quotient | 9.8 person-hour index units per 1,000 L/year, not annualized |
| Direct 10-year CO2e sequestration | 2,600 kg |
| Planning benefit score | 3,510.3 targeted versus 1,012.0 naive, a 3.5x ratio |
| Reference SHA-256 audit digest | `16fc80dc6108332cb6fd27fa96e497a67067193de44f0dc6e219bd968beeadb9` |

The per-event water screening quotient divides one scenario's peak-period exposure-index reduction by annual water demand. It is useful only as a reproducible screening quotient; it is not an annual water-efficiency performance claim. Peak values are grid-wide extrema and may come from different cells before and after treatment.

## Optimizer

The workbench includes three deterministic allocators:

1. A naive baseline that rotates intervention types across a spatially uniform low-discrepancy cell order without regard to hotspots or pedestrian priority.
2. A benefit-per-dollar greedy hotspot allocator.
3. An exact dynamic-programming allocator over one intervention per cell with a hard integer-dollar budget cap.

The exact allocator produces the ShadeCanopy Hotspot-Targeted Plan and a cost-benefit Pareto frontier. The transparent candidate score is `planning weight x hotspot multiplier x (2.15 x surface drop + 1.25 x MRT drop + 3.4 x WBGT drop + 9 x heat-stress-hours drop) + 0.13 x shade gain + 1.25 x metric tons of direct CO2e + severe hotspot benefit`. The severe hotspot term is `max(0, baseline surface - 148) x surface drop x 0.75`, with temperatures in deg F. This score is dimensionless and is used only for relative allocation. It is a planning score, not a claim of health causality.

## Audit and sharing

`src/audit.js` implements:

- Pure JavaScript SHA-256
- Canonical JSON serialization
- CSV output with spreadsheet formula-injection escaping
- Markdown audit output
- Strict `#sc=` base64url bookmark encoding and decoding
- Rejection of malformed, overlong, whitespace-bearing, schema-mismatched, and unknown-cell bookmark input
- More than 20 deterministic in-page self-tests

No timestamp is written into the audit object, so identical inputs produce identical canonical JSON and identical digests. The browser audit brief is recomputed from the active bookmark plan state, so manual placements are digested as manual placements. Optimizer scores are included only in a clearly labelled reference section.

## Accessibility and offline hygiene

- Strict offline Content Security Policy
- Zero inline scripts and zero inline styles
- Zero `innerHTML` use
- Keyboard-selectable SVG grid cells
- `aria-live="polite"` proof card
- Visible focus states
- Responsive layout
- No emoji and no external assets

## License

MIT. See `LICENSE`.
