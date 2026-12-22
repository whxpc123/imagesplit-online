import test from 'node:test';
import assert from 'node:assert/strict';
import { pageLocales } from '../scripts/page-locales.mjs';
import { planPrint } from '../public/print-layout.mjs';
import { uxMessage, printOutcome, splitOutcome, printDetailSummary } from '../public/ux-summary.mjs';

test('printing describes the total output rather than the chosen width sheet count', () => {
  const plan = planPrint({ imageWidth: 1000, imageHeight: 1600, orientation: 'portrait',
    marginMm: 10, overlapMm: 5, sizeMode: 'pages', axis: 'width', pageCount: 2 });
  assert.equal(plan.totalPages, 6);
  assert.deepEqual(printOutcome(plan, 'en'), {
    summary: '6 A4 sheets · 37.5 × 60 cm',
    grid: '2 × 3 (columns × rows)',
    download: 'Download 6-page PDF'
  });
});

test('poster size converts millimeters to centimeters and rounds only for display', () => {
  const plan = { totalPages: 2, poster: { widthMm: 375.49, heightMm: 250 }, grid: { columns: 2, rows: 1 } };
  assert.equal(printOutcome(plan, 'zh-CN').summary, '2 张 A4 · 37.5 × 25 cm');
  assert.equal(plan.poster.widthMm, 375.49);
});

test('no ready output has no output or download claim', () => {
  assert.deepEqual(printOutcome(null, 'en'), { summary: '', grid: '', download: '' });
  assert.equal(splitOutcome({ count: 0, format: 'png' }, 'en'), '');
});

test('an emptied print detail input does not claim a zero value while settings are invalid', () => {
  assert.equal(printDetailSummary({ marginMm: NaN, overlapMm: 5 }, 'en'), 'Margin — mm · Overlap 5 mm');
});

test('split summaries normalize the output format and handle a single piece', () => {
  assert.equal(splitOutcome({ count: 6, format: 'webp' }, 'en'), '6 pieces · WEBP');
  assert.equal(splitOutcome({ count: 1, format: 'png' }, 'en'), '1 piece · PNG');
});

test('native number formatting applies to interpolated counts as well as measurements', () => {
  assert.equal(uxMessage('de', 'piecesSummary', { count: 1234, format: 'PNG' }), '1.234 Teile · PNG');
  assert.equal(splitOutcome({ count: 22, format: 'png' }, 'ru'), '22 фрагмента · PNG');
  assert.equal(splitOutcome({ count: 21, format: 'png' }, 'ru'), '21 фрагмент · PNG');
});

test('all eleven locales preserve current quantities with native number formatting', () => {
  const plan = { totalPages: 12, poster: { widthMm: 375, heightMm: 252 }, grid: { columns: 3, rows: 4 } };
  assert.equal(pageLocales.length, 11);
  for (const { lang } of pageLocales) {
    const number = value => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(value);
    const outcome = printOutcome(plan, lang);
    for (const value of [12, 37.5, 25.2]) assert.ok(outcome.summary.includes(number(value)), `${lang}: ${outcome.summary}`);
    for (const value of [3, 4]) assert.ok(outcome.grid.includes(number(value)), `${lang}: ${outcome.grid}`);
    assert.ok(outcome.download.includes(number(12)), lang);
    assert.ok(splitOutcome({ count: 17, format: 'jpg' }, lang).includes(`${number(17)}`), lang);
    const details = printDetailSummary({ marginMm: 10.5, overlapMm: 0 }, lang);
    for (const value of [10.5, 0]) assert.ok(details.includes(number(value)), `${lang}: ${details}`);
    assert.doesNotMatch(JSON.stringify({ ...outcome, details }), /\{\w+\}/);
  }
});

test('every new control and help message is present in every page language', () => {
  const keys = 'preview settings results workbenchSections piecesSummary printSummary printGrid downloadPdf printDetails printDetailsSummary printDetailsHint chooseSize bySheets byCentimeters measureDirection posterWidth posterHeight sheetsWide sheetsTall centimetersWide centimetersTall autoHeight autoWidth overviewHint actualSizeHint printContext printContextLink sourceDetails'.split(' ');
  const values = { count: 6, format: 'PNG', width: 37.5, height: 25, columns: 2, rows: 3, margin: 10, overlap: 5 };
  for (const { lang } of pageLocales) {
    for (const key of keys) {
      const text = uxMessage(lang, key, values);
      assert.ok(text.trim(), `${lang}: ${key}`);
      assert.doesNotMatch(text, /\{\w+\}/, `${lang}: ${key}`);
      if (lang !== 'en') assert.notEqual(text, uxMessage('en', key, values), `${lang}: ${key} must be localized`);
    }
  }
});

test('translation mistakes fail explicitly instead of exposing English or placeholders', () => {
  assert.throws(() => uxMessage('unknown', 'preview'), /Missing.*translation/);
  assert.throws(() => uxMessage('en', 'unknown'), /Missing.*translation/);
  assert.throws(() => uxMessage('en', 'downloadPdf'), /Missing.*parameter.*count/);
});
