import { EVIDENCE_LABELS, evidenceState, fieldText, missingFields } from "../lib/evidence.js";

export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

export const attr = (condition, name) => (condition ? ` ${name}` : "");
export const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

export function date(value, withTime = false) {
  if (!value) return "Date not recorded";
  const options = { day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) };
  return new Date(value).toLocaleString(undefined, options);
}

export function pageHead({ title, intro, actions = "" }) {
  return `<header class="page-head"><div><h1 tabindex="-1">${title}</h1><p>${intro}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ""}</header>`;
}

export function empty(title, text, actions = "") {
  return `<div class="empty"><span class="empty-mark" aria-hidden="true">s.</span><strong>${title}</strong><p>${text}</p>${actions ? `<div class="row center">${actions}</div>` : ""}</div>`;
}

export const note = (html, tone = "info") => `<div class="note note-${tone}"><span aria-hidden="true">${tone === "info" ? "i" : "!"}</span><div>${html}</div></div>`;

export function button(label, action, { data = {}, tone = "outline", disabled = false, id = "", aria = "" } = {}) {
  const attributes = Object.entries(data).map(([key, value]) => ` data-${key}="${esc(value)}"`).join("");
  return `<button type="button" class="button button-${tone}" data-action="${action}"${id ? ` id="${id}"` : ""}${attributes}${aria ? ` aria-label="${esc(aria)}"` : ""}${attr(disabled, "disabled")}>${label}</button>`;
}

export const link = (label, href, tone = "outline") => `<a class="button button-${tone}" href="${esc(href)}">${label}</a>`;

export function options(list, selected, placeholder = null) {
  const items = list.map((item) => (Array.isArray(item) ? item : [item, item]));
  return `${placeholder === null ? "" : `<option value="">${esc(placeholder)}</option>`}${items.map(([value, label]) => `<option value="${esc(value)}"${attr(String(value) === String(selected ?? ""), "selected")}>${esc(label)}</option>`).join("")}`;
}

// One field renderer for every form: label, control, help, and error stay programmatically linked.
export function field({ name, label, value = "", type = "text", required = false, help = "", error = "", unit = "", choices = null, placeholder = "", rows = 0, extra = "", wide = false }) {
  const id = `f-${name}`;
  const describedBy = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ");
  const common = `id="${id}" name="${name}"${describedBy ? ` aria-describedby="${describedBy}"` : ""}${attr(error, 'aria-invalid="true"')}${attr(required, 'aria-required="true"')} ${extra}`;
  const control = choices
    ? `<select ${common}>${options(choices, value, placeholder || "Choose")}</select>`
    : rows
      ? `<textarea ${common} rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
      : `<input ${common} type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
  return `<div class="field${error ? " has-error" : ""}${wide ? " wide" : ""}"><label for="${id}">${label}${required ? ' <b aria-hidden="true">*</b>' : ""}${unit ? `<span class="unit">${unit}</span>` : ""}</label>${control}${help ? `<span class="help" id="${id}-help">${help}</span>` : ""}${error ? `<span class="error-text" id="${id}-error">${esc(error)}</span>` : ""}</div>`;
}

export function errorSummary(errors) {
  const count = Object.keys(errors).length;
  return count ? `<div class="note note-error" role="alert"><span aria-hidden="true">!</span><div><strong>Fix ${plural(count, "field")} to continue.</strong><ul>${Object.entries(errors).map(([name, message]) => `<li><button type="button" class="link-button" data-action="focus-field" data-target="f-${esc(name)}">${esc(message)}</button></li>`).join("")}</ul></div></div>` : "";
}

export function statusChip(material) {
  const state = evidenceState(material);
  return `<span class="chip chip-${state}">${EVIDENCE_LABELS[state]}</span>`;
}

export const traitName = (key) => ({ moistureBarrier: "Moisture barrier", gasExchange: "Gas exchange", strength: "Strength", oilBarrier: "Oil barrier", lightBarrier: "Light barrier" })[key] ?? key;

export function tendencies(material) {
  if (!material.demoTraits) return '<p class="muted">No prototype tendencies. User-entered records are not ranked.</p>';
  return `<ul class="tendencies">${Object.entries(material.demoTraits).map(([key, value]) => `<li><span>${traitName(key)}</span><b class="level level-${esc(value)}">${esc(value)}</b></li>`).join("")}</ul><p class="help">Made-up prototype inputs that drive the ranking. They are not measured properties.</p>`;
}

export function value(material, key) {
  const text = fieldText(material, key);
  return text === "Not supplied" ? '<span class="missing">Not supplied</span>' : esc(text);
}

export const gapCount = (material) => plural(missingFields(material).length, "missing field");

export function progress(view, label = "User-entered progress") {
  const percent = view.total ? Math.round((view.complete / view.total) * 100) : 0;
  return `<div class="progress"><div class="progress-text"><span>${label}</span><strong>${view.complete} of ${view.total} marked complete</strong></div><div class="bar" aria-hidden="true"><i style="width:${percent}%"></i></div></div>`;
}

export function scenarioPicker(ctx, { id, extra = [], selected }) {
  const saved = ctx.scenarios.map((scenario) => [scenario.id, `${scenario.name} (${date(scenario.savedAt)})`]);
  const list = [...extra, ...(ctx.draft ? [["draft", `Unsaved: ${ctx.draft.profile.commodity}`]] : []), ...saved];
  return `<div class="field"><label for="${id}">Working on</label><select id="${id}" data-change="${id}">${options(list, selected)}</select></div>`;
}
