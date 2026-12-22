import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LIMITS, planSplit} from '../public/core.mjs';
import {SHAPE_PRESETS, planShapeSplit} from '../public/shape-geometry.mjs';
import {
  fullCrop, normalizeCrop, fitCropRatio, moveCrop, resizeCrop,
  setCropField, createCropPlan, planCroppedSplit,
} from '../public/crop-geometry.mjs';

const errorCode = code => error => error.code === code;
const image = {width: 1200, height: 900};
const rect = {x: 100, y: 50, width: 800, height: 600};
const presets = [['1:1', 1, 1], ['4:3', 4, 3], ['3:4', 3, 4], ['16:9', 16, 9], ['9:16', 9, 16]];

function valid(crop, size) {
  for (const key of ['x', 'y', 'width', 'height']) assert(Number.isInteger(crop[key]), key);
  assert(crop.x >= 0 && crop.y >= 0 && crop.width >= 1 && crop.height >= 1);
  assert(crop.x + crop.width <= size.width && crop.y + crop.height <= size.height);
}

test('full crop retains original integer dimensions and returns a new rectangle', () => {
  assert.deepEqual(fullCrop(1200, 900), {x: 0, y: 0, width: 1200, height: 900});
  assert.notEqual(fullCrop(1200, 900), fullCrop(1200, 900));
  assert.deepEqual(fullCrop(1, 1), {x: 0, y: 0, width: 1, height: 1});
});

test('original input dimensions retain the edge and pixel limits', () => {
  for (const width of [0, -1, 1.5, NaN, Infinity, '100', LIMITS.edge + 1]) {
    assert.throws(() => fullCrop(width, 1), errorCode('CROP_DIMENSIONS'));
  }
  assert.throws(() => fullCrop(10000, 5000), errorCode('CROP_PIXELS'));
  assert.doesNotThrow(() => fullCrop(8000, 5000));
  assert.throws(() => planCroppedSplit(10000, 5000, {mode: 'grid', rows: 1, columns: 1}, {x: 0, y: 0, width: 10, height: 10}), errorCode('CROP_PIXELS'));
});

test('normalization rounds pixel fields, intersects bounds, and supports reversed rectangles', () => {
  assert.deepEqual(normalizeCrop({x: 10.4, y: 20.6, width: 100.6, height: 80.4}, image), {x: 10, y: 21, width: 101, height: 80});
  assert.deepEqual(normalizeCrop({x: -10, y: 880, width: 100, height: 50}, image), {x: 0, y: 880, width: 90, height: 20});
  assert.deepEqual(normalizeCrop({x: 300, y: 250, width: -200, height: -150}, image), {x: 100, y: 100, width: 200, height: 150});
  assert.deepEqual(normalizeCrop({x: 5000, y: -100, width: 0, height: 0}, image), {x: 1199, y: 0, width: 1, height: 1});
});

test('rectangle normalization rejects missing and non-finite numeric fields', () => {
  for (const value of [undefined, null, {}, {...rect, x: NaN}, {...rect, width: Infinity}, {...rect, height: '50'}]) {
    assert.throws(() => normalizeCrop(value, image), errorCode('CROP_RECT'));
  }
});

test('ratio switch takes the largest source-bounds rectangle centered around the old crop', () => {
  assert.deepEqual(fitCropRatio({x: 900, y: 700, width: 100, height: 100}, image, '1:1'), {x: 300, y: 0, width: 900, height: 900});
  assert.deepEqual(fitCropRatio(rect, image, '4:3'), {x: 0, y: 0, width: 1200, height: 900});
  assert.deepEqual(fitCropRatio(rect, image, '16:9'), {x: 0, y: 12, width: 1200, height: 675});
  assert.deepEqual(fitCropRatio(rect, image, 'free'), rect);
  assert.notEqual(fitCropRatio(rect, image, 'free'), rect);
});

test('original ratio restores full image, including coprime dimensions', () => {
  assert.deepEqual(fitCropRatio(rect, {width: 1201, height: 901}, 'original'), fullCrop(1201, 901));
});

test('fixed presets retain exact whole integer ratio units for odd and tall sources', () => {
  for (const size of [{width: 1001, height: 667}, {width: 101, height: 1001}]) {
    for (const [preset, unitW, unitH] of presets) {
      const crop = fitCropRatio({x: 3, y: 5, width: 1, height: 1}, size, preset);
      valid(crop, size);
      assert.equal(crop.width * unitH, crop.height * unitW);
      assert.equal(crop.width / unitW, Math.floor(Math.min(size.width / unitW, size.height / unitH)));
    }
  }
});

test('tiny sources reject impossible ratios instead of silently distorting them', () => {
  assert.deepEqual(fitCropRatio(fullCrop(1, 1), {width: 1, height: 1}, '1:1'), fullCrop(1, 1));
  for (const [preset] of presets.slice(1)) {
    assert.throws(() => fitCropRatio(fullCrop(1, 1), {width: 1, height: 1}, preset), errorCode('CROP_RATIO'));
  }
  assert.throws(() => fitCropRatio(rect, image, 'square'), errorCode('CROP_PRESET'));
});

test('moving a crop preserves its size, rounds deltas, and clamps both directions', () => {
  assert.deepEqual(moveCrop(rect, 10.6, -5.6, image), {x: 111, y: 44, width: 800, height: 600});
  assert.deepEqual(moveCrop(rect, 10000, -10000, image), {x: 400, y: 0, width: 800, height: 600});
  const forward = moveCrop(rect, 20, 30, image);
  assert.deepEqual(moveCrop(forward, -20, -30, image), rect);
});

test('free corner resize preserves the opposite corner and prevents crossing', () => {
  assert.deepEqual(resizeCrop(rect, 'se', 100, 80, image), {x: 100, y: 50, width: 900, height: 680});
  assert.deepEqual(resizeCrop(rect, 'nw', 20, 30, image), {x: 120, y: 80, width: 780, height: 570});
  assert.deepEqual(resizeCrop(rect, 'nw', 10000, 10000, image), {x: 899, y: 649, width: 1, height: 1});
  assert.deepEqual(resizeCrop(rect, 'se', -10000, -10000, image), {x: 100, y: 50, width: 1, height: 1});
});

test('all eight free handles change only their named edges and stay within bounds', () => {
  const source = {x: 100, y: 100, width: 200, height: 160};
  for (const handle of ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']) {
    const crop = resizeCrop(source, handle, 17, 23, image);
    valid(crop, image);
    assert.equal(crop.x, source.x + (handle.includes('w') ? 17 : 0));
    assert.equal(crop.y, source.y + (handle.includes('n') ? 23 : 0));
    assert.equal(crop.x + crop.width, source.x + source.width + (handle.includes('e') ? 17 : 0));
    assert.equal(crop.y + crop.height, source.y + source.height + (handle.includes('s') ? 23 : 0));
  }
});

test('ratio corner resize preserves the opposite corner and uses whole units', () => {
  const source = {x: 100, y: 100, width: 320, height: 240};
  for (const handle of ['nw', 'ne', 'sw', 'se']) {
    const crop = resizeCrop(source, handle, 43, 29, image, '4:3');
    valid(crop, image);
    assert.equal(crop.width * 3, crop.height * 4);
    assert.equal(crop.width % 4, 0);
    assert.equal(handle.includes('w') ? crop.x + crop.width : crop.x, handle.includes('w') ? 420 : 100);
    assert.equal(handle.includes('n') ? crop.y + crop.height : crop.y, handle.includes('n') ? 340 : 100);
  }
  assert.deepEqual(resizeCrop(source, 'se', 80, 0, image, '4:3'), {x: 100, y: 100, width: 400, height: 300});
});

test('ratio edge resize preserves the opposite edge and perpendicular center', () => {
  const source = {x: 100, y: 100, width: 320, height: 240};
  const right = resizeCrop(source, 'e', 80, 10000, image, '4:3');
  assert.deepEqual(right, {x: 100, y: 70, width: 400, height: 300});
  const top = resizeCrop(source, 'n', 10000, -30, image, '4:3');
  assert.deepEqual(top, {x: 80, y: 70, width: 360, height: 270});
});

test('ratio resize clamps to source bounds without moving its anchored corner', () => {
  const source = {x: 100, y: 100, width: 320, height: 240};
  assert.deepEqual(resizeCrop(source, 'se', 100000, 100000, image, '4:3'), {x: 100, y: 100, width: 1064, height: 798});
  assert.deepEqual(resizeCrop(source, 'nw', 100000, 100000, image, '4:3'), {x: 416, y: 337, width: 4, height: 3});
});

test('integer fields preserve size for position edits and anchor top-left for size edits', () => {
  assert.deepEqual(setCropField(rect, 'x', 10000, image), {...rect, x: 400});
  assert.deepEqual(setCropField(rect, 'y', -100, image), {...rect, y: 0});
  assert.deepEqual(setCropField(rect, 'width', 10000, image), {...rect, width: 1100});
  assert.deepEqual(setCropField(rect, 'height', -100, image), {...rect, height: 1});
  assert.deepEqual(setCropField(rect, 'x', 12.6, image), {...rect, x: 13});
});

test('ratio field edits adjust the paired dimension with whole units and source bounds', () => {
  const source = {x: 100, y: 100, width: 320, height: 240};
  assert.deepEqual(setCropField(source, 'width', 401, image, '4:3'), {...source, width: 400, height: 300});
  assert.deepEqual(setCropField(source, 'height', 301, image, '4:3'), {...source, width: 400, height: 300});
  assert.deepEqual(setCropField(source, 'width', 100000, image, '4:3'), {...source, width: 1064, height: 798});
  assert.deepEqual(setCropField(source, 'height', 1, image, '4:3'), {...source, width: 4, height: 3});
});

test('impossible fixed ratios reject position fields as well as size edits and gestures', () => {
  const size = {width: 1, height: 1}, crop = fullCrop(1, 1);
  for (const field of ['x', 'y', 'width', 'height']) {
    assert.throws(() => setCropField(crop, field, 0, size, '16:9'), errorCode('CROP_RATIO'));
  }
  assert.throws(() => resizeCrop(crop, 'se', 0, 0, size, '16:9'), errorCode('CROP_RATIO'));
});

test('all ratio gestures remain exact and anchored across odd, tall, and tiny work areas', () => {
  for (const size of [{width: 17, height: 17}, {width: 1001, height: 667}, {width: 101, height: 1001}]) {
    for (const [preset, unitW, unitH] of presets) {
      const fitted = fitCropRatio(fullCrop(size.width, size.height), size, preset);
      const smaller = setCropField(fitted, 'width', Math.floor(fitted.width / 2), size, preset);
      const source = moveCrop(smaller, 7, 11, size);
      for (const handle of ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']) {
        for (const delta of [-100000, -17, 0, 17, 100000]) {
          const crop = resizeCrop(source, handle, delta, -delta, size, preset);
          valid(crop, size);
          assert.equal(crop.width * unitH, crop.height * unitW);
          if (handle.includes('w')) assert.equal(crop.x + crop.width, source.x + source.width);
          if (handle.includes('e')) assert.equal(crop.x, source.x);
          if (handle.includes('n')) assert.equal(crop.y + crop.height, source.y + source.height);
          if (handle.includes('s')) assert.equal(crop.y, source.y);
        }
      }
    }
  }
});

test('interactive helpers reject invalid numeric, field, handle, and preset inputs', () => {
  for (const value of [NaN, Infinity, undefined, '10']) {
    assert.throws(() => moveCrop(rect, value, 0, image), errorCode('CROP_NUMBER'));
    assert.throws(() => resizeCrop(rect, 'se', 0, value, image), errorCode('CROP_NUMBER'));
    assert.throws(() => setCropField(rect, 'width', value, image), errorCode('CROP_NUMBER'));
  }
  assert.throws(() => resizeCrop(rect, 'center', 0, 0, image), errorCode('CROP_HANDLE'));
  assert.throws(() => setCropField(rect, 'right', 1, image), errorCode('CROP_FIELD'));
  assert.throws(() => resizeCrop(rect, 'se', 1, 1, image, 'bad'), errorCode('CROP_PRESET'));
  assert.throws(() => setCropField(rect, 'x', 1, image, 'bad'), errorCode('CROP_PRESET'));
});

test('direct crop plan has one original-space tile and a zero source offset', () => {
  const plan = createCropPlan(1200, 900, rect);
  assert.equal(plan.mode, 'crop');
  assert.equal(plan.rows, 1); assert.equal(plan.columns, 1);
  assert.deepEqual(plan.crop, rect);
  assert.equal(plan.cropped, true);
  assert.deepEqual(plan.sourceOrigin, {x: 0, y: 0});
  assert.deepEqual(plan.tiles, [{index: 1, row: 1, column: 1, ...rect}]);
  assert.equal(createCropPlan(1200, 900, fullCrop(1200, 900)).cropped, false);
});

test('applied crop grid retains local coordinates and explicit original-source offset', () => {
  const plan = planCroppedSplit(1200, 900, {mode: 'grid', rows: 2, columns: 2}, rect);
  assert.deepEqual(plan.sourceOrigin, {x: 100, y: 50});
  assert.deepEqual(plan.crop, {x: 0, y: 0, width: 800, height: 600});
  assert.deepEqual(plan.tiles.map(t => [t.x, t.y, t.width, t.height]), [[0, 0, 400, 300], [400, 0, 400, 300], [0, 300, 400, 300], [400, 300, 400, 300]]);
});

test('all six rectangular split modes use the applied local work area', () => {
  const options = [
    {mode: 'grid', rows: 2, columns: 3},
    {mode: 'ruler', xCuts: [200, 500], yCuts: [300]},
    {mode: 'horizontal', pieces: 3}, {mode: 'vertical', pieces: 4},
    {mode: 'pixels', tileWidth: 300, tileHeight: 250},
    {mode: 'carousel', pieces: 3, ratio: 'portrait'},
  ];
  for (const option of options) {
    const result = planCroppedSplit(1200, 900, option, rect);
    assert.deepEqual(result, {...planSplit(800, 600, option), sourceOrigin: {x: 100, y: 50}}, option.mode);
    for (const tile of result.tiles) valid(tile, {width: 800, height: 600});
  }
});

test('carousel auto-crop remains local and composes with the explicit source origin', () => {
  const plan = planCroppedSplit(1200, 900, {mode: 'carousel', pieces: 3, ratio: 'portrait'}, rect);
  assert.deepEqual(plan.sourceOrigin, {x: 100, y: 50});
  assert.deepEqual(plan.crop, {x: 4, y: 135, width: 792, height: 330});
  assert.deepEqual(plan.tiles.map(t => [t.x + plan.sourceOrigin.x, t.y + plan.sourceOrigin.y, t.width, t.height]), [[104, 185, 264, 330], [368, 185, 264, 330], [632, 185, 264, 330]]);
});

test('all six shape plans retain byte-identical local paths, labels, guides, and tile bounds', () => {
  for (const preset of SHAPE_PRESETS) {
    const options = {mode: 'shapes', preset, rows: 2, columns: 3};
    const result = planCroppedSplit(1200, 900, options, rect);
    assert.deepEqual(result, {...planShapeSplit(800, 600, options), sourceOrigin: {x: 100, y: 50}}, preset);
    for (const tile of result.tiles) {
      valid(tile, {width: 800, height: 600});
      assert(tile.label.x >= 0 && tile.label.x <= 800 && tile.label.y >= 0 && tile.label.y <= 600);
      assert(!/NaN|Infinity/.test(tile.path));
    }
  }
});

test('uncropped planning adds only a fresh zero source origin', () => {
  const options = {mode: 'grid', rows: 2, columns: 2};
  assert.deepEqual(planCroppedSplit(1200, 900, options), {...planSplit(1200, 900, options), sourceOrigin: {x: 0, y: 0}});
});

test('cropping retains existing tile and minimum shape-size limits', () => {
  assert.throws(() => planCroppedSplit(1200, 900, {mode: 'pixels', tileWidth: 1, tileHeight: 1}, rect), /Maximum 400 tiles/);
  assert.throws(() => planCroppedSplit(1200, 900, {mode: 'shapes', preset: 'triangle', rows: 20, columns: 20}, rect), errorCode('SHAPE_TILE_LIMIT'));
  assert.throws(() => planCroppedSplit(1200, 900, {mode: 'shapes', preset: 'circle', rows: 1, columns: 1}, {x: 1, y: 1, width: 7, height: 7}), errorCode('SHAPE_CELL_SIZE'));
});

test('geometry operations do not mutate or alias caller-owned inputs', () => {
  const source = Object.freeze({...rect}), size = Object.freeze({...image});
  const options = Object.freeze({mode: 'ruler', xCuts: Object.freeze([100]), yCuts: Object.freeze([200])});
  const crops = [normalizeCrop(source, size), fitCropRatio(source, size, 'free'), moveCrop(source, 10, 10, size), resizeCrop(source, 'se', 10, 10, size), setCropField(source, 'width', 50, size)];
  for (const crop of crops) assert.notEqual(crop, source);
  const plan = createCropPlan(1200, 900, source);
  assert.notEqual(plan.crop, source); assert.notEqual(plan.tiles[0], source);
  assert.notEqual(plan.crop, plan.tiles[0]);
  assert.doesNotThrow(() => planCroppedSplit(1200, 900, options, source));
});

test('crop geometry remains browser-free and depends only on existing pure planners', () => {
  const source = readFileSync(new URL('../public/crop-geometry.mjs', import.meta.url), 'utf8');
  assert(!/\b(?:document|window|Path2D|OffscreenCanvas|HTMLCanvasElement|createImageBitmap)\b/.test(source));
  assert.deepEqual([...source.matchAll(/from\s+['"]([^'"]+)/g)].map(m => m[1]), ['./core.mjs', './shape-geometry.mjs']);
});
