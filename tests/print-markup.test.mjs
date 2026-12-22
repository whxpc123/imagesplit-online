import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pageLocales} from '../scripts/page-locales.mjs';
import {printPage, printPath} from '../scripts/print-page.mjs';
import {printMessage, printLanguages, printMessageKeys} from '../public/print-messages.mjs';
import {printExampleValues} from '../scripts/print-example.mjs';
import {uxMessage} from '../public/ux-summary.mjs';
const requiredIds='print-file print-choose print-replace print-sample print-drop print-empty print-loaded print-controls print-orientation print-size-mode print-axis print-page-count print-length-cm print-margin print-overlap print-crop-marks print-page-labels print-pages-field print-length-field print-download print-cancel print-status print-summary print-stage print-overview print-detail print-view-overview print-view-page print-prev print-next print-page-position print-image-info print-quality print-marks-note'.split(' ');
test('all print locales have their own canonical, language links, controls and truthful static copy',()=>{
  assert.deepEqual([...printLanguages].sort(),pageLocales.map(x=>x.lang).sort());
  for(const locale of pageLocales){
    const html=printPage({locale,locales:pageLocales,version:'test123'}),path=printPath(locale.path);
    assert.ok(html.includes(`<html lang="${locale.lang}">`));
    assert.ok(html.includes(`<link rel="canonical" href="https://www.imagesplit.online${path}">`));
    assert.match(html,/<title>[^<]+<\/title>/);assert.match(html,/<meta name="description" content="[^"]+">/);assert.match(html,/<h1>[^<]+<\/h1>/);
    for(const option of pageLocales){
      assert.ok(html.includes(`hreflang="${option.lang}" href="https://www.imagesplit.online${printPath(option.path)}"`));
      assert.ok(html.includes(`href="${printPath(option.path)}" lang="${option.lang}"`));
    }
    for(const id of requiredIds)assert.equal([...html.matchAll(new RegExp(`id="${id}"`,'g'))].length,1,`${locale.lang}: ${id}`);
    assert.match(html,/<[^>]*id="print-loaded"[^>]*hidden/);assert.match(html,/<button[^>]*id="print-download"[^>]*hidden[^>]*disabled/);
    assert.match(html,/id="print-page-count"[^>]*value="2"[^>]*min="1"[^>]*max="20"/);
    assert.match(html,/id="print-length-cm"[^>]*value="40"[^>]*min="1"[^>]*max="1000"/);
    assert.match(html,/id="print-margin"[^>]*value="10"/);assert.match(html,/id="print-overlap"[^>]*value="5"/);
    assert.match(html,/id="print-size-mode"[^]*?value="pages"[^]*?value="length"/);assert.match(html,/id="print-axis"[^]*?value="width"[^]*?value="height"/);
    assert.match(html,/aria-live="polite"/);assert.match(html,/print-app\.mjs\?v=test123/);assert.match(html,/print\.css\?v=test123/);
    assert.match(html,/href="mailto:xiangpengcheng724@gmail.com"/);
    assert.ok(!/aggregateRating|ratingValue|borderless printing guaranteed/.test(html));
  }
});
test('print export dock keeps export feedback while image replacement stays in the preview toolbar',()=>{
  for(const locale of pageLocales){
    const html=printPage({locale,locales:pageLocales,version:'test123'});
    const toolbar=html.slice(html.indexOf('<section id="print-preview"'),html.indexOf('<div id="print-drop"'));
    const dock=html.slice(html.indexOf('<div id="print-action-bar"'),html.indexOf('<div id="print-loaded"'));
    assert.match(toolbar,/<button id="print-replace"[^>]*type="button"[^>]*hidden/,`${locale.lang}: replace is a preview action`);
    assert.equal((html.match(/id="print-replace"/g)||[]).length,1,`${locale.lang}: replacement keeps one runtime binding`);
    assert.doesNotMatch(dock,/id="print-replace"/,`${locale.lang}: replacement stays out of the export dock`);
    for(const id of ['print-outcome','print-grid','print-download','print-cancel','print-status'])assert.ok(dock.includes(`id="${id}"`),`${locale.lang}: dock retains ${id}`);
    assert.match(dock,/id="print-status"[^>]*role="status"[^>]*aria-live="polite"/,`${locale.lang}: export failures stay announced`);
  }
});
test('every A4 download carries the localized actual-size print instruction',()=>{
  for(const locale of pageLocales){
    const html=printPage({locale,locales:pageLocales,version:'test123'});
    const dock=html.slice(html.indexOf('<div id="print-action-bar"'),html.indexOf('<div id="print-loaded"'));
    assert.equal((html.match(/id="print-download-guide"/g)||[]).length,1);
    assert.match(dock,/<button id="print-download"[^>]*aria-describedby="print-download-guide"/);
    const instruction=dock.match(/<p id="print-download-guide"[^>]*>(.+?)<\/p>/)?.[1];
    assert.ok(instruction,locale.lang);
    assert.match(instruction,/100\s*%/);
    if(locale.lang==='ru'){
      assert.equal(instruction,'<strong>A4 · Фактический размер (100%) · Без подгонки</strong> Сначала распечатайте один лист и проверьте размер.');
    }else{
      assert.equal(instruction,uxMessage(locale.lang,'actualSizeHint'));
    }
    assert.match(html,/<select id="print-axis" aria-describedby="print-auto-size">/);
  }
});
test('print help disclosure has a visible decorative expansion indicator',()=>{
  for(const locale of pageLocales){
    const html=printPage({locale,locales:pageLocales,version:'test123'});
    const summary=html.match(/<summary class="help-toggle">([^]*?)<\/summary>/)?.[1];
    assert.ok(summary,`${locale.lang}: help has a native summary`);
    assert.match(summary,/<svg[^>]*aria-hidden="true"[^>]*>/,`${locale.lang}: marker remains visible when native markers are hidden`);
    assert.match(summary,/<h2>[^<]+<\/h2>/,`${locale.lang}: localized heading is the accessible label`);
  }
});
test('print size example pairs its decorative sheet map with the localized explanation',()=>{
  for(const locale of pageLocales){
    const html=printPage({locale,locales:pageLocales,version:'test123'});
    const article=html.match(/<article><h3>[^<]+<\/h3><svg class="print-example-figure"[^]*?<\/article>/)?.[0];
    assert.ok(article,`${locale.lang}: the example diagram belongs to a FAQ answer`);
    assert.match(article,/<svg[^>]*aria-hidden="true"[^>]*focusable="false"/,`${locale.lang}: diagram adds no duplicate screen-reader description`);
    assert.match(article,/<\/svg><p>[^<]+<\/p>/,`${locale.lang}: the existing explanation follows the diagram`);
    assert.equal((html.match(/class="print-example-figure"/g)||[]).length,1,`${locale.lang}: only one assembly example`);
  }
});
test('print message catalogs are complete and enforce all placeholder values',()=>{
  const values={count:6,columns:2,rows:3,width:375,height:250,dpi:120,done:2,total:6,page:1,name:'sample.png'};
  for(const lang of printLanguages)for(const key of printMessageKeys){
    const message=printMessage(lang,key,{...values,...printExampleValues(lang)});assert.ok(message.trim());assert.ok(!/\{\w+\}/.test(message));
  }
  for(const key of ['summary','paperSummary','quality','exporting','pagePosition','fileInfo','exported'])assert.throws(()=>printMessage('en',key),/Missing .* parameter/);
  assert.throws(()=>printMessage('en','missing'),/Missing .* print translation/);
  assert.notEqual(printMessage('zh-CN','choose'),printMessage('zh-TW','choose'));
});
test('built print routes join sitemap and localized home navigation',()=>{
  const sitemap=readFileSync('dist/sitemap.xml','utf8');
  for(const locale of pageLocales){
    const path=printPath(locale.path),html=readFileSync(`dist${path}index.html`,'utf8'),home=readFileSync(`dist${locale.path}index.html`,'utf8');
    assert.ok(sitemap.includes(`<loc>https://www.imagesplit.online${path}</loc>`));
    assert.ok(home.includes(`href="${path}"`));assert.ok(html.includes('/analytics.js?v='));
  }
});
