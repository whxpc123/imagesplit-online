import {LIMITS} from './core.mjs';

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

const validSide = value => Number.isInteger(value) && value >= 1 && value <= LIMITS.edge;

/** Plan uncropped, proportional screenshot stitching in visible input order.
 * This pure function allocates no canvas and never changes the input records.
 */
export function planStitch(images, {mode = 'vertical', gap = 0, commonSize} = {}) {
  if (!Array.isArray(images)) fail('input', 'Images must be an array');
  if (images.length < 1 || images.length > 100) fail('count', 'Choose between 1 and 100 images');
  if (mode !== 'vertical' && mode !== 'horizontal') fail('input', 'Unknown stitch mode');
  if (!Number.isInteger(gap) || gap < 0 || gap > 100) fail('gap', 'Gap must be an integer between 0 and 100');

  let inputPixels = 0;
  let smallestSide = LIMITS.edge;
  const vertical = mode === 'vertical';
  // for…of visits sparse slots too, so a hole cannot silently become an empty cell.
  for (const source of images) {
    if (!source || !validSide(source.width) || !validSide(source.height)) fail('input', 'Each image needs valid integer dimensions');
    inputPixels += source.width * source.height;
    if (inputPixels > LIMITS.pixels) fail('pixels', 'Total input exceeds 40 megapixels');
    smallestSide = Math.min(smallestSide, vertical ? source.width : source.height);
  }
  if (commonSize === undefined) commonSize = smallestSide;
  else if (!validSide(commonSize)) fail('size', 'Common size must be a valid integer image side');
  if (commonSize > smallestSide) fail('upscale', 'Common size would enlarge an input image');

  let length = 0;
  let scaledCount = 0;
  const cells = images.map((source, index) => {
    const nativeSide = vertical ? source.width : source.height;
    const nativeOther = vertical ? source.height : source.width;
    const other = Math.max(1, Math.round(nativeOther * commonSize / nativeSide));
    if (commonSize !== nativeSide) scaledCount++;
    if (index > 0) length += gap;
    const cell = {index: index + 1, x: vertical ? 0 : length, y: vertical ? length : 0,
      width: vertical ? commonSize : other, height: vertical ? other : commonSize};
    length += other;
    return cell;
  });
  const width = vertical ? commonSize : length;
  const height = vertical ? length : commonSize;
  if (width > LIMITS.edge || height > LIMITS.edge || width * height > LIMITS.pixels) {
    fail('output', 'Stitched output exceeds image limits');
  }
  return {width, height, commonSize, cells, scaledCount};
}
