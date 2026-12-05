import { getObserverRegion, regionExample } from "../lib/observer-region.mjs";
const choices = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="observer-region"]'));
const status = document.querySelector<HTMLElement>("#observer-region-status");
const examples = Array.from(
  document.querySelectorAll<HTMLElement>("[data-region-example]"),
).map((element) => ({ element, template: element.textContent || "" }));
function updateRegion(value: string | null, save = false) {
  const region = getObserverRegion(value);
  for (const choice of choices) choice.checked = choice.value === region?.code;
  for (const { element, template } of examples)
    element.textContent = regionExample(template, region?.code);
  if (status)
    status.textContent = region
      ? `${region.code} — ${region.name}. Reporting area: ${region.area}. The examples below now use ${region.code}.`
      : "Select a region to fill in the commands and configuration examples below.";
  if (save) {
    const url = new URL(location.href);
    if (region) url.searchParams.set("region", region.code);
    else url.searchParams.delete("region");
    history.replaceState(history.state, "", url);
  }
}
for (const choice of choices) {
  choice.addEventListener("change", () => updateRegion(choice.value, true));
}
window.addEventListener("popstate", () =>
  updateRegion(new URL(location.href).searchParams.get("region")),
);
updateRegion(new URL(location.href).searchParams.get("region"));
