import { LIMITS, planSplit } from './core.mjs';

export const SHAPE_PRESETS = Object.freeze(['triangle', 'jigsaw', 'circle', 'heart', 'star', 'hexagon']);

function fail(code, details = {}) {
  const error = new Error(code);
  error.code = code;
  error.details = details;
  throw error;
}
const point = (x, y) => ({x, y});
const line = (a, b) => ({a, b});
const cubic = (a, c1, c2, b) => ({a, c1, c2, b});
const xy = p => `${p.x} ${p.y}`;
const command = s => s.c1 ? `C${xy(s.c1)} ${xy(s.c2)} ${xy(s.b)}` : `L${xy(s.b)}`;
function pathOf(segments, close = false) {
  return `M${xy(segments[0].a)}${segments.map(command).join('')}${close ? 'Z' : ''}`;
}
function reversed(segments) {
  return [...segments].reverse().map(s => s.c1 ? cubic(s.b, s.c2, s.c1, s.a) : line(s.b, s.a));
}
function polygon(vertices) {
  return vertices.map((p, i) => line(p, vertices[(i + 1) % vertices.length]));
}

// Use derivative roots of each cubic, not its control polygon: controls can lie
// outside the actual curve and would unnecessarily enlarge the exported image.
function extrema(a, b, c, d) {
  const qa = -a + 3 * b - 3 * c + d;
  const qb = 2 * (a - 2 * b + c);
  const qc = b - a;
  const roots = [];
  if (Math.abs(qa) < 1e-12) {
    if (Math.abs(qb) >= 1e-12) roots.push(-qc / qb);
  } else {
    const discriminant = qb * qb - 4 * qa * qc;
    if (discriminant >= 0) {
      const root = Math.sqrt(discriminant);
      roots.push((-qb + root) / (2 * qa), (-qb - root) / (2 * qa));
    }
  }
  return roots.filter(t => t > 0 && t < 1).map(t => {
    const s = 1 - t;
    return s ** 3 * a + 3 * s ** 2 * t * b + 3 * s * t ** 2 * c + t ** 3 * d;
  });
}
function curveBounds(segments) {
  const xs = [], ys = [];
  for (const s of segments) {
    xs.push(s.a.x, s.b.x); ys.push(s.a.y, s.b.y);
    if (s.c1) {
      xs.push(...extrema(s.a.x, s.c1.x, s.c2.x, s.b.x));
      ys.push(...extrema(s.a.y, s.c1.y, s.c2.y, s.b.y));
    }
  }
  return {left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys)};
}
function integerBounds(bounds, width, height) {
  const x = Math.max(0, Math.floor(bounds.left)), y = Math.max(0, Math.floor(bounds.top));
  const right = Math.min(width, Math.ceil(bounds.right)), bottom = Math.min(height, Math.ceil(bounds.bottom));
  if (![x, y, right, bottom].every(Number.isFinite) || right <= x || bottom <= y) fail('SHAPE_GEOMETRY');
  return {x, y, width: right - x, height: bottom - y};
}

// Every shared edge is generated once. Its owner on the other side traverses
// these exact points/control points in reverse; no independent approximation.
function jigsawEdge(a, b, depth, direction) {
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
  const at = (t, offset = 0) => point(a.x + dx * t - dy / length * offset * direction,
    a.y + dy * t + dx / length * offset * direction);
  const start = at(.3), peak = at(.5, depth), end = at(.7);
  return [line(a, start), cubic(start, at(.38), at(.36, depth), peak),
    cubic(peak, at(.64, depth), at(.62), end), line(end, b)];
}
function gridEdges(grid, jigsaw) {
  const xs = [0, ...grid.tiles.slice(0, grid.columns).map(t => t.x + t.width)];
  const ys = [0, ...grid.tiles.filter(t => t.column === 1).map(t => t.y + t.height)];
  const horizontal = [], vertical = [], guides = [];
  const add = (id, segments) => { guides.push({id, path: pathOf(segments)}); return segments; };
  const neighborDepth = (a, b) => .15 * Math.min(a.width, a.height, b.width, b.height);
  for (let r = 0; r <= grid.rows; r++) {
    horizontal[r] = [];
    for (let c = 0; c < grid.columns; c++) {
      const a = point(xs[c], ys[r]), b = point(xs[c + 1], ys[r]);
      const internal = jigsaw && r > 0 && r < grid.rows;
      const depth = internal ? neighborDepth(grid.tiles[(r - 1) * grid.columns + c], grid.tiles[r * grid.columns + c]) : 0;
      horizontal[r][c] = add(`horizontal-${r}-${c + 1}`, internal ? jigsawEdge(a, b, depth, (r + c) % 2 ? 1 : -1) : [line(a, b)]);
    }
  }
  for (let r = 0; r < grid.rows; r++) {
    vertical[r] = [];
    for (let c = 0; c <= grid.columns; c++) {
      const a = point(xs[c], ys[r]), b = point(xs[c], ys[r + 1]);
      const internal = jigsaw && c > 0 && c < grid.columns;
      const depth = internal ? neighborDepth(grid.tiles[r * grid.columns + c - 1], grid.tiles[r * grid.columns + c]) : 0;
      vertical[r][c] = add(`vertical-${r + 1}-${c}`, internal ? jigsawEdge(a, b, depth, (r + c) % 2 ? 1 : -1) : [line(a, b)]);
    }
  }
  return {horizontal, vertical, guides};
}
function cropTemplate(preset) {
  if (preset === 'heart') {
    const notch = point(0, .25), left = point(-.5, .125), tip = point(0, 1), right = point(.5, .125);
    return [cubic(notch, point(0, 0), point(-.5, -.25), left),
      cubic(left, point(-.5, .375), point(0, .75), tip),
      cubic(tip, point(0, .75), point(.5, .375), right),
      cubic(right, point(.5, -.25), point(0, 0), notch)];
  }
  const count = preset === 'star' ? 10 : 6;
  return polygon(Array.from({length: count}, (_, i) => {
    const angle = -Math.PI / 2 + 2 * Math.PI * i / count;
    const radius = preset === 'star' && i % 2 ? .45 : 1;
    return point(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }));
}
function cropGeometry(cell, preset) {
  const cx = cell.x + cell.width / 2, cy = cell.y + cell.height / 2;
  if (preset === 'circle') {
    const radius = Math.min(cell.width, cell.height) / 2;
    return {path: `M${cx - radius} ${cy}A${radius} ${radius} 0 1 1 ${cx + radius} ${cy}A${radius} ${radius} 0 1 1 ${cx - radius} ${cy}Z`,
      bounds: {left: cx - radius, top: cy - radius, right: cx + radius, bottom: cy + radius}, label: point(cx, cy)};
  }
  const template = cropTemplate(preset), bounds = curveBounds(template);
  const scale = Math.min(cell.width / (bounds.right - bounds.left), cell.height / (bounds.bottom - bounds.top));
  const transform = p => point(cx + (p.x - (bounds.left + bounds.right) / 2) * scale,
    cy + (p.y - (bounds.top + bounds.bottom) / 2) * scale);
  const segments = template.map(s => s.c1 ? cubic(transform(s.a), transform(s.c1), transform(s.c2), transform(s.b)) : line(transform(s.a), transform(s.b)));
  return {path: pathOf(segments, true), bounds: curveBounds(segments),
    label: preset === 'heart' ? transform(point(0, .45)) : transform(point(0, 0))};
}

export function planShapeSplit(width, height, {preset = 'triangle', rows, columns} = {}) {
  if (!SHAPE_PRESETS.includes(preset)) fail('SHAPE_PRESET');
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > LIMITS.edge || height > LIMITS.edge) {
    fail('SHAPE_DIMENSIONS', {maxEdge: LIMITS.edge});
  }
  if (width * height > LIMITS.pixels) fail('SHAPE_PIXELS', {maxPixels: LIMITS.pixels});
  if (!Number.isInteger(rows) || rows < 1 || rows > 20) fail('SHAPE_ROWS', {min: 1, max: 20});
  if (!Number.isInteger(columns) || columns < 1 || columns > 20) fail('SHAPE_COLUMNS', {min: 1, max: 20});
  const count = rows * columns * (preset === 'triangle' ? 2 : 1);
  if (count > LIMITS.tiles) fail('SHAPE_TILE_LIMIT', {count, maxTiles: LIMITS.tiles});
  if (preset === 'jigsaw' && count < 2) fail('SHAPE_JIGSAW_MIN', {minTiles: 2});
  const minSize = preset === 'triangle' ? 2 : preset === 'jigsaw' ? 24 : 8;
  if (Math.floor(width / columns) < minSize || Math.floor(height / rows) < minSize) fail('SHAPE_CELL_SIZE', {minSize});
  const grid = planSplit(width, height, {mode: 'grid', rows, columns});
  const complete = preset === 'triangle' || preset === 'jigsaw';
  const edges = complete ? gridEdges(grid, preset === 'jigsaw') : null;
  const guides = edges ? edges.guides : [], tiles = [];
  const add = (cell, part, segments, label) => {
    tiles.push({index: tiles.length + 1, row: cell.row, column: cell.column, part, preset,
      ...integerBounds(curveBounds(segments), width, height), path: pathOf(segments, true), label});
  };
  for (const cell of grid.tiles) {
    const {x, y, width: w, height: h} = cell;
    if (preset === 'triangle') {
      const tl = point(x, y), tr = point(x + w, y), br = point(x + w, y + h), bl = point(x, y + h);
      add(cell, 1, polygon([tl, tr, br]), point(x + 2 * w / 3, y + h / 3));
      add(cell, 2, polygon([tl, br, bl]), point(x + w / 3, y + 2 * h / 3));
      guides.push({id: `diagonal-${cell.row}-${cell.column}`, path: pathOf([line(tl, br)])});
    } else if (preset === 'jigsaw') {
      const r = cell.row - 1, c = cell.column - 1;
      const segments = [...edges.horizontal[r][c], ...edges.vertical[r][c + 1],
        ...reversed(edges.horizontal[r + 1][c]), ...reversed(edges.vertical[r][c])];
      add(cell, 1, segments, point(x + w / 2, y + h / 2));
    } else {
      const shape = cropGeometry(cell, preset);
      const tile = {index: tiles.length + 1, row: cell.row, column: cell.column, part: 1, preset,
        ...integerBounds(shape.bounds, width, height), path: shape.path, label: shape.label};
      tiles.push(tile); guides.push({id: `outline-${cell.row}-${cell.column}`, path: shape.path});
    }
  }
  return {mode: 'shapes', preset, group: complete ? 'complete' : 'crop', rows, columns,
    crop: {x: 0, y: 0, width, height}, cropped: !complete, tiles, guides};
}
