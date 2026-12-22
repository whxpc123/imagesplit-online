import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pageLocales,pageTranslator} from '../scripts/page-locales.mjs';

// Build a real isolated fixture: the builder normally updates generated runtime
// catalogs and analytics, so tests must never mutate the working checkout.
async function buildFixture(){
  const directory=await mkdtemp(path.join(tmpdir(),'imagesplit-shape-markup-'));
  try{
    for(const name of ['scripts','public'])await cp(new URL(`../${name}`,import.meta.url),path.join(directory,name),{recursive:true});
    execFileSync(process.execPath,['scripts/build-tools.mjs'],{cwd:directory,stdio:'pipe'});
    return directory;
  }catch(error){await rm(directory,{recursive:true,force:true});throw error;}
}

const escapeHtml=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fixture=await buildFixture();
test.after(()=>rm(fixture,{recursive:true,force:true}));

test('all eleven existing splitter URLs retain shape controls alongside the eighth crop mode',async()=>{
  for(const locale of pageLocales){
    const html=await readFile(path.join(fixture,'dist',locale.path.slice(1),'index.html'),'utf8');
    assert.equal((html.match(/class="mode-card" data-mode=/g)||[]).length,8,locale.lang);
    assert.deepEqual([...html.matchAll(/class="mode-card" data-mode="([^"]+)"/g)].map(match=>match[1]),['grid','crop','ruler','carousel','horizontal','vertical','pixels','shapes']);
    assert.equal([...html.matchAll(/<button\b[^>]*data-mode="([^"]+)"/g)].length,8,locale.lang);
    assert.match(html,/<input id="mode" type="hidden" value="grid">/);
    assert.match(html,/<[^>]+id="shape-controls"[^>]+data-modes="shapes"[^>]*hidden/);
    for(const id of ['shape-group','shape-preset']){
      assert.match(html,new RegExp(`<label for="${id}">[^<]+</label>`));
      assert.match(html,new RegExp(`<select id="${id}"[^>]*>`));
    }
    const group=/<select id="shape-group"[^>]*>([^]*?)<\/select>/.exec(html)[1];
    assert.match(group,/<option value="complete" selected>/);
    assert.match(group,/<option value="crop">/);
    const presets=/<select id="shape-preset"[^>]*>([^]*?)<\/select>/.exec(html)[1];
    assert.match(presets,/<option value="triangle"[^>]*selected/);
    for(const name of ['triangle','jigsaw','circle','heart','star','hexagon'])assert.ok(presets.includes(`value="${name}"`));
    for(const name of ['circle','heart','star','hexagon'])assert.match(presets,new RegExp(`<option value="${name}"[^>]*hidden[^>]*disabled`));
    assert.match(html,/data-modes="grid shapes"/);
    const gridHint=escapeHtml(pageTranslator(locale.lang)('Equal sections, up to 20 × 20. Every edge pixel is kept.','最多 20 × 20 等分，不丢失边缘像素。'));
    assert.ok(html.includes(`<p class="hint" data-modes="grid">${gridHint}</p>`),`${locale.lang}: full-content promise is grid-only`);
    assert.match(html,/id="shape-summary"[^>]*aria-live="polite"/);
    assert.match(html,/id="shape-format-note"[^>]*hidden/);
    assert.match(html,/id="preview"[^>]*hidden/);
    assert.match(html,/id="download"[^>]*disabled/);
    assert.match(html,/id="rows"[^>]*value="2"/);
    assert.match(html,/id="columns"[^>]*value="3"/);
    assert.doesNotMatch(html,/undefined|Missing .*translation/);
  }
});

test('splitter modes stay unique before upload and remain associated with the settings form',async()=>{
  for(const locale of pageLocales){
    const html=await readFile(path.join(fixture,'dist',locale.path.slice(1),'index.html'),'utf8');
    const preview=/<section id="cut-preview"[^>]*>([^]*?)<\/section>/.exec(html)[1];
    const form=/<form id="settings"[^>]*>([^]*?)<\/form>/.exec(html)[1];
    const modes=[...preview.matchAll(/<button\b[^>]*data-mode="([^"]+)"[^>]*>/g)];
    assert.deepEqual(modes.map(match=>match[1]),['grid','crop','ruler','carousel','horizontal','vertical','pixels','shapes'],locale.lang);
    assert.equal((html.match(/\bdata-mode=/g)||[]).length,8,`${locale.lang}: no duplicate mode controls`);
    assert.ok(preview.indexOf('data-mode="grid"')<preview.indexOf('id="drop-zone"'),`${locale.lang}: mode selection precedes upload`);
    for(const [button] of modes){assert.match(button,/type="button"/);assert.match(button,/form="settings"/);assert.match(button,/aria-pressed="(?:true|false)"/);}
    assert.doesNotMatch(form,/\bdata-mode=/);
    assert.match(form,/<input id="mode" type="hidden" value="grid">/);
  }
});

test('splitter keeps three quick grids visible and folds optional grids and export controls only',async()=>{
  for(const locale of pageLocales){
    const html=await readFile(path.join(fixture,'dist',locale.path.slice(1),'index.html'),'utf8');
    const form=/<form id="settings"[^>]*>([^]*?)<\/form>/.exec(html)[1];
    const quick=/<div class="presets template-grid">([^]*?)<\/div>/.exec(form)[1];
    assert.deepEqual([...quick.matchAll(/data-preset="([^"]+)"/g)].map(match=>match[1]),['2x2','3x3','1x2']);
    const more=/<details\b([^>]*\bclass="[^"]*\btemplate-more\b[^"]*"[^>]*)>([^]*?)<\/details>/.exec(form);
    const output=/<details\b([^>]*\bclass="[^"]*\boutput-disclosure\b[^"]*"[^>]*)>([^]*?)<\/details>/.exec(form);
    assert.ok(more&&output,`${locale.lang}: native optional settings disclosures`);
    for(const disclosure of [more,output]){assert.match(disclosure[1],/data-workbench-disclosure/);assert.doesNotMatch(disclosure[1],/\bopen(?:\s|=|$)/);assert.match(disclosure[2],/^<summary>[^<]+<\/summary>/);}
    assert.deepEqual([...more[2].matchAll(/data-preset="([^"]+)"/g)].map(match=>match[1]),['2x1','1x3','3x1','4x1','2x3','3x2','3x4','4x3']);
    for(const id of ['rows','columns','ruler-list','add-vertical','add-horizontal','undo-cuts','clear-cuts']){
      assert.ok(form.includes(`id="${id}"`),`${locale.lang}: ${id} remains in the form`);
      for(const disclosure of [more,output])assert.ok(!disclosure[2].includes(`id="${id}"`),`${locale.lang}: ${id} stays outside folded settings`);
    }
    for(const id of ['format','quality-field','quality','shape-format-note'])assert.ok(output[2].includes(`id="${id}"`));
  }
});

test('splitter examples illustrate their existing grids without changing the numerical explanations',async()=>{
  for(const locale of pageLocales){
    const html=await readFile(path.join(fixture,'dist',locale.path.slice(1),'index.html'),'utf8');
    const examples=/<div class="preset-examples"[^>]*>([^]*?)<\/div>/.exec(html)[1];
    const figures=[...examples.matchAll(/<svg\b[^>]*class="example-figure"[^>]*>([^]*?)<\/svg>/g)];
    assert.equal(figures.length,3,locale.lang);
    const cuts=['M80 0v100','M80 0v100M0 50h160','M53.3 0v100M106.7 0v100M0 33.3h160M0 66.7h160'];
    figures.forEach(([svg,body],index)=>{assert.match(svg,/aria-hidden="true"/);assert.match(svg,/focusable="false"/);assert.match(body,/<image\b[^>]*href="\/lake-preview.jpg"/);assert.ok(body.includes(`d="${cuts[index]}"`));});
    assert.deepEqual([...examples.matchAll(/data-preset="([^"]+)" data-example/g)].map(match=>match[1]),['1x2','2x2','3x3']);
    for(const value of ['1601','1001','800','801','1600','1000','500','1500'])assert.ok(examples.includes(value));
  }
});

test('feedback and truthful shape help are localized in built HTML and structured features',async()=>{
  const {shapeMessage}=await import('../public/shape-messages.mjs');
  for(const locale of pageLocales){
    const html=await readFile(path.join(fixture,'dist',locale.path.slice(1),'index.html'),'utf8');
    const footer=/<footer>([^]*?)<\/footer>/.exec(html)[1];
    assert.ok(footer.includes('href="mailto:xiangpengcheng724@gmail.com"'));
    assert.ok(footer.includes('<span>xiangpengcheng724@gmail.com</span>'));
    assert.ok(footer.includes(escapeHtml(shapeMessage(locale.lang,'feedback'))));
    const schema=JSON.parse(/<script type="application\/ld\+json">([^]*?)<\/script>/.exec(html)[1]);
    const features=schema['@graph'].find(item=>item['@type']==='WebApplication').featureList;
    for(const key of ['complete','crop'])assert.ok(features.includes(shapeMessage(locale.lang,key)));
    for(const key of ['completeHint','cropHint'])assert.ok(html.includes(shapeMessage(locale.lang,key)),`${locale.lang}: static ${key}`);
  }
  for(const page of ['merger','privacy']){
    const html=await readFile(path.join(fixture,'dist',page,'index.html'),'utf8');
    assert.match(html,/<footer>[^]*mailto:xiangpengcheng724@gmail.com[^]*<span>Feedback &amp; suggestions<\/span>/);
  }
  assert.throws(()=>pageTranslator('es')('Unknown shape copy','未知形状文案'),/Missing es static translation/);
});
