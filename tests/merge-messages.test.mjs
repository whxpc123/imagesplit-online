import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeLanguages, mergeMessage} from '../public/merge-messages.mjs';
const keys = `title description h1 intro choose drop paste limits local sample taskLabel vertical verticalHint horizontal horizontalHint grid gridHint custom customHint settings width height commonWidth commonHeight sizeHint rows columns gap fit contain cover background transparent solid color output format quality outputLimits preview download zip cancel whole fitWidth empty summary list reorderHelp earlier later remove replace add clear advanced customHelp addX addY undo clearCuts reading ready exporting downloaded cancelled sampleError overflow scaled errorCount errorPixels errorFileSize errorType errorOpen errorBounds errorLayout errorOutput errorSize errorGap errorUpscale errorExport howTitle howText faqTitle privacyQ privacyA sizeQ sizeA zipQ zipA limitsQ limitsA relatedPrint relatedSplit emptyCells selectImage previewEditHelp dragImage batchAdd batchHint autoCanvas autoCanvasHint autoCanvasManual autoCanvasUnavailable layoutGroup appearanceGroup`.split(' ');
const values = {count:12345,width:23456,height:34567,index:1234};
test('all eleven catalogs cover the complete public contract without empty or unresolved messages',()=>{
 assert.deepEqual(mergeLanguages,['en','zh-CN','ja','ko','zh-TW','es','fr','de','pt','ru','th']);
 for(const lang of mergeLanguages) for(const key of keys){
  const text=mergeMessage(lang,key,values);
  assert.equal(typeof text,'string'); assert.ok(text.trim(),`${lang}.${key}`); assert.doesNotMatch(text,/\{\w+\}/);
  // These French phrases legitimately share their spelling with English.
  if(lang!=='en' && !(lang==='fr' && ['transparent','summary'].includes(key))) assert.notEqual(text,mergeMessage('en',key,values),`${lang}.${key} must be translated`);
 }
});
test('settings groups distinguish layout dimensions from images and background',()=>{
 assert.equal(mergeMessage('en','layoutGroup'),'Size & layout');
 assert.equal(mergeMessage('en','appearanceGroup'),'Image & background');
 assert.equal(mergeMessage('zh-CN','layoutGroup'),'尺寸与布局');
 assert.equal(mergeMessage('zh-CN','appearanceGroup'),'图片与背景');
});
test('interpolations format numeric values with the requested native locale',()=>{
 for(const lang of mergeLanguages){
  const format=new Intl.NumberFormat(lang);
  const summary=mergeMessage(lang,'summary',values);
  for(const key of ['count','width','height']) assert.ok(summary.includes(format.format(values[key])),`${lang}.${key}`);
  for(const key of ['earlier','later','remove','replace','add','selectImage','dragImage']) assert.ok(mergeMessage(lang,key,values).includes(format.format(values.index)));
  for(const key of ['overflow','scaled','emptyCells']) assert.ok(mergeMessage(lang,key,values).includes(format.format(values.count)));
 }
});
test('invalid keys, languages and missing interpolation fail visibly',()=>{
 for(const lang of mergeLanguages){
  for(const key of ['missing','toString','__proto__']) assert.throws(()=>mergeMessage(lang,key));
  assert.throws(()=>mergeMessage(lang,'summary'));
  assert.throws(()=>mergeMessage(lang,'selectImage'),/Missing merger message value: selectImage.index/);
  assert.throws(()=>mergeMessage(lang,'dragImage'),/Missing merger message value: dragImage.index/);
 }
 assert.throws(()=>mergeMessage('xx','title'));
});
test('public limits and download/privacy disclosures stay explicit',()=>{
 for(const lang of mergeLanguages){
  const limits=mergeMessage(lang,'limitsA');
  for(const token of ['100','20',lang==='ko'?'4천만':'40','32']) assert.ok(limits.includes(token),`${lang} must disclose limit ${token}`);
  for(const token of ['PNG','JPG','WebP']) assert.ok(limits.includes(token),`${lang} must disclose ${token}`);
  assert.ok(mergeMessage(lang,'privacyA').includes('Google Analytics'));
 }
 assert.match(mergeMessage('en','zipA'),/one merged image/);
 assert.match(mergeMessage('en','zipA'),/does not include the original files/);
 assert.match(mergeMessage('en','privacyA'),/only in memory; reloading clears/);
 assert.match(mergeMessage('en','sizeA'),/not removed automatically/);
 assert.match(mergeMessage('en','downloaded'),/Check that your browser saved/);
});
