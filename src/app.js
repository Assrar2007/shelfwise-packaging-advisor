import { PAGES, parseRoute } from "./router.js";
import { buildCatalog, materialToForm, normalizeMaterial, scenarioCatalog, snapshotMaterials, validateMaterial } from "./lib/catalog.js";
import { buildComparison, whatWouldChange } from "./lib/comparison.js";
import { normalizeSource, validateSource } from "./lib/evidence.js";
import { validateProfile } from "./lib/profile.js";
import { recommend } from "./lib/recommendation.js";
import { buildPlanExport, buildReport, downloadReport, downloadText } from "./lib/report.js";
import { byNewest, cleanIds, createScenario, duplicateScenario, MAX_COMPARED, MIN_COMPARED, normalizeProfile, normalizeScenario } from "./lib/scenario-store.js";
import { mapGuidance } from "./lib/scenarios.js";
import { createId, discardUnreadable, exportUnreadable, KEYS, readCollection, writeCollection } from "./lib/storage.js";
import { planView, selectPlanMaterial, updatePlanItem } from "./lib/validation-plan.js";
import { askUser } from "./ui/dialog.js";
import { button, esc } from "./ui/html.js";
import { compareView } from "./views/compare.js";
import { evidenceRegion, evidenceView } from "./views/evidence.js";
import { insightsView } from "./views/insights.js";
import { libraryBar, materialsRegion, materialsView } from "./views/materials.js";
import { overviewView } from "./views/overview.js";
import { plannerView } from "./views/planner.js";
import { recommendView } from "./views/recommend.js";
import { scenariosRegion, scenariosView } from "./views/scenarios.js";

const $ = (selector) => document.querySelector(selector);
const app = $("#app");
const VIEWS = { dashboard: overviewView, recommend: recommendView, materials: materialsView, compare: compareView, scenarios: scenariosView, planner: plannerView, evidence: evidenceView, insights: insightsView };
const REGIONS = { materials: materialsRegion, scenarios: scenariosRegion, evidence: evidenceRegion };
const COLLECTIONS = {
  scenarios: { key: KEYS.scenarios, normalize: normalizeScenario, label: "saved scenarios" },
  materials: { key: KEYS.materials, normalize: normalizeMaterial, label: "user-entered materials" },
  sources: { key: KEYS.sources, normalize: normalizeSource, label: "source citations" },
};
const SESSION_KEY = "shelfwise-session-v1";
const emptyFilters = () => ({
  materials: { query: "", type: "", scope: "", status: "", sort: "name" },
  scenarios: { query: "", category: "", storage: "", comparison: "", from: "", to: "", sort: "newest" },
  evidence: { status: "", gap: "", type: "" },
  planner: { status: "" },
});

const state = {
  route: { view: "dashboard", parts: [] },
  draft: null, // { profile, compareIds: null | [], planMaterialId, editingId }
  form: { values: {}, errors: {}, editingId: null },
  materialForm: { key: null, values: {}, errors: {} },
  sourceForm: { key: null, values: {}, errors: {} },
  filters: emptyFilters(),
  libraryPicks: [],
  looseIds: [],
  pending: {}, // scenario id -> unsaved comparison ids
  useLive: new Set(), // "scenario id/material id" pairs that should use the current library record
};

/* ---------- Persistence ---------- */

// Accessing localStorage itself can throw when the browser blocks site data.
const local = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
};
const read = (name) => readCollection(local, COLLECTIONS[name].key, COLLECTIONS[name].normalize);

function write(name, items) {
  const result = writeCollection(local, COLLECTIONS[name].key, items, COLLECTIONS[name].normalize);
  if (!result.ok) notify(`Not saved. Browser storage reported: ${result.error}`, "error");
  return result.ok;
}

function saveSession() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ draft: state.draft, looseIds: state.looseIds, libraryPicks: state.libraryPicks }));
  } catch { /* The draft still works in memory; only refresh recovery is lost. */ }
}

function restoreSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "{}");
    state.looseIds = cleanIds(saved.looseIds);
    state.libraryPicks = cleanIds(saved.libraryPicks);
    if (saved.draft) {
      const profile = normalizeProfile(saved.draft.profile);
      state.draft = { profile, compareIds: saved.draft.compareIds ? cleanIds(saved.draft.compareIds) : null, planMaterialId: cleanIds([saved.draft.planMaterialId])[0] ?? null, editingId: cleanIds([saved.draft.editingId])[0] ?? null };
      state.form = { values: { ...profile }, errors: {}, editingId: state.draft.editingId };
    }
  } catch { state.draft = null; }
}

function updateScenario(id, change) {
  const scenarios = read("scenarios").items;
  const index = scenarios.findIndex((scenario) => scenario.id === id);
  if (index < 0) { notify("That scenario is no longer saved on this device.", "error"); return null; }
  const changed = change(scenarios[index]);
  scenarios[index] = { ...changed, updatedAt: changed.updatedAt ?? new Date().toISOString() };
  return write("scenarios", scenarios) ? scenarios[index] : null;
}

/* ---------- Working context ---------- */

const defaultIds = (recommendation) => recommendation.results.slice(0, 3).map((entry) => entry.material.id);

function buildWork(key, scenarios, catalog) {
  if (key === "materials") return { key, name: "Materials only", profile: null, recommendation: null, compareIds: state.looseIds, dirty: false, scenario: null, catalog };
  if (key === "draft") {
    if (!state.draft) return null;
    const recommendation = recommend(state.draft.profile);
    return { key, name: state.draft.profile.commodity, profile: state.draft.profile, recommendation, compareIds: state.draft.compareIds ?? defaultIds(recommendation), dirty: true, scenario: null, catalog };
  }
  const scenario = scenarios.find((item) => item.id === key);
  if (!scenario) return null;
  const recommendation = recommend(scenario.profile);
  const saved = { ...scenario, materialSnapshots: scenario.materialSnapshots.filter((item) => !state.useLive.has(`${key}/${item.id}`)) };
  return {
    key, name: scenario.name, profile: scenario.profile, recommendation, scenario,
    compareIds: state.pending[key] ?? scenario.comparison?.materialIds ?? defaultIds(recommendation),
    dirty: Boolean(state.pending[key]) || saved.materialSnapshots.length !== scenario.materialSnapshots.length,
    catalog: scenarioCatalog(catalog, saved),
  };
}

function planMaterialFor(work) {
  if (!work?.profile) return null;
  const chosen = work.scenario ? work.scenario.plan?.materialId : state.draft?.planMaterialId;
  const find = (id) => work.catalog.find((material) => material.id === id) ?? null;
  if (chosen) return find(chosen);
  return work.compareIds.map(find).find(Boolean) ?? null;
}

function context() {
  const collections = { scenarios: read("scenarios"), materials: read("materials"), sources: read("sources") };
  const scenarios = byNewest(collections.scenarios.items);
  const catalog = buildCatalog(collections.materials.items);
  const { view, parts } = state.route;
  let key = parts[0];
  if (view === "compare" && !key) key = state.draft ? "draft" : scenarios[0]?.id ?? "materials";
  if (view === "planner" && !key) key = state.draft ? "draft" : scenarios[0]?.id;
  let work = ["compare", "planner", "scenarios"].includes(view) && key ? buildWork(key, scenarios, catalog) : null;
  if (view === "compare" && !work) work = buildWork("materials", scenarios, catalog);
  if (view === "planner" && work && !work.profile) work = null;
  return {
    ...state, collections, scenarios, catalog, userMaterials: collections.materials.items, sources: collections.sources.items,
    work, planMaterial: planMaterialFor(work), draftWork: state.draft ? buildWork("draft", scenarios, catalog) : null,
  };
}

/* ---------- Rendering ---------- */

function notify(message, tone = "info") {
  const region = $("#toast-region");
  region.textContent = message;
  region.dataset.tone = tone;
  region.classList.add("is-visible");
  window.clearTimeout(notify.timeout);
  notify.timeout = window.setTimeout(() => region.classList.remove("is-visible"), tone === "error" ? 9000 : 4500);
}

function storageBanner(collections) {
  return Object.entries(collections).map(([name, result]) => {
    const { label } = COLLECTIONS[name];
    if (result.status === "unavailable") return name === "scenarios" ? '<div class="banner" role="alert"><div><strong>Browser storage is unavailable</strong><p>You can use the app, but nothing can be saved. Allow site data for this page, then reload.</p></div></div>' : "";
    if (!result.rejected.length && !result.hasRecovery) return "";
    const detail = result.status === "corrupt" ? `Your ${label} could not be read because the stored data is damaged.` : result.rejected.length ? `${result.rejected.length} of your ${label} could not be read. The rest are still available.` : `Some unreadable ${label} were set aside when you last saved.`;
    return `<div class="banner" role="alert"><div><strong>Some saved data needs attention</strong><p>${detail} Nothing has been deleted. Download a copy before removing it.</p></div><div class="row">${button("Download copy", "download-unreadable", { data: { name } })}${button("Remove unreadable data", "discard-unreadable", { data: { name }, tone: "danger-outline" })}</div></div>`;
  }).join("");
}

function subLabel(ctx) {
  const { view, parts } = ctx.route;
  if (!parts.length) return "";
  if (view === "recommend") return { review: "Review", results: "Shortlist" }[parts[0]] ?? "";
  if (view === "materials") return parts[0] === "new" ? "Add material" : parts[0] === "edit" ? "Edit material" : ctx.catalog.find((item) => item.id === parts[0])?.name ?? "Not found";
  if (view === "evidence") return parts[0] !== "source" ? "" : parts[1] === "edit" ? "Edit source" : "Add source";
  return ctx.work?.name ?? (view === "scenarios" ? "Not found" : "");
}

function render() {
  const ctx = context();
  // Keep keyboard focus and caret in place when a control causes its own page to re-render.
  const active = app.contains(document.activeElement) ? document.activeElement : null;
  const focus = active?.id ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;
  let html;
  try {
    html = VIEWS[ctx.route.view](ctx);
  } catch (error) {
    console.error(error);
    html = `<h1 tabindex="-1">This page could not be shown</h1><p>Your saved data has not been changed. Reload the page, or go back to the overview.</p><p class="muted">${esc(error.message)}</p>`;
  }
  $("#storage-banner").innerHTML = storageBanner(ctx.collections);
  app.innerHTML = html;
  if (focus) {
    const target = document.getElementById(focus.id);
    target?.focus({ preventScroll: true });
    try { if (focus.start != null) target?.setSelectionRange(focus.start, focus.end); } catch { /* Not a text control. */ }
  }
  const page = PAGES[ctx.route.view];
  const sub = subLabel(ctx);
  $("#breadcrumb").innerHTML = `<li><a href="#dashboard">Workspace</a></li>${sub ? `<li><a href="#${ctx.route.view}">${esc(page)}</a></li><li aria-current="page">${esc(sub)}</li>` : `<li aria-current="page">${esc(page)}</li>`}`;
  document.title = `${sub ? `${sub} · ` : ""}${page} — Shelfwise`;
  for (const item of document.querySelectorAll(".nav-link")) {
    if (item.dataset.page === ctx.route.view) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
}

function setMenu(open) {
  document.body.classList.toggle("menu-open", open);
  $("#menu-toggle").setAttribute("aria-expanded", String(open));
  if (open) $(".nav-link")?.focus();
}

// Load the right values into a form when its route opens; keep typed values while it stays open.
function prepareForms(route) {
  const hash = `${route.view}/${route.parts.join("/")}`;
  if (route.view === "materials" && ["new", "edit"].includes(route.parts[0])) {
    if (state.materialForm.key !== hash) {
      const existing = read("materials").items.find((item) => item.id === route.parts[1]);
      state.materialForm = { key: hash, values: existing ? materialToForm(existing) : { scope: [] }, errors: {} };
    }
  } else state.materialForm = { key: null, values: {}, errors: {} };
  if (route.view === "evidence" && route.parts[0] === "source") {
    if (state.sourceForm.key !== hash) {
      const existing = route.parts[1] === "edit" ? read("sources").items.find((item) => item.id === route.parts[2]) : null;
      state.sourceForm = { key: hash, values: existing ?? { materialId: route.parts[1] === "new" ? route.parts[2] : "", covers: [] }, errors: {} };
    }
  } else state.sourceForm = { key: null, values: {}, errors: {} };
}

function onRoute(initial = false) {
  const route = parseRoute(location.hash);
  if (!route.known) history.replaceState(null, "", "#dashboard");
  if (route.view === "recommend" && route.parts[0] === "review" && !validateProfile(state.form.values).valid) {
    history.replaceState(null, "", "#recommend");
    route.parts = [];
  }
  if (route.view !== state.route.view) state.filters.planner.status = "";
  state.route = route;
  prepareForms(route);
  setMenu(false);
  if ($("#toast-region").dataset.tone === "error") $("#toast-region").classList.remove("is-visible");
  render();
  if (!initial) {
    window.scrollTo(0, 0);
    app.querySelector("h1")?.focus({ preventScroll: true });
  }
}

function go(hash) {
  if (location.hash === hash) onRoute();
  else location.hash = hash;
}

/* ---------- Workflows ---------- */

const EXAMPLES = {
  "Fresh fruit": { commodity: "Example mango", form: "Whole / unprocessed", respirationRate: "24", shelfLifeDays: "10", temperatureC: "12", relativeHumidity: "85", storage: "Refrigerated" },
  "Fresh vegetables": { commodity: "Example okra", form: "Whole / unprocessed", shelfLifeDays: "7", temperatureC: "10", relativeHumidity: "90", storage: "Refrigerated" },
  "Fresh-cut produce": { commodity: "Example cut papaya", form: "Fresh-cut / prepared", shelfLifeDays: "4", temperatureC: "5", relativeHumidity: "90", storage: "Refrigerated" },
  "Dry staples": { commodity: "Example millet grain", form: "Dried", shelfLifeDays: "90", temperatureC: "28", relativeHumidity: "65", storage: "Ambient" },
  "Oil-rich foods": { commodity: "Example roasted groundnut", form: "Cooked / processed", shelfLifeDays: "60", temperatureC: "28", relativeHumidity: "65", storage: "Ambient" },
  "Other food": { commodity: "Example food product", form: "Other", shelfLifeDays: "30", temperatureC: "25", relativeHumidity: "60", storage: "Ambient" },
};

const openForm = (values = {}, editingId = null) => {
  state.form = { values, errors: {}, editingId };
  go("#recommend");
};

function comparisonRecord(ids, origin) {
  return ids.length ? { materialIds: ids, origin, savedAt: new Date().toISOString() } : null;
}

// Saves the current recommendation as a scenario. Returns its id, or null if cancelled or not saved.
async function saveDraft({ overwrite = false, chosen = false, startPlan = false } = {}) {
  const work = context().draftWork;
  if (!work) return null;
  const { profile, compareIds, editingId, planMaterialId } = state.draft;
  const comparison = comparisonRecord(work.compareIds, chosen || compareIds ? "user" : "default");
  const planId = startPlan ? planMaterialFor(work)?.id : planMaterialId;
  const snapshots = snapshotMaterials([...work.compareIds, planId], work.catalog);
  let id;
  if (overwrite && editingId) {
    const saved = updateScenario(editingId, (scenario) => ({
      ...scenario, profile, updatedAt: null,
      comparison: chosen || compareIds ? comparison : scenario.comparison,
      plan: planId ? selectPlanMaterial(scenario.plan, planId) : scenario.plan,
      materialSnapshots: [...scenario.materialSnapshots.filter((old) => !snapshots.some((item) => item.id === old.id)), ...snapshots],
    }));
    if (!saved) return null;
    id = saved.id;
  } else {
    const name = await askUser({ title: "Save scenario", message: "Saved in this browser only.", confirmLabel: "Save", input: { label: "Scenario name", value: profile.commodity } });
    if (!name) return null;
    const scenario = createScenario({ name, profile, comparison, materialSnapshots: snapshots, plan: planId ? selectPlanMaterial(null, planId) : null });
    if (!write("scenarios", [scenario, ...read("scenarios").items])) return null;
    id = scenario.id;
  }
  delete state.pending[id];
  state.draft = null;
  state.form = { values: {}, errors: {}, editingId: null };
  saveSession();
  notify("Scenario saved on this device.");
  return id;
}

function setCompared(work, ids) {
  if (work.key === "materials") state.looseIds = ids;
  else if (work.key === "draft") state.draft.compareIds = ids;
  else state.pending[work.key] = ids;
  saveSession();
  render();
}

function reportFor(key) {
  const ctx = context();
  const work = buildWork(key, ctx.scenarios, ctx.catalog);
  if (!work?.profile) throw new Error("That scenario is no longer available.");
  const planMaterial = planMaterialFor(work);
  const ids = work.compareIds;
  return buildReport(work.profile, work.recommendation, mapGuidance(work.profile, work.recommendation), ids, {
    scenario: work.scenario, sources: ctx.sources,
    comparison: buildComparison(work.profile, ids, work.catalog, ctx.sources),
    wouldChange: ids.length >= MIN_COMPARED ? whatWouldChange(work.profile, ids, work.catalog) : null,
    plan: planMaterial ? planView(work.profile, planMaterial, work.scenario?.plan, ctx.sources) : null, planMaterial,
  });
}

function exportSafely(build, format, name) {
  try {
    downloadReport(build(), format, name);
    notify("Download started.");
  } catch (error) { notify(`Could not export: ${error.message}`, "error"); }
}

function planItem(itemId, change) {
  const ctx = context();
  const { work, planMaterial } = ctx;
  if (!work?.scenario || !planMaterial) return null;
  const item = planView(work.profile, planMaterial, work.scenario.plan, ctx.sources).items.find((entry) => entry.id === itemId);
  if (!item) return null;
  return updateScenario(work.key, (scenario) => {
    const plan = updatePlanItem(scenario.plan, planMaterial.id, item, change);
    return withPlan(scenario, plan, planMaterial.id, work.catalog);
  });
}

function withPlan(scenario, plan, materialId, catalog) {
  const added = snapshotMaterials([materialId], catalog).filter((item) => !scenario.materialSnapshots.some((old) => old.id === item.id));
  return { ...scenario, plan, updatedAt: plan.updatedAt, materialSnapshots: [...scenario.materialSnapshots, ...added] };
}

const ACTIONS = {
  start: () => openForm(),
  "demo-profile": ({ category }) => openForm({ priorities: ["barrier", "performance"], transport: "Standard", category, ...(EXAMPLES[category] ?? EXAMPLES["Other food"]) }, state.route.view === "recommend" ? state.form.editingId : null),
  generate() {
    const { values, editingId } = state.form;
    if (!validateProfile(values).valid) return go("#recommend");
    const previous = editingId ? read("scenarios").items.find((scenario) => scenario.id === editingId) : null;
    state.draft = { profile: normalizeProfile(values), compareIds: previous?.comparison?.origin === "user" ? previous.comparison.materialIds : null, planMaterialId: null, editingId: previous?.id ?? null };
    saveSession();
    go("#recommend/results");
  },
  "focus-field": ({ target }) => document.getElementById(target)?.focus(),
  "open-compare-draft": () => go("#compare/draft"),
  async "save-draft"() { const id = await saveDraft(); if (id) go(`#scenarios/${id}`); },
  async "save-draft-over"() { const id = await saveDraft({ overwrite: true }); if (id) go(`#scenarios/${id}`); },
  async "save-draft-plan"() { const id = await saveDraft({ startPlan: true }); if (id) go(`#planner/${id}`); },
  "export-report": ({ format, key }) => exportSafely(() => reportFor(key), format, "shelfwise-report"),
  "export-plan": ({ format }) => exportSafely(() => {
    const ctx = context();
    return buildPlanExport(ctx.work.profile, ctx.planMaterial, planView(ctx.work.profile, ctx.planMaterial, ctx.work.scenario?.plan, ctx.sources), ctx.work.scenario, ctx.sources);
  }, format, "shelfwise-validation-plan"),
  print: () => window.print(),

  "clear-filters": ({ page }) => { state.filters[page] = emptyFilters()[page]; render(); },
  "filter-plan": ({ status }) => { state.filters.planner.status = status; render(); },
  "clear-picks": () => { state.libraryPicks = []; saveSession(); render(); },
  "compare-picks": () => { state.looseIds = [...state.libraryPicks]; state.libraryPicks = []; saveSession(); go("#compare/materials"); },
  "add-to-compare": ({ id }) => {
    if (state.libraryPicks.includes(id)) notify("Already selected. Choose another material, then open Compare lab.");
    else if (state.libraryPicks.length >= MAX_COMPARED) return notify(`You can compare up to ${MAX_COMPARED} materials. Clear one in the library first.`, "error");
    else { state.libraryPicks.push(id); saveSession(); notify("Added. Select at least two materials, then open Compare lab."); }
    go("#materials");
  },

  "remove-compared": ({ id }) => { const { work } = context(); setCompared(work, work.compareIds.filter((item) => item !== id)); },
  "revert-comparison": () => { const { work } = context(); delete state.pending[work.key]; state.useLive.clear(); render(); },
  "use-live-material": ({ id }) => { const { work } = context(); state.useLive.add(`${work.key}/${id}`); render(); },
  async "save-comparison"() {
    const { work } = context();
    if (work.key === "draft") {
      const id = await saveDraft({ chosen: true, overwrite: Boolean(state.draft.editingId) });
      if (id) go(`#compare/${id}`);
      return;
    }
    const ids = work.compareIds;
    const saved = updateScenario(work.key, (scenario) => {
      const comparison = comparisonRecord(ids, "user");
      const snapshots = snapshotMaterials([...ids, scenario.plan?.materialId], work.catalog);
      return { ...scenario, comparison, updatedAt: comparison.savedAt, materialSnapshots: snapshots };
    });
    if (!saved) return;
    delete state.pending[work.key];
    state.useLive.clear();
    notify("Comparison saved with this scenario.");
    render();
  },
  "plan-material": ({ id }) => {
    const { work } = context();
    if (selectPlan(work, id)) go(`#planner/${work.key}`);
  },

  "edit-scenario": ({ id }) => {
    const scenario = read("scenarios").items.find((item) => item.id === id);
    if (scenario) openForm({ ...scenario.profile }, id);
  },
  async "rename-scenario"({ id }) {
    const scenario = read("scenarios").items.find((item) => item.id === id);
    const name = scenario && await askUser({ title: "Rename scenario", message: "The product profile does not change.", confirmLabel: "Rename", input: { label: "Scenario name", value: scenario.name } });
    if (name && updateScenario(id, (item) => ({ ...item, name, updatedAt: null }))) { notify("Scenario renamed."); render(); }
  },
  "duplicate-scenario": ({ id }) => {
    const scenarios = read("scenarios").items;
    const scenario = scenarios.find((item) => item.id === id);
    if (!scenario) return;
    const copy = duplicateScenario(scenario);
    if (write("scenarios", [copy, ...scenarios])) { notify("Duplicated with its comparison. Validation progress starts fresh."); go(`#scenarios/${copy.id}`); }
  },
  async "delete-scenario"({ id }) {
    const scenario = read("scenarios").items.find((item) => item.id === id);
    if (!scenario || !await askUser({ title: `Delete “${scenario.name}”?`, message: "This removes its profile, comparison, and validation notes from this browser. It cannot be undone.", confirmLabel: "Delete scenario", danger: true })) return;
    if (!write("scenarios", read("scenarios").items.filter((item) => item.id !== id))) return;
    delete state.pending[id];
    if (state.form.editingId === id) state.form.editingId = null;
    if (state.draft?.editingId === id) { state.draft.editingId = null; saveSession(); }
    notify("Scenario deleted.");
    go("#scenarios");
  },

  async "delete-material"({ id }) {
    const material = read("materials").items.find((item) => item.id === id);
    const linked = read("sources").items.filter((source) => source.materialId === id).length;
    if (!material || !await askUser({ title: `Delete “${material.name}”?`, message: `This removes the record${linked ? ` and its ${linked} source citation${linked === 1 ? "" : "s"}` : ""}. Scenarios saved with it keep their own copy. It cannot be undone.`, confirmLabel: "Delete material", danger: true })) return;
    if (!write("materials", read("materials").items.filter((item) => item.id !== id))) return;
    if (linked) write("sources", read("sources").items.filter((source) => source.materialId !== id));
    state.libraryPicks = state.libraryPicks.filter((item) => item !== id);
    state.looseIds = state.looseIds.filter((item) => item !== id);
    saveSession();
    notify("Material deleted.");
    go("#materials");
  },
  async "delete-source"({ id }) {
    const source = read("sources").items.find((item) => item.id === id);
    if (!source || !await askUser({ title: "Remove this source?", message: `“${source.title}” will be removed from this browser. It cannot be undone.`, confirmLabel: "Remove source", danger: true })) return;
    if (write("sources", read("sources").items.filter((item) => item.id !== id))) { notify("Source removed."); render(); }
  },

  "download-unreadable": ({ name }) => {
    const { key, normalize } = COLLECTIONS[name];
    try { downloadText(exportUnreadable(local, key, normalize), `shelfwise-unreadable-${name}.json`, "application/json"); } catch (error) { notify(`Could not download: ${error.message}`, "error"); }
  },
  async "discard-unreadable"({ name }) {
    const { key, normalize, label } = COLLECTIONS[name];
    if (!await askUser({ title: "Remove unreadable data?", message: `This permanently removes the damaged ${label}. Readable records are kept. Download a copy first if you may need it.`, confirmLabel: "Remove data", danger: true })) return;
    const result = discardUnreadable(local, key, normalize);
    notify(result.ok ? "Unreadable data removed." : `Could not remove it: ${result.error}`, result.ok ? "info" : "error");
    render();
  },
};

function selectPlan(work, materialId) {
  if (!work.scenario) { state.draft.planMaterialId = materialId; saveSession(); return true; }
  return Boolean(updateScenario(work.key, (scenario) => withPlan(scenario, selectPlanMaterial(scenario.plan, materialId), materialId, work.catalog)));
}

const CHANGES = {
  "compare-source": (key) => {
    // Library picks follow the user into the scenario they choose, as an unsaved change.
    if (state.route.parts[0] === "materials" && key !== "materials" && state.looseIds.length >= MIN_COMPARED) {
      if (key === "draft") state.draft.compareIds = [...state.looseIds];
      else state.pending[key] = [...state.looseIds];
      saveSession();
      notify("Your selected materials were carried over. Save to keep them.");
    }
    go(`#compare/${key}`);
  },
  "planner-source": (key) => go(`#planner/${key}`),
  "planner-material": (id) => { if (id && selectPlan(context().work, id)) render(); },
};

/* ---------- Forms and events ---------- */

function formValues(form) {
  const data = new FormData(form);
  const values = Object.fromEntries(data.entries());
  // Only checkbox groups are lists; the library filter also has a single-choice "scope" select.
  for (const { name } of form.querySelectorAll('input[type="checkbox"]')) values[name] = data.getAll(name);
  return values;
}

function showErrors(target, errors) {
  target.errors = errors;
  render();
  const first = app.querySelector('[aria-invalid="true"]');
  first?.focus();
  notify("Some fields need attention.", "error");
}

const FORMS = {
  "profile-form"(form) {
    const values = formValues(form);
    state.form.values = values;
    const { valid, errors } = validateProfile(values);
    if (!valid) return showErrors(state.form, errors);
    state.form.errors = {};
    go("#recommend/review");
  },
  "material-form"(form) {
    const values = formValues(form);
    state.materialForm.values = values;
    const { valid, errors, record } = validateMaterial(values);
    if (!valid) return showErrors(state.materialForm, errors);
    const items = read("materials").items;
    const existing = items.find((item) => item.id === form.dataset.id);
    const now = new Date().toISOString();
    const material = normalizeMaterial({ ...record, id: existing?.id ?? createId("user"), createdAt: existing?.createdAt ?? now, updatedAt: now });
    if (!write("materials", existing ? items.map((item) => (item.id === existing.id ? material : item)) : [...items, material])) return;
    notify(existing ? "Material updated." : "Material added as user-entered and unverified.");
    go(`#materials/${material.id}`);
  },
  "source-form"(form) {
    const values = formValues(form);
    state.sourceForm.values = values;
    const { valid, errors, source } = validateSource(values);
    if (!valid) return showErrors(state.sourceForm, errors);
    const items = read("sources").items;
    const existing = items.find((item) => item.id === form.dataset.id);
    const now = new Date().toISOString();
    const record = normalizeSource({ ...source, id: existing?.id ?? createId("src"), createdAt: existing?.createdAt ?? now, updatedAt: now });
    if (!write("sources", existing ? items.map((item) => (item.id === existing.id ? record : item)) : [record, ...items])) return;
    notify("Source saved as cited, not reviewed.");
    go("#evidence");
  },
};

const FORM_STATE = { "profile-form": "form", "material-form": "materialForm", "source-form": "sourceForm" };

function applyFilter(form) {
  const page = form.dataset.filter;
  Object.assign(state.filters[page], formValues(form));
  $("#list-region").innerHTML = REGIONS[page](context());
}

document.addEventListener("click", (event) => {
  if (event.target.closest(".skip-link")) {
    event.preventDefault();
    $("#main-content").focus();
    return;
  }
  if (event.target.closest("#menu-toggle")) return setMenu(!document.body.classList.contains("menu-open"));
  if (event.target.closest("#menu-shade")) return setMenu(false);
  // Clicking the page you are already on does not change the hash, so the menu must be closed here.
  if (event.target.closest(".nav-link")) setMenu(false);
  const control = event.target.closest("[data-action]");
  if (control) ACTIONS[control.dataset.action]?.({ ...control.dataset });
});

document.addEventListener("submit", (event) => {
  if (event.target.dataset.filter) { event.preventDefault(); applyFilter(event.target); return; }
  const handler = FORMS[event.target.id];
  if (handler) { event.preventDefault(); handler(event.target); }
});

let noteTimer;
document.addEventListener("input", (event) => {
  const { target } = event;
  const form = target.closest("form");
  if (form?.dataset.filter) return applyFilter(form);
  if (FORM_STATE[form?.id]) state[FORM_STATE[form.id]].values = formValues(form);
  if (target.dataset.planNote) {
    const saved = planItem(target.dataset.planNote, { note: target.value });
    target.nextElementSibling.textContent = target.value;
    if (saved) {
      window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => notify("Note saved."), 900);
    }
  }
});

document.addEventListener("change", (event) => {
  const { target } = event;
  if (target.dataset.change) return CHANGES[target.dataset.change](target.value);
  if (target.dataset.planStatus) {
    if (planItem(target.dataset.planStatus, { status: target.value })) notify("Status saved. This is your own record, not verification.");
    render();
    return;
  }
  if (["compare-material", "lab-pick"].includes(target.name)) {
    const ctx = context();
    const work = target.name === "lab-pick" ? ctx.work : ctx.draftWork;
    setCompared(work, target.checked ? [...work.compareIds, target.value].slice(0, MAX_COMPARED) : work.compareIds.filter((id) => id !== target.value));
    return;
  }
  if (target.name === "library-pick") {
    state.libraryPicks = target.checked ? [...state.libraryPicks, target.value].slice(0, MAX_COMPARED) : state.libraryPicks.filter((id) => id !== target.value);
    saveSession();
    const ctx = context();
    $("#library-bar").innerHTML = libraryBar(ctx);
    $("#list-region").innerHTML = materialsRegion(ctx);
    document.getElementById(target.id)?.focus({ preventScroll: true });
    return;
  }
  if (target.id === "f-category") render(); // Adds or removes the respiration field.
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("menu-open")) {
    setMenu(false);
    $("#menu-toggle").focus();
  }
});

window.addEventListener("hashchange", () => onRoute());
// Another tab saved something: refresh, unless the user is typing here.
window.addEventListener("storage", () => { if (!document.activeElement?.closest("#app form, #app textarea")) render(); });

restoreSession();
onRoute(true);
