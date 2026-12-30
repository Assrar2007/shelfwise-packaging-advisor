import { byNewest, filterScenarios } from "../lib/scenario-store.js";
import { compareScenarios } from "../lib/scenarios.js";
import { planStarted, planView } from "../lib/validation-plan.js";
import { button, date, empty, esc, link, note, options, pageHead, plural, progress } from "../ui/html.js";
import { CATEGORIES, mapPanel, profileFacts, rankCard, STORAGE_TYPES, warningList } from "./recommend.js";

function manage(scenario) {
  const data = { id: scenario.id };
  const name = scenario.name;
  return `${button("Rename", "rename-scenario", { data, aria: `Rename ${name}` })}${button("Duplicate", "duplicate-scenario", { data, aria: `Duplicate ${name}` })}${button("Delete", "delete-scenario", { data, tone: "danger-outline", aria: `Delete ${name}` })}`;
}

export function scenariosRegion(ctx) {
  const found = filterScenarios(ctx.scenarios, ctx.filters.scenarios);
  if (!found.length) return `<p class="result-count" role="status">0 scenarios</p>${empty("No scenarios match", "Change or clear the filters.", button("Clear filters", "clear-filters", { data: { page: "scenarios" } }))}`;
  return `<p class="result-count" role="status">${plural(found.length, "scenario")}</p><ul class="scenario-list">${found.map((scenario) => `<li class="panel"><div class="scenario-main"><span class="monogram" aria-hidden="true">${esc([...scenario.name][0].toUpperCase())}</span><div><h2><a href="#scenarios/${scenario.id}">${esc(scenario.name)}</a></h2><p>${esc(scenario.profile.commodity)} · ${esc(scenario.profile.category)} · ${esc(scenario.profile.storage)} · ${esc(scenario.profile.shelfLifeDays)}-day target</p><p class="muted">Saved ${date(scenario.savedAt)} · ${scenario.comparison?.origin === "user" ? `${scenario.comparison.materialIds.length} materials compared` : "No saved comparison"} · ${planStarted(scenario.plan) ? "Validation started" : "Validation not started"}</p></div></div><div class="row">${link("Open", `#scenarios/${scenario.id}`, "primary")}${manage(scenario)}</div></li>`).join("")}</ul>`;
}

function whatIf(profile, name) {
  const { scenarios, unchangedFactors } = compareScenarios(profile);
  return `<section class="panel"><h2>What if conditions changed?</h2><p class="muted">For ${esc(name)}. This re-runs the demo ranking with changed assumptions. It does not predict shelf life or spoilage.</p><div class="card-grid three">${scenarios.map((item) => `<article class="mini"><h3>${esc(item.label)}</h3><p>${esc(item.description)}</p>${item.result.results.length ? `<ol>${item.result.results.slice(0, 3).map((entry) => `<li>${esc(entry.material.name)} <small>${entry.score} points</small></li>`).join("")}</ol>` : "<p><strong>Not calculated.</strong> This change falls outside the input range the app accepts.</p>"}</article>`).join("")}</div><p class="help">${unchangedFactors.map(esc).join(" ")}</p></section>`;
}

function listPage(ctx) {
  const { scenarios, filters: { scenarios: filters }, draft } = ctx;
  const head = pageHead({ title: "Scenarios", intro: "Saved product profiles with their comparisons and validation plans. Stored only in this browser.", actions: button("New scenario", "start", { tone: "primary" }) });
  const newest = byNewest(scenarios)[0];
  const basis = draft ? { profile: draft.profile, name: `${draft.profile.commodity} (unsaved)` } : newest;
  if (!scenarios.length) return `${head}${empty("No saved scenarios", "Generate a shortlist, then save it to compare materials and track validation.", `${button("Start a recommendation", "start", { tone: "primary" })}${button("Load example inputs", "demo-profile", { data: { category: "Fresh fruit" } })}`)}${basis ? whatIf(basis.profile, basis.name) : ""}`;
  return `${head}<form class="filters" data-filter="scenarios" role="search" aria-label="Filter scenarios">
    <div class="field grow"><label for="s-query">Name or commodity</label><input id="s-query" type="search" name="query" value="${esc(filters.query)}"></div>
    <div class="field"><label for="s-category">Category</label><select id="s-category" name="category">${options(CATEGORIES, filters.category, "All categories")}</select></div>
    <div class="field"><label for="s-storage">Storage</label><select id="s-storage" name="storage">${options(STORAGE_TYPES, filters.storage, "All storage")}</select></div>
    <div class="field"><label for="s-comparison">Comparison</label><select id="s-comparison" name="comparison">${options([["saved", "Saved comparison"], ["none", "No saved comparison"]], filters.comparison, "Any")}</select></div>
    <div class="field"><label for="s-from">Saved from</label><input id="s-from" type="date" name="from" value="${esc(filters.from)}"></div>
    <div class="field"><label for="s-to">Saved to</label><input id="s-to" type="date" name="to" value="${esc(filters.to)}"></div>
    <div class="field"><label for="s-sort">Sort by</label><select id="s-sort" name="sort">${options([["newest", "Recently updated"], ["oldest", "Oldest updated"], ["name", "Name"]], filters.sort)}</select></div></form>
  <div id="list-region">${scenariosRegion(ctx)}</div>${whatIf(basis.profile, basis.name)}`;
}

function detailPage(ctx) {
  const { work, planMaterial } = ctx;
  const { scenario, profile, recommendation } = work;
  const comparison = scenario.comparison;
  const names = (comparison?.materialIds ?? []).map((id) => work.catalog.find((item) => item.id === id)?.name ?? "Unavailable material");
  const plan = planMaterial ? planView(profile, planMaterial, scenario.plan, ctx.sources) : null;
  return `<a class="back" href="#scenarios">All scenarios</a>${pageHead({ title: esc(scenario.name), intro: `Saved ${date(scenario.savedAt, true)}${scenario.updatedAt !== scenario.savedAt ? ` · updated ${date(scenario.updatedAt, true)}` : ""}`, actions: `${button("Edit inputs", "edit-scenario", { data: { id: scenario.id } })}${manage(scenario)}` })}
  <div class="two-col"><section class="panel"><h2>Comparison</h2><p>${comparison?.origin === "user" ? `Saved: ${esc(names.join(", "))}` : `No comparison chosen yet.${names.length ? ` The default is ${esc(names.join(", "))}.` : ""}`}</p>${link("Open Compare lab", `#compare/${scenario.id}`, "primary")}</section>
  <section class="panel"><h2>Validation</h2>${plan ? `<p>For ${esc(planMaterial.name)}</p>${progress(plan)}` : "<p>No material selected.</p>"}${link("Open validation plan", `#planner/${scenario.id}`, "primary")}</section></div>
  <section class="panel split"><div><h2>Report</h2><p>Includes this profile, ranking, comparison, data status, warnings, and checklist.</p></div><div class="row">${button("Download JSON", "export-report", { data: { format: "json", key: scenario.id } })}${button("Download HTML report", "export-report", { data: { format: "html", key: scenario.id } })}${button("Print page", "print")}</div></section>
  <section class="panel"><h2>Product profile</h2>${profileFacts(profile)}</section>${warningList(recommendation.warnings)}${mapPanel(profile, recommendation)}
  <h2 class="section-title">Illustrative ranking</h2><div class="card-grid">${recommendation.results.map((entry, index) => rankCard(entry, index, null)).join("")}</div>${whatIf(profile, scenario.name)}
  ${note("Expert review and package trials are required before real-world use.", "warn")}`;
}

export function scenariosView(ctx) {
  if (!ctx.route.parts[0]) return listPage(ctx);
  if (!ctx.work?.scenario) return `${pageHead({ title: "Scenario not found", intro: "It may have been deleted, or saved in another browser." })}${link("Back to scenarios", "#scenarios", "primary")}`;
  return detailPage(ctx);
}
