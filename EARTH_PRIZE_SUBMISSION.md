# ShadeCanopy - The Earth Prize 2027 Submission Brief

## Project identity

**Project name:** ShadeCanopy  
**Contest:** The Earth Prize 2027  
**Cash prize:** $10,000  
**Submission close date:** January 31, 2027  
**Live demo placeholder:** https://aariv.xyz/shadecanopy/  
**Project type:** Open-source environmental engineering planning studio

## Environmental problem

Extreme heat is one of the most direct climate risks facing students, transit riders, patients, and outdoor workers. Asphalt schoolyards, exposed transit stops, and long clinic or school walking routes can become much hotter than the surrounding air during heatwaves. Small municipal agencies and school districts often know that shade and surface cooling matter, but they lack a transparent way to compare limited capital options before hiring consultants.

The core decision problem is spatial and financial: a fixed budget can be spread uniformly, or it can be concentrated where surface temperatures, pedestrian exposure, and vulnerability overlap. A uniform program is easy to administer but can miss the hottest and most-used blocks. A hotspot-targeted program can produce more cooling per dollar, but only if siting rules, water demand, maintenance cost, and equity constraints are explicit.

## Scientific solution

ShadeCanopy is a deterministic browser-based physical energy-balance and municipal-budget planning model. It represents an illustrative school-corridor neighborhood as an 8 by 6 grid of 30 m by 30 m synthetic blocks. Each block has a dominant land use: schoolyard, transit stop, asphalt lot, residential street, or clinic walk.

For each cell and heat scenario, the model estimates:

- Peak surface temperature
- Mean radiant temperature proxy
- Wet-Bulb Globe Temperature screening proxy
- Pedestrian-weighted heat-stress exposure hours
- Shaded-walkway coverage
- Capital cost, annual water and maintenance cost, annual water demand, and direct 10-year CO2e sequestration

The simplified surface balance is:

```text
absorbed solar = solar irradiance x solar exposure x canopy transmittance x (1 - effective albedo)
net heating = absorbed solar - evapotranspiration flux - ground conduction
surface excess = net heating / (convective exchange + radiative exchange)
MRT proxy = air temperature + 0.58 x (surface temperature - air temperature)
WBGT proxy = 0.7 x wet bulb + 0.2 x globe proxy + 0.1 x dry bulb
```

Four interventions are parameterized in the open source code: Native Shade Tree, High-Albedo Cool Pavement, Permeable Bioswale, and Shade Sail Canopy. Each has documented albedo, canopy transmittance, evapotranspiration cooling, upfront cost, annual water and maintenance cost, annual water use, siting compatibility, shade coverage, and direct 10-year CO2e sequestration.

| Intervention | Upfront cost | Annual water and maintenance | Albedo | Treated fraction | Canopy transmittance | ET cooling | Water use | Shade gain | 10-year CO2e |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Native Shade Tree | $3,200 | $165/year | 0.30 | 0.48 | 0.22 | 66 W/m2 | 3,200 L/year | 78 m2 | 520 kg |
| High-Albedo Cool Pavement | $6,800 | $190/year | 0.52 | 0.78 | 1.00 | 0 W/m2 | 140 L/year | 0 m2 | 0 kg |
| Permeable Bioswale | $3,900 | $260/year | 0.35 | 0.42 | 0.93 | 48 W/m2 | 1,700 L/year | 16 m2 | 160 kg |
| Shade Sail Canopy | $4,200 | $140/year | 0.50 | 0.38 | 0.16 | 0 W/m2 | 60 L/year | 64 m2 | 0 kg |

These are editable planning assumptions for the synthetic reference district, not vendor quotes or measured performance claims.

## Quantified modelled impact

For the deterministic Heatwave School Corridor preset, the reference run uses:

- Peak air temperature: 102 deg F
- Solar irradiance: 980 W/m2
- Relative humidity: 38 percent
- Wind speed: 1.4 m/s
- Capital budget: $25,000
- Synthetic grid: 48 illustrative neighborhood blocks

The current deterministic reference output for the ShadeCanopy Hotspot-Targeted Plan is:

- Capital used: $24,400, leaving $600 unspent because intervention costs are discrete
- Peak modelled surface temperature: 162.8 deg F baseline to 156.6 deg F treated plan
- Peak modelled surface temperature drop: 6.2 deg F
- Mean modelled surface temperature drop: 7.7 deg F
- Shaded-walkway coverage: 12.8 percent to 16.2 percent, a 3.4 percentage-point increase
- Pedestrian-weighted heat-stress exposure avoided: 359.1 modelled person-hours during the peak-period exposure index
- Annual water demand: 16,120 L
- Water-efficiency ratio: 22.3 pedestrian-weighted heat-stress hours avoided per 1,000 L/year
- Direct 10-year CO2e sequestration: 2,600 kg
- Targeted planning benefit score: 7,534.1 versus 1,839.2 for naive uniform spending
- Targeted versus naive benefit ratio: 4.1x
- Reference SHA-256 audit digest: `cee03471906146f7b7b854b1a6be837d6d4233e20d7a7109569066c101d14866`

These numbers are reproducible model outputs for the fixed synthetic scenario, not measured city results. The exact digest can change if model parameters or documentation are intentionally revised; the in-browser audit card always reflects the current code.

## Why the optimization matters

The naive baseline rotates intervention types across a spatially uniform low-discrepancy cell order without considering hotspots or pedestrian priority. ShadeCanopy instead scores candidate cell-intervention pairs using transparent factors for surface hotspot severity, heat-stress reduction, pedestrian exposure, shaded access, and direct sequestration. The transparent candidate score is `planning weight x hotspot multiplier x (2.15 x surface drop + 1.25 x MRT drop + 3.4 x WBGT drop + 9 x heat-stress-hours drop) + 0.13 x shade gain + 1.25 x metric tons of direct CO2e + severe hotspot benefit`. The severe hotspot term is `max(0, baseline surface - 148) x surface drop x 0.75`, with temperatures in deg F. This score is dimensionless and is used only for relative allocation. A greedy benefit-per-dollar allocator is included as a benchmark. The main plan uses exact dynamic programming over one intervention per cell with a hard integer-dollar budget cap and produces a cost-benefit Pareto frontier.

This matters because heat mitigation resources are scarce. The reference run shows that a targeting rule can produce a substantially higher planning benefit score than uniform spending while staying within the same budget. The model does not hide the tradeoff: trees provide cooling and sequestration but require water and maintenance; shade sails use little water but have no direct sequestration; reflective pavement is capital intensive; bioswales combine water storage with moderate cooling.

## Scalability and open-source equity

ShadeCanopy is intentionally lightweight and reproducible:

- Plain HTML, CSS, and JavaScript
- Zero runtime dependencies
- No build step
- No external API keys
- No trackers, external fonts, or CDN assets
- Strict offline Content Security Policy
- Local static server included
- MIT license

Because the model is transparent, a school district or student team can replace the illustrative grid and intervention parameters with locally validated costs, tree species, water constraints, albedo values, and climate projections. The optimizer and audit chain do not depend on proprietary services. This structure supports equitable reuse by organizations that cannot afford proprietary climate-planning software.

## Validation and auditability

The repository includes deterministic checks for:

- Surface temperature monotonicity with solar input, albedo, wind, shade, and evapotranspiration
- Wet-bulb humidity response
- Budget constraint enforcement
- Targeted optimizer performance relative to naive and greedy baselines
- Pareto frontier ordering
- SHA-256 known-answer vectors
- Canonical JSON determinism
- CSV spreadsheet formula-injection escaping
- Bookmark round trips and hostile-input rejection
- Static HTML, CSP, accessibility, and code-hygiene invariants

The browser also runs more than 20 deterministic in-page self-tests. Canonical audit JSON has no timestamp, so identical inputs produce identical SHA-256 digests.

## Honest synthetic-model disclosure

ShadeCanopy is a planning and education prototype. It uses synthetic illustrative neighborhood blocks and deterministic scenario physics. It does not use live satellite imagery, real-time sensor networks, measured pedestrian counts, parcel-level infrastructure data, or measured health outcomes. It must not be represented as a digital twin of a real city.

The WBGT value is a screening proxy rather than a certified exposure measurement. Intervention thermal effects are planning-block equivalent estimates for the treated exposure zone, not spatially resolved CFD or parcel-scale canopy simulations. The sequestration term counts direct sequestration only and assigns zero direct sequestration to shade sails and reflective pavement. Real projects require local validation of soil volume, tree survival, utility clearances, accessibility, maintenance responsibility, stormwater rules, heat-health thresholds, and community preference.

## Required AI disclosure

AI assistance was used to help design, implement, document, and test this software prototype. The authors remain responsible for reviewing all equations, assumptions, data inputs, security properties, and claims before submission or real-world use. No AI output should be treated as engineering certification, medical guidance, or measured environmental evidence.

## Demo and reproducibility instructions

1. Clone or copy the repository.
2. Run `node serve.mjs` with Node.js 20 or newer.
3. Open the printed local address.
4. Select **1-Click Run 30s Judge Demo**.
5. Inspect the heatmap, intervention table, optimizer comparison, Pareto frontier, self-tests, bookmark, and SHA-256 audit card.
6. Run `node --test tests/*.test.mjs` for the zero-dependency test suite.

## Open-source license

MIT. See `LICENSE`.
