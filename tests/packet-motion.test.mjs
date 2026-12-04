import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packetMotion } from '../public/previews/packet-motion.mjs';
test('prominent motion travels, pulses once, then pauses until seven seconds', () => {
  assert.equal(packetMotion(0).moving,true);
  assert.equal(packetMotion(1200).progress,.5);
  assert.equal(packetMotion(2400).pulse,0);
  assert.equal(packetMotion(2800).pulse,.5);
  assert.equal(packetMotion(3200).pulse,null);
  assert.equal(packetMotion(6999).moving,false);
  assert.equal(packetMotion(7000).chain,1);
  assert.equal(packetMotion(7000).progress,0);
});
test('original motion keeps the existing quiet packet timing', () => {
  assert.equal(packetMotion(1600,false).progress,.5);
  assert.equal(packetMotion(3200,false).moving,false);
  assert.equal(packetMotion(4800,false).chain,1);
  assert.equal(packetMotion(2800,false).pulse,null);
  assert.ok(packetMotion(0).trail>packetMotion(0,false).trail);
});
