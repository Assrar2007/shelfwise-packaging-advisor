import { MATERIAL_TYPES } from "../lib/catalog.js";
import { catalogQuality, EVIDENCE_FIELDS, filterEvidence, localDay, missingFields, SOURCE_COVERAGE, SOURCE_TYPES, sourcesFor } from "../lib/evidence.js";
import { attr, button, empty, errorSummary, esc, field, link, note, options, pageHead, plural, statusChip, value } from "../ui/html.js";

const coverage = (source) => SOURCE_COVERAGE.filter(([key]) => source.covers.includes(key)).map(([, label]) => label).join(", ");

export function citationList(sources, catalog, showMaterial = true) {
  if (!sources.length) return '<p class="muted">No sources cited yet.</p>';
  return `<ul class="citations">${sources.map((source) => `<li><div class="panel-head"><h3>${source.url ? `<a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}<span class="sr-only"> (opens in a new tab)</span></a>` : esc(source.title)}</h3><span class="chip chip-illustrative">Cited · not reviewed</span></div>
    <dl class="facts compact">${[
      ...(showMaterial ? [["Material", catalog.find((item) => item.id === source.materialId)?.name ?? "No longer in library"]] : []),
      ["Type", source.sourceType], ["Publisher or supplier", source.publisher], ["Accessed", source.accessedOn], ["Grade or structure", source.grade], ["Reference", source.reference], ["Covers", coverage(source)], ["Units", source.units], ["Test conditions", source.testConditions], ["Notes", source.notes],
    ].map(([label, text]) => `<div><dt>${label}</dt><dd>${text ? esc(text) : '<span class="missing">Not supplied</span>'}</dd></div>`).join("")}</dl>
    <div class="row">${link("Edit source", `#evidence/source/edit/${source.id}`)}${button("Remove", "delete-source", { data: { id: source.id }, tone: "danger-outline", aria: `Remove ${source.title}` })}</div></li>`).join("")}</ul>`;
}

export function evidenceRegion(ctx) {
  const found = filterEvidence(ctx.catalog, ctx.sources, ctx.filters.evidence);
  if (!found.length) return `<p class="result-count" role="status">0 records</p>${empty("No records match", "Change or clear the filters.", button("Clear filters", "clear-filters", { data: { page: "evidence" } }))}`;
  return `<p class="result-count" role="status">${plural(found.length, "record")}</p><div class="evidence-list">${found.map((material) => {
    const missing = missingFields(material);
    const cited = sourcesFor(ctx.sources, material.id);
    return `<article class="panel"><div class="panel-head"><div><h3><a href="#materials/${material.id}">${esc(material.name)}</a></h3><p>${esc(material.composition)}</p></div>${statusChip(material)}</div>
      <ul class="field-map" aria-label="Evidence fields for ${esc(material.name)}">${EVIDENCE_FIELDS.map((item) => `<li class="${item.has(material) ? "has" : ""}"><span>${item.label}</span><small>${item.has(material) ? "Entered" : "Missing"}</small></li>`).join("")}</ul>
      <details><summary>Values and provenance</summary><dl class="facts compact">${EVIDENCE_FIELDS.map((item) => `<div><dt>${item.label}</dt><dd>${value(material, item.key)}</dd></div>`).join("")}<div><dt>Source note</dt><dd>${esc(material.source)}</dd></div><div><dt>Verification</dt><dd>${material.verification.state === "verified" ? "Recorded as verified" : "Unverified"}</dd></div></dl></details>
      <div class="card-foot"><span class="muted">${missing.length} of ${EVIDENCE_FIELDS.length} missing · ${plural(cited.length, "citation")}</span>${link("Add source", `#evidence/source/new/${material.id}`)}</div></article>`;
  }).join("")}</div>`;
}

function listPage(ctx) {
  const quality = catalogQuality(ctx.catalog, ctx.sources);
  const filters = ctx.filters.evidence;
  const cards = [[quality.verified, "Verified records"], [quality.illustrative, "Illustrative records"], [quality.userEntered, "User-entered records"], [quality.sourced, "Records with a citation"]];
  return `${pageHead({ title: "Evidence &amp; data", intro: "What each material record contains, where it came from, and what is missing.", actions: link("Add source", "#evidence/source/new", "primary") })}
  <ul class="stats">${cards.map(([count, label]) => `<li><div><strong>${count}</strong><span>${label}</span><small>of ${quality.total}</small></div></li>`).join("")}</ul>
  ${note("<strong>A citation does not verify a record.</strong> Verified status needs an exact grade, dated source, values with units and test conditions, and a named reviewer. This prototype has no review workflow, so sources stay “not reviewed”.", "warn")}
  <h2 class="section-title">Catalog quality</h2>
  <form class="filters" data-filter="evidence" aria-label="Filter records"><div class="field"><label for="e-status">Data status</label><select id="e-status" name="status">${options([["illustrative", "Illustrative"], ["user-entered", "User-entered"], ["sourced", "Has a citation"], ["verified", "Verified"]], filters.status, "All records")}</select></div>
    <div class="field"><label for="e-gap">Evidence gap</label><select id="e-gap" name="gap">${options([["conditions", "Missing OTR or WVTR conditions"], ["supplier", "Missing supplier document"]], filters.gap, "Any")}</select></div>
    <div class="field"><label for="e-type">Material type</label><select id="e-type" name="type">${options(MATERIAL_TYPES, filters.type, "All types")}</select></div></form>
  <div id="list-region">${evidenceRegion(ctx)}</div>
  <section class="panel"><div class="panel-head"><h2>Source register</h2><span class="muted">${plural(ctx.sources.length, "source")}</span></div>${citationList(ctx.sources, ctx.catalog)}</section>`;
}

function formPage(ctx, existing) {
  const { values, errors } = ctx.sourceForm;
  const input = (name, label, extra = {}) => field({ name, label, value: values[name], error: errors[name], ...extra });
  return `<a class="back" href="#evidence">Cancel</a>${pageHead({ title: existing ? "Edit source" : "Add a source", intro: "Record a citation so a reviewer can find and check it. This does not change the material’s values or data status." })}
  <form id="source-form" class="stack" novalidate data-id="${existing?.id ?? ""}">${errorSummary(errors)}
  <fieldset class="panel"><legend>Source</legend><div class="form-grid">${input("materialId", "Material", { required: true, choices: ctx.catalog.map((material) => [material.id, material.name]) })}${input("sourceType", "Source type", { required: true, choices: SOURCE_TYPES })}${input("title", "Source title", { required: true })}${input("publisher", "Publisher or supplier", { required: true })}${input("url", "URL", { type: "url", placeholder: "https://", help: "Enter a URL or a document reference." })}${input("reference", "Document reference", { help: "Such as a document number and revision." })}${input("accessedOn", "Date accessed", { type: "date", required: true, extra: `max="${localDay()}"` })}</div></fieldset>
  <fieldset class="panel"><legend>What it covers</legend><div class="form-grid">${input("grade", "Material grade or structure", { required: true, help: "Exactly as written in the source.", wide: true })}</div><div class="field"><span class="label" id="covers-label">Topics covered</span><div class="row" role="group" aria-labelledby="covers-label">${SOURCE_COVERAGE.map(([key, label]) => `<label class="tick"><input type="checkbox" name="covers" value="${key}"${attr(values.covers?.includes(key), "checked")}><span>${label}</span></label>`).join("")}</div></div>
  <div class="form-grid">${input("units", "Units", { help: "Required for thickness, OTR, WVTR, or cost." })}${input("testConditions", "Test conditions", { help: "Required for OTR or WVTR: temperature, humidity, method." })}${input("notes", "Notes", { rows: 3, wide: true })}</div></fieldset>
  <div class="row end"><button class="button button-primary" type="submit">${existing ? "Save source" : "Add source"}</button></div></form>`;
}

export function evidenceView(ctx) {
  const [section, mode, id] = ctx.route.parts;
  if (section !== "source") return listPage(ctx);
  if (mode !== "edit") return formPage(ctx, null);
  const existing = ctx.sources.find((source) => source.id === id);
  return existing ? formPage(ctx, existing) : `${pageHead({ title: "Source not found", intro: "It may have been removed from this device." })}${link("Back to evidence", "#evidence", "primary")}`;
}
