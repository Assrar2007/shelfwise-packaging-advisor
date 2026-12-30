import { illustrativeRecord, materials } from "../data/materials.js";
import { evidenceState, missingFields } from "./evidence.js";
import { contentHash, isRecord, safeId, validDate } from "./storage.js";

export const MATERIAL_TYPES = ["Single-layer film", "Laminate", "Ventilated film", "Biopolymer film", "Rigid container", "Paper / board", "Other"];
export const SCOPES = [["produce", "Fresh produce"], ["dry", "Dry staples"], ["general", "General foods"]];
export const UNITS = {
  thickness: ["µm", "mm", "mil"],
  otr: ["cm³/(m²·day)", "cm³/(m²·day·atm)", "cm³/(m²·day·bar)", "cm³/(100 in²·day)"],
  wvtr: ["g/(m²·day)", "g/(100 in²·day)"],
};
const PROPERTY_LABELS = { thickness: "Thickness", otr: "OTR", wvtr: "WVTR" };
const text = (value, limit = 500) => (typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, limit) : "");

// Accepts the flat form shape (otrMinimum, otrUnit, ...).
export function validateMaterial(input) {
  const errors = {};
  const record = {
    name: text(input.name, 120),
    composition: text(input.composition, 300),
    format: text(input.format, 120),
    grade: text(input.grade, 200) || null,
    materialType: MATERIAL_TYPES.includes(input.materialType) ? input.materialType : "",
    scope: SCOPES.map(([key]) => key).filter((key) => Array.isArray(input.scope) && input.scope.includes(key)),
    caveats: text(input.caveats, 1000),
    provenanceNote: text(input.provenanceNote, 1000),
  };
  if (!record.name) errors.name = "Enter a material name.";
  if (!record.composition) errors.composition = "Describe the structure or layers.";
  if (!record.materialType) errors.materialType = "Choose a material type.";
  let hasNumbers = false;
  for (const [key, label] of Object.entries(PROPERTY_LABELS)) {
    const rawValues = [text(input[`${key}Minimum`]), text(input[`${key}Maximum`])];
    const [minimum, maximum] = rawValues.map((value) => (value === "" ? null : Number(value)));
    const unit = text(input[`${key}Unit`], 40);
    const conditions = text(input[`${key}Conditions`]);
    const supplied = minimum !== null || maximum !== null;
    if ([minimum, maximum].some((value) => value !== null && (!Number.isFinite(value) || value < 0 || value > 1e9))) errors[`${key}Minimum`] = `${label} must be a number of zero or more.`;
    else if (key === "thickness" && [minimum, maximum].includes(0)) errors.thicknessMinimum = "Thickness must be above zero.";
    else if (minimum !== null && maximum !== null && minimum > maximum) errors[`${key}Minimum`] = `${label} minimum cannot be above the maximum.`;
    if (supplied && !UNITS[key].includes(unit)) errors[`${key}Unit`] = `Choose the ${label} unit.`;
    if (supplied && key !== "thickness" && !conditions) errors[`${key}Conditions`] = `Record the ${label} test temperature, humidity, and method.`;
    if (!supplied && conditions) errors[`${key}Minimum`] = `Enter a ${label} value, or clear its test conditions.`;
    hasNumbers ||= supplied;
    record[key] = { minimum, maximum, unit: supplied ? unit : null, conditions: supplied ? conditions || null : null, source: null };
  }
  if (hasNumbers && !record.provenanceNote) errors.provenanceNote = "Say where the numeric values came from.";
  return { valid: Object.keys(errors).length === 0, errors, record };
}

export function materialToForm(material) {
  const form = { ...material, format: material.format === "Format not supplied" ? "" : material.format, caveats: material.caveats ?? "", provenanceNote: material.provenanceNote ?? "" };
  for (const key of Object.keys(PROPERTY_LABELS)) {
    form[`${key}Minimum`] = material[key]?.minimum ?? "";
    form[`${key}Maximum`] = material[key]?.maximum ?? "";
    form[`${key}Unit`] = material[key]?.unit ?? "";
    form[`${key}Conditions`] = material[key]?.conditions ?? "";
  }
  return form;
}

// Rebuilds from known fields only, so stored data cannot claim a verified or sourced status.
export function normalizeMaterial(raw) {
  if (!isRecord(raw)) throw new Error("Material record is not an object.");
  const { valid, errors, record } = validateMaterial(materialToForm(raw));
  if (!valid) throw new Error(`Material record is incomplete: ${Object.values(errors)[0]}`);
  for (const key of Object.keys(PROPERTY_LABELS)) if (record[key].unit) record[key].source = record.provenanceNote;
  return {
    ...illustrativeRecord,
    ...record,
    id: safeId(raw.id, /^user-[\w-]+$/) ?? `user-${contentHash(raw)}`,
    format: record.format || "Format not supplied",
    origin: "user",
    evidenceStatus: "user-entered",
    source: record.provenanceNote ? `User-entered note: ${record.provenanceNote}` : "User-entered; no source supplied",
    confidence: "Unverified — entered on this device",
    demoTraits: null,
    tradeoffs: record.caveats ? [record.caveats] : ["No trade-offs recorded for this user-entered material."],
    createdAt: validDate(raw.createdAt),
    updatedAt: validDate(raw.updatedAt),
  };
}

export function buildCatalog(userMaterials = []) {
  return [...materials, ...userMaterials];
}

export function filterCatalog(catalog, filters = {}) {
  const query = (filters.query ?? "").trim().toLowerCase();
  const found = catalog.filter((material) => {
    if (query && ![material.name, material.composition, material.format, material.materialType, material.grade].some((value) => value?.toLowerCase().includes(query))) return false;
    if (filters.type && material.materialType !== filters.type) return false;
    if (filters.scope && !material.scope.includes(filters.scope)) return false;
    return !filters.status || evidenceState(material) === filters.status;
  });
  const byName = (a, b) => a.name.localeCompare(b.name);
  const sorters = {
    name: byName,
    type: (a, b) => a.materialType.localeCompare(b.materialType) || byName(a, b),
    gaps: (a, b) => missingFields(a).length - missingFields(b).length || byName(a, b),
  };
  return found.sort(sorters[filters.sort] ?? byName);
}

// User records can be edited or deleted after a scenario is saved. The scenario keeps the version it was
// saved with, so its comparison, plan, and report stay accurate; the difference is flagged, not hidden.
export function scenarioCatalog(catalog, scenario) {
  const snapshots = scenario?.materialSnapshots ?? [];
  if (!snapshots.length) return catalog;
  const saved = new Map(snapshots.map((material) => [material.id, material]));
  const merged = catalog.map((live) => {
    const snapshot = saved.get(live.id);
    if (!snapshot) return live;
    saved.delete(live.id);
    return snapshot.updatedAt === live.updatedAt ? live : { ...snapshot, snapshotState: "edited" };
  });
  return [...merged, ...[...saved.values()].map((snapshot) => ({ ...snapshot, snapshotState: "removed" }))];
}

export function snapshotMaterials(ids, catalog) {
  return catalog
    .filter((material) => material.origin === "user" && ids.includes(material.id))
    .map(({ snapshotState, ...material }) => material);
}
