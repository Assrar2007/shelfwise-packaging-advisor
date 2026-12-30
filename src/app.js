import { materials } from "./data/materials.js";
import { recommend } from "./lib/recommendation.js";
import { mapGuidance, compareScenarios } from "./lib/scenarios.js";
import { buildReport, downloadReport } from "./lib/report.js";
import { isProduceProfile, validateProfile } from "./lib/profile.js";

const app = document.querySelector("#app");
const pageLabel = document.querySelector("#page-label");
const toastRegion = document.querySelector("#toast-region");
const STORAGE_KEY = "shelfwise-scenarios-v1";
const navLabels = { dashboard: "Overview", recommend: "New recommendation", materials: "Material library", scenarios: "Scenarios" };

let activeView = "dashboard";
let formPhase = "edit";
let currentProfile = null;
let currentRecommendation = null;
let compareOpen = false;
let selectedMaterialIds = [];

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);
const selected = (value, expected) => value === expected ? " selected" : "";
const checked = (values, expected) => values?.includes(expected) ? " checked" : "";

function readScenarios() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch (error) {
    notify(`Saved scenarios could not be read: ${error.message}`);
    return [];
  }
}

function writeScenarios(scenarios) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scenarios));
    return true;
  } catch (error) {
    notify(`Scenario could not be saved: ${error.message}`);
    return false;
  }
}

function notify(message) {
  toastRegion.textContent = message;
  toastRegion.classList.add("is-visible");
  window.clearTimeout(notify.timeout);
  notify.timeout = window.setTimeout(() => toastRegion.classList.remove("is-visible"), 4200);
}

function setView(view) {
  activeView = navLabels[view] ? view : "dashboard";
  if (location.hash !== `#${activeView}`) history.pushState(null, "", `#${activeView}`);
  pageLabel.textContent = navLabels[activeView];
  document.querySelectorAll(".nav-link").forEach((link) => {
    const active = link.dataset.view === activeView;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  render();
  window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function recentScenarios() {
  const saved = readScenarios();
  if (!saved.length) return `<div class="empty-card"><span class="empty-icon">◷</span><div><strong>No saved scenarios yet</strong><p>Save a profile after generating its shortlist to keep it here.</p></div><button class="button button-small" data-action="start">Create first scenario <span aria-hidden="true">→</span></button></div>`;
  return `<div class="recent-list">${saved.slice(0, 3).map((item, index) => `<button class="recent-item" data-load="${index}"><span class="recent-icon">${escapeHtml(item.profile.commodity.slice(0, 1).toUpperCase())}</span><span class="recent-copy"><strong>${escapeHtml(item.profile.commodity)}</strong><small>${escapeHtml(item.profile.category)} · ${escapeHtml(item.profile.shelfLifeDays)} day target</small></span><span class="recent-arrow" aria-hidden="true">↗</span></button>`).join("")}</div>`;
}

function dashboard() {
  return `<section class="hero">
    <div class="hero-copy"><div class="eyebrow"><span class="eyebrow-line"></span> YOUR PACKAGING DECISION WORKSPACE</div>
      <h1>Better packaging<br>starts with <em>better questions.</em></h1>
      <p>Explore material options for your food product, understand the trade-offs, and see exactly what still needs validation.</p>
      <div class="hero-actions"><button class="button button-primary" data-action="start">Start a recommendation <span aria-hidden="true">→</span></button><button class="button button-text" data-view="materials">Explore materials <span aria-hidden="true">↗</span></button></div>
      <div class="hero-caption"><span class="tiny-shield" aria-hidden="true">✓</span> Ministry of Food Processing Industries · advisory prototype</div>
    </div>
    <div class="hero-art" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="art-leaf leaf-one"></div><div class="art-leaf leaf-two"></div><div class="art-fruit"></div><div class="art-stem"></div><span class="art-note note-one">PRODUCT<br><b>+ PURPOSE</b></span><span class="art-note note-two">MATERIAL<br><b>+ EVIDENCE</b></span><span class="art-index">01 / 04</span></div>
  </section>
  <section class="stat-strip" aria-label="Workspace data status"><div><span class="stat-number">07</span><span class="stat-label">illustrative material structures</span></div><div><span class="stat-number">03</span><span class="stat-label">evidence gaps called out</span></div><div><span class="stat-number">0</span><span class="stat-label">verified material datasets</span></div><span class="strip-note"><i></i> Clear about what we don't know</span></section>
  <section class="dashboard-grid"><div class="section-panel recent-panel"><div class="section-heading"><div><span class="eyebrow">YOUR WORK</span><h2>Recent scenarios</h2></div><button class="button button-text" data-view="scenarios">View scenarios <span aria-hidden="true">→</span></button></div>${recentScenarios()}</div>
    <div class="section-panel how-panel"><div class="section-heading"><div><span class="eyebrow">A CLEARER PROCESS</span><h2>How Shelfwise works</h2></div><span class="how-number">01—03</span></div><div class="steps"><div class="step"><span>01</span><div><strong>Describe the product</strong><p>Share what you know. Missing measurements stay visible.</p></div></div><div class="step"><span>02</span><div><strong>Compare, don't guess</strong><p>See a ranked shortlist and the reasoning behind it.</p></div></div><div class="step"><span>03</span><div><strong>Validate before use</strong><p>Bring data gaps to a packaging trial or technical review.</p></div></div></div></div>
  </section>
  <section class="category-section"><div class="section-heading"><div><span class="eyebrow">START WITH A PRODUCT</span><h2>Common use cases</h2></div><span class="subtle-note">A starting point, not a compatibility claim</span></div><div class="category-grid">
    <button class="category-card" data-category="Fresh fruit"><span class="category-icon produce-icon">✳</span><strong>Fresh produce</strong><small>Breathability · moisture · MAP questions</small><span class="category-arrow">↗</span></button>
    <button class="category-card" data-category="Dry staples"><span class="category-icon grain-icon">❋</span><strong>Dry staples</strong><small>Humidity · aroma · handling</small><span class="category-arrow">↗</span></button>
    <button class="category-card" data-category="Oil-rich foods"><span class="category-icon oil-icon">◌</span><strong>Oil-rich foods</strong><small>Oil contact · light · oxidation factors</small><span class="category-arrow">↗</span></button>
    <button class="category-card" data-category="Other food"><span class="category-icon other-icon">⌁</span><strong>Other food products</strong><small>Build a profile around your product</small><span class="category-arrow">↗</span></button>
  </div></section>
  <div class="evidence-banner"><span class="evidence-icon">i</span><div><strong>Evidence, assumptions, and unknowns—kept separate.</strong><p>The catalog contains only clearly labeled illustrative entries. It has no verified OTR/WVTR, thickness, price, food-contact, or sustainability data. Recommendations are decision-support prompts—not safety, shelf-life, or regulatory conclusions.</p></div><button class="button button-text" data-view="materials">See data status <span aria-hidden="true">→</span></button></div>`;
}

function inputField({ name, label, unit, value = "", placeholder = "", min, max, step, help, type = "number", required = false, error = "" }) {
  return `<label class="field${error ? " field-error" : ""}"><span class="field-label">${label}${required ? ' <b aria-hidden="true">*</b>' : ""}${unit ? `<span class="field-unit">${unit}</span>` : ""}</span><input name="${name}" type="${type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}"${min !== undefined ? ` min="${min}"` : ""}${max !== undefined ? ` max="${max}"` : ""}${step ? ` step="${step}"` : ""}${required ? " required" : ""} aria-describedby="${name}-help${error ? ` ${name}-error` : ""}"><span class="field-help" id="${name}-help">${help}</span>${error ? `<span class="field-error-text" id="${name}-error">${escapeHtml(error)}</span>` : ""}</label>`;
}

function profileForm(errors = {}) {
  const profile = currentProfile ?? {};
  const produce = isProduceProfile(profile);
  return `<section class="page-intro"><div class="eyebrow"><span class="eyebrow-line"></span> NEW DECISION</div><h1>Let's understand<br><em>what you're packaging.</em></h1><p>Start with what you know. Optional measurements can stay blank—we'll make their absence visible.</p></section>
  <div class="form-layout"><form id="profile-form" novalidate>
    <section class="form-card"><div class="form-section-heading"><span class="form-step">01</span><div><h2>Product profile</h2><p>Basic product information and measured properties.</p></div><span class="required-note">* Required</span></div>
      <div class="form-grid">
        ${inputField({ name: "commodity", label: "Commodity / product name", type: "text", value: profile.commodity, placeholder: "e.g. Alphonso mango", help: "Use the name you use for this product.", required: true, error: errors.commodity })}
        <label class="field${errors.category ? " field-error" : ""}"><span class="field-label">Product category <b aria-hidden="true">*</b></span><select name="category" required><option value="">Choose a category</option>${["Fresh fruit", "Fresh vegetables", "Fresh-cut produce", "Dry staples", "Oil-rich foods", "Other food"].map((option) => `<option${selected(profile.category, option)}>${option}</option>`).join("")}</select><span class="field-help">Fresh produce shows optional respiration and provisional MAP guidance.</span>${errors.category ? `<span class="field-error-text">${escapeHtml(errors.category)}</span>` : ""}</label>
        <label class="field${errors.form ? " field-error" : ""}"><span class="field-label">Product form <b aria-hidden="true">*</b></span><select name="form" required><option value="">Choose a product form</option>${["Whole / unprocessed", "Fresh-cut / prepared", "Dried", "Powder / flour", "Liquid / paste", "Cooked / processed", "Other"].map((option) => `<option${selected(profile.form, option)}>${option}</option>`).join("")}</select><span class="field-help">Describe the product as it will be packed.</span>${errors.form ? `<span class="field-error-text">${escapeHtml(errors.form)}</span>` : ""}</label>
        ${inputField({ name: "moisturePercent", label: "Moisture content", unit: "% wet basis", value: profile.moisturePercent, min: 0, max: 100, step: "any", help: "Optional. Add a measured value if available.", error: errors.moisturePercent })}
        ${inputField({ name: "fatPercent", label: "Oil / fat content", unit: "%", value: profile.fatPercent, min: 0, max: 100, step: "any", help: "Optional. Used only as a screening factor.", error: errors.fatPercent })}
        ${inputField({ name: "ph", label: "pH", unit: "pH", value: profile.ph, min: 0, max: 14, step: "any", help: "Optional. No acidity compatibility data is available.", error: errors.ph })}
        ${produce ? inputField({ name: "respirationRate", label: "Respiration rate", unit: "mg CO₂ / kg·h", value: profile.respirationRate, min: 0, max: 10000, step: "any", help: "Optional measured value. Record temperature and test method separately.", error: errors.respirationRate }) : ""}
      </div>
      ${produce ? `<div class="inline-note"><span aria-hidden="true">↗</span><p>Fresh-produce MAP guidance stays provisional. Respiration alone cannot establish an atmosphere or film specification.</p></div>` : ""}
    </section>
    <section class="form-card"><div class="form-section-heading"><span class="form-step">02</span><div><h2>Storage &amp; journey</h2><p>Conditions and handling shape the packaging conversation.</p></div></div>
      <div class="form-grid">
        ${inputField({ name: "shelfLifeDays", label: "Target shelf life", unit: "days", value: profile.shelfLifeDays, min: 1, max: 730, help: "Your target—not a predicted result.", required: true, error: errors.shelfLifeDays })}
        ${inputField({ name: "temperatureC", label: "Storage temperature", unit: "°C", value: profile.temperatureC, min: -30, max: 60, step: "any", help: "Enter the intended storage temperature.", required: true, error: errors.temperatureC })}
        ${inputField({ name: "relativeHumidity", label: "Relative humidity", unit: "% RH", value: profile.relativeHumidity, min: 0, max: 100, step: "any", help: "Enter the expected storage humidity.", required: true, error: errors.relativeHumidity })}
        <label class="field${errors.transport ? " field-error" : ""}"><span class="field-label">Transport conditions <b aria-hidden="true">*</b></span><select name="transport" required><option value="">Choose conditions</option>${["Gentle", "Standard", "Rough"].map((option) => `<option${selected(profile.transport, option)}>${option}</option>`).join("")}</select><span class="field-help">A qualitative handling description; no drop-test data is available.</span>${errors.transport ? `<span class="field-error-text">${escapeHtml(errors.transport)}</span>` : ""}</label>
        <label class="field${errors.storage ? " field-error" : ""}"><span class="field-label">Storage type <b aria-hidden="true">*</b></span><select name="storage" required><option value="">Choose storage type</option>${["Ambient", "Refrigerated", "Frozen", "Controlled atmosphere", "Other"].map((option) => `<option${selected(profile.storage, option)}>${option}</option>`).join("")}</select><span class="field-help">This prototype does not certify storage conditions.</span>${errors.storage ? `<span class="field-error-text">${escapeHtml(errors.storage)}</span>` : ""}</label>
      </div>
    </section>
    <section class="form-card"><div class="form-section-heading"><span class="form-step">03</span><div><h2>What matters most?</h2><p>Unverified preferences are flagged—not treated as sourced facts.</p></div><span class="optional-tag">OPTIONAL</span></div>
      <div class="priority-grid">${[["barrier", "Barrier performance", "Moisture / gas protection"], ["performance", "Handling strength", "Transport resilience"], ["cost", "Lower cost", "No verified prices"], ["recyclability", "Recyclability", "No local evidence"], ["local", "Local availability", "No supplier data"]].map(([id, title, subtitle]) => `<label class="priority-choice"><input type="checkbox" name="priorities" value="${id}"${checked(profile.priorities, id)}><span class="fake-check" aria-hidden="true">✓</span><span><strong>${title}</strong><small>${subtitle}</small></span></label>`).join("")}</div>
    </section>
    <div class="form-actions"><button type="button" class="button button-text" data-action="demo-profile">Load explicit demo profile</button><span class="form-action-spacer"></span><button type="submit" class="button button-primary">Review product profile <span aria-hidden="true">→</span></button></div>
  </form><aside class="form-aside"><div class="aside-sticky"><span class="aside-mark">✳</span><span class="eyebrow">WHAT TO EXPECT</span><h3>A useful shortlist,<br>not a false certainty.</h3><ul><li>Multiple structures, ranked by a transparent demo heuristic</li><li>Missing and unverified data called out before you act</li><li>Trade-offs plus questions to take to a packaging trial</li></ul><div class="aside-warning"><strong>Not food-safety advice</strong><p>Material suitability, shelf life, regulatory status, and safety require qualified review and validation.</p></div></div></aside></div>`;
}

function profileSummary(profile) {
  const entries = [
    ["Product", `${profile.commodity} · ${profile.category} · ${profile.form}`],
    ["Measured inputs", `Moisture ${profile.moisturePercent || "not supplied"}% · Fat ${profile.fatPercent || "not supplied"}% · pH ${profile.ph || "not supplied"}${isProduceProfile(profile) ? ` · Respiration ${profile.respirationRate || "not supplied"} mg CO₂ / kg·h` : ""}`],
    ["Storage", `${profile.shelfLifeDays} day target · ${profile.temperatureC} °C · ${profile.relativeHumidity}% RH · ${profile.storage}`],
    ["Transport", profile.transport],
  ];
  return `<div class="profile-summary">${entries.map(([label, value]) => `<div><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>`;
}

function reviewPanel() {
  const validation = validateProfile(currentProfile);
  if (!validation.valid) return profileForm(validation.errors);
  return `<section class="page-intro"><div class="eyebrow"><span class="eyebrow-line"></span> CHECK BEFORE RANKING</div><h1>Your product,<br><em>as we understood it.</em></h1><p>Review each entered condition. The app will not fill in missing measurements on your behalf.</p></section><section class="review-card"><div class="section-heading"><div><span class="eyebrow">PROFILE REVIEW</span><h2>${escapeHtml(currentProfile.commodity)}</h2></div><button class="button button-text" data-action="edit-profile">Edit profile</button></div>${profileSummary(currentProfile)}<div class="review-caveat"><span>!</span><div><strong>Illustrative shortlist only</strong><p>None of the catalog’s technical properties are verified. Missing inputs are recorded as gaps, not inferred measurements.</p></div></div><div class="form-actions"><button class="button button-text" data-action="edit-profile">← Back to inputs</button><button class="button button-primary" data-action="generate">Generate explainable shortlist <span aria-hidden="true">→</span></button></div></section>`;
}

function meter(level) {
  return `<span class="level-pill level-${escapeHtml(level)}">${escapeHtml(level)} <small>demo tendency</small></span>`;
}

function recommendationCard(entry, index) {
  const { material, score, reasons, tradeoffs } = entry;
  return `<article class="recommendation-card"><div class="rec-card-top"><span class="rank-badge">0${index + 1}</span><span class="evidence-chip">ILLUSTRATIVE · UNVERIFIED</span><label class="compare-check"><input type="checkbox" name="compare-material" value="${material.id}"${selectedMaterialIds.includes(material.id) ? " checked" : ""} aria-label="Include ${escapeHtml(material.name)} in comparison"><span>Compare</span></label></div><h3>${escapeHtml(material.name)}</h3><p class="material-composition">${escapeHtml(material.composition)}</p><div class="rec-score"><span class="score-number">${score}</span><span><strong>heuristic points</strong><small>relative, not validated performance</small></span><div class="score-track" aria-label="Illustrative heuristic score ${score}"><i style="width:${entry.scorePercent}%"></i></div></div>
      <div class="reason-block"><strong>Why it appears</strong>${reasons.length ? `<ul>${reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}</ul>` : `<p>Limited profile evidence; no strong demo match identified.</p>`}</div>
      <div class="tradeoff-block"><strong>Trade-offs &amp; unknowns</strong><ul>${tradeoffs.map((tradeoff) => `<li>${escapeHtml(tradeoff)}</li>`).join("")}</ul></div>
      <div class="spec-grid"><div><span>Thickness</span><strong>Not supplied</strong></div><div><span>OTR</span><strong>Not supplied</strong><small>test conditions absent</small></div><div><span>WVTR</span><strong>Not supplied</strong><small>test conditions absent</small></div><div><span>Sealability</span><strong>Not verified</strong></div><div><span>Mechanical tests</span><strong>Not supplied</strong></div><div><span>Food contact</span><strong>Not verified</strong></div></div>
      <details class="details-toggle"><summary>View illustrative demo tendencies &amp; evidence</summary><div class="detail-content"><div class="tendency-list">${Object.entries(material.demoTraits).map(([key, value]) => `<div><span>${escapeHtml(key.replace(/([A-Z])/g, " $1").toLowerCase())}</span>${meter(value)}</div>`).join("")}</div><p><strong>Source:</strong> ${escapeHtml(material.source)} · <strong>Review date:</strong> not reviewed</p><p>Demo tendencies are made-up prototype inputs, not measured material data or supplier claims. Obtain grade- and structure-specific technical data.</p></div></details>
    </article>`;
}

function comparisonTable(selectedIds) {
  const entries = currentRecommendation.results.filter((entry) => selectedIds.includes(entry.material.id));
  if (entries.length < 3) return `<div class="inline-note"><span aria-hidden="true">!</span><p>Select at least three options for a meaningful side-by-side comparison. ${entries.length} selected.</p></div>`;
  const rows = [
    ["Composition", (item) => item.material.composition],
    ["Illustrative heuristic points", (item) => `${item.score} (not validated)`],
    ["Thickness", () => "Not supplied"],
    ["OTR", () => "Not supplied · no conditions"],
    ["WVTR", () => "Not supplied · no conditions"],
    ["Sealability / mechanical data", () => "Not supplied / not verified"],
    ["Source / reviewed", (item) => `${item.material.source} · not reviewed`],
    ["Food-contact status", (item) => item.material.foodContact.status],
    ["Cost / sustainability", () => "Not supplied / not substantiated"],
    ["Main trade-off", (item) => item.tradeoffs[0] ?? "Trial required"],
  ];
  return `<div class="comparison-wrap"><table class="comparison-table"><thead><tr><th scope="col">Compare</th>${entries.map((entry, index) => `<th scope="col"><span class="rank-badge">0${index + 1}</span>${escapeHtml(entry.material.name)}</th>`).join("")}</tr></thead><tbody>${rows.map(([label, getter]) => `<tr><th scope="row">${escapeHtml(label)}</th>${entries.map((entry) => `<td>${escapeHtml(getter(entry))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function resultsView() {
  if (!currentRecommendation) return `<section class="page-intro"><div class="eyebrow"><span class="eyebrow-line"></span> YOUR SHORTLIST</div><h1>Start with a<br><em>product profile.</em></h1><p>Every ranked option begins with the information you enter.</p><button class="button button-primary" data-action="start">Build a product profile <span aria-hidden="true">→</span></button></section>`;
  const recommendation = currentRecommendation;
  const produce = isProduceProfile(currentProfile);
  const map = mapGuidance(currentProfile, recommendation);
  const selectedIds = selectedMaterialIds;
  return `<section class="results-heading"><div><div class="eyebrow"><span class="eyebrow-line"></span> ILLUSTRATIVE DECISION SUPPORT · ${escapeHtml(currentProfile.commodity).toUpperCase()}</div><h1>A shortlist to<br><em>start a conversation.</em></h1><p>Ranked by a transparent demo heuristic. Nothing here is certified, supplier-verified, or trial-tested.</p></div><div class="results-heading-actions"><button class="button button-outline" data-action="edit-profile">Edit inputs</button><button class="button button-primary" data-action="save">Save scenario <span aria-hidden="true">↓</span></button></div></section>
    <div class="warning-stack">${recommendation.warnings.map((warning) => `<div class="warning-row"><span aria-hidden="true">!</span><p>${escapeHtml(warning)}</p></div>`).join("")}</div>
    ${produce ? `<section class="map-panel"><div class="map-icon" aria-hidden="true">⌁</div><div><span class="eyebrow">FRESH PRODUCE · PROVISIONAL MAP GUIDANCE</span><h2>No gas range or film specification shown</h2><p>${escapeHtml(map.message)}</p><div class="map-factors">${map.factors.map((factor) => `<span>${escapeHtml(factor)}</span>`).join("")}</div></div><span class="map-status">TRIAL REQUIRED</span></section>` : ""}
    <div class="section-heading result-list-heading"><div><span class="eyebrow">RANKED OPTIONS</span><h2>Compare the trade-offs</h2></div><span class="subtle-note">${recommendation.results.length} illustrative candidates · no measured properties</span></div>
    <div class="recommendation-list">${recommendation.results.map(recommendationCard).join("")}</div>
    <section class="compare-section"><div class="section-heading"><div><span class="eyebrow">SIDE BY SIDE</span><h2>Three options, one clearer view</h2><p>Pick three or more options above. Unsupported fields remain explicitly blank.</p></div><button class="button button-outline" data-action="compare">Compare selected</button></div>${compareOpen ? comparisonTable(selectedIds) : ""}</section>
    <section class="export-panel"><div><span class="eyebrow">TAKE IT WITH YOU</span><h2>Share the assumptions, too.</h2><p>Export the profile, ranking, evidence status, missing inputs, and validation requirements.</p></div><div class="export-actions"><button class="button button-outline" data-action="export-json">Download JSON</button><button class="button button-primary" data-action="export-html">Print-ready report <span aria-hidden="true">↗</span></button><button class="button button-text" data-action="print">Print</button></div></section>
    <div class="final-advisory"><span aria-hidden="true">✳</span><p><strong>Before any commercial specification:</strong> Obtain supplier data for the exact grade and finished structure; verify food-contact and applicable regulatory requirements; run packaging trials under representative product, storage, transport, and seal conditions; and consult qualified packaging and food-safety experts.</p></div>`;
}

function materialsView() {
  return `<section class="page-intro materials-intro"><div class="eyebrow"><span class="eyebrow-line"></span> MATERIAL LIBRARY</div><h1>Know what's known.<br><em>And what isn't.</em></h1><p>A small demonstration catalog—designed for verified supplier or public data to replace its explicit placeholders.</p></section>
    <div class="catalog-status"><span class="catalog-status-icon">!</span><div><strong>0 verified technical sources · 0 reviewed records</strong><p>Every entry below is illustrative. No numeric thickness, OTR, WVTR, price, food-contact, or end-of-life claims are supplied.</p></div><span class="evidence-chip">DEMO DATA</span></div>
    <div class="catalog-list">${materials.map((material, index) => `<article class="catalog-card"><div class="catalog-index">0${index + 1}</div><div class="catalog-main"><div class="catalog-title-row"><h2>${escapeHtml(material.name)}</h2><span class="evidence-chip">ILLUSTRATIVE</span></div><p>${escapeHtml(material.composition)}</p><span class="catalog-format">${escapeHtml(material.format)}</span><div class="catalog-detail-grid"><div><span>Thickness</span><strong>Not supplied</strong></div><div><span>OTR / WVTR</span><strong>Not supplied · no test conditions</strong></div><div><span>Seal / mechanical source</span><strong>Not supplied</strong></div><div><span>Source &amp; reviewed</span><strong>${escapeHtml(material.source)} · not reviewed</strong></div><div><span>Food contact</span><strong>Not verified</strong></div><div><span>Cost / region</span><strong>Not supplied</strong></div><div><span>End-of-life evidence</span><strong>None provided</strong></div></div><div class="catalog-tradeoff">${escapeHtml(material.tradeoffs[0])}</div><details class="details-toggle"><summary>Open prototype tendencies (not properties)</summary><div class="tendency-list">${Object.entries(material.demoTraits).map(([key, value]) => `<div><span>${escapeHtml(key.replace(/([A-Z])/g, " $1").toLowerCase())}</span>${meter(value)}</div>`).join("")}</div><p class="field-help">These qualitative demo tendencies exist only to make the scoring flow testable. Replace them with cited technical data before real use.</p></details></div></article>`).join("")}</div>
    <section class="data-model-note"><span class="eyebrow">DATA MODEL</span><h2>Ready for evidence, not filled with guesses.</h2><p>Each record carries composition, intended demo scope, a source and review date, confidence status, thickness/property slots with units and test-condition slots, food-contact evidence, and substantiated end-of-life claims. Missing values stay missing.</p><code>source · sourceUrl · reviewedAt · thickness · OTR · WVTR · foodContact · sustainability</code></section>`;
}

function scenariosView() {
  const saved = readScenarios();
  const profile = currentProfile ?? saved[0]?.profile ?? null;
  if (!profile) return `<section class="page-intro"><div class="eyebrow"><span class="eyebrow-line"></span> SCENARIO WORKSPACE</div><h1>Compare changed<br><em>assumptions—not futures.</em></h1><p>No labeled shelf-life dataset is available. This workspace compares transparent heuristic rankings across entered assumptions; it does not predict days or spoilage.</p><button class="button button-primary" data-action="demo-profile">Load explicit demo profile <span aria-hidden="true">→</span></button></section>`;
  const scenarios = compareScenarios(profile);
  return `<section class="page-intro"><div class="eyebrow"><span class="eyebrow-line"></span> SCENARIO WORKSPACE</div><h1>What if conditions<br><em>were different?</em></h1><p>${escapeHtml(profile.commodity)} · these changes compare qualitative shortlist ordering only, never shelf-life duration or safety.</p></section>
    <div class="scenario-notice"><span>!</span><p><strong>No validated shelf-life dataset is available.</strong> The comparison below is not a prediction, preservation estimate, or spoilage model. All candidates and scores remain illustrative. Temperature and spoilage are not modeled because verified performance data is unavailable.</p></div>
    <div class="scenario-grid">${scenarios.scenarios.map((scenario) => `<article class="scenario-card"><span class="scenario-number">${scenario.id === "baseline" ? "01" : scenario.id === "warmer" ? "02" : "03"}</span><h2>${escapeHtml(scenario.label)}</h2><p>${escapeHtml(scenario.description)}</p><div class="scenario-ranks">${scenario.result.results.slice(0, 3).map((entry, index) => `<div><span>0${index + 1}</span><strong>${escapeHtml(entry.material.name)}</strong><small>${entry.score} heuristic points</small></div>`).join("")}</div><span class="evidence-chip">NOT A PREDICTION</span></article>`).join("")}</div>
    ${isProduceProfile(profile) ? `<section class="map-panel scenario-map"><div class="map-icon" aria-hidden="true">⌁</div><div><span class="eyebrow">PRODUCE MAP</span><h2>No optimized or safe atmosphere inferred</h2><p>A gas balance depends on validated respiration, cultivar, maturity, package mass and size, film area/permeability, temperature, and seal conditions.</p></div><span class="map-status">TRIAL REQUIRED</span></section>` : ""}
    <section class="section-panel saved-panel"><div class="section-heading"><div><span class="eyebrow">YOUR WORK</span><h2>Saved profiles</h2></div><button class="button button-primary" data-action="start">Create another</button></div>${saved.length ? recentScenarios() : `<div class="empty-card"><span class="empty-icon">◷</span><div><strong>Nothing saved yet</strong><p>Generate a shortlist and save its inputs and assumptions.</p></div></div>`}</section>`;
}

function render() {
  if (activeView === "dashboard") app.innerHTML = dashboard();
  else if (activeView === "recommend") app.innerHTML = formPhase === "review" ? reviewPanel() : currentRecommendation ? resultsView() : profileForm();
  else if (activeView === "materials") app.innerHTML = materialsView();
  else app.innerHTML = scenariosView();
}

function demoProfile(category = "Fresh fruit") {
  currentProfile = {
    commodity: category === "Dry staples" ? "Demo millet grain" : category === "Oil-rich foods" ? "Demo roasted groundnut" : "Demo mango",
    category,
    form: category === "Fresh fruit" ? "Whole / unprocessed" : category === "Dry staples" ? "Dried" : "Other",
    moisturePercent: "",
    fatPercent: "",
    ph: "",
    respirationRate: category === "Fresh fruit" ? "24" : "",
    shelfLifeDays: "10",
    temperatureC: "12",
    relativeHumidity: "85",
    transport: "Standard",
    storage: "Refrigerated",
    priorities: ["barrier", "performance"],
  };
  currentRecommendation = null;
  selectedMaterialIds = [];
  compareOpen = false;
  formPhase = "edit";
  setView("recommend");
}

function submitProfile(form) {
  const data = new FormData(form);
  const next = Object.fromEntries(data.entries());
  next.priorities = data.getAll("priorities");
  for (const field of ["moisturePercent", "fatPercent", "ph", "respirationRate"]) {
    if (next[field] === "") next[field] = null;
  }
  const validation = validateProfile(next);
  currentProfile = next;
  currentRecommendation = null;
  if (!validation.valid) {
    app.innerHTML = profileForm(validation.errors);
    notify("Please correct the highlighted fields before reviewing your profile.");
    return;
  }
  formPhase = "review";
  render();
  document.querySelector(".review-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function handleClick(event) {
  const viewLink = event.target.closest("[data-view]");
  if (viewLink) {
    event.preventDefault();
    setView(viewLink.dataset.view);
    return;
  }
  const categoryButton = event.target.closest("[data-category]");
  if (categoryButton) {
    demoProfile(categoryButton.dataset.category);
    return;
  }
  const loadButton = event.target.closest("[data-load]");
  if (loadButton) {
    const item = readScenarios()[Number(loadButton.dataset.load)];
    if (item) {
      currentProfile = item.profile;
      currentRecommendation = recommend(currentProfile);
      selectedMaterialIds = currentRecommendation.results.slice(0, 3).map((entry) => entry.material.id);
      formPhase = "results";
      compareOpen = false;
      setView("recommend");
    } else notify("That saved scenario is no longer available.");
    return;
  }
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  if (action === "start") { currentProfile = null; currentRecommendation = null; selectedMaterialIds = []; formPhase = "edit"; compareOpen = false; setView("recommend"); }
  if (action === "demo-profile") demoProfile(currentProfile?.category || "Fresh fruit");
  if (action === "edit-profile") { formPhase = "edit"; currentRecommendation = null; render(); }
  if (action === "generate") {
    currentRecommendation = recommend(currentProfile);
    selectedMaterialIds = currentRecommendation.results.slice(0, 3).map((entry) => entry.material.id);
    formPhase = "results";
    compareOpen = false;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (action === "compare") { compareOpen = true; render(); document.querySelector(".comparison-wrap, .inline-note")?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  if (action === "save" && currentProfile && currentRecommendation) {
    const scenarios = readScenarios();
    scenarios.unshift({ profile: currentProfile, savedAt: new Date().toISOString() });
    if (writeScenarios(scenarios.slice(0, 20))) { notify("Scenario saved on this device."); render(); }
  }
  if ((action === "export-json" || action === "export-html") && currentProfile && currentRecommendation) {
    try {
      downloadReport(buildReport(currentProfile, currentRecommendation, mapGuidance(currentProfile, currentRecommendation), selectedMaterialIds), action === "export-json" ? "json" : "html");
      notify("Report download started.");
    } catch (error) { notify(`Report could not be exported: ${error.message}`); }
  }
  if (action === "print") window.print();
}

document.addEventListener("click", handleClick);
document.addEventListener("submit", (event) => {
  if (event.target.matches("#profile-form")) {
    event.preventDefault();
    submitProfile(event.target);
  }
});
document.addEventListener("change", (event) => {
  if (event.target.matches('input[name="compare-material"]')) {
    selectedMaterialIds = [...document.querySelectorAll('input[name="compare-material"]:checked')].map((input) => input.value);
    if (!compareOpen) return;
    const scrollY = window.scrollY;
    render();
    window.scrollTo({ top: scrollY });
  }
  if (event.target.matches('select[name="category"]')) {
    const data = new FormData(document.querySelector("#profile-form"));
    const next = Object.fromEntries(data.entries());
    next.category = event.target.value;
    next.priorities = data.getAll("priorities");
    currentProfile = next;
    render();
    document.querySelector('select[name="category"]')?.focus();
  }
});
window.addEventListener("hashchange", () => setView(location.hash.slice(1)));
window.addEventListener("popstate", () => setView(location.hash.slice(1)));
setView(location.hash.slice(1) || "dashboard");
