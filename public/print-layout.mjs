// Shared by the preview and PDF exporter. All physical calculations stay in
// millimetres; source coordinates remain fractional to avoid seams or scaling.
export const PRINT_LIMITS = Object.freeze({
  bytes: 20 * 1024 * 1024, pixels: 40000000, edge: 32767,
  pages: 100, pageCount: 20, marginMm: 40, overlapMm: 40, lengthCm: 1000
});

const PAPER_DIMENSIONS_MM = {
  a4: [210, 297],
  letter: [215.9, 279.4]
};

export class PrintPlanError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PrintPlanError';
    this.code = code;
  }
}

export const mmToPt = mm => mm * 72 / 25.4;

const count = (length, extent, overlap) =>
  Math.max(1, 1 + Math.ceil((length - extent - 1e-7) / (extent - overlap)));
const covered = (n, extent, overlap) => n * extent - (n - 1) * overlap;
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

export function planPrint(options = {}) {
  const {imageWidth, imageHeight, orientation, marginMm, overlapMm,
    sizeMode, axis, pageCount, lengthCm, paperSize = 'a4'} = options ?? {};
  if (!Number.isInteger(imageWidth) || !Number.isInteger(imageHeight)
    || !inRange(imageWidth, 1, PRINT_LIMITS.edge) || !inRange(imageHeight, 1, PRINT_LIMITS.edge)
    || imageWidth * imageHeight > PRINT_LIMITS.pixels) {
    throw new PrintPlanError('invalid_image');
  }
  if (!Object.hasOwn(PAPER_DIMENSIONS_MM, paperSize)
    || !['portrait', 'landscape'].includes(orientation)
    || !['pages', 'length'].includes(sizeMode) || !['width', 'height'].includes(axis)
    || !inRange(marginMm, 0, PRINT_LIMITS.marginMm)
    || !inRange(overlapMm, 0, PRINT_LIMITS.overlapMm)
    || (sizeMode === 'pages' && (!Number.isInteger(pageCount) || !inRange(pageCount, 1, PRINT_LIMITS.pageCount)))
    || (sizeMode === 'length' && !inRange(lengthCm, 1, PRINT_LIMITS.lengthCm))) {
    throw new PrintPlanError('invalid_setting');
  }
  const [shortEdge, longEdge] = PAPER_DIMENSIONS_MM[paperSize];
  const paper = orientation === 'portrait'
    ? {widthMm: shortEdge, heightMm: longEdge} : {widthMm: longEdge, heightMm: shortEdge};
  const printable = {widthMm: paper.widthMm - 2 * marginMm, heightMm: paper.heightMm - 2 * marginMm};
  if (overlapMm >= printable.widthMm / 2 || overlapMm >= printable.heightMm / 2) {
    throw new PrintPlanError('invalid_setting');
  }
  const axisLength = sizeMode === 'pages'
    ? covered(pageCount, printable[`${axis}Mm`], overlapMm) : lengthCm * 10;
  const scale = axisLength / (axis === 'width' ? imageWidth : imageHeight);
  const poster = axis === 'width'
    ? {widthMm: axisLength, heightMm: imageHeight * scale}
    : {widthMm: imageWidth * scale, heightMm: axisLength};
  const grid = {
    columns: count(poster.widthMm, printable.widthMm, overlapMm),
    rows: count(poster.heightMm, printable.heightMm, overlapMm)
  };
  const totalPages = grid.columns * grid.rows;
  // Check before allocating any tiles, even for extremely tall/narrow sources.
  if (!Number.isSafeInteger(totalPages) || totalPages < 1 || totalPages > PRINT_LIMITS.pages) {
    throw new PrintPlanError('page_limit');
  }
  const coverage = {
    widthMm: covered(grid.columns, printable.widthMm, overlapMm),
    heightMm: covered(grid.rows, printable.heightMm, overlapMm)
  };
  const tiles = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const xMm = column * (printable.widthMm - overlapMm);
      const yMm = row * (printable.heightMm - overlapMm);
      const dwMm = Math.min(printable.widthMm, poster.widthMm - xMm);
      const dhMm = Math.min(printable.heightMm, poster.heightMm - yMm);
      tiles.push({
        index: tiles.length, row, column, label: `R${row + 1}C${column + 1}`,
        xMm, yMm, widthMm: printable.widthMm, heightMm: printable.heightMm,
        sx: xMm / scale, sy: yMm / scale, sw: dwMm / scale, sh: dhMm / scale,
        dxMm: marginMm, dyMm: marginMm, dwMm, dhMm
      });
    }
  }
  return {imageWidth, imageHeight, paper, printable, poster, coverage, grid,
    totalPages, marginMm, overlapMm, dpi: 25.4 / scale, tiles};
}
