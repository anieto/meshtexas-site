import {test} from 'node:test';
import assert from 'node:assert/strict';
import {zoomPhoto, panPhoto, fittedPhotoSize} from '../src/lib/photo-viewer.mjs';
test('zoom is bounded, permits reduction, and original size centers pan', () => {
  const state = {scale: 2, x: 30, y: -20};
  assert.deepEqual(zoomPhoto(state, 1), {scale: 1, x: 0, y: 0});
  assert.equal(zoomPhoto(state, .5).scale, .5);
  assert.equal(zoomPhoto(state, 0).scale, .1);
  assert.equal(zoomPhoto(state, 20).scale, 8);
  assert.equal(zoomPhoto(state, 3).x, 30);
});
test('drag stays within the enlarged image and cannot pan a fitted image', () => {
  assert.deepEqual(panPhoto({scale: 2, x: 0, y: 0}, 1000, -1000, 400, 200), {scale: 2, x: 200, y: -100});
  assert.deepEqual(panPhoto({scale: 1, x: 0, y: 0}, 50, 50, 400, 200), {scale: 1, x: 0, y: 0});
});

test('small photos enlarge at most 1.5 times with proportions preserved', () => {
  assert.deepEqual(fittedPhotoSize(400, 300, 1600, 900), {width: 600, height: 450});
});
test('default size fits both portrait and landscape viewports without cropping', () => {
  assert.deepEqual(fittedPhotoSize(400, 300, 500, 900), {width: 500, height: 375});
  assert.deepEqual(fittedPhotoSize(400, 800, 1000, 600), {width: 300, height: 600});
  assert.deepEqual(fittedPhotoSize(4000, 3000, 1000, 900), {width: 1000, height: 750});
  assert.equal(fittedPhotoSize(0, 300, 1000, 900), null);
});

test('pan bounds use original dimensions and actual viewport at any zoom', () => {
  assert.deepEqual(panPhoto({scale: .5, x: 0, y: 0}, 1000, 1000, 4000, 3000, 1000, 900), {scale: .5, x: 500, y: 300});
  assert.deepEqual(panPhoto({scale: 1.5, x: 0, y: 0}, 100, 100, 400, 300, 1200, 800), {scale: 1.5, x: 0, y: 0});
});
