import { missingFields } from "./evidence.js";
import { scenarioCatalog } from "./catalog.js";
import { missingProfileData } from "./profile.js";
import { planStarted, planView } from "./validation-plan.js";

export function tally(labels) {
  const counts = new Map();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

const pad = (number) => String(number).padStart(2, "0");

// Buckets by day, month, or year depending on span; empty periods stay in as zero.
export function timeline(timestamps) {
  const dates = timestamps.filter(Boolean).map((value) => new Date(value)).sort((a, b) => a - b);
  if (dates.length < 2) return null;
  const first = dates[0];
  const last = dates.at(-1);
  const months = (last.getFullYear() - first.getFullYear()) * 12 + last.getMonth() - first.getMonth();
  const unit = last - first <= 31 * 864e5 ? "day" : months <= 24 ? "month" : "year";
  const key = {
    day: (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    month: (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`,
    year: (d) => `${d.getFullYear()}`,
  }[unit];
  const cursor = new Date(first.getFullYear(), unit === "year" ? 0 : first.getMonth(), unit === "day" ? first.getDate() : 1);
  const counts = new Map();
  while (cursor <= last) {
    counts.set(key(cursor), 0);
    if (unit === "day") cursor.setDate(cursor.getDate() + 1);
    else if (unit === "month") cursor.setMonth(cursor.getMonth() + 1);
    else cursor.setFullYear(cursor.getFullYear() + 1);
  }
  for (const date of dates) counts.set(key(date), (counts.get(key(date)) ?? 0) + 1);
  return { unit, points: [...counts].map(([label, count]) => ({ label, count })) };
}

// Every value comes from saved scenarios. null means "not enough saved data".
export function computeInsights(scenarios, catalog, sources = []) {
  const orNull = (list) => (list.length ? list : null);
  const compared = [];
  const planned = [];
  const materialGaps = [];
  const steps = [];
  let plansStarted = 0;
  for (const scenario of scenarios) {
    const records = scenarioCatalog(catalog, scenario);
    const find = (id) => records.find((material) => material.id === id);
    if (scenario.comparison?.origin === "user") {
      const chosen = scenario.comparison.materialIds.map(find).filter(Boolean);
      compared.push(...chosen.map((material) => material.name));
      const labels = new Set(chosen.flatMap((material) => missingFields(material).map((field) => field.label)));
      materialGaps.push(...labels);
    }
    const material = scenario.plan?.materialId ? find(scenario.plan.materialId) : null;
    if (material) planned.push(material.name);
    if (material && planStarted(scenario.plan)) {
      plansStarted += 1;
      steps.push(...planView(scenario.profile, material, scenario.plan, sources).items.filter((item) => item.status !== "complete").map((item) => item.title.replace(/^(Obtain|Confirm) /, "Obtain or confirm ")));
    }
  }
  const undated = scenarios.filter((scenario) => !scenario.savedAt).length;
  return {
    total: scenarios.length,
    products: new Set(scenarios.map((scenario) => scenario.profile.commodity.toLowerCase())).size,
    categories: orNull(tally(scenarios.map((scenario) => scenario.profile.category))),
    storage: orNull(tally(scenarios.map((scenario) => scenario.profile.storage))),
    compared: orNull(tally(compared)),
    planned: orNull(tally(planned)),
    profileGaps: orNull(tally(scenarios.flatMap((scenario) => missingProfileData(scenario.profile)))),
    materialGaps: orNull(tally(materialGaps)),
    incompleteSteps: orNull(tally(steps)),
    plansStarted,
    timeline: timeline(scenarios.map((scenario) => scenario.savedAt)),
    undated,
  };
}
