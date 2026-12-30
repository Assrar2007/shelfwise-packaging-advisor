import { materials } from "../data/materials.js";
import { isProduceProfile, missingProfileData, toNumberOrNull, validateProfile } from "./profile.js";

const LEVEL = { low: 1, medium: 2, high: 3 };

function needsFor(profile) {
  const humidity = toNumberOrNull(profile.relativeHumidity);
  const moisture = toNumberOrNull(profile.moisturePercent);
  const fat = toNumberOrNull(profile.fatPercent);
  const produce = isProduceProfile(profile);
  return {
    moistureBarrier: moisture === null ? (humidity >= 75 ? "high" : "medium") : (moisture >= 60 || humidity >= 75 ? "high" : moisture >= 15 ? "medium" : "low"),
    shelfLifeBarrier: Number(profile.shelfLifeDays) >= 15 ? "high" : Number(profile.shelfLifeDays) >= 8 ? "medium" : "low",
    gasExchange: produce ? "high" : "low",
    strength: profile.transport === "Rough" ? "high" : profile.transport === "Standard" ? "medium" : "low",
    oilBarrier: fat === null ? null : (fat >= 15 ? "high" : fat >= 5 ? "medium" : "low"),
    lightBarrier: fat === null || fat < 5 ? null : "medium",
  };
}

function traitMatch(trait, need) {
  if (need === null) return null;
  const distance = Math.abs(LEVEL[trait] - LEVEL[need]);
  return distance === 0 ? 2 : distance === 1 ? 1 : 0;
}

function applicableMaterials(profile) {
  const scope = isProduceProfile(profile) ? "produce" : profile.category === "Dry staples" ? "dry" : "general";
  return materials.filter((material) => material.scope.includes(scope));
}

export function recommend(profile) {
  const validation = validateProfile(profile ?? {});
  if (!validation.valid) {
    return {
      results: [],
      errors: validation.errors,
      warnings: ["Profile is incomplete or invalid; correct required inputs and out-of-range values before ranking."],
      needs: null,
    };
  }
  const candidates = applicableMaterials(profile);
  if (candidates.length === 0) return { results: [], warnings: ["No illustrative material entries match this product category."], needs: needsFor(profile) };

  const needs = needsFor(profile);
  const missing = missingProfileData(profile);
  const warnings = [
    "Every catalog entry is illustrative and unverified; this ranking is not a material specification.",
    "OTR, WVTR, thickness, sealability, mechanical properties, cost, food-contact status, and sustainability evidence are not supplied.",
    "Storage temperature is not scored because no verified temperature-dependent material data is available.",
    "pH / acidity is not scored because structure-specific chemical-resistance data is not available.",
    "Oil / fat is only an illustrative screening cue; it does not establish oxidation sensitivity or chemical compatibility.",
  ];
  if (candidates.length < materials.length) warnings.push("Candidates outside the catalog's coarse demo application scope are filtered out; this is not a tested compatibility finding.");
  if (missing.length) warnings.push(`Profile data not supplied: ${missing.join(", ")}. Related scoring factors are limited.`);
  if (profile.priorities?.some((priority) => ["cost", "recyclability", "local"].includes(priority))) {
    warnings.push("Cost, recyclability, and local availability priorities cannot be ranked because verified data is absent.");
  }
  if (isProduceProfile(profile)) warnings.push("Produce gas balance is not predicted; obtain measured respiration and film transmission data and validate with a package trial.");

  const results = candidates.map((material) => {
    const dimensions = [
      ["moistureBarrier", "Moisture / humidity", needs.moistureBarrier, material.demoTraits.moistureBarrier],
        ["shelfLifeBarrier", "Target duration / barrier cue", needs.shelfLifeBarrier, material.demoTraits.moistureBarrier],
      ["gasExchange", "Gas exchange", needs.gasExchange, material.demoTraits.gasExchange],
      ["strength", "Transport handling", needs.strength, material.demoTraits.strength],
      ["oilBarrier", "Oil / fat", needs.oilBarrier, material.demoTraits.oilBarrier],
      ["lightBarrier", "Light / oxidation (fat proxy)", needs.lightBarrier, material.demoTraits.lightBarrier],
    ];
    let score = 0;
    let maxScore = 0;
    const explanations = [];
    for (const [key, label, need, trait] of dimensions) {
      if (need === null) continue;
      const points = traitMatch(trait, need);
      score += points;
      maxScore += 2;
      explanations.push({ key, label, need, trait, points });
    }

    const priorities = profile.priorities ?? [];
    if (priorities.includes("barrier")) {
      const points = traitMatch(material.demoTraits.moistureBarrier, needs.moistureBarrier);
      score += points;
      maxScore += 2;
      explanations.push({ key: "priority-barrier", label: "Barrier priority", need: needs.moistureBarrier, trait: material.demoTraits.moistureBarrier, points });
    }
    if (priorities.includes("performance") && material.demoTraits.strength) {
      const points = traitMatch(material.demoTraits.strength, needs.strength);
      score += points;
      maxScore += 2;
      explanations.push({ key: "priority-performance", label: "Performance priority", need: needs.strength, trait: material.demoTraits.strength, points });
    }
    const scorePercent = maxScore === 0 ? 0 : Math.round((score / maxScore) * 100);
    const reasons = [...explanations]
      .sort((a, b) => b.points - a.points || a.label.localeCompare(b.label))
      .slice(0, 3)
      .map((item) => `${item.label}: illustrative ${item.trait} tendency ${item.points === 2 ? "matches" : item.points === 1 ? "partly matches" : "does not align with"} a ${item.need} need.`);
    const tradeoffs = material.tradeoffs.slice(0, 2);
    return { material, score, scorePercent, reasons, tradeoffs, explanations };
  }).sort((a, b) => b.score - a.score || a.material.name.localeCompare(b.material.name));

  return { results, warnings, needs };
}
