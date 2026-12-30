import { buildComparison, whatWouldChange } from "../lib/comparison.js";
import { EVIDENCE_FIELDS } from "../lib/evidence.js";
import { MAX_COMPARED, MIN_COMPARED } from "../lib/scenario-store.js";
import { attr, button, esc, link, note, pageHead, plural, scenarioPicker, statusChip, value } from "../ui/html.js";

const EFFECTS = { "could-reorder": "Could reorder", "could-rescore": "Could change points", "no-change": "No effect on points", "not-scored": "Not scored" };

function table(entries, profile) {
  const available = entries.filter((entry) => entry.material);
  const factors = profile ? [...new Map(available.flatMap((entry) => entry.explanations).map((item) => [item.key, item])).values()] : [];
  const row = (label, cell, className = "") => `<tr class="${className}"><th scope="row">${label}</th>${available.map((entry) => `<td>${cell(entry)}</td>`).join("")}</tr>`;
  const group = (label) => `<tr class="group"><th scope="colgroup" colspan="${available.length + 1}">${label}</th></tr>`;
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="Material comparison table"><table class="data compare-table"><thead><tr><th scope="col">Property</th>${available.map((entry) => `<th scope="col">${esc(entry.material.name)}</th>`).join("")}</tr></thead><tbody>
    ${group("Structure")}${row("Composition", (e) => esc(e.material.composition))}${row("Type", (e) => esc(e.material.materialType))}${row("Data status", (e) => statusChip(e.material))}
    ${group("Technical and supplier evidence")}${EVIDENCE_FIELDS.map((item) => row(item.label, (e) => value(e.material, item.key))).join("")}${row("Source citations", (e) => (e.citations.length ? `${plural(e.citations.length, "citation")}, not reviewed` : '<span class="missing">None</span>'))}
    ${profile ? `${group("Demo heuristic")}${row("Shortlist rank", (e) => (e.rank ? `<strong>${e.rank}</strong>` : "Not ranked"))}${row("Points", (e) => (e.score === null ? "Not ranked" : `<strong>${e.score}</strong>`))}
    ${factors.map((factor) => row(`${esc(factor.label)}<small>Need: ${esc(factor.need)}</small>`, (e) => { const own = e.explanations.find((item) => item.key === factor.key); return own ? `${esc(own.trait)} tendency<small>${plural(own.points, "point")} of 2</small>` : "Not ranked"; })).join("")}` : ""}
  </tbody></table></div>`;
}

function optionCard(entry, work) {
  if (!entry.material) return `<article class="panel"><h3>Unavailable material</h3><p>${esc(entry.caveats[0])}</p>${button("Remove", "remove-compared", { data: { id: entry.id } })}</article>`;
  const list = (items) => `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
  return `<article class="panel option-card"><h3>${esc(entry.material.name)}</h3><h4>Ranking explanation</h4>${entry.reasons.length ? list(entry.reasons) : "<p>Not ranked.</p>"}<h4>Trade-offs</h4>${list(entry.tradeoffs)}<h4>Applicability caveats</h4>${list(entry.caveats)}<h4>Evidence gaps</h4><ul class="tags">${entry.gaps.map((gap) => `<li>${gap}</li>`).join("") || "<li>None in tracked fields</li>"}</ul>
  <div class="card-foot">${entry.material.snapshotState === "edited" ? button("Use current record", "use-live-material", { data: { id: entry.id } }) : ""}${work.profile ? button("Plan validation", "plan-material", { data: { id: entry.id } }) : link("Material details", `#materials/${entry.id}`)}</div></article>`;
}

function changePanel(change, hasProfile) {
  return `<section class="panel tinted"><h2>What would change this comparison?</h2><div class="two-col flush"><div><h3>Product measurements</h3>${!hasProfile ? "<p>Load a scenario to see which product measurements matter.</p>" : change.product.length ? `<ul class="effects">${change.product.map((item) => `<li><span class="chip effect-${item.effect}">${EFFECTS[item.effect]}</span><strong>${item.label}</strong><p>${esc(item.message)}</p></li>`).join("")}</ul>` : "<p>All optional measurements have been entered.</p>"}</div>
  <div><h3>Material data</h3>${change.material.length ? `<ul>${change.material.map((item) => `<li><strong>${item.label}</strong> missing for ${esc(item.missingFor.join(", "))}</li>`).join("")}</ul><p class="muted">The heuristic does not read these fields. Sourced values would let you compare properties directly instead of relying on demo tendencies.</p>` : "<p>No tracked fields are missing.</p>"}</div></div>${hasProfile ? `<p class="help">${change.notice}</p>` : ""}</section>`;
}

export function compareView(ctx) {
  const { work } = ctx;
  const ids = work.compareIds;
  const entries = buildComparison(work.profile, ids, work.catalog, ctx.sources);
  const available = entries.filter((entry) => entry.material);
  const ranks = new Map((work.recommendation?.results ?? []).map((entry, index) => [entry.material.id, index + 1]));
  const picker = [...work.catalog].filter((material) => material.snapshotState !== "removed" || ids.includes(material.id)).sort((a, b) => (ranks.get(a.id) ?? 99) - (ranks.get(b.id) ?? 99) || a.name.localeCompare(b.name));
  const ready = available.length >= MIN_COMPARED;
  const state = work.key === "materials" ? "Materials only. Choose a scenario to add a ranking and save." : work.key === "draft" ? "This recommendation is not saved yet." : work.dirty ? "You have unsaved comparison changes." : work.scenario.comparison?.origin === "user" ? "Comparison saved with this scenario." : "Showing the default top three. Save to keep a comparison.";
  return `${pageHead({ title: "Compare lab", intro: "Put two to four structures side by side and see what the evidence can and cannot tell you.", actions: work.profile ? `${button("Download JSON", "export-report", { data: { format: "json", key: work.key } })}${button("Download HTML", "export-report", { data: { format: "html", key: work.key } })}` : "" })}
  <section class="panel toolbar">${scenarioPicker(ctx, { id: "compare-source", extra: [["materials", "Materials only (no product)"]], selected: work.key })}<div class="toolbar-state"><p role="status">${state}</p><div class="row">${work.dirty && work.scenario ? button("Revert", "revert-comparison") : ""}${work.profile ? button("Save comparison", "save-comparison", { tone: "primary", disabled: !ready || (Boolean(work.scenario) && !work.dirty && work.scenario.comparison?.origin === "user") }) : button("Start a recommendation", "start")}</div></div></section>
  <fieldset class="panel picker"><legend>Materials <span class="muted">${ids.length} of ${MAX_COMPARED} selected</span></legend><div class="chips">${picker.map((material) => `<label class="pick"><input type="checkbox" name="lab-pick" id="lab-${material.id}" value="${material.id}"${attr(ids.includes(material.id), "checked")}${attr(!ids.includes(material.id) && ids.length >= MAX_COMPARED, "disabled")}><span>${esc(material.name)}<small>${ranks.has(material.id) ? `Rank ${ranks.get(material.id)}` : material.origin === "user" ? "User-entered" : work.profile ? "Outside demo scope" : esc(material.materialType)}</small></span></label>`).join("")}</div></fieldset>
  ${ready ? `${note("Points come from made-up demo tendencies. They are not probabilities, test results, or suitability scores.", "warn")}${table(entries, work.profile)}` : note(`Select at least ${MIN_COMPARED} available materials to compare. ${available.length} selected.`)}
  ${entries.length ? `<h2 class="section-title">Reasons, trade-offs, and gaps</h2><div class="card-grid">${entries.map((entry) => optionCard(entry, work)).join("")}</div>` : ""}
  ${ready ? changePanel(whatWouldChange(work.profile, ids, work.catalog), Boolean(work.profile)) : ""}`;
}
