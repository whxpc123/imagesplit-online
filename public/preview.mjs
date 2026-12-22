// Preview detail is sized by width, so tall images remain readable when scrolled.
// This budget affects the display buffer only; exports retain source pixels.
export function previewRasterSize(width, height) {
  const scale = Math.min(1, 1400 / width, 16384 / height, Math.sqrt(8_000_000 / (width * height)));
  return {width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale))};
}

// All split modes form a rectangular grid. Draw each shared boundary once,
// relative to the displayed crop rather than the original source image.
export function previewGuidePositions({crop, tiles}) {
  const internal = (axis, origin, length) => [...new Set(tiles.map(tile => tile[axis]))]
    .filter(position => position > origin && position < origin + length)
    .sort((a, b) => a - b)
    .map(position => (position - origin) / length * 100);
  return {
    vertical: internal('x', crop.x, crop.width),
    horizontal: internal('y', crop.y, crop.height)
  };
}
