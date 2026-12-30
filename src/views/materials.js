import { filterCatalog, MATERIAL_TYPES, SCOPES, UNITS } from "../lib/catalog.js";
import { EVIDENCE_FIELDS, EVIDENCE_LABELS, missingFields, sourcesFor } from "../lib/evidence.js";
import { MAX_COMPARED, MIN_COMPARED } from "../lib/scenario-store.js";
import { attr, button, empty, errorSummary, esc, field, gapCount, link, note, options, pageHead, plural, statusChip, tendencies, value } from "../ui/html.js";
import { citationList } from "./evidence.js";

const scopeText = (material) => SCOPES.filter(([key]) => material.scope.includes(key)).map(([, label]) => label).join(", ") || "None recorded";

export function materialsRegion(ctx) {
  const found = filterCatalog(ctx.catalog, ctx.filters.materials);
  const picks = ctx.libraryPicks;
  if (!found.length) return `<p class="result-count" role="status">0 materials</p>${empty("No materials match", "Change or clear the filters.", button("Clear filters", "clear-filters", { data: { page: "materials" } }))}`;
  return `<p class="result-count" role="status">${plural(found.length, "material")}</p><div class="card-grid">${found.map((material) => `<article class="panel material-card"><div class="material-head"><span class="swatch swatch-${MATERIAL_TYPES.indexOf(material.materialType)}" aria-hidden="true"></span><div><h2><a href="#materials/${material.id}">${esc(material.name)}</a></h2><p>${esc(material.composition)}</p></div></div>
    <dl class="facts compact"><div><dt>Type</dt><dd>${esc(material.materialType)}</dd></div><div><dt>Demo scope</dt><dd>${scopeText(material)}</dd></div><div><dt>OTR</dt><dd>${value(material, "otr")}</dd></div><div><dt>WVTR</dt><dd>${value(material, "wvtr")}</dd></div></dl>
    <div class="row">${statusChip(material)}<span class="muted">${gapCount(material)}</span></div>
    <div class="card-foot"><label class="tick"><input type="checkbox" id="library-${material.id}" name="library-pick" value="${material.id}"${attr(picks.includes(material.id), "checked")}${attr(!picks.includes(material.id) && picks.length >= MAX_COMPARED, "disabled")}><span>Compare<span class="sr-only"> ${esc(material.name)}</span></span></label><a href="#materials/${material.id}">View details<span class="sr-only"> for ${esc(material.name)}</span></a></div></article>`).join("")}</div>`;
}

export function libraryBar(ctx) {
  const picks = ctx.libraryPicks;
  return `<span><strong>${picks.length} selected</strong> Choose ${MIN_COMPARED} to ${MAX_COMPARED} to compare.</span><div class="row">${picks.length ? button("Clear", "clear-picks") : ""}${button("Open in Compare lab", "compare-picks", { tone: "primary", disabled: picks.length < MIN_COMPARED })}</div>`;
}

function listPage(ctx) {
  const filters = ctx.filters.materials;
  return `${pageHead({ title: "Material library", intro: "Packaging structures, what is recorded about them, and what is missing.", actions: link("Add material", "#materials/new", "primary") })}
  ${note("<strong>Bundled records are illustrative.</strong> They contain no measured thickness, OTR, WVTR, price, food-contact, or end-of-life data.", "warn")}
  <form class="filters" data-filter="materials" role="search" aria-label="Filter materials">
    <div class="field grow"><label for="m-query">Search</label><input id="m-query" type="search" name="query" value="${esc(filters.query)}" placeholder="Name or layers"></div>
    <div class="field"><label for="m-type">Type</label><select id="m-type" name="type">${options(MATERIAL_TYPES, filters.type, "All types")}</select></div>
    <div class="field"><label for="m-scope">Demo scope</label><select id="m-scope" name="scope">${options(SCOPES, filters.scope, "All foods")}</select></div>
    <div class="field"><label for="m-status">Data status</label><select id="m-status" name="status">${options(Object.entries(EVIDENCE_LABELS), filters.status, "Any status")}</select></div>
    <div class="field"><label for="m-sort">Sort by</label><select id="m-sort" name="sort">${options([["name", "Name"], ["type", "Type"], ["gaps", "Fewest missing fields"]], filters.sort)}</select></div></form>
  <div class="selection-bar" id="library-bar" role="group" aria-label="Comparison selection">${libraryBar(ctx)}</div><div id="list-region">${materialsRegion(ctx)}</div>`;
}

function detailPage(ctx, material) {
  const missing = missingFields(material);
  const citations = sourcesFor(ctx.sources, material.id);
  const user = material.origin === "user";
  return `<a class="back" href="#materials">All materials</a>${pageHead({ title: esc(material.name), intro: esc(material.composition), actions: `${user ? `${link("Edit", `#materials/edit/${material.id}`)}${button("Delete", "delete-material", { data: { id: material.id }, tone: "danger-outline" })}` : ""}${button("Add to comparison", "add-to-compare", { data: { id: material.id }, tone: "primary" })}` })}
  <div class="row spaced">${statusChip(material)}<span class="muted">${EVIDENCE_FIELDS.length - missing.length} of ${EVIDENCE_FIELDS.length} evidence fields supplied</span></div>
  <div class="two-col wide-left"><section class="panel"><h2>Recorded properties</h2><table class="kv"><tbody>
    <tr><th scope="row">Type</th><td>${esc(material.materialType)}</td></tr><tr><th scope="row">Format</th><td>${esc(material.format)}</td></tr>
    ${EVIDENCE_FIELDS.map((item) => `<tr><th scope="row">${item.label}</th><td>${value(material, item.key)}</td></tr>`).join("")}
    <tr><th scope="row">Source</th><td>${esc(material.source)}</td></tr><tr><th scope="row">Reviewed</th><td>${material.reviewedAt ? esc(material.reviewedAt) : '<span class="missing">Not reviewed</span>'}</td></tr></tbody></table></section>
  <div class="stack"><section class="panel"><h2>Use-case scope</h2><p>${scopeText(material)}</p><p class="help">A coarse demo filter, not a tested compatibility finding.</p></section>
    <section class="panel"><h2>Caveats</h2><ul>${material.tradeoffs.map((item) => `<li>${esc(item)}</li>`).join("")}</ul></section>
    <section class="panel"><h2>Prototype tendencies</h2>${tendencies(material)}</section></div></div>
  <section class="panel"><div class="panel-head"><h2>Source citations</h2>${link("Add source", `#evidence/source/new/${material.id}`)}</div>${citationList(citations, ctx.catalog, false)}</section>
  <section class="panel"><h2>Missing evidence</h2>${missing.length ? `<ul class="tags">${missing.map((item) => `<li>${item.label}</li>`).join("")}</ul>` : "<p>All tracked fields have entries. Entries still need independent verification.</p>"}</section>`;
}

function formPage(ctx, existing) {
  const { values, errors } = ctx.materialForm;
  const input = (name, label, extra = {}) => field({ name, label, value: values[name], error: errors[name], ...extra });
  const property = (key, label) => `<fieldset class="sub"><legend>${label}</legend><div class="form-grid four">${input(`${key}Minimum`, "Minimum", { extra: 'inputmode="decimal"' })}${input(`${key}Maximum`, "Maximum", { extra: 'inputmode="decimal"' })}${input(`${key}Unit`, "Unit", { choices: UNITS[key] })}${input(`${key}Conditions`, "Test conditions", { placeholder: key === "thickness" ? "Optional" : "e.g. 23 °C, 50% RH, method" })}</div></fieldset>`;
  return `<a class="back" href="${existing ? `#materials/${existing.id}` : "#materials"}">Cancel</a>${pageHead({ title: existing ? `Edit ${esc(existing.name)}` : "Add a material", intro: "Stored on this device and labeled user-entered and unverified. User-entered records can be compared, but not ranked." })}
  <form id="material-form" class="stack" novalidate data-id="${existing?.id ?? ""}">${errorSummary(errors)}
    <fieldset class="panel"><legend>Structure</legend><div class="form-grid">${input("name", "Material name", { required: true })}${input("materialType", "Material type", { required: true, choices: MATERIAL_TYPES })}${input("composition", "Composition or layers", { required: true, placeholder: "e.g. PET / adhesive / PE" })}${input("format", "Format", { placeholder: "e.g. Flexible pouch" })}${input("grade", "Exact grade", { help: "Leave blank if unknown." })}</div>
      <div class="field"><span class="label" id="scope-label">Intended use scope</span><div class="row" role="group" aria-labelledby="scope-label">${SCOPES.map(([key, label]) => `<label class="tick"><input type="checkbox" name="scope" value="${key}"${attr(values.scope?.includes(key), "checked")}><span>${label}</span></label>`).join("")}</div></div></fieldset>
    <fieldset class="panel"><legend>Technical values</legend><p class="help">Leave blank if you do not have them. Units are required with any value, and test conditions with OTR or WVTR.</p>${property("thickness", "Thickness")}${property("otr", "Oxygen transmission rate (OTR)")}${property("wvtr", "Water vapour transmission rate (WVTR)")}</fieldset>
    <fieldset class="panel"><legend>Provenance and caveats</legend><div class="form-grid">${input("provenanceNote", "Where did this information come from?", { rows: 3, help: "Required with any numeric value. Add formal citations in Evidence &amp; data." })}${input("caveats", "Known caveats or trade-offs", { rows: 3 })}</div></fieldset>
    <div class="row end"><button class="button button-primary" type="submit">${existing ? "Save changes" : "Add material"}</button></div></form>`;
}

export function materialsView(ctx) {
  const [first, second] = ctx.route.parts;
  if (!first) return listPage(ctx);
  if (first === "new") return formPage(ctx, null);
  const material = ctx.catalog.find((item) => item.id === (first === "edit" ? second : first));
  if (!material || (first === "edit" && material.origin !== "user")) return `${pageHead({ title: "Material not found", intro: "It may have been deleted from this device." })}${link("Back to materials", "#materials", "primary")}`;
  return first === "edit" ? formPage(ctx, material) : detailPage(ctx, material);
}
