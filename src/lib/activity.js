import { byNewest } from "./scenario-store.js";
import { planStarted } from "./validation-plan.js";

// Activity is derived from timestamps on real saved records; nothing is logged or invented.
export function recentActivity(scenarios, userMaterials, sources, catalog, limit = 6) {
  const events = [];
  const add = (at, text, subject, href) => { if (at) events.push({ at, text, subject, href }); };
  for (const scenario of scenarios) {
    const { id, name, savedAt, updatedAt, comparison, plan } = scenario;
    add(savedAt, "Scenario saved", name, `#scenarios/${id}`);
    if (comparison?.origin === "user" && comparison.savedAt !== savedAt) add(comparison.savedAt, "Comparison saved", name, `#compare/${id}`);
    if (plan?.updatedAt) add(plan.updatedAt, "Validation plan updated", name, `#planner/${id}`);
    if (updatedAt && ![savedAt, comparison?.savedAt, plan?.updatedAt].includes(updatedAt)) add(updatedAt, "Scenario edited", name, `#scenarios/${id}`);
  }
  for (const material of userMaterials) add(material.updatedAt ?? material.createdAt, material.updatedAt !== material.createdAt ? "Material edited" : "Material added", material.name, `#materials/${material.id}`);
  for (const source of sources) add(source.updatedAt ?? source.createdAt, "Source cited", `${source.title} → ${catalog.find((item) => item.id === source.materialId)?.name ?? "removed material"}`, "#evidence");
  return events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export function nextStep(scenario) {
  if (scenario.comparison?.origin !== "user") return { label: "Compare materials", href: `#compare/${scenario.id}` };
  if (!planStarted(scenario.plan)) return { label: "Start validation plan", href: `#planner/${scenario.id}` };
  return { label: "Continue validation", href: `#planner/${scenario.id}` };
}

export const continueList = (scenarios, limit = 3) => byNewest(scenarios).slice(0, limit).map((scenario) => ({ scenario, next: nextStep(scenario) }));
