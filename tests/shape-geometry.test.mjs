import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHAPE_PRESETS, planShapeSplit } from '../public/shape-geometry.mjs';
import { planSplit } from '../public/core.mjs';

// Independent SVG reader: sample actual returned curves, never the planner's bounds.
function outline(path, steps = 60) {
  const tokens = path.match(/[MLCAZ]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi);
  const points = []; let i = 0, p, first;
  const point = () => ({ x: Number(tokens[i++]), y: Number(tokens[i++]) });
  while (i < tokens.length) {
    const command = tokens[i++];
    if (command === 'M' || command === 'L') { p = point(); points.push(p); first ||= p; }
    else if (command === 'C') {
      const a = p, b = point(), c = point(), d = point();
      for (let j = 1; j <= steps; j++) {
        const t = j / steps, s = 1 - t;
        points.push({ x: s ** 3 * a.x + 3 * s ** 2 * t * b.x + 3 * s * t ** 2 * c.x + t ** 3 * d.x,
          y: s ** 3 * a.y + 3 * s ** 2 * t * b.y + 3 * s * t ** 2 * c.y + t ** 3 * d.y });
      }
      p = d;
    } else if (command === 'A') {
      const rx = Number(tokens[i++]), ry = Number(tokens[i++]);
      i += 3; const d = point();
      // Circle output consists of two semicircles with sweep 1.
      const cx = (p.x + d.x) / 2, cy = (p.y + d.y) / 2;
      const start = Math.atan2((p.y - cy) / ry, (p.x - cx) / rx);
      for (let j = 1; j <= steps; j++) points.push({x: cx + rx * Math.cos(start + Math.PI * j / steps), y: cy + ry * Math.sin(start + Math.PI * j / steps)});
      p = d;
    } else if (command === 'Z') { if (p.x !== first.x || p.y !== first.y) points.push(first); p = first; }
    else throw new Error(`Unsupported command: ${command}`);
  }
  return points;
}
function inside(points, p) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
function distance(points, p) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  }
  return best;
}
function area(points) {
  return Math.abs(points.slice(1).reduce((sum, p, i) => sum + points[i].x * p.y - p.x * points[i].y, 0)) / 2;
}
function cubics(path) {
  let p; const curves = [];
  for (const m of path.matchAll(/([MLC])([^MLCAZ]*)/g)) {
    const n = m[2].trim().split(/[ ,]+/).map(Number);
    if (m[1] === 'C') { const next = n.slice(-2); curves.push([p, n.slice(0, 2), n.slice(2, 4), next]); p = next; }
    else p = n;
  }
  return curves;
}
const errorCode = code => error => error.code === code && Object.values(error.details).every(Number.isFinite);

test('presets have the six approved values in order', () => {
  assert.deepEqual(SHAPE_PRESETS, ['triangle', 'jigsaw', 'circle', 'heart', 'star', 'hexagon']);
});
test('triangle uses actual piece count and source coordinates', () => {
  const plan = planShapeSplit(1001, 667, {preset: 'triangle', rows: 2, columns: 3});
  assert.equal(plan.mode, 'shapes'); assert.equal(plan.group, 'complete'); assert.equal(plan.cropped, false);
  assert.deepEqual(plan.crop, {x: 0, y: 0, width: 1001, height: 667});
  assert.equal(plan.tiles.length, 12);
  assert.deepEqual(plan.tiles.map(t => t.index), Array.from({length: 12}, (_, i) => i + 1));
  const grid = planSplit(1001, 667, {mode: 'grid', rows: 2, columns: 3});
  grid.tiles.forEach((cell, i) => {
    const [a, b] = plan.tiles.slice(i * 2, i * 2 + 2);
    for (const t of [a, b]) for (const key of ['x', 'y', 'width', 'height', 'row', 'column']) assert.equal(t[key], cell[key]);
    assert.equal(a.part, 1); assert.equal(b.part, 2);
    assert(inside(outline(a.path), {x: cell.x + .8 * cell.width, y: cell.y + .2 * cell.height}));
    assert(inside(outline(b.path), {x: cell.x + .2 * cell.width, y: cell.y + .8 * cell.height}));
  });
});
test('400 is the limit on actual files', () => {
  assert.equal(planShapeSplit(1000, 1000, {preset: 'triangle', rows: 10, columns: 20}).tiles.length, 400);
  assert.throws(() => planShapeSplit(1000, 1000, {preset: 'triangle', rows: 20, columns: 20}), errorCode('SHAPE_TILE_LIMIT'));
  assert.equal(planShapeSplit(1000, 1000, {preset: 'jigsaw', rows: 20, columns: 20}).tiles.length, 400);
});
test('crop retains a centered true circle', () => {
  const p = planShapeSplit(300, 100, {preset: 'circle', rows: 1, columns: 1});
  assert.equal(p.group, 'crop'); assert.equal(p.cropped, true);
  assert.deepEqual([p.tiles[0].x, p.tiles[0].y, p.tiles[0].width, p.tiles[0].height], [100, 0, 100, 100]);
  assert.match(p.tiles[0].path, /A50 50/);
});
test('crop templates keep their own proportion and are centered in wide and tall cells', () => {
  for (const preset of ['circle', 'heart', 'star', 'hexagon']) {
    const shapes = [[500, 200], [200, 500]].map(([w, h]) => {
      const tile = planShapeSplit(w, h, {preset, rows: 1, columns: 1}).tiles[0];
      const points = outline(tile.path, 1000), xs = points.map(p => p.x), ys = points.map(p => p.y);
      const b = {left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys)};
      assert(Math.abs((b.left + b.right) / 2 - w / 2) < .001, preset);
      assert(Math.abs((b.top + b.bottom) / 2 - h / 2) < .001, preset);
      assert(inside(points, tile.label), preset);
      return (b.right - b.left) / (b.bottom - b.top);
    });
    assert(Math.abs(shapes[0] - shapes[1]) < 1e-6, preset);
  }
});
test('star has five upright outer vertices and inner radius 0.45; hexagon is regular and upright', () => {
  for (const [preset, vertices] of [['star', 10], ['hexagon', 6]]) {
    const t = planShapeSplit(200, 200, {preset, rows: 1, columns: 1}).tiles[0];
    const p = outline(t.path).slice(0, -1); assert.equal(p.length, vertices);
    assert.equal(p[0].y, Math.min(...p.map(v => v.y)));
    const cx = (Math.min(...p.map(v => v.x)) + Math.max(...p.map(v => v.x))) / 2;
    const cy = 100;
    // Derive the circumcenter from the first and third outer vertices.
    const centerY = preset === 'star' ? (p[2].y - p[0].y * Math.cos(2 * Math.PI / 5)) / (1 - Math.cos(2 * Math.PI / 5)) : cy;
    const radii = p.map(v => Math.hypot(v.x - cx, v.y - centerY));
    if (preset === 'star') radii.forEach((r, i) => assert(Math.abs(r / radii[0] - (i % 2 ? .45 : 1)) < 1e-10));
    else radii.forEach(r => assert(Math.abs(r - radii[0]) < 1e-10));
  }
});
test('jigsaw shared cubic edges are exactly reused in reverse', () => {
  const plan = planShapeSplit(301, 199, {preset: 'jigsaw', rows: 2, columns: 3});
  const all = plan.tiles.flatMap(t => cubics(t.path));
  assert.equal(all.length, 28); // 7 shared edges, two cubics each, two owners.
  for (const c of all) assert.equal(all.filter(other => JSON.stringify(other) === JSON.stringify([...c].reverse())).length, 1);
  assert.equal(plan.guides.filter(g => g.path.includes('C')).length, 7);
  assert(plan.tiles.some(t => t.width > 101 || t.height > 100), 'tabs expand export bounds');
});
test('jigsaw tab is limited to middle 40% and 15% neighboring minimum edge', () => {
  const plan = planShapeSplit(203, 101, {preset: 'jigsaw', rows: 1, columns: 2});
  const curved = plan.guides.find(g => g.path.includes('C'));
  const points = outline(curved.path);
  const off = points.filter(p => Math.abs(p.x - 101) > 1e-7);
  assert(off.every(p => p.y >= 30.3 && p.y <= 70.7));
  assert(Math.abs(Math.max(...points.map(p => Math.abs(p.x - 101))) - 15.15) < 1e-8);
  assert(plan.guides.filter(g => !g.path.includes('C')).every(g => !g.path.includes('A')));
});
test('all geometry is finite, closed, has tight integer source bounds and an interior label', () => {
  for (const preset of SHAPE_PRESETS) {
    const plan = planShapeSplit(997, 673, {preset, rows: 3, columns: 4});
    assert.equal(new Set(plan.guides.map(g => g.id)).size, plan.guides.length);
    for (const t of plan.tiles) {
      assert(t.path.endsWith('Z')); assert(!/NaN|Infinity/.test(t.path)); assert.equal(t.preset, preset);
      assert.equal(t.part, preset === 'triangle' ? (t.index % 2 ? 1 : 2) : 1);
      for (const key of ['index', 'row', 'column', 'x', 'y', 'width', 'height']) assert(Number.isInteger(t[key]), key);
      assert(t.width > 0 && t.height > 0 && t.x >= 0 && t.y >= 0 && t.x + t.width <= 997 && t.y + t.height <= 673);
      const points = outline(t.path, 1000);
      assert(inside(points, t.label), `${preset} label ${t.index}`);
      for (const p of points) assert(p.x >= t.x - 1e-8 && p.x <= t.x + t.width + 1e-8 && p.y >= t.y - 1e-8 && p.y <= t.y + t.height + 1e-8, preset);
      const xs = points.map(p => p.x), ys = points.map(p => p.y);
      assert(Math.min(...xs) - t.x < 1.001 && t.x + t.width - Math.max(...xs) < 1.001, preset);
      assert(Math.min(...ys) - t.y < 1.001 && t.y + t.height - Math.max(...ys) < 1.001, preset);
    }
  }
});
test('complete shapes partition an odd source without holes or positive-area overlaps', () => {
  for (const preset of ['triangle', 'jigsaw']) {
    const plan = planShapeSplit(151, 103, {preset, rows: 3, columns: 4});
    const paths = plan.tiles.map(t => outline(t.path));
    assert(Math.abs(paths.reduce((sum, p) => sum + area(p), 0) - 151 * 103) < 1e-7);
    for (let y = .5; y < 103; y += 2) for (let x = .5; x < 151; x += 2) {
      const p = {x, y};
      if (paths.some(path => distance(path, p) < .03)) continue;
      assert.equal(paths.filter(path => inside(path, p)).length, 1, `${preset} ${x},${y}`);
    }
  }
});
test('repeated plans are deterministic including guide order and curve bytes', () => {
  for (const preset of SHAPE_PRESETS) assert.deepEqual(planShapeSplit(1001, 667, {preset, rows: 2, columns: 3}), planShapeSplit(1001, 667, {preset, rows: 2, columns: 3}));
});
test('minimum cell dimensions and a two-piece jigsaw are enforced', () => {
  for (const [preset, minimum] of [['triangle', 2], ['jigsaw', 24], ['circle', 8], ['heart', 8], ['star', 8], ['hexagon', 8]]) {
    assert.throws(() => planShapeSplit(minimum * 2 - 1, minimum, {preset, rows: 1, columns: 2}), errorCode('SHAPE_CELL_SIZE'));
    assert.doesNotThrow(() => planShapeSplit(minimum * 2, minimum, {preset, rows: 1, columns: 2}));
  }
  assert.throws(() => planShapeSplit(200, 200, {preset: 'jigsaw', rows: 1, columns: 1}), errorCode('SHAPE_JIGSAW_MIN'));
});
test('invalid presets, dimensions, pixel counts and row/column inputs have localizable codes', () => {
  assert.throws(() => planShapeSplit(100, 100, {preset: 'custom', rows: 1, columns: 1}), errorCode('SHAPE_PRESET'));
  for (const width of [0, -1, 1.1, NaN, Infinity, 32768]) assert.throws(() => planShapeSplit(width, 100, {preset: 'circle', rows: 1, columns: 1}), errorCode('SHAPE_DIMENSIONS'));
  assert.throws(() => planShapeSplit(10000, 10000, {preset: 'circle', rows: 1, columns: 1}), errorCode('SHAPE_PIXELS'));
  for (const rows of [0, -1, 1.5, 21, undefined, '2']) assert.throws(() => planShapeSplit(100, 100, {preset: 'circle', rows, columns: 1}), errorCode('SHAPE_ROWS'));
  for (const columns of [0, 1.5, 21]) assert.throws(() => planShapeSplit(100, 100, {preset: 'circle', rows: 1, columns}), errorCode('SHAPE_COLUMNS'));
});
test('geometry module has no browser or runtime dependencies beyond existing core', () => {
  const source = readFileSync(new URL('../public/shape-geometry.mjs', import.meta.url), 'utf8');
  assert(!/\b(?:document|window|Path2D|OffscreenCanvas|HTMLCanvasElement)\b/.test(source));
  assert.deepEqual([...source.matchAll(/from\s+['"]([^'"]+)/g)].map(m => m[1]), ['./core.mjs']);
});
