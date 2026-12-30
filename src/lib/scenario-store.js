import { normalizeMaterial } from "./catalog.js";
import { localDay } from "./evidence.js";
import { validateProfile } from "./profile.js";
import { contentHash, createId, isRecord, safeId, validDate } from "./storage.js";
import { normalizePlan } from "./validation-plan.js";

export const MAX_COMPARED = 4;
export const MIN_COMPARED = 2;
const PRIORITIES = ["barrier", "performance", "cost", "recyclability", "local"];
const PROFILE_FIELDS = ["commodity", "category", "form", "moisturePercent", "fatPercent", "ph", "respirationRate", "shelfLifeDays", "temperatureC", "relativeHumidity", "transport", "storage"];

export function normalizeProfile(raw) {
  if (!isRecord(raw)) throw new Error("The product profile is missing.");
  const profile = {};
  for (const field of PROFILE_FIELDS) {
    const value = raw[field];
    const cleaned = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
    profile[field] = cleaned === "" ? null : cleaned;
  }
  profile.priorities = Array.isArray(raw.priorities) ? PRIORITIES.filter((item) => raw.priorities.includes(item)) : [];
  const { valid, errors } = validateProfile(profile);
  if (!valid) {
    const [field, message] = Object.entries(errors)[0];
    throw new Error(`The product profile is incomplete (${field}: ${message})`);
  }
  return profile;
}

export function cleanIds(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id) => safeId(id, /^[a-z0-9][\w-]*$/i)))].slice(0, MAX_COMPARED);
}

export function normalizeScenario(raw) {
  if (!isRecord(raw)) throw new Error("The saved scenario is not a record.");
  const profile = normalizeProfile(raw.profile);
  const savedAt = validDate(raw.savedAt);
  const ids = cleanIds(raw.comparison?.materialIds);
  const snapshots = [];
  for (const entry of Array.isArray(raw.materialSnapshots) ? raw.materialSnapshots : []) {
    try { snapshots.push(normalizeMaterial(entry)); } catch { /* An unreadable snapshot shows as an unavailable material. */ }
  }
  return {
    id: safeId(raw.id, /^(s|legacy)-[\w-]+$/) ?? `legacy-${contentHash(raw)}`,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 120) : profile.commodity,
    profile,
    savedAt,
    updatedAt: validDate(raw.updatedAt) ?? savedAt,
    // origin "default" = the app's preselected top three; only "user" choices count as selection history.
    comparison: ids.length ? { materialIds: ids, origin: raw.comparison.origin === "default" ? "default" : "user", savedAt: validDate(raw.comparison.savedAt) } : null,
    plan: normalizePlan(raw.plan),
    materialSnapshots: snapshots,
  };
}

export function createScenario({ name, profile, comparison = null, plan = null, materialSnapshots = [], now = new Date() }) {
  const savedAt = now.toISOString();
  return normalizeScenario({ id: createId("s"), name, profile, savedAt, updatedAt: savedAt, comparison, plan, materialSnapshots });
}

// Plan progress is deliberately not copied: the work was done for the original scenario.
export function duplicateScenario(scenario, now = new Date()) {
  return createScenario({ ...scenario, name: `${scenario.name.slice(0, 113)} (copy)`, plan: null, now });
}

export function filterScenarios(scenarios, filters = {}) {
  const query = (filters.query ?? "").trim().toLowerCase();
  const found = scenarios.filter((scenario) => {
    const { profile } = scenario;
    if (query && ![scenario.name, profile.commodity].some((value) => value.toLowerCase().includes(query))) return false;
    if (filters.category && profile.category !== filters.category) return false;
    if (filters.storage && profile.storage !== filters.storage) return false;
    if (filters.comparison === "saved" && scenario.comparison?.origin !== "user") return false;
    if (filters.comparison === "none" && scenario.comparison?.origin === "user") return false;
    if (filters.from || filters.to) {
      if (!scenario.savedAt) return false;
      const day = localDay(new Date(scenario.savedAt));
      if ((filters.from && day < filters.from) || (filters.to && day > filters.to)) return false;
    }
    return true;
  });
  if (filters.sort === "name") return found.sort((a, b) => a.name.localeCompare(b.name));
  const newest = byNewest(found);
  return filters.sort === "oldest" ? newest.reverse() : newest;
}

export function byNewest(scenarios) {
  return [...scenarios].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
}
