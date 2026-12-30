const missingProperty = () => ({ minimum: null, maximum: null, unit: null, conditions: null, source: null });

const illustrativeRecord = {
  evidenceStatus: "illustrative",
  origin: "bundled",
  grade: null,
  verification: { state: "unverified", reviewer: null, reviewedAt: null, basis: null },
  source: "No verified technical source supplied",
  sourceUrl: null,
  reviewedAt: null,
  confidence: "Low — prototype assumptions only",
  sourceDate: null,
  region: null,
  thickness: missingProperty(),
  otr: missingProperty(),
  wvtr: missingProperty(),
  cost: { minimum: null, maximum: null, currency: null, region: null, source: null },
  foodContact: { status: "Not verified", source: null },
  sealability: { status: "Not verified", source: null },
  mechanical: { status: "Not verified", source: null },
  sustainability: [],
};

const records = [
  {
    id: "ldpe-film",
    materialType: "Single-layer film",
    name: "LDPE film",
    composition: "Single-layer low-density polyethylene",
    format: "Flexible film / pouch",
    scope: ["general", "produce", "dry"],
    demoTraits: { moistureBarrier: "medium", gasExchange: "medium", strength: "low", oilBarrier: "low", lightBarrier: "low" },
    tradeoffs: ["Single-material format is simpler than a laminate, but no end-of-life claim is verified.", "Barrier and seal performance depend on grade, gauge, and converting."],
  },
  {
    id: "hdpe-film",
    materialType: "Single-layer film",
    name: "HDPE film",
    composition: "Single-layer high-density polyethylene",
    format: "Flexible film / bag",
    scope: ["general", "produce", "dry"],
    demoTraits: { moistureBarrier: "high", gasExchange: "low", strength: "medium", oilBarrier: "low", lightBarrier: "low" },
    tradeoffs: ["Prototype assumes a moisture-focused role; confirm grade-specific gas transmission.", "No local collection or recycling access has been verified."],
  },
  {
    id: "pet-pe-laminate",
    materialType: "Laminate",
    name: "PET / PE laminate",
    composition: "Polyester outer web / polyethylene sealant web",
    format: "Flexible laminate / pouch",
    scope: ["general", "dry"],
    demoTraits: { moistureBarrier: "medium", gasExchange: "low", strength: "high", oilBarrier: "medium", lightBarrier: "low" },
    tradeoffs: ["Multiple layers can complicate material recovery; local infrastructure is unknown.", "Adhesive, thickness, and sealing process are unspecified."],
  },
  {
    id: "metpet-pe",
    materialType: "Laminate",
    name: "Metallized PET / PE",
    composition: "Metallized polyester outer web / polyethylene sealant web",
    format: "Flexible high-barrier laminate",
    scope: ["general", "dry"],
    demoTraits: { moistureBarrier: "high", gasExchange: "low", strength: "medium", oilBarrier: "high", lightBarrier: "high" },
    tradeoffs: ["Metallization and laminate structure need supplier-specific barrier and recovery evidence.", "Not suitable to assume gas exchange for fresh produce."],
  },
  {
    id: "foil-laminate",
    materialType: "Laminate",
    name: "Aluminium foil laminate",
    composition: "Foil barrier layer with polymer layers; exact stack unspecified",
    format: "Flexible barrier pouch",
    scope: ["general", "dry"],
    demoTraits: { moistureBarrier: "high", gasExchange: "low", strength: "medium", oilBarrier: "high", lightBarrier: "high" },
    tradeoffs: ["Exact layer composition, pinhole resistance, and seal details are missing.", "Recovery claims cannot be made without the specific structure and local system."],
  },
  {
    id: "breathable-produce",
    materialType: "Ventilated film",
    name: "Breathable produce film",
    composition: "Polyolefin film; perforation or permeability mechanism unspecified",
    format: "Ventilated produce bag / liner",
    scope: ["produce"],
    demoTraits: { moistureBarrier: "low", gasExchange: "high", strength: "low", oilBarrier: "low", lightBarrier: "low" },
    tradeoffs: ["No respiration, permeability, film-area, or equilibrium-gas data is available.", "Ventilation can increase moisture loss; trial conditions matter."],
  },
  {
    id: "biopolymer-film",
    materialType: "Biopolymer film",
    name: "Biopolymer film (unspecified)",
    composition: "Biopolymer family not specified",
    format: "Flexible film",
    scope: ["general", "produce", "dry"],
    demoTraits: { moistureBarrier: "low", gasExchange: "medium", strength: "low", oilBarrier: "low", lightBarrier: "low" },
    tradeoffs: ["Polymer identity and performance data are absent.", "No biodegradability, compostability, or food-contact claim is substantiated."],
  },
];

export const materials = records.map((material) => ({
  ...illustrativeRecord,
  ...material,
  thickness: material.thickness ?? missingProperty(),
  otr: material.otr ?? missingProperty(),
  wvtr: material.wvtr ?? missingProperty(),
  cost: material.cost ?? { ...illustrativeRecord.cost },
}));

export function getMaterialById(id) {
  return materials.find((material) => material.id === id) ?? null;
}

export function formatPropertyRange(property) {
  if (!property || (property.minimum == null && property.maximum == null && property.value == null)) return "Not supplied";
  const { minimum, maximum } = property;
  const range = minimum == null ? `up to ${maximum}` : maximum == null ? `from ${minimum}` : minimum === maximum ? `${minimum}` : `${minimum}–${maximum}`;
  const value = property.value ?? range;
  return `${value}${property.unit ? ` ${property.unit}` : ""}${property.conditions ? ` · ${property.conditions}` : ""}`;
}

export { illustrativeRecord };
