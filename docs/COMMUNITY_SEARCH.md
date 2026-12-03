# Community search geography

The directory combines its existing listing search with local geographic lookup. It does not infer a group's service area or predict radio coverage.

## Data and updates

`src/data/texas-geography.json` is a Texas-only snapshot of the U.S. Census Bureau's 2025 Gazetteer: 1,863 incorporated/census-designated places and all 254 counties. Each record is `[GEOID, display name, place|county, latitude, longitude]`. Coordinates are the Census internal reference points, not address coordinates, population centers, or group-owned radio locations. Some unincorporated communities are absent. ZIP codes and device geolocation are not implemented.

Source: https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2025.html

The JSON includes source archive URLs and SHA-256 hashes. Rebuild intentionally with:

```sh
python3 scripts/build-texas-geography.py
node --test tests/community-search.test.mjs
npm run build:preview
```

The importer uses Python's standard library, checks state/coordinate validity and all 254 counties, and writes deterministic JSON. To reuse downloaded archives, pass a cache directory. Updating the Census vintage requires reviewing the source URLs, names, counts, and group anchors before updating tests/documentation.

## Matching and suggestions

- Existing listing names, descriptions, areas, and a few documented aliases are matched first. Word-start matching avoids “Round” matching “around”. Punctuation, case, common Fort/Saint abbreviations, and the reported Corpus Christi typo are normalized.
- When no listing matches, geographic lookup recognizes exact place/county names or offers up to six place choices. Duplicate city names require a choice; nearby place names distinguish them. A city is not conflated with its namesake county.
- The nearest three listed groups within 100 straight-line miles are shown separately as nearby suggestions. Distances use Census reference points for the query and each group's listed base city. They are approximate and do not imply county-wide service, affiliation, travel distance, or a radio link.
- `groupLocations` in `src/lib/community-search.mjs` maps the 13 current directory groups to Census place IDs using their existing listing locations. The two Henderson-based groups use Henderson rather than a Tyler region centroid. NTXMesh uses Dallas and Fort Worth. These are geographic anchors, not verified service boundaries.
- `listingAliases` only adds existing alternate names and explicitly named areas, such as Bowie and Cass Counties. Add group-confirmed service areas through listing data; do not derive them from proximity.
- Unlisted map-region results, unknown places, and places with no nearby listed group retain the statewide Discord route. The page explains that the geographic source is not exhaustive.

## Runtime and checks

The approximately 109 KB geographic snapshot is a separate dynamically imported chunk, requested on search focus and cached for the page. Queries and locations stay in the browser; there is no runtime external geocoder, API key, or device-location request. Input updates are debounced for geographic suggestions, and a revision guard prevents stale asynchronous results replacing a later search. The basic directory and contact links remain available without JavaScript.

Regression tests cover snapshot integrity, anchors, Round Rock/Austin proximity, county/city distinctions, duplicate Reno places, Henderson versus Henderson County, rural/unknown results, aliases, and word-start matching. Browser checks covered county search, keyboard selection of a suggested place, no-nearby fallback, alias lookup, light/dark mode, and a 390px mobile viewport without horizontal overflow.

Remaining manual work: groups can confirm the towns/counties they serve, correct their base city, and add missing listings. This implementation automates geographic recognition and suggestions, not those confirmations.

Deployment note: Analyzer support and statewide `region=all` website links are deployed. Regional suggestions retain explicit regional map links.
