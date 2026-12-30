import { isProduceProfile, validateProfile } from "../lib/profile.js";
import { mapGuidance } from "../lib/scenarios.js";
import { MAX_COMPARED, MIN_COMPARED } from "../lib/scenario-store.js";
import { attr, button, empty, errorSummary, esc, field, link, note, pageHead, statusChip, tendencies, value } from "../ui/html.js";

export const CATEGORIES = ["Fresh fruit", "Fresh vegetables", "Fresh-cut produce", "Dry staples", "Oil-rich foods", "Other food"];
export const STORAGE_TYPES = ["Ambient", "Refrigerated", "Frozen", "Controlled atmosphere", "Other"];
const FORMS = ["Whole / unprocessed", "Fresh-cut / prepared", "Dried", "Powder / flour", "Liquid / paste", "Cooked / processed", "Other"];
const PRIORITIES = [["barrier", "Barrier performance", "Affects the demo ranking"], ["performance", "Handling strength", "Affects the demo ranking"], ["cost", "Lower cost", "Recorded, not scored"], ["recyclability", "Recyclability", "Recorded, not scored"], ["local", "Local availability", "Recorded, not scored"]];

function steps(current) {
  return `<ol class="steps" aria-label="Recommendation steps">${["Describe", "Review", "Shortlist"].map((label, index) => `<li${index === current ? ' aria-current="step"' : ""} class="${index < current ? "done" : ""}"><span>${index + 1}</span>${label}</li>`).join("")}</ol>`;
}

function formPage(ctx) {
  const { values: profile, errors, editingId } = ctx.form;
  const editing = ctx.scenarios.find((scenario) => scenario.id === editingId);
  const produce = isProduceProfile(profile);
  const input = (name, label, extra) => field({ name, label, value: profile[name], error: errors[name], ...extra });
  const number = (name, label, unit, extra) => input(name, label, { unit, extra: 'inputmode="decimal" autocomplete="off"', ...extra });
  return `${pageHead({ title: editing ? `Edit inputs for ${esc(editing.name)}` : "What are you packaging?", intro: "Enter what you know. Optional measurements can stay blank, and will be listed as missing.", actions: button("Load example", "demo-profile", { data: { category: profile.category || "Fresh fruit" } }) })}${steps(0)}
  ${ctx.draft && !editing ? note(`You have an unsaved shortlist for <strong>${esc(ctx.draft.profile.commodity)}</strong>. <a href="#recommend/results">Return to it</a>`) : ""}
  <form id="profile-form" class="stack" novalidate>${errorSummary(errors)}
    <fieldset class="panel"><legend>Product</legend><div class="form-grid">
      ${input("commodity", "Commodity or product name", { required: true, placeholder: "e.g. Alphonso mango" })}
      ${input("category", "Product category", { required: true, choices: CATEGORIES, help: "Fresh produce adds a respiration field." })}
      ${input("form", "Product form", { required: true, choices: FORMS, help: "The form it will be packed in." })}
      ${number("moisturePercent", "Moisture content", "% wet basis", { help: "Optional measured value." })}
      ${number("fatPercent", "Oil / fat content", "%", { help: "Optional. A screening cue only." })}
      ${number("ph", "pH", "", { help: "Optional. Recorded, not scored." })}
      ${produce ? number("respirationRate", "Respiration rate", "mg CO₂/kg·h", { help: "Optional measured value. Recorded, not scored." }) : ""}
    </div></fieldset>
    <fieldset class="panel"><legend>Storage and transport</legend><div class="form-grid">
      ${number("shelfLifeDays", "Target shelf life", "days", { required: true, help: "Your target, not a prediction." })}
      ${number("temperatureC", "Storage temperature", "°C", { required: true, help: "Recorded, not scored." })}
      ${number("relativeHumidity", "Relative humidity", "% RH", { required: true, help: "Expected storage humidity." })}
      ${input("storage", "Storage type", { required: true, choices: STORAGE_TYPES })}
      ${input("transport", "Transport handling", { required: true, choices: ["Gentle", "Standard", "Rough"], help: "A description, not a drop-test result." })}
    </div></fieldset>
    <fieldset class="panel"><legend>Priorities <span class="muted">(optional)</span></legend><div class="choice-grid">${PRIORITIES.map(([id, title, detail]) => `<label class="choice"><input type="checkbox" name="priorities" id="priority-${id}" value="${id}"${attr(profile.priorities?.includes(id), "checked")}><span><strong>${title}</strong><small>${detail}</small></span></label>`).join("")}</div></fieldset>
    <div class="row end"><button type="submit" class="button button-primary">Review profile</button></div>
  </form>`;
}

export function profileFacts(profile) {
  const show = (key, unit = "") => (profile[key] === null || profile[key] === undefined || profile[key] === "" ? '<span class="missing">Not supplied</span>' : `${esc(profile[key])}${unit}`);
  const priorities = PRIORITIES.filter(([id]) => profile.priorities?.includes(id)).map(([, label]) => label).join(", ");
  const rows = [
    ["Product", show("commodity")], ["Category", show("category")], ["Form", show("form")],
    ["Moisture", show("moisturePercent", "% wet basis")], ["Oil / fat", show("fatPercent", "%")], ["pH", show("ph")],
    ...(isProduceProfile(profile) ? [["Respiration", show("respirationRate", " mg CO₂/kg·h")]] : []),
    ["Shelf-life target", show("shelfLifeDays", " days")], ["Temperature", show("temperatureC", " °C")], ["Humidity", show("relativeHumidity", "% RH")],
    ["Storage", show("storage")], ["Transport", show("transport")], ["Priorities", priorities || "None selected"],
  ];
  return `<dl class="facts">${rows.map(([label, html]) => `<div><dt>${label}</dt><dd>${html}</dd></div>`).join("")}</dl>`;
}

function reviewPage(ctx) {
  const { values } = ctx.form;
  if (!validateProfile(values).valid) return formPage(ctx);
  return `${pageHead({ title: "Check your inputs", intro: "Missing measurements stay missing. Nothing is filled in for you." })}${steps(1)}
  <section class="panel"><h2>${esc(values.commodity)}</h2>${profileFacts(values)}</section>
  ${note("<strong>The shortlist is illustrative.</strong> The catalog's technical properties are not verified, so treat the ranking as a starting point for questions.", "warn")}
  <div class="row end">${link("Edit inputs", "#recommend")}${button("Generate shortlist", "generate", { tone: "primary" })}</div>`;
}

export function rankCard(entry, index, selectable) {
  const { material, score, scorePercent, reasons, tradeoffs } = entry;
  return `<article class="panel rank-card"><div class="rank-head"><span class="rank">${index + 1}</span><div><h3><a href="#materials/${material.id}">${esc(material.name)}</a></h3><p>${esc(material.composition)}</p></div>${selectable ? `<label class="tick"><input type="checkbox" id="pick-${material.id}" name="compare-material" value="${material.id}"${attr(selectable.includes(material.id), "checked")}${attr(!selectable.includes(material.id) && selectable.length >= MAX_COMPARED, "disabled")}><span>Compare<span class="sr-only"> ${esc(material.name)}</span></span></label>` : ""}</div>
    <div class="score"><strong>${score}</strong><span>heuristic points<small>Relative only. Not a probability or performance.</small></span><div class="bar" aria-hidden="true"><i style="width:${scorePercent}%"></i></div></div>
    <h4>Why it appears</h4><ul>${reasons.map((reason) => `<li>${esc(reason)}</li>`).join("")}</ul>
    <h4>Trade-offs and unknowns</h4><ul>${tradeoffs.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
    <details><summary>Data status and prototype tendencies</summary><p>${statusChip(material)}</p><dl class="facts compact"><div><dt>Thickness</dt><dd>${value(material, "thickness")}</dd></div><div><dt>OTR</dt><dd>${value(material, "otr")}</dd></div><div><dt>WVTR</dt><dd>${value(material, "wvtr")}</dd></div><div><dt>Food contact</dt><dd>${value(material, "foodContact")}</dd></div></dl>${tendencies(material)}</details></article>`;
}

export function warningList(warnings) {
  return `<details class="panel warnings" open><summary>${warnings.length} limits on this ranking</summary><ul>${warnings.map((warning) => `<li>${esc(warning)}</li>`).join("")}</ul></details>`;
}

export function mapPanel(profile, recommendation) {
  const map = mapGuidance(profile, recommendation);
  return map.available ? `<section class="panel tinted"><h2>Modified-atmosphere packaging: trial required</h2><p>${esc(map.message)}</p><p class="muted">Validate: ${esc(map.factors.join(", ").toLowerCase())}.</p></section>` : "";
}

function resultsPage(ctx) {
  const work = ctx.draftWork;
  if (!work) return `${pageHead({ title: "Shortlist", intro: "Ranked options appear here after you enter a product profile." })}${empty("No current shortlist", "Start a product profile, or open a saved scenario.", `${button("Start a recommendation", "start", { tone: "primary" })}${link("Open scenarios", "#scenarios")}`)}`;
  const { profile, recommendation, compareIds } = work;
  const editing = ctx.scenarios.find((scenario) => scenario.id === ctx.draft.editingId);
  const save = editing ? `${button("Save as new", "save-draft")}${button(`Save changes`, "save-draft-over", { tone: "primary", aria: `Save changes to ${editing.name}` })}` : button("Save scenario", "save-draft", { tone: "primary" });
  return `${pageHead({ title: `Shortlist for ${esc(profile.commodity)}`, intro: `${recommendation.results.length} illustrative options, ranked by a transparent demo heuristic. ${editing ? `Editing “${esc(editing.name)}”.` : "Not saved yet."}`, actions: `${link("Edit inputs", "#recommend")}${save}` })}${steps(2)}
  ${warningList(recommendation.warnings)}${mapPanel(profile, recommendation)}
  <div class="selection-bar" role="group" aria-label="Comparison selection"><span><strong>${compareIds.length} selected</strong> Choose ${MIN_COMPARED} to ${MAX_COMPARED} to compare.</span>${button("Compare selected", "open-compare-draft", { tone: "primary", disabled: compareIds.length < MIN_COMPARED })}</div>
  <div class="card-grid">${recommendation.results.map((entry, index) => rankCard(entry, index, compareIds)).join("")}</div>
  <section class="panel split"><div><h2>Export</h2><p>Includes the profile, ranking, data status, missing inputs, and validation checklist.</p></div><div class="row">${button("Download JSON", "export-report", { data: { format: "json", key: "draft" } })}${button("Download HTML report", "export-report", { data: { format: "html", key: "draft" } })}${button("Print", "print")}</div></section>
  ${note("<strong>Before real-world use:</strong> get supplier data for the exact grade, confirm food-contact and regulatory requirements, run package trials, and consult qualified packaging and food-safety experts.", "warn")}`;
}

export function recommendView(ctx) {
  if (ctx.route.parts[0] === "results") return resultsPage(ctx);
  return ctx.route.parts[0] === "review" ? reviewPage(ctx) : formPage(ctx);
}
