export const MODEL_VERSION = "shadecanopy-thermal-1.1.0";
export const GRID_COLUMNS = 8;
export const GRID_ROWS = 6;
export const CELL_AREA_M2 = 900;
export const HEAT_STRESS_THRESHOLD_WBGT_F = 86;

export const LAND_USES = Object.freeze({
  "schoolyard": Object.freeze({
    label: "Schoolyard",
    baseAlbedo: 0.27,
    emissivity: 0.94,
    evapotranspirationWm2: 15,
    groundConductionWm2: 42,
    surfaceResponseFactor: 0.95,
    peakPeriodPedestrians: 48,
    planningWeight: 2.5,
    walkwayAreaM2: 430,
    existingShadeM2: 64
  }),
  "transit-stop": Object.freeze({
    label: "Transit stop",
    baseAlbedo: 0.19,
    emissivity: 0.93,
    evapotranspirationWm2: 4,
    groundConductionWm2: 38,
    surfaceResponseFactor: 1.0,
    peakPeriodPedestrians: 36,
    planningWeight: 3.1,
    walkwayAreaM2: 220,
    existingShadeM2: 22
  }),
  "asphalt-lot": Object.freeze({
    label: "Asphalt lot",
    baseAlbedo: 0.12,
    emissivity: 0.95,
    evapotranspirationWm2: 2,
    groundConductionWm2: 46,
    surfaceResponseFactor: 1.04,
    peakPeriodPedestrians: 8,
    planningWeight: 1.1,
    walkwayAreaM2: 260,
    existingShadeM2: 8
  }),
  "residential-street": Object.freeze({
    label: "Residential street",
    baseAlbedo: 0.21,
    emissivity: 0.94,
    evapotranspirationWm2: 9,
    groundConductionWm2: 40,
    surfaceResponseFactor: 0.98,
    peakPeriodPedestrians: 14,
    planningWeight: 1.4,
    walkwayAreaM2: 310,
    existingShadeM2: 48
  }),
  "clinic-walk": Object.freeze({
    label: "Clinic walk",
    baseAlbedo: 0.29,
    emissivity: 0.93,
    evapotranspirationWm2: 12,
    groundConductionWm2: 39,
    surfaceResponseFactor: 0.94,
    peakPeriodPedestrians: 28,
    planningWeight: 3.3,
    walkwayAreaM2: 350,
    existingShadeM2: 45
  })
});

const LAYOUT = Object.freeze([
  Object.freeze(["residential-street", "residential-street", "clinic-walk", "clinic-walk", "residential-street", "transit-stop", "transit-stop", "residential-street"]),
  Object.freeze(["asphalt-lot", "asphalt-lot", "residential-street", "residential-street", "residential-street", "transit-stop", "clinic-walk", "clinic-walk"]),
  Object.freeze(["asphalt-lot", "schoolyard", "schoolyard", "schoolyard", "residential-street", "residential-street", "clinic-walk", "clinic-walk"]),
  Object.freeze(["asphalt-lot", "schoolyard", "schoolyard", "schoolyard", "schoolyard", "residential-street", "residential-street", "clinic-walk"]),
  Object.freeze(["residential-street", "schoolyard", "schoolyard", "asphalt-lot", "asphalt-lot", "residential-street", "transit-stop", "transit-stop"]),
  Object.freeze(["residential-street", "residential-street", "residential-street", "asphalt-lot", "asphalt-lot", "residential-street", "residential-street", "residential-street"])
]);

export const INTERVENTIONS = Object.freeze({
  "native-shade-tree": Object.freeze({
    key: "native-shade-tree",
    label: "Native Shade Tree",
    upfrontCostDollars: 3200,
    annualWaterMaintenanceCostDollars: 165,
    waterLitersPerYear: 3200,
    albedo: 0.30,
    coverageFraction: 0.48,
    canopyTransmittance: 0.22,
    evapotranspirationCoolingWm2: 66,
    shadeCoverageM2: 78,
    co2eSequestration10yrKg: 520,
    compatibleLandUses: Object.freeze(["schoolyard", "asphalt-lot", "residential-street", "clinic-walk"]),
    summary: "Native canopy with conservative first-decade sequestration, establishment watering, and pruning; transit pads are clearance-constrained."
  }),
  "high-albedo-cool-pavement": Object.freeze({
    key: "high-albedo-cool-pavement",
    label: "High-Albedo Cool Pavement",
    upfrontCostDollars: 6800,
    annualWaterMaintenanceCostDollars: 190,
    waterLitersPerYear: 140,
    albedo: 0.52,
    coverageFraction: 0.78,
    canopyTransmittance: 1.0,
    evapotranspirationCoolingWm2: 0,
    shadeCoverageM2: 0,
    co2eSequestration10yrKg: 0,
    compatibleLandUses: Object.freeze(["schoolyard", "transit-stop", "asphalt-lot", "residential-street", "clinic-walk"]),
    summary: "Reflective coating or light paving over the treated walking surface."
  }),
  "permeable-bioswale": Object.freeze({
    key: "permeable-bioswale",
    label: "Permeable Bioswale",
    upfrontCostDollars: 3900,
    annualWaterMaintenanceCostDollars: 260,
    waterLitersPerYear: 1700,
    albedo: 0.35,
    coverageFraction: 0.42,
    canopyTransmittance: 0.93,
    evapotranspirationCoolingWm2: 48,
    shadeCoverageM2: 16,
    co2eSequestration10yrKg: 160,
    compatibleLandUses: Object.freeze(["schoolyard", "asphalt-lot", "residential-street", "clinic-walk"]),
    summary: "Vegetated permeable strip that stores stormwater and cools by evapotranspiration."
  }),
  "shade-sail-canopy": Object.freeze({
    key: "shade-sail-canopy",
    label: "Shade Sail Canopy",
    upfrontCostDollars: 4200,
    annualWaterMaintenanceCostDollars: 140,
    waterLitersPerYear: 60,
    albedo: 0.50,
    coverageFraction: 0.38,
    canopyTransmittance: 0.16,
    evapotranspirationCoolingWm2: 0,
    shadeCoverageM2: 64,
    co2eSequestration10yrKg: 0,
    compatibleLandUses: Object.freeze(["schoolyard", "transit-stop", "asphalt-lot", "residential-street", "clinic-walk"]),
    summary: "Tensioned high-albedo shade cloth over a queue, walkway, or play area."
  })
});

export const INTERVENTION_KEYS = Object.freeze(Object.keys(INTERVENTIONS));

export const SCENARIOS = Object.freeze({
  "heatwave-school-corridor": Object.freeze({
    key: "heatwave-school-corridor",
    label: "Heatwave School Corridor",
    airTemperatureF: 102,
    solarIrradianceWm2: 980,
    relativeHumidity: 0.38,
    windSpeedMps: 1.4,
    sunlitHours: 6.5,
    description: "Severe afternoon heatwave during school dismissal, 102 deg F peak air temperature."
  }),
  "typical-summer-afternoon": Object.freeze({
    key: "typical-summer-afternoon",
    label: "Typical Summer Afternoon",
    airTemperatureF: 94,
    solarIrradianceWm2: 860,
    relativeHumidity: 0.34,
    windSpeedMps: 2.0,
    sunlitHours: 5.5,
    description: "Warm season reference afternoon for comparing relative performance."
  }),
  "extreme-heat-advisory": Object.freeze({
    key: "extreme-heat-advisory",
    label: "Extreme Heat Advisory",
    airTemperatureF: 108,
    solarIrradianceWm2: 1030,
    relativeHumidity: 0.31,
    windSpeedMps: 0.9,
    sunlitHours: 7.0,
    description: "High-radiation, low-wind advisory condition used as a stress case."
  }),
  "humid-post-storm-heat": Object.freeze({
    key: "humid-post-storm-heat",
    label: "Humid Post-Storm Heat",
    airTemperatureF: 99,
    solarIrradianceWm2: 900,
    relativeHumidity: 0.64,
    windSpeedMps: 1.7,
    sunlitHours: 5.8,
    description: "Humid heat after a storm, when wet-bulb heat stress remains elevated."
  })
});

export function createNeighborhoodGrid() {
  const cells = [];
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let column = 0; column < GRID_COLUMNS; column += 1) {
      const landUseKey = LAYOUT[row][column];
      const landUse = LAND_USES[landUseKey];
      cells.push({
        id: `r${row}c${column}`,
        row,
        column,
        index: row * GRID_COLUMNS + column,
        landUseKey,
        landUseLabel: landUse.label,
        areaM2: CELL_AREA_M2,
        walkwayAreaM2: landUse.walkwayAreaM2,
        priorityCorridor: landUseKey === "schoolyard" || landUseKey === "transit-stop" || landUseKey === "clinic-walk",
        solarExposureFactor: 0.94 + 0.025 * ((row * 5 + column * 3) % 5)
      });
    }
  }
  return cells;
}

export const NEIGHBORHOOD_GRID = Object.freeze(createNeighborhoodGrid());
export const CELL_IDS = Object.freeze(NEIGHBORHOOD_GRID.map((cell) => cell.id));

export function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function fahrenheitToCelsius(valueF) {
  return (valueF - 32) * 5 / 9;
}

export function celsiusToFahrenheit(valueC) {
  return valueC * 9 / 5 + 32;
}

export function wetBulbTemperatureF(dryBulbF, relativeHumidity) {
  const dryBulbC = fahrenheitToCelsius(dryBulbF);
  const rh = clamp(relativeHumidity * 100, 1, 100);
  const wetBulbC = dryBulbC * Math.atan(0.151977 * Math.sqrt(rh + 8.313659))
    + Math.atan(dryBulbC + rh)
    - Math.atan(rh - 1.676331)
    + 0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh)
    - 4.686035;
  return celsiusToFahrenheit(wetBulbC);
}

export function normalizeScenario(input = SCENARIOS["heatwave-school-corridor"]) {
  const source = typeof input === "string" ? SCENARIOS[input] : input;
  if (!source || typeof source !== "object") {
    throw new Error("Unknown heat scenario");
  }
  const merged = {
    key: source.key || "custom-scenario",
    label: source.label || "Custom scenario",
    airTemperatureF: Number(source.airTemperatureF),
    solarIrradianceWm2: Number(source.solarIrradianceWm2),
    relativeHumidity: Number(source.relativeHumidity),
    windSpeedMps: Number(source.windSpeedMps),
    sunlitHours: Number(source.sunlitHours),
    description: source.description || "Custom deterministic scenario"
  };
  const numericKeys = ["airTemperatureF", "solarIrradianceWm2", "relativeHumidity", "windSpeedMps", "sunlitHours"];
  for (const key of numericKeys) {
    if (!Number.isFinite(merged[key])) {
      throw new Error(`Scenario field ${key} must be finite`);
    }
  }
  if (merged.airTemperatureF < 40 || merged.airTemperatureF > 140) {
    throw new Error("Air temperature outside supported planning range");
  }
  if (merged.solarIrradianceWm2 < 0 || merged.solarIrradianceWm2 > 1400) {
    throw new Error("Solar irradiance outside supported planning range");
  }
  if (merged.relativeHumidity < 0.02 || merged.relativeHumidity > 1) {
    throw new Error("Relative humidity must be a fraction from 0.02 to 1");
  }
  if (merged.windSpeedMps < 0 || merged.windSpeedMps > 15) {
    throw new Error("Wind speed outside supported planning range");
  }
  if (merged.sunlitHours <= 0 || merged.sunlitHours > 14) {
    throw new Error("Sunlit hours outside supported planning range");
  }
  return Object.freeze(merged);
}

export function getCellById(cellId) {
  return NEIGHBORHOOD_GRID.find((cell) => cell.id === cellId) || null;
}

export function isInterventionCompatible(cell, interventionKey) {
  if (!cell || !INTERVENTIONS[interventionKey]) {
    return false;
  }
  return INTERVENTIONS[interventionKey].compatibleLandUses.includes(cell.landUseKey);
}

export function normalizePlacements(placements = {}) {
  const rawEntries = [];
  if (Array.isArray(placements)) {
    for (const item of placements) {
      if (!item || typeof item !== "object") {
        throw new Error("Placement entries must be objects");
      }
      rawEntries.push([item.cellId, item.interventionKey]);
    }
  } else if (placements && typeof placements === "object") {
    for (const [cellId, interventionKey] of Object.entries(placements)) {
      rawEntries.push([cellId, interventionKey]);
    }
  } else {
    throw new Error("Placements must be an object or an array");
  }

  const byCell = new Map();
  for (const [cellId, interventionKey] of rawEntries) {
    const cell = getCellById(cellId);
    if (!cell) {
      throw new Error(`Unknown grid cell ${String(cellId)}`);
    }
    if (!INTERVENTIONS[interventionKey]) {
      throw new Error(`Unknown intervention ${String(interventionKey)}`);
    }
    if (!isInterventionCompatible(cell, interventionKey)) {
      throw new Error(`${INTERVENTIONS[interventionKey].label} is not compatible with ${cell.landUseLabel}`);
    }
    byCell.set(cellId, interventionKey);
  }

  const normalized = {};
  for (const cell of NEIGHBORHOOD_GRID) {
    if (byCell.has(cell.id)) {
      normalized[cell.id] = byCell.get(cell.id);
    }
  }
  return normalized;
}

function computeSurfaceEnergyBalance({ scenario, landUse, solarExposureFactor, albedo, canopyTransmittance, evapotranspirationWm2 }) {
  const transmittedSolarWm2 = scenario.solarIrradianceWm2 * solarExposureFactor * canopyTransmittance;
  const absorbedSolarWm2 = transmittedSolarWm2 * (1 - albedo);
  const convectiveCoefficientWm2K = 13 + 5.2 * scenario.windSpeedMps;
  const radiativeCoefficientWm2K = 5.8 * (landUse.emissivity / 0.94);
  const exchangeCoefficientWm2K = convectiveCoefficientWm2K + radiativeCoefficientWm2K;
  const netSurfaceHeatingWm2 = absorbedSolarWm2 - evapotranspirationWm2 - landUse.groundConductionWm2;
  const surfaceExcessC = clamp(
    netSurfaceHeatingWm2 / exchangeCoefficientWm2K * landUse.surfaceResponseFactor,
    -7,
    42
  );
  const airTemperatureC = fahrenheitToCelsius(scenario.airTemperatureF);
  const surfaceTemperatureF = celsiusToFahrenheit(airTemperatureC + surfaceExcessC);
  const meanRadiantTemperatureF = scenario.airTemperatureF + 0.58 * (surfaceTemperatureF - scenario.airTemperatureF);
  const globeTemperatureF = 0.45 * scenario.airTemperatureF + 0.55 * surfaceTemperatureF;
  const wetBulbF = wetBulbTemperatureF(scenario.airTemperatureF, scenario.relativeHumidity);
  const wetBulbGlobeTemperatureF = 0.7 * wetBulbF + 0.2 * globeTemperatureF + 0.1 * scenario.airTemperatureF;
  const stressFraction = clamp((wetBulbGlobeTemperatureF - HEAT_STRESS_THRESHOLD_WBGT_F) / 10, 0, 1);
  const heatStressHours = scenario.sunlitHours * Math.pow(stressFraction, 0.65);

  return Object.freeze({
    transmittedSolarWm2,
    absorbedSolarWm2,
    evapotranspirationWm2,
    netSurfaceHeatingWm2,
    surfaceTemperatureF,
    meanRadiantTemperatureF,
    globeTemperatureF,
    wetBulbTemperatureF: wetBulbF,
    wetBulbGlobeTemperatureF,
    heatStressHours
  });
}

export function computeCellThermalState(cellInput, scenarioInput, interventionKey = null) {
  const cell = typeof cellInput === "string" ? getCellById(cellInput) : cellInput;
  if (!cell || !LAND_USES[cell.landUseKey]) {
    throw new Error("A valid neighborhood grid cell is required");
  }
  const scenario = normalizeScenario(scenarioInput);
  const landUse = LAND_USES[cell.landUseKey];
  const intervention = interventionKey ? INTERVENTIONS[interventionKey] : null;
  if (interventionKey && !intervention) {
    throw new Error(`Unknown intervention ${String(interventionKey)}`);
  }
  if (intervention && !isInterventionCompatible(cell, intervention.key)) {
    throw new Error(`${intervention.label} is not compatible with ${cell.landUseLabel}`);
  }

  const coverageFraction = intervention ? intervention.coverageFraction : 0;
  const untreatedFraction = 1 - coverageFraction;
  const solarExposureFactor = Number.isFinite(cell.solarExposureFactor) ? cell.solarExposureFactor : 1;
  const untreatedState = computeSurfaceEnergyBalance({
    scenario,
    landUse,
    solarExposureFactor,
    albedo: landUse.baseAlbedo,
    canopyTransmittance: 1,
    evapotranspirationWm2: landUse.evapotranspirationWm2
  });
  const treatedState = intervention ? computeSurfaceEnergyBalance({
    scenario,
    landUse,
    solarExposureFactor,
    albedo: intervention.albedo,
    canopyTransmittance: intervention.canopyTransmittance,
    evapotranspirationWm2: landUse.evapotranspirationWm2 + intervention.evapotranspirationCoolingWm2
  }) : untreatedState;
  const areaWeighted = (untreatedValue, treatedValue) => untreatedValue * untreatedFraction + treatedValue * coverageFraction;

  const effectiveAlbedo = areaWeighted(landUse.baseAlbedo, intervention ? intervention.albedo : landUse.baseAlbedo);
  const canopyTransmittance = areaWeighted(1, intervention ? intervention.canopyTransmittance : 1);
  const transmittedSolarWm2 = areaWeighted(untreatedState.transmittedSolarWm2, treatedState.transmittedSolarWm2);
  const absorbedSolarWm2 = areaWeighted(untreatedState.absorbedSolarWm2, treatedState.absorbedSolarWm2);
  const evapotranspirationWm2 = areaWeighted(
    landUse.evapotranspirationWm2,
    intervention ? landUse.evapotranspirationWm2 + intervention.evapotranspirationCoolingWm2 : landUse.evapotranspirationWm2
  );
  const netSurfaceHeatingWm2 = areaWeighted(untreatedState.netSurfaceHeatingWm2, treatedState.netSurfaceHeatingWm2);
  const surfaceTemperatureF = areaWeighted(untreatedState.surfaceTemperatureF, treatedState.surfaceTemperatureF);
  const meanRadiantTemperatureF = areaWeighted(untreatedState.meanRadiantTemperatureF, treatedState.meanRadiantTemperatureF);
  const globeTemperatureF = areaWeighted(untreatedState.globeTemperatureF, treatedState.globeTemperatureF);
  const wetBulbGlobeTemperatureF = areaWeighted(untreatedState.wetBulbGlobeTemperatureF, treatedState.wetBulbGlobeTemperatureF);
  const heatStressHours = areaWeighted(untreatedState.heatStressHours, treatedState.heatStressHours);
  const shadedWalkwayM2 = Math.min(
    cell.walkwayAreaM2,
    landUse.existingShadeM2 + (intervention ? intervention.shadeCoverageM2 : 0)
  );

  return Object.freeze({
    cellId: cell.id,
    interventionKey: intervention ? intervention.key : null,
    coverageFraction,
    treatedAreaM2: cell.areaM2 * coverageFraction,
    untreatedAreaM2: cell.areaM2 * untreatedFraction,
    effectiveAlbedo,
    canopyTransmittance,
    effectiveCanopyTransmittance: canopyTransmittance,
    effectiveEvapotranspirationCoolingWm2: intervention ? coverageFraction * intervention.evapotranspirationCoolingWm2 : 0,
    untreatedSurfaceTemperatureF: untreatedState.surfaceTemperatureF,
    treatedSurfaceTemperatureF: intervention ? treatedState.surfaceTemperatureF : null,
    untreatedMeanRadiantTemperatureF: untreatedState.meanRadiantTemperatureF,
    treatedMeanRadiantTemperatureF: intervention ? treatedState.meanRadiantTemperatureF : null,
    untreatedWetBulbGlobeTemperatureF: untreatedState.wetBulbGlobeTemperatureF,
    treatedWetBulbGlobeTemperatureF: intervention ? treatedState.wetBulbGlobeTemperatureF : null,
    untreatedHeatStressHours: untreatedState.heatStressHours,
    treatedHeatStressHours: intervention ? treatedState.heatStressHours : null,
    transmittedSolarWm2,
    absorbedSolarWm2,
    evapotranspirationWm2,
    netSurfaceHeatingWm2,
    surfaceTemperatureF,
    meanRadiantTemperatureF,
    globeTemperatureF,
    wetBulbTemperatureF: untreatedState.wetBulbTemperatureF,
    wetBulbGlobeTemperatureF,
    heatStressHours,
    shadedWalkwayM2,
    shadedWalkwayFraction: cell.walkwayAreaM2 > 0 ? shadedWalkwayM2 / cell.walkwayAreaM2 : 0
  });
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}


export function summarizeCells(cells, scenarioInput, placementsInput = {}) {
  const placements = normalizePlacements(placementsInput);
  let capitalCostDollars = 0;
  let annualWaterMaintenanceCostDollars = 0;
  let waterLitersPerYear = 0;
  let co2eSequestration10yrKg = 0;
  let shadedWalkwayM2 = 0;
  let walkwayAreaM2 = 0;
  let priorityShadedWalkwayM2 = 0;
  let priorityWalkwayAreaM2 = 0;

  for (const cell of cells) {
    const interventionKey = placements[cell.id] || null;
    if (interventionKey) {
      const intervention = INTERVENTIONS[interventionKey];
      capitalCostDollars += intervention.upfrontCostDollars;
      annualWaterMaintenanceCostDollars += intervention.annualWaterMaintenanceCostDollars;
      waterLitersPerYear += intervention.waterLitersPerYear;
      co2eSequestration10yrKg += intervention.co2eSequestration10yrKg;
    }
    shadedWalkwayM2 += cell.state.shadedWalkwayM2;
    walkwayAreaM2 += cell.walkwayAreaM2;
    if (cell.priorityCorridor) {
      priorityShadedWalkwayM2 += cell.state.shadedWalkwayM2;
      priorityWalkwayAreaM2 += cell.walkwayAreaM2;
    }
  }

  const heatStressHours = sum(cells.map((cell) => cell.state.heatStressHours * LAND_USES[cell.landUseKey].peakPeriodPedestrians));

  return Object.freeze({
    cellCount: cells.length,
    peakSurfaceTempF: Math.max(...cells.map((cell) => cell.state.surfaceTemperatureF)),
    meanSurfaceTempF: sum(cells.map((cell) => cell.state.surfaceTemperatureF)) / cells.length,
    peakMeanRadiantTempF: Math.max(...cells.map((cell) => cell.state.meanRadiantTemperatureF)),
    meanMeanRadiantTempF: sum(cells.map((cell) => cell.state.meanRadiantTemperatureF)) / cells.length,
    peakWbgtF: Math.max(...cells.map((cell) => cell.state.wetBulbGlobeTemperatureF)),
    meanWbgtF: sum(cells.map((cell) => cell.state.wetBulbGlobeTemperatureF)) / cells.length,
    heatStressHours,
    shadedWalkwayM2,
    walkwayAreaM2,
    shadedWalkwayCoveragePercent: walkwayAreaM2 > 0 ? shadedWalkwayM2 / walkwayAreaM2 * 100 : 0,
    priorityShadedWalkwayM2,
    priorityWalkwayAreaM2,
    priorityShadedWalkwayCoveragePercent: priorityWalkwayAreaM2 > 0 ? priorityShadedWalkwayM2 / priorityWalkwayAreaM2 * 100 : 0,
    capitalCostDollars,
    annualWaterMaintenanceCostDollars,
    waterLitersPerYear,
    co2eSequestration10yrKg,
    placementCount: Object.keys(placements).length
  });
}

export function simulateNeighborhood(scenarioInput = SCENARIOS["heatwave-school-corridor"], placementsInput = {}) {
  const scenario = normalizeScenario(scenarioInput);
  const placements = normalizePlacements(placementsInput);
  const cells = NEIGHBORHOOD_GRID.map((cell) => {
    const interventionKey = placements[cell.id] || null;
    const baselineState = computeCellThermalState(cell, scenario, null);
    const state = computeCellThermalState(cell, scenario, interventionKey);
    return Object.freeze({
      ...cell,
      interventionKey,
      baselineState,
      state,
      surfaceTempDropF: baselineState.surfaceTemperatureF - state.surfaceTemperatureF,
      meanRadiantTempDropF: baselineState.meanRadiantTemperatureF - state.meanRadiantTemperatureF,
      wbgtDropF: baselineState.wetBulbGlobeTemperatureF - state.wetBulbGlobeTemperatureF,
      heatStressHoursAvoided: baselineState.heatStressHours - state.heatStressHours
    });
  });

  const baselineCells = cells.map((cell) => Object.freeze({ ...cell, state: cell.baselineState }));
  const baseline = summarizeCells(baselineCells, scenario, {});
  const plan = summarizeCells(cells, scenario, placements);
  const heatStressHoursAvoided = baseline.heatStressHours - plan.heatStressHours;
  const impact = Object.freeze({
    peakSurfaceTempDropF: baseline.peakSurfaceTempF - plan.peakSurfaceTempF,
    meanSurfaceTempDropF: baseline.meanSurfaceTempF - plan.meanSurfaceTempF,
    peakMeanRadiantTempDropF: baseline.peakMeanRadiantTempF - plan.peakMeanRadiantTempF,
    meanMeanRadiantTempDropF: baseline.meanMeanRadiantTempF - plan.meanMeanRadiantTempF,
    peakWbgtDropF: baseline.peakWbgtF - plan.peakWbgtF,
    meanWbgtDropF: baseline.meanWbgtF - plan.meanWbgtF,
    heatStressHoursAvoided,
    shadedWalkwayCoveragePointIncrease: plan.shadedWalkwayCoveragePercent - baseline.shadedWalkwayCoveragePercent,
    priorityShadedWalkwayCoveragePointIncrease: plan.priorityShadedWalkwayCoveragePercent - baseline.priorityShadedWalkwayCoveragePercent,
    perEventWaterScreeningQuotient: plan.waterLitersPerYear > 0 ? heatStressHoursAvoided / (plan.waterLitersPerYear / 1000) : null,
    capitalCostDollars: plan.capitalCostDollars,
    co2eSequestration10yrKg: plan.co2eSequestration10yrKg
  });

  return Object.freeze({
    modelVersion: MODEL_VERSION,
    scenario,
    placements,
    cells,
    baseline,
    plan,
    impact,
    assumptions: Object.freeze([
      "Synthetic illustrative neighborhood blocks, not a live satellite or sensor feed.",
      "Each cell represents a 30 m by 30 m planning block with homogeneous dominant land cover.",
      "A deterministic solar exposure factor represents illustrative building shading and orientation differences.",
      "Intervention thermal parameters apply only to the treated area fraction; effective canopy transmittance is (1 - coverage fraction) + coverage fraction x canopy transmittance, and effective intervention evapotranspiration cooling is coverage fraction x treated-area flux.",
      "Untreated area remains at baseline and cell outputs are area-weighted screening estimates, not spatially resolved CFD or parcel-scale canopy simulations.",
      "Peak surface temperature is a steady-state afternoon energy-balance proxy.",
      "WBGT is a screening proxy and is not a substitute for occupational or public-health measurement.",
      "MRT and globe temperature are simple surface-air blends, so the WBGT solar term is not an independently validated radiant-environment model.",
      "WBGT, MRT, and heat-stress hours are relative screening indices, not validated health, municipal, or field-performance measurements.",
      "Heat-stress hours are a single peak-period person-hour exposure index using illustrative exposed-person counts and are not annualized.",
      "The per-event water screening quotient compares one peak-period event with annual water demand and is not a validated water-efficiency metric.",
      "Direct sequestration only is counted; indirect energy savings are not double-counted."
    ])
  });
}
