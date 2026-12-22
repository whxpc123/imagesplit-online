import {photoExample} from './photo-example.mjs';
import {printMessage} from '../public/print-messages.mjs';
import {shapeMessage} from '../public/shape-messages.mjs';
import {uxMessage} from '../public/ux-messages.mjs';
import {printDetailSummary} from '../public/ux-summary.mjs';
import {siteHeader} from './site-header.mjs';
import {pageTranslator} from './page-locales.mjs';
import {socialMeta,applicationGraph,schemaMarkup} from './social-meta.mjs';
import {printExampleValues,printExampleFigure} from './print-example.mjs';
const base='https://www.imagesplit.online';
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const printPath=localePath=>`${localePath}split-image-for-printing/`;
export function printPage({locale,locales,version}){
  const t=(key,values)=>escapeHtml(printMessage(locale.lang,key,values));
  const u=(key,values)=>escapeHtml(uxMessage(locale.lang,key,values));
  const downloadGuide=locale.lang==='ru'
    ? '<strong>A4 · Фактический размер (100%) · Без подгонки</strong> Сначала распечатайте один лист и проверьте размер.'
    : u('actualSizeHint');
  const path=printPath(locale.path);
  const title=printMessage(locale.lang,'title'),description=printMessage(locale.lang,'description');
  const sharing=socialMeta({title,description,image:'print',imageAlt:printMessage(locale.lang,'preview')});
  const schema=applicationGraph({path,lang:locale.lang,title,description,applicationName:printMessage(locale.lang,'h1'),browserRequirements:pageTranslator(locale.lang)('Requires JavaScript and a browser with Canvas support','需要支持 JavaScript 和 Canvas 的浏览器'),languages:locales.map(option=>option.lang)});
  const number=(id,key,value,min,max,step='1',labelId='')=>`<label${labelId?` id="${labelId}"`:''} for="${id}">${id==='print-page-count'?u('sheetsWide'):id==='print-length-cm'?u('centimetersWide'):t(key)}</label><input id="${id}" type="number" value="${value}" min="${min}" max="${max}" step="${step}">`;
  const select=(id,key,options)=>`<label for="${id}">${t(key)}</label><select id="${id}">${options.map(([value,label],index)=>`<option value="${value}"${index===0?' selected':''}>${t(label)}</option>`).join('')}</select>`;
  const logo='<img src="/favicon.svg" alt="" width="30" height="30">Image<span>Split</span>';
  const header=siteHeader({locale,locales,current:'print',labels:{split:printMessage(locale.lang,'splitNav'),print:printMessage(locale.lang,'printNav'),merge:printMessage(locale.lang,'mergeNav'),language:printMessage(locale.lang,'language')}});
  return `<!doctype html><html lang="${locale.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#087e85"><title>${t('title')}</title><meta name="description" content="${t('description')}"><link rel="canonical" href="${base}${path}">${locales.map(option=>`<link rel="alternate" hreflang="${option.lang}" href="${base}${printPath(option.path)}">`).join('')}<link rel="alternate" hreflang="x-default" href="${base}/split-image-for-printing/"><meta property="og:type" content="website"><meta property="og:title" content="${t('title')}"><meta property="og:description" content="${t('description')}"><meta property="og:url" content="${base}${path}"><meta property="og:locale" content="${locale.ogLocale}">${locales.filter(option=>option.lang!==locale.lang).map(option=>`<meta property="og:locale:alternate" content="${option.ogLocale}">`).join('')}${sharing}${schemaMarkup(schema)}<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/workbench.css?v=${version}"><link rel="stylesheet" href="/language-menu.css?v=${version}"><link rel="stylesheet" href="/print.css?v=${version}"><link rel="stylesheet" href="/ux-workbench.css?v=${version}"><script type="module" src="/language-menu.mjs?v=${version}"></script><script type="module" src="/print-app.mjs?v=${version}"></script></head><body><a class="skip" href="#main">${t('skip')}</a>${header}
<main id="main"><div class="tool-heading"><div><h1>${t('h1')}</h1><p>${t('intro')}</p></div></div>
<nav class="workbench-jumps" aria-label="${u('workbenchSections')}"><a href="#print-preview">${u('preview')}</a><a href="#print-controls">${u('settings')}</a></nav>
<section class="workspace print-workspace" aria-label="${t('preview')}">
<section id="print-preview" class="preview-panel print-preview-panel" tabindex="-1"><div class="preview-heading print-toolbar"><h2>${t('preview')}</h2><button id="print-replace" type="button" hidden>${t('replace')}</button></div>
<div id="print-drop" class="print-drop" role="region" aria-label="${t('drop')}"><input id="print-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
<div id="print-empty" class="print-empty">${photoExample(locale.lang,'print-')}<h2>${t('drop')}</h2><button id="print-choose" class="primary" type="button">${t('choose')}</button><button id="print-sample" class="text-button" type="button">${t('sample')}</button><p>${t('paste')}</p><small>${t('limits')}</small><p class="hint">${t('sampleHint')}</p></div>
<div id="print-action-bar" class="print-action-bar download-dock" data-active="false"><div class="dock-summary" aria-live="polite"><strong id="print-outcome"></strong><span id="print-grid"></span></div><button id="print-download" class="primary download-button" type="button" aria-describedby="print-download-guide" hidden disabled>↓ ${t('download')}</button><button id="print-cancel" class="text-button" type="button" hidden>${t('cancel')}</button><p id="print-download-guide" class="hint print-download-guide">${downloadGuide}</p><p id="print-status" class="status" role="status" aria-live="polite">${t('chooseFirst')}</p></div>
<div id="print-loaded" hidden><details class="print-source-details"><summary>${u('sourceDetails')}</summary><p id="print-image-info" class="mono"></p><p id="print-summary" class="print-summary"></p></details><p id="print-quality" class="hint"></p><p id="print-marks-note" class="hint"></p><div class="print-viewbar" role="group" aria-label="${t('preview')}"><button id="print-view-overview" type="button" aria-pressed="true">${t('overview')}</button><button id="print-view-page" type="button" aria-pressed="false">${t('pageDetail')}</button></div><p id="print-overview-hint" class="hint print-overview-hint">${u('overviewHint')}</p><div id="print-stage" class="print-stage" tabindex="0" role="region" aria-label="${t('preview')}"><div id="print-overview" class="print-overview"></div><div id="print-detail" class="print-detail" hidden></div></div><div id="print-pagination" class="print-pagination" hidden><button id="print-prev" type="button">${t('previous')}</button><span id="print-page-position" aria-live="polite"></span><button id="print-next" type="button">${t('next')}</button></div><p class="hint print-legend">${t('legend')}</p></div></div></section>
<form id="print-controls" class="settings-panel print-controls" tabindex="-1" aria-label="${t('settings')}"><div class="panel-heading"><h2>${t('settings')}</h2></div>
${locale.lang==='en'?'<label for="print-paper-size">Paper size</label><select id="print-paper-size"><option value="a4" selected>A4 (210 × 297 mm)</option><option value="letter">US Letter (8.5 × 11 in)</option></select>':''}
${select('print-orientation','orientation',[['portrait','portrait'],['landscape','landscape']])}
<label for="print-size-mode">${u('chooseSize')}</label><select id="print-size-mode"><option value="pages" selected>${u('bySheets')}</option><option value="length">${u('byCentimeters')}</option></select>
<label for="print-axis">${u('measureDirection')}</label><select id="print-axis" aria-describedby="print-auto-size"><option id="print-axis-width" value="width" selected>${u('posterWidth')}</option><option id="print-axis-height" value="height">${u('posterHeight')}</option></select>
<div id="print-pages-field">${number('print-page-count','pageCount',2,1,20,'1','print-page-count-label')}</div><div id="print-length-field" hidden>${number('print-length-cm','lengthCm',40,1,1000,'any','print-length-cm-label')}</div>
<p id="print-auto-size" class="hint">${u('autoHeight')}</p>
<details class="print-details"><summary><span>${u('printDetails')}</span><small id="print-details-summary">${escapeHtml(printDetailSummary({marginMm:10,overlapMm:5},locale.lang))}</small></summary>
${number('print-margin','margin',10,0,40,'any')}${number('print-overlap','overlap',5,0,40,'any')}
<label class="print-checkbox" for="print-crop-marks"><input id="print-crop-marks" type="checkbox" checked> ${t('cropMarks')}</label><label class="print-checkbox" for="print-page-labels"><input id="print-page-labels" type="checkbox" checked> ${t('pageLabels')}</label><p class="hint">${u('printDetailsHint')}</p></details>
</form></section><noscript><p class="status error">${t('noscript')}</p></noscript>
<section class="split-steps print-steps"><h2>${t('stepsTitle')}</h2><ol>${['step1','step2','step3'].map(key=>`<li><p>${t(key)}</p></li>`).join('')}</ol></section>
<section class="faq faq-compact"><details class="help-disclosure"><summary class="help-toggle"><h2>${t('faqTitle')}</h2><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="help-content">${['faqSize','faqExample','faqPrintScale','faqJoin','faqLetter','faqPrivacy','faqLimits'].map(key=>`<article><h3>${t(key)}</h3>${key==='faqExample'?printExampleFigure():''}<p>${t(key+'Answer',key==='faqExample'?printExampleValues(locale.lang):undefined)}</p></article>`).join('')}</div></details></section>
<p class="print-context">${u('splitContext')} <a href="${locale.path}">${u('splitContextLink')}</a></p></main>
<footer><a class="brand small" href="${locale.path}">${logo}</a><a href="/privacy/">${t('privacy')}</a><a class="feedback-link" href="mailto:xiangpengcheng724@gmail.com">${escapeHtml(shapeMessage(locale.lang,'feedback'))} · xiangpengcheng724@gmail.com</a><small>© 2026 ImageSplit</small></footer></body></html>`;
}
