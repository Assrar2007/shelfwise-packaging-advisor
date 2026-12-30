// Local persistence. Unreadable data is never silently discarded: before any write replaces it,
// the original text is copied to a "-recovery" key the user can download or remove.
export const KEYS = {
  scenarios: "shelfwise-scenarios-v1",
  materials: "shelfwise-user-materials-v1",
  sources: "shelfwise-sources-v1",
};
export const recoveryKey = (key) => `${key}-recovery`;

export function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function validDate(value) {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function contentHash(value) {
  let hash = 5381;
  for (const character of JSON.stringify(value) ?? "") hash = ((hash * 33) ^ character.codePointAt(0)) >>> 0;
  return hash.toString(36);
}

export function createId(prefix) {
  const random = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function safeId(value, pattern) {
  return typeof value === "string" && value.length <= 80 && pattern.test(value) ? value : null;
}

export function readCollection(storage, key, normalize) {
  let raw;
  let recovery;
  try {
    raw = storage.getItem(key);
    recovery = storage.getItem(recoveryKey(key));
  } catch (error) {
    return { items: [], rejected: [], status: "unavailable", hasRecovery: false, message: error.message };
  }
  const base = { items: [], rejected: [], status: "ok", hasRecovery: recovery !== null, message: "" };
  if (raw === null || raw === "") return base;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return { ...base, rejected: [raw], status: "corrupt", message: error.message };
  }
  if (!Array.isArray(parsed)) return { ...base, rejected: [raw], status: "corrupt", message: "Expected a list of records." };
  const items = [];
  const rejected = [];
  const seen = new Set();
  for (const entry of parsed) {
    try {
      const item = normalize(entry);
      const originalId = item.id;
      for (let copy = 2; seen.has(item.id); copy += 1) item.id = `${originalId}-${copy}`;
      seen.add(item.id);
      items.push(item);
    } catch (error) {
      rejected.push({ reason: error.message, record: entry });
    }
  }
  return { ...base, items, rejected, status: rejected.length ? "partial" : "ok", message: rejected[0]?.reason ?? "" };
}

function readRecovery(storage, key) {
  const raw = storage.getItem(recoveryKey(key));
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [raw];
  } catch {
    return [raw];
  }
}

export function writeCollection(storage, key, items, normalize) {
  try {
    const current = readCollection(storage, key, normalize);
    if (current.status === "unavailable") return { ok: false, error: current.message };
    if (current.rejected.length) {
      const kept = readRecovery(storage, key);
      const known = new Set(kept.map((entry) => JSON.stringify(entry)));
      const additions = current.rejected.filter((entry) => !known.has(JSON.stringify(entry)));
      storage.setItem(recoveryKey(key), JSON.stringify([...kept, ...additions]));
    }
    storage.setItem(key, JSON.stringify(items));
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

// Everything unreadable for this key, as text the user can keep.
export function exportUnreadable(storage, key, normalize) {
  return JSON.stringify({ key, moved: readRecovery(storage, key), unreadable: readCollection(storage, key, normalize).rejected }, null, 2);
}

export function discardUnreadable(storage, key, normalize) {
  try {
    const current = readCollection(storage, key, normalize);
    if (current.rejected.length) storage.setItem(key, JSON.stringify(current.items));
    storage.removeItem(recoveryKey(key));
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}
