export const PRODUCE_CATEGORIES = ["Fresh fruit", "Fresh vegetables", "Fresh-cut produce"];
export const REQUIRED_PROFILE_FIELDS = ["commodity", "category", "form", "shelfLifeDays", "temperatureC", "relativeHumidity", "transport", "storage"];

export function isProduceProfile(profile) {
  return PRODUCE_CATEGORIES.includes(profile.category);
}

export function toNumberOrNull(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function validateProfile(profile) {
  const errors = {};
  for (const field of REQUIRED_PROFILE_FIELDS) {
    if (profile[field] === null || profile[field] === undefined || String(profile[field]).trim() === "") {
      errors[field] = "This field is required.";
    }
  }

  const ranges = {
    moisturePercent: [0, 100, "Moisture content"],
    fatPercent: [0, 100, "Oil / fat content"],
    ph: [0, 14, "pH"],
    respirationRate: [0, 10000, "Respiration rate"],
    shelfLifeDays: [1, 730, "Target shelf life"],
    temperatureC: [-30, 60, "Storage temperature"],
    relativeHumidity: [0, 100, "Relative humidity"],
  };
  for (const [field, [minimum, maximum, label]] of Object.entries(ranges)) {
    const value = toNumberOrNull(profile[field]);
    if (value !== null && (value < minimum || value > maximum)) {
      errors[field] = `${label} must be between ${minimum} and ${maximum}.`;
    } else if (profile[field] !== "" && profile[field] !== null && profile[field] !== undefined && value === null) {
      errors[field] = `${label} must be a number.`;
    }
  }
  if (isProduceProfile(profile) && profile.respirationRate !== "" && profile.respirationRate !== null && profile.respirationRate !== undefined && toNumberOrNull(profile.respirationRate) === 0) {
    errors.respirationRate = "Enter a value above zero, or leave blank if it has not been measured.";
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function celsiusToFahrenheit(value) {
  const number = toNumberOrNull(value);
  return number === null ? null : (number * 9) / 5 + 32;
}

export function micrometersToMillimeters(value) {
  const number = toNumberOrNull(value);
  return number === null ? null : number / 1000;
}

export function missingProfileData(profile) {
  const missing = [];
  if (toNumberOrNull(profile.moisturePercent) === null) missing.push("moisture content");
  if (toNumberOrNull(profile.fatPercent) === null) missing.push("oil / fat content");
  if (toNumberOrNull(profile.ph) === null) missing.push("pH");
  if (isProduceProfile(profile) && toNumberOrNull(profile.respirationRate) === null) missing.push("measured respiration rate");
  return missing;
}
