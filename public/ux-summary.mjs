import { uxMessage } from './ux-messages.mjs';
export { uxMessage } from './ux-messages.mjs';

export function printOutcome(plan, lang) {
  if (!plan) return { summary: '', grid: '', download: '' };
  const values = {
    count: plan.totalPages,
    width: plan.poster.widthMm / 10,
    height: plan.poster.heightMm / 10
  };
  return {
    summary: uxMessage(lang, 'printSummary', values),
    grid: uxMessage(lang, 'printGrid', {
      columns: plan.grid.columns, rows: plan.grid.rows
    }),
    download: uxMessage(lang, 'downloadPdf', { count: plan.totalPages })
  };
}

export function splitOutcome({ count, format }, lang) {
  if (!(count > 0)) return '';
  return uxMessage(lang, 'piecesSummary', { count, format: String(format).toUpperCase() });
}

export function printDetailSummary({ marginMm, overlapMm }, lang) {
  return uxMessage(lang, 'printDetailsSummary', {
    margin: Number.isFinite(marginMm) ? marginMm : '—',
    overlap: Number.isFinite(overlapMm) ? overlapMm : '—'
  });
}
