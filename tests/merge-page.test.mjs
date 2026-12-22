import test from 'node:test';
import assert from 'node:assert/strict';
import {mergePage,mergePath} from '../scripts/merge-page.mjs';
import {pageLocales} from '../scripts/page-locales.mjs';
import {mergeMessage} from '../public/merge-messages.mjs';
import layoutGuides from '../scripts/locales/merge-guide.json' with {type: 'json'};
const render=locale=>mergePage({locale,locales:pageLocales,version:'test&version'});
test('all eleven merger pages have localized text, canonical and reciprocal alternatives',()=>{
  assert.equal(pageLocales.length,11);
  for(const locale of pageLocales){
    const html=render(locale);
    assert.ok(html.includes(`<html lang="${locale.lang}">`));
    assert.ok(html.includes(`<link rel="canonical" href="https://www.imagesplit.online${mergePath(locale.path)}">`));
    for(const option of pageLocales)assert.ok(html.includes(`hreflang="${option.lang}" href="https://www.imagesplit.online${mergePath(option.path)}"`));
    assert.ok(html.includes(mergeMessage(locale.lang,'h1')));
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.equal(schema['@graph'][1].inLanguage,locale.lang);
    assert.equal(schema['@graph'][2].url,`https://www.imagesplit.online${mergePath(locale.path)}`);
    assert.ok(html.includes('property="og:url"'));
    if(locale.lang!=='en')assert.notEqual(mergeMessage(locale.lang,'h1'),mergeMessage('en','h1'));
  }
});
test('automatic vertical empty state has unique controls and only one real download',()=>{
  const html=render(pageLocales[0]);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const id of ['drop','files','replace','choose','sample','mode','settings','common-settings','common-label','common','canvas-settings','width','height','rows','columns','gap','fill','background','color','color-field','format','quality','quality-field','grid-settings','custom-settings','ruler-list','add-x','add-y','clear','undo','preview-panel','action-bar','download','outcome','info','zip','cancel','status','stage','board','canvas','cells','rulers','empty','loaded','view-whole','view-width','list','reset'])assert.ok(ids.includes(`merge-${id}`),id);
  assert.match(html,/<input[^>]*id="merge-mode"[^>]*value="vertical"/);
  assert.match(html,/<input[^>]*id="merge-common"[^>]*value=""[^>]*min="1"[^>]*max="32767"/);
  for(const mode of ['vertical','horizontal','grid','custom'])assert.match(html,new RegExp(`data-merge-mode="${mode}"`));
  assert.match(html,/<[^>]*id="merge-action-bar"[^>]*hidden/);
  assert.match(html,/<[^>]*id="merge-loaded"[^>]*hidden/);
  assert.match(html,/<canvas[^>]*id="merge-canvas"[^>]*hidden/);
  assert.match(html,/<button[^>]*id="merge-view-whole"[^>]*aria-pressed="true"/);
  assert.match(html,/<button[^>]*id="merge-download"[^>]*disabled/);
});
test('grid, custom, export, folded help and local assets remain available',()=>{
  const html=render(pageLocales[0]);
  for(const value of ['contain','cover','transparent','color','png','jpg','webp'])assert.ok(html.includes(`value="${value}"`));
  for(const id of ['width','height'])assert.match(html,new RegExp(`id="merge-${id}"[^>]*min="1"[^>]*max="32767"`));
  for(const id of ['rows','columns'])assert.match(html,new RegExp(`id="merge-${id}"[^>]*min="1"[^>]*max="20"`));
  assert.match(html,/<details class="help-disclosure">/);
  for(const asset of ['workbench.css','language-menu.css','ux-workbench.css','merge.css','merge.mjs'])assert.ok(html.includes(`/${asset}?v=test&amp;version`));
  assert.ok(html.includes(`href="/split-image-for-printing/"`));
});
test('each merger locale shows one tutorial and four layout headings between the tool and the FAQ', () => {
  const entities = {amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'"};
  const text = markup => markup.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, key) => entities[key]).trim();

  for (const locale of pageLocales) {
    const html = render(locale);
    const afterTool = html.indexOf('</noscript>');
    const faq = html.indexOf('<details class="help-disclosure">');
    assert.ok(afterTool >= 0 && faq > afterTool, locale.lang);
    const guidance = html.slice(afterTool, faq);
    const section = id => {
      const pattern = new RegExp(`<section\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</section>`);
      const match = guidance.match(pattern);
      assert.ok(match, `${locale.lang}: missing ${id} between the tool and FAQ`);
      return match[1];
    };

    const tutorial = section('merge-how');
    const howTitle = mergeMessage(locale.lang, 'howTitle');
    const howText = mergeMessage(locale.lang, 'howText');
    assert.deepEqual([...tutorial.matchAll(/<h2\b[^>]*>(.*?)<\/h2>/gs)].map(match => text(match[1])), [howTitle]);
    assert.ok(text(tutorial).includes(howText), locale.lang);
    assert.equal(text(html).split(howText).length - 1, 1, `${locale.lang}: duplicate tutorial`);

    const guide = section('merge-layout-guide');
    const copy = layoutGuides[locale.lang];
    const modeKeys = ['vertical', 'horizontal', 'grid', 'custom'];
    for (const key of ['layoutTitle', 'exportNote', ...modeKeys.map(mode => mode + 'Use')]) {
      assert.ok(copy?.[key]?.trim(), `${locale.lang}: missing ${key}`);
      if (locale.lang !== 'en') assert.notEqual(copy[key], layoutGuides.en[key], `${locale.lang}: untranslated ${key}`);
    }
    const guideTitle = guide.match(/<h2\b[^>]*>(.*?)<\/h2>/s);
    assert.equal(guideTitle && text(guideTitle[1]), copy.layoutTitle, locale.lang);
    assert.doesNotMatch(guidance, /\bundefined\b/);
    const layoutBlocks = [...guide.matchAll(/<h3\b[^>]*>(.*?)<\/h3>(.*?)(?=<h3\b|$)/gs)];
    assert.equal(layoutBlocks.length, modeKeys.length, locale.lang);
    for (const mode of modeKeys) {
      const heading = mergeMessage(locale.lang, mode);
      const block = layoutBlocks.find(match => text(match[1]) === heading);
      assert.ok(block, `${locale.lang}: missing ${heading}`);
      const body = block[2];
      const paragraph = body.match(/<p\b[^>]*>(.*?)<\/p>/s);
      assert.equal(paragraph && text(paragraph[1]), copy[mode + 'Use'], heading);
    }
    assert.ok(text(guidance).includes(copy.exportNote), `${locale.lang}: missing export note`);
  }
});
test('fixed layouts expose automatic uncropped canvas sizing with an accessible explanation',()=>{
  for(const locale of pageLocales){
    const html=render(locale);
    assert.match(html,/<input[^>]*id="merge-auto-size"[^>]*type="checkbox"[^>]*checked[^>]*aria-describedby="merge-auto-hint"/);
    assert.ok(html.includes(`for="merge-auto-size"`));
    assert.ok(html.includes(mergeMessage(locale.lang,'autoCanvas')));
    assert.ok(html.includes(mergeMessage(locale.lang,'autoCanvasHint')));
  }
});
test('mobile-first merger keeps one mode group before upload and the canvas before folded sources',()=>{
  for(const locale of pageLocales){
    const html=render(locale);
    const modes=html.indexOf('data-merge-mode="vertical"'),upload=html.indexOf('id="merge-drop"');
    const canvas=html.indexOf('id="merge-loaded"'),sources=html.indexOf('id="merge-results"');
    assert.ok(modes<upload&&upload<canvas&&canvas<sources,'primary workflow order');
    assert.equal((html.match(/data-merge-mode=/g)||[]).length,4);
    for(const id of ['merge-results','merge-layout-details','merge-style-details','merge-output-details']){
      assert.match(html,new RegExp(`<details[^>]*id="${id}"`));
    }
    assert.match(html,/<span[^>]*id="merge-source-count"/);
    for(const mode of ['vertical','horizontal','grid','custom'])assert.match(html,new RegExp(`<button[^>]*data-merge-mode="${mode}"[^>]*form="merge-settings"`));
  }
});
