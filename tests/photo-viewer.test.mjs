import {test} from 'node:test';
import assert from 'node:assert/strict';
import {zoomPhoto, panPhoto} from '../src/lib/photo-viewer.mjs';
test('zoom is bounded and Fit resets pan', () => {
  const state = {scale: 2, x: 30, y: -20};
  assert.deepEqual(zoomPhoto(state, .5), {scale: 1, x: 0, y: 0});
  assert.equal(zoomPhoto(state, 20).scale, 8);
  assert.equal(zoomPhoto(state, 3).x, 30);
});
test('drag stays within the enlarged image and cannot pan a fitted image', () => {
  assert.deepEqual(panPhoto({scale: 2, x: 0, y: 0}, 1000, -1000, 400, 200), {scale: 2, x: 200, y: -100});
  assert.deepEqual(panPhoto({scale: 1, x: 0, y: 0}, 50, 50, 400, 200), {scale: 1, x: 0, y: 0});
});
