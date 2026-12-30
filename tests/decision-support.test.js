import test from "node:test";
import assert from "node:assert/strict";
import { formatPropertyRange, materials } from "../src/data/materials.js";
import {
  celsiusToFahrenheit,
  micrometersToMillimeters,
  missingProfileData,
  validateProfile,
} from "../src/lib/profile.js";
import { recommend } from "../src/lib/recommendation.js";
import { compareScenarios, mapGuidance } from "../src/lib/scenarios.js";
import { buildReport, serializeReport } from "../src/lib/report.js";

function profile(overrides = {}) {
  return {
    commodity: "Test product",
    category: "Dry staples",
    form: "Dried",
    moisturePercent: null,
    fatPercent: null,
    ph: null,
    respirationRate: null,
    shelfLifeDays: "20",
    temperatureC: "20",
    relativeHumidity: "60",
    transport: "Standard",
    storage: "Ambient",
    priorities: [],
    ...overrides,
  };
}

test("profile validation catches missing required data and out-of-range optional measurements", () => {
  const missing = validateProfile(profile({ commodity: "", temperatureC: "" }));
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.commodity);
  assert.ok(missing.errors.temperatureC);

  const invalid = validateProfile(profile({ moisturePercent: "101", ph: "-0.1", fatPercent: "not a number" }));
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.moisturePercent);
  assert.ok(invalid.errors.ph);
  assert.ok(invalid.errors.fatPercent);
});

test("invalid or incomplete profiles cannot produce a ranked shortlist", () => {
  const result = recommend(profile({ relativeHumidity: "101" }));
  assert.deepEqual(result.results, []);
  assert.ok(result.errors.relativeHumidity);
  assert.ok(result.warnings.some((warning) => /correct required inputs/.test(warning)));
});

test("optional measurements can remain empty, but a measured produce respiration rate must be positive", () => {
  assert.equal(validateProfile(profile()).valid, true);
  const fresh = profile({ category: "Fresh fruit", respirationRate: "0" });
  assert.equal(validateProfile(fresh).valid, false);
  assert.match(validateProfile(fresh).errors.respirationRate, /above zero/);
  assert.ok(missingProfileData(profile({ category: "Fresh fruit" })).includes("measured respiration rate"));
});

test("unit conversions are explicit and preserve missing values", () => {
  assert.equal(celsiusToFahrenheit(0), 32);
  assert.equal(celsiusToFahrenheit(-40), -40);
  assert.equal(celsiusToFahrenheit(""), null);
  assert.equal(micrometersToMillimeters(750), 0.75);
  assert.equal(micrometersToMillimeters(null), null);
});

test("application-scope constraints exclude dry-only structures from fresh-produce shortlists", () => {
  const produceResult = recommend(profile({ category: "Fresh fruit" }));
  const produceIds = produceResult.results.map((entry) => entry.material.id);
  assert.ok(produceIds.includes("breathable-produce"));
  assert.ok(!produceIds.includes("foil-laminate"));
  assert.ok(produceResult.warnings.some((warning) => /coarse demo application scope/.test(warning)));
  const dryIds = recommend(profile({ category: "Dry staples" })).results.map((entry) => entry.material.id);
  assert.ok(dryIds.includes("foil-laminate"));
  assert.ok(!dryIds.includes("breathable-produce"));
});

test("rankings and explanations are deterministic for the same complete profile", () => {
  const input = profile({ fatPercent: "18", transport: "Rough", priorities: ["barrier", "performance"] });
  const first = recommend(input);
  const second = recommend(input);
  assert.deepEqual(
    first.results.map(({ material, score, reasons }) => [material.id, score, reasons]),
    second.results.map(({ material, score, reasons }) => [material.id, score, reasons]),
  );
  assert.ok(first.results.length >= 3);
  assert.ok(first.results.every((entry) => Array.isArray(entry.reasons) && Array.isArray(entry.tradeoffs)));
  assert.ok(first.results.every((entry) => entry.reasons.length > 0));
});

test("unknown preferences do not affect ranking and produce a clear data-gap warning", () => {
  const input = profile({ priorities: [] });
  const baseline = recommend(input).results.map((entry) => [entry.material.id, entry.score]);
  const preference = recommend({ ...input, priorities: ["cost", "recyclability", "local"] });
  assert.deepEqual(preference.results.map((entry) => [entry.material.id, entry.score]), baseline);
  assert.ok(preference.warnings.some((warning) => /cannot be ranked because verified data is absent/.test(warning)));
});

test("catalog technical values and source evidence remain explicitly unverified", () => {
  assert.ok(materials.length >= 3);
  for (const material of materials) {
    assert.equal(material.evidenceStatus, "illustrative");
    assert.equal(material.sourceUrl, null);
    assert.equal(material.reviewedAt, null);
    assert.equal(material.thickness.minimum, null);
    assert.equal(material.thickness.maximum, null);
    assert.equal(material.otr.minimum, null);
    assert.equal(material.otr.maximum, null);
    assert.equal(material.otr.conditions, null);
    assert.equal(material.wvtr.minimum, null);
    assert.equal(material.wvtr.maximum, null);
    assert.equal(material.wvtr.conditions, null);
    assert.equal(material.cost.minimum, null);
    assert.equal(material.foodContact.status, "Not verified");
    assert.deepEqual(material.sustainability, []);
  }
  assert.ok(recommend(profile()).warnings.some((warning) => /illustrative and unverified/.test(warning)));
  assert.equal(formatPropertyRange(materials[0].otr), "Not supplied");
  assert.equal(formatPropertyRange({ minimum: 1, maximum: 2, unit: "test unit", conditions: "recorded conditions" }), "1–2 test unit · recorded conditions");
});

test("MAP guidance is conditional on fresh produce and never supplies a gas setpoint", () => {
  const recommendation = recommend(profile({ category: "Fresh fruit", respirationRate: "24" }));
  const produceGuidance = mapGuidance(profile({ category: "Fresh fruit", respirationRate: "24" }), recommendation);
  assert.equal(produceGuidance.available, true);
  assert.equal(produceGuidance.provisional, true);
  assert.equal(produceGuidance.hasMeasuredRespiration, true);
  assert.match(produceGuidance.message, /No gas setpoint or film specification/);
  assert.equal(mapGuidance(profile(), recommend(profile())).available, false);
  const missingRate = mapGuidance(profile({ category: "Fresh fruit", respirationRate: null }), recommendation);
  assert.equal(missingRate.hasMeasuredRespiration, false);
  assert.match(missingRate.message, /respiration rate is missing/);
});

test("scenario comparison is not a shelf-life prediction and exposes unsupported factors", () => {
  const result = compareScenarios(profile());
  assert.equal(result.validatedPrediction, false);
  assert.equal(result.scenarios.length, 3);
  assert.match(result.notice, /not shelf-life predictions/);
  assert.ok(result.unchangedFactors.some((factor) => /Temperature is not scored/.test(factor)));
  assert.ok(result.scenarios.every((scenario) => !("predictedDays" in scenario)));
});

test("JSON and print-ready exports retain comparison, sources, gaps, and validation requirements", () => {
  const input = profile({ commodity: "<sample grain>" });
  const ranked = recommend(input);
  const ids = ranked.results.slice(0, 3).map((entry) => entry.material.id);
  const report = buildReport(input, ranked, null, ids);
  assert.equal(report.validationRequired, true);
  assert.equal(report.comparison.length, 3);
  assert.equal(report.rankedOptions[0].otr.minimum, null);
  assert.equal(report.rankedOptions[0].source, "No verified technical source supplied");
  const json = JSON.parse(serializeReport(report, "json"));
  assert.equal(json.comparison.length, 3);
  assert.match(json.evidenceNotice, /illustrative and unverified/);
  assert.match(json.validationMessage, /Packaging trials/);
  const html = serializeReport(report, "html");
  assert.match(html, /Selected side-by-side comparison/);
  assert.match(html, /Thickness/);
  assert.match(html, /not supplied/);
  assert.match(html, /&lt;sample grain&gt;/);
  assert.doesNotMatch(html, /<sample grain>/);
  assert.throws(() => serializeReport(report, "pdf"), /Unsupported report format/);
});
