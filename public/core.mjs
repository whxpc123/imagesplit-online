export const LIMITS = { bytes: 20 * 1024 * 1024, pixels: 40000000, edge: 32767, tiles: 400 };

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label}: ${min}–${max}`);
  return value;
}

export function planSplit(width, height, options = {}) {
  integer(width, 1, LIMITS.edge, 'Width');
  integer(height, 1, LIMITS.edge, 'Height');
  if (width * height > LIMITS.pixels) throw new Error('Image exceeds 40 megapixels');
  const mode = options.mode || 'grid';
  let rows = 1, columns = 1;
  let crop = { x: 0, y: 0, width, height };
  let xs, ys;
  if (mode === 'grid') {
    rows = integer(options.rows, 1, Math.min(20, height), 'Rows');
    columns = integer(options.columns, 1, Math.min(20, width), 'Columns');
  } else if (mode === 'ruler') {
    xs = cutCoordinates(width, options.xCuts || []);
    ys = cutCoordinates(height, options.yCuts || []);
    columns = xs.length - 1; rows = ys.length - 1;
  } else if (mode === 'horizontal' || mode === 'vertical') {
    const pieces = integer(options.pieces, 2, Math.min(200, mode === 'horizontal' ? height : width), 'Pieces');
    if (mode === 'horizontal') rows = pieces;
    else columns = pieces;
  } else if (mode === 'pixels') {
    integer(options.tileWidth, 1, LIMITS.edge, 'Tile width');
    integer(options.tileHeight, 1, LIMITS.edge, 'Tile height');
    columns = Math.ceil(width / options.tileWidth);
    rows = Math.ceil(height / options.tileHeight);
  } else if (mode === 'carousel') {
    columns = integer(options.pieces, 2, Math.min(20, width), 'Slides');
    const ratio = options.ratio || 'original';
    if (!['original', 'square', 'portrait'].includes(ratio)) throw new Error('Unknown aspect ratio');
    if (ratio !== 'original') {
      // Integer units produce EXACT square or 4:5 tiles, with no fractional cuts.
      const unitW = ratio === 'square' ? 1 : 4;
      const unitH = ratio === 'square' ? 1 : 5;
      const unit = Math.floor(Math.min(width / (columns * unitW), height / unitH));
      if (unit < 1) throw new Error('Image too small for these slides');
      crop.width = unit * unitW * columns;
      crop.height = unit * unitH;
      crop.x = Math.floor((width - crop.width) / 2);
      crop.y = Math.floor((height - crop.height) / 2);
    }
  } else throw new Error('Unknown split mode');
  if (rows * columns > LIMITS.tiles) throw new Error('Maximum 400 tiles. Use fewer cuts or larger tiles.');
  const tiles = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = xs ? xs[column] : mode === 'pixels' ? column * options.tileWidth : Math.floor(column * crop.width / columns);
      const y = ys ? ys[row] : mode === 'pixels' ? row * options.tileHeight : Math.floor(row * crop.height / rows);
      const right = xs ? xs[column + 1] : mode === 'pixels' ? Math.min(width, x + options.tileWidth) : Math.floor((column + 1) * crop.width / columns);
      const bottom = ys ? ys[row + 1] : mode === 'pixels' ? Math.min(height, y + options.tileHeight) : Math.floor((row + 1) * crop.height / rows);
      tiles.push({ index: tiles.length + 1, row: row + 1, column: column + 1, x: crop.x + x, y: crop.y + y, width: right - x, height: bottom - y });
    }
  }
  return { rows, columns, crop, cropped: crop.width !== width || crop.height !== height, tiles };
}

export function cutCoordinates(edge, cuts) {
  integer(edge, 1, LIMITS.edge, 'Edge');
  for (const cut of cuts) integer(cut, 1, edge - 1, 'Cut');
  if (new Set(cuts).size !== cuts.length) throw new Error('Cuts must have different coordinates');
  return [0, ...cuts.slice().sort((a,b) => a - b), edge];
}

export function fitImage(imageWidth, imageHeight, cell, fill = 'contain') {
  const scale = (fill === 'cover' ? Math.max : Math.min)(cell.width / imageWidth, cell.height / imageHeight);
  const width = imageWidth * scale, height = imageHeight * scale;
  return { x: cell.x + (cell.width - width) / 2, y: cell.y + (cell.height - height) / 2, width, height };
}

export function planMerge(width, height, { mode = 'grid', rows = 3, columns = 3, xCuts = [], yCuts = [], gap = 0 } = {}) {
  integer(gap, 0, 100, 'Gap');
  const split = planSplit(width, height, mode === 'custom' ? {mode:'ruler', xCuts, yCuts} : {mode:'grid', rows, columns});
  const cells = split.tiles.map(tile => {
    // Split a gap between adjacent cells; the outside edges stay flush.
    const left = tile.column > 1 ? Math.ceil(gap / 2) : 0;
    const top = tile.row > 1 ? Math.ceil(gap / 2) : 0;
    const right = tile.column < split.columns ? Math.floor(gap / 2) : 0;
    const bottom = tile.row < split.rows ? Math.floor(gap / 2) : 0;
    const width = tile.width - left - right, height = tile.height - top - bottom;
    if (width < 1 || height < 1) throw new Error('Gap is too large for these cells');
    return {...tile, x: tile.x + left, y: tile.y + top, width, height};
  });
  return { ...split, cells };
}

export function safeName(name) {
  return name.replace(/\.[^.]+$/, '').normalize('NFKC').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'image';
}

export function tileName(name, tile, format) {
  return `${safeName(name)}_${String(tile.index).padStart(3, '0')}_r${tile.row}_c${tile.column}.${format}`;
}

const crcTable = Uint32Array.from({length: 256}, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i & 1) ? (0xedb88320 ^ (i >>> 1)) : (i >>> 1);
  return i >>> 0;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// PNG/JPEG/WebP are already compressed. ZIP STORE avoids a compressor dependency.
export function makeZip(files) {
  const locals = [], directory = [];
  let offset = 0, directorySize = 0;
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const data = file.data;
    if (name.length > 65535 || data.length > 0xffffffff) throw new Error('ZIP entry too large');
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x800, true);
    lv.setUint16(12, 0x21, true); lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length), cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x800, true); cv.setUint16(14, 0x21, true); cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true); central.set(name, 46);
    locals.push(local, data); directory.push(central);
    offset += local.length + data.length; directorySize += central.length;
  }
  if (files.length > 65535 || offset + directorySize > 0xffffffff) throw new Error('ZIP too large');
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, directorySize, true); ev.setUint32(16, offset, true);
  return new Blob([...locals, ...directory, end], {type: 'application/zip'});
}
