import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  createGeography,
  findLocations,
  nearbyGroups,
  normalizeSearch,
  locationLabel,
  groupLocations,
  listingAliases,
  matchesListing,
  selectLocation,
  communityLocationHref,
} from "../src/lib/community-search.mjs";
const data = JSON.parse(
  fs.readFileSync(new URL("../src/data/texas-geography.json", import.meta.url)),
);
const index = createGeography(data.records);
const listings = Object.keys(groupLocations).map((name) => ({ name }));
test("complete Texas county snapshot and valid distinct geographic IDs", () => {
  assert.equal(data.records.filter((r) => r[2] === "county").length, 254);
  assert.ok(data.records.filter((r) => r[2] === "place").length > 1800);
  assert.equal(
    new Set(data.records.map((r) => r[0])).size,
    data.records.length,
  );
  assert.ok(
    data.records.every(
      (r) =>
        r[0].startsWith("48") &&
        r[3] > 25 &&
        r[3] < 37 &&
        r[4] > -107 &&
        r[4] < -93,
    ),
  );
  for (const ids of Object.values(groupLocations))
    for (const id of ids) assert.ok(index.byId.has(id));
});
test("nearby Round Rock suggests Austin without asserting service area", () => {
  const place = findLocations("Round Rock, TX", index).exact[0];
  const result = nearbyGroups(place, listings, index);
  assert.equal(result[0].name, "Austin Mesh");
  assert.ok(result[0].miles < 30);
  assert.ok(result.length <= 3 && result.every((r) => r.miles <= 100));
});
test("county queries, abbreviations and existing typo work", () => {
  assert.equal(
    findLocations("Williamson County, Texas", index).exact[0][1],
    "Williamson County",
  );
  assert.equal(findLocations("Williamson", index).exact[0][2], "county");
  assert.equal(findLocations("Harris Co", index).exact[0][1], "Harris County");
  assert.equal(
    findLocations("corpse christi", index).exact[0][1],
    "Corpus Christi",
  );
  assert.equal(findLocations("Ft Worth", index).exact[0][1], "Fort Worth");
});
test("city and county with same name are distinct, duplicated cities require a choice", () => {
  assert.equal(findLocations("Dallas", index).exact[0][2], "place");
  assert.equal(findLocations("Dallas County", index).exact[0][2], "county");
  const reno = findLocations("Reno", index).exact;
  assert.equal(reno.length, 2);
  assert.notEqual(locationLabel(reno[0], index), locationLabel(reno[1], index));
});
test("Henderson County is not claimed as the Henderson / Rusk County listing", () => {
  assert.equal(
    normalizeSearch("Henderson and Rusk County").includes(
      normalizeSearch("Henderson County"),
    ),
    false,
  );
  assert.notEqual(
    findLocations("Henderson County", index).exact[0][0],
    groupLocations["Rusk County Mesh"][0],
  );
  assert.deepEqual(listingAliases["Four States Mesh Radio"], [
    "Bowie County",
    "Cass County",
  ]);
});
test("rural and unknown places retain a genuine no-nearby result", () => {
  assert.deepEqual(
    nearbyGroups(findLocations("Marfa", index).exact[0], listings, index),
    [],
  );
  assert.deepEqual(findLocations("definitely not a Texas town", index), {
    exact: [],
    suggestions: [],
  });
  assert.deepEqual(findLocations("Ro", index), { exact: [], suggestions: [] });
  assert.ok(
    findLocations("Round", index).suggestions.some(
      (r) => r[1] === "Round Rock",
    ),
  );
});

test("listing matches start at words, preserving useful partial group names", () => {
  assert.equal(
    matchesListing("An East Texas group around Henderson", "Round"),
    false,
  );
  assert.equal(matchesListing("NTXMesh Dallas–Fort Worth", "NTX"), true);
  assert.equal(
    matchesListing("Dallas–Fort Worth and North Texas", "Dallas Fort Worth"),
    true,
  );
  assert.equal(
    matchesListing("Henderson and Rusk County", "Henderson County"),
    false,
  );
});

test("unique county prefixes show nearby suggestions without completing the name", () => {
  for (const query of ["ups", "upsh", "upshu", "upshur"]) {
    const location = selectLocation(findLocations(query, index), index);
    assert.equal(location[1], "Upshur County");
    assert.ok(nearbyGroups(location, listings, index).length > 0);
  }
});
test("ambiguous names require a choice and location links preserve the selected ID", () => {
  assert.equal(selectLocation(findLocations("Hend", index), index), undefined);
  const county = findLocations("Upshur", index).exact[0];
  const url = new URL(communityLocationHref(county), "https://meshtexas.org");
  assert.equal(url.searchParams.get("q"), "Upshur County");
  assert.equal(url.searchParams.get("place"), county[0]);
  assert.equal(selectLocation({exact:[], suggestions:[]}, index, county[0]), county);
});
