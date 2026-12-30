export const PAGES = {
  dashboard: "Overview",
  recommend: "New recommendation",
  materials: "Material library",
  compare: "Compare lab",
  scenarios: "Scenarios",
  planner: "Validation planner",
  evidence: "Evidence & data",
  insights: "Insights",
};

// "#planner/s-123" -> { view: "planner", parts: ["s-123"] }
export function parseRoute(hash) {
  const [view, ...parts] = String(hash ?? "").replace(/^#/, "").split("/").filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  return Object.hasOwn(PAGES, view ?? "") ? { view, parts, known: true } : { view: "dashboard", parts: [], known: !view };
}
