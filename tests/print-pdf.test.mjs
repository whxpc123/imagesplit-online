import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { createPrintPdf } from '../public/print-pdf.mjs';
import { planPrint } from '../public/print-layout.mjs';

const pt = (mm) => mm * 72 / 25.4;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);

// Real 3×2 RGBA PNG: the alpha channel must remain a PDF soft mask.
function pngFixture() {
  const crc32 = (bytes) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  const chunk = (kind, data) => {
    const type = Buffer.from(kind);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
    return Buffer.concat([size, type, data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(3, 0);
  header.writeUInt32BE(2, 4);
  header[8] = 8;
  header[9] = 6;
  const row = Buffer.from([0, 255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0]);
  return new Uint8Array(Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat([row, row]))), chunk('IEND', Buffer.alloc(0)),
  ]));
}

const png = pngFixture();

test('all pages use a 612 × 792 pt US Letter media box, rotated for landscape', async () => {
  for (const orientation of ['portrait', 'landscape']) {
    const plan = planPrint({
      imageWidth: 3, imageHeight: 2, paperSize: 'letter', orientation,
      sizeMode: 'pages', axis: 'width', pageCount: 2, marginMm: 10, overlapMm: 5
    });
    const pdf = await PDFDocument.load(await createPrintPdf({
      imageBytes: png, mimeType: 'image/png', plan
    }));
    assert.ok(plan.totalPages > 1);
    assert.equal(pdf.getPageCount(), plan.totalPages);
    for (const page of pdf.getPages()) {
      near(page.getWidth(), orientation === 'portrait' ? 612 : 792);
      near(page.getHeight(), orientation === 'portrait' ? 792 : 612);
    }
  }
});

const jpeg = new Uint8Array(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDlqKKK4j9OP//Z', 'base64'));

// Independent contract fixture: 375×250 mm poster, 2 portrait sheets, last
// sheet contains 190×250 mm content and leaves the rest of the paper white.
function portraitPlan(marginMm = 10) {
  const width = 210 - marginMm * 2;
  const height = 297 - marginMm * 2;
  const posterWidth = 2 * width - 5;
  const posterHeight = posterWidth * 2 / 3;
  return {
    imageWidth: 3, imageHeight: 2, paper: { widthMm: 210, heightMm: 297 },
    printable: { widthMm: width, heightMm: height },
    poster: { widthMm: posterWidth, heightMm: posterHeight },
    coverage: { widthMm: posterWidth, heightMm: height },
    grid: { columns: 2, rows: 1 }, totalPages: 2, marginMm, overlapMm: 5, dpi: 1,
    tiles: [0, 1].map((column) => ({
      index: column, row: 0, column, label: `R1C${column + 1}`,
      xMm: column * (width - 5), yMm: 0, widthMm: width, heightMm: height,
      sx: column * (width - 5) * 3 / posterWidth, sy: 0,
      sw: width * 3 / posterWidth, sh: 2,
      dxMm: marginMm, dyMm: marginMm, dwMm: width, dhMm: posterHeight,
    })),
  };
}

async function loadPdf(overrides = {}) {
  const bytes = await createPrintPdf({ imageBytes: png, mimeType: 'image/png', plan: portraitPlan(), ...overrides });
  assert.ok(bytes instanceof Uint8Array);
  return PDFDocument.load(bytes);
}

function pageContent(document, page) {
  const streams = page.node.Contents();
  const refs = streams.asArray ? streams.asArray() : [streams];
  return refs.map((ref) => {
    const stream = document.context.lookup(ref);
    assert.ok(stream instanceof PDFRawStream);
    return Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1');
  }).join('\n');
}

function imageRefs(page) {
  return page.node.Resources().lookup(PDFName.of('XObject')).values().map(String);
}

test('creates two real A4 portrait pages and disables viewer print scaling', async () => {
  const progress = [];
  const pdf = await loadPdf({ onProgress: (done, total) => progress.push([done, total]) });
  assert.equal(pdf.getPageCount(), 2);
  for (const page of pdf.getPages()) {
    near(page.getWidth(), pt(210));
    near(page.getHeight(), pt(297));
  }
  assert.equal(pdf.catalog.lookup(PDFName.of('ViewerPreferences')).get(PDFName.of('PrintScaling')).toString(), '/None');
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
});

test('reuses one source image across pages and preserves the PNG alpha mask', async () => {
  const pdf = await loadPdf();
  const refs = pdf.getPages().map(imageRefs);
  assert.equal(refs[0].length, 1);
  assert.deepEqual(refs[0], refs[1]);
  const images = pdf.context.enumerateIndirectObjects().filter(([, object]) =>
    object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype'))?.toString() === '/Image');
  // One RGB source and one soft mask, rather than separate raster crops.
  assert.equal(images.length, 2);
  assert.ok(images.some(([, image]) => image.dict.get(PDFName.of('SMask'))));
});

test('clips the shared image to partial content and moves it by the tile origin', async () => {
  const pdf = await loadPdf({ cropMarks: false, pageLabels: false });
  const contents = pdf.getPages().map((page) => pageContent(pdf, page));
  for (const content of contents) {
    assert.match(content, /re\s+W\s+n/);
    assert.equal((content.match(/\sDo\b/g) || []).length, 1);
    const rectangle = content.match(/([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re/);
    near(Number(rectangle[1]), pt(10));
    near(Number(rectangle[2]), pt(37));
    near(Number(rectangle[3]), pt(190));
    near(Number(rectangle[4]), pt(250));
  }
  const translations = contents.map((content) => [...content.matchAll(/1 0 0 1 ([-\d.]+) ([-\d.]+) cm/g)][0]);
  near(Number(translations[0][1]), pt(10));
  near(Number(translations[1][1]), pt(-175));
  near(Number(translations[1][2]), pt(37));
});

test('produces landscape A4 and embeds a real JPEG without an alpha mask', async () => {
  const plan = planPrint({
    imageWidth: 3, imageHeight: 2, orientation: 'landscape',
    marginMm: 10, overlapMm: 5, sizeMode: 'length', axis: 'width', lengthCm: 37.5,
  });
  const pdf = await loadPdf({ imageBytes: jpeg, mimeType: 'image/jpeg', plan });
  assert.equal(pdf.getPageCount(), 4);
  near(pdf.getPage(0).getWidth(), pt(297));
  near(pdf.getPage(0).getHeight(), pt(210));
  const contents = pdf.getPages().map((page) => pageContent(pdf, page));
  for (const [index, label] of ['R1C1', 'R1C2', 'R2C1', 'R2C2'].entries()) {
    assert.match(contents[index], new RegExp(`<${Buffer.from(label).toString('hex').toUpperCase()}>`));
  }
  const lastClip = contents[3].match(/([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re/);
  near(Number(lastClip[1]), pt(10));
  near(Number(lastClip[2]), pt(135));
  near(Number(lastClip[3]), pt(103));
  near(Number(lastClip[4]), pt(65));
  assert.ok(pdf.getPages().every((page) => imageRefs(page)[0] === imageRefs(pdf.getPage(0))[0]));
  const images = pdf.context.enumerateIndirectObjects().filter(([, object]) =>
    object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype'))?.toString() === '/Image');
  assert.equal(images.length, 1);
  assert.equal(images[0][1].dict.get(PDFName.of('Filter')).toString(), '/DCTDecode');
});

test('zero margin suppresses crop marks and page labels while retaining full-size clipping', async () => {
  const pdf = await loadPdf({ plan: portraitPlan(0), cropMarks: true, pageLabels: true });
  const content = pageContent(pdf, pdf.getPage(0));
  assert.doesNotMatch(content, /\bBT\b|\bTj\b|\bS\b/);
  assert.match(content, /0 [\d.]+ [\d.]+ [\d.]+ re\s+W\s+n/);
});

test('marks appear from 3 mm and ASCII row-column labels only from 6 mm', async () => {
  const below3 = await loadPdf({ plan: portraitPlan(2.99), cropMarks: true, pageLabels: true });
  assert.doesNotMatch(pageContent(below3, below3.getPage(0)), /\bBT\b|\bS\b/);
  const at3 = await loadPdf({ plan: portraitPlan(3), cropMarks: true, pageLabels: true });
  const content3 = pageContent(at3, at3.getPage(0));
  assert.match(content3, /\bS\b/);
  assert.doesNotMatch(content3, /\bBT\b/);
  const lines = [...content3.matchAll(/([-\d.]+) ([-\d.]+) m\s+([-\d.]+) ([-\d.]+) l/g)];
  assert.equal(lines.length, 8);
  for (const line of lines) {
    for (const [x, y] of [[Number(line[1]), Number(line[2])], [Number(line[3]), Number(line[4])]]) {
      assert.ok(x >= 0 && x <= pt(210) && y >= 0 && y <= pt(297), 'mark remains on the paper');
      assert.ok(x < pt(3) || x > pt(207) || y < pt(3) || y > pt(294), 'mark remains outside the image');
    }
  }
  const at6 = await loadPdf({ plan: portraitPlan(6), cropMarks: true, pageLabels: true });
  const contents = at6.getPages().map((page) => pageContent(at6, page));
  assert.match(contents[0], /<52314331>/);
  assert.match(contents[1], /<52314332>/);
  const labelY = Number(contents[0].match(/1 0 0 1 [\d.]+ ([\d.]+) Tm/)[1]);
  assert.ok(labelY < pt(6), 'label must sit in the bottom margin');
});

test('already aborted work rejects before parsing image data', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(createPrintPdf({ imageBytes: new Uint8Array(), mimeType: 'image/png', plan: portraitPlan(), signal: controller.signal }), { name: 'AbortError' });
});

test('yields to event-loop cancellation between pages', async () => {
  const controller = new AbortController();
  const progress = [];
  await assert.rejects(createPrintPdf({
    imageBytes: png, mimeType: 'image/png', plan: portraitPlan(), signal: controller.signal,
    onProgress(done) {
      progress.push(done);
      if (done === 1) setTimeout(() => controller.abort(), 0);
    },
  }), { name: 'AbortError' });
  assert.deepEqual(progress, [1]);
});

test('cancellation at final-page progress cannot return stale bytes', async () => {
  const controller = new AbortController();
  await assert.rejects(createPrintPdf({
    imageBytes: png, mimeType: 'image/png', plan: portraitPlan(), signal: controller.signal,
    onProgress(done, total) { if (done === total) controller.abort(); },
  }), { name: 'AbortError' });
});

test('final-page timer cancellation also rejects before returning bytes', async () => {
  const controller = new AbortController();
  await assert.rejects(createPrintPdf({
    imageBytes: png, mimeType: 'image/png', plan: portraitPlan(), signal: controller.signal,
    onProgress(done, total) { if (done === total) setTimeout(() => controller.abort(), 0); },
  }), { name: 'AbortError' });
});

test('rejects unsupported image MIME types and malformed geometry', async () => {
  await assert.rejects(createPrintPdf({ imageBytes: png, mimeType: 'image/webp', plan: portraitPlan() }), /PNG|JPEG/);
  const plan = portraitPlan();
  plan.poster.widthMm = NaN;
  await assert.rejects(createPrintPdf({ imageBytes: png, mimeType: 'image/png', plan }), /plan|geometry/i);
});
