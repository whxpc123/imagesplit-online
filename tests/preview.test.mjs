import test from 'node:test';
import assert from 'node:assert/strict';
import { previewRasterSize, previewGuidePositions } from '../public/preview.mjs';
import { planSplit } from '../public/core.mjs';

test('long-image preview keeps readable width rather than shrinking its long edge to 1400px', () => {
  assert.deepEqual(previewRasterSize(800, 8000), {width: 800, height: 8000});
  const large = previewRasterSize(1600, 16000);
  assert.ok(large.width >= 800, 'wide enough to inspect long-image text and cut lines');
  assert.ok(large.height >= 8000);
});

test('the reported portrait retains its detail and landscape previews fit the width budget', () => {
  assert.deepEqual(previewRasterSize(1086, 1448), {width: 1086, height: 1448});
  const landscape = previewRasterSize(1800, 1200);
  assert.equal(landscape.width, 1400);
  assert.ok(Math.abs(landscape.height - landscape.width * 1200 / 1800) < 1,
    'integer raster dimensions preserve the original aspect ratio within rounding');
});

test('small images are not upsampled, including single-pixel inputs', () => {
  for (const [width, height] of [[320, 240], [120, 320], [1, 1], [1, 64], [64, 1]]) {
    assert.deepEqual(previewRasterSize(width, height), {width, height});
  }
});

test('accepted 40MP and extreme-aspect inputs stay inside preview memory and edge limits', () => {
  for (const [width, height] of [
    [8000, 5000], [4000, 10000], [1600, 25000],
    [1221, 32760], [32767, 1220], [1, 32767], [32767, 1]
  ]) {
    assert.ok(width * height <= 40_000_000, 'fixture is accepted by the source-image limits');
    const size = previewRasterSize(width, height);
    assert.ok(Number.isInteger(size.width) && Number.isInteger(size.height));
    assert.ok(size.width >= 1 && size.height >= 1);
    assert.ok(size.width <= width && size.height <= height, 'never allocate an upsampled raster');
    assert.ok(size.width <= 1400 && size.height <= 16384, 'bounded canvas edges');
    assert.ok(size.width * size.height <= 8_000_000, 'display buffer stays within 8MP');
    assert.ok(Math.abs(size.width * height - size.height * width) <= width + height,
      'aspect-ratio rounding differs by at most one pixel per raster dimension');
  }
});

function closePositions(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((position, index) => assert.ok(Math.abs(position - expected[index]) < 1e-10,
    `guide ${index}: ${position} should match ${expected[index]}`));
}

test('odd-sized grids place guides at actual pixel cuts, not evenly rounded percentages', () => {
  const plan = planSplit(1601, 1001, {mode: 'grid', rows: 2, columns: 3});
  const guides = previewGuidePositions(plan);
  closePositions(guides.vertical, [533 / 1601 * 100, 1067 / 1601 * 100]);
  closePositions(guides.horizontal, [500 / 1001 * 100]);
  assert.notEqual(guides.vertical[0], 100 / 3, 'odd source pixels shift the real first cut');
});

test('carousel guides use nonzero crop offsets and exclude the crop origin from internal cuts', () => {
  for (const ratio of ['square', 'portrait']) {
    const plan = planSplit(1601, 1201, {mode: 'carousel', pieces: 3, ratio});
    assert.ok(plan.crop.x > 0 && plan.crop.y > 0, 'fixture crops both source axes');
    const guides = previewGuidePositions(plan);
    closePositions(guides.vertical, [100 / 3, 200 / 3]);
    assert.deepEqual(guides.horizontal, [], 'a crop offset is not a horizontal split');
  }
});

test('fixed-pixel guides preserve narrower last columns and shorter last rows', () => {
  const plan = planSplit(1601, 1001, {mode: 'pixels', tileWidth: 600, tileHeight: 400});
  const edge = plan.tiles.at(-1);
  assert.deepEqual([edge.width, edge.height], [401, 201]);
  const guides = previewGuidePositions(plan);
  closePositions(guides.vertical, [600 / 1601 * 100, 1200 / 1601 * 100]);
  closePositions(guides.horizontal, [400 / 1001 * 100, 800 / 1001 * 100]);
});

test('custom guides retain unequal cuts in coordinate order without changing the plan', () => {
  const plan = planSplit(1000, 800, {mode: 'ruler', xCuts: [900, 10, 350], yCuts: [600, 40]});
  const before = JSON.stringify(plan);
  const guides = previewGuidePositions(plan);
  assert.deepEqual(guides.vertical, [1, 35, 90]);
  assert.deepEqual(guides.horizontal, [5, 75]);
  assert.equal(JSON.stringify(plan), before, 'display guide calculation must preserve source/export geometry');
});

test('horizontal and vertical strips only receive guides on their split axis', () => {
  const horizontal = previewGuidePositions(planSplit(1000, 801, {mode: 'horizontal', pieces: 3}));
  assert.deepEqual(horizontal.vertical, []);
  closePositions(horizontal.horizontal, [100 / 3, 200 / 3]);
  const vertical = previewGuidePositions(planSplit(1001, 800, {mode: 'vertical', pieces: 3}));
  closePositions(vertical.vertical, [333 / 1001 * 100, 667 / 1001 * 100]);
  assert.deepEqual(vertical.horizontal, []);
});

test('single-tile plans have no internal guides, including one-pixel images', () => {
  for (const [width, height] of [[1601, 1001], [1, 1]]) {
    assert.deepEqual(previewGuidePositions(planSplit(width, height, {mode: 'grid', rows: 1, columns: 1})),
      {vertical: [], horizontal: []});
  }
});

test('400-tile grids draw 38 shared guides rather than repeated per-tile borders', () => {
  const plan = planSplit(2000, 2000, {mode: 'grid', rows: 20, columns: 20});
  assert.equal(plan.tiles.length, 400);
  const guides = previewGuidePositions(plan);
  const expected = Array.from({length: 19}, (_, index) => (index + 1) * 5);
  closePositions(guides.vertical, expected);
  closePositions(guides.horizontal, expected);
  assert.ok([...guides.vertical, ...guides.horizontal].every(position => position > 0 && position < 100));
});
