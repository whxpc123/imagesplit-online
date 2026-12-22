import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {printExampleValues,printExamplePlan} from '../scripts/print-example.mjs';
import {printPage} from '../scripts/print-page.mjs';
import {pageLocales} from '../scripts/page-locales.mjs';
import {printMessage} from '../public/print-messages.mjs';

test('published printing example uses the built-in source and real planner output',()=>{
  const sample=readFileSync('public/sample-lake.jpg');
  assert.equal(sample.readUInt16BE(0),0xffd8);
  // Read baseline/progressive JPEG frame dimensions without a browser decoder.
  let offset=2;
  while(offset+9<sample.length && ![0xffc0,0xffc2].includes(sample.readUInt16BE(offset))){
    offset+=2+sample.readUInt16BE(offset+2);
  }
  assert.equal(sample.readUInt16BE(offset+5),printExamplePlan.imageHeight);
  assert.equal(sample.readUInt16BE(offset+7),printExamplePlan.imageWidth);
  assert.deepEqual(printExamplePlan.paper,{widthMm:210,heightMm:297});
  assert.deepEqual(printExamplePlan.printable,{widthMm:190,heightMm:277});
  assert.deepEqual(printExamplePlan.poster,{widthMm:375,heightMm:250});
  assert.equal(printExamplePlan.totalPages,2);
  assert.equal(Math.round(printExamplePlan.dpi),122);
  assert.equal(printExamplePlan.grid.columns,2);
});

test('example values retain physical units and locale-specific number formatting',()=>{
  for(const lang of ['en','fr','de','ko','ja','th','ru','zh-CN','zh-TW','es','pt']){
    const values=printExampleValues(lang);
    const number=new Intl.NumberFormat(lang,{maximumFractionDigits:1});
    assert.equal(values.imageWidth,number.format(1800));
    assert.equal(values.posterWidth,number.format(375));
    assert.equal(values.posterHeight,number.format(250));
    assert.equal(values.margin,number.format(10));assert.equal(values.overlap,number.format(5));
    assert.equal(values.pages,number.format(2));assert.equal(values.dpi,number.format(122));
  }
});

test('all language pages expose the calculated example and keep its reproducible defaults',()=>{
  const escape=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  for(const locale of pageLocales){
    const html=printPage({locale,locales:pageLocales,version:'test'});
    const expected=printMessage(locale.lang,'faqExampleAnswer',printExampleValues(locale.lang));
    assert.ok(html.includes(escape(expected)),locale.lang);
    assert.match(html,/id="print-page-count"[^>]*value="2"/);
    assert.match(html,/id="print-margin"[^>]*value="10"/);
    assert.match(html,/id="print-overlap"[^>]*value="5"/);
    assert.doesNotMatch(html,/\{(?:imageWidth|posterWidth|printableWidth|dpi)\}/);
  }
});
