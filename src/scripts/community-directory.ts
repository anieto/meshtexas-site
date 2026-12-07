import {
  createGeography,
  findLocations,
  nearbyGroups,
  normalizeSearch,
  matchesListing,
  locationLabel,
  selectLocation,
} from "../lib/community-search.mjs";

const search = document.querySelector<HTMLInputElement>("#community-search");
const groups = Array.from(
  document.querySelectorAll<HTMLElement>("[data-community-group]"),
);
const regions = Array.from(
  document.querySelectorAll<HTMLElement>("[data-community-region]"),
);
const count = document.querySelector<HTMLElement>("#community-count");
const empty = document.querySelector<HTMLElement>("#community-empty");
const unlisted = Array.from(
  document.querySelectorAll<HTMLElement>("[data-unlisted-region]"),
);
const regionMatches = document.querySelector<HTMLElement>(
  "#community-region-matches",
);
const geographyPanel = document.querySelector<HTMLElement>(
  "#community-geography",
);
const geographyTitle = document.querySelector<HTMLElement>(
  "#community-geography-title",
);
const geographyNote = document.querySelector<HTMLElement>(
  "#community-geography-note",
);
const choices = document.querySelector<HTMLElement>("#community-place-choices");
const nearbyResults = document.querySelector<HTMLElement>(
  "#community-nearby-results",
);
const listings = groups.map((element) => ({
  name: element.dataset.groupName!,
  element,
}));
let geographyPromise: Promise<ReturnType<typeof createGeography>> | undefined;
let revision = 0;
const initialParams = new URLSearchParams(window.location.search);
let chosenLocationId: string | undefined = initialParams.get("place") || undefined;
if (search) search.value = initialParams.get("q") || "";
let timer: ReturnType<typeof setTimeout>;

function loadGeography() {
  if (!geographyPromise) {
    geographyPromise = import("../data/texas-geography.json")
      .then((data) => createGeography(data.default.records))
      .catch((error) => {
        geographyPromise = undefined;
        throw error;
      });
  }
  return geographyPromise;
}

async function showGeography(
  query: string,
  request: number,
  directMatches: number,
) {
  if (query.length < 3 || directMatches) return;
  try {
    const index = await loadGeography();
    if (request !== revision) return;
    const found = findLocations(query, index);
    const selected = selectLocation(found, index, chosenLocationId);
    const options = selected
      ? []
      : found.exact.length
        ? found.exact
        : found.suggestions;
    if (!selected && !options.length) return;
    geographyPanel!.hidden = false;
    if (!selected) {
      geographyTitle!.textContent =
        found.exact.length > 1
          ? "Which place did you mean?"
          : "Choose a Texas place";
      geographyNote!.textContent =
        "Choose a town or county to find nearby listed communities.";
      for (const location of options) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-secondary btn-small";
        button.textContent = locationLabel(location, index);
        button.addEventListener("click", () => {
          chosenLocationId = location[0];
          search!.value = location[1];
          filterCommunities();
          search!.focus({ preventScroll: true });
        });
        choices!.append(button);
      }
      if (count)
        count.textContent += ` · ${options.length} place choice${options.length === 1 ? "" : "s"}`;
      return;
    }
    const nearby = nearbyGroups(selected, listings, index);
    geographyTitle!.textContent = nearby.length
      ? `Listed communities near ${locationLabel(selected, index)}`
      : `Looking around ${locationLabel(selected, index)}`;
    geographyNote!.textContent = nearby.length
      ? `Up to three groups within 100 straight-line miles of the ${selected[2] === "county" ? "county’s" : "place’s"} reference location. Contact each group to confirm local activity, service areas, and radio coverage.`
      : "We recognize this location, but have no listed group based within 100 miles of its Census reference location. MeshTexas Discord is a place to ask about nearby operators or starting a group.";
    const wrappers = new Map<HTMLElement, HTMLElement>();
    for (const result of nearby) {
      const original = result.element as HTMLElement;
      const region = original.closest<HTMLElement>("[data-community-region]")!;
      let wrapper = wrappers.get(region);
      if (!wrapper) {
        wrapper = document.createElement("div");
        wrapper.className = "directory-region";
        wrapper.append(
          region.querySelector(".directory-region-title")!.cloneNode(true),
        );
        wrappers.set(region, wrapper);
        nearbyResults!.append(wrapper);
      }
      const card = original.cloneNode(true) as HTMLElement;
      card.hidden = false;
      card.removeAttribute("data-community-group");
      card.removeAttribute("data-search");
      const distance = document.createElement("p");
      distance.className = "small-note community-distance";
      distance.textContent = `Approx. ${Math.max(1, Math.round(result.miles))} miles between locations`;
      card.querySelector("h3")!.after(distance);
      wrapper.append(card);
    }
    if (!nearby.length && count)
      count.textContent += ` · ${selected[1]} recognized`;
    if (nearby.length && count)
      count.textContent += ` · ${nearby.length} nearby suggestion${nearby.length === 1 ? "" : "s"}`;
  } catch {
    if (request !== revision) return;
    geographyPanel!.hidden = false;
    geographyTitle!.textContent = "Place lookup is temporarily unavailable";
    geographyNote!.textContent =
      "You can still search group names and listed areas, browse the directory, or connect through MeshTexas Discord.";
  }
}

function filterCommunities() {
  const query = normalizeSearch(search?.value || "");
  const request = ++revision;
  clearTimeout(timer);
  let visible = 0;
  for (const group of groups) {
    group.hidden = !matchesListing(group.dataset.search || "", query);
    if (!group.hidden) visible++;
  }
  for (const region of regions)
    region.hidden = !region.querySelector(
      "[data-community-group]:not([hidden])",
    );
  let matchingRegions = 0;
  for (const region of unlisted) {
    region.hidden =
      !query || !matchesListing(region.dataset.search || "", query);
    if (!region.hidden) matchingRegions++;
  }
  if (regionMatches) regionMatches.hidden = matchingRegions === 0;
  if (count) {
    count.textContent = `${visible} ${visible === 1 ? "group" : "groups"} ${query ? "matching the listings" : "listed"}`;
    if (matchingRegions)
      count.textContent += ` · ${matchingRegions} matching region${matchingRegions === 1 ? "" : "s"} without a listed group`;
  }
  if (empty) empty.hidden = visible > 0 || matchingRegions > 0;
  if (geographyPanel) geographyPanel.hidden = true;
  choices?.replaceChildren();
  nearbyResults?.replaceChildren();
  timer = setTimeout(() => {
    void showGeography(query, request, visible);
  }, 150);
}
search?.addEventListener("input", () => {
  chosenLocationId = undefined;
  filterCommunities();
});
search?.addEventListener(
  "focus",
  () => {
    void loadGeography().catch(() => {});
  },
  { once: true },
);
filterCommunities();
