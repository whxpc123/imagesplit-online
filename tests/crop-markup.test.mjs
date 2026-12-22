import test from 'node:test';
import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pageLocales,pageTranslator} from '../scripts/page-locales.mjs';
import {printPath} from '../scripts/print-page.mjs';
import {mergePath} from '../scripts/merge-page.mjs';

// The builder writes generated catalogs and analytics, so run only in a fixture.
async function buildFixture(){
  const directory=await mkdtemp(path.join(tmpdir(),'imagesplit-crop-markup-'));
  try{
    for(const name of ['scripts','public'])await cp(new URL(`../${name}`,import.meta.url),path.join(directory,name),{recursive:true});
    execFileSync(process.execPath,['scripts/build-tools.mjs'],{cwd:directory,stdio:'pipe'});
    return directory;
  }catch(error){await rm(directory,{recursive:true,force:true});throw error;}
}
const escapeHtml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fixture=await buildFixture();
test.after(()=>rm(fixture,{recursive:true,force:true}));
const splitter=locale=>readFile(path.join(fixture,'dist',locale.path.slice(1),'index.html'),'utf8');

test('each splitter names its examples and folded FAQ in the page language',async()=>{
  const guides=['Equal parts, grids and custom cut lines','图片等分、网格与自定义切线'];
  const questions=['Image quality, limits and privacy','图片分割的画质、限制与隐私'];
  for(const locale of pageLocales){
    const html=await splitter(locale);
    const t=pageTranslator(locale.lang);
    const guide=t(...guides),faq=t(...questions);
    if(locale.lang!=='en'){
      assert.notEqual(guide,guides[0],locale.lang);
      assert.notEqual(faq,questions[0],locale.lang);
    }
    const sections=[...html.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/g)].map(match=>match[1]);
    const examples=sections.find(section=>section.includes('data-example'));
    assert.ok(examples?.includes(`<h2>${escapeHtml(guide)}</h2>`),`${locale.lang}: mode examples heading`);
    const faqHeading=/<summary\b[^>]*class="help-toggle"[^>]*>\s*<h2>([^<]*)<\/h2>/.exec(html);
    assert.equal(faqHeading?.[1],escapeHtml(faq),`${locale.lang}: folded FAQ heading`);
  }
});

test('eleven splitter pages gain one crop mode while preserving the seven existing modes and single source/download entries',async()=>{
  const existing=['grid','ruler','carousel','horizontal','vertical','pixels','shapes'];
  for(const locale of pageLocales){
    const html=await splitter(locale);
    const modes=[...html.matchAll(/<button\b[^>]*data-mode="([^"]+)"[^>]*>/g)];
    assert.equal(modes.length,8,locale.lang);
    assert.equal(new Set(modes.map(match=>match[1])).size,8,locale.lang);
    assert.deepEqual(modes.map(match=>match[1]).filter(mode=>mode!=='crop'),existing,locale.lang);
    assert.ok(modes.some(match=>match[1]==='crop'),locale.lang);
    for(const [button] of modes){assert.match(button,/type="button"/);assert.match(button,/form="settings"/);assert.match(button,/aria-pressed="(?:true|false)"/);}
    assert.ok(html.indexOf('data-mode="crop"')<html.indexOf('id="drop-zone"'),`${locale.lang}: crop can be selected before upload`);
    for(const id of ['file','choose','download','sample','settings','crop-overlay','crop-controls','crop-ratio','crop-x','crop-y','crop-width','crop-height','crop-reset','crop-cancel','crop-apply','applied-crop','applied-crop-label','crop-restore']){
      assert.equal([...html.matchAll(new RegExp(`\\bid="${id}"`,'g'))].length,1,`${locale.lang}: unique ${id}`);
    }
    assert.equal((html.match(/type="file"/g)||[]).length,1,`${locale.lang}: single upload`);
    const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
    assert.equal(new Set(ids).size,ids.length,`${locale.lang}: no duplicate IDs`);
    assert.match(html,/<input id="mode" type="hidden" value="grid">/);
    assert.match(html,/<button id="download"[^>]*disabled/);
  }
});

test('crop stays with the other split modes and has no separate title button',async()=>{
  const {cropMessage}=await import('../public/crop-messages.mjs');
  for(const locale of pageLocales){
    const html=await splitter(locale);
    assert.doesNotMatch(html,/id="crop-entry"/);
    const modes=/<div class="mode-bar preview-mode-bar"[^>]*>([^]*?)<\/div>/.exec(html)[1];
    const buttons=[...modes.matchAll(/<button\b[^>]*data-mode="([^"]+)"[^>]*>([^]*?)<\/button>/g)];
    assert.deepEqual(buttons.map(match=>match[1]),['grid','crop','ruler','carousel','horizontal','vertical','pixels','shapes']);
    assert.ok(buttons[1][2].includes(escapeHtml(cropMessage(locale.lang,'cropTool'))),`${locale.lang}: crop has its full image action name`);
    assert.match(html,/id="crop-mode-label"[^>]*data-modes="crop"/);
    assert.match(html,/id="preview-crop-label"[^>]*data-modes="crop"/);
  }
});

test('crop controls use the settings form with native labeled pixel fields and a reversible applied-crop badge',async()=>{
  for(const locale of pageLocales){
    const html=await splitter(locale);
    const form=/<form id="settings"[^>]*>([^]*?)<\/form>/.exec(html)[1];
    assert.match(form,/<div id="crop-controls"[^>]*data-modes="crop"[^>]*hidden/);
    assert.match(form,/<label for="crop-ratio">[^<]+<\/label><select id="crop-ratio"[^>]*>/);
    const ratio=/<select id="crop-ratio"[^>]*>([^]*?)<\/select>/.exec(form)[1];
    assert.deepEqual([...ratio.matchAll(/value="([^"]+)"/g)].map(match=>match[1]),['free','original','1:1','4:3','3:4','16:9','9:16']);
    const precise=/<details\b[^>]*class="[^"]*\bcrop-precise\b[^"]*"[^>]*>([^]*?)<\/details>/.exec(form);
    assert.ok(precise,`${locale.lang}: exact coordinates use a native disclosure`);
    assert.match(precise[1],/^<summary>[^<]+<\/summary>/);
    for(const id of ['crop-x','crop-y','crop-width','crop-height']){
      assert.match(precise[1],new RegExp(`<label for="${id}">[^<]+</label>`));
      assert.match(precise[1],new RegExp(`<input id="${id}"[^>]*type="number"[^>]*step="1"`));
    }
    for(const id of ['crop-reset','crop-cancel','crop-apply'])assert.match(form,new RegExp(`<button id="${id}"[^>]*type="button"`));
    const badge=/<div id="applied-crop"([^>]*)>([^]*?)<\/div>/.exec(form);
    assert.ok(badge,`${locale.lang}: applied crop stays in settings`);
    assert.doesNotMatch(badge[1],/data-modes=/);
    assert.match(badge[1],/hidden/);
    assert.match(badge[2],/id="applied-crop-label"[^>]*aria-live="polite"/);
    assert.match(badge[2],/id="crop-restore"[^>]*type="button"/);
    const preview=/<div id="preview"[^>]*>([^]*?)<\/div><\/div><p class="hint preview-download-hint"[^>]*>/.exec(html)[1];
    assert.match(preview,/id="crop-overlay"[^>]*hidden/);
    const splitHint=/<p class="hint preview-download-hint"[^>]*data-modes="([^"]+)"/.exec(html);
    assert.ok(splitHint&&!splitHint[1].split(' ').includes('crop'),`${locale.lang}: crop does not offer nonexistent numbered pieces`);
    const resultsJump=/<a href="#results"[^>]*data-modes="([^"]+)"/.exec(html);
    assert.ok(resultsJump&&!resultsJump[1].split(' ').includes('crop'),`${locale.lang}: crop does not jump to hidden split results`);
    const output=/<details class="output-settings[^>]*>([^]*?)<\/details>/.exec(form);
    assert.ok(output&&output[1].includes('id="format"'),`${locale.lang}: crop shares normal export format settings`);
  }
});

test('crop FAQ and schema feature are localized alongside the expected SEO URLs and titles',async()=>{
  assert.ok((await import('node:fs')).existsSync(new URL('../public/crop-messages.mjs',import.meta.url)),'localized crop catalog must exist');
  const {cropMessage}=await import('../public/crop-messages.mjs');
  for(const locale of pageLocales){
    const html=await splitter(locale),t=pageTranslator(locale.lang);
    for(const key of ['mode','modeHint','help','faqQuestion','faqAnswer'])assert.ok(html.includes(escapeHtml(cropMessage(locale.lang,key))),`${locale.lang}: static ${key}`);
    assert.match(html,/<link rel="stylesheet" href="\/crop\.css\?v=[^"]+">/);
    const schema=JSON.parse(/<script type="application\/ld\+json">([^]*?)<\/script>/.exec(html)[1]);
    const features=schema['@graph'].find(item=>item['@type']==='WebApplication').featureList;
    assert.ok(features.includes(cropMessage(locale.lang,'feature')),`${locale.lang}: truthful rectangular crop schema`);
    const title=locale.path==='/'
      ? 'Image Splitter Online — Grids & Custom Cuts | ImageSplit'
      : t('Free Image Splitter Online — Grid & Custom Cuts | ImageSplit','在线图片分割工具 — 等分、九宫格与自定义切线 | ImageSplit');
    assert.ok(html.includes(`<title>${escapeHtml(title)}</title>`));
    assert.ok(html.includes(`<link rel="canonical" href="https://www.imagesplit.online${locale.path}">`));
    for(const alternate of pageLocales)assert.ok(html.includes(`<link rel="alternate" hreflang="${alternate.lang}" href="https://www.imagesplit.online${alternate.path}">`));
    assert.doesNotMatch(html,/undefined|Missing .*translation|\{(?:width|height|format|handle)\}/);
    for(const pathname of [printPath(locale.path),mergePath(locale.path)]){
      const other=await readFile(path.join(fixture,'dist',pathname.slice(1),'index.html'),'utf8');
      assert.doesNotMatch(other,/href="\/crop\.css|id="crop-controls"|id="crop-overlay"/);
    }
  }
  for(const pathname of ['privacy/index.html','404.html'])assert.doesNotMatch(await readFile(path.join(fixture,'dist',pathname),'utf8'),/href="\/crop\.css/);
});
