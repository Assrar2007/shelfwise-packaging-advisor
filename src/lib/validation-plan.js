import { hasSupplierEvidence, sourcesFor } from "./evidence.js";
import { formatPropertyRange } from "../data/materials.js";
import { isProduceProfile, toNumberOrNull } from "./profile.js";
import { isRecord, safeId, validDate } from "./storage.js";

export const PLAN_STATUSES = [["not-started", "Not started"], ["in-progress", "In progress"], ["complete", "Complete"]];
export const PLAN_NOTICE = "Status is entered by you. Shelfwise does not check the work. Completing every item does not certify safety, compliance, shelf life, or suitability.";
const STATUS_KEYS = PLAN_STATUSES.map(([key]) => key);
const PROFILE_BUCKET = "profile";

export function generatePlanItems(profile, material, sources = []) {
  const items = [];
  const cited = sourcesFor(sources, material.id);
  const add = (id, group, title, detail, { scope = "material", covers = null } = {}) => {
    const citations = covers ? cited.filter((source) => source.covers.includes(covers)).length : 0;
    items.push({ id, group, title, detail, scope, citations });
  };
  const missing = (field) => toNumberOrNull(profile[field]) === null;
  const product = { scope: PROFILE_BUCKET };
  const conditions = `${profile.temperatureC} °C, ${profile.relativeHumidity}% RH, ${String(profile.storage).toLowerCase()} storage, ${profile.shelfLifeDays}-day target`;

  if (missing("moisturePercent")) add("measure-moisture", "Product measurements", "Measure moisture content", "Not supplied. Record the value, wet or dry basis, and test method.", product);
  if (missing("fatPercent")) add("measure-fat", "Product measurements", "Measure oil / fat content", "Not supplied. Record the value and test method.", product);
  if (missing("ph")) add("measure-ph", "Product measurements", "Measure pH", "Not supplied. Needed to discuss chemical resistance with a supplier.", product);
  if (isProduceProfile(profile)) {
    if (missing("respirationRate")) add("measure-respiration", "Product measurements", "Measure respiration rate", `Not supplied. Measure at the intended ${profile.temperatureC} °C and record cultivar, maturity, and method.`, product);
    else add("respiration-method", "Product measurements", "Document how respiration was measured", `${profile.respirationRate} mg CO₂/kg·h was entered without a test temperature or method. Record both.`, product);
  }

  add("exact-grade", "Material specification", "Confirm the exact grade and structure", material.grade ? `Recorded as “${material.grade}”. Confirm it with the supplier, including every layer, adhesive, and coating.` : `Only “${material.composition}” is recorded. Get the grade, every layer, adhesive, and coating.`);
  for (const [key, label] of [["otr", "OTR"], ["wvtr", "WVTR"]]) {
    const value = formatPropertyRange(material[key]);
    add(key, "Material specification", `${value === "Not supplied" ? "Obtain" : "Confirm"} ${label} with units and test conditions`, value === "Not supplied" ? "Not supplied. Get the value, unit, temperature, humidity, and test method for the finished structure." : `Unverified entry: ${value}. Check it against a dated document for the finished structure.`, { covers: key });
  }
  const thickness = formatPropertyRange(material.thickness);
  add("thickness", "Material specification", `${thickness === "Not supplied" ? "Obtain" : "Confirm"} thickness and tolerance`, thickness === "Not supplied" ? "Not supplied. Get total and per-layer thickness with tolerance." : `Unverified entry: ${thickness}. Confirm total and per-layer thickness.`, { covers: "thickness" });
  add("supplier-source", "Material specification", "Verify the supplier and source documents", hasSupplierEvidence(sources, material.id) ? "A supplier document is cited but has not been reviewed. Check that it is current and matches the exact grade." : "No supplier document is cited. Request a dated technical data sheet for the exact grade.");

  add("sealability", "Testing", "Test sealability", "No verified seal data. Test the sealing window, seal strength, and leaks on the intended equipment.", { covers: "sealability" });
  add("mechanical", "Testing", "Carry out mechanical testing", `No verified mechanical data. Agree tests such as tensile, puncture, and drop for ${String(profile.transport).toLowerCase()} handling.`, { covers: "mechanical" });
  add("storage-trial", "Trials", "Run a storage trial", `Trial the packed product under representative conditions: ${conditions}. Set the acceptance criteria with a qualified expert first.`);
  add("transport-trial", "Trials", "Run a transport trial", `Trial filled packs on a representative route. Handling was described as “${profile.transport}”.`);
  if (isProduceProfile(profile)) add("package-atmosphere", "Trials", "Measure the in-pack atmosphere over time", "Record product mass, film area, temperature history, and gas readings. Shelfwise gives no gas setpoint.");

  add("food-contact", "Review", "Complete a food-contact review", "Not verified. Ask a qualified reviewer to assess the finished structure for this food and its conditions of use.", { covers: "foodContact" });
  if (profile.priorities?.some((item) => item === "cost" || item === "local")) add("cost-supply", "Review", "Get dated cost and local supply evidence", "You marked cost or local availability as a priority. No sourced data is available to score it.", { covers: "cost" });
  if (profile.priorities?.includes("recyclability")) add("end-of-life", "Review", "Get end-of-life evidence for your region", "You marked recyclability as a priority. Check the exact structure against local collection and recovery.", { covers: "sustainability" });
  add("expert-review", "Review", "Get packaging and food-safety sign-off", "Ask qualified packaging, food-safety, and regulatory reviewers to assess the complete evidence before real-world use.");
  return items;
}

export function normalizePlan(raw) {
  if (!isRecord(raw)) return null;
  const entries = {};
  for (const [bucket, group] of Object.entries(isRecord(raw.entries) ? raw.entries : {})) {
    if (!safeId(bucket, /^[a-z0-9][\w-]*$/i) || !isRecord(group)) continue;
    entries[bucket] = {};
    for (const [itemId, entry] of Object.entries(group)) {
      if (!safeId(itemId, /^[a-z][a-z-]*$/) || !isRecord(entry)) continue;
      entries[bucket][itemId] = {
        status: STATUS_KEYS.includes(entry.status) ? entry.status : "not-started",
        note: typeof entry.note === "string" ? entry.note.slice(0, 2000) : "",
        title: typeof entry.title === "string" ? entry.title.slice(0, 200) : itemId,
        basis: typeof entry.basis === "string" ? entry.basis.slice(0, 1000) : "",
        updatedAt: validDate(entry.updatedAt),
      };
    }
  }
  return { materialId: safeId(raw.materialId, /^[a-z0-9][\w-]*$/i), updatedAt: validDate(raw.updatedAt), entries };
}

const bucketFor = (item, materialId) => (item.scope === PROFILE_BUCKET ? PROFILE_BUCKET : materialId);

// Progress is stored per material: work done on one structure never counts toward another.
export function updatePlanItem(plan, materialId, item, change, now = new Date()) {
  const next = normalizePlan(plan) ?? { materialId, updatedAt: null, entries: {} };
  const bucket = bucketFor(item, materialId);
  const previous = next.entries[bucket]?.[item.id] ?? { status: "not-started", note: "" };
  const updatedAt = now.toISOString();
  // Only a new status re-confirms the item against current conditions; editing a note does not.
  const basis = change.status || !previous.basis ? item.detail : previous.basis;
  next.entries[bucket] = { ...next.entries[bucket], [item.id]: { ...previous, ...change, title: item.title, basis, updatedAt } };
  next.materialId = materialId;
  next.updatedAt = updatedAt;
  return normalizePlan(next);
}

export function selectPlanMaterial(plan, materialId, now = new Date()) {
  return { ...(normalizePlan(plan) ?? { entries: {} }), materialId, updatedAt: now.toISOString() };
}

export function planView(profile, material, plan, sources = []) {
  const items = generatePlanItems(profile, material, sources).map((item) => {
    const entry = plan?.entries?.[bucketFor(item, material.id)]?.[item.id];
    const status = entry?.status ?? "not-started";
    return { ...item, status, note: entry?.note ?? "", updatedAt: entry?.updatedAt ?? null, conditionsChanged: status !== "not-started" && Boolean(entry.basis) && entry.basis !== item.detail };
  });
  const active = new Set(items.map((item) => `${bucketFor(item, material.id)}/${item.id}`));
  const retired = [PROFILE_BUCKET, material.id].flatMap((bucket) => Object.entries(plan?.entries?.[bucket] ?? {})
    .filter(([id, entry]) => !active.has(`${bucket}/${id}`) && (entry.note || entry.status !== "not-started"))
    .map(([id, entry]) => ({ id, ...entry })));
  const count = (status) => items.filter((item) => item.status === status).length;
  return { items, retired, total: items.length, complete: count("complete"), inProgress: count("in-progress"), notStarted: count("not-started") };
}

export function planStarted(plan) {
  return Object.values(plan?.entries ?? {}).some((group) => Object.values(group).some((entry) => entry.status !== "not-started" || entry.note));
}
