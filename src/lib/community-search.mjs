// Location anchors identify where a listing is based, not its service area.
export const groupLocations = {
  "MeshTexas Community": ["4865000"],
  "Austin Mesh": ["4805000"],
  "Houston Mesh": ["4835000"],
  NTXMesh: ["4819000", "4827000"],
  "Central Texas MeshCore": ["4876000"],
  "Angelo Mesh": ["4864472"],
  "El Paso Mesh Radio Community": ["4824000"],
  "Rusk County Mesh": ["4833212"],
  "ETX Mesh": ["4833212"],
  "West Texas Pathfinders": ["4845000"],
  MeshCoreLBK: ["4845000"],
  "WTX Mesh": ["4803000"],
  "Four States Mesh Radio": ["4872368"],
};
// Only alternate names and areas explicitly present in existing listings.
export const listingAliases = {
  NTXMesh: ["NTX Mesh", "Dallas Fort Worth", "DFW"],
  "Four States Mesh Radio": ["Bowie County", "Cass County"],
};
export function normalizeSearch(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\bft\b/g, "fort")
    .replace(/\bst\b/g, "saint")
    .replace(/^corpse christi$/, "corpus christi");
}
export function geographicQuery(value) {
  return normalizeSearch(value)
    .replace(/^(city|town) of /, "")
    .replace(/ (tx|texas|texas usa)$/, "")
    .replace(/ co$/, " county")
    .trim();
}
export function createGeography(records) {
  return {
    records,
    byId: new Map(records.map((record) => [record[0], record])),
    names: records.map((record) => ({
      record,
      name: normalizeSearch(record[1]),
    })),
  };
}
export function findLocations(query, index) {
  const q = geographicQuery(query);
  if (q.length < 3) return { exact: [], suggestions: [] };
  let exact = index.names
    .filter((item) => item.name === q)
    .map((item) => item.record);
  if (!exact.length && !q.endsWith(" county")) {
    exact = index.names
      .filter(
        (item) => item.record[2] === "county" && item.name === `${q} county`,
      )
      .map((item) => item.record);
  }
  const suggestions = exact.length
    ? []
    : index.names
        .filter(
          (item) => item.name.startsWith(q) || item.name.includes(` ${q}`),
        )
        .slice(0, 6)
        .map((item) => item.record);
  return { exact, suggestions };
}
export function distanceMiles(a, b) {
  const rad = Math.PI / 180;
  const lat = (b[3] - a[3]) * rad,
    lon = (b[4] - a[4]) * rad;
  const d =
    Math.sin(lat / 2) ** 2 +
    Math.cos(a[3] * rad) * Math.cos(b[3] * rad) * Math.sin(lon / 2) ** 2;
  return 3958.7613 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, d))));
}
export function nearbyGroups(
  location,
  listings,
  index,
  { maxMiles = 100, limit = 3 } = {},
) {
  return listings
    .map((listing) => {
      const anchors = (groupLocations[listing.name] || [])
        .map((id) => index.byId.get(id))
        .filter(Boolean);
      return {
        ...listing,
        miles: anchors.length
          ? Math.min(
              ...anchors.map((anchor) => distanceMiles(location, anchor)),
            )
          : Infinity,
      };
    })
    .filter((listing) => listing.miles <= maxMiles)
    .sort((a, b) => a.miles - b.miles || a.name.localeCompare(b.name))
    .slice(0, limit);
}
export function locationLabel(location, index) {
  if (location[2] === "county") return location[1];
  const duplicates = index.names.filter(
    (item) =>
      item.record[2] === "place" && item.name === normalizeSearch(location[1]),
  );
  if (duplicates.length < 2) return `${location[1]}, TX`;
  const neighbor = index.records
    .filter((record) => record[2] === "place" && record[1] !== location[1])
    .map((record) => ({ record, miles: distanceMiles(location, record) }))
    .sort((a, b) => a.miles - b.miles)[0];
  return `${location[1]} (near ${neighbor.record[1]})`;
}

// Match at word starts: “Round” can suggest Round Rock without matching “around”.
export function matchesListing(text, query) {
  const q = normalizeSearch(query);
  return !q || ` ${normalizeSearch(text)}`.includes(` ${q}`);
}

// A unique prefix can show nearby groups immediately; ambiguous names still
// require a choice, especially counties and towns that share the same name.
export function selectLocation(found, index, chosenId) {
  if (chosenId && index.byId.has(chosenId)) return index.byId.get(chosenId);
  const matches = found.exact.length ? found.exact : found.suggestions;
  return matches.length === 1 ? matches[0] : undefined;
}
export function communityLocationHref(location) {
  const params = new URLSearchParams({ q: location[1], place: location[0] });
  return `/communities/?${params}#regional`;
}
