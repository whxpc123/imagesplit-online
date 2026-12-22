import { PRINT_LIMITS } from './print-layout.mjs';

const MAX_SEGMENTS = 4096;
const MAX_IFD_ENTRIES = 1024;
const inputError = () => new Error('input');
const viewOf = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const matches = (bytes, offset, signature) => signature.every((byte, index) => bytes[offset + index] === byte);
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const textAt = (bytes, offset, text) => matches(bytes, offset, Array.from(text, character => character.charCodeAt(0)));

function validBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > PRINT_LIMITS.bytes) throw inputError();
}

function dimensions(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
    || width > PRINT_LIMITS.edge || height > PRINT_LIMITS.edge || width * height > PRINT_LIMITS.pixels) throw inputError();
  return { width, height };
}

function* jpegSegments(bytes) {
  if (!matches(bytes, 0, [255, 216])) throw inputError();
  const view = viewOf(bytes);
  let offset = 2;
  for (let count = 0; count < MAX_SEGMENTS && offset < bytes.length; count++) {
    if (bytes[offset++] !== 255) throw inputError();
    const padded=bytes[offset]===255;
    while (offset < bytes.length && bytes[offset] === 255) offset++;
    if (offset >= bytes.length) throw inputError();
    const marker = bytes[offset++];
    if (marker === 1) {yield {marker,start:offset,end:offset,requiresNormalization:true};continue;}
    if (marker === 0 || marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)
      || offset + 2 > bytes.length) throw inputError();
    const length = view.getUint16(offset);
    const start = offset + 2, end = offset + length;
    if (length < 2 || end > bytes.length) throw inputError();
    yield { marker, start, end, requiresNormalization:padded };
    offset = end;
    if (marker === 0xda) {
      // Accepted browser input has already been decoded. We only need to walk
      // bounded metadata segments, never entropy data, to detect EXIF rotation.
      if (!matches(bytes, bytes.length - 2, [255, 217])) throw inputError();
      return;
    }
  }
  throw inputError();
}

function* pngChunks(bytes) {
  if (!matches(bytes, 0, pngSignature)) throw inputError();
  const view = viewOf(bytes);
  let offset = 8;
  for (let count = 0; count < MAX_SEGMENTS && offset + 12 <= bytes.length; count++) {
    const length = view.getUint32(offset), start = offset + 8, end = start + length;
    if (end + 4 > bytes.length) throw inputError();
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (count === 0 && (type !== 'IHDR' || length !== 13)) throw inputError();
    yield { type, start, end, crcOffset: end };
    offset = end + 4;
    if (type === 'IEND') {
      if (length !== 0 || offset !== bytes.length) throw inputError();
      return;
    }
  }
  throw inputError();
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Orientation is a SHORT with count=1, stored inline in the primary IFD.
// Return null for absent/ambiguous/malformed orientation: canvas is safer than
// guessing how browser decoding interpreted damaged or conflicting metadata.
function tiffOrientation(bytes) {
  if (bytes.length < 8) return null;
  const little = matches(bytes, 0, [73, 73]);
  if (!little && !matches(bytes, 0, [77, 77])) return null;
  const view = viewOf(bytes);
  if (view.getUint16(2, little) !== 42) return null;
  const offset = view.getUint32(4, little);
  if (offset < 8 || offset + 2 > bytes.length) return null;
  const entries = view.getUint16(offset, little);
  if (entries > MAX_IFD_ENTRIES || offset + 2 + entries * 12 + 4 > bytes.length) return null;
  const next = view.getUint32(offset + 2 + entries * 12, little);
  if (next !== 0 && (next < 8 || next + 2 > bytes.length)) return null;
  let orientation = null;
  for (let index = 0; index < entries; index++) {
    const entry = offset + 2 + index * 12;
    if (view.getUint16(entry, little) !== 0x112) continue;
    if (orientation !== null || view.getUint16(entry + 2, little) !== 3 || view.getUint32(entry + 4, little) !== 1) return null;
    orientation = view.getUint16(entry + 8, little);
    if (orientation < 1 || orientation > 8) return null;
  }
  return orientation;
}

/** True when re-encoding the browser-decoded image is needed for reliable orientation. */
export function needsNormalization(bytes, mimeType) {
  try {
    validBytes(bytes);
    let metadata = 0;
    if (mimeType === 'image/jpeg') {
      for (const { marker, start, end, requiresNormalization } of jpegSegments(bytes)) {
        if(requiresNormalization)return true; // Browser accepts padding/TEM that pdf-lib does not.
        if (marker !== 0xe1) continue;
        // Unrecognized APP1 can contain XMP orientation. Prefer the browser's
        // decoded orientation rather than passing ambiguous metadata through.
        if (++metadata > 1 || end - start < 6 || !textAt(bytes, start, 'Exif\0\0')
          || tiffOrientation(bytes.subarray(start + 6, end)) !== 1) return true;
      }
      return false;
    }
    if (mimeType === 'image/png') {
      let hasImageData = false;
      for (const { type, start, end, crcOffset } of pngChunks(bytes)) {
        if(['acTL','fcTL','fdAT'].includes(type))return true; // pdf-lib cannot embed APNG; use the decoded static frame.
        if (type === 'IDAT') hasImageData = true;
        if (type !== 'eXIf') continue;
        // Limit CRC work on untrusted metadata as well as IFD entry traversal.
        if (++metadata > 1 || end - start > 65536
          || crc32(bytes.subarray(start - 4, end)) !== viewOf(bytes).getUint32(crcOffset)
          || tiffOrientation(bytes.subarray(start, end)) !== 1) return true;
      }
      return !hasImageData;
    }
  } catch {
    return true;
  }
  return true;
}

/**
 * Read encoded dimensions before allocating a browser decoder. Throws a
 * filename-free Error('input') for unsupported, malformed or oversized input.
 * EXIF can swap axes later; pixel count and maximum side are invariant.
 */
export function inspectPrintImage(bytes, mimeType) {
  validBytes(bytes);
  const view = viewOf(bytes);
  if (mimeType === 'image/png') {
    if (bytes.length < 33 || !matches(bytes, 0, pngSignature) || view.getUint32(8) !== 13 || !textAt(bytes, 12, 'IHDR')) throw inputError();
    return dimensions(view.getUint32(16), view.getUint32(20));
  }
  if (mimeType === 'image/jpeg') {
    let frame;
    for (const { marker, start, end } of jpegSegments(bytes)) {
      const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isFrame) {
        if (frame || end - start < 6) throw inputError();
        frame = dimensions(view.getUint16(start + 3), view.getUint16(start + 1));
      }
      if (marker === 0xda && frame) return frame;
    }
    throw inputError();
  }
  if (mimeType === 'image/webp') {
    if (bytes.length < 20 || !textAt(bytes, 0, 'RIFF') || !textAt(bytes, 8, 'WEBP') || view.getUint32(4, true) + 8 !== bytes.length) throw inputError();
    const frameSize = (type, start, length) => {
      if (type === 'VP8 ') {
        if (length < 10 || !matches(bytes, start + 3, [0x9d, 1, 0x2a])) throw inputError();
        return dimensions(view.getUint16(start + 6, true) & 0x3fff, view.getUint16(start + 8, true) & 0x3fff);
      }
      if (type === 'VP8L') {
        if (length < 5 || bytes[start] !== 0x2f) throw inputError();
        const packed = view.getUint32(start + 1, true);
        return dimensions((packed & 0x3fff) + 1, ((packed >>> 14) & 0x3fff) + 1);
      }
      return null;
    };
    const u24 = position => bytes[position] + bytes[position + 1] * 256 + bytes[position + 2] * 65536;
    let offset = 12, canvas, frame, animated = false;
    for (let count = 0; count < MAX_SEGMENTS && offset + 8 <= bytes.length; count++) {
      const length = view.getUint32(offset + 4, true), start = offset + 8, end = start + length;
      if (end + (length % 2) > bytes.length) throw inputError();
      const type = String.fromCharCode(...bytes.subarray(offset, offset + 4));
      if (type === 'VP8X') {
        if (length !== 10 || canvas || offset !== 12) throw inputError();
        canvas = dimensions(u24(start + 4) + 1, u24(start + 7) + 1);
        animated = Boolean(bytes[start] & 2);
      } else if (type === 'ANMF') {
        if (!canvas || !animated || length < 16) throw inputError();
        const area = dimensions(u24(start + 6) + 1, u24(start + 9) + 1);
        if (u24(start) * 2 + area.width > canvas.width || u24(start + 3) * 2 + area.height > canvas.height) throw inputError();
        let child = start + 16, childFrame;
        for (let n = 0; n < MAX_SEGMENTS && child + 8 <= end; n++) {
          const size = view.getUint32(child + 4, true), payload = child + 8;
          if (payload + size + (size % 2) > end) throw inputError();
          const childType = String.fromCharCode(...bytes.subarray(child, child + 4));
          const found = frameSize(childType, payload, size);
          if (found) {
            if (childFrame || found.width !== area.width || found.height !== area.height) throw inputError();
            childFrame = found;
          }
          child = payload + size + (size % 2);
        }
        if (child !== end || !childFrame) throw inputError();
      } else {
        const found = frameSize(type, start, length);
        if (found) {
          if (frame || animated || (canvas && (canvas.width !== found.width || canvas.height !== found.height))) throw inputError();
          frame = found;
        }
      }
      offset = end + (length % 2);
    }
    if (offset !== bytes.length || (!canvas && !frame)) throw inputError();
    return canvas || frame;
  }
  throw inputError();
}

function checkAborted(signal) {
  if (signal?.aborted) {
    const error = new Error('Image preparation was cancelled.');
    error.name = 'AbortError';
    throw error;
  }
}

/** Reuse safe PNG/JPEG bytes; rasterize only a decoded source requiring normalization. */
export async function preparePrintSource({ file, image, signal }) {
  checkAborted(signal);
  const width = image?.naturalWidth ?? image?.width;
  const height = image?.naturalHeight ?? image?.height;
  dimensions(width, height);
  if (file && ['image/png', 'image/jpeg'].includes(file.type)) {
    if (file.size > PRINT_LIMITS.bytes) throw inputError();
    const imageBytes = new Uint8Array(await file.arrayBuffer());
    checkAborted(signal);
    if (!needsNormalization(imageBytes, file.type)) return { imageBytes, mimeType: file.type };
  }
  checkAborted(signal);
  let canvas;
  try {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image preparation failed.');
    // The browser has already applied EXIF orientation. Reuse that exact
    // decoded image without applying any second rotation or physical upscaling.
    context.drawImage(image, 0, 0);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(result => {
      if (result?.type === 'image/png') resolve(result);
      else reject(new Error('Image preparation failed.'));
    }, 'image/png'));
    checkAborted(signal);
    // Encoding has taken its snapshot; release the raster before copying the
    // compressed blob into the byte buffer that the PDF library will consume.
    canvas.width = canvas.height = 1;
    const imageBytes = new Uint8Array(await blob.arrayBuffer());
    checkAborted(signal);
    return { imageBytes, mimeType: 'image/png' };
  } finally {
    if (canvas) canvas.width = canvas.height = 1;
  }
}
