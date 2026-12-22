import {LIMITS, planSplit} from './core.mjs';
import {planShapeSplit} from './shape-geometry.mjs';

// All coordinates in this module refer to decoded image pixels. Display scale
// belongs to the editor; it must never affect the exported rectangle.
const RATIO_UNITS = Object.freeze({
  '1:1': [1, 1], '4:3': [4, 3], '3:4': [3, 4], '16:9': [16, 9], '9:16': [9, 16],
});
const HANDLES = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];
const FIELDS = ['x', 'y', 'width', 'height'];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function fail(code, details = {}) {
  const error = new Error(code);
  error.code = code;
  error.details = details;
  throw error;
}

function imageSize(size) {
  const width = size?.width, height = size?.height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > LIMITS.edge || height > LIMITS.edge) {
    fail('CROP_DIMENSIONS', {maxEdge: LIMITS.edge});
  }
  if (width * height > LIMITS.pixels) fail('CROP_PIXELS', {maxPixels: LIMITS.pixels});
  return {width, height};
}

function numeric(value) {
  if (!Number.isFinite(value)) fail('CROP_NUMBER');
  return Math.round(value);
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function ratioUnits(size, preset) {
  if (preset === 'free') return null;
  if (preset === 'original') {
    const divisor = gcd(size.width, size.height);
    return [size.width / divisor, size.height / divisor];
  }
  if (!Object.hasOwn(RATIO_UNITS, preset)) fail('CROP_PRESET');
  return RATIO_UNITS[preset];
}

function maximumUnits(width, height, units) {
  const [unitW, unitH] = units;
  const max = Math.floor(Math.min(width / unitW, height / unitH));
  if (max < 1) fail('CROP_RATIO', {minWidth: unitW, minHeight: unitH});
  return max;
}

export function fullCrop(width, height) {
  imageSize({width, height});
  return {x: 0, y: 0, width, height};
}

export function normalizeCrop(rect, size) {
  const {width, height} = imageSize(size);
  if (!rect || !FIELDS.every(field => Number.isFinite(rect[field]))) fail('CROP_RECT');
  const x = Math.round(rect.x), y = Math.round(rect.y);
  const w = Math.round(rect.width), h = Math.round(rect.height);
  // Intersect the two endpoints, including reverse drags. A rectangle entirely
  // beyond an image edge becomes the nearest one-pixel selection.
  const left = clamp(Math.min(x, x + w), 0, width - 1);
  const top = clamp(Math.min(y, y + h), 0, height - 1);
  const right = clamp(Math.max(x, x + w), left + 1, width);
  const bottom = clamp(Math.max(y, y + h), top + 1, height);
  return {x: left, y: top, width: right - left, height: bottom - top};
}

export function fitCropRatio(rect, size, preset) {
  size = imageSize(size);
  const crop = normalizeCrop(rect, size), units = ratioUnits(size, preset);
  if (!units) return crop;
  // A ratio change starts with the largest exact rectangle the image supports,
  // centered around the old selection before its position is clamped.
  const unit = maximumUnits(size.width, size.height, units);
  const width = unit * units[0], height = unit * units[1];
  return {
    x: clamp(Math.floor(crop.x + (crop.width - width) / 2), 0, size.width - width),
    y: clamp(Math.floor(crop.y + (crop.height - height) / 2), 0, size.height - height),
    width, height,
  };
}

export function moveCrop(rect, dx, dy, size) {
  size = imageSize(size);
  const crop = normalizeCrop(rect, size);
  dx = numeric(dx); dy = numeric(dy);
  return {...crop,
    x: clamp(crop.x + dx, 0, size.width - crop.width),
    y: clamp(crop.y + dy, 0, size.height - crop.height),
  };
}

export function resizeCrop(rect, handle, dx, dy, size, preset = 'free') {
  size = imageSize(size);
  const crop = normalizeCrop(rect, size), units = ratioUnits(size, preset);
  if (!HANDLES.includes(handle)) fail('CROP_HANDLE');
  dx = numeric(dx); dy = numeric(dy);
  const west = handle.includes('w'), east = handle.includes('e');
  const north = handle.includes('n'), south = handle.includes('s');
  const right = crop.x + crop.width, bottom = crop.y + crop.height;
  if (!units) {
    const x = west ? clamp(crop.x + dx, 0, right - 1) : crop.x;
    const y = north ? clamp(crop.y + dy, 0, bottom - 1) : crop.y;
    const endX = east ? clamp(right + dx, x + 1, size.width) : right;
    const endY = south ? clamp(bottom + dy, y + 1, size.height) : bottom;
    return {x, y, width: endX - x, height: endY - y};
  }

  const [unitW, unitH] = units;
  const anchorX = west ? right : crop.x, anchorY = north ? bottom : crop.y;
  const availableW = west ? anchorX : size.width - anchorX;
  const availableH = north ? anchorY : size.height - anchorY;
  let max, desired, x, y;
  if ((west || east) && (north || south)) {
    max = maximumUnits(availableW, availableH, units);
    // Either axis may drive a corner gesture. Use the larger movement measured
    // in ratio units, so a purely horizontal or vertical drag still resizes it.
    const horizontal = Math.abs(dx / unitW) >= Math.abs(dy / unitH);
    desired = horizontal ? (crop.width + (west ? -dx : dx)) / unitW :
      (crop.height + (north ? -dy : dy)) / unitH;
  } else if (west || east) {
    const centerY = crop.y + crop.height / 2;
    max = maximumUnits(availableW, 2 * Math.min(centerY, size.height - centerY), units);
    desired = (crop.width + (west ? -dx : dx)) / unitW;
  } else {
    const centerX = crop.x + crop.width / 2;
    max = maximumUnits(2 * Math.min(centerX, size.width - centerX), availableH, units);
    desired = (crop.height + (north ? -dy : dy)) / unitH;
  }
  const unit = clamp(Math.round(desired), 1, max), width = unit * unitW, height = unit * unitH;
  x = west ? anchorX - width : east ? anchorX : Math.floor(crop.x + (crop.width - width) / 2);
  y = north ? anchorY - height : south ? anchorY : Math.floor(crop.y + (crop.height - height) / 2);
  return {x, y, width, height};
}

export function setCropField(rect, field, value, size, preset = 'free') {
  size = imageSize(size);
  const crop = normalizeCrop(rect, size), units = ratioUnits(size, preset);
  if (!FIELDS.includes(field)) fail('CROP_FIELD');
  value = numeric(value);
  if (units) maximumUnits(size.width, size.height, units);
  if (field === 'x') return {...crop, x: clamp(value, 0, size.width - crop.width)};
  if (field === 'y') return {...crop, y: clamp(value, 0, size.height - crop.height)};
  if (!units) return {...crop, [field]: clamp(value, 1, size[field] - crop[field === 'width' ? 'x' : 'y'])};
  const max = maximumUnits(size.width - crop.x, size.height - crop.y, units);
  const unit = clamp(Math.round(value / units[field === 'width' ? 0 : 1]), 1, max);
  return {...crop, width: unit * units[0], height: unit * units[1]};
}

export function createCropPlan(width, height, rect) {
  const crop = normalizeCrop(rect, {width, height});
  return {mode: 'crop', rows: 1, columns: 1, crop,
    cropped: crop.x !== 0 || crop.y !== 0 || crop.width !== width || crop.height !== height,
    sourceOrigin: {x: 0, y: 0},
    tiles: [{index: 1, row: 1, column: 1, ...crop}],
  };
}

export function planCroppedSplit(width, height, options = {}, appliedCrop = null) {
  // Validate the original even when a small applied crop would fit the limits.
  const original = fullCrop(width, height);
  const crop = appliedCrop === null ? original : normalizeCrop(appliedCrop, {width, height});
  const plan = options.mode === 'shapes' ? planShapeSplit(crop.width, crop.height, options) :
    planSplit(crop.width, crop.height, options);
  // Keep crop, tiles, SVG paths, guides, and labels byte-for-byte local. Only
  // renderers compose sourceOrigin with those coordinates when reading pixels.
  return {...plan, sourceOrigin: {x: crop.x, y: crop.y}};
}
