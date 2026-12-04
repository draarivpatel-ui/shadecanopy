import {
  INTERVENTIONS,
  INTERVENTION_KEYS,
  LAND_USES,
  NEIGHBORHOOD_GRID,
  SCENARIOS,
  getCellById,
  isInterventionCompatible,
  simulateNeighborhood
} from "./thermal-engine.js";
import { optimizeCoolingPlan } from "./optimizer.js";
import {
  buildAuditBrief,
  createBookmarkState,
  decodeBookmark,
  encodeBookmark,
  runDeterministicSelfTests,
  serializeAuditBrief,
  verifyAuditDigest
} from "./audit.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const currencyFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const numberFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const preciseFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integerFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const ids = [
  "run-demo", "proof-status", "proof-temp-drop", "proof-coverage", "proof-heat", "proof-water", "proof-verification", "proof-digest",
  "scenario-select", "budget-slider", "budget-output", "intervention-select", "apply-optimized", "clear-plan", "copy-bookmark",
  "metric-cost", "metric-peak", "metric-heat", "metric-water", "heatmap-host", "inspector-title", "inspect-land", "inspect-base",
  "inspect-current", "inspect-mrt", "inspect-wbgt", "inspect-intervention", "inspect-shade", "compatibility-note", "place-intervention",
  "remove-intervention", "intervention-table-body", "optimizer-summary", "pareto-table-body", "audit-digest", "audit-status",
  "bookmark-output", "audit-json-output", "audit-csv-output", "audit-markdown-output", "self-test-summary", "self-test-list"
];

const elements = Object.fromEntries(ids.map((id) => {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing required interface element ${id}`);
  }
  return [id, element];
}));

const state = {
  scenarioKey: "heatwave-school-corridor",
  budgetDollars: 25000,
  placements: {},
  selectedCellId: null,
  activeInterventionKey: "native-shade-tree"
};

let optimization = null;
let currentSimulation = null;
let auditPack = null;
let bookmarkErrorMessage = "";

function formatCurrency(value) {
  return currencyFormatter.format(value);
}

function formatOne(value) {
  return numberFormatter.format(value);
}

function formatInteger(value) {
  return integerFormatter.format(value);
}

function formatTwo(value) {
  return preciseFormatter.format(value);
}

function text(element, value) {
  element.textContent = String(value);
}

function createElement(tagName, className, content) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  if (content !== undefined) {
    element.textContent = String(content);
  }
  return element;
}

function createSvgElement(tagName, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tagName);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

function copyPlacements(placements) {
  return Object.fromEntries(Object.entries(placements));
}

function readBookmark() {
  if (!window.location.hash.startsWith("#sc=")) {
    return;
  }
  try {
    const decoded = decodeBookmark(window.location.hash);
    state.scenarioKey = decoded.scenarioKey;
    state.budgetDollars = decoded.budgetDollars;
    state.placements = copyPlacements(decoded.placements);
    state.selectedCellId = decoded.selectedCellId;
    state.activeInterventionKey = decoded.activeInterventionKey;
  } catch (error) {
    bookmarkErrorMessage = `Ignored unsafe bookmark input: ${error.message}`;
  }
}

function refreshSimulation() {
  currentSimulation = simulateNeighborhood(optimization.scenario, state.placements);
}

function recomputeOptimization({ applyTargetedPlan = false } = {}) {
  optimization = optimizeCoolingPlan({ scenarioKey: state.scenarioKey, budgetDollars: state.budgetDollars });
  if (applyTargetedPlan) {
    state.placements = copyPlacements(optimization.targeted.placements);
  }
  refreshSimulation();
  renderAll();
}

function temperatureColor(temperatureF, minimumF, maximumF) {
  const fraction = Math.max(0, Math.min(1, (temperatureF - minimumF) / Math.max(1, maximumF - minimumF)));
  const cool = [247, 229, 139];
  const mid = [239, 157, 67];
  const hot = [182, 66, 44];
  const lower = fraction < 0.5;
  const start = lower ? cool : mid;
  const end = lower ? mid : hot;
  const local = lower ? fraction * 2 : (fraction - 0.5) * 2;
  const channels = start.map((channel, index) => Math.round(channel + (end[index] - channel) * local));
  return `rgb(${channels[0]}, ${channels[1]}, ${channels[2]})`;
}

const interventionColors = {
  "native-shade-tree": "#176b4d",
  "high-albedo-cool-pavement": "#e9eef0",
  "permeable-bioswale": "#4f8f65",
  "shade-sail-canopy": "#235d7a"
};

const landUseAbbreviations = {
  "schoolyard": "school",
  "transit-stop": "transit",
  "asphalt-lot": "asphalt",
  "residential-street": "street",
  "clinic-walk": "clinic"
};

function selectCell(cellId) {
  state.selectedCellId = cellId;
  renderHeatmap();
  renderInspector();
  renderBookmark();
}

function renderHeatmap() {
  const host = elements["heatmap-host"];
  const svg = createSvgElement("svg", {
    viewBox: "0 0 830 635",
    role: "img",
    "aria-labelledby": "heatmap-title heatmap-desc"
  });
  const title = createSvgElement("title", { id: "heatmap-title" });
  title.textContent = "Synthetic neighborhood thermal heatmap";
  const desc = createSvgElement("desc", { id: "heatmap-desc" });
  desc.textContent = "Each rectangle is one deterministic planning cell. Color shows current modelled peak surface temperature.";
  svg.append(title, desc);

  const temperatures = currentSimulation.cells.map((cell) => cell.baselineState.surfaceTemperatureF);
  const minimum = Math.min(...temperatures) - 2;
  const maximum = Math.max(...temperatures) + 2;

  for (const cell of currentSimulation.cells) {
    const x = 14 + cell.column * 102;
    const y = 22 + cell.row * 101;
    const group = createSvgElement("g");
    const rect = createSvgElement("rect", {
      x,
      y,
      width: 94,
      height: 92,
      rx: 10,
      fill: temperatureColor(cell.state.surfaceTemperatureF, minimum, maximum),
      stroke: cell.id === state.selectedCellId ? "#123f68" : "rgba(30, 35, 28, 0.36)",
      "stroke-width": cell.id === state.selectedCellId ? 4 : 1.4,
      class: cell.id === state.selectedCellId ? "cell-rect selected" : "cell-rect",
      tabindex: 0,
      role: "button",
      "aria-label": `${cell.id}, ${cell.landUseLabel}, current surface ${formatOne(cell.state.surfaceTemperatureF)} deg F`
    });
    const choose = () => {
      if (state.selectedCellId === cell.id && isInterventionCompatible(cell, state.activeInterventionKey)) {
        state.placements[cell.id] = state.activeInterventionKey;
        refreshSimulation();
        renderAll();
        return;
      }
      selectCell(cell.id);
    };
    rect.addEventListener("click", choose);
    rect.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        choose();
      }
    });
    group.append(rect);

    if (cell.interventionKey) {
      group.append(createSvgElement("rect", {
        x: x + 8,
        y: y + 8,
        width: 30,
        height: 9,
        rx: 4.5,
        fill: interventionColors[cell.interventionKey],
        stroke: "rgba(20, 25, 20, 0.42)",
        "stroke-width": 0.8,
        class: "intervention-chip"
      }));
    }

    const temperatureLabel = createSvgElement("text", {
      x: x + 47,
      y: y + 46,
      class: "cell-label"
    });
    temperatureLabel.textContent = `${formatOne(cell.state.surfaceTemperatureF)} F`;
    const useLabel = createSvgElement("text", {
      x: x + 47,
      y: y + 65,
      class: "cell-use"
    });
    useLabel.textContent = landUseAbbreviations[cell.landUseKey] || cell.landUseKey;
    const idLabel = createSvgElement("text", {
      x: x + 47,
      y: y + 82,
      class: "cell-use"
    });
    idLabel.textContent = cell.id;
    group.append(temperatureLabel, useLabel, idLabel);
    svg.append(group);
  }

  host.replaceChildren(svg);
}

function renderInspector() {
  const selected = currentSimulation.cells.find((cell) => cell.id === state.selectedCellId) || null;
  const activeIntervention = INTERVENTIONS[state.activeInterventionKey];
  if (!selected) {
    text(elements["inspector-title"], "No cell selected");
    for (const id of ["inspect-land", "inspect-base", "inspect-current", "inspect-mrt", "inspect-wbgt", "inspect-shade"]) {
      text(elements[id], "Select a cell");
    }
    text(elements["inspect-intervention"], "None");
    text(elements["compatibility-note"], "Choose an intervention and a grid cell.");
    elements["place-intervention"].disabled = true;
    elements["remove-intervention"].disabled = true;
    return;
  }

  const compatible = isInterventionCompatible(selected, state.activeInterventionKey);
  text(elements["inspector-title"], `Cell ${selected.id}`);
  text(elements["inspect-land"], `${selected.landUseLabel}, solar exposure ${selected.solarExposureFactor.toFixed(3)}`);
  text(elements["inspect-base"], `${formatOne(selected.baselineState.surfaceTemperatureF)} deg F`);
  text(elements["inspect-current"], `${formatOne(selected.state.surfaceTemperatureF)} deg F`);
  text(elements["inspect-mrt"], `${formatOne(selected.state.meanRadiantTemperatureF)} deg F`);
  text(elements["inspect-wbgt"], `${formatOne(selected.state.wetBulbGlobeTemperatureF)} deg F`);
  text(elements["inspect-intervention"], selected.interventionKey ? INTERVENTIONS[selected.interventionKey].label : "None");
  text(elements["inspect-shade"], `${formatOne(selected.state.shadedWalkwayM2)} of ${formatOne(selected.walkwayAreaM2)} m2`);
  text(
    elements["compatibility-note"],
    compatible
      ? `${activeIntervention.label} is compatible with this ${selected.landUseLabel.toLowerCase()} cell. Upfront cost ${formatCurrency(activeIntervention.upfrontCostDollars)}.`
      : `${activeIntervention.label} is not compatible with this ${selected.landUseLabel.toLowerCase()} cell in the synthetic siting rules.`
  );
  elements["place-intervention"].disabled = !compatible;
  elements["remove-intervention"].disabled = !selected.interventionKey;
}

function renderMetrics() {
  const plan = currentSimulation.plan;
  const impact = currentSimulation.impact;
  text(elements["metric-cost"], `${formatCurrency(plan.capitalCostDollars)} of ${formatCurrency(state.budgetDollars)}`);
  text(elements["metric-peak"], `${formatOne(plan.peakSurfaceTempF)} deg F, down ${formatOne(impact.peakSurfaceTempDropF)}`);
  text(elements["metric-heat"], `${formatOne(impact.heatStressHoursAvoided)} person-hour index units`);
  text(
    elements["metric-water"],
    impact.perEventWaterScreeningQuotient === null ? "No irrigation water" : `${formatTwo(impact.perEventWaterScreeningQuotient)} index units per 1000 L/year`
  );
}

function renderInterventionTable() {
  const body = elements["intervention-table-body"];
  const rows = INTERVENTION_KEYS.map((key) => {
    const intervention = INTERVENTIONS[key];
    const row = document.createElement("tr");
    const values = [
      intervention.label,
      formatCurrency(intervention.upfrontCostDollars),
      formatCurrency(intervention.annualWaterMaintenanceCostDollars),
      intervention.albedo.toFixed(2),
      intervention.canopyTransmittance.toFixed(2),
      `${intervention.evapotranspirationCoolingWm2} W/m2`,
      `${formatInteger(intervention.waterLitersPerYear)} L/yr`,
      `${formatInteger(intervention.co2eSequestration10yrKg)} kg`
    ];
    values.forEach((value, index) => {
      const cell = createElement(index === 0 ? "th" : "td", index === 0 ? "" : "numeric", value);
      if (index === 0) {
        cell.scope = "row";
      }
      row.append(cell);
    });
    return row;
  });
  body.replaceChildren(...rows);
}

function representativeFrontier(frontier, count = 8) {
  if (frontier.length <= count) {
    return frontier;
  }
  const selected = [];
  for (let index = 0; index < count; index += 1) {
    const frontierIndex = Math.round(index * (frontier.length - 1) / (count - 1));
    selected.push(frontier[frontierIndex]);
  }
  return selected.filter((entry, index) => index === 0 || entry.costDollars !== selected[index - 1].costDollars);
}

function renderOptimizer() {
  const summary = elements["optimizer-summary"];
  const cards = [
    {
      title: formatCurrency(optimization.targeted.costDollars),
      label: `Targeted plan capital cost with score ${formatOne(optimization.targeted.benefitScore)}`
    },
    {
      title: formatCurrency(optimization.naive.costDollars),
      label: `Naive uniform spend capital cost with score ${formatOne(optimization.naive.benefitScore)}`
    },
    {
      title: formatCurrency(optimization.greedy.costDollars),
      label: `Greedy benchmark capital cost with score ${formatOne(optimization.greedy.benefitScore)}`
    },
    {
      title: `${formatOne(optimization.comparison.targetedVersusNaiveBenefitRatio)}x`,
      label: "Targeted versus naive benefit ratio under the transparent planning score"
    }
  ];
  summary.replaceChildren(...cards.map((card) => {
    const wrapper = createElement("div", "optimizer-card");
    wrapper.append(createElement("strong", "", card.title), createElement("span", "", card.label));
    return wrapper;
  }));

  const rows = representativeFrontier(optimization.paretoFrontier).map((entry) => {
    const row = document.createElement("tr");
    [
      formatCurrency(entry.costDollars),
      formatOne(entry.benefitScore),
      formatInteger(entry.placementCount),
      `${formatInteger(entry.waterLitersPerYear)} L/yr`,
      `${formatInteger(entry.co2eSequestration10yrKg)} kg`
    ].forEach((value) => row.append(createElement("td", "numeric", value)));
    return row;
  });
  elements["pareto-table-body"].replaceChildren(...rows);
}

function activeAuditState() {
  return {
    scenarioKey: state.scenarioKey,
    budgetDollars: state.budgetDollars,
    placements: copyPlacements(state.placements),
    selectedCellId: state.selectedCellId,
    activeInterventionKey: state.activeInterventionKey
  };
}

function renderAudit() {
  auditPack = serializeAuditBrief(buildAuditBrief(activeAuditState(), { optimization }));
  const verified = verifyAuditDigest(auditPack.json, auditPack.sha256);
  text(elements["audit-digest"], auditPack.sha256);
  text(elements["audit-status"], verified ? "PASS: active bookmark-plan digest verified locally." : "FAIL: digest verification failed.");
  elements["audit-json-output"].value = auditPack.json;
  elements["audit-csv-output"].value = auditPack.csv;
  elements["audit-markdown-output"].value = auditPack.markdown;
}

function renderBookmark() {
  const bookmarkState = createBookmarkState({
    scenarioKey: state.scenarioKey,
    budgetDollars: state.budgetDollars,
    placements: state.placements,
    selectedCellId: state.selectedCellId,
    activeInterventionKey: state.activeInterventionKey
  });
  elements["bookmark-output"].value = encodeBookmark(bookmarkState);
}

function renderControls() {
  elements["scenario-select"].value = state.scenarioKey;
  elements["budget-slider"].value = String(state.budgetDollars);
  text(elements["budget-output"], formatCurrency(state.budgetDollars));
  elements["intervention-select"].value = state.activeInterventionKey;
}

function renderAll() {
  renderControls();
  renderMetrics();
  renderHeatmap();
  renderInspector();
  renderOptimizer();
  renderAudit();
  renderBookmark();
}

function renderSelfTests() {
  const results = runDeterministicSelfTests();
  const passed = results.filter((result) => result.passed).length;
  text(elements["self-test-summary"], `${passed} of ${results.length} deterministic in-page checks passed.`);
  const items = results.map((result) => {
    const item = createElement("li", result.passed ? "passed" : "failed");
    item.append(createElement("strong", "", result.passed ? "PASS" : "FAIL"), document.createTextNode(` ${result.id}: ${result.name}`));
    return item;
  });
  elements["self-test-list"].replaceChildren(...items);
}

function updateProofCard() {
  const simulation = optimization.targeted.simulation;
  const impact = simulation.impact;
  const verified = verifyAuditDigest(auditPack.json, auditPack.sha256);
  text(elements["proof-temp-drop"], `${formatTwo(impact.peakSurfaceTempDropF)} deg F, ${formatTwo(simulation.baseline.peakSurfaceTempF)} to ${formatTwo(simulation.plan.peakSurfaceTempF)}`);
  text(
    elements["proof-coverage"],
    `${formatTwo(simulation.baseline.shadedWalkwayCoveragePercent)}% to ${formatTwo(simulation.plan.shadedWalkwayCoveragePercent)}%, up ${formatTwo(impact.shadedWalkwayCoveragePointIncrease)} pts`
  );
  text(elements["proof-heat"], `${formatTwo(impact.heatStressHoursAvoided)} heat-stress index units`);
  text(elements["proof-water"], `${formatTwo(impact.perEventWaterScreeningQuotient)} index units per 1000 L/year`);
  text(elements["proof-verification"], verified ? "PASS" : "FAIL");
  text(elements["proof-digest"], auditPack.sha256);
  text(
    elements["proof-status"],
    verified
      ? `PASS: ${SCENARIOS["heatwave-school-corridor"].label} at ${formatCurrency(25000)} optimized. Targeted benefit is ${formatOne(optimization.comparison.targetedVersusNaiveBenefitRatio)}x naive uniform spend.`
      : "FAIL: audit digest did not verify."
  );
}

async function runJudgeDemo() {
  const button = elements["run-demo"];
  button.disabled = true;
  text(elements["proof-status"], "Running deterministic energy balance, exact portfolio optimizer, and audit chain locally.");
  await new Promise((resolve) => window.setTimeout(resolve, 60));
  state.scenarioKey = "heatwave-school-corridor";
  state.budgetDollars = 25000;
  state.activeInterventionKey = "native-shade-tree";
  recomputeOptimization({ applyTargetedPlan: true });
  const hottest = currentSimulation.cells.reduce((best, cell) => cell.baselineState.surfaceTemperatureF > best.baselineState.surfaceTemperatureF ? cell : best, currentSimulation.cells[0]);
  state.selectedCellId = hottest.id;
  refreshSimulation();
  renderAll();
  updateProofCard();
  button.disabled = false;
}

function placeSelectedIntervention() {
  const cell = getCellById(state.selectedCellId);
  if (!cell || !isInterventionCompatible(cell, state.activeInterventionKey)) {
    return;
  }
  state.placements[cell.id] = state.activeInterventionKey;
  refreshSimulation();
  renderAll();
}

function removeSelectedIntervention() {
  if (!state.selectedCellId) {
    return;
  }
  delete state.placements[state.selectedCellId];
  refreshSimulation();
  renderAll();
}

async function copyBookmark() {
  renderAudit();
  const bookmark = encodeBookmark(createBookmarkState({
    scenarioKey: state.scenarioKey,
    budgetDollars: state.budgetDollars,
    placements: state.placements,
    selectedCellId: state.selectedCellId,
    activeInterventionKey: state.activeInterventionKey
  }));
  elements["bookmark-output"].value = bookmark;
  try {
    window.history.replaceState(null, "", bookmark);
  } catch {
    // Some file URLs reject history rewrites; the bookmark textarea still contains the state.
  }
  try {
    await navigator.clipboard.writeText(bookmark);
    text(elements["audit-status"], "PASS: bookmark copied; the verified digest covers the scenario, budget, and placements encoded in that bookmark.");
  } catch {
    elements["bookmark-output"].focus();
    elements["bookmark-output"].select();
    text(elements["audit-status"], "Bookmark is selected in the text area because clipboard access is unavailable.");
  }
}

function wireEvents() {
  elements["run-demo"].addEventListener("click", runJudgeDemo);
  elements["scenario-select"].addEventListener("change", () => {
    state.scenarioKey = elements["scenario-select"].value;
    state.selectedCellId = null;
    recomputeOptimization({ applyTargetedPlan: true });
  });
  elements["budget-slider"].addEventListener("input", () => {
    text(elements["budget-output"], formatCurrency(Number(elements["budget-slider"].value)));
  });
  elements["budget-slider"].addEventListener("change", () => {
    state.budgetDollars = Number(elements["budget-slider"].value);
    recomputeOptimization({ applyTargetedPlan: true });
  });
  elements["intervention-select"].addEventListener("change", () => {
    state.activeInterventionKey = elements["intervention-select"].value;
    renderInspector();
    renderBookmark();
  });
  elements["apply-optimized"].addEventListener("click", () => {
    state.placements = copyPlacements(optimization.targeted.placements);
    refreshSimulation();
    renderAll();
  });
  elements["clear-plan"].addEventListener("click", () => {
    state.placements = {};
    refreshSimulation();
    renderAll();
  });
  elements["place-intervention"].addEventListener("click", placeSelectedIntervention);
  elements["remove-intervention"].addEventListener("click", removeSelectedIntervention);
  elements["copy-bookmark"].addEventListener("click", copyBookmark);
}

readBookmark();
wireEvents();
recomputeOptimization({ applyTargetedPlan: Object.keys(state.placements).length === 0 });
if (!state.selectedCellId) {
  const hottest = currentSimulation.cells.reduce((best, cell) => cell.baselineState.surfaceTemperatureF > best.baselineState.surfaceTemperatureF ? cell : best, currentSimulation.cells[0]);
  state.selectedCellId = hottest.id;
  refreshSimulation();
  renderAll();
}
renderInterventionTable();
renderSelfTests();
if (bookmarkErrorMessage) {
  text(elements["audit-status"], bookmarkErrorMessage);
}
