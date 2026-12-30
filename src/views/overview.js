import { catalogQuality } from "../lib/evidence.js";
import { continueList, recentActivity } from "../lib/activity.js";
import { computeInsights } from "../lib/insights.js";
import { button, date, empty, esc, link, plural } from "../ui/html.js";

const EXAMPLES = [["Fresh fruit", "Fresh produce"], ["Dry staples", "Dry staples"], ["Oil-rich foods", "Oil-rich foods"], ["Other food", "Other food"]];

export function overviewView(ctx) {
  const { scenarios, catalog, sources, userMaterials, draft } = ctx;
  const quality = catalogQuality(catalog, sources);
  const insights = computeInsights(scenarios, catalog, sources);
  const activity = recentActivity(scenarios, userMaterials, sources, catalog);
  const stats = [
    [scenarios.length, "Saved scenarios", "On this device", "#scenarios"],
    [insights.products, "Products represented", "Distinct names in saved scenarios", "#insights"],
    [insights.plansStarted, "Validation plans started", "User-entered progress", "#planner"],
    [`${quality.verified} of ${quality.total}`, "Verified material records", `${plural(sources.length, "unreviewed citation")} attached`, "#evidence"],
  ];
  return `<section class="hero"><div><h1 tabindex="-1">Better packaging starts with <em>better questions.</em></h1><p>Describe a food product, compare packaging structures, and plan what still needs testing.</p><div class="row">${button("Start a recommendation", "start", { tone: "primary" })}${link("Browse materials", "#materials")}</div></div>
    <div class="hero-art" aria-hidden="true"><i class="orbit"></i><i class="orbit two"></i><i class="fruit"></i><i class="leaf"></i></div></section>
  ${draft ? `<div class="resume"><div><strong>Unsaved shortlist: ${esc(draft.profile.commodity)}</strong><p>It is kept until you close this tab. Save it to track comparisons and validation.</p></div>${link("Return to shortlist", "#recommend/results")}</div>` : ""}
  <section aria-label="Workspace status"><ul class="stats">${stats.map(([value, label, detail, href]) => `<li><a href="${href}"><strong>${value}</strong><span>${label}</span><small>${detail}</small></a></li>`).join("")}</ul></section>
  <div class="two-col">
    <section class="panel"><div class="panel-head"><h2>Continue</h2>${scenarios.length ? '<a href="#scenarios">All scenarios</a>' : ""}</div>
      ${scenarios.length ? `<ul class="continue">${continueList(scenarios).map(({ scenario, next }) => `<li><div><a class="strong-link" href="#scenarios/${scenario.id}">${esc(scenario.name)}</a><small>${esc(scenario.profile.category)} · updated ${date(scenario.updatedAt)}</small></div>${link(next.label, next.href)}</li>`).join("")}</ul>` : empty("No saved scenarios yet", "Create a shortlist and save it. You can pick up the comparison and validation plan here.", button("Create first scenario", "start", { tone: "primary" }))}
    </section>
    <section class="panel"><div class="panel-head"><h2>Recent activity</h2></div>
      ${activity.length ? `<ol class="activity">${activity.map((event) => `<li><a href="${event.href}"><span><strong>${esc(event.text)}</strong>${esc(event.subject)}</span><time datetime="${event.at}">${date(event.at, true)}</time></a></li>`).join("")}</ol>` : '<p class="muted">Saved scenarios, comparisons, plans, and sources will appear here with their real timestamps.</p>'}
    </section>
  </div>
  <section class="panel"><div class="panel-head"><h2>Data status</h2><a href="#evidence">Open evidence &amp; data</a></div>
    <dl class="facts"><div><dt>Illustrative records</dt><dd>${quality.illustrative}</dd></div><div><dt>User-entered records</dt><dd>${quality.userEntered}</dd></div><div><dt>Missing OTR or WVTR conditions</dt><dd>${quality.missingConditions} of ${quality.total}</dd></div><div><dt>No supplier document</dt><dd>${quality.missingSupplier} of ${quality.total}</dd></div></dl>
    <p class="muted">The bundled catalog is illustrative. Nothing here confirms compatibility, food safety, shelf life, or regulatory status. Expert review and package trials are required before real-world use.</p></section>
  <section class="panel"><div class="panel-head"><h2>Try an example</h2><span class="chip chip-illustrative">Illustrative inputs</span></div><p class="muted">Loads a made-up product profile that you can edit. It is not saved unless you save it.</p><div class="examples">${EXAMPLES.map(([category, label]) => button(label, "demo-profile", { data: { category } })).join("")}</div></section>`;
}
