import { EVIDENCE_FIELDS, EVIDENCE_LABELS, evidenceState, missingFields, sourcesFor } from "./evidence.js";
import { isProduceProfile, toNumberOrNull } from "./profile.js";
import { recommend } from "./recommendation.js";

export function buildComparison(profile, ids, catalog, sources = []) {
  const results = profile ? recommend(profile).results : [];
  return ids.map((id) => {
    const material = catalog.find((item) => item.id === id) ?? null;
    if (!material) return { id, material: null, rank: null, score: null, reasons: [], explanations: [], tradeoffs: [], caveats: ["This material record is no longer available on this device."], gaps: [], citations: [] };
    const index = results.findIndex((entry) => entry.material.id === id);
    const result = results[index];
    const caveats = [`${EVIDENCE_LABELS[evidenceState(material)]}. Not a specification or compatibility finding.`];
    if (material.origin === "user") caveats.push("Not ranked: user-entered records have no prototype tendencies to score.");
    else if (!profile) caveats.push("Not ranked: no product profile is loaded.");
    else if (!result) caveats.push(`Not ranked: outside the catalog's coarse demo scope for “${profile.category}”. This is a filter, not a tested incompatibility.`);
    if (material.snapshotState === "edited") caveats.push("Showing the version saved with this scenario. The library record has since been edited.");
    if (material.snapshotState === "removed") caveats.push("Showing the version saved with this scenario. The library record has since been deleted.");
    if (profile && isProduceProfile(profile)) caveats.push("Fresh produce needs respiration, film-area, and permeability data, plus a package trial.");
    return {
      id, material, caveats,
      rank: result ? index + 1 : null,
      score: result?.score ?? null,
      reasons: result?.reasons ?? [],
      explanations: result?.explanations ?? [],
      tradeoffs: material.tradeoffs,
      gaps: missingFields(material).map((field) => field.label),
      citations: sourcesFor(sources, id),
    };
  });
}

const PROBES = {
  moisturePercent: { label: "Moisture content", values: [5, 30, 80] },
  fatPercent: { label: "Oil / fat content", values: [2, 10, 20] },
};

// Re-runs the existing heuristic with low / middle / high placeholder readings to see if order would move.
export function whatWouldChange(profile, ids, catalog) {
  const product = [];
  if (profile) {
    const signature = (input) => recommend(input).results.filter((entry) => ids.includes(entry.material.id)).map((entry) => `${entry.material.id}:${entry.score}`);
    const order = (list) => list.map((entry) => entry.split(":")[0]).join();
    const current = signature(profile);
    for (const [field, { label, values }] of Object.entries(PROBES)) {
      if (toNumberOrNull(profile[field]) !== null) continue;
      const variants = values.map((value) => signature({ ...profile, [field]: String(value) }));
      const reorders = variants.some((variant) => order(variant) !== order(current));
      const rescored = variants.some((variant) => variant.join() !== current.join());
      const effect = reorders ? "could-reorder" : rescored ? "could-rescore" : "no-change";
      const message = {
        "could-reorder": `Could change the order. We tried placeholder readings of ${values.join("%, ")}% and at least one reordered these options.`,
        "could-rescore": `Could change the points, but not the order, across placeholder readings of ${values.join("%, ")}%.`,
        "no-change": `Did not change the points across placeholder readings of ${values.join("%, ")}%. Still needed for expert review.`,
      }[effect];
      product.push({ label, effect, message });
    }
    if (toNumberOrNull(profile.ph) === null) product.push({ label: "pH", effect: "not-scored", message: "Not scored. Needed to assess chemical resistance with a supplier." });
    if (isProduceProfile(profile) && toNumberOrNull(profile.respirationRate) === null) product.push({ label: "Respiration rate", effect: "not-scored", message: "Not scored. Needed, with film permeability and package geometry, for any atmosphere work." });
  }
  const compared = ids.map((id) => catalog.find((item) => item.id === id)).filter(Boolean);
  const material = EVIDENCE_FIELDS
    .map((field) => ({ label: field.label, missingFor: compared.filter((item) => !field.has(item)).map((item) => item.name) }))
    .filter((entry) => entry.missingFor.length);
  return { product, material, notice: "Placeholder readings only test this demo heuristic. They are not estimates for your product." };
}
