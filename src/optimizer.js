import {
  NEIGHBORHOOD_GRID,
  INTERVENTIONS,
  INTERVENTION_KEYS,
  LAND_USES,
  SCENARIOS,
  clamp,
  computeCellThermalState,
  isInterventionCompatible,
  normalizePlacements,
  normalizeScenario,
  simulateNeighborhood
} from "./thermal-engine.js";

export const OPTIMIZER_VERSION = "shadecanopy-optimizer-1.0.0";
export const COST_SCALE_DOLLARS = 10;
export const LOW_DISCREPANCY_CELL_STRIDE = 17;
export const DEFAULT_BUDGET_DOLLARS = 25000;
const EPSILON = 1e-9;

export function normalizeBudget(budgetDollars = DEFAULT_BUDGET_DOLLARS) {
  const value = Number(budgetDollars);
  if (!Number.isFinite(value) || value < 0 || value > 1000000 || !Number.isInteger(value)) {
    throw new Error("Budget must be an integer dollar amount from 0 to 1000000");
  }
  return value;
}

export function computeCellBenefit(cell, baselineState, treatedState, intervention) {
  const landUse = LAND_USES[cell.landUseKey];
  const surfaceDropF = baselineState.surfaceTemperatureF - treatedState.surfaceTemperatureF;
  const meanRadiantDropF = baselineState.meanRadiantTemperatureF - treatedState.meanRadiantTemperatureF;
  const wbgtDropF = baselineState.wetBulbGlobeTemperatureF - treatedState.wetBulbGlobeTemperatureF;
  const heatStressDropHours = baselineState.heatStressHours - treatedState.heatStressHours;
  const shadeGainM2 = treatedState.shadedWalkwayM2 - baselineState.shadedWalkwayM2;
  const hotspotMultiplier = 1 + clamp((baselineState.surfaceTemperatureF - 120) / 45, 0, 1.3);
  const thermalBenefit = 2.15 * surfaceDropF
    + 1.25 * meanRadiantDropF
    + 3.4 * wbgtDropF
    + 9.0 * heatStressDropHours;
  const accessBenefit = 0.13 * shadeGainM2;
  const sequestrationBenefit = 1.25 * (intervention.co2eSequestration10yrKg / 1000);
  const severeHotspotBenefit = Math.max(0, baselineState.surfaceTemperatureF - 148) * surfaceDropF * 0.75;
  return Math.max(0, landUse.planningWeight * hotspotMultiplier * thermalBenefit + accessBenefit + sequestrationBenefit + severeHotspotBenefit);
}

export function buildCandidateMatrix(scenarioInput = SCENARIOS["heatwave-school-corridor"]) {
  const scenario = normalizeScenario(scenarioInput);
  return NEIGHBORHOOD_GRID.map((cell) => {
    const baselineState = computeCellThermalState(cell, scenario, null);
    const options = INTERVENTION_KEYS.filter((interventionKey) => isInterventionCompatible(cell, interventionKey)).map((interventionKey) => {
      const intervention = INTERVENTIONS[interventionKey];
      const treatedState = computeCellThermalState(cell, scenario, interventionKey);
      return Object.freeze({
        cellId: cell.id,
        interventionKey,
        costDollars: intervention.upfrontCostDollars,
        costUnits: intervention.upfrontCostDollars / COST_SCALE_DOLLARS,
        waterLitersPerYear: intervention.waterLitersPerYear,
        co2eSequestration10yrKg: intervention.co2eSequestration10yrKg,
        shadeGainM2: treatedState.shadedWalkwayM2 - baselineState.shadedWalkwayM2,
        surfaceTempDropF: baselineState.surfaceTemperatureF - treatedState.surfaceTemperatureF,
        wbgtDropF: baselineState.wetBulbGlobeTemperatureF - treatedState.wetBulbGlobeTemperatureF,
        heatStressHoursAvoided: baselineState.heatStressHours - treatedState.heatStressHours,
        benefitScore: computeCellBenefit(cell, baselineState, treatedState, intervention)
      });
    });
    return Object.freeze({ cell, baselineState, options: Object.freeze(options) });
  });
}

export function scorePlacements(candidateMatrix, placementsInput = {}) {
  const placements = normalizePlacements(placementsInput);
  let benefitScore = 0;
  for (const row of candidateMatrix) {
    const interventionKey = placements[row.cell.id];
    if (!interventionKey) {
      continue;
    }
    const candidate = row.options.find((option) => option.interventionKey === interventionKey);
    if (!candidate) {
      throw new Error("Placement is not present in candidate matrix");
    }
    benefitScore += candidate.benefitScore;
  }
  return benefitScore;
}

export function placementCostDollars(placementsInput = {}) {
  const placements = normalizePlacements(placementsInput);
  return Object.values(placements).reduce((total, interventionKey) => total + INTERVENTIONS[interventionKey].upfrontCostDollars, 0);
}

function betterGreedyCandidate(candidate, incumbent, remainingDollars) {
  if (!incumbent) {
    return true;
  }
  const candidateEfficiency = candidate.benefitScore / candidate.costDollars;
  const incumbentEfficiency = incumbent.benefitScore / incumbent.costDollars;
  if (Math.abs(candidateEfficiency - incumbentEfficiency) > EPSILON) {
    return candidateEfficiency > incumbentEfficiency;
  }
  if (Math.abs(candidate.benefitScore - incumbent.benefitScore) > EPSILON) {
    return candidate.benefitScore > incumbent.benefitScore;
  }
  if (candidate.waterLitersPerYear !== incumbent.waterLitersPerYear) {
    return candidate.waterLitersPerYear < incumbent.waterLitersPerYear;
  }
  if (candidate.costDollars !== incumbent.costDollars) {
    return candidate.costDollars < incumbent.costDollars;
  }
  const candidateKey = `${candidate.cellId}:${candidate.interventionKey}:${remainingDollars}`;
  const incumbentKey = `${incumbent.cellId}:${incumbent.interventionKey}:${remainingDollars}`;
  return candidateKey < incumbentKey;
}

export function buildGreedyPlan(scenarioInput = SCENARIOS["heatwave-school-corridor"], budgetInput = DEFAULT_BUDGET_DOLLARS, suppliedMatrix = null) {
  const scenario = normalizeScenario(scenarioInput);
  const budgetDollars = normalizeBudget(budgetInput);
  const matrix = suppliedMatrix || buildCandidateMatrix(scenario);
  const placements = {};
  const usedCells = new Set();
  const steps = [];
  let remainingDollars = budgetDollars;
  let benefitScore = 0;

  for (;;) {
    let best = null;
    for (const row of matrix) {
      if (usedCells.has(row.cell.id)) {
        continue;
      }
      for (const candidate of row.options) {
        if (candidate.costDollars <= remainingDollars && betterGreedyCandidate(candidate, best, remainingDollars)) {
          best = candidate;
        }
      }
    }
    if (!best) {
      break;
    }
    placements[best.cellId] = best.interventionKey;
    usedCells.add(best.cellId);
    remainingDollars -= best.costDollars;
    benefitScore += best.benefitScore;
    steps.push(Object.freeze({
      step: steps.length + 1,
      cellId: best.cellId,
      interventionKey: best.interventionKey,
      costDollars: best.costDollars,
      cumulativeCostDollars: budgetDollars - remainingDollars,
      benefitScore: best.benefitScore,
      cumulativeBenefitScore: benefitScore
    }));
  }

  return Object.freeze({
    strategy: "hotspot-weighted-benefit-per-dollar-greedy",
    placements: normalizePlacements(placements),
    costDollars: budgetDollars - remainingDollars,
    unspentDollars: remainingDollars,
    benefitScore,
    steps: Object.freeze(steps)
  });
}

export function buildNaiveUniformSpendPlan(scenarioInput = SCENARIOS["heatwave-school-corridor"], budgetInput = DEFAULT_BUDGET_DOLLARS, suppliedMatrix = null) {
  const scenario = normalizeScenario(scenarioInput);
  const budgetDollars = normalizeBudget(budgetInput);
  const matrix = suppliedMatrix || buildCandidateMatrix(scenario);
  const rotation = Object.freeze([
    "high-albedo-cool-pavement",
    "permeable-bioswale",
    "shade-sail-canopy",
    "native-shade-tree"
  ]);
  const placements = {};
  let remainingDollars = budgetDollars;
  const spatiallyUniformRows = Array.from({ length: matrix.length }, (_, index) => matrix[(index * LOW_DISCREPANCY_CELL_STRIDE) % matrix.length]);

  for (let sequenceIndex = 0; sequenceIndex < spatiallyUniformRows.length; sequenceIndex += 1) {
    const row = spatiallyUniformRows[sequenceIndex];
    for (let offset = 0; offset < rotation.length; offset += 1) {
      const interventionKey = rotation[(sequenceIndex + offset) % rotation.length];
      const intervention = INTERVENTIONS[interventionKey];
      if (!intervention || !isInterventionCompatible(row.cell, interventionKey)) {
        continue;
      }
      if (intervention.upfrontCostDollars <= remainingDollars) {
        placements[row.cell.id] = interventionKey;
        remainingDollars -= intervention.upfrontCostDollars;
        break;
      }
    }
  }

  const normalized = normalizePlacements(placements);
  return Object.freeze({
    strategy: "naive-spatially-uniform-product-rotation",
    placements: normalized,
    costDollars: budgetDollars - remainingDollars,
    unspentDollars: remainingDollars,
    benefitScore: scorePlacements(matrix, normalized)
  });
}

function stateIsBetter(benefitScore, waterLiters, co2eKg, incumbentBenefit, incumbentWater, incumbentCo2e) {
  if (Math.abs(benefitScore - incumbentBenefit) > EPSILON) {
    return benefitScore > incumbentBenefit;
  }
  if (Math.abs(waterLiters - incumbentWater) > EPSILON) {
    return waterLiters < incumbentWater;
  }
  if (Math.abs(co2eKg - incumbentCo2e) > EPSILON) {
    return co2eKg > incumbentCo2e;
  }
  return false;
}

export function solveExactPortfolio(scenarioInput = SCENARIOS["heatwave-school-corridor"], budgetInput = DEFAULT_BUDGET_DOLLARS, suppliedMatrix = null) {
  const scenario = normalizeScenario(scenarioInput);
  const budgetDollars = normalizeBudget(budgetInput);
  const matrix = suppliedMatrix || buildCandidateMatrix(scenario);
  const units = Math.floor(budgetDollars / COST_SCALE_DOLLARS);
  const width = units + 1;
  const rowCount = matrix.length + 1;
  let benefit = new Float64Array(width).fill(-Infinity);
  let water = new Float64Array(width).fill(Infinity);
  let co2e = new Float64Array(width).fill(-Infinity);
  benefit[0] = 0;
  water[0] = 0;
  co2e[0] = 0;
  const parentChoice = new Int8Array(rowCount * width);
  const parentCap = new Int32Array(rowCount * width).fill(-1);

  for (let cellIndex = 0; cellIndex < matrix.length; cellIndex += 1) {
    const nextBenefit = benefit.slice();
    const nextWater = water.slice();
    const nextCo2e = co2e.slice();
    for (let cap = 0; cap < width; cap += 1) {
      if (!Number.isFinite(benefit[cap])) {
        continue;
      }
      const options = matrix[cellIndex].options;
      for (let optionIndex = 0; optionIndex < options.length; optionIndex += 1) {
        const candidate = options[optionIndex];
        if (!Number.isInteger(candidate.costUnits)) {
          throw new Error("Intervention costs must be multiples of 10 dollars for exact dynamic programming");
        }
        const nextCap = cap + candidate.costUnits;
        if (nextCap >= width) {
          continue;
        }
        const candidateBenefit = benefit[cap] + candidate.benefitScore;
        const candidateWater = water[cap] + candidate.waterLitersPerYear;
        const candidateCo2e = co2e[cap] + candidate.co2eSequestration10yrKg;
        if (stateIsBetter(candidateBenefit, candidateWater, candidateCo2e, nextBenefit[nextCap], nextWater[nextCap], nextCo2e[nextCap])) {
          nextBenefit[nextCap] = candidateBenefit;
          nextWater[nextCap] = candidateWater;
          nextCo2e[nextCap] = candidateCo2e;
          const parentIndex = (cellIndex + 1) * width + nextCap;
          parentChoice[parentIndex] = optionIndex + 1;
          parentCap[parentIndex] = cap;
        }
      }
    }
    benefit = nextBenefit;
    water = nextWater;
    co2e = nextCo2e;
  }

  function reconstructPlacements(startCap) {
    const reversed = {};
    let cap = startCap;
    for (let row = matrix.length; row >= 1; row -= 1) {
      const index = row * width + cap;
      const choice = parentChoice[index];
      if (choice > 0) {
        const cell = matrix[row - 1].cell;
        const option = matrix[row - 1].options[choice - 1];
        reversed[cell.id] = option.interventionKey;
        cap = parentCap[index];
      }
    }
    if (cap !== 0) {
      throw new Error("Exact portfolio reconstruction failed");
    }
    return normalizePlacements(reversed);
  }

  let bestCap = 0;
  for (let cap = 0; cap < width; cap += 1) {
    if (!Number.isFinite(benefit[cap])) {
      continue;
    }
    if (stateIsBetter(benefit[cap], water[cap], co2e[cap], benefit[bestCap], water[bestCap], co2e[bestCap])) {
      bestCap = cap;
    } else if (Math.abs(benefit[cap] - benefit[bestCap]) <= EPSILON
      && Math.abs(water[cap] - water[bestCap]) <= EPSILON
      && Math.abs(co2e[cap] - co2e[bestCap]) <= EPSILON
      && cap < bestCap) {
      bestCap = cap;
    }
  }

  const paretoCaps = [];
  let bestBenefitSoFar = -Infinity;
  for (let cap = 0; cap < width; cap += 1) {
    if (!Number.isFinite(benefit[cap])) {
      continue;
    }
    if (benefit[cap] > bestBenefitSoFar + EPSILON) {
      bestBenefitSoFar = benefit[cap];
      paretoCaps.push(cap);
    }
  }

  const paretoFrontier = Object.freeze(paretoCaps.map((cap) => {
    const placements = reconstructPlacements(cap);
    return Object.freeze({
      costDollars: cap * COST_SCALE_DOLLARS,
      benefitScore: benefit[cap],
      waterLitersPerYear: water[cap],
      co2eSequestration10yrKg: co2e[cap],
      placementCount: Object.keys(placements).length,
      placements
    });
  }));

  const bestPlacements = reconstructPlacements(bestCap);
  return Object.freeze({
    strategy: "exact-dynamic-programming-benefit-maximization",
    placements: bestPlacements,
    costDollars: bestCap * COST_SCALE_DOLLARS,
    unspentDollars: budgetDollars - bestCap * COST_SCALE_DOLLARS,
    benefitScore: benefit[bestCap],
    waterLitersPerYear: water[bestCap],
    co2eSequestration10yrKg: co2e[bestCap],
    paretoFrontier,
    costScaleDollars: COST_SCALE_DOLLARS,
    exactWithinCostScale: true
  });
}

export function optimizeCoolingPlan(options = {}) {
  const scenarioInput = options.scenario || options.scenarioKey || SCENARIOS["heatwave-school-corridor"];
  const scenario = normalizeScenario(scenarioInput);
  const budgetDollars = normalizeBudget(options.budgetDollars ?? DEFAULT_BUDGET_DOLLARS);
  const matrix = buildCandidateMatrix(scenario);
  const greedy = buildGreedyPlan(scenario, budgetDollars, matrix);
  const naive = buildNaiveUniformSpendPlan(scenario, budgetDollars, matrix);
  const exact = solveExactPortfolio(scenario, budgetDollars, matrix);
  const targetedSimulation = simulateNeighborhood(scenario, exact.placements);
  const greedySimulation = simulateNeighborhood(scenario, greedy.placements);
  const naiveSimulation = simulateNeighborhood(scenario, naive.placements);
  const baselineSimulation = simulateNeighborhood(scenario, {});
  const benefitImprovement = exact.benefitScore - naive.benefitScore;

  return Object.freeze({
    schema: "shadecanopy.optimization.v1",
    optimizerVersion: OPTIMIZER_VERSION,
    scenario,
    budgetDollars,
    baseline: Object.freeze({
      placements: {},
      simulation: baselineSimulation,
      benefitScore: 0
    }),
    naive: Object.freeze({
      ...naive,
      simulation: naiveSimulation
    }),
    greedy: Object.freeze({
      ...greedy,
      simulation: greedySimulation
    }),
    targeted: Object.freeze({
      ...exact,
      strategy: "shadecanopy-hotspot-targeted-exact-portfolio",
      simulation: targetedSimulation
    }),
    paretoFrontier: exact.paretoFrontier,
    comparison: Object.freeze({
      targetedMinusNaiveBenefitScore: benefitImprovement,
      targetedVersusNaiveBenefitRatio: naive.benefitScore > 0 ? exact.benefitScore / naive.benefitScore : null,
      targetedAtLeastNaive: exact.benefitScore + EPSILON >= naive.benefitScore,
      exactAtLeastGreedy: exact.benefitScore + EPSILON >= greedy.benefitScore,
      targetedCostWithinBudget: exact.costDollars <= budgetDollars,
      greedyCostWithinBudget: greedy.costDollars <= budgetDollars,
      naiveCostWithinBudget: naive.costDollars <= budgetDollars
    })
  });
}
