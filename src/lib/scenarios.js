import { recommend } from "./recommendation.js";

export function compareScenarios(profile) {
  const baseline = recommend(profile);
  const warmer = recommend({ ...profile, temperatureC: Number(profile.temperatureC) + 5 });
  const longer = recommend({ ...profile, shelfLifeDays: Number(profile.shelfLifeDays) * 1.5 });
  return {
    validatedPrediction: false,
    notice: "These are assumption comparisons, not shelf-life predictions. No validated shelf-life dataset is available.",
    unchangedFactors: ["Temperature is not scored because temperature-dependent material data is unavailable.", "No shelf-life duration or spoilage probability is calculated."],
    scenarios: [
      { id: "baseline", label: "Entered conditions", description: "Your current profile and storage assumptions.", result: baseline },
      { id: "warmer", label: "Storage +5 °C", description: "Illustrates a warmer-storage scenario; no shelf-life duration is inferred.", result: warmer },
      { id: "longer", label: "Longer target", description: "Illustrates how a longer target changes the heuristic ranking.", result: longer },
    ],
  };
}

export function mapGuidance(profile, recommendation) {
  const isProduce = ["Fresh fruit", "Fresh vegetables", "Fresh-cut produce"].includes(profile.category);
  if (!isProduce) return { available: false, message: "MAP guidance is shown only for fresh-produce profiles." };
  const hasRate = Number.isFinite(Number(profile.respirationRate)) && Number(profile.respirationRate) > 0;
  return {
    available: true,
    provisional: true,
    hasMeasuredRespiration: hasRate,
    message: hasRate
      ? "Respiration was entered, but no validated permeability, package geometry, or cultivar data is available. No gas setpoint or film specification can be recommended."
      : "A measured respiration rate is missing. No provisional gas range can be displayed from this profile.",
    factors: ["Cultivar and maturity", "Product mass and package size", "Film area and permeability", "Seal integrity", "Temperature history"],
    rankingWarnings: recommendation.warnings,
  };
}
