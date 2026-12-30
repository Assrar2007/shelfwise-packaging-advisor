import test from "node:test";
import assert from "node:assert/strict";
import { buildCatalog, normalizeMaterial } from "../src/lib/catalog.js";
import { normalizeSource } from "../src/lib/evidence.js";
import { recommend } from "../src/lib/recommendation.js";
import { createScenario } from "../src/lib/scenario-store.js";
import { compareView } from "../src/views/compare.js";
import { evidenceView } from "../src/views/evidence.js";
import { insightsView } from "../src/views/insights.js";
import { materialsView } from "../src/views/materials.js";
import { overviewView } from "../src/views/overview.js";
import { plannerView } from "../src/views/planner.js";
import { recommendView } from "../src/views/recommend.js";
import { scenariosView } from "../src/views/scenarios.js";

const attack = '"><img src=x onerror=alert(1)>';
const profile = { commodity: attack, category: "Fresh fruit", form: "Other", moisturePercent: null, fatPercent: null, ph: null, respirationRate: null, shelfLifeDays: "10", temperatureC: "12", relativeHumidity: "85", transport: "Standard", storage: "Refrigerated", priorities: [] };
const material = normalizeMaterial({ id: "user-1", name: attack, composition: attack, grade: attack, format: attack, caveats: attack, provenanceNote: attack, materialType: "Laminate", scope: [] });
const source = normalizeSource({ id: "src-1", materialId: "user-1", title: attack, sourceType: "Other", url: "https://example.com/?q=%22", reference: attack, publisher: attack, accessedOn: "2026-01-01", grade: attack, notes: attack, covers: [] });
const scenario = createScenario({ name: attack, profile, comparison: { materialIds: ["user-1", "ldpe-film"], origin: "user" }, plan: { materialId: "user-1", entries: { "user-1": { otr: { status: "complete", note: attack, title: attack } } } } });

function context(parts, { filled = true, ...extra } = {}) {
  const catalog = buildCatalog(filled ? [material] : []);
  const scenarios = filled ? [scenario] : [];
  const work = { key: filled ? scenario.id : "materials", name: attack, profile: filled ? profile : null, recommendation: filled ? recommend(profile) : null, compareIds: filled ? ["user-1", "ldpe-film", "user-gone"] : [], dirty: false, scenario: filled ? scenario : null, catalog };
  return {
    route: { parts }, scenarios, catalog, userMaterials: filled ? [material] : [], sources: filled ? [source] : [], draft: filled ? { profile, editingId: null } : null,
    draftWork: filled ? { ...work, key: "draft", scenario: null } : null, work, planMaterial: filled ? material : null, libraryPicks: [],
    form: { values: filled ? profile : {}, errors: filled ? { commodity: attack } : {}, editingId: filled ? scenario.id : null },
    materialForm: { values: material, errors: { name: attack } }, sourceForm: { values: source, errors: { title: attack } },
    filters: { materials: { query: filled ? attack : "" }, scenarios: { query: filled ? "img" : "" }, evidence: {}, planner: { status: "" } }, ...extra,
  };
}

const cases = [
  ["overview", overviewView, [[]]], ["recommend", recommendView, [[], ["review"], ["results"]]], ["compare", compareView, [[]]],
  ["materials", materialsView, [[], ["new"], ["user-1"], ["edit", "user-1"], ["ldpe-film"], ["nope"]]], ["scenarios", scenariosView, [[], [scenario.id]]], ["planner", plannerView, [[]]],
  ["evidence", evidenceView, [[], ["source", "new", "ldpe-film"], ["source", "edit", "src-1"], ["source", "edit", "nope"]]], ["insights", insightsView, [[]]],
];

for (const [name, view, routes] of cases) {
  test(`${name} renders with and without data, escapes user text, and has unique ids`, () => {
    for (const parts of routes) {
      for (const filled of [true, false]) {
        const ctx = context(parts, { filled });
        if (name === "planner" && !filled) ctx.work = null;
        const html = view(ctx);
        assert.doesNotMatch(html, /<img/, `${name}/${parts}`);
        assert.doesNotMatch(html, /undefined|\[object Object\]|NaN/, `${name}/${parts}`);
        assert.equal(html.match(/<h1/g)?.length, 1, `${name}/${parts} has one h1`);
        const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
        assert.equal(new Set(ids).size, ids.length, `${name}/${parts} duplicate ids`);
      }
    }
  });
}
