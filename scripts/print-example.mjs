import {planPrint} from '../public/print-layout.mjs';

// The built-in landscape sample and the unchanged startup settings make this
// example reproducible. Use the exporter/preview planner rather than a paper
// series approximation, which would ignore margins, overlap and image ratio.
export const printExamplePlan=planPrint({
  imageWidth:1800,imageHeight:1200,orientation:'portrait',
  sizeMode:'pages',axis:'width',pageCount:2,lengthCm:40,
  marginMm:10,overlapMm:5
});

export function printExampleValues(lang){
  const plan=printExamplePlan;
  const values={imageWidth:plan.imageWidth,imageHeight:plan.imageHeight,
    paperWidth:plan.paper.widthMm,paperHeight:plan.paper.heightMm,
    margin:plan.marginMm,overlap:plan.overlapMm,across:plan.grid.columns,
    printableWidth:plan.printable.widthMm,printableHeight:plan.printable.heightMm,
    posterWidth:plan.poster.widthMm,posterHeight:plan.poster.heightMm,
    pages:plan.totalPages,dpi:Math.round(plan.dpi)};
  const number=new Intl.NumberFormat(lang,{maximumFractionDigits:1});
  return Object.fromEntries(Object.entries(values).map(([key,value])=>[key,number.format(value)]));
}

// A static illustration of the same reproducible example used in the FAQ.
// Millimetres map directly to SVG units, including the real overlap and margins.
// The adjacent localized explanation carries the meaning for screen readers.
export function printExampleFigure(){
  const plan=printExamplePlan,gap=16;
  const width=plan.grid.columns*(plan.paper.widthMm+gap)-gap;
  const height=plan.grid.rows*(plan.paper.heightMm+gap)-gap;
  const sheets=plan.tiles.map(tile=>{
    const clip=`print-example-sheet-${tile.index}`;
    return `<g transform="translate(${tile.column*(plan.paper.widthMm+gap)} ${tile.row*(plan.paper.heightMm+gap)})"><rect x="0.5" y="0.5" width="${plan.paper.widthMm-1}" height="${plan.paper.heightMm-1}" rx="3" fill="#fff" stroke="#8a9db0"/><defs><clipPath id="${clip}"><rect x="${tile.dxMm}" y="${tile.dyMm}" width="${tile.dwMm}" height="${tile.dhMm}"/></clipPath></defs><image href="/lake-preview.jpg" x="${tile.dxMm-tile.xMm}" y="${tile.dyMm-tile.yMm}" width="${plan.poster.widthMm}" height="${plan.poster.heightMm}" clip-path="url(#${clip})"/><text x="${plan.paper.widthMm/2}" y="${plan.paper.heightMm-9}" text-anchor="middle" font-size="10" fill="#243247">${tile.label}</text></g>`;
  }).join('');
  return `<svg class="print-example-figure" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">${sheets}</svg>`;
}
