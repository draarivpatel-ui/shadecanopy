import test from "node:test";
import assert from "node:assert/strict";
import {
  CELL_AREA_M2,
  GRID_COLUMNS,
  GRID_ROWS,
  INTERVENTIONS,
  INTERVENTION_KEYS,
  LAND_USES,
  NEIGHBORHOOD_GRID,
  SCENARIOS,
  computeCellThermalState,
  createNeighborhoodGrid,
  getCellById,
  isInterventionCompatible,
  normalizePlacements,
  normalizeScenario,
  simulateNeighborhood,
  wetBulbTemperatureF
} from "../src/thermal-engine.js";

const preset = SCENARIOS["heatwave-school-corridor"];

function assertClose(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected}, got ${actual}`);
}

test("grid has the required 8 columns", () => {
  assert.equal(GRID_COLUMNS, 8);
});

test("grid has the required 6 rows", () => {
  assert.equal(GRID_ROWS, 6);
});

test("grid contains exactly 48 planning cells", () => {
  assert.equal(NEIGHBORHOOD_GRID.length, 48);
});

test("grid cell ids are unique", () => {
  assert.equal(new Set(NEIGHBORHOOD_GRID.map((cell) => cell.id)).size, 48);
});

test("grid rows and columns stay inside bounds", () => {
  for (const cell of NEIGHBORHOOD_GRID) {
    assert.ok(cell.row >= 0 && cell.row < GRID_ROWS, cell.id);
    assert.ok(cell.column >= 0 && cell.column < GRID_COLUMNS, cell.id);
  }
});

test("grid uses all five required land use classes", () => {
  const present = new Set(NEIGHBORHOOD_GRID.map((cell) => cell.landUseKey));
  for (const key of ["schoolyard", "transit-stop", "asphalt-lot", "residential-street", "clinic-walk"]) {
    assert.ok(present.has(key), key);
  }
});

test("each grid cell uses the documented synthetic area", () => {
  for (const cell of NEIGHBORHOOD_GRID) {
    assert.equal(cell.areaM2, CELL_AREA_M2);
  }
});

test("grid creation is deterministic", () => {
  assert.deepEqual(createNeighborhoodGrid(), createNeighborhoodGrid());
});

test("solar exposure factors are deterministic and bounded", () => {
  for (const cell of NEIGHBORHOOD_GRID) {
    assert.ok(cell.solarExposureFactor >= 0.9 && cell.solarExposureFactor <= 1.1, cell.id);
  }
});

test("priority corridors include school, transit, and clinic cells", () => {
  for (const cell of NEIGHBORHOOD_GRID) {
    const expected = ["schoolyard", "transit-stop", "clinic-walk"].includes(cell.landUseKey);
    assert.equal(cell.priorityCorridor, expected, cell.id);
  }
});

for (const key of INTERVENTION_KEYS) {
  test(`${key} documents required physical and cost parameters`, () => {
    const intervention = INTERVENTIONS[key];
    assert.ok(Number.isInteger(intervention.upfrontCostDollars));
    assert.ok(intervention.upfrontCostDollars > 0);
    assert.ok(intervention.annualWaterMaintenanceCostDollars >= 0);
    assert.ok(intervention.waterLitersPerYear >= 0);
    assert.ok(intervention.albedo >= 0 && intervention.albedo <= 1);
    assert.ok(intervention.coverageFraction >= 0 && intervention.coverageFraction <= 1);
    assert.ok(intervention.canopyTransmittance >= 0 && intervention.canopyTransmittance <= 1);
    assert.ok(intervention.evapotranspirationCoolingWm2 >= 0);
    assert.ok(intervention.co2eSequestration10yrKg >= 0);
    assert.ok(intervention.compatibleLandUses.length > 0);
  });
}

test("tree and bioswale carry positive direct sequestration", () => {
  assert.ok(INTERVENTIONS["native-shade-tree"].co2eSequestration10yrKg > 0);
  assert.ok(INTERVENTIONS["permeable-bioswale"].co2eSequestration10yrKg > 0);
});

test("pavement and sail honestly report zero direct sequestration", () => {
  assert.equal(INTERVENTIONS["high-albedo-cool-pavement"].co2eSequestration10yrKg, 0);
  assert.equal(INTERVENTIONS["shade-sail-canopy"].co2eSequestration10yrKg, 0);
});

test("judge preset is exactly 102 deg F peak air temperature", () => {
  assert.equal(preset.airTemperatureF, 102);
});

test("all built-in scenarios normalize successfully", () => {
  for (const scenario of Object.values(SCENARIOS)) {
    assert.equal(normalizeScenario(scenario).key, scenario.key);
  }
});

test("unknown scenario key is rejected", () => {
  assert.throws(() => normalizeScenario("not-a-scenario"), /Unknown heat scenario/);
});

test("non-finite scenario temperature is rejected", () => {
  assert.throws(() => normalizeScenario({ ...preset, airTemperatureF: Number.NaN }), /finite/);
});

test("out-of-range humidity is rejected", () => {
  assert.throws(() => normalizeScenario({ ...preset, relativeHumidity: 1.4 }), /Relative humidity/);
});

test("out-of-range solar irradiance is rejected", () => {
  assert.throws(() => normalizeScenario({ ...preset, solarIrradianceWm2: 1500 }), /Solar irradiance/);
});

test("out-of-range wind speed is rejected", () => {
  assert.throws(() => normalizeScenario({ ...preset, windSpeedMps: -1 }), /Wind speed/);
});

test("out-of-range sunlit hours are rejected", () => {
  assert.throws(() => normalizeScenario({ ...preset, sunlitHours: 0 }), /Sunlit hours/);
});

test("wet bulb approximation is plausible at 30 deg C and 50 percent humidity", () => {
  const value = wetBulbTemperatureF(86, 0.5);
  assert.ok(value > 70 && value < 75, `unexpected wet bulb ${value}`);
});

for (const humidity of [0.2, 0.4, 0.6, 0.8]) {
  test(`wet bulb remains below dry bulb at ${humidity} humidity for hot dry air`, () => {
    assert.ok(wetBulbTemperatureF(102, humidity) < 102);
  });
}

test("wet bulb increases with humidity", () => {
  assert.ok(wetBulbTemperatureF(100, 0.7) > wetBulbTemperatureF(100, 0.3));
});

for (const cellId of ["r1c0", "r2c1", "r0c5"]) {
  test(`surface temperature increases with solar irradiance at ${cellId}`, () => {
    const cell = getCellById(cellId);
    const low = computeCellThermalState(cell, { ...preset, solarIrradianceWm2: 700 }, null);
    const high = computeCellThermalState(cell, { ...preset, solarIrradianceWm2: 1000 }, null);
    assert.ok(high.surfaceTemperatureF > low.surfaceTemperatureF);
  });
}

for (const cellId of ["r1c0", "r2c1", "r0c2"]) {
  test(`surface temperature decreases with higher wind at ${cellId}`, () => {
    const cell = getCellById(cellId);
    const calm = computeCellThermalState(cell, { ...preset, windSpeedMps: 0.5 }, null);
    const breezy = computeCellThermalState(cell, { ...preset, windSpeedMps: 4.5 }, null);
    assert.ok(breezy.surfaceTemperatureF < calm.surfaceTemperatureF);
  });
}

test("high-albedo pavement raises effective albedo on asphalt", () => {
  const cell = getCellById("r1c0");
  const base = computeCellThermalState(cell, preset, null);
  const cool = computeCellThermalState(cell, preset, "high-albedo-cool-pavement");
  assert.ok(cool.effectiveAlbedo > base.effectiveAlbedo);
});

test("high-albedo pavement lowers asphalt surface temperature", () => {
  const cell = getCellById("r1c0");
  const base = computeCellThermalState(cell, preset, null);
  const cool = computeCellThermalState(cell, preset, "high-albedo-cool-pavement");
  assert.ok(cool.surfaceTemperatureF < base.surfaceTemperatureF);
});

test("tree canopy transmittance reduces transmitted solar energy", () => {
  const cell = getCellById("r2c1");
  const base = computeCellThermalState(cell, preset, null);
  const tree = computeCellThermalState(cell, preset, "native-shade-tree");
  assert.ok(tree.transmittedSolarWm2 < base.transmittedSolarWm2);
});

test("tree canopy lowers surface temperature in a schoolyard", () => {
  const cell = getCellById("r2c1");
  const base = computeCellThermalState(cell, preset, null);
  const tree = computeCellThermalState(cell, preset, "native-shade-tree");
  assert.ok(tree.surfaceTemperatureF < base.surfaceTemperatureF);
});

test("tree canopy lowers mean radiant temperature in a schoolyard", () => {
  const cell = getCellById("r2c1");
  const base = computeCellThermalState(cell, preset, null);
  const tree = computeCellThermalState(cell, preset, "native-shade-tree");
  assert.ok(tree.meanRadiantTemperatureF < base.meanRadiantTemperatureF);
});

test("shade sail lowers WBGT proxy at a transit stop", () => {
  const cell = getCellById("r0c5");
  const base = computeCellThermalState(cell, preset, null);
  const sail = computeCellThermalState(cell, preset, "shade-sail-canopy");
  assert.ok(sail.wetBulbGlobeTemperatureF < base.wetBulbGlobeTemperatureF);
});

test("bioswale increases evapotranspiration flux", () => {
  const cell = getCellById("r2c1");
  const base = computeCellThermalState(cell, preset, null);
  const swale = computeCellThermalState(cell, preset, "permeable-bioswale");
  assert.ok(swale.evapotranspirationWm2 > base.evapotranspirationWm2);
});

test("bioswale lowers schoolyard surface temperature", () => {
  const cell = getCellById("r2c1");
  const base = computeCellThermalState(cell, preset, null);
  const swale = computeCellThermalState(cell, preset, "permeable-bioswale");
  assert.ok(swale.surfaceTemperatureF < base.surfaceTemperatureF);
});

const coverageRegressionCases = [
  {
    name: "native shade tree",
    cellId: "r2c1",
    interventionKey: "native-shade-tree",
    coverageFraction: 0.48,
    cellAverageTransmittance: 0.6256,
    cellAverageEvapotranspirationWm2: 46.68,
    effectiveInterventionEvapotranspirationWm2: 31.68,
    surfaceTemperatureF: 125.764039,
    meanRadiantDropF: 11.663334,
    wbgtDropF: 2.212012,
    heatStressDropHours: 1.359479
  },
  {
    name: "high albedo cool pavement",
    cellId: "r1c0",
    interventionKey: "high-albedo-cool-pavement",
    coverageFraction: 0.78,
    cellAverageTransmittance: 1,
    cellAverageEvapotranspirationWm2: 2,
    effectiveInterventionEvapotranspirationWm2: 0,
    surfaceTemperatureF: 136.031918,
    meanRadiantDropF: 11.937366,
    wbgtDropF: 2.263983,
    heatStressDropHours: 1.16235
  },
  {
    name: "permeable bioswale",
    cellId: "r2c1",
    interventionKey: "permeable-bioswale",
    coverageFraction: 0.42,
    cellAverageTransmittance: 0.9706,
    cellAverageEvapotranspirationWm2: 35.16,
    effectiveInterventionEvapotranspirationWm2: 20.16,
    surfaceTemperatureF: 141.113651,
    meanRadiantDropF: 2.76056,
    wbgtDropF: 0.523554,
    heatStressDropHours: 0.27367
  },
  {
    name: "shade sail canopy",
    cellId: "r0c5",
    interventionKey: "shade-sail-canopy",
    coverageFraction: 0.38,
    cellAverageTransmittance: 0.6808,
    cellAverageEvapotranspirationWm2: 4,
    effectiveInterventionEvapotranspirationWm2: 0,
    surfaceTemperatureF: 133.037235,
    meanRadiantDropF: 10.253733,
    wbgtDropF: 1.944673,
    heatStressDropHours: 1.169177
  }
];

for (const testCase of coverageRegressionCases) {
  test(`${testCase.name} uses coverage-weighted cell-average physics`, () => {
    const cell = getCellById(testCase.cellId);
    const base = computeCellThermalState(cell, preset, null);
    const treated = computeCellThermalState(cell, preset, testCase.interventionKey);
    assertClose(treated.coverageFraction, testCase.coverageFraction, 1e-12, "coverage fraction");
    assertClose(treated.canopyTransmittance, testCase.cellAverageTransmittance, 1e-12, "cell-average canopy transmittance");
    assertClose(treated.evapotranspirationWm2, testCase.cellAverageEvapotranspirationWm2, 1e-12, "cell-average evapotranspiration");
    assertClose(treated.effectiveCanopyTransmittance, testCase.cellAverageTransmittance, 1e-12, "effective canopy transmittance");
    assertClose(treated.effectiveEvapotranspirationCoolingWm2, testCase.effectiveInterventionEvapotranspirationWm2, 1e-12, "effective intervention evapotranspiration");
    assertClose(treated.surfaceTemperatureF, testCase.surfaceTemperatureF, 1e-6, "coverage-weighted surface temperature");
    assertClose(base.meanRadiantTemperatureF - treated.meanRadiantTemperatureF, testCase.meanRadiantDropF, 1e-6, "coverage-weighted MRT drop");
    assertClose(base.wetBulbGlobeTemperatureF - treated.wetBulbGlobeTemperatureF, testCase.wbgtDropF, 1e-6, "coverage-weighted WBGT drop");
    assertClose(base.heatStressHours - treated.heatStressHours, testCase.heatStressDropHours, 1e-6, "coverage-weighted heat-stress reduction");
  });

  test(`${testCase.name} area weights treated and untreated microstates`, () => {
    const cell = getCellById(testCase.cellId);
    const treated = computeCellThermalState(cell, preset, testCase.interventionKey);
    const coverage = treated.coverageFraction;
    const untreated = 1 - coverage;
    assertClose(
      treated.surfaceTemperatureF,
      untreated * treated.untreatedSurfaceTemperatureF + coverage * treated.treatedSurfaceTemperatureF,
      1e-12,
      "surface area weighting"
    );
    assertClose(
      treated.meanRadiantTemperatureF,
      untreated * treated.untreatedMeanRadiantTemperatureF + coverage * treated.treatedMeanRadiantTemperatureF,
      1e-12,
      "MRT area weighting"
    );
    assertClose(
      treated.wetBulbGlobeTemperatureF,
      untreated * treated.untreatedWetBulbGlobeTemperatureF + coverage * treated.treatedWetBulbGlobeTemperatureF,
      1e-12,
      "WBGT area weighting"
    );
    assertClose(
      treated.heatStressHours,
      untreated * treated.untreatedHeatStressHours + coverage * treated.treatedHeatStressHours,
      1e-12,
      "heat-stress area weighting"
    );
  });
}

test("shade coverage is capped at available walkway area", () => {
  const cell = getCellById("r0c5");
  const sail = computeCellThermalState(cell, preset, "shade-sail-canopy");
  assert.ok(sail.shadedWalkwayM2 <= cell.walkwayAreaM2);
});

test("mean radiant temperature lies between air and unshaded hot surface", () => {
  const cell = getCellById("r1c0");
  const base = computeCellThermalState(cell, preset, null);
  assert.ok(base.meanRadiantTemperatureF > preset.airTemperatureF);
  assert.ok(base.meanRadiantTemperatureF < base.surfaceTemperatureF);
});

test("WBGT proxy is finite for every baseline cell", () => {
  const simulation = simulateNeighborhood(preset, {});
  for (const cell of simulation.cells) {
    assert.ok(Number.isFinite(cell.state.wetBulbGlobeTemperatureF), cell.id);
  }
});

test("native tree is not compatible with clearance-constrained transit pad", () => {
  const cell = getCellById("r0c5");
  assert.equal(isInterventionCompatible(cell, "native-shade-tree"), false);
});

test("shade sail is compatible with transit stop", () => {
  const cell = getCellById("r0c5");
  assert.equal(isInterventionCompatible(cell, "shade-sail-canopy"), true);
});

test("bioswale is not compatible with transit stop in synthetic siting rules", () => {
  const cell = getCellById("r0c5");
  assert.equal(isInterventionCompatible(cell, "permeable-bioswale"), false);
});

test("placement normalization returns row-major deterministic ordering", () => {
  const placements = normalizePlacements({ r2c1: "native-shade-tree", r0c0: "native-shade-tree" });
  assert.deepEqual(Object.keys(placements), ["r0c0", "r2c1"]);
});

test("placement normalization rejects unknown cells", () => {
  assert.throws(() => normalizePlacements({ badcell: "native-shade-tree" }), /Unknown grid cell/);
});

test("placement normalization rejects unknown interventions", () => {
  assert.throws(() => normalizePlacements({ r0c0: "miracle-device" }), /Unknown intervention/);
});

test("placement normalization rejects incompatible interventions", () => {
  assert.throws(() => normalizePlacements({ r0c5: "native-shade-tree" }), /not compatible/);
});

test("empty simulation costs zero dollars", () => {
  const simulation = simulateNeighborhood(preset, {});
  assert.equal(simulation.plan.capitalCostDollars, 0);
});

test("empty simulation has zero modelled impact", () => {
  const simulation = simulateNeighborhood(preset, {});
  assert.equal(simulation.impact.peakSurfaceTempDropF, 0);
  assert.equal(simulation.impact.heatStressHoursAvoided, 0);
});

test("single tree simulation has exact upfront cost", () => {
  const simulation = simulateNeighborhood(preset, { r2c1: "native-shade-tree" });
  assert.equal(simulation.plan.capitalCostDollars, INTERVENTIONS["native-shade-tree"].upfrontCostDollars);
});

test("single tree simulation reduces mean surface temperature", () => {
  const simulation = simulateNeighborhood(preset, { r2c1: "native-shade-tree" });
  assert.ok(simulation.impact.meanSurfaceTempDropF > 0);
});

test("single sail simulation increases shaded walkway coverage", () => {
  const simulation = simulateNeighborhood(preset, { r0c5: "shade-sail-canopy" });
  assert.ok(simulation.impact.shadedWalkwayCoveragePointIncrease > 0);
});

test("simulation is deterministic for identical inputs", () => {
  const first = simulateNeighborhood(preset, { r2c1: "native-shade-tree" });
  const second = simulateNeighborhood(preset, { r2c1: "native-shade-tree" });
  assert.equal(first.plan.peakSurfaceTempF, second.plan.peakSurfaceTempF);
  assert.equal(first.impact.heatStressHoursAvoided, second.impact.heatStressHoursAvoided);
});

test("simulation includes honest synthetic-model assumptions", () => {
  const simulation = simulateNeighborhood(preset, {});
  assert.ok(simulation.assumptions.some((line) => line.includes("Synthetic illustrative neighborhood")));
  assert.ok(simulation.assumptions.some((line) => line.includes("not a substitute")));
});

test("baseline heat-stress exposure is positive in the heatwave preset", () => {
  const simulation = simulateNeighborhood(preset, {});
  assert.ok(simulation.baseline.heatStressHours > 0);
});

test("humid scenario raises wet bulb relative to dry scenario at same air temperature", () => {
  const dry = normalizeScenario({ ...preset, airTemperatureF: 99, relativeHumidity: 0.25 });
  const humid = normalizeScenario({ ...preset, airTemperatureF: 99, relativeHumidity: 0.65 });
  assert.ok(wetBulbTemperatureF(humid.airTemperatureF, humid.relativeHumidity) > wetBulbTemperatureF(dry.airTemperatureF, dry.relativeHumidity));
});
