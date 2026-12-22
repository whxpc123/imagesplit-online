// The same physical plan feeds the on-screen preview and this exporter. No
// source image, canvas, settings control, or download state is read here.
import { mmToPt, PRINT_LIMITS } from './print-layout.mjs';

let libraryPromise;

function loadPdfLibrary() {
  if (!libraryPromise) {
    if (typeof process !== 'undefined' && process.versions?.node) {
      libraryPromise = import('pdf-lib');
    } else {
      libraryPromise = new Promise((resolve, reject) => {
        if (globalThis.PDFLib) {
          resolve(globalThis.PDFLib);
          return;
        }
        const script = document.createElement('script');
        script.src = new URL('./vendor/pdf-lib.min.js', import.meta.url).href;
        script.async = true;
        script.onload = () => {
          script.remove();
          if (globalThis.PDFLib) resolve(globalThis.PDFLib);
          else reject(new Error('The local PDF library could not be initialized.'));
        };
        script.onerror = () => {
          script.remove();
          reject(new Error('The local PDF library could not be loaded.'));
        };
        document.head.append(script);
      });
    }
    // A failed local load may be retried. Concurrent exports share one load.
    libraryPromise = libraryPromise.catch((error) => {
      libraryPromise = undefined;
      throw error;
    });
  }
  return libraryPromise;
}

function checkAborted(signal) {
  if (signal?.aborted) {
    const error = new Error('PDF generation was cancelled.');
    error.name = 'AbortError';
    throw error;
  }
}

async function yieldAndCheck(signal) {
  // A macrotask yields to Cancel/replacement/settings events, unlike an already
  // resolved promise. This also runs after the final page and serialization.
  await new Promise((resolve) => setTimeout(resolve, 0));
  checkAborted(signal);
}

function validatePlan(plan) {
  const positive = (value) => Number.isFinite(value) && value > 0;
  const nonnegative = (value) => Number.isFinite(value) && value >= 0;
  if (!plan || !positive(plan.paper?.widthMm) || !positive(plan.paper?.heightMm)
    || !positive(plan.poster?.widthMm) || !positive(plan.poster?.heightMm)
    || !nonnegative(plan.marginMm) || !Number.isInteger(plan.totalPages)
    || plan.totalPages < 1 || plan.totalPages > PRINT_LIMITS.pages
    || !Array.isArray(plan.tiles) || plan.tiles.length !== plan.totalPages) {
    throw new TypeError('Invalid print plan geometry.');
  }
  for (const tile of plan.tiles) {
    if (!tile || !nonnegative(tile.xMm) || !nonnegative(tile.yMm)
      || !nonnegative(tile.dxMm) || !nonnegative(tile.dyMm)
      || !positive(tile.dwMm) || !positive(tile.dhMm)
      || !Number.isInteger(tile.row) || tile.row < 0
      || !Number.isInteger(tile.column) || tile.column < 0) {
      throw new TypeError('Invalid print plan tile geometry.');
    }
  }
}

function drawCropMarks(page, plan, color) {
  const margin = plan.marginMm;
  const left = mmToPt(margin);
  const right = mmToPt(plan.paper.widthMm - margin);
  const bottom = mmToPt(margin);
  const top = mmToPt(plan.paper.heightMm - margin);
  const gap = mmToPt(1);
  const length = mmToPt(Math.min(3, margin - 1.5));
  const line = (x1, y1, x2, y2) => page.drawLine({
    start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.4, color,
  });
  // Both strokes of each corner are entirely in the paper margins. The 1 mm
  // gap keeps every mark off the printable area, including partial tiles.
  for (const y of [bottom, top]) {
    line(left - gap - length, y, left - gap, y);
    line(right + gap, y, right + gap + length, y);
  }
  for (const x of [left, right]) {
    line(x, bottom - gap - length, x, bottom - gap);
    line(x, top + gap, x, top + gap + length);
  }
}

/**
 * Build a physical-size poster PDF from prepared PNG/JPEG bytes.
 *
 * The original image is embedded once (PNG alpha is preserved). Each sheet
 * draws that shared image at exactly the same physical scale, clipped to the
 * tile's actual content rectangle. PDF coordinates start at the bottom-left;
 * the plan's coordinates start at the top-left, hence the Y conversions.
 */
export async function createPrintPdf({
  imageBytes, mimeType, plan, cropMarks = true, pageLabels = true, signal, onProgress,
}) {
  checkAborted(signal);
  if (!(imageBytes instanceof Uint8Array) || imageBytes.length === 0) {
    throw new TypeError('PDF input must contain PNG or JPEG image bytes.');
  }
  if (mimeType !== 'image/png' && mimeType !== 'image/jpeg') {
    throw new TypeError('PDF input must use PNG or JPEG images.');
  }
  validatePlan(plan);
  const {
    PDFDocument, StandardFonts, PrintScaling, rgb,
    pushGraphicsState, popGraphicsState, rectangle, clip, endPath,
  } = await loadPdfLibrary();
  checkAborted(signal);
  const pdf = await PDFDocument.create();
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const image = mimeType === 'image/png'
    ? await pdf.embedPng(imageBytes) : await pdf.embedJpg(imageBytes);
  checkAborted(signal);
  const showMarks = Boolean(cropMarks) && plan.marginMm >= 3;
  const showLabels = Boolean(pageLabels) && plan.marginMm >= 6;
  const font = showLabels ? await pdf.embedFont(StandardFonts.Helvetica) : null;
  const ink = rgb(0.25, 0.25, 0.25);
  const pageWidth = mmToPt(plan.paper.widthMm);
  const pageHeight = mmToPt(plan.paper.heightMm);
  for (const tile of plan.tiles) {
    checkAborted(signal);
    const page = pdf.addPage([pageWidth, pageHeight]);
    const clipY = pageHeight - mmToPt(tile.dyMm + tile.dhMm);
    page.pushOperators(
      pushGraphicsState(),
      rectangle(mmToPt(tile.dxMm), clipY, mmToPt(tile.dwMm), mmToPt(tile.dhMm)),
      clip(), endPath(),
    );
    page.drawImage(image, {
      x: mmToPt(plan.marginMm - tile.xMm),
      y: pageHeight - mmToPt(plan.marginMm + plan.poster.heightMm - tile.yMm),
      width: mmToPt(plan.poster.widthMm), height: mmToPt(plan.poster.heightMm),
    });
    page.pushOperators(popGraphicsState());
    if (showMarks) drawCropMarks(page, plan, ink);
    if (showLabels) {
      // Derive ASCII from structured coordinates, never from a filename or
      // arbitrary localized label. Keep the text wholly in the bottom margin.
      const label = `R${tile.row + 1}C${tile.column + 1}`;
      const size = 6;
      page.drawText(label, {
        x: (pageWidth - font.widthOfTextAtSize(label, size)) / 2,
        y: mmToPt(1.5), size, font, color: ink,
      });
    }
    onProgress?.(pdf.getPageCount(), plan.totalPages);
    await yieldAndCheck(signal);
  }
  checkAborted(signal);
  const bytes = await pdf.save();
  await yieldAndCheck(signal);
  return bytes;
}
