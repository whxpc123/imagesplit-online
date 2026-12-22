import test from 'node:test';
import assert from 'node:assert/strict';
import { planPrint, mmToPt, PrintPlanError, PRINT_LIMITS } from '../public/print-layout.mjs';

const options = {
  imageWidth: 1500, imageHeight: 1000, orientation: 'portrait',
  marginMm: 10, overlapMm: 5, sizeMode: 'pages', axis: 'width', pageCount: 2
};

test('two width sheets preserve the full image at a common physical scale', () => {
  const p = planPrint(options);
  assert.deepEqual(p.paper, {widthMm: 210, heightMm: 297});
  assert.deepEqual(p.printable, {widthMm: 190, heightMm: 277});
  assert.deepEqual(p.grid, {columns: 2, rows: 1});
  assert.deepEqual(p.poster, {widthMm: 375, heightMm: 250});
  assert.deepEqual(p.coverage, {widthMm: 375, heightMm: 277});
  assert.equal(p.totalPages, 2);
  assert.equal(p.tiles[1].xMm, 185);
});

const near = (actual, expected, epsilon = 1e-7) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} differs from ${expected}`);
const errorCode = code => error => error instanceof PrintPlanError && error.code === code;

test('US Letter sheet size changes printable geometry before tiling', () => {
  const letter = planPrint({...options, paperSize: 'letter'});
  assert.deepEqual(letter.paper, {widthMm: 215.9, heightMm: 279.4});
  assert.deepEqual(letter.grid, {columns: 2, rows: 1});
  near(letter.printable.widthMm, 195.9);
  near(letter.poster.widthMm, 386.8);
  near(letter.tiles[1].xMm, 190.9);
  assert.throws(() => planPrint({...options, paperSize: 'legal'}), errorCode('invalid_setting'));
});

test('the plan and row-major tile records have the exact public contract', () => {
  const p = planPrint({...options, imageWidth: 1001, imageHeight: 1600});
  assert.deepEqual(Object.keys(p).sort(), ['imageWidth', 'imageHeight', 'paper', 'printable',
    'poster', 'coverage', 'grid', 'totalPages', 'marginMm', 'overlapMm', 'dpi', 'tiles'].sort());
  assert.equal(p.imageWidth, 1001);
  assert.equal(p.imageHeight, 1600);
  assert.equal(p.marginMm, 10);
  assert.equal(p.overlapMm, 5);
  p.tiles.forEach((t, index) => {
    const row = Math.floor(index / p.grid.columns), column = index % p.grid.columns;
    assert.deepEqual(Object.keys(t).sort(), ['index', 'row', 'column', 'label', 'xMm', 'yMm',
      'widthMm', 'heightMm', 'sx', 'sy', 'sw', 'sh', 'dxMm', 'dyMm', 'dwMm', 'dhMm'].sort());
    assert.equal(t.index, index);
    assert.equal(t.row, row);
    assert.equal(t.column, column);
    assert.equal(t.label, `R${row + 1}C${column + 1}`);
    assert.equal(t.xMm, column * 185);
    assert.equal(t.yMm, row * 272);
    assert.equal(t.widthMm, 190);
    assert.equal(t.heightMm, 277);
    assert.equal(t.dxMm, 10);
    assert.equal(t.dyMm, 10);
  });
  near(p.dpi, 1001 / (375 / 25.4));
});

test('exact boundaries and sub-epsilon noise do not create a trailing page', () => {
  for (const [widthMm, columns] of [[190, 1], [375, 2], [560, 3],
    [375 + 5e-8, 2], [375 + 2e-7, 3]]) {
    const p = planPrint({...options, imageWidth: 2000, imageHeight: 800,
      sizeMode: 'length', lengthCm: widthMm / 10});
    assert.equal(p.grid.columns, columns);
    assert.equal(p.grid.rows, 1);
    assert.ok(p.tiles.every(t => t.dwMm > 0 && t.dhMm > 0));
  }
});

test('every supported sheet count is exact on either axis with fractional controls', () => {
  for (const orientation of ['portrait', 'landscape']) {
    for (const axis of ['width', 'height']) {
      for (const [marginMm, overlapMm] of [[0, 0], [.3, .2], [10, 5], [40, 40]]) {
        for (let pageCount = 1; pageCount <= 20; pageCount++) {
          const p = planPrint({...options, orientation, axis, marginMm, overlapMm, pageCount,
            imageWidth: axis === 'width' ? 30000 : 1000,
            imageHeight: axis === 'width' ? 1000 : 30000});
          assert.equal(p.grid[axis === 'width' ? 'columns' : 'rows'], pageCount);
          assert.equal(p.totalPages, pageCount);
          near(p.poster[`${axis}Mm`], p.coverage[`${axis}Mm`]);
          assert.ok(p.tiles.every(t => t.dwMm > 0 && t.dhMm > 0));
        }
      }
    }
  }
});

test('zero overlap and zero margin cover edge-to-edge A4 without extra pages', () => {
  const p = planPrint({...options, imageWidth: 420, imageHeight: 594,
    marginMm: 0, overlapMm: 0});
  assert.deepEqual(p.grid, {columns: 2, rows: 2});
  assert.deepEqual(p.poster, {widthMm: 420, heightMm: 594});
  assert.deepEqual(p.coverage, p.poster);
  assert.equal(p.tiles.at(-1).xMm, 210);
  assert.equal(p.tiles.at(-1).yMm, 297);
  assert.equal(p.tiles.at(-1).dxMm, 0);
});

test('height-axis page sizing derives width without distorting the source', () => {
  const p = planPrint({...options, imageWidth: 1000, imageHeight: 2000,
    axis: 'height', pageCount: 3});
  assert.deepEqual(p.poster, {widthMm: 410.5, heightMm: 821});
  assert.deepEqual(p.grid, {columns: 3, rows: 3});
});

test('centimetre sizing uses the selected axis with both paper orientations', () => {
  for (const orientation of ['portrait', 'landscape']) {
    for (const axis of ['width', 'height']) {
      const p = planPrint({...options, orientation, sizeMode: 'length', axis, lengthCm: 40});
      assert.deepEqual(p.paper, orientation === 'portrait'
        ? {widthMm: 210, heightMm: 297} : {widthMm: 297, heightMm: 210});
      near(p.poster[`${axis}Mm`], 400);
      near(p.poster.widthMm / p.poster.heightMm, 1.5);
    }
  }
});

test('partial final rows and columns keep their original scale and white remainder', () => {
  const p = planPrint({...options, imageWidth: 1001, imageHeight: 1001,
    sizeMode: 'length', lengthCm: 40});
  assert.deepEqual(p.grid, {columns: 3, rows: 2});
  const last = p.tiles.at(-1);
  assert.equal(last.xMm, 370);
  assert.equal(last.yMm, 272);
  assert.equal(last.dwMm, 30);
  assert.equal(last.dhMm, 128);
  assert.equal(last.widthMm, 190);
  assert.equal(last.heightMm, 277);
  near(last.sx + last.sw, 1001);
  near(last.sy + last.sh, 1001);
  near(last.sw / last.dwMm, 1001 / 400);
  near(last.sh / last.dhMm, 1001 / 400);
});

test('fractional source coordinates preserve the complete duplicate overlap', () => {
  const p = planPrint({...options, imageWidth: 1001, imageHeight: 667});
  const [left, right] = p.tiles;
  assert.ok(!Number.isInteger(right.sx));
  near(right.sx, 185 * 1001 / 375);
  near(left.sx + left.sw - right.sx, 5 * 1001 / 375);
  near(right.sx + right.sw, 1001);
  near(right.sy + right.sh, 667);
});

test('small physical images use one sheet without filling or stretching it', () => {
  const p = planPrint({...options, sizeMode: 'length', lengthCm: 1});
  assert.deepEqual(p.grid, {columns: 1, rows: 1});
  assert.equal(p.poster.widthMm, 10);
  assert.equal(p.tiles[0].dwMm, 10);
  near(p.tiles[0].dhMm, 20 / 3);
  near(p.tiles[0].sw, 1500);
  near(p.tiles[0].sh, 1000);
});

test('varied valid grids cover the full image with finite, consistent source placement', () => {
  for (const orientation of ['portrait', 'landscape']) {
    for (const marginMm of [0, 10, 40]) {
      for (const overlapMm of [0, 5, 40]) {
        for (const axis of ['width', 'height']) {
          for (const pageCount of [1, 2, 5]) {
            const p = planPrint({...options, imageWidth: 1237, imageHeight: 1919,
              orientation, marginMm, overlapMm, axis, pageCount});
            near(p.poster.widthMm / p.poster.heightMm, 1237 / 1919);
            near(p.coverage.widthMm, p.grid.columns * p.printable.widthMm - (p.grid.columns - 1) * overlapMm);
            near(p.coverage.heightMm, p.grid.rows * p.printable.heightMm - (p.grid.rows - 1) * overlapMm);
            assert.ok(p.coverage.widthMm + 1e-7 >= p.poster.widthMm);
            assert.ok(p.coverage.heightMm + 1e-7 >= p.poster.heightMm);
            const xScale = 1237 / p.poster.widthMm, yScale = 1919 / p.poster.heightMm;
            p.tiles.forEach(t => {
              for (const value of Object.values(t)) if (typeof value === 'number') assert.ok(Number.isFinite(value));
              assert.ok(t.sw > 0 && t.sh > 0 && t.dwMm > 0 && t.dhMm > 0);
              assert.ok(t.sx >= 0 && t.sy >= 0 && t.sx + t.sw <= 1237 + 1e-7 && t.sy + t.sh <= 1919 + 1e-7);
              near(t.sx, t.xMm * xScale);
              near(t.sy, t.yMm * yScale);
              near(t.sw, t.dwMm * xScale);
              near(t.sh, t.dhMm * yScale);
              assert.ok(t.dxMm + t.dwMm <= p.paper.widthMm - marginMm + 1e-7);
              assert.ok(t.dyMm + t.dhMm <= p.paper.heightMm - marginMm + 1e-7);
            });
            const last = p.tiles.at(-1);
            near(last.sx + last.sw, 1237);
            near(last.sy + last.sh, 1919);
          }
        }
      }
    }
  }
});

test('invalid image dimensions are rejected before any geometry allocation', () => {
  for (const imageWidth of [undefined, null, '1500', NaN, Infinity, -1, 0, 1.5, 32768]) {
    assert.throws(() => planPrint({...options, imageWidth}), errorCode('invalid_image'));
  }
  for (const imageHeight of [undefined, NaN, Infinity, -1, 0, 1.5, 32768]) {
    assert.throws(() => planPrint({...options, imageHeight}), errorCode('invalid_image'));
  }
  assert.throws(() => planPrint({...options, imageWidth: 10000, imageHeight: 4001}), errorCode('invalid_image'));
  assert.throws(() => planPrint(), errorCode('invalid_image'));
});

test('image safety limits accept their valid boundaries', () => {
  assert.equal(planPrint({...options, imageWidth: 10000, imageHeight: 4000}).imageWidth, 10000);
  assert.equal(planPrint({...options, imageWidth: 32767, imageHeight: 1}).imageWidth, 32767);
});

test('invalid finite controls and enums use the invalid_setting error code', () => {
  for (const patch of [
    {orientation: 'diagonal'}, {sizeMode: 'pixels'}, {axis: 'depth'},
    ...[-1, 40.01, NaN, Infinity, '10', null].map(marginMm => ({marginMm})),
    ...[-1, 40.01, NaN, Infinity, '5', null].map(overlapMm => ({overlapMm})),
    ...[0, 21, 2.5, NaN, Infinity, '2', null, undefined].map(pageCount => ({pageCount})),
    ...[0, .99, 1000.01, NaN, Infinity, '40', null, undefined].map(lengthCm => ({sizeMode: 'length', lengthCm}))
  ]) assert.throws(() => planPrint({...options, ...patch}), errorCode('invalid_setting'), JSON.stringify(patch));
});

test('overlap is strictly below half of both printable sides', () => {
  // A4's smallest printable side at the maximum margin is 130 mm, so
  // the approved overlap maximum (40 mm) already satisfies this condition.
  for (const orientation of ['portrait', 'landscape']) {
    const p = planPrint({...options, orientation, marginMm: 40, overlapMm: 40});
    assert.ok(p.overlapMm < p.printable.widthMm / 2);
    assert.ok(p.overlapMm < p.printable.heightMm / 2);
  }
});

test('only the active size control affects validation and geometry', () => {
  assert.deepEqual(planPrint({...options, lengthCm: NaN}), planPrint(options));
  assert.deepEqual(planPrint({...options, sizeMode: 'length', lengthCm: 40, pageCount: NaN}),
    planPrint({...options, sizeMode: 'length', lengthCm: 40}));
});

test('exactly 100 pages are allowed and larger layouts fail rather than truncate', () => {
  const p = planPrint({...options, imageWidth: 1900, imageHeight: 2770,
    sizeMode: 'length', lengthCm: 190, overlapMm: 0});
  assert.equal(p.totalPages, 100);
  assert.equal(p.tiles.length, 100);
  assert.equal(p.tiles.at(-1).label, 'R10C10');
  assert.throws(() => planPrint({...options, imageWidth: 1900, imageHeight: 2770,
    sizeMode: 'length', lengthCm: 190.1, overlapMm: 0}), errorCode('page_limit'));
  assert.throws(() => planPrint({...options, imageWidth: 1, imageHeight: 32767}), errorCode('page_limit'));
});

test('cm upper boundary is accepted when the resulting page count stays within the limit', () => {
  const p = planPrint({...options, imageWidth: 10000, imageHeight: 1,
    sizeMode: 'length', lengthCm: 1000});
  assert.equal(p.poster.widthMm, 10000);
  assert.ok(p.totalPages <= 100);
});

test('millimetres convert to points without rounding fractional physical sizes', () => {
  assert.equal(mmToPt(0), 0);
  assert.equal(mmToPt(25.4), 72);
  near(mmToPt(210), 595.2755905511812);
  near(mmToPt(297), 841.8897637795276);
  near(mmToPt(.12345), .34993700787401577);
});

test('the exported safety constants are immutable and agree with input/output limits', () => {
  assert.ok(Object.isFrozen(PRINT_LIMITS));
  assert.equal(PRINT_LIMITS.bytes, 20 * 1024 * 1024);
  assert.equal(PRINT_LIMITS.pixels, 40000000);
  assert.equal(PRINT_LIMITS.edge, 32767);
  assert.equal(PRINT_LIMITS.pages, 100);
  assert.equal(PRINT_LIMITS.pageCount, 20);
  assert.equal(PRINT_LIMITS.marginMm, 40);
  assert.equal(PRINT_LIMITS.overlapMm, 40);
  assert.equal(PRINT_LIMITS.lengthCm, 1000);
});
