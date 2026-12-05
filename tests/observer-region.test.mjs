import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getObserverRegion,
  regionExample,
} from "../src/lib/observer-region.mjs";
import { observerRegions } from "../src/data/observer-regions.mjs";
test("recognizes all supported reporting regions and preserves local towns", () => {
  assert.equal(observerRegions.length, 19);
  assert.equal(new Set(observerRegions.map((r) => r.code)).size, 19);
  assert.equal(getObserverRegion(" hou ").code, "HOU");
  assert.match(getObserverRegion("HOU").area, /Conroe/);
  assert.equal(getObserverRegion("BPT").name, "Beaumont–Port Arthur");
});
test("invalid or missing input cannot be inserted into commands", () => {
  for (const v of [null, undefined, "", "XXX", "HOU\nreboot", "<script>"]) {
    assert.equal(getObserverRegion(v), null);
    assert.equal(
      regionExample("set mqtt.iata YOUR_REGION", v),
      "set mqtt.iata YOUR_REGION",
    );
  }
});
test("switching regions updates every placeholder without altering broker or slot settings", () => {
  const template =
    'set mqtt3.iata YOUR_REGION\n[broker.topics]\niata = "YOUR_REGION"\nserver = "mqtt.meshtexas.org"';
  assert.equal(
    regionExample(template, "UVA"),
    'set mqtt3.iata UVA\n[broker.topics]\niata = "UVA"\nserver = "mqtt.meshtexas.org"',
  );
  assert.equal(
    regionExample(template, "HOU"),
    'set mqtt3.iata HOU\n[broker.topics]\niata = "HOU"\nserver = "mqtt.meshtexas.org"',
  );
});
