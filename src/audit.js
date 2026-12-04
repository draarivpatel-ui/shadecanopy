import {
  CELL_IDS,
  GRID_COLUMNS,
  GRID_ROWS,
  INTERVENTIONS,
  NEIGHBORHOOD_GRID,
  SCENARIOS,
  computeCellThermalState,
  getCellById,
  normalizePlacements,
  simulateNeighborhood,
  wetBulbTemperatureF
} from "./thermal-engine.js";
import { optimizeCoolingPlan } from "./optimizer.js";

export const AUDIT_SCHEMA = "shadecanopy.audit.v2";
export const BOOKMARK_SCHEMA = "shadecanopy.bookmark.v1";
export const BOOKMARK_PREFIX = "#sc=";
const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const BASE64URL_LOOKUP = new Map(Array.from(BASE64URL_ALPHABET, (character, index) => [character, index]));

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotateRight(value, bits) {
  return (value >>> bits) | (value << (32 - bits));
}

export function utf8Encode(text) {
  const input = String(text);
  const bytes = [];
  for (let index = 0; index < input.length; index += 1) {
    let codePoint = input.charCodeAt(index);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && index + 1 < input.length) {
      const next = input.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
        index += 1;
      }
    }
    if (codePoint >= 0xd800 && codePoint <= 0xdfff) {
      codePoint = 0xfffd;
    }
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    }
  }
  return Uint8Array.from(bytes);
}

function utf8Decode(bytes) {
  let output = "";
  for (let index = 0; index < bytes.length;) {
    const first = bytes[index];
    let codePoint;
    let width;
    if (first < 0x80) {
      codePoint = first;
      width = 1;
    } else if (first >= 0xc2 && first <= 0xdf) {
      codePoint = first & 0x1f;
      width = 2;
    } else if (first >= 0xe0 && first <= 0xef) {
      codePoint = first & 0x0f;
      width = 3;
    } else if (first >= 0xf0 && first <= 0xf4) {
      codePoint = first & 0x07;
      width = 4;
    } else {
      throw new Error("Invalid UTF-8 byte sequence");
    }
    if (index + width > bytes.length) {
      throw new Error("Truncated UTF-8 byte sequence");
    }
    for (let offset = 1; offset < width; offset += 1) {
      const continuation = bytes[index + offset];
      if ((continuation & 0xc0) !== 0x80) {
        throw new Error("Invalid UTF-8 continuation byte");
      }
      codePoint = (codePoint << 6) | (continuation & 0x3f);
    }
    if ((width === 2 && codePoint < 0x80)
      || (width === 3 && codePoint < 0x800)
      || (width === 4 && codePoint < 0x10000)
      || codePoint > 0x10ffff
      || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      throw new Error("Non-canonical UTF-8 sequence");
    }
    if (codePoint > 0xffff) {
      const adjusted = codePoint - 0x10000;
      output += String.fromCharCode(0xd800 + (adjusted >> 10), 0xdc00 + (adjusted & 0x3ff));
    } else {
      output += String.fromCharCode(codePoint);
    }
    index += width;
  }
  return output;
}

export function sha256Hex(input) {
  const bytes = utf8Encode(input);
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  const bitLengthHigh = Math.floor(bytes.length / 0x20000000);
  const bitLengthLow = (bytes.length * 8) >>> 0;
  view.setUint32(paddedLength - 8, bitLengthHigh, false);
  view.setUint32(paddedLength - 4, bitLengthLow, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const words = new Uint32Array(64);

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      words[index] = view.getUint32(offset + index * 4, false);
    }
    for (let index = 16; index < 64; index += 1) {
      const w15 = words[index - 15];
      const w2 = words[index - 2];
      const gamma0 = rotateRight(w15, 7) ^ rotateRight(w15, 18) ^ (w15 >>> 3);
      const gamma1 = rotateRight(w2, 17) ^ rotateRight(w2, 19) ^ (w2 >>> 10);
      words[index] = (words[index - 16] + gamma0 + words[index - 7] + gamma1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let index = 0; index < 64; index += 1) {
      const bigSigma1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temporary1 = (h + bigSigma1 + choice + SHA256_K[index] + words[index]) | 0;
      const bigSigma0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temporary2 = (bigSigma0 + majority) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + temporary1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temporary1 + temporary2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((word) => (word >>> 0).toString(16).padStart(8, "0")).join("");
}

export function canonicalize(value) {
  const activeObjects = new Set();
  function encode(item) {
    if (item === null) {
      return "null";
    }
    if (typeof item === "number") {
      if (!Number.isFinite(item)) {
        throw new Error("Canonical JSON does not support non-finite numbers");
      }
      return JSON.stringify(Object.is(item, -0) ? 0 : item);
    }
    if (typeof item === "string") {
      return JSON.stringify(item);
    }
    if (typeof item === "boolean") {
      return item ? "true" : "false";
    }
    if (Array.isArray(item)) {
      if (activeObjects.has(item)) {
        throw new Error("Canonical JSON does not support circular arrays");
      }
      activeObjects.add(item);
      const encoded = `[${item.map((entry) => encode(entry)).join(",")}]`;
      activeObjects.delete(item);
      return encoded;
    }
    if (typeof item === "object") {
      if (activeObjects.has(item)) {
        throw new Error("Canonical JSON does not support circular objects");
      }
      activeObjects.add(item);
      const parts = Object.keys(item).sort().map((key) => {
        if (item[key] === undefined) {
          throw new Error("Canonical JSON does not support undefined object values");
        }
        return `${JSON.stringify(key)}:${encode(item[key])}`;
      });
      activeObjects.delete(item);
      return `{${parts.join(",")}}`;
    }
    throw new Error(`Canonical JSON does not support ${typeof item}`);
  }
  return encode(value);
}

export function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return "";
  }
  const isString = typeof value === "string";
  let text = String(value);
  if (isString && /^[\s]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  text = text.replace(/"/g, "\"\"");
  if (/[",\r\n]/.test(text)) {
    return `"${text}"`;
  }
  return text;
}

export function csvRow(values) {
  return values.map((value) => escapeCsvCell(value)).join(",");
}

function roundMetric(value, digits = 6) {
  if (value === null || value === undefined) {
    return null;
  }
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

function metricsSnapshot(summary) {
  return {
    peakSurfaceTempF: roundMetric(summary.peakSurfaceTempF),
    meanSurfaceTempF: roundMetric(summary.meanSurfaceTempF),
    peakMeanRadiantTempF: roundMetric(summary.peakMeanRadiantTempF),
    meanMeanRadiantTempF: roundMetric(summary.meanMeanRadiantTempF),
    peakWbgtF: roundMetric(summary.peakWbgtF),
    meanWbgtF: roundMetric(summary.meanWbgtF),
    pedestrianWeightedHeatStressIndexUnits: roundMetric(summary.heatStressHours),
    shadedWalkwayCoveragePercent: roundMetric(summary.shadedWalkwayCoveragePercent),
    priorityShadedWalkwayCoveragePercent: roundMetric(summary.priorityShadedWalkwayCoveragePercent),
    capitalCostDollars: summary.capitalCostDollars,
    annualWaterMaintenanceCostDollars: summary.annualWaterMaintenanceCostDollars,
    waterLitersPerYear: summary.waterLitersPerYear,
    co2eSequestration10yrKg: summary.co2eSequestration10yrKg,
    placementCount: summary.placementCount
  };
}

export function buildAuditBrief(activeState, options = {}) {
  if (!activeState || typeof activeState !== "object" || Array.isArray(activeState)) {
    throw new Error("A bookmark-compatible active plan state is required");
  }
  for (const key of ["scenarioKey", "budgetDollars", "placements"]) {
    if (!(key in activeState)) {
      throw new Error(`Active plan state is missing ${key}`);
    }
  }
  const bookmarkState = createBookmarkState({
    scenarioKey: activeState.scenarioKey,
    budgetDollars: activeState.budgetDollars,
    placements: activeState.placements,
    selectedCellId: activeState.selectedCellId ?? null,
    activeInterventionKey: activeState.activeInterventionKey ?? "native-shade-tree"
  });
  const scenario = SCENARIOS[bookmarkState.scenarioKey];
  const simulation = simulateNeighborhood(scenario, bookmarkState.placements);
  const optimization = options.optimization || null;
  if (optimization && (!optimization.targeted || !optimization.targeted.simulation || !optimization.comparison)) {
    throw new Error("Optimizer reference must be a completed optimization result");
  }
  if (optimization && (optimization.scenario.key !== scenario.key || optimization.budgetDollars !== bookmarkState.budgetDollars)) {
    throw new Error("Optimizer reference does not match the active scenario and budget");
  }
  const bookmarkPlanState = {
    scenarioKey: bookmarkState.scenarioKey,
    budgetDollars: bookmarkState.budgetDollars,
    placements: bookmarkState.placements
  };
  const placements = Object.entries(simulation.placements).map(([cellId, interventionKey]) => {
    const cell = getCellById(cellId);
    return {
      cellId,
      row: cell.row,
      column: cell.column,
      landUse: cell.landUseKey,
      interventionKey,
      upfrontCostDollars: INTERVENTIONS[interventionKey].upfrontCostDollars
    };
  });
  const optimizerReference = optimization ? {
    referenceOnly: true,
    label: "Reference optimizer comparison only. Active-plan metrics and placements above are recomputed from the bookmark plan state, whether that state was optimizer-generated or manually edited.",
    optimizerVersion: optimization.optimizerVersion,
    naiveStrategy: optimization.naive.strategy,
    targetedStrategy: optimization.targeted.strategy,
    naiveBenefitScore: roundMetric(optimization.naive.benefitScore),
    greedyBenefitScore: roundMetric(optimization.greedy.benefitScore),
    targetedBenefitScore: roundMetric(optimization.targeted.benefitScore),
    targetedVersusNaiveBenefitRatio: roundMetric(optimization.comparison.targetedVersusNaiveBenefitRatio),
    targetedAtLeastNaive: optimization.comparison.targetedAtLeastNaive,
    exactAtLeastGreedy: optimization.comparison.exactAtLeastGreedy,
    activePlanIsOptimizerTargeted: canonicalize(bookmarkState.placements) === canonicalize(optimization.targeted.placements)
  } : null;
  return {
    schema: AUDIT_SCHEMA,
    generatedBy: "ShadeCanopy deterministic offline planning studio",
    modelVersion: simulation.modelVersion,
    deterministic: true,
    syntheticModelDisclosure: "Illustrative synthetic neighborhood blocks and scenario physics are used for planning education. Values are relative screening estimates, not live satellite feeds, sensor observations, validated health evidence, municipal performance evidence, or a promise of field performance.",
    contest: {
      name: "The Earth Prize 2027",
      cashPrizeUsd: 10000,
      submissionCloseDate: "2027-01-31",
      publicDemoStatus: "No live public demo URL is asserted in this offline audit."
    },
    grid: {
      rows: GRID_ROWS,
      columns: GRID_COLUMNS,
      cellCount: NEIGHBORHOOD_GRID.length
    },
    scenario: {
      key: scenario.key,
      label: scenario.label,
      airTemperatureF: scenario.airTemperatureF,
      solarIrradianceWm2: scenario.solarIrradianceWm2,
      relativeHumidity: scenario.relativeHumidity,
      windSpeedMps: scenario.windSpeedMps,
      sunlitHours: scenario.sunlitHours
    },
    budgetDollars: bookmarkState.budgetDollars,
    auditScope: "The digest covers this complete brief. Active-plan metrics and placements are recomputed from bookmarkPlanState. Bookmark selectedCellId and activeInterventionKey are interface restoration hints, not physical plan inputs, so they are validated for bookmark safety but intentionally outside bookmarkPlanState.",
    bookmarkPlanState,
    baselineMetrics: metricsSnapshot(simulation.baseline),
    activePlanMetrics: metricsSnapshot(simulation.plan),
    modelledImpact: {
      peakSurfaceTempDropF: roundMetric(simulation.impact.peakSurfaceTempDropF),
      meanSurfaceTempDropF: roundMetric(simulation.impact.meanSurfaceTempDropF),
      peakMeanRadiantTempDropF: roundMetric(simulation.impact.peakMeanRadiantTempDropF),
      peakWbgtDropF: roundMetric(simulation.impact.peakWbgtDropF),
      pedestrianWeightedHeatStressIndexUnitsAvoided: roundMetric(simulation.impact.heatStressHoursAvoided),
      shadedWalkwayCoveragePointIncrease: roundMetric(simulation.impact.shadedWalkwayCoveragePointIncrease),
      priorityShadedWalkwayCoveragePointIncrease: roundMetric(simulation.impact.priorityShadedWalkwayCoveragePointIncrease),
      perEventWaterScreeningQuotient: roundMetric(simulation.impact.perEventWaterScreeningQuotient),
      co2eSequestration10yrKg: simulation.impact.co2eSequestration10yrKg
    },
    impactFraming: {
      meanRadiantTemperature: "Relative screening proxy, not a validated radiant-environment measurement.",
      wetBulbGlobeTemperature: "Relative screening proxy using simple surface-air blends, not certified exposure or health evidence.",
      heatStressIndex: "Single peak-period person-hour index using illustrative exposed-person counts; not annualized and not measured exposure.",
      perEventWaterScreeningQuotient: "Single-event index reduction divided by annual water demand in thousands of liters; the time bases intentionally remain visible, so this is not a validated water-efficiency ratio."
    },
    optimizerReference,
    placements,
    formulas: {
      effectiveCanopyTransmittance: "(1 - coverage fraction) + coverage fraction x treated-area canopy transmittance",
      effectiveEvapotranspirationCoolingWm2: "coverage fraction x treated-area intervention evapotranspiration cooling",
      absorbedSolarWm2: "area-weighted untreated and treated absorbed solar; each area fraction uses its own canopy transmittance and albedo",
      surfaceTemperature: "area-weighted untreated and treated steady-state surface temperature; untreated area remains at baseline",
      meanRadiantTemperature: "area-weighted untreated and treated MRT proxy; each uses air temperature plus 0.58 times the surface-to-air difference",
      wbgtProxy: "area-weighted 0.7 x wet bulb + 0.2 x globe proxy + 0.1 x dry bulb",
      heatStressIndex: "area-weighted nonlinear heat-stress exposure index; untreated area receives no intervention benefit",
      optimizer: "exact dynamic programming over one intervention per cell, constrained by integer upfront dollars, plus a greedy benchmark and cost-benefit Pareto scan",
      planningBenefit: "planning weight x hotspot multiplier x (2.15 x surface drop + 1.25 x MRT drop + 3.4 x WBGT drop + 9 x heat-stress-index drop) + 0.13 x shade gain + 1.25 x metric tons direct CO2e + severe hotspot benefit"
    },
    assumptions: Array.from(simulation.assumptions),
    auditNote: options.auditNote || "No timestamp is embedded, so identical active plan states produce an identical canonical digest."
  };
}

function markdownEscape(text) {
  return String(text).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function serializeAuditBrief(brief) {
  const canonicalJson = canonicalize(brief);
  const digest = sha256Hex(canonicalJson);
  const rows = [
    ["section", "field", "value"],
    ["audit", "schema", brief.schema],
    ["audit", "sha256", digest],
    ["contest", "name", brief.contest.name],
    ["contest", "deadline", brief.contest.submissionCloseDate],
    ["scenario", "key", brief.scenario.key],
    ["scenario", "air temperature deg F", brief.scenario.airTemperatureF],
    ["budget", "capital dollars", brief.budgetDollars],
    ["impact", "peak surface drop deg F", brief.modelledImpact.peakSurfaceTempDropF],
    ["impact", "mean surface drop deg F", brief.modelledImpact.meanSurfaceTempDropF],
    ["impact", "peak-period pedestrian-weighted heat-stress index units avoided", brief.modelledImpact.pedestrianWeightedHeatStressIndexUnitsAvoided],
    ["impact", "shaded walkway coverage point increase", brief.modelledImpact.shadedWalkwayCoveragePointIncrease],
    ["impact", "per-event heat-stress index units per 1000 L/year water demand", brief.modelledImpact.perEventWaterScreeningQuotient],
    ["impact", "10-year direct CO2e sequestration kg", brief.modelledImpact.co2eSequestration10yrKg],
  ];
  if (brief.optimizerReference) {
    rows.push(
      ["optimizer reference", "targeted benefit score", brief.optimizerReference.targetedBenefitScore],
      ["optimizer reference", "naive benefit score", brief.optimizerReference.naiveBenefitScore],
      ["optimizer reference", "targeted versus naive ratio", brief.optimizerReference.targetedVersusNaiveBenefitRatio],
      ["optimizer reference", "active plan is optimizer targeted", brief.optimizerReference.activePlanIsOptimizerTargeted]
    );
  }
  for (const placement of brief.placements) {
    rows.push(["placement", placement.cellId, `${placement.interventionKey} on ${placement.landUse} costs ${placement.upfrontCostDollars}`]);
  }
  rows.push(["disclosure", "synthetic model", brief.syntheticModelDisclosure]);
  const csv = rows.map((row) => csvRow(row)).join("\n");

  const markdownLines = [
    "# ShadeCanopy Audit Brief",
    "",
    `Schema: ${brief.schema}`,
    `SHA-256: ${digest}`,
    "",
    "## Scenario and Budget",
    "",
    "| Field | Value |",
    "| --- | --- |",
    `| Scenario | ${markdownEscape(brief.scenario.label)} |`,
    `| Peak air temperature | ${brief.scenario.airTemperatureF} deg F |`,
    `| Budget | \`$${brief.budgetDollars.toLocaleString("en-US")}\` |`,
    "",
    "## Active Bookmark Plan State",
    "",
    `Placements digested: ${brief.placements.length}. ${brief.auditScope}`,
    "",
    "## Modelled Impact",
    "",
    "| Metric | Value |",
    "| --- | ---: |",
    `| Peak surface temperature drop | ${brief.modelledImpact.peakSurfaceTempDropF} deg F |`,
    `| Mean surface temperature drop | ${brief.modelledImpact.meanSurfaceTempDropF} deg F |`,
    `| Peak-period heat-stress screening index reduction | ${brief.modelledImpact.pedestrianWeightedHeatStressIndexUnitsAvoided} index units |`,
    `| Shaded walkway coverage increase | ${brief.modelledImpact.shadedWalkwayCoveragePointIncrease} percentage points |`,
    `| Per-event water screening quotient | ${brief.modelledImpact.perEventWaterScreeningQuotient} index units per 1000 L/year |`,
    `| Direct 10-year CO2e sequestration | ${brief.modelledImpact.co2eSequestration10yrKg} kg |`,
    "",
    "## Optimizer Reference Check",
    "",
    brief.optimizerReference
      ? `Reference only. Naive score ${brief.optimizerReference.naiveBenefitScore}; targeted score ${brief.optimizerReference.targetedBenefitScore}; ratio ${brief.optimizerReference.targetedVersusNaiveBenefitRatio}. Active plan is optimizer targeted: ${brief.optimizerReference.activePlanIsOptimizerTargeted}.`
      : "No optimizer reference was supplied for this active-plan brief.",
    "",
    "## Disclosure",
    "",
    brief.syntheticModelDisclosure,
    "",
    "This brief is deterministic and contains no timestamp. Re-running the same inputs must reproduce the same digest."
  ];
  return {
    brief,
    json: canonicalJson,
    csv,
    markdown: markdownLines.join("\n"),
    sha256: digest
  };
}

export function verifyAuditDigest(canonicalJson, expectedDigest) {
  if (typeof canonicalJson !== "string" || typeof expectedDigest !== "string" || !/^[0-9a-f]{64}$/.test(expectedDigest)) {
    return false;
  }
  const actual = sha256Hex(canonicalJson);
  let difference = actual.length === expectedDigest.length ? 0 : 1;
  for (let index = 0; index < Math.max(actual.length, expectedDigest.length); index += 1) {
    difference |= (actual.charCodeAt(index) || 0) ^ (expectedDigest.charCodeAt(index) || 0);
  }
  return difference === 0;
}

function base64UrlEncode(bytes) {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = index + 1 < bytes.length ? bytes[index + 1] : 0;
    const third = index + 2 < bytes.length ? bytes[index + 2] : 0;
    output += BASE64URL_ALPHABET[first >> 2];
    output += BASE64URL_ALPHABET[((first & 0x03) << 4) | (second >> 4)];
    if (index + 1 < bytes.length) {
      output += BASE64URL_ALPHABET[((second & 0x0f) << 2) | (third >> 6)];
    }
    if (index + 2 < bytes.length) {
      output += BASE64URL_ALPHABET[third & 0x3f];
    }
  }
  return output;
}

function base64UrlDecode(text) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) {
    throw new Error("Bookmark payload contains unsupported characters");
  }
  if (text.length % 4 === 1) {
    throw new Error("Bookmark payload has impossible base64url length");
  }
  const bytes = [];
  let index = 0;
  while (index + 4 <= text.length) {
    const value = BASE64URL_LOOKUP.get(text[index]) << 18
      | BASE64URL_LOOKUP.get(text[index + 1]) << 12
      | BASE64URL_LOOKUP.get(text[index + 2]) << 6
      | BASE64URL_LOOKUP.get(text[index + 3]);
    bytes.push((value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
    index += 4;
  }
  const remaining = text.length - index;
  if (remaining === 2) {
    const first = BASE64URL_LOOKUP.get(text[index]);
    const second = BASE64URL_LOOKUP.get(text[index + 1]);
    if ((second & 0x0f) !== 0) {
      throw new Error("Non-canonical base64url trailing bits");
    }
    bytes.push((first << 2) | (second >> 4));
  } else if (remaining === 3) {
    const first = BASE64URL_LOOKUP.get(text[index]);
    const second = BASE64URL_LOOKUP.get(text[index + 1]);
    const third = BASE64URL_LOOKUP.get(text[index + 2]);
    if ((third & 0x03) !== 0) {
      throw new Error("Non-canonical base64url trailing bits");
    }
    const value = first << 12 | second << 6 | third;
    bytes.push((value >> 10) & 0xff, (value >> 2) & 0xff);
  }
  return Uint8Array.from(bytes);
}

export class BookmarkInputError extends Error {
  constructor(message) {
    super(message);
    this.name = "BookmarkInputError";
  }
}

export function createBookmarkState({ scenarioKey = "heatwave-school-corridor", budgetDollars = 25000, placements = {}, selectedCellId = null, activeInterventionKey = "native-shade-tree" } = {}) {
  return validateBookmarkState({
    schema: BOOKMARK_SCHEMA,
    scenarioKey,
    budgetDollars,
    placements,
    selectedCellId,
    activeInterventionKey
  });
}

export function validateBookmarkState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new BookmarkInputError("Bookmark state must be an object");
  }
  const allowedKeys = new Set(["schema", "scenarioKey", "budgetDollars", "placements", "selectedCellId", "activeInterventionKey"]);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new BookmarkInputError(`Unsupported bookmark field ${key}`);
    }
  }
  if (value.schema !== BOOKMARK_SCHEMA) {
    throw new BookmarkInputError("Unsupported bookmark schema");
  }
  if (!SCENARIOS[value.scenarioKey]) {
    throw new BookmarkInputError("Unknown bookmark scenario");
  }
  if (!Number.isInteger(value.budgetDollars) || value.budgetDollars < 0 || value.budgetDollars > 250000) {
    throw new BookmarkInputError("Bookmark budget outside supported range");
  }
  if (!value.placements || typeof value.placements !== "object" || Array.isArray(value.placements)) {
    throw new BookmarkInputError("Bookmark placements must be an object");
  }
  if (Object.keys(value.placements).length > CELL_IDS.length) {
    throw new BookmarkInputError("Bookmark contains too many placements");
  }
  let placements;
  try {
    placements = normalizePlacements(value.placements);
  } catch (error) {
    throw new BookmarkInputError(`Invalid bookmark placement: ${error.message}`);
  }
  if (value.selectedCellId !== null && !CELL_IDS.includes(value.selectedCellId)) {
    throw new BookmarkInputError("Unknown selected cell");
  }
  if (!INTERVENTIONS[value.activeInterventionKey]) {
    throw new BookmarkInputError("Unknown active intervention");
  }
  return {
    schema: BOOKMARK_SCHEMA,
    scenarioKey: value.scenarioKey,
    budgetDollars: value.budgetDollars,
    placements,
    selectedCellId: value.selectedCellId,
    activeInterventionKey: value.activeInterventionKey
  };
}

export function encodeBookmarkPayload(state) {
  const valid = validateBookmarkState(state);
  return base64UrlEncode(utf8Encode(canonicalize(valid)));
}

export function encodeBookmark(state) {
  return `${BOOKMARK_PREFIX}${encodeBookmarkPayload(state)}`;
}

export function decodeBookmark(fragment) {
  if (typeof fragment !== "string" || fragment.length === 0 || fragment.length > 4096) {
    throw new BookmarkInputError("Bookmark fragment length outside supported range");
  }
  if (/\s/.test(fragment)) {
    throw new BookmarkInputError("Bookmark fragment must not contain whitespace");
  }
  let payload;
  if (fragment.startsWith(BOOKMARK_PREFIX)) {
    payload = fragment.slice(BOOKMARK_PREFIX.length);
  } else if (fragment.startsWith("sc=")) {
    payload = fragment.slice(3);
  } else {
    throw new BookmarkInputError("Bookmark must use the #sc= prefix");
  }
  if (payload.length < 16 || payload.length > 3800) {
    throw new BookmarkInputError("Bookmark payload length outside supported range");
  }
  let parsed;
  try {
    parsed = JSON.parse(utf8Decode(base64UrlDecode(payload)));
  } catch (error) {
    if (error instanceof BookmarkInputError) {
      throw error;
    }
    throw new BookmarkInputError(`Bookmark payload is not valid canonical JSON: ${error.message}`);
  }
  return validateBookmarkState(parsed);
}

function expect(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function selfTest(id, name, run) {
  try {
    const detail = run();
    return { id, name, passed: true, detail: detail || "ok" };
  } catch (error) {
    return { id, name, passed: false, detail: error.message };
  }
}

export function runDeterministicSelfTests() {
  const tests = [];
  tests.push(selfTest("sha-empty", "SHA-256 empty-string known answer", () => {
    expect(sha256Hex("") === "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "empty digest mismatch");
  }));
  tests.push(selfTest("sha-abc", "SHA-256 abc known answer", () => {
    expect(sha256Hex("abc") === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "abc digest mismatch");
  }));
  tests.push(selfTest("sha-long", "SHA-256 multi-block known answer", () => {
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq") === "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1", "long digest mismatch");
  }));
  tests.push(selfTest("canonical-order", "Canonical JSON key ordering", () => {
    expect(canonicalize({ z: 1, a: { d: 2, b: 3 } }) === '{"a":{"b":3,"d":2},"z":1}', "canonical ordering mismatch");
  }));
  tests.push(selfTest("csv-equals", "CSV equals-cell escaping", () => {
    expect(escapeCsvCell("=2+2") === "'=2+2", "equals escape mismatch");
  }));
  tests.push(selfTest("csv-plus-space", "CSV hidden leading plus escaping", () => {
    expect(escapeCsvCell("  +SUM(A1:A2)") === "'  +SUM(A1:A2)", "plus escape mismatch");
  }));
  tests.push(selfTest("csv-quote", "CSV quote escaping", () => {
    expect(escapeCsvCell('a"b') === '"a""b"', "quote escape mismatch");
  }));
  tests.push(selfTest("bookmark-roundtrip", "Bookmark codec round trip", () => {
    const state = createBookmarkState({ placements: { r0c0: "native-shade-tree" }, selectedCellId: "r0c0" });
    const decoded = decodeBookmark(encodeBookmark(state));
    expect(canonicalize(decoded) === canonicalize(state), "round-trip canonical mismatch");
  }));
  tests.push(selfTest("bookmark-prefix", "Bookmark hostile prefix rejection", () => {
    let rejected = false;
    try { decodeBookmark("#evil=abc"); } catch { rejected = true; }
    expect(rejected, "bad prefix accepted");
  }));
  tests.push(selfTest("bookmark-character", "Bookmark hostile character rejection", () => {
    let rejected = false;
    try { decodeBookmark("#sc=%%%%"); } catch { rejected = true; }
    expect(rejected, "bad characters accepted");
  }));
  tests.push(selfTest("bookmark-prototype", "Bookmark prototype-key rejection", () => {
    let rejected = false;
    try {
      validateBookmarkState({ schema: BOOKMARK_SCHEMA, scenarioKey: "heatwave-school-corridor", budgetDollars: 25000, placements: JSON.parse('{"__proto__":"native-shade-tree"}'), selectedCellId: null, activeInterventionKey: "native-shade-tree" });
    } catch { rejected = true; }
    expect(rejected, "prototype key accepted");
  }));
  tests.push(selfTest("grid-size", "Neighborhood grid has 48 unique cells", () => {
    expect(NEIGHBORHOOD_GRID.length === 48, "grid length mismatch");
    expect(new Set(NEIGHBORHOOD_GRID.map((cell) => cell.id)).size === 48, "cell ids are not unique");
  }));
  tests.push(selfTest("wetbulb", "Wet-bulb humidity monotonicity", () => {
    expect(wetBulbTemperatureF(100, 0.7) > wetBulbTemperatureF(100, 0.25), "wet bulb did not increase with humidity");
  }));
  tests.push(selfTest("solar-mono", "Surface temperature solar monotonicity", () => {
    const cell = getCellById("r1c0");
    const low = computeCellThermalState(cell, { ...SCENARIOS["heatwave-school-corridor"], solarIrradianceWm2: 700 }, null);
    const high = computeCellThermalState(cell, { ...SCENARIOS["heatwave-school-corridor"], solarIrradianceWm2: 1000 }, null);
    expect(high.surfaceTemperatureF > low.surfaceTemperatureF, "surface did not increase with solar input");
  }));
  tests.push(selfTest("albedo-cooling", "High albedo pavement lowers asphalt temperature", () => {
    const cell = getCellById("r1c0");
    const base = computeCellThermalState(cell, SCENARIOS["heatwave-school-corridor"], null);
    const cool = computeCellThermalState(cell, SCENARIOS["heatwave-school-corridor"], "high-albedo-cool-pavement");
    expect(cool.surfaceTemperatureF < base.surfaceTemperatureF, "cool pavement did not cool asphalt");
  }));
  tests.push(selfTest("tree-mrt", "Tree canopy lowers mean radiant temperature", () => {
    const cell = getCellById("r2c1");
    const base = computeCellThermalState(cell, SCENARIOS["heatwave-school-corridor"], null);
    const tree = computeCellThermalState(cell, SCENARIOS["heatwave-school-corridor"], "native-shade-tree");
    expect(tree.meanRadiantTemperatureF < base.meanRadiantTemperatureF, "tree did not lower MRT");
  }));
  tests.push(selfTest("budget-hard-cap", "Targeted plan obeys hard budget cap", () => {
    const result = optimizeCoolingPlan({ budgetDollars: 12000 });
    expect(result.targeted.costDollars <= 12000, "targeted budget exceeded");
    expect(result.naive.costDollars <= 12000, "naive budget exceeded");
  }));
  tests.push(selfTest("targeted-dominance", "Targeted plan meets or exceeds naive score", () => {
    const result = optimizeCoolingPlan({ budgetDollars: 12000 });
    expect(result.targeted.benefitScore >= result.naive.benefitScore, "targeted below naive");
  }));
  tests.push(selfTest("exact-greedy", "Exact portfolio meets or exceeds greedy score", () => {
    const result = optimizeCoolingPlan({ budgetDollars: 12000 });
    expect(result.targeted.benefitScore + 1e-9 >= result.greedy.benefitScore, "exact below greedy");
  }));
  tests.push(selfTest("pareto-order", "Pareto frontier is cost ordered", () => {
    const result = optimizeCoolingPlan({ budgetDollars: 12000 });
    for (let index = 1; index < result.paretoFrontier.length; index += 1) {
      expect(result.paretoFrontier[index].costDollars >= result.paretoFrontier[index - 1].costDollars, "frontier costs out of order");
    }
  }));
  const activeAuditState = (result, placements = result.targeted.placements) => ({
    scenarioKey: result.scenario.key,
    budgetDollars: result.budgetDollars,
    placements,
    selectedCellId: null,
    activeInterventionKey: "native-shade-tree"
  });
  tests.push(selfTest("audit-digest", "Audit digest verifies", () => {
    const result = optimizeCoolingPlan({ budgetDollars: 12000 });
    const serialized = serializeAuditBrief(buildAuditBrief(activeAuditState(result), { optimization: result }));
    expect(verifyAuditDigest(serialized.json, serialized.sha256), "digest did not verify");
  }));
  tests.push(selfTest("audit-repeat", "Audit output repeats deterministically", () => {
    const first = optimizeCoolingPlan({ budgetDollars: 12000 });
    const second = optimizeCoolingPlan({ budgetDollars: 12000 });
    expect(serializeAuditBrief(buildAuditBrief(activeAuditState(first), { optimization: first })).sha256 === serializeAuditBrief(buildAuditBrief(activeAuditState(second), { optimization: second })).sha256, "digest changed across identical runs");
  }));
  tests.push(selfTest("audit-manual-state", "Audit digest follows manual bookmark placements", () => {
    const result = optimizeCoolingPlan({ budgetDollars: 12000 });
    const targeted = serializeAuditBrief(buildAuditBrief(activeAuditState(result), { optimization: result }));
    const manual = serializeAuditBrief(buildAuditBrief(activeAuditState(result, { r2c1: "native-shade-tree" }), { optimization: result }));
    expect(targeted.sha256 !== manual.sha256, "manual plan digest did not change");
    expect(manual.brief.placements.length === 1 && manual.brief.placements[0].cellId === "r2c1", "manual placement missing from audit");
    expect(manual.brief.optimizerReference.activePlanIsOptimizerTargeted === false, "manual plan falsely matched optimizer reference");
  }));
  tests.push(selfTest("scenario-preset", "Judge preset is 102 deg F", () => {
    expect(SCENARIOS["heatwave-school-corridor"].airTemperatureF === 102, "preset temperature mismatch");
  }));
  tests.push(selfTest("zero-cost", "Empty plan costs zero dollars", () => {
    const empty = simulateNeighborhood(SCENARIOS["heatwave-school-corridor"], {});
    expect(empty.plan.capitalCostDollars === 0, "empty plan had nonzero cost");
  }));
  return tests;
}
