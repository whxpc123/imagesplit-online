import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expandedLocalePacks, pageLocales, pageTranslator} from '../scripts/page-locales.mjs';
import {resolveLanguage, translateRuntime, localizedMessage, isLocalizedMessage} from '../public/localization.mjs';

test('all language packs provide every page, runtime parameter and analytics preference',()=>{
  const pageKeys=Object.keys(expandedLocalePacks[0].page).sort();
  const runtimeKeys=Object.keys(expandedLocalePacks[0].runtime).sort();
  for(const pack of expandedLocalePacks){
    assert.deepEqual(Object.keys(pack.page).sort(),pageKeys);
    assert.deepEqual(Object.keys(pack.runtime).sort(),runtimeKeys);
    assert.equal(pack.meta.features.length,5);
    for(const dictionary of [pack.page,pack.runtime])for(const [key,value]of Object.entries(dictionary)){
      assert.ok(value.trim(),`${pack.meta.lang}: ${key}`);
      assert.deepEqual([...value.matchAll(/\{(\w+)\}/g)].map(x=>x[1]).sort(),[...key.matchAll(/\{(\w+)\}/g)].map(x=>x[1]).sort(),`${pack.meta.lang}: ${key}`);
    }
    assert.ok(pack.runtime['Analytics settings']);
  }
  assert.equal(new Set(pageLocales.map(locale=>locale.path)).size,11);
  assert.equal(new Set(pageLocales.map(locale=>locale.lang)).size,11);
});

test('Traditional Chinese is independent of Simplified Chinese and region tags resolve correctly',()=>{
  assert.equal(resolveLanguage('zh-TW'),'zh-TW');
  assert.equal(resolveLanguage('zh-Hant'),'zh-TW');
  assert.equal(resolveLanguage('zh-CN'),'zh-CN');
  assert.equal(resolveLanguage('pt-BR'),'pt');
  assert.equal(resolveLanguage('de-DE'),'de');
  assert.equal(resolveLanguage('not-supported'),'en');
  assert.equal(pageTranslator('zh-TW')('Choose image','选择图片'),'選擇圖片');
  assert.throws(()=>pageTranslator('es')('Untranslated feature','未翻译的功能'),/Missing es static translation/);
});

test('dynamic download and cut labels retain values in every added language',()=>{
  for(const pack of expandedLocalePacks){
    const lang=pack.meta.lang;
    const label=translateRuntime(lang,'Download tile 7, 301 by 602 pixels');
    assert.equal(label,localizedMessage(lang,'Download tile {index}, {width} by {height} pixels',{index:7,width:301,height:602}));
    const crop=translateRuntime(lang,'Center crop: 800 × 1200 px. The preview shows exactly what will be exported.');
    assert.ok(crop.includes('800')&&crop.includes('1200'));
    const title=pack.runtime['Vertical cut'];
    const remove=translateRuntime(lang,`Remove ${title} 12`);
    assert.ok(remove.includes(title)&&remove.includes('12'));
    const zip=translateRuntime(lang,'ZIP ready (1.2 MB). Your browser will save the download.');
    assert.ok(zip.includes('1.2'));
    assert.equal(isLocalizedMessage(lang,zip),true);
    assert.equal(isLocalizedMessage(lang,'Native canvas failure 系統錯誤'),false);
    assert.throws(()=>translateRuntime(lang,'Unknown UI copy'),/Missing .* runtime translation/);
  }
});

test('runtime catalog and standalone analytics retain the same source languages and allowed paths',()=>{
  const analytics=readFileSync('public/analytics.js','utf8');
  const paths=JSON.parse(/localized-paths:start \*\/([^]*?)\/\* localized-paths:end/.exec(analytics)[1]);
  const catalog=JSON.parse(/expanded-locales:start \*\/([^]*?)\/\* expanded-locales:end/.exec(analytics)[1]);
  for(const pack of expandedLocalePacks){
    assert.ok(paths.includes(pack.meta.path));
    assert.equal(catalog[pack.meta.lang]['Analytics settings'],pack.runtime['Analytics settings']);
  }
});
