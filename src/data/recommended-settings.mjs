// Recommended MeshCore settings for Texas: the single source for /settings,
// Lasso (/lasso) and the Connect page. Published as
// /data/recommended-settings.json for anyone who wants to reuse it.
//
// Repeater commands and their limits were checked against upstream MeshCore
// (src/helpers/CommonCLI.cpp and CommonRadioPrefs.cpp, Dec 2026).

export const recommendedSettings = {
  version: 1,
  updated: "2026-12-22",

  radio: {
    frequencyMHz: 910.525,
    bandwidthKHz: 62.5,
    spreadingFactor: 7,
    codingRate: 5, // 4/5
    txPowerDbm: 22,
    why: "Nearly every active Texas repeater already uses 910.525 MHz, 62.5 kHz, SF7. Coding rate 4/5 (CR5) is the most common and uses the least airtime; radios on other coding rates can still hear each other.",
  },

  pathHash: {
    bytes: 2,
    why: "2-byte path hashes keep paths readable as the mesh grows. With 1-byte hashes, many repeaters share the same ID.",
  },

  repeaterAdverts: {
    // Zero-hop adverts: firmware accepts 60–240 minutes (0 = off).
    // PENDING DECISION: earlier advice said 6 h, which the firmware rejects.
    zeroHopMinutes: 240,
    floodHours: 24, // firmware accepts 3–168
    why: "Neighbors learn about your repeater from zero-hop adverts; the daily flood advert puts it on maps across the state without adding much traffic.",
  },

  // What Lasso sends to a repeater over USB, in order. {placeholders} are
  // filled from the form; every line is shown to the user before sending.
  repeaterCommands: [
    "set radio {frequencyMHz},{bandwidthKHz},{spreadingFactor},{codingRate}",
    "set tx {txPowerDbm}",
    "set path.hash.mode {pathHashMode}",
    "set advert.interval {zeroHopMinutes}",
    "set flood.advert.interval {floodHours}",
  ],

  // Lasso refuses anything outside these, even from our own data.
  limits: {
    frequencyMHz: [902, 928], // US 915 MHz ISM band
    bandwidthKHz: [62.5, 125, 250, 500],
    spreadingFactor: [7, 12],
    codingRate: [5, 8],
    txPowerDbm: [1, 30],
    zeroHopMinutes: [60, 240], // or 0 for off
    floodHours: [3, 168], // or 0 for off
    nameLength: 31, // node_name[32] in firmware, including the terminator
  },
};

// path.hash.mode in the firmware: 0 = 1-byte, 1 = 2-byte, 2 = 3-byte.
export const pathHashMode = (bytes) => bytes - 1;
