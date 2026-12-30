import { formatPropertyRange } from "../data/materials.js";
import { contentHash, isRecord, safeId, validDate } from "./storage.js";

const hasRange = (property) => Boolean(property) && (property.minimum != null || property.maximum != null || property.value != null);
const hasStatus = (item) => Boolean(item?.source) && item.status !== "Not verified";

// One definition of "what a complete material record needs", shared by every page.
export const EVIDENCE_FIELDS = [
  { key: "grade", label: "Exact grade", has: (m) => Boolean(m.grade), show: (m) => m.grade },
  { key: "thickness", label: "Thickness", has: (m) => hasRange(m.thickness), show: (m) => formatPropertyRange(m.thickness) },
  { key: "otr", label: "OTR", has: (m) => hasRange(m.otr) && Boolean(m.otr.unit), show: (m) => formatPropertyRange({ ...m.otr, conditions: null }) },
  { key: "otrConditions", label: "OTR test conditions", has: (m) => Boolean(m.otr?.conditions), show: (m) => m.otr.conditions },
  { key: "wvtr", label: "WVTR", has: (m) => hasRange(m.wvtr) && Boolean(m.wvtr.unit), show: (m) => formatPropertyRange({ ...m.wvtr, conditions: null }) },
  { key: "wvtrConditions", label: "WVTR test conditions", has: (m) => Boolean(m.wvtr?.conditions), show: (m) => m.wvtr.conditions },
  { key: "sealability", label: "Sealability", has: (m) => hasStatus(m.sealability), show: (m) => m.sealability.status },
  { key: "mechanical", label: "Mechanical tests", has: (m) => hasStatus(m.mechanical), show: (m) => m.mechanical.status },
  { key: "foodContact", label: "Food-contact evidence", has: (m) => hasStatus(m.foodContact), show: (m) => m.foodContact.status },
  { key: "cost", label: "Cost", has: (m) => hasRange(m.cost) && Boolean(m.cost.currency), show: (m) => `${formatPropertyRange({ ...m.cost, unit: m.cost.currency })}${m.cost.region ? ` · ${m.cost.region}` : ""}` },
  { key: "sustainability", label: "End-of-life evidence", has: (m) => Boolean(m.sustainability?.length), show: (m) => `${m.sustainability.length} record(s)` },
];

export function missingFields(material) {
  return EVIDENCE_FIELDS.filter((field) => !field.has(material));
}

export function fieldText(material, key) {
  const field = EVIDENCE_FIELDS.find((item) => item.key === key);
  return field.has(material) ? String(field.show(material)) : "Not supplied";
}

// "Verified" needs an explicit review decision AND complete provenance. A citation alone never qualifies.
export function evidenceState(material) {
  const review = material.verification;
  const provenance = Boolean(material.source && material.sourceUrl && material.sourceDate && material.grade);
  const technical = ["otr", "wvtr"].some((key) => hasRange(material[key]) && material[key].unit && material[key].conditions);
  if (review?.state === "verified" && review.reviewer && validDate(review.reviewedAt) && review.basis && provenance && technical && material.origin !== "user") return "verified";
  return material.origin === "user" ? "user-entered" : "illustrative";
}

export const EVIDENCE_LABELS = {
  verified: "Verified record",
  "user-entered": "User-entered · unverified",
  illustrative: "Illustrative · unverified",
};

export const SOURCE_TYPES = ["Supplier document", "Public standard", "Test report", "Journal / public research", "Other"];
export const SOURCE_COVERAGE = [
  ["thickness", "Thickness"], ["otr", "OTR"], ["wvtr", "WVTR"], ["sealability", "Sealability"], ["mechanical", "Mechanical tests"],
  ["foodContact", "Food contact"], ["cost", "Cost"], ["sustainability", "End of life"],
];
const COVERAGE_KEYS = SOURCE_COVERAGE.map(([key]) => key);

export function parseHttpUrl(value) {
  try {
    const url = new URL(String(value).trim());
    return ["http:", "https:"].includes(url.protocol) && url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function realDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const text = (value, limit = 500) => (typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, limit) : "");

export function validateSource(input, { today = localDay() } = {}) {
  const source = {
    materialId: text(input.materialId, 80),
    title: text(input.title, 200),
    sourceType: SOURCE_TYPES.includes(input.sourceType) ? input.sourceType : "",
    url: text(input.url, 2000),
    reference: text(input.reference),
    publisher: text(input.publisher, 200),
    accessedOn: text(input.accessedOn, 10),
    grade: text(input.grade, 300),
    covers: Array.isArray(input.covers) ? COVERAGE_KEYS.filter((key) => input.covers.includes(key)) : [],
    units: text(input.units, 200),
    testConditions: text(input.testConditions),
    notes: text(input.notes, 2000),
  };
  const errors = {};
  const required = (key, message) => { if (!source[key]) errors[key] = message; };
  required("materialId", "Choose the material this source describes.");
  required("title", "Enter the source title.");
  required("sourceType", "Choose a source type.");
  required("publisher", "Enter the publisher or supplier.");
  required("grade", "Enter the exact grade or structure the source describes.");
  if (!source.url && !source.reference) errors.url = "Enter a URL, or a document reference below.";
  if (source.url) {
    const url = parseHttpUrl(source.url);
    if (url) source.url = url;
    else errors.url = "Enter a full web address starting with http:// or https://.";
  }
  if (!realDay(source.accessedOn)) errors.accessedOn = "Enter the date you accessed the source.";
  else if (source.accessedOn > today) errors.accessedOn = "The access date cannot be in the future.";
  if (source.covers.some((key) => ["thickness", "otr", "wvtr", "cost"].includes(key)) && !source.units) errors.units = "Record the units used for thickness, OTR, WVTR, or cost.";
  if (source.covers.some((key) => ["otr", "wvtr"].includes(key)) && !source.testConditions) errors.testConditions = "Record the test conditions for OTR or WVTR (temperature, humidity, method).";
  return { valid: Object.keys(errors).length === 0, errors, source };
}

export function normalizeSource(raw) {
  if (!isRecord(raw)) throw new Error("Source record is not an object.");
  // Stored dates were checked against "today" when entered; do not re-reject them on clock changes.
  const { valid, errors, source } = validateSource(raw, { today: "9999-12-31" });
  if (!valid) throw new Error(`Source record is incomplete: ${Object.values(errors)[0]}`);
  return {
    ...source,
    id: safeId(raw.id, /^src-[\w-]+$/) ?? `src-${contentHash(raw)}`,
    reviewState: "unreviewed",
    createdAt: validDate(raw.createdAt),
    updatedAt: validDate(raw.updatedAt),
  };
}

export function sourcesFor(sources, materialId) {
  return sources.filter((source) => source.materialId === materialId);
}

export const hasSupplierEvidence = (sources, materialId) => sourcesFor(sources, materialId).some((source) => source.sourceType === "Supplier document");
const lacksConditions = (material) => !material.otr?.conditions || !material.wvtr?.conditions;

export function filterEvidence(catalog, sources, filters = {}) {
  return catalog.filter((material) => {
    if (filters.type && material.materialType !== filters.type) return false;
    if (filters.status === "sourced" && !sourcesFor(sources, material.id).length) return false;
    if (["illustrative", "user-entered", "verified"].includes(filters.status) && evidenceState(material) !== filters.status) return false;
    if (filters.gap === "conditions" && !lacksConditions(material)) return false;
    if (filters.gap === "supplier" && hasSupplierEvidence(sources, material.id)) return false;
    return true;
  });
}

export function catalogQuality(catalog, sources) {
  return {
    total: catalog.length,
    verified: catalog.filter((m) => evidenceState(m) === "verified").length,
    illustrative: catalog.filter((m) => evidenceState(m) === "illustrative").length,
    userEntered: catalog.filter((m) => evidenceState(m) === "user-entered").length,
    sourced: catalog.filter((m) => sourcesFor(sources, m.id).length).length,
    missingConditions: catalog.filter(lacksConditions).length,
    missingSupplier: catalog.filter((m) => !hasSupplierEvidence(sources, m.id)).length,
  };
}
