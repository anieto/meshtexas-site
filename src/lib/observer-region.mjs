import { observerRegions } from "../data/observer-regions.mjs";
export function getObserverRegion(value) {
  if (typeof value !== "string") return null;
  return (
    observerRegions.find(
      (region) => region.code === value.trim().toUpperCase(),
    ) || null
  );
}
export function regionExample(template, value) {
  return template.replaceAll(
    "YOUR_REGION",
    getObserverRegion(value)?.code || "YOUR_REGION",
  );
}
