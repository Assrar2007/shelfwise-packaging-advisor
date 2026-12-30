import { formatPropertyRange } from "../data/materials.js";
import { EVIDENCE_LABELS, evidenceState, sourcesFor } from "./evidence.js";
import { missingProfileData } from "./profile.js";
import { PLAN_NOTICE, PLAN_STATUSES } from "./validation-plan.js";

const PROFILE_LABELS = [
  ["commodity", "Commodity", ""], ["category", "Category", ""], ["form", "Form", ""], ["moisturePercent", "Moisture content", "% wet basis"],
  ["fatPercent", "Oil / fat content", "%"], ["ph", "pH", ""], ["respirationRate", "Respiration rate", "mg CO₂/kg·h"], ["shelfLifeDays", "Target shelf life (not a prediction)", "days"],
  ["temperatureC", "Storage temperature", "°C"], ["relativeHumidity", "Relative humidity", "% RH"], ["storage", "Storage type", ""], ["transport", "Transport handling", ""],
];
const ASSUMPTIONS = [
  "Ranking points compare prototype tendencies with profile cues. They are not probabilities or measured performance.",
  "Shelf life, spoilage, safety, and package atmosphere are not predicted.",
  "Temperature, pH, cost, recyclability, and local availability are not scored.",
];
const statusLabel = (status) => PLAN_STATUSES.find(([key]) => key === status)?.[1] ?? status;

function materialFacts(material) {
  return {
    name: material.name, composition: material.composition, materialType: material.materialType ?? null, grade: material.grade ?? null,
    evidenceStatus: material.evidenceStatus, evidenceState: evidenceState(material), source: material.source, sourceUrl: material.sourceUrl, sourceDate: material.sourceDate, reviewedAt: material.reviewedAt,
    thickness: material.thickness, otr: material.otr, wvtr: material.wvtr, sealability: material.sealability, mechanical: material.mechanical,
    cost: material.cost, foodContact: material.foodContact, sustainability: material.sustainability,
  };
}

// extras: { scenario, comparison, plan, planMaterial, sources, wouldChange }
export function buildReport(profile, recommendation, mapInfo = null, comparedIds = [], extras = {}) {
  const sources = extras.sources ?? [];
  const rankedOptions = recommendation.results.map(({ material, score, reasons, tradeoffs }, index) => ({
    rank: index + 1, ...materialFacts(material), relativeHeuristicScore: score, reasons, tradeoffs, citations: sourcesFor(sources, material.id),
  }));
  const comparison = extras.comparison
    ? extras.comparison.map((entry) => (entry.material
      ? { rank: entry.rank, ...materialFacts(entry.material), relativeHeuristicScore: entry.score, reasons: entry.reasons, tradeoffs: entry.tradeoffs, caveats: entry.caveats, evidenceGaps: entry.gaps, citations: entry.citations }
      : { rank: null, name: "Unavailable material", unavailable: true, caveats: entry.caveats }))
    : rankedOptions.filter((option) => comparedIds.includes(recommendation.results[option.rank - 1].material.id));
  return {
    reportType: "Illustrative decision-support report",
    schemaVersion: 2,
    generatedAt: new Date().toISOString(),
    evidenceNotice: "Prototype only. Material entries are illustrative and unverified, or entered by the user. This report is not a certification, food-safety assessment, or shelf-life guarantee.",
    scenario: extras.scenario ? { id: extras.scenario.id, name: extras.scenario.name, savedAt: extras.scenario.savedAt, updatedAt: extras.scenario.updatedAt } : null,
    profile: { ...profile },
    missingMeasurements: missingProfileData(profile),
    assumptions: ASSUMPTIONS,
    warnings: recommendation.warnings,
    mapGuidance: mapInfo?.available ? mapInfo : null,
    rankedOptions,
    comparison,
    whatWouldChange: extras.wouldChange ?? null,
    validationPlan: extras.plan ? buildPlanExport(profile, extras.planMaterial, extras.plan, extras.scenario, sources) : null,
    validationRequired: true,
    validationMessage: "Packaging trials and qualified packaging / regulatory review are required before specification or commercial use.",
  };
}

export function buildPlanExport(profile, material, view, scenario = null, sources = []) {
  return {
    reportType: "Packaging validation plan",
    generatedAt: new Date().toISOString(),
    notice: PLAN_NOTICE,
    scenario: scenario ? { id: scenario.id, name: scenario.name } : null,
    profile: { ...profile },
    material: materialFacts(material),
    citations: sourcesFor(sources, material.id),
    progress: { total: view.total, complete: view.complete, inProgress: view.inProgress, notStarted: view.notStarted, basis: "user-entered" },
    items: view.items.map(({ id, group, title, detail, status, note, updatedAt, citations, conditionsChanged }) => ({ id, group, title, detail, userEnteredStatus: status, independentlyVerified: false, note, updatedAt, unreviewedCitations: citations, conditionsChanged })),
    earlierEntries: view.retired.map(({ id, title, status, note, updatedAt }) => ({ id, title, userEnteredStatus: status, note, updatedAt })),
  };
}

const escaped = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const list = (items) => (items.length ? `<ul>${items.map((item) => `<li>${escaped(item)}</li>`).join("")}</ul>` : "<p>None.</p>");
const cost = (value) => (value && (value.minimum != null || value.maximum != null) ? `${formatPropertyRange({ ...value, unit: value.currency })}${value.region ? ` · ${value.region}` : ""}` : "Not supplied");
const stateText = (state) => EVIDENCE_LABELS[state] ?? state;

const CSS = "body{font:14px/1.55 Arial,sans-serif;max-width:1000px;margin:40px auto;padding:0 24px;color:#20352b}h1,h2,h3{color:#235943}h2{margin-top:30px}.warning{padding:14px;background:#f0f3e8;border-left:4px solid #699577}table{border-collapse:collapse;width:100%;margin:14px 0}td,th{padding:9px;border:1px solid #d6ddd2;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f4f6f0}.option{break-inside:avoid;border:1px solid #d6ddd2;padding:12px;margin:12px 0}.muted{color:#55645a;font-size:12px}tr{break-inside:avoid}@media print{body{margin:18px auto;font-size:11px}}";
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escaped(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;

function profileTable(profile) {
  const rows = PROFILE_LABELS.map(([key, label, unit]) => {
    const supplied = profile[key] !== null && profile[key] !== undefined && profile[key] !== "";
    return `<tr><th>${label}</th><td>${supplied ? `${escaped(profile[key])} ${unit}` : "Not supplied"}</td></tr>`;
  });
  return `<table>${rows.join("")}<tr><th>Priorities</th><td>${escaped((profile.priorities ?? []).join(", ") || "None selected")}</td></tr></table>`;
}

function citationTable(citations = []) {
  if (!citations.length) return '<p class="muted">No source citations attached.</p>';
  return `<table><tr><th>Citation (not reviewed)</th><th>Publisher / accessed</th><th>Grade / structure</th><th>Units / test conditions</th><th>Notes</th></tr>${citations.map((item) => `<tr><td>${escaped(item.title)}<br>${escaped([item.sourceType, item.url, item.reference].filter(Boolean).join(" · "))}</td><td>${escaped(item.publisher)} · ${escaped(item.accessedOn)}</td><td>${escaped(item.grade)}</td><td>${escaped(item.units || "Not supplied")} / ${escaped(item.testConditions || "Not supplied")}</td><td>${escaped(item.notes || "—")}</td></tr>`).join("")}</table>`;
}

function factTable(option) {
  return `<table><tr><th>Exact grade</th><th>Thickness</th><th>OTR / test conditions</th><th>WVTR / test conditions</th><th>Cost</th><th>Food contact</th><th>Sustainability evidence</th></tr><tr><td>${escaped(option.grade || "Not supplied")}</td><td>${escaped(formatPropertyRange(option.thickness))}</td><td>${escaped(formatPropertyRange(option.otr))}</td><td>${escaped(formatPropertyRange(option.wvtr))}</td><td>${escaped(cost(option.cost))}</td><td>${escaped(option.foodContact.status)}</td><td>${escaped(option.sustainability.length ? JSON.stringify(option.sustainability) : "None provided")}</td></tr></table><p class="muted"><strong>Data status:</strong> ${escaped(stateText(option.evidenceState))} · <strong>Source:</strong> ${escaped(option.source)} · <strong>Source date:</strong> ${escaped(option.sourceDate || "not supplied")} · <strong>Reviewed:</strong> ${escaped(option.reviewedAt || "not reviewed")}</p>`;
}

function comparisonHtml(options) {
  if (!options.length) return "<p>No options selected for side-by-side comparison.</p>";
  return options.map((option) => `<article class="option"><h3>${escaped(option.name)} · ${option.relativeHeuristicScore == null ? "not ranked" : `${option.relativeHeuristicScore} heuristic points (not validated)`}</h3>${option.unavailable ? "" : `<p>${escaped(option.composition)}</p>${factTable(option)}<p><strong>Why it appears:</strong> ${escaped(option.reasons.join(" ") || "Not ranked.")}</p><p><strong>Trade-offs:</strong> ${escaped(option.tradeoffs.join(" "))}</p>`}${option.caveats ? `<strong>Caveats</strong>${list(option.caveats)}` : ""}${option.evidenceGaps ? `<p><strong>Evidence gaps:</strong> ${escaped(option.evidenceGaps.join(", ") || "None in the tracked fields")}</p>` : ""}${option.unavailable ? "" : citationTable(option.citations)}</article>`).join("");
}

function planHtml(plan) {
  return `<p class="warning">${escaped(plan.notice)}</p><p><strong>${escaped(plan.material.name)}</strong> · ${escaped(plan.material.composition)} · ${escaped(stateText(plan.material.evidenceState))}</p><p>User-entered progress: ${plan.progress.complete} complete, ${plan.progress.inProgress} in progress, ${plan.progress.notStarted} not started, of ${plan.progress.total}. None independently verified by Shelfwise.</p><table><tr><th>Step</th><th>What is needed</th><th>User-entered status</th><th>Notes</th></tr>${plan.items.map((item) => `<tr><td><span class="muted">${escaped(item.group)}</span><br>${escaped(item.title)}</td><td>${escaped(item.detail)}</td><td>${escaped(statusLabel(item.userEnteredStatus))}${item.conditionsChanged ? "<br><strong>Inputs changed since this was marked. Recheck.</strong>" : ""}</td><td>${escaped(item.note || "—")}</td></tr>`).join("")}</table>${plan.earlierEntries.length ? `<h3>Earlier entries no longer on the checklist</h3><ul>${plan.earlierEntries.map((item) => `<li>${escaped(item.title)} — ${escaped(statusLabel(item.userEnteredStatus))}${item.note ? `: ${escaped(item.note)}` : ""}</li>`).join("")}</ul>` : ""}`;
}

export function serializePlan(plan, format = "json") {
  if (format === "json") return JSON.stringify(plan, null, 2);
  if (format !== "html") throw new Error(`Unsupported report format: ${format}`);
  return page("Shelfwise validation plan", `<h1>Validation plan</h1><p>${plan.scenario ? `Scenario: ${escaped(plan.scenario.name)} · ` : ""}Generated ${escaped(plan.generatedAt)}</p>${planHtml(plan)}<h2>Source citations for this material</h2>${citationTable(plan.citations)}<h2>Product profile</h2>${profileTable(plan.profile)}`);
}

export function serializeReport(report, format = "json") {
  if (format === "json") return JSON.stringify(report, null, 2);
  if (format !== "html") throw new Error(`Unsupported report format: ${format}`);
  const change = report.whatWouldChange;
  return page("Shelfwise recommendation report", `<h1>Shelfwise recommendation report</h1><p>${report.scenario ? `Scenario: ${escaped(report.scenario.name)} · Saved ${escaped(report.scenario.savedAt || "date not recorded")} · ` : "Unsaved recommendation · "}Generated ${escaped(report.generatedAt)}</p><p class="warning">${escaped(report.evidenceNotice)}</p>
<h2>Product profile</h2>${profileTable(report.profile)}<p><strong>Missing measurements:</strong> ${escaped(report.missingMeasurements.join(", ") || "None of the optional fields")}</p>
<h2>Assumptions</h2>${list(report.assumptions)}
<h2>Illustrative ranked options</h2>${report.rankedOptions.map((option) => `<article class="option"><h3>${option.rank}. ${escaped(option.name)} · ${option.relativeHeuristicScore} heuristic points (not validated)</h3><p>${escaped(option.composition)}</p><p><strong>Why it appears:</strong> ${escaped(option.reasons.join(" "))}</p><p><strong>Trade-offs:</strong> ${escaped(option.tradeoffs.join(" "))}</p>${factTable(option)}</article>`).join("")}
<h2>Selected side-by-side comparison</h2>${comparisonHtml(report.comparison)}
${change ? `<h2>What would change this comparison</h2>${list([...change.product.map((item) => `${item.label}: ${item.message}`), ...change.material.map((item) => `${item.label} is missing for ${item.missingFor.join(", ")}.`)])}<p class="muted">${escaped(change.notice)}</p>` : ""}
${report.mapGuidance ? `<h2>Provisional produce / MAP notes</h2><p>${escaped(report.mapGuidance.message)}</p><p>Factors to validate: ${escaped((report.mapGuidance.factors || []).join(", "))}</p>` : ""}
${report.validationPlan ? `<h2>Validation checklist</h2>${planHtml(report.validationPlan)}` : ""}
<h2>Warnings &amp; validation</h2>${list([...report.warnings, report.validationMessage])}`);
}

export function downloadText(content, filename, type) {
  if (typeof document === "undefined" || typeof URL === "undefined") throw new Error("Report download is available in a browser.");
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadReport(report, format = "json", basename = "shelfwise-report") {
  const content = report.reportType === "Packaging validation plan" ? serializePlan(report, format) : serializeReport(report, format);
  downloadText(content, `${basename}-${new Date().toISOString().slice(0, 10)}.${format}`, format === "html" ? "text/html" : "application/json");
}
