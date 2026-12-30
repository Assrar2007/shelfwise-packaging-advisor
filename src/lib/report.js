export function buildReport(profile, recommendation, mapInfo = null, comparedIds = []) {
  const rankedOptions = recommendation.results.map(({ material, score, reasons, tradeoffs }, index) => ({
    rank: index + 1,
    name: material.name,
    composition: material.composition,
    relativeHeuristicScore: score,
    reasons,
    tradeoffs,
    evidenceStatus: material.evidenceStatus,
    source: material.source,
    sourceDate: material.sourceDate,
    reviewedAt: material.reviewedAt,
    thickness: material.thickness,
    otr: material.otr,
    wvtr: material.wvtr,
    sealability: material.sealability,
    mechanical: material.mechanical,
    cost: material.cost,
    foodContact: material.foodContact,
    sustainability: material.sustainability,
  }));
  return {
    reportType: "Illustrative decision-support report",
    generatedAt: new Date().toISOString(),
    evidenceNotice: "Prototype only. Material entries are illustrative and unverified. This report is not a certification, food-safety assessment, or shelf-life guarantee.",
    profile: { ...profile },
    warnings: recommendation.warnings,
    mapGuidance: mapInfo?.available ? mapInfo : null,
    rankedOptions,
    comparison: rankedOptions.filter((option) => comparedIds.includes(recommendation.results[option.rank - 1].material.id)),
    validationRequired: true,
    validationMessage: "Packaging trials and qualified packaging / regulatory review are required before specification or commercial use.",
  };
}

export function serializeReport(report, format = "json") {
  if (format !== "json" && format !== "html") throw new Error(`Unsupported report format: ${format}`);
  const isHtml = format === "html";
  const propertyText = (property) => {
    if (!property || (property.minimum == null && property.maximum == null && property.value == null)) return "Not supplied";
    const value = property.value ?? `${property.minimum}–${property.maximum}`;
    return `${value}${property.unit ? ` ${property.unit}` : ""}${property.conditions ? ` · ${property.conditions}` : ""}`;
  };
  const costText = (cost) => {
    if (!cost || (cost.minimum == null && cost.maximum == null)) return "Not supplied";
    return `${cost.minimum}–${cost.maximum}${cost.currency ? ` ${cost.currency}` : ""}${cost.region ? ` · ${cost.region}` : ""}`;
  };
  const escaped = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const content = isHtml
    ? `<!doctype html><html lang="en"><meta charset="utf-8"><title>Shelfwise recommendation report</title><style>body{font:14px/1.55 Arial,sans-serif;max-width:1000px;margin:40px auto;padding:0 24px;color:#20352b}h1,h2{color:#235943}h2{margin-top:30px}.warning{padding:14px;background:#f0f3e8;border-left:4px solid #699577}table{border-collapse:collapse;width:100%;margin:14px 0}td,th{padding:9px;border:1px solid #d6ddd2;text-align:left;vertical-align:top}th{background:#f4f6f0}.option{break-inside:avoid;border:1px solid #d6ddd2;padding:12px;margin:12px 0}.muted{color:#657466;font-size:12px}@media print{body{margin:18px auto;font-size:11px}.option{break-inside:avoid}}</style><h1>Shelfwise recommendation report</h1><p class="warning">${escaped(report.evidenceNotice)}</p><h2>Product profile &amp; assumptions</h2><pre>${escaped(JSON.stringify(report.profile, null, 2))}</pre><h2>Illustrative ranked options</h2>${report.rankedOptions.map((option) => `<article class="option"><h3>${option.rank}. ${escaped(option.name)} · ${option.relativeHeuristicScore} heuristic points (not validated)</h3><p>${escaped(option.composition)}</p><p><strong>Why it appears:</strong> ${escaped(option.reasons.join(" "))}</p><p><strong>Trade-offs:</strong> ${escaped(option.tradeoffs.join(" "))}</p><p class="muted"><strong>Source:</strong> ${escaped(option.source)} · <strong>Source date:</strong> ${escaped(option.sourceDate || "not supplied")} · <strong>Reviewed:</strong> ${escaped(option.reviewedAt || "not reviewed")}</p><table><tr><th>Thickness</th><th>OTR / test conditions</th><th>WVTR / test conditions</th><th>Cost</th><th>Food contact</th><th>Sustainability evidence</th></tr><tr><td>${escaped(propertyText(option.thickness))}</td><td>${escaped(propertyText(option.otr))}</td><td>${escaped(propertyText(option.wvtr))}</td><td>${escaped(costText(option.cost))}</td><td>${escaped(option.foodContact.status)}</td><td>${escaped(option.sustainability.length ? JSON.stringify(option.sustainability) : "None provided")}</td></tr></table></article>`).join("")}<h2>Selected side-by-side comparison</h2>${report.comparison.length ? `<table><tr><th>Option</th><th>Composition</th><th>Heuristic points</th><th>Thickness</th><th>OTR / WVTR</th><th>Evidence</th></tr>${report.comparison.map((option) => `<tr><td>${escaped(option.name)}</td><td>${escaped(option.composition)}</td><td>${option.relativeHeuristicScore}</td><td>${escaped(propertyText(option.thickness))}</td><td>${escaped(propertyText(option.otr))} / ${escaped(propertyText(option.wvtr))}</td><td>${escaped(option.source)} · ${escaped(option.reviewedAt || "not reviewed")}</td></tr>`).join("")}</table>` : "<p>No options selected for side-by-side comparison.</p>"}${report.mapGuidance ? `<h2>Provisional produce / MAP notes</h2><p>${escaped(report.mapGuidance.message)}</p><p>Factors to validate: ${escaped((report.mapGuidance.factors || []).join(", "))}</p>` : ""}<h2>Warnings &amp; validation</h2><ul>${report.warnings.map((warning) => `<li>${escaped(warning)}</li>`).join("")}<li>${escaped(report.validationMessage)}</li></ul></html>`
    : JSON.stringify(report, null, 2);
  return content;
}

export function downloadReport(report, format = "json") {
  if (typeof document === "undefined" || typeof URL === "undefined") throw new Error("Report download is available in a browser.");
  const title = `shelfwise-report-${new Date().toISOString().slice(0, 10)}`;
  const blob = new Blob([serializeReport(report, format)], { type: format === "html" ? "text/html" : "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${title}.${format === "html" ? "html" : "json"}`;
  anchor.style.position = "fixed";
  anchor.style.left = "-10000px";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
