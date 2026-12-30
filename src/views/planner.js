import { PLAN_NOTICE, PLAN_STATUSES, planView } from "../lib/validation-plan.js";
import { button, date, empty, esc, note, options, pageHead, plural, progress, scenarioPicker, statusChip } from "../ui/html.js";

function itemRow(item, editable) {
  const base = `plan-${item.id}`;
  return `<li class="plan-item status-${item.status}"><div class="plan-copy"><h3>${esc(item.title)}</h3><p>${esc(item.detail)}</p>${item.citations ? `<p class="muted">${plural(item.citations, "unreviewed citation")} attached for this topic.</p>` : ""}${item.conditionsChanged ? '<p class="alert-text">The inputs changed after you marked this. Check it again, then set the status.</p>' : ""}${item.updatedAt ? `<p class="muted" data-updated="${item.id}">You updated this ${date(item.updatedAt, true)}</p>` : ""}</div>
  ${editable ? `<div class="plan-controls"><div class="field"><label for="${base}-status">Your status</label><select id="${base}-status" data-plan-status="${item.id}">${options(PLAN_STATUSES, item.status)}</select></div><div class="field"><label for="${base}-note">Notes</label><textarea id="${base}-note" data-plan-note="${item.id}" rows="2" maxlength="2000" placeholder="Who, method, result, document">${esc(item.note)}</textarea><p class="print-note">${esc(item.note)}</p></div></div>` : ""}</li>`;
}

export function plannerView(ctx) {
  const { work, planMaterial } = ctx;
  const intro = "Turn missing evidence into a checklist for suppliers, labs, and reviewers.";
  if (!work) return `${pageHead({ title: "Validation planner", intro })}${empty("Nothing to plan yet", "Plans are built from a product profile and a material. Create or save a shortlist first.", button("Start a recommendation", "start", { tone: "primary" }))}`;
  const editable = Boolean(work.scenario);
  const toolbar = (body) => `<section class="panel toolbar">${scenarioPicker(ctx, { id: "planner-source", selected: work.key })}${body}</section>`;
  const materials = work.catalog.filter((material) => material.snapshotState !== "removed" || material.id === planMaterial?.id);
  const choose = `<div class="field"><label for="planner-material">Material to validate</label><select id="planner-material" data-change="planner-material">${options(materials.map((material) => [material.id, material.name]), planMaterial?.id, planMaterial ? null : "Choose a material")}</select></div>`;
  if (!planMaterial) return `${pageHead({ title: "Validation planner", intro })}${toolbar(choose)}${note("The material for this plan is no longer available. Choose another one. Earlier progress is kept with the scenario.")}`;
  const view = planView(work.profile, planMaterial, work.scenario?.plan, ctx.sources);
  const shown = view.items.filter((item) => !ctx.filters.planner.status || item.status === ctx.filters.planner.status);
  const groups = [...new Set(shown.map((item) => item.group))];
  const exports = `${button("Download JSON", "export-plan", { data: { format: "json" } })}${button("Download HTML", "export-plan", { data: { format: "html" } })}${button("Print plan", "print")}`;
  return `${pageHead({ title: "Validation planner", intro, actions: exports })}${toolbar(choose)}
  ${editable ? "" : `<div class="resume"><div><strong>Preview only</strong><p>Save this recommendation to record status and notes.</p></div>${button("Save scenario", "save-draft-plan", { tone: "primary" })}</div>`}
  <section class="panel plan-summary"><div><h2>${esc(planMaterial.name)}</h2><p>${esc(work.name)} · ${esc(work.profile.temperatureC)} °C · ${esc(work.profile.relativeHumidity)}% RH · ${esc(work.profile.shelfLifeDays)}-day target</p>${statusChip(planMaterial)}</div><div>${progress(view)}<ul class="legend"><li>${view.complete} complete</li><li>${view.inProgress} in progress</li><li>${view.notStarted} not started</li></ul><p class="muted">Independently verified by Shelfwise: 0</p></div></section>
  ${note(PLAN_NOTICE, "warn")}
  ${editable ? `<div class="segmented" role="group" aria-label="Filter checklist">${[["", "All"], ...PLAN_STATUSES].map(([key, label]) => `<button type="button" id="plan-filter-${key || "all"}" data-action="filter-plan" data-status="${key}" aria-pressed="${ctx.filters.planner.status === key}">${label}</button>`).join("")}</div>` : ""}
  ${groups.map((group) => `<section class="panel plan-group"><h2>${group}</h2><ul class="plan-list">${shown.filter((item) => item.group === group).map((item) => itemRow(item, editable)).join("")}</ul></section>`).join("") || empty("No items with this status", "Choose another status to see the rest of the plan.")}
  ${view.retired.length ? `<details class="panel"><summary>${plural(view.retired.length, "earlier entry", "earlier entries")} no longer on the checklist</summary><p class="muted">The inputs changed, so these steps are no longer generated. Your notes are kept.</p><ul>${view.retired.map((item) => `<li><strong>${esc(item.title)}</strong> (${esc(PLAN_STATUSES.find(([key]) => key === item.status)[1])})${item.note ? `: ${esc(item.note)}` : ""}</li>`).join("")}</ul></details>` : ""}`;
}
