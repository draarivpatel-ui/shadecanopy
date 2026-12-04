import test from "node:test";
import assert from "node:assert/strict";
import {
  AUDIT_SCHEMA,
  BOOKMARK_SCHEMA,
  BookmarkInputError,
  buildAuditBrief,
  canonicalize,
  createBookmarkState,
  csvRow,
  decodeBookmark,
  encodeBookmark,
  encodeBookmarkPayload,
  escapeCsvCell,
  runDeterministicSelfTests,
  serializeAuditBrief,
  sha256Hex,
  validateBookmarkState,
  verifyAuditDigest
} from "../src/audit.js";
import { SCENARIOS } from "../src/thermal-engine.js";
import { optimizeCoolingPlan } from "../src/optimizer.js";

function activeStateFor(result, placements = result.targeted.placements) {
  return {
    scenarioKey: result.scenario.key,
    budgetDollars: result.budgetDollars,
    placements,
    selectedCellId: null,
    activeInterventionKey: "native-shade-tree"
  };
}

const optimization = optimizeCoolingPlan({ budgetDollars: 12000 });
const activeState = activeStateFor(optimization);
const auditPack = serializeAuditBrief(buildAuditBrief(activeState, { optimization }));

const shaVectors = [
  ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
  ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
  ["abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq", "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"],
  ["The quick brown fox jumps over the lazy dog", "d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592"],
  ["a".repeat(56), "b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a"],
  ["ShadeCanopy", "a47e02f1a3486578fdc969fe1fd0e8ee4c28800306ac2b10df2f2bd52a2d1e3d"]
];

for (const [input, expected] of shaVectors) {
  test(`SHA-256 known answer for ${input.length} byte input`, () => {
    assert.equal(sha256Hex(input), expected);
  });
}

test("canonical JSON sorts object keys recursively", () => {
  assert.equal(canonicalize({ z: 1, a: { d: 2, b: 3 } }), '{"a":{"b":3,"d":2},"z":1}');
});

test("canonical JSON preserves array order", () => {
  assert.equal(canonicalize({ a: [3, 1, 2] }), '{"a":[3,1,2]}');
});

test("canonical JSON encodes negative zero as zero", () => {
  assert.equal(canonicalize({ a: -0 }), '{"a":0}');
});

test("canonical JSON rejects non-finite numbers", () => {
  assert.throws(() => canonicalize({ a: Infinity }), /non-finite/);
});

test("canonical JSON rejects undefined object values", () => {
  assert.throws(() => canonicalize({ a: undefined }), /undefined/);
});

test("canonical JSON rejects circular objects", () => {
  const value = {};
  value.self = value;
  assert.throws(() => canonicalize(value), /circular/);
});

test("canonical JSON rejects circular arrays", () => {
  const value = [];
  value.push(value);
  assert.throws(() => canonicalize(value), /circular/);
});

test("canonical JSON rejects bigint values", () => {
  assert.throws(() => canonicalize({ a: 1n }), /bigint/);
});

test("canonical JSON rejects function values", () => {
  assert.throws(() => canonicalize({ a: () => 1 }), /function/);
});

test("canonical JSON handles nested empty structures", () => {
  assert.equal(canonicalize({ a: [], b: {} }), '{"a":[],"b":{}}');
});

const csvCases = [
  ["=2+2", "'=2+2"],
  ["+SUM(A1:A2)", "'+SUM(A1:A2)"],
  ["-10-10", "'-10-10"],
  ["@cmd", "'@cmd"],
  ["  =1+1", "'  =1+1"],
  ["\t=1+1", "'\t=1+1"],
  ["safe text", "safe text"],
  ['a"b', '"a""b"'],
  ["a,b", '"a,b"'],
  ["line one\nline two", '"line one\nline two"']
];

for (const [input, expected] of csvCases) {
  test(`CSV escaping case ${JSON.stringify(input)}`, () => {
    assert.equal(escapeCsvCell(input), expected);
  });
}

test("CSV null and undefined become empty cells", () => {
  assert.equal(escapeCsvCell(null), "");
  assert.equal(escapeCsvCell(undefined), "");
});

test("CSV numeric negative values are not converted to text formulas", () => {
  assert.equal(escapeCsvCell(-4), "-4");
});

test("CSV escaping still quotes a dangerous comma-bearing cell", () => {
  assert.equal(escapeCsvCell("=1,2"), "\"'=1,2\"");
});

test("csvRow joins escaped cells with commas", () => {
  assert.equal(csvRow(["safe", "=bad", 3]), "safe,'=bad,3");
});

test("bookmark round trip preserves an empty plan", () => {
  const state = createBookmarkState();
  assert.deepEqual(decodeBookmark(encodeBookmark(state)), state);
});

test("bookmark round trip preserves placements and selected cell", () => {
  const state = createBookmarkState({
    placements: { r2c1: "native-shade-tree", r0c5: "shade-sail-canopy" },
    selectedCellId: "r0c5",
    activeInterventionKey: "shade-sail-canopy"
  });
  assert.deepEqual(decodeBookmark(encodeBookmark(state)), state);
});

for (const scenarioKey of Object.keys(SCENARIOS)) {
  test(`bookmark round trip supports scenario ${scenarioKey}`, () => {
    const state = createBookmarkState({ scenarioKey });
    assert.equal(decodeBookmark(encodeBookmark(state)).scenarioKey, scenarioKey);
  });
}

test("bookmark decoder accepts payload with sc= but no hash character", () => {
  const state = createBookmarkState();
  const payload = encodeBookmarkPayload(state);
  assert.deepEqual(decodeBookmark(`sc=${payload}`), state);
});

test("bookmark payload is base64url without padding", () => {
  const payload = encodeBookmarkPayload(createBookmarkState());
  assert.match(payload, /^[A-Za-z0-9_-]+$/);
  assert.equal(payload.includes("="), false);
});

test("bookmark decoder rejects missing #sc= prefix", () => {
  assert.throws(() => decodeBookmark("#evil=abc"), BookmarkInputError);
});

test("bookmark decoder rejects whitespace", () => {
  assert.throws(() => decodeBookmark("#sc=abc def"), BookmarkInputError);
});

test("bookmark decoder rejects empty input", () => {
  assert.throws(() => decodeBookmark(""), BookmarkInputError);
});

test("bookmark decoder rejects overlong input", () => {
  assert.throws(() => decodeBookmark(`#sc=${"A".repeat(4100)}`), BookmarkInputError);
});

test("bookmark decoder rejects unsupported characters", () => {
  assert.throws(() => decodeBookmark("#sc=%%%%%%%%%%%%"), BookmarkInputError);
});

test("bookmark decoder rejects impossible base64url length", () => {
  assert.throws(() => decodeBookmark(`#sc=${"A".repeat(17)}`), BookmarkInputError);
});

test("bookmark decoder rejects non-canonical trailing bits", () => {
  const bookmark = encodeBookmark(createBookmarkState());
  assert.equal(bookmark.endsWith("Q"), true);
  assert.throws(() => decodeBookmark(`${bookmark.slice(0, -1)}R`), BookmarkInputError);
});

test("bookmark decoder rejects corrupted JSON payload", () => {
  const bookmark = encodeBookmark(createBookmarkState());
  const corrupted = `${bookmark.slice(0, 24)}A${bookmark.slice(25)}`;
  assert.throws(() => decodeBookmark(corrupted), BookmarkInputError);
});

function validState(extra = {}) {
  return {
    schema: BOOKMARK_SCHEMA,
    scenarioKey: "heatwave-school-corridor",
    budgetDollars: 25000,
    placements: {},
    selectedCellId: null,
    activeInterventionKey: "native-shade-tree",
    ...extra
  };
}

test("bookmark validator rejects wrong schema", () => {
  assert.throws(() => validateBookmarkState(validState({ schema: "evil" })), BookmarkInputError);
});

test("bookmark validator rejects unknown scenario", () => {
  assert.throws(() => validateBookmarkState(validState({ scenarioKey: "mars" })), BookmarkInputError);
});

test("bookmark validator rejects negative budget", () => {
  assert.throws(() => validateBookmarkState(validState({ budgetDollars: -1 })), BookmarkInputError);
});

test("bookmark validator rejects fractional budget", () => {
  assert.throws(() => validateBookmarkState(validState({ budgetDollars: 1.5 })), BookmarkInputError);
});

test("bookmark validator rejects unknown extra keys", () => {
  assert.throws(() => validateBookmarkState(validState({ admin: true })), BookmarkInputError);
});

test("bookmark validator rejects array placements", () => {
  assert.throws(() => validateBookmarkState(validState({ placements: [] })), BookmarkInputError);
});

test("bookmark validator rejects unknown placement cells", () => {
  assert.throws(() => validateBookmarkState(validState({ placements: { r99c99: "native-shade-tree" } })), BookmarkInputError);
});

test("bookmark validator rejects unknown placement interventions", () => {
  assert.throws(() => validateBookmarkState(validState({ placements: { r0c0: "laser" } })), BookmarkInputError);
});

test("bookmark validator rejects incompatible placement interventions", () => {
  assert.throws(() => validateBookmarkState(validState({ placements: { r0c5: "native-shade-tree" } })), BookmarkInputError);
});

test("bookmark validator rejects prototype pollution keys", () => {
  assert.throws(() => validateBookmarkState(validState({ placements: JSON.parse('{"__proto__":"native-shade-tree"}') })), BookmarkInputError);
});

test("bookmark validator rejects unknown selected cells", () => {
  assert.throws(() => validateBookmarkState(validState({ selectedCellId: "r9c9" })), BookmarkInputError);
});

test("bookmark validator rejects unknown active intervention", () => {
  assert.throws(() => validateBookmarkState(validState({ activeInterventionKey: "unknown" })), BookmarkInputError);
});

test("bookmark validator rejects non-object root input", () => {
  assert.throws(() => validateBookmarkState("evil"), BookmarkInputError);
});

test("audit brief uses the declared schema", () => {
  assert.equal(auditPack.brief.schema, AUDIT_SCHEMA);
});

test("audit digest is 64 lowercase hexadecimal characters", () => {
  assert.match(auditPack.sha256, /^[0-9a-f]{64}$/);
});

test("reference judge audit digest matches corrected coverage-weighted physics", () => {
  const referenceOptimization = optimizeCoolingPlan({ budgetDollars: 25000 });
  const referencePack = serializeAuditBrief(buildAuditBrief(activeStateFor(referenceOptimization), { optimization: referenceOptimization }));
  assert.equal(referencePack.sha256, "16fc80dc6108332cb6fd27fa96e497a67067193de44f0dc6e219bd968beeadb9");
});

test("audit digest verifies against canonical JSON", () => {
  assert.equal(verifyAuditDigest(auditPack.json, auditPack.sha256), true);
});

test("audit digest rejects tampered canonical JSON", () => {
  assert.equal(verifyAuditDigest(`${auditPack.json} `, auditPack.sha256), false);
});

test("audit digest rejects malformed digest input", () => {
  assert.equal(verifyAuditDigest(auditPack.json, "not-a-digest"), false);
});

test("audit canonical JSON round-trips to the same object value", () => {
  assert.deepEqual(JSON.parse(auditPack.json), auditPack.brief);
});

test("audit JSON is deterministic across repeated serialization", () => {
  const first = serializeAuditBrief(buildAuditBrief(activeState, { optimization }));
  const second = serializeAuditBrief(buildAuditBrief(activeState, { optimization }));
  assert.equal(first.json, second.json);
  assert.equal(first.sha256, second.sha256);
});

test("audit CSV has the expected header", () => {
  assert.ok(auditPack.csv.startsWith("section,field,value\n"));
});

test("audit CSV includes the synthetic model disclosure", () => {
  assert.ok(auditPack.csv.includes("Illustrative synthetic neighborhood"));
});

test("audit Markdown includes modelled impact section", () => {
  assert.ok(auditPack.markdown.includes("## Modelled Impact"));
});

test("audit Markdown includes honest disclosure", () => {
  assert.ok(auditPack.markdown.includes("not live satellite feeds"));
});

test("audit brief records the fixed Earth Prize metadata", () => {
  assert.equal(auditPack.brief.contest.name, "The Earth Prize 2027");
  assert.equal(auditPack.brief.contest.cashPrizeUsd, 10000);
  assert.equal(auditPack.brief.contest.submissionCloseDate, "2027-01-31");
});

test("audit active-plan state matches the bookmark plan exactly", () => {
  assert.deepEqual(auditPack.brief.bookmarkPlanState, {
    scenarioKey: activeState.scenarioKey,
    budgetDollars: activeState.budgetDollars,
    placements: optimization.targeted.placements
  });
  assert.equal(auditPack.brief.optimizerReference.activePlanIsOptimizerTargeted, true);
});

test("manual bookmark placements produce a different honest audit digest", () => {
  const manualState = activeStateFor(optimization, { r2c1: "native-shade-tree" });
  const manualPack = serializeAuditBrief(buildAuditBrief(manualState, { optimization }));
  assert.notEqual(manualPack.sha256, auditPack.sha256);
  assert.equal(manualPack.brief.placements.length, 1);
  assert.equal(manualPack.brief.placements[0].cellId, "r2c1");
  assert.equal(manualPack.brief.activePlanMetrics.capitalCostDollars, 3200);
  assert.equal(manualPack.brief.optimizerReference.activePlanIsOptimizerTargeted, false);
});

test("audit rejects an optimizer reference from a different budget", () => {
  assert.throws(
    () => buildAuditBrief({ ...activeState, budgetDollars: 5000 }, { optimization }),
    /does not match the active scenario and budget/
  );
});

test("audit brief does not assert an unverified live demo URL", () => {
  assert.equal(auditPack.json.includes("https://"), false);
  assert.equal("demoUrlPlaceholder" in auditPack.brief.contest, false);
});

test("audit brief placements are row-major sorted", () => {
  const ids = auditPack.brief.placements.map((placement) => placement.cellId);
  const sorted = Array.from(ids).sort((a, b) => {
    const ar = Number(a.match(/r(\d+)c(\d+)/)[1]);
    const br = Number(b.match(/r(\d+)c(\d+)/)[1]);
    const ac = Number(a.match(/r(\d+)c(\d+)/)[2]);
    const bc = Number(b.match(/r(\d+)c(\d+)/)[2]);
    return ar - br || ac - bc;
  });
  assert.deepEqual(ids, sorted);
});

test("audit brief includes formula documentation", () => {
  assert.ok(auditPack.brief.formulas.absorbedSolarWm2.includes("albedo"));
  assert.ok(auditPack.brief.formulas.optimizer.includes("dynamic programming"));
});

test("in-page self-test suite exposes at least 20 checks", () => {
  assert.ok(runDeterministicSelfTests().length >= 20);
});

test("in-page self-test suite passes deterministically", () => {
  const results = runDeterministicSelfTests();
  assert.equal(results.every((result) => result.passed), true, JSON.stringify(results.filter((result) => !result.passed)));
});

test("in-page self-test ids are unique", () => {
  const results = runDeterministicSelfTests();
  assert.equal(new Set(results.map((result) => result.id)).size, results.length);
});
