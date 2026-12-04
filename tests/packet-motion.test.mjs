import { test } from "node:test";
import assert from "node:assert/strict";
import { packetMotion } from "../public/previews/packet-motion.mjs";
test("prominent motion travels, pulses once, then pauses until seven seconds", () => {
  assert.equal(packetMotion(0).moving, true);
  assert.equal(packetMotion(1200).progress, 0.5);
  assert.equal(packetMotion(2400).pulse, 0);
  assert.equal(packetMotion(2800).pulse, 0.5);
  assert.equal(packetMotion(3200).pulse, null);
  assert.equal(packetMotion(6999).moving, false);
  assert.equal(packetMotion(7000).chain, 1);
  assert.equal(packetMotion(7000).progress, 0);
});
test("original motion keeps the existing quiet packet timing", () => {
  assert.equal(packetMotion(1600, false).progress, 0.5);
  assert.equal(packetMotion(3200, false).moving, false);
  assert.equal(packetMotion(4800, false).chain, 1);
  assert.equal(packetMotion(2800, false).pulse, null);
  assert.ok(packetMotion(0).trail > packetMotion(0, false).trail);
});

import {
  constantMotion,
  routeLength,
  PACKET_SPEED,
  PULSE_MS,
  PAUSE_MS,
} from "../public/brand/meshtexas/packet-motion.mjs";
test("long and short routes move at identical distance per second", () => {
  const lengths = [560, 140],
    secondStart = 4000 + PULSE_MS + PAUSE_MS;
  const long = constantMotion(500, lengths),
    short = constantMotion(secondStart + 500, lengths);
  assert.equal(long.progress * lengths[0], short.progress * lengths[1]);
  assert.equal(long.progress * lengths[0], PACKET_SPEED * 0.5);
  assert.equal(long.travel, 4000);
  assert.equal(short.travel, 1000);
});
test("constant-speed routes retain equal pulse and pause durations and loop cleanly", () => {
  const lengths = [560, 140];
  assert.equal(constantMotion(4000, lengths).pulse, 0);
  assert.equal(constantMotion(4400, lengths).pulse, 0.5);
  assert.equal(constantMotion(4800, lengths).pulse, null);
  assert.equal(constantMotion(8800, lengths).chain, 1);
  assert.equal(constantMotion(14600, lengths).chain, 0);
  assert.equal(
    routeLength([
      [0, 0],
      [3, 4],
      [3, 16],
    ]),
    17,
  );
});
