import test from "node:test";
import assert from "node:assert/strict";
import {
  CELL_IDS,
  INTERVENTIONS,
  INTERVENTION_KEYS,
  SCENARIOS,
  getCellById,
  isInterventionCompatible
} from "../src/thermal-engine.js";
import {
  COST_SCALE_DOLLARS,
  buildCandidateMatrix,
  buildGreedyPlan,
  buildNaiveUniformSpendPlan,
  normalizeBudget,
  optimizeCoolingPlan,
  placementCostDollars,
  scorePlacements,
  solveExactPortfolio
} from "../src/optimizer.js";

const preset = SCENARIOS["heatwave-school-corridor"];
const reference = optimizeCoolingPlan({ scenario: preset, budgetDollars: 25000 });
const referenceMatrix = buildCandidateMatrix(preset);

function assertClose(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected}, got ${actual}`);
}

test("optimizer accepts the fixed 25000 dollar judge budget", () => {
  assert.equal(normalizeBudget(25000), 25000);
});

test("optimizer rejects negative budgets", () => {
  assert.throws(() => normalizeBudget(-1), /Budget/);
});

test("optimizer rejects non-integer budgets", () => {
  assert.throws(() => normalizeBudget(25000.5), /Budget/);
});

test("optimizer rejects non-finite budgets", () => {
  assert.throws(() => normalizeBudget(Number.NaN), /Budget/);
});

test("optimizer rejects budgets above the safety cap", () => {
  assert.throws(() => normalizeBudget(1000001), /Budget/);
});

test("intervention costs are multiples of the exact dynamic-programming scale", () => {
  for (const intervention of Object.values(INTERVENTIONS)) {
    assert.equal(intervention.upfrontCostDollars % COST_SCALE_DOLLARS, 0, intervention.label);
  }
});

test("candidate matrix has one row per grid cell", () => {
  assert.equal(referenceMatrix.length, 48);
});

test("candidate matrix only includes compatible interventions", () => {
  for (const row of referenceMatrix) {
    for (const option of row.options) {
      assert.ok(isInterventionCompatible(row.cell, option.interventionKey), `${row.cell.id}:${option.interventionKey}`);
    }
  }
});

test("every candidate benefit score is finite and nonnegative", () => {
  for (const row of referenceMatrix) {
    for (const option of row.options) {
      assert.ok(Number.isFinite(option.benefitScore), `${row.cell.id}:${option.interventionKey}`);
      assert.ok(option.benefitScore >= 0, `${row.cell.id}:${option.interventionKey}`);
    }
  }
});

test("transit candidates exclude native trees under clearance rules", () => {
  const transitRows = referenceMatrix.filter((row) => row.cell.landUseKey === "transit-stop");
  assert.ok(transitRows.length > 0);
  for (const row of transitRows) {
    assert.equal(row.options.some((option) => option.interventionKey === "native-shade-tree"), false);
  }
});

test("scorePlacements reproduces a single candidate benefit", () => {
  const row = referenceMatrix.find((entry) => entry.cell.id === "r2c1");
  const candidate = row.options.find((option) => option.interventionKey === "native-shade-tree");
  assert.equal(scorePlacements(referenceMatrix, { r2c1: "native-shade-tree" }), candidate.benefitScore);
});

test("placementCostDollars sums exact upfront costs", () => {
  const expected = INTERVENTIONS["native-shade-tree"].upfrontCostDollars + INTERVENTIONS["shade-sail-canopy"].upfrontCostDollars;
  assert.equal(placementCostDollars({ r2c1: "native-shade-tree", r0c5: "shade-sail-canopy" }), expected);
});

test("zero budget produces an empty exact portfolio", () => {
  const result = optimizeCoolingPlan({ scenario: preset, budgetDollars: 0 });
  assert.equal(Object.keys(result.targeted.placements).length, 0);
  assert.equal(result.targeted.costDollars, 0);
});

test("budget below the cheapest intervention produces an empty exact portfolio", () => {
  const result = optimizeCoolingPlan({ scenario: preset, budgetDollars: 1000 });
  assert.equal(Object.keys(result.targeted.placements).length, 0);
});

for (const budget of [5000, 12000, 25000, 40000]) {
  test(`targeted plan stays within budget at ${budget} dollars`, () => {
    const result = optimizeCoolingPlan({ scenario: preset, budgetDollars: budget });
    assert.ok(result.targeted.costDollars <= budget);
    assert.equal(result.comparison.targetedCostWithinBudget, true);
  });

  test(`naive plan stays within budget at ${budget} dollars`, () => {
    const result = optimizeCoolingPlan({ scenario: preset, budgetDollars: budget });
    assert.ok(result.naive.costDollars <= budget);
    assert.equal(result.comparison.naiveCostWithinBudget, true);
  });

  test(`targeted score meets or exceeds naive score at ${budget} dollars`, () => {
    const result = optimizeCoolingPlan({ scenario: preset, budgetDollars: budget });
    assert.ok(result.targeted.benefitScore + 1e-9 >= result.naive.benefitScore);
  });

  test(`exact score meets or exceeds greedy score at ${budget} dollars`, () => {
    const result = optimizeCoolingPlan({ scenario: preset, budgetDollars: budget });
    assert.ok(result.targeted.benefitScore + 1e-9 >= result.greedy.benefitScore);
  });
}

test("reference targeted cost equals actual placement cost", () => {
  assert.equal(reference.targeted.costDollars, placementCostDollars(reference.targeted.placements));
});

test("reference naive cost equals actual placement cost", () => {
  assert.equal(reference.naive.costDollars, placementCostDollars(reference.naive.placements));
});

test("reference greedy cost equals actual placement cost", () => {
  assert.equal(reference.greedy.costDollars, placementCostDollars(reference.greedy.placements));
});

test("reference targeted plan leaves nonnegative unspent dollars", () => {
  assert.ok(reference.targeted.unspentDollars >= 0);
});

test("reference targeted placements use valid cells", () => {
  for (const cellId of Object.keys(reference.targeted.placements)) {
    assert.ok(CELL_IDS.includes(cellId), cellId);
  }
});

test("reference targeted placements use valid compatible interventions", () => {
  for (const [cellId, interventionKey] of Object.entries(reference.targeted.placements)) {
    assert.ok(INTERVENTION_KEYS.includes(interventionKey), interventionKey);
    assert.ok(isInterventionCompatible(getCellById(cellId), interventionKey), `${cellId}:${interventionKey}`);
  }
});

test("reference targeted plan has at most one intervention per cell", () => {
  assert.equal(new Set(Object.keys(reference.targeted.placements)).size, Object.keys(reference.targeted.placements).length);
});

test("reference preset matches corrected coverage-weighted regression metrics", () => {
  assert.deepEqual(reference.targeted.placements, {
    r0c6: "shade-sail-canopy",
    r1c1: "native-shade-tree",
    r4c3: "native-shade-tree",
    r4c4: "native-shade-tree",
    r4c6: "shade-sail-canopy",
    r5c3: "native-shade-tree",
    r5c4: "native-shade-tree"
  });
  assert.equal(reference.targeted.costDollars, 24400);
  assert.equal(reference.targeted.unspentDollars, 600);
  assert.equal(reference.targeted.simulation.plan.waterLitersPerYear, 16120);
  assert.equal(reference.targeted.simulation.plan.co2eSequestration10yrKg, 2600);

  const impact = reference.targeted.simulation.impact;
  assertClose(impact.peakSurfaceTempDropF, 6.175622, 1e-6, "peak surface drop");
  assertClose(impact.meanSurfaceTempDropF, 3.617359, 1e-6, "mean surface drop");
  assertClose(impact.meanMeanRadiantTempDropF, 2.098069, 1e-6, "mean MRT drop");
  assertClose(impact.meanWbgtDropF, 0.39791, 1e-6, "mean WBGT drop");
  assertClose(impact.heatStressHoursAvoided, 157.726471, 1e-6, "heat-stress exposure avoided");
  assertClose(impact.shadedWalkwayCoveragePointIncrease, 3.365822, 1e-6, "shaded walkway increase");
  assertClose(impact.perEventWaterScreeningQuotient, 9.784521, 1e-6, "per-event water screening quotient");
  assertClose(reference.targeted.benefitScore, 3510.288712, 1e-6, "targeted benefit");
  assertClose(reference.naive.benefitScore, 1011.969259, 1e-6, "naive benefit");
  assertClose(reference.comparison.targetedVersusNaiveBenefitRatio, 3.46877, 1e-6, "targeted versus naive ratio");
});

test("reference targeted plan improves the peak surface hotspot", () => {
  assert.ok(reference.targeted.simulation.impact.peakSurfaceTempDropF > 0);
});

test("reference targeted plan reduces pedestrian-weighted heat stress", () => {
  assert.ok(reference.targeted.simulation.impact.heatStressHoursAvoided > 0);
});

test("reference targeted plan increases shaded walkway coverage", () => {
  assert.ok(reference.targeted.simulation.impact.shadedWalkwayCoveragePointIncrease > 0);
});

test("reference targeted plan reports a finite per-event water screening quotient", () => {
  assert.ok(Number.isFinite(reference.targeted.simulation.impact.perEventWaterScreeningQuotient));
  assert.ok(reference.targeted.simulation.impact.perEventWaterScreeningQuotient > 0);
});

test("reference targeted plan uses more than one intervention type", () => {
  assert.ok(new Set(Object.values(reference.targeted.placements)).size >= 2);
});

test("targeted score exceeds naive score in reference preset", () => {
  assert.ok(reference.comparison.targetedVersusNaiveBenefitRatio > 1);
  assert.equal(reference.comparison.targetedAtLeastNaive, true);
});

test("exact score meets greedy score in reference preset", () => {
  assert.equal(reference.comparison.exactAtLeastGreedy, true);
});

test("greedy plan uses the documented hotspot strategy", () => {
  assert.equal(reference.greedy.strategy, "hotspot-weighted-benefit-per-dollar-greedy");
});

test("naive plan uses the documented uniform rotation strategy", () => {
  assert.equal(reference.naive.strategy, "naive-spatially-uniform-product-rotation");
});

test("greedy cumulative costs never decrease", () => {
  for (let index = 1; index < reference.greedy.steps.length; index += 1) {
    assert.ok(reference.greedy.steps[index].cumulativeCostDollars > reference.greedy.steps[index - 1].cumulativeCostDollars);
  }
});

test("greedy cumulative benefit never decreases", () => {
  for (let index = 1; index < reference.greedy.steps.length; index += 1) {
    assert.ok(reference.greedy.steps[index].cumulativeBenefitScore >= reference.greedy.steps[index - 1].cumulativeBenefitScore);
  }
});

test("pareto frontier is nonempty", () => {
  assert.ok(reference.paretoFrontier.length > 0);
});

test("pareto frontier costs are nondecreasing", () => {
  for (let index = 1; index < reference.paretoFrontier.length; index += 1) {
    assert.ok(reference.paretoFrontier[index].costDollars >= reference.paretoFrontier[index - 1].costDollars);
  }
});

test("pareto frontier benefits strictly increase at nondominated points", () => {
  for (let index = 1; index < reference.paretoFrontier.length; index += 1) {
    assert.ok(reference.paretoFrontier[index].benefitScore > reference.paretoFrontier[index - 1].benefitScore);
  }
});

test("pareto frontier costs obey the exact cost scale", () => {
  for (const entry of reference.paretoFrontier) {
    assert.equal(entry.costDollars % COST_SCALE_DOLLARS, 0);
  }
});

test("pareto frontier placement costs match their recorded cost", () => {
  for (const entry of reference.paretoFrontier) {
    assert.equal(placementCostDollars(entry.placements), entry.costDollars);
  }
});

test("pareto frontier includes the zero-cost origin", () => {
  assert.equal(reference.paretoFrontier[0].costDollars, 0);
  assert.equal(reference.paretoFrontier[0].benefitScore, 0);
});

test("exact portfolio solver is deterministic", () => {
  const first = solveExactPortfolio(preset, 12000);
  const second = solveExactPortfolio(preset, 12000);
  assert.deepEqual(first.placements, second.placements);
  assert.equal(first.benefitScore, second.benefitScore);
});

test("greedy planner is deterministic", () => {
  const first = buildGreedyPlan(preset, 12000);
  const second = buildGreedyPlan(preset, 12000);
  assert.deepEqual(first.placements, second.placements);
  assert.equal(first.benefitScore, second.benefitScore);
});

test("naive planner is deterministic", () => {
  const first = buildNaiveUniformSpendPlan(preset, 12000);
  const second = buildNaiveUniformSpendPlan(preset, 12000);
  assert.deepEqual(first.placements, second.placements);
  assert.equal(first.benefitScore, second.benefitScore);
});

test("optimization result is deterministic across repeated full runs", () => {
  const first = optimizeCoolingPlan({ scenario: preset, budgetDollars: 12000 });
  const second = optimizeCoolingPlan({ scenario: preset, budgetDollars: 12000 });
  assert.deepEqual(first.targeted.placements, second.targeted.placements);
  assert.equal(first.targeted.simulation.plan.peakSurfaceTempF, second.targeted.simulation.plan.peakSurfaceTempF);
});

for (const scenarioKey of Object.keys(SCENARIOS)) {
  test(`optimizer completes for scenario ${scenarioKey}`, () => {
    const result = optimizeCoolingPlan({ scenarioKey, budgetDollars: 12000 });
    assert.ok(result.targeted.costDollars <= 12000);
    assert.ok(Number.isFinite(result.targeted.simulation.plan.peakSurfaceTempF));
  });
}

test("exact portfolio never reconstructs an impossible placement", () => {
  for (const entry of reference.paretoFrontier.slice(0, 8)) {
    for (const [cellId, interventionKey] of Object.entries(entry.placements)) {
      assert.ok(isInterventionCompatible(getCellById(cellId), interventionKey), `${cellId}:${interventionKey}`);
    }
  }
});

function toyCandidate(cellId, interventionKey, costDollars, benefitScore, waterLitersPerYear = 0, co2eKg = 0) {
  return Object.freeze({
    cellId,
    interventionKey,
    costDollars,
    costUnits: costDollars / COST_SCALE_DOLLARS,
    waterLitersPerYear,
    co2eSequestration10yrKg: co2eKg,
    shadeGainM2: 0,
    surfaceTempDropF: 0,
    wbgtDropF: 0,
    heatStressHoursAvoided: 0,
    benefitScore
  });
}

function toyMatrix() {
  return [
    { cell: getCellById("r0c0"), options: [toyCandidate("r0c0", "native-shade-tree", 300, 50), toyCandidate("r0c0", "shade-sail-canopy", 500, 75)] },
    { cell: getCellById("r0c1"), options: [toyCandidate("r0c1", "native-shade-tree", 300, 48), toyCandidate("r0c1", "shade-sail-canopy", 500, 78)] },
    { cell: getCellById("r0c2"), options: [toyCandidate("r0c2", "native-shade-tree", 300, 60), toyCandidate("r0c2", "shade-sail-canopy", 500, 70)] },
    { cell: getCellById("r0c3"), options: [toyCandidate("r0c3", "native-shade-tree", 300, 40), toyCandidate("r0c3", "shade-sail-canopy", 500, 90)] }
  ];
}

function bruteForceBest(matrix, budgetDollars) {
  let best = { benefitScore: 0, costDollars: 0, placements: {} };
  function visit(index, costDollars, benefitScore, placements) {
    if (costDollars > budgetDollars) {
      return;
    }
    if (benefitScore > best.benefitScore) {
      best = { benefitScore, costDollars, placements: { ...placements } };
    }
    if (index === matrix.length) {
      return;
    }
    visit(index + 1, costDollars, benefitScore, placements);
    for (const option of matrix[index].options) {
      placements[option.cellId] = option.interventionKey;
      visit(index + 1, costDollars + option.costDollars, benefitScore + option.benefitScore, placements);
      delete placements[option.cellId];
    }
  }
  visit(0, 0, 0, {});
  return best;
}

for (const budget of [500, 800, 1300]) {
  test(`exact dynamic programming matches brute force on toy matrix at ${budget} dollars`, () => {
    const matrix = toyMatrix();
    const exact = solveExactPortfolio(preset, budget, matrix);
    const brute = bruteForceBest(matrix, budget);
    assert.equal(exact.benefitScore, brute.benefitScore);
    assert.equal(exact.costDollars, brute.costDollars);
  });
}

test("exact dynamic programming breaks equal-benefit ties toward lower water use", () => {
  const matrix = [
    { cell: getCellById("r0c0"), options: [
      toyCandidate("r0c0", "native-shade-tree", 500, 80, 900, 0),
      toyCandidate("r0c0", "shade-sail-canopy", 500, 80, 20, 0)
    ] }
  ];
  const exact = solveExactPortfolio(preset, 500, matrix);
  assert.deepEqual(exact.placements, { r0c0: "shade-sail-canopy" });
});

