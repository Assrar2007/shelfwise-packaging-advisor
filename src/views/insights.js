import { catalogQuality, EVIDENCE_FIELDS } from "../lib/evidence.js";
import { computeInsights } from "../lib/insights.js";
import { button, empty, esc, link, pageHead, plural } from "../ui/html.js";

const capital = (text) => (text === "pH" ? text : text.charAt(0).toUpperCase() + text.slice(1));

function bars(id, title, caption, data, unit, notEnough, limit = 8) {
  if (!data) return `<section class="panel"><h2>${title}</h2><p class="not-enough"><strong>Not enough saved data</strong>${notEnough}</p></section>`;
  const max = Math.max(...data.map((item) => item.count));
  return `<figure class="panel chart" aria-labelledby="${id}"><figcaption><h2 id="${id}">${title}</h2><p>${caption}</p></figcaption><ul class="bars">${data.slice(0, limit).map((item) => `<li title="${esc(capital(item.label))}: ${plural(item.count, unit)}"><span>${esc(capital(item.label))}</span><i aria-hidden="true"><b style="width:${(item.count / max) * 100}%"></b></i><strong>${item.count}<span class="sr-only"> ${item.count === 1 ? unit : `${unit}s`}</span></strong></li>`).join("")}</ul>${data.length > limit ? `<p class="help">Showing the top ${limit} of ${data.length}.</p>` : ""}</figure>`;
}

function timeChart(series, undated) {
  if (!series) return bars("time", "Scenarios saved over time", "", null, "", "Needs at least two scenarios with a recorded save date.");
  const max = Math.max(...series.points.map((point) => point.count));
  const total = series.points.reduce((sum, point) => sum + point.count, 0);
  const { points } = series;
  const every = Math.ceil(points.length / 8);
  return `<figure class="panel chart full" aria-labelledby="time"><figcaption><h2 id="time">Scenarios saved over time</h2><p>${plural(total, "scenario")} from ${points[0].label} to ${points.at(-1).label}, by ${series.unit}.${undated ? ` ${plural(undated, "scenario")} without a date left out.` : ""}</p></figcaption>
  <div class="columns" aria-hidden="true">${points.map((point, index) => `<div title="${point.label}: ${plural(point.count, "scenario")}"><span>${point.count || ""}</span><i style="height:${(point.count / max) * 100}%"></i><small>${index % every === 0 ? point.label : ""}</small></div>`).join("")}</div>
  <details><summary>View as table</summary><table class="data"><thead><tr><th scope="col">${capital(series.unit)}</th><th scope="col">Scenarios saved</th></tr></thead><tbody>${points.map((point) => `<tr><th scope="row">${point.label}</th><td>${point.count}</td></tr>`).join("")}</tbody></table></details></figure>`;
}

export function insightsView(ctx) {
  const data = computeInsights(ctx.scenarios, ctx.catalog, ctx.sources);
  const quality = catalogQuality(ctx.catalog, ctx.sources);
  const fieldGaps = EVIDENCE_FIELDS.map((item) => ({ label: item.label, count: ctx.catalog.filter((material) => !item.has(material)).length })).filter((item) => item.count).sort((a, b) => b.count - a.count);
  const catalogChart = bars("catalog", "Missing fields in the material library", `Across all ${quality.total} records on this device, including illustrative ones.`, fieldGaps.length ? fieldGaps : null, "record", "No tracked fields are missing.", 11);
  const head = pageHead({ title: "Insights", intro: "Patterns in your own saved work. These are counts from this browser, not market or industry statistics." });
  if (!data.total) return `${head}${empty("Not enough saved data", "Save a scenario to see products, materials, and evidence gaps here.", `${button("Start a recommendation", "start", { tone: "primary" })}${link("Open scenarios", "#scenarios")}`)}${catalogChart}`;
  return `${head}<ul class="stats three"><li><div><strong>${data.total}</strong><span>Saved scenarios</span></div></li><li><div><strong>${data.products}</strong><span>Products represented</span></div></li><li><div><strong>${data.plansStarted}</strong><span>Validation plans started</span></div></li></ul>
  <div class="chart-grid">${timeChart(data.timeline, data.undated)}
  ${bars("categories", "Product categories", "Saved scenarios in each category.", data.categories, "scenario", "")}
  ${bars("storage", "Storage profiles", "Saved scenarios by storage type.", data.storage, "scenario", "")}
  ${bars("compared", "Materials you compare", "Scenarios where you saved the material in a comparison.", data.compared, "scenario", "Save a comparison in Compare lab. Default selections are not counted.")}
  ${bars("planned", "Materials chosen for validation", "Scenarios with a validation plan for the material.", data.planned, "scenario", "Choose a material in Validation planner.")}
  ${bars("profile-gaps", "Missing product measurements", "Saved scenarios missing each optional input.", data.profileGaps, "scenario", "No optional measurements are missing from saved scenarios.")}
  ${bars("material-gaps", "Evidence gaps in compared materials", "Saved comparisons where at least one material lacks the field.", data.materialGaps, "comparison", "Save a comparison in Compare lab first.", 11)}
  ${bars("steps", "Incomplete validation steps", `Started plans where you have not marked the step complete (${plural(data.plansStarted, "plan")}).`, data.incompleteSteps, "plan", "Update a step in Validation planner first.")}
  ${catalogChart}</div>`;
}
