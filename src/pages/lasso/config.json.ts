import { recommendedSettings as rs, pathHashMode } from "../../data/recommended-settings.mjs";
import { observerRegions } from "../../data/observer-regions.mjs";

// Lasso's config.json (format: public/lasso/js/profile.js), built from the
// same data as /settings so the two can never disagree. Lasso validates it
// against the firmware's limits on load.
export function GET() {
  const config = {
    network: {
      name: "MeshTexas",
      site: "https://meshtexas.org/",
      guide: "https://meshtexas.org/settings/",
    },
    preset: {
      label: "Texas (MeshTexas recommended)",
      frequencyMHz: rs.radio.frequencyMHz,
      bandwidthKHz: rs.radio.bandwidthKHz,
      spreadingFactor: rs.radio.spreadingFactor,
      codingRate: rs.radio.codingRate,
    },
    txPowerDbm: rs.radio.txPowerDbm,
    pathHashMode: pathHashMode(rs.pathHash.bytes),
    minFirmwareForPathHash: "1.18.0",
    repeater: {
      floodAdvertHours: rs.repeaterAdverts.floodHours,
      zeroHopAdvertMinutes: rs.repeaterAdverts.zeroHopMinutes,
    },
    // Region scopes come from the county picker (regionScopes), not a fixed list.
    regions: [],
    directory: { url: "/api/directory", browseUrl: "/channels/", suggestUrl: "/channels/suggest/" },
    // Location picker map: OpenStreetMap tiles, as on Node Check.
    map: {
      tiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      center: [31.2, -99.3],
      zoom: 6,
      bounds: [[25.5, -107.0], [36.8, -93.2]],
    },
    regionScopes: { url: "/lasso/region-scopes/texas.json" },
    otherRegions: [],
    // Radios running agessaman's MQTT Observer firmware get a Wi-Fi, region
    // code and broker step; the preset is built into that firmware.
    observer: {
      preset: "meshtexas",
      guide: "https://meshtexas.org/connect/",
      regions: observerRegions.map(({ code, name }) => ({ code, name })),
    },
  };
  return new Response(JSON.stringify(config, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
