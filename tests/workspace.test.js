import test from "node:test";
import assert from "node:assert/strict";
import { materials } from "../src/data/materials.js";
import { recentActivity } from "../src/lib/activity.js";
import { buildCatalog, filterCatalog, normalizeMaterial, scenarioCatalog, snapshotMaterials, validateMaterial } from "../src/lib/catalog.js";
import { buildComparison, whatWouldChange } from "../src/lib/comparison.js";
import { evidenceState, filterEvidence, missingFields, normalizeSource, validateSource } from "../src/lib/evidence.js";
import { computeInsights, timeline } from "../src/lib/insights.js";
import { recommend } from "../src/lib/recommendation.js";
import { buildPlanExport, buildReport, serializePlan, serializeReport } from "../src/lib/report.js";
import { createScenario, duplicateScenario, filterScenarios, normalizeScenario } from "../src/lib/scenario-store.js";
import { discardUnreadable, exportUnreadable, KEYS, readCollection, recoveryKey, writeCollection } from "../src/lib/storage.js";
import { generatePlanItems, normalizePlan, planView, updatePlanItem } from "../src/lib/validation-plan.js";
import { PAGES, parseRoute } from "../src/router.js";

const profile = (overrides = {}) => ({
  commodity: "Millet", category: "Dry staples", form: "Dried", moisturePercent: null, fatPercent: null, ph: null, respirationRate: null,
  shelfLifeDays: "20", temperatureC: "20", relativeHumidity: "60", transport: "Standard", storage: "Ambient", priorities: [], ...overrides,
});
const scenario = (overrides = {}, at = "2026-03-10T12:00:00Z") => createScenario({ name: "Test", profile: profile(), now: new Date(at), ...overrides });
const memory = (seed = {}) => {
  const data = new Map(Object.entries(seed));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
};
const userMaterial = (overrides = {}) => normalizeMaterial({
  id: "user-1", name: "My film", composition: "PE", materialType: "Single-layer film", scope: ["dry"], provenanceNote: "Datasheet copy",
  otr: { minimum: 5, maximum: 10, unit: "cm³/(m²·day)", conditions: "23 °C, 0% RH" }, updatedAt: "2026-01-01T00:00:00Z", ...overrides,
});
const source = (overrides = {}) => ({
  materialId: "ldpe-film", title: "Data sheet", sourceType: "Supplier document", url: "https://example.com/a", publisher: "Example Co",
  accessedOn: "2026-01-02", grade: "Grade X", covers: ["otr"], units: "cm³/(m²·day)", testConditions: "23 °C, 0% RH", ...overrides,
});

test("all eight destinations parse, and unknown routes fall back to the overview", () => {
  assert.deepEqual(Object.values(PAGES), ["Overview", "New recommendation", "Material library", "Compare lab", "Scenarios", "Validation planner", "Evidence & data", "Insights"]);
  assert.deepEqual(parseRoute("#planner/s-1"), { view: "planner", parts: ["s-1"], known: true });
  for (const hash of ["#nope", "#constructor", "#%E0%A4%A"]) assert.equal(parseRoute(hash).view, "dashboard");
  assert.equal(parseRoute("").known, true);
});

test("comparison keeps ranking explanations, and flags out-of-scope, user-entered, and missing records", () => {
  const catalog = buildCatalog([userMaterial()]);
  const [ranked, outside, user, gone] = buildComparison(profile(), ["ldpe-film", "breathable-produce", "user-1", "user-gone"], catalog);
  const expected = recommend(profile()).results.find((entry) => entry.material.id === "ldpe-film");
  assert.equal(ranked.score, expected.score);
  assert.deepEqual(ranked.reasons, expected.reasons);
  assert.ok(ranked.gaps.includes("OTR test conditions"));
  assert.equal(outside.score, null);
  assert.match(outside.caveats.join(" "), /not a tested incompatibility/);
  assert.equal(user.score, null);
  assert.match(user.caveats.join(" "), /Not ranked: user-entered/);
  assert.equal(gone.material, null);
});

test("what would change reports only missing inputs, with effects that match the real heuristic", () => {
  const ids = recommend(profile()).results.slice(0, 3).map((entry) => entry.material.id);
  const change = whatWouldChange(profile(), ids, materials);
  assert.deepEqual(change.product.map((item) => item.label), ["Moisture content", "Oil / fat content", "pH"]);
  assert.notEqual(change.product[1].effect, "no-change");
  assert.ok(change.material.some((item) => item.label === "OTR" && item.missingFor.length === 3));
  assert.deepEqual(whatWouldChange(profile({ moisturePercent: "10", fatPercent: "2", ph: "6" }), ids, materials).product, []);
});

test("source metadata is validated", () => {
  const today = "2026-02-01";
  assert.equal(validateSource(source(), { today }).valid, true);
  for (const url of ["javascript:alert(1)", "example.com", "ftp://example.com/x", "https://user:pw@example.com"]) assert.ok(validateSource(source({ url }), { today }).errors.url, url);
  assert.ok(validateSource(source({ url: "", reference: "" }), { today }).errors.url);
  assert.equal(validateSource(source({ url: "", reference: "DOC-1 rev B" }), { today }).valid, true);
  assert.ok(validateSource(source({ accessedOn: "2026-02-02" }), { today }).errors.accessedOn);
  assert.ok(validateSource(source({ accessedOn: "2026-02-31" }), { today: "2026-12-01" }).errors.accessedOn);
  const bare = validateSource(source({ units: "", testConditions: "", grade: "", publisher: "" }), { today }).errors;
  assert.deepEqual(Object.keys(bare).sort(), ["grade", "publisher", "testConditions", "units"]);
});

test("a citation, or a forged verified flag, never turns a record into verified data", () => {
  const cited = normalizeSource({ ...source(), reviewState: "verified" });
  assert.equal(cited.reviewState, "unreviewed");
  assert.equal(evidenceState(materials[0]), "illustrative");
  assert.equal(missingFields(materials[0]).length, 11);
  assert.deepEqual(filterEvidence(materials, [cited], { status: "sourced" }).map((item) => item.id), ["ldpe-film"]);
  assert.equal(filterEvidence(materials, [cited], { gap: "supplier" }).length, materials.length - 1);
  assert.equal(filterEvidence(materials, [cited], { gap: "conditions" }).length, materials.length);
  assert.equal(evidenceState({ ...materials[0], verification: { state: "verified", reviewer: "A", reviewedAt: "2026-01-01", basis: "x" } }), "illustrative");
  const forged = normalizeMaterial({ ...userMaterial(), evidenceStatus: "verified", origin: "bundled", foodContact: { status: "Approved", source: "me" }, verification: { state: "verified" } });
  assert.equal(evidenceState(forged), "user-entered");
  assert.equal(forged.foodContact.status, "Not verified");
});

test("material entry requires units, test conditions, and provenance with numeric values", () => {
  const base = { name: "A", composition: "PE", materialType: "Laminate" };
  assert.equal(validateMaterial(base).valid, true);
  assert.deepEqual(Object.keys(validateMaterial({ ...base, otrMinimum: "5" }).errors).sort(), ["otrConditions", "otrUnit", "provenanceNote"]);
  assert.ok(validateMaterial({ ...base, thicknessMinimum: "abc", thicknessUnit: "µm" }).errors.thicknessMinimum);
  assert.ok(validateMaterial({ ...base, thicknessMinimum: "9", thicknessMaximum: "2", thicknessUnit: "µm" }).errors.thicknessMinimum);
  assert.ok(validateMaterial({ ...base, wvtrMinimum: "-1", wvtrUnit: "g/(m²·day)" }).errors.wvtrMinimum);
  assert.deepEqual(normalizeMaterial(JSON.parse(JSON.stringify(userMaterial()))), userMaterial());
  assert.deepEqual(filterCatalog(buildCatalog([userMaterial()]), { query: "my film" }).map((item) => item.id), ["user-1"]);
  assert.equal(filterCatalog(materials, { scope: "produce", type: "Laminate" }).length, 0);
});

test("saved scenarios keep their own copy of user materials that change later", () => {
  const original = userMaterial();
  const saved = scenario({ materialSnapshots: snapshotMaterials(["user-1", "ldpe-film"], buildCatalog([original])) });
  assert.equal(saved.materialSnapshots.length, 1);
  const edited = userMaterial({ name: "Renamed", updatedAt: "2026-02-01T00:00:00Z" });
  const find = (list) => scenarioCatalog(buildCatalog(list), saved).find((item) => item.id === "user-1");
  assert.equal(find([original]).snapshotState, undefined);
  assert.equal(find([edited]).name, "My film");
  assert.equal(find([edited]).snapshotState, "edited");
  assert.equal(find([]).snapshotState, "removed");
});

test("checklist reflects profile and material gaps", () => {
  const ids = (input, material = materials[0]) => generatePlanItems(input, material).map((item) => item.id);
  const dry = ids(profile());
  for (const id of ["measure-moisture", "exact-grade", "otr", "wvtr", "thickness", "sealability", "mechanical", "food-contact", "storage-trial", "transport-trial", "supplier-source", "expert-review"]) assert.ok(dry.includes(id), id);
  assert.ok(!dry.includes("measure-respiration") && !dry.includes("package-atmosphere"));
  assert.ok(ids(profile({ category: "Fresh fruit" })).includes("measure-respiration"));
  assert.ok(ids(profile({ category: "Fresh fruit", respirationRate: "20" })).includes("respiration-method"));
  assert.ok(!ids(profile({ moisturePercent: "12" })).includes("measure-moisture"));
  assert.match(generatePlanItems(profile(), userMaterial()).find((item) => item.id === "otr").title, /^Confirm OTR/);
});

test("validation progress persists per material, and changed inputs are flagged", () => {
  const storage = memory();
  const saved = scenario();
  const items = generatePlanItems(saved.profile, materials[0]);
  const item = (id) => items.find((entry) => entry.id === id);
  let plan = updatePlanItem(null, "ldpe-film", item("storage-trial"), { status: "complete", note: "Lab 4" });
  plan = updatePlanItem(plan, "ldpe-film", item("measure-ph"), { status: "in-progress" });
  assert.equal(writeCollection(storage, KEYS.scenarios, [{ ...saved, plan }], normalizeScenario).ok, true);
  const [reopened] = readCollection(storage, KEYS.scenarios, normalizeScenario).items;
  const view = planView(reopened.profile, materials[0], reopened.plan);
  assert.equal(view.complete, 1);
  assert.equal(view.items.find((entry) => entry.id === "storage-trial").note, "Lab 4");
  const other = planView(reopened.profile, materials[1], reopened.plan);
  assert.equal(other.complete, 0, "completion does not carry to another structure");
  assert.equal(other.inProgress, 1, "product measurements are shared");
  const warmer = profile({ temperatureC: "35", ph: "6" });
  const changed = planView(warmer, materials[0], reopened.plan);
  assert.equal(changed.items.find((entry) => entry.id === "storage-trial").conditionsChanged, true);
  assert.deepEqual(changed.retired.map((entry) => entry.id), ["measure-ph"]);
  const trial = generatePlanItems(warmer, materials[0]).find((entry) => entry.id === "storage-trial");
  const noted = updatePlanItem(reopened.plan, "ldpe-film", trial, { note: "typo fixed" });
  assert.equal(planView(warmer, materials[0], noted).items.find((entry) => entry.id === "storage-trial").conditionsChanged, true, "a note does not re-confirm");
  assert.equal(normalizePlan({ entries: { "ldpe-film": { otr: { status: "certified" } } } }).entries["ldpe-film"].otr.status, "not-started");
});

test("damaged saved data is reported and backed up before anything overwrites it", () => {
  const read = (storage) => readCollection(storage, KEYS.scenarios, normalizeScenario);
  const broken = memory({ [KEYS.scenarios]: "{not json" });
  assert.equal(read(broken).status, "corrupt");
  assert.equal(writeCollection(broken, KEYS.scenarios, [scenario()], normalizeScenario).ok, true);
  assert.match(broken.getItem(recoveryKey(KEYS.scenarios)), /not json/);
  assert.equal(read(broken).items.length, 1);
  assert.match(exportUnreadable(broken, KEYS.scenarios, normalizeScenario), /not json/);
  assert.equal(discardUnreadable(broken, KEYS.scenarios, normalizeScenario).ok, true);
  assert.equal(read(broken).hasRecovery, false);
  assert.equal(read(broken).items.length, 1);

  const partial = memory({ [KEYS.scenarios]: JSON.stringify([null, 4, {}, { profile: { commodity: {} } }, { profile: profile(), savedAt: "nonsense", comparison: "x", plan: [] }]) });
  assert.equal(read(partial).items.length, 1);
  assert.equal(read(partial).rejected.length, 4);
  assert.equal(read(partial).items[0].savedAt, null);
  assert.equal(read(memory({ [KEYS.scenarios]: '{"a":1}' })).status, "corrupt");
  assert.equal(read({ getItem() { throw new Error("blocked"); } }).status, "unavailable");
  const full = { ...memory(), setItem() { throw new Error("quota"); } };
  assert.deepEqual(writeCollection(full, KEYS.scenarios, [], normalizeScenario), { ok: false, error: "quota" });
});

test("records saved by the earlier version still open, with stable unique ids", () => {
  const legacy = { profile: profile(), savedAt: "2026-01-05T10:00:00.000Z" };
  const storage = memory({ [KEYS.scenarios]: JSON.stringify([legacy, legacy]) });
  const first = readCollection(storage, KEYS.scenarios, normalizeScenario).items;
  const again = readCollection(storage, KEYS.scenarios, normalizeScenario).items;
  assert.equal(first[0].name, "Millet");
  assert.notEqual(first[0].id, first[1].id);
  assert.deepEqual(first.map((item) => item.id), again.map((item) => item.id));
  writeCollection(storage, KEYS.scenarios, first, normalizeScenario);
  assert.deepEqual(readCollection(storage, KEYS.scenarios, normalizeScenario).items, first);
});

test("scenarios filter by commodity, category, storage, date, and saved comparison; duplicates reset progress", () => {
  const compared = scenario({ name: "Rice trial", comparison: { materialIds: ["ldpe-film", "hdpe-film"], origin: "user" }, plan: { materialId: "ldpe-film", entries: {} } });
  const other = scenario({ name: "Mango", profile: profile({ commodity: "Mango", category: "Fresh fruit", storage: "Refrigerated" }), comparison: { materialIds: ["ldpe-film"], origin: "default" } }, "2026-05-10T12:00:00Z");
  const names = (filters) => filterScenarios([compared, other], filters).map((item) => item.name);
  assert.deepEqual(names({ query: "MILLET" }), ["Rice trial"]);
  assert.deepEqual(names({ category: "Fresh fruit" }), ["Mango"]);
  assert.deepEqual(names({ storage: "Ambient" }), ["Rice trial"]);
  assert.deepEqual(names({ from: "2026-04-01" }), ["Mango"]);
  assert.deepEqual(names({ to: "2026-03-10" }), ["Rice trial"]);
  assert.deepEqual(names({ comparison: "saved" }), ["Rice trial"]);
  assert.deepEqual(names({}), ["Mango", "Rice trial"]);
  const copy = duplicateScenario(compared);
  assert.notEqual(copy.id, compared.id);
  assert.deepEqual(copy.comparison.materialIds, compared.comparison.materialIds);
  assert.equal(copy.plan, null);
});

test("insights count only real saved choices and leave unknown metrics empty", () => {
  const none = computeInsights([], materials);
  for (const key of ["categories", "storage", "compared", "planned", "profileGaps", "materialGaps", "incompleteSteps", "timeline"]) assert.equal(none[key], null, key);
  const item = generatePlanItems(profile(), materials[0]).find((entry) => entry.id === "otr");
  const data = computeInsights([
    scenario({ comparison: { materialIds: ["ldpe-film", "hdpe-film"], origin: "user" }, plan: updatePlanItem(null, "ldpe-film", item, { status: "complete" }) }),
    scenario({ comparison: { materialIds: ["ldpe-film"], origin: "default" } }, "2026-03-12T12:00:00Z"),
  ], materials);
  assert.deepEqual(data.categories, [{ label: "Dry staples", count: 2 }]);
  assert.deepEqual(data.compared, [{ label: "HDPE film", count: 1 }, { label: "LDPE film", count: 1 }]);
  assert.equal(data.plansStarted, 1);
  assert.ok(!data.incompleteSteps.some((step) => /OTR/.test(step.label)));
  assert.deepEqual(data.timeline.points.map((point) => point.count), [1, 0, 1]);
  assert.equal(timeline(["2026-01-01T00:00:00Z", null]), null);
  assert.equal(timeline(["1990-06-01T00:00:00Z", "2026-06-01T00:00:00Z"]).unit, "year");
});

test("recent activity is derived from saved timestamps", () => {
  const events = recentActivity([scenario()], [], [], materials);
  assert.deepEqual(events.map((event) => event.text), ["Scenario saved"]);
  assert.deepEqual(recentActivity([], [], [], materials), []);
});

test("reports carry the saved comparison, citations, and checklist, and escape user text everywhere", () => {
  const attack = '<img src=x onerror="alert(1)">';
  const input = profile({ commodity: attack });
  const evil = userMaterial({ name: attack, composition: attack, caveats: attack, provenanceNote: attack, otr: { minimum: 1, maximum: 2, unit: "cm³/(m²·day)", conditions: attack } });
  const catalog = buildCatalog([evil]);
  const cited = normalizeSource(source({ materialId: "user-1", title: attack, publisher: attack, grade: attack, notes: attack, units: attack, testConditions: attack, reference: attack }));
  const first = generatePlanItems(input, evil)[0];
  const saved = scenario({ name: attack, profile: input, plan: updatePlanItem(null, "user-1", first, { status: "complete", note: attack }) });
  const plan = planView(input, evil, saved.plan, [cited]);
  const ids = ["user-1", "ldpe-film"];
  const report = buildReport(input, recommend(input), null, ids, { scenario: saved, comparison: buildComparison(input, ids, catalog, [cited]), plan, planMaterial: evil, sources: [cited], wouldChange: whatWouldChange(input, ids, catalog) });
  const json = JSON.parse(serializeReport(report));
  assert.equal(json.comparison.length, 2);
  assert.equal(json.comparison[0].relativeHeuristicScore, null);
  assert.equal(json.comparison[0].citations[0].reviewState, "unreviewed");
  assert.equal(json.validationPlan.progress.complete, 1);
  assert.ok(json.validationPlan.items.every((item) => item.independentlyVerified === false));
  const planExport = buildPlanExport(input, evil, plan, saved, [cited]);
  for (const html of [serializeReport(report, "html"), serializePlan(planExport, "html")]) {
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /&lt;img/);
    assert.match(html, /does not certify safety/);
  }
});
