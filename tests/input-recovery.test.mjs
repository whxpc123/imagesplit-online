import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {LIMITS, planSplit, tileName, makeZip, safeName} from '../public/core.mjs';
import {planShapeSplit, SHAPE_PRESETS} from '../public/shape-geometry.mjs';
import {shapeMessage} from '../public/shape-messages.mjs';
import {previewRasterSize, previewGuidePositions} from '../public/preview.mjs';
import {resolveLanguage, createTranslator, expandedLanguage, localizedMessage, isLocalizedMessage} from '../public/localization.mjs';
import {splitOutcome} from '../public/ux-summary.mjs';
import {fullCrop,normalizeCrop,fitCropRatio,setCropField,createCropPlan,planCroppedSplit} from '../public/crop-geometry.mjs';
import {cropMessage} from '../public/crop-messages.mjs';

// Run the real workbench with controllable browser decoders and a small DOM.
// Deferred decodes make out-of-order file/sample completion reproducible.
const app = readFileSync('public/app.mjs', 'utf8').replace(/^import .*;\n/gm, '');
const rulers = readFileSync('public/rulers.mjs', 'utf8').replace(/^import .*;\n/gm, '').replace('export class', 'class');
const shapeRenderer = readFileSync('public/shape-renderer.mjs','utf8').replace(/export function /g,'function ');
const analytics = readFileSync('public/analytics.js', 'utf8');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};
const settle = () => new Promise(resolve => setImmediate(resolve));
function bitmap(width, height) {
  return {width, height, closes:0, close() { this.closes++; }};
}
function file(name='photo.png', type='image/png', size=100) {
  return {name, type, size, decoded:deferred()};
}

function setup({lang='en', useBitmap=true, initialSample=true, shapeCapable=false} = {}) {
  const nodes = new Map(), listeners = new Map(), draws = [], downloads = [], downloadBlobs = [], objectURLs = new Map(), images = [], revoked = [], encodings = [];
  let holdEncoding = false;
  const addListener = (map, name, fn) => map.set(name, [...(map.get(name) || []), fn]);
  class Node {
    constructor(tag='div') {
      this.tag = tag; this.children = []; this.listeners = new Map(); this.dataset = {}; this.style = {setProperty(name, value) { this[name] = String(value); }};
      this.attributes = {}; this.value = ''; this.hidden = false; this.disabled = false;
      const classes = new Set();
      this.classList = {add:v=>classes.add(v), remove:v=>classes.delete(v), toggle:(v,on)=>on?classes.add(v):classes.delete(v), contains:v=>classes.has(v)};
    }
    append(...children) {
      for (const child of children) {
        if (child.tag === 'fragment') this.append(...child.children);
        else { this.children.push(child); if (child.id) nodes.set(child.id, child); }
      }
    }
    after(child) { if (child.id) nodes.set(child.id, child); }
    replaceChildren(...children) { this.children = []; this.append(...children); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    setCustomValidity(message) { this.validationMessage = message; }
    reportValidity() { return !this.validationMessage; }
    addEventListener(name, fn) { addListener(this.listeners, name, fn); }
    fire(name, extra={}) { for (const fn of this.listeners.get(name) || []) fn({type:name,target:this, preventDefault(){}, ...extra}); }
    click() { if (this.tag === 'a' && this.download) { downloads.push(this.download); downloadBlobs.push(objectURLs.get(this.href)); } else this.fire('click'); }
    getContext() { return {drawImage:(image,...args)=>draws.push({image,args}), fillRect(){}, save(){}, restore(){}, setTransform(){}, clip(){}}; }
    createSVGPoint() { return {}; }
    toBlob(callback, mime) { const finish=()=>callback(new Blob(['encoded-image'], {type:mime})); if(holdEncoding)encodings.push(finish); else finish(); }
    remove() {}
    scrollIntoView() {}
    focus() { document.activeElement = this; }
  }
  for (const match of app.matchAll(/\$\('([^']+)'\)/g)) if (!nodes.has(match[1])) nodes.set(match[1], new Node());
  for(const id of ['shape-controls','shape-group','shape-preset','shape-summary','shape-format-note'])if(!nodes.has(id))nodes.set(id,new Node());
  for(const id of ['crop-overlay','crop-controls','crop-summary','crop-ratio','crop-x','crop-y','crop-width','crop-height','crop-reset','crop-cancel','crop-apply','applied-crop','applied-crop-label','crop-restore'])if(!nodes.has(id))nodes.set(id,new Node());
  for(const [id,node] of nodes)node.id=id;
  const modeButtons=['grid','ruler','carousel','horizontal','vertical','pixels','shapes','crop'].map(mode=>{const n=new Node('button');n.dataset.mode=mode;return n;});
  const presets=['1x1','2x2','3x3'].map(preset=>{const n=new Node('button');n.dataset.preset=preset;return n;});
  const shapeHelp=new Node('p');
  nodes.get('shape-preset').options=SHAPE_PRESETS.map(preset=>{const n=new Node('option');n.value=preset;n.dataset.shapeGroup=['triangle','jigsaw'].includes(preset)?'complete':'crop';return n;});
  const defaults = {mode:'grid', rows:'2', columns:'3', pieces:'3', 'tile-width':'600', 'tile-height':'600', ratio:'original', format:'png', quality:'92', 'shape-group':'complete','shape-preset':'triangle','crop-ratio':'free','crop-x':'0','crop-y':'0','crop-width':'1','crop-height':'1'};
  for (const [id, value] of Object.entries(defaults)) nodes.get(id).value = value;
  nodes.get('preview').hidden = true;
  nodes.get('preview').dataset.lineColor = 'auto';
  nodes.get('download').disabled = true;
  const header = new Node(), footer = new Node();
  const document = {
    documentElement:{lang}, readyState:'complete', title:'ImageSplit', referrer:'', cookie:'', activeElement:null,
    head:new Node(), body:new Node(),
    getElementById:id=>nodes.get(id), querySelectorAll:s=>s==='[data-mode]'?modeButtons:s==='[data-preset]'?presets:[], querySelector:s=>s==='footer'?footer:s==='header'?header:s.includes('p[data-modes=')?shapeHelp:null,
    createElement:tag=>new Node(tag), ...(shapeCapable?{createElementNS:(_ns,tag)=>new Node(tag)}:{}), createDocumentFragment:()=>new Node('fragment'),
    addEventListener:(name, fn)=>addListener(listeners, name, fn),
    dispatchEvent(event) { for (const fn of listeners.get(event.type) || []) fn(event); }
  };
  class Image {
    constructor() { this.width=1800; this.height=1200; this.pending=deferred(); this.closes=0; images.push(this); }
    decode() { return this.pending.promise; }
    close() { this.closes++; }
  }
  const window = {addEventListener(){}, ...(useBitmap?{createImageBitmap:true}:{})};
  const events = [];
  document.addEventListener('imagesplit:task', event=>events.push(event.detail));
  let objectId=0;
  const context = {
    document, window, Image, Blob, LIMITS, planSplit, planShapeSplit, SHAPE_PRESETS, shapeMessage,
    ...(shapeCapable?{Path2D:class {addPath(){}}}:{}), tileName, makeZip, safeName, previewRasterSize, previewGuidePositions,
    resolveLanguage, createTranslator, expandedLanguage, localizedMessage, isLocalizedMessage,splitOutcome,
    // The real dock's viewport/ResizeObserver boundary is exercised in Chrome.
    initDownloadDock:()=>{},
    initWorkbenchDisclosures:()=>{},
    // Overlay pointer behavior is exercised against the real CropEditor in its
    // own suite. This harness isolates the actual app's async/state boundary.
    CropEditor:class{set(){}show(){}cancelDrag(){}},
    fullCrop,normalizeCrop,fitCropRatio,setCropField,createCropPlan,planCroppedSplit,cropMessage,
    createImageBitmap:input=>input.decoded.promise,
    CustomEvent:class { constructor(type,{detail}) { this.type=type; this.detail=detail; } },
    URL:{createObjectURL:blob=>{const url=`blob:test-${++objectId}`;objectURLs.set(url,blob);return url;}, revokeObjectURL:url=>revoked.push(url)},
    URLSearchParams, location:new URL(`https://www.imagesplit.online/${lang==='zh-TW'?'zh-tw/':lang==='zh-CN'?'zh/':lang==='en'?'':lang+'/'}`), Date, Map, Set,
    localStorage:{getItem:()=>JSON.stringify({value:'granted', at:Date.now()}), setItem(){}},
    setTimeout(fn, delay) { if (delay < 1000) return setTimeout(fn, delay); return 0; }
  };
  vm.runInNewContext(analytics, context);
  vm.runInNewContext(rulers + '\n' + shapeRenderer + '\n' + app, context);
  // Existing recovery/race tests explicitly request a sample as their fixture.
  // Set initialSample:false to exercise the actual empty startup experience.
  if (initialSample) nodes.get('sample').click();
  return {
    nodes, images, draws, downloads, downloadBlobs, events, revoked, shapeHelp,
    mode(value){modeButtons.find(n=>n.dataset.mode===value).click();},
    template(value){presets.find(n=>n.dataset.preset===value).click();},
    change(id,value){nodes.get(id).value=String(value);if(/^crop-(x|y|width|height)$/.test(id))nodes.get(id).fire('input');nodes.get(id).fire('change');nodes.get('settings').fire('input',{target:nodes.get(id)});},
    holdEncoding(){holdEncoding=true;},
    finishEncoding(){encodings.splice(0).forEach(fn=>fn());},
    gaEvents:()=>Array.from(window.dataLayer, entry=>Array.from(entry)).filter(entry=>entry[0]==='event'),
    async acceptInitialSample() { images[0].pending.resolve(); await settle(); },
    choose(input) { nodes.get('file').files=[input]; nodes.get('file').fire('change'); },
    sample() { nodes.get('sample').click(); },
    async acceptFile(input, decoded) { this.choose(input); input.decoded.resolve(decoded); await settle(); },
    async exportTile() { nodes.get('tiles').children[0].click(); await settle(); }
  };
}

test('the real startup stays empty without loading or measuring a sample', () => {
  for (const [lang,label] of [['en','Choose image'],['zh-CN','选择图片'],['ja','画像を選択'],['ko','이미지 선택']]) {
    const x=setup({lang,initialSample:false});
    assert.equal(x.images.length,0);
    assert.equal(x.events.length,0);
    assert.equal(x.gaEvents().filter(event=>event[1]==='task_start').length,0);
    assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),false);
    assert.equal(x.nodes.get('choose').textContent,label);
    assert.equal(x.nodes.get('preview').hidden,true);
    assert.equal(x.nodes.get('tiles').children.length,0);
    assert.equal(x.nodes.get('download').disabled,true);
  }
});

test('replacement decoding hides stale download claims and recovers the current split settings',async()=>{
  const x=setup({initialSample:false});await x.acceptFile(file('accepted.png'),bitmap(1200,900));
  const readyBefore=x.events.filter(event=>event.name==='result_ready').length;
  const replacement=file('replacement.png');x.choose(replacement);
  x.change('rows',3);x.change('format','jpg');
  assert.equal(x.nodes.get('download-summary').textContent,'');assert.equal(x.nodes.get('download').disabled,true);
  assert.match(x.nodes.get('status').textContent,/Reading image/);
  assert.equal(x.events.filter(event=>event.name==='result_ready').length,readyBefore);
  replacement.decoded.reject(new Error('decode failure'));await settle();
  assert.equal(x.nodes.get('download-summary').textContent,splitOutcome({count:9,format:'jpg'},'en'));
  assert.equal(x.nodes.get('tiles').children.length,9);assert.equal(x.nodes.get('download').disabled,false);
  assert.equal(x.nodes.get('status').classList.contains('error'),true);
  await x.exportTile();assert.equal(x.downloadBlobs.at(-1).type,'image/jpeg');
});

test('the first accepted file changes the same source workspace from empty to preview', async () => {
  const x=setup({initialSample:false}), first=file('first.png'), accepted=bitmap(1601,1001);
  x.choose(first);
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),false);
  assert.equal(x.nodes.get('preview').hidden,true);
  assert.match(x.nodes.get('status').textContent,/Reading image/);
  assert.equal(x.nodes.get('download').disabled,true);
  first.decoded.resolve(accepted); await settle();
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),true);
  assert.equal(x.nodes.get('choose').textContent,'Choose another image');
  assert.equal(x.nodes.get('preview').hidden,false);
  assert.equal(x.draws.at(-1).image,accepted);
  assert.equal(x.nodes.get('preview-stage').dataset.view,'all');
  assert.equal(x.nodes.get('preview-all').attributes['aria-pressed'],'true');
  assert.equal(x.nodes.get('preview-width').attributes['aria-pressed'],'false');
  assert.equal(x.nodes.get('file-name').textContent,'first.png');
  assert.equal(x.nodes.get('download').disabled,false);
  assert.equal(x.events.filter(event=>event.name==='task_start').length,1);
  assert.equal(x.gaEvents().find(event=>event[1]==='task_start')[2].input_kind,'user');
});

test('the sample only initializes the source workspace after an explicit click succeeds', async () => {
  const x=setup({lang:'zh-CN',initialSample:false});
  assert.equal(x.images.length,0); x.sample();
  assert.equal(x.images.length,1);
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),false);
  assert.equal(x.nodes.get('preview').hidden,true);
  assert.match(x.nodes.get('status').textContent,/正在本机加载示例/);
  x.images[0].pending.resolve(); await settle();
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),true);
  assert.equal(x.nodes.get('choose').textContent,'更换图片');
  assert.equal(x.nodes.get('preview').hidden,false);
  assert.equal(x.nodes.get('sample-label').hidden,false);
  assert.equal(x.nodes.get('download').disabled,false);
  assert.equal(x.events.filter(event=>event.name==='task_start').length,1);
  assert.equal(x.gaEvents().find(event=>event[1]==='task_start')[2].input_kind,'sample');
});

test('each accepted image opens in whole view while settings and rejected replacements preserve the chosen view', async () => {
  for (const lang of ['en','zh-CN','ja','ko']) {
    const x=setup({lang,initialSample:false});
    await x.acceptFile(file('portrait.png'),bitmap(1086,1448));
    assert.equal(x.nodes.get('preview-stage').dataset.view,'all');
    x.nodes.get('preview-width').click();
    x.nodes.get('mode').value='ruler'; x.nodes.get('settings').fire('input');
    x.nodes.get('add-vertical').click();
    x.nodes.get('format').value='jpg'; x.nodes.get('settings').fire('input');
    assert.equal(x.nodes.get('preview-stage').dataset.view,'width');
    assert.equal(x.nodes.get('ruler-list').children.length,1);

    const broken=file('broken.png'); x.choose(broken);
    broken.decoded.reject(new Error('decoder failure')); await settle();
    assert.equal(x.nodes.get('preview-stage').dataset.view,'width');
    assert.equal(x.nodes.get('file-name').textContent,'portrait.png');
    assert.equal(x.nodes.get('ruler-list').children.length,1);
    x.sample(); x.images[0].pending.reject(new Error('sample failure')); await settle();
    assert.equal(x.nodes.get('preview-stage').dataset.view,'width');

    x.nodes.get('preview-stage').scrollTop=200;
    await x.acceptFile(file('replacement.png'),bitmap(1200,3000));
    assert.equal(x.nodes.get('preview-stage').dataset.view,'all');
    assert.equal(x.nodes.get('preview-stage').scrollTop,0);
    assert.equal(x.nodes.get('preview-all').attributes['aria-pressed'],'true');
    assert.equal(x.nodes.get('preview-width').attributes['aria-pressed'],'false');
    assert.equal(x.nodes.get('tiles').children.length,1,'new image clears the previous custom cut');
    assert.equal(x.nodes.get('format').value,'jpg');
    x.nodes.get('preview-width').click();
    x.sample(); x.images[1].pending.resolve(); await settle();
    assert.equal(x.nodes.get('preview-stage').dataset.view,'all');
  }
});

test('a failed explicit sample keeps the initial source workspace empty', async () => {
  const x=setup({lang:'zh-CN',initialSample:false});
  x.sample(); x.images[0].pending.reject(new Error('sample failure')); await settle();
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),false);
  assert.equal(x.nodes.get('choose').textContent,'选择图片');
  assert.equal(x.nodes.get('preview').hidden,true);
  assert.equal(x.nodes.get('tiles').children.length,0);
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.nodes.get('image-info').textContent,'尚未加载图片');
  assert.match(x.nodes.get('status').textContent,/示例加载失败/);
  assert.doesNotMatch(x.nodes.get('status').textContent,/原图片和切分设置已保留/);
  assert.equal(x.events.filter(event=>event.name==='task_start').length,0);
});

test('preview detail is reused for cut and format changes, but refreshed for a new crop or source', async () => {
  const x=setup({initialSample:false}), accepted=bitmap(1601,1201);
  await x.acceptFile(file('first.png'),accepted);
  // Thumbnail destination edges are at most 100px; count only the large display buffer.
  const backgrounds=()=>x.draws.filter(draw=>draw.args[6]>100 || draw.args[7]>100);
  assert.equal(backgrounds().length,1);
  x.nodes.get('mode').value='ruler'; x.nodes.get('settings').fire('input');
  x.nodes.get('add-vertical').click();
  const line=x.nodes.get('ruler-overlay').children[0];
  line.fire('keydown',{key:'ArrowRight'});
  assert.equal(line.attributes['aria-valuenow'],'801');
  x.nodes.get('format').value='jpg'; x.nodes.get('settings').fire('input');
  assert.equal(backgrounds().length,1,'moving cuts and changing encoding only update overlays/thumbnails');

  x.nodes.get('mode').value='carousel'; x.nodes.get('ratio').value='original';
  x.nodes.get('settings').fire('input');
  assert.equal(backgrounds().length,1,'a mode change with the same crop also reuses the display buffer');
  x.nodes.get('ratio').value='square'; x.nodes.get('settings').fire('input');
  assert.equal(backgrounds().length,2,'a changed crop must be drawn, so preview matches the export');
  const crop=planSplit(1601,1201,{mode:'carousel',pieces:3,ratio:'square'}).crop;
  assert.deepEqual(backgrounds().at(-1).args.slice(0,4),[crop.x,crop.y,crop.width,crop.height]);
  x.nodes.get('format').value='webp'; x.nodes.get('settings').fire('input');
  assert.equal(backgrounds().length,2);

  const replacement=bitmap(1601,1201);
  await x.acceptFile(file('replacement.png'),replacement);
  assert.equal(backgrounds().length,3,'a new source with identical dimensions/crop cannot reuse old pixels');
  assert.equal(backgrounds().at(-1).image,replacement);
});

test('changing preview views preserves custom cuts and an active ZIP export without changing attribution', async () => {
  const x=setup({initialSample:false}); await x.acceptFile(file('original.png'),bitmap(1601,1201));
  x.nodes.get('mode').value='ruler'; x.nodes.get('settings').fire('input');
  x.nodes.get('add-vertical').click();
  const row=x.nodes.get('ruler-list').children[0], line=x.nodes.get('ruler-overlay').children[0];
  row.children[1].value='777'; row.children[1].fire('change');
  const beforeEvents=JSON.stringify(x.events), beforeGa=JSON.stringify(x.gaEvents());
  const beforeDraws=x.draws.length, beforeTiles=x.nodes.get('tiles').children.length;
  x.nodes.get('download').click();
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.nodes.get('cancel').hidden,false,'export has started before view changes');
  const exportDraws=x.draws.length;
  assert.ok(exportDraws>beforeDraws,'the export rendered its first source-sized tile');
  x.nodes.get('preview-stage').scrollTop=100;
  x.nodes.get('preview-all').click();
  assert.equal(x.nodes.get('preview-stage').dataset.view,'all');
  assert.equal(x.nodes.get('preview-stage').scrollTop,0);
  assert.equal(x.nodes.get('preview-all').attributes['aria-pressed'],'true');
  x.nodes.get('preview-width').click();
  assert.equal(x.nodes.get('preview-stage').dataset.view,'width');
  assert.equal(x.nodes.get('preview-width').attributes['aria-pressed'],'true');
  assert.equal(x.nodes.get('preview-all').attributes['aria-pressed'],'false');
  assert.equal(line.attributes['aria-valuenow'],'777');
  assert.equal(row.children[1].value,777);
  assert.equal(x.nodes.get('tiles').children.length,beforeTiles);
  assert.equal(x.nodes.get('mode').value,'ruler');
  assert.equal(x.nodes.get('cancel').hidden,false,'view changes must not cancel the ZIP job');
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.draws.length,exportDraws,'a view change does not redraw the image or restart rendering');
  assert.equal(JSON.stringify(x.events),beforeEvents);
  assert.equal(JSON.stringify(x.gaEvents()),beforeGa);
  for (let tries=0;tries<100 && !x.downloads.length;tries++) await new Promise(resolve=>setTimeout(resolve,2));
  assert.equal(x.downloads.at(-1),'original_2-tiles.zip');
  assert.equal(x.events.filter(event=>event.name==='task_start').length,1);
  assert.equal(x.events.filter(event=>event.name==='result_ready').length,1);
  assert.equal(x.events.filter(event=>event.name==='export_requested').length,1);
  assert.ok(x.events.every(event=>event.taskId===1),'view changes do not create a new input task');
  const exported=x.gaEvents().findLast(event=>event[1]==='export_requested')[2];
  assert.equal(exported.input_kind,'user');
  assert.equal(exported.split_mode,'ruler');
});

test('line color changes preserve the preview, precise cuts, pixels, and an active ZIP job', async () => {
  const x=setup({initialSample:false}), accepted=bitmap(1601,1201);
  await x.acceptFile(file('original.png'),accepted);
  x.nodes.get('mode').value='ruler'; x.nodes.get('settings').fire('input');
  x.nodes.get('add-vertical').click();
  const row=x.nodes.get('ruler-list').children[0];
  row.children[1].value='777'; row.children[1].fire('change');
  x.nodes.get('preview-width').click();
  x.nodes.get('preview-stage').scrollTop=120;
  x.nodes.get('download').click();
  const draws=x.draws.length, events=JSON.stringify(x.events), ga=JSON.stringify(x.gaEvents());
  for (const color of ['black','white','teal','yellow','auto']) {
    x.nodes.get('line-colors').fire('change',{target:{name:'line-color',value:color}});
    assert.equal(x.nodes.get('preview').dataset.lineColor,color);
    assert.equal(x.nodes.get('preview-stage').dataset.view,'width');
    assert.equal(x.nodes.get('preview-stage').scrollTop,120);
    assert.equal(row.children[1].value,777);
    assert.equal(x.nodes.get('cancel').hidden,false,'display color must not cancel the ZIP');
    assert.equal(x.nodes.get('download').disabled,true);
    assert.equal(x.draws.length,draws,'color does not redraw the image or restart export rendering');
    assert.equal(JSON.stringify(x.events),events);
    assert.equal(JSON.stringify(x.gaEvents()),ga);
  }
  x.nodes.get('line-colors').fire('change',{target:{name:'other-control',value:'black'}});
  x.nodes.get('line-colors').fire('change',{target:{name:'line-color',value:'invalid'}});
  assert.equal(x.nodes.get('preview').dataset.lineColor,'auto');
  for (let tries=0;tries<100 && !x.downloads.length;tries++) await new Promise(resolve=>setTimeout(resolve,2));
  assert.equal(x.downloads.at(-1),'original_2-tiles.zip');
  assert.deepEqual(x.draws.at(-1).args,[777,0,824,1201,0,0,824,1201]);
  assert.equal(x.draws.at(-1).image,accepted);
  x.nodes.get('line-colors').fire('change',{target:{name:'line-color',value:'teal'}});
  const bad=file('broken.png'); x.choose(bad); bad.decoded.reject(new Error('decoder failure')); await settle();
  assert.equal(x.nodes.get('preview').dataset.lineColor,'teal');
  assert.equal(x.nodes.get('preview-stage').dataset.view,'width');
  await x.acceptFile(file('replacement.png'),bitmap(1200,2400));
  assert.equal(x.nodes.get('preview').dataset.lineColor,'teal');
  assert.equal(x.nodes.get('preview-stage').dataset.view,'all');
});

test('a corrupt replacement retains accepted image, custom cuts, and export attribution', async () => {
  const x=setup(); await x.acceptInitialSample();
  const good=file('accepted.png'), accepted=bitmap(1601,1001); await x.acceptFile(good, accepted);
  x.nodes.get('mode').value='ruler'; x.nodes.get('settings').fire('input');
  x.nodes.get('add-vertical').click();
  assert.equal(x.nodes.get('tiles').children.length,2);
  await x.exportTile();
  const resultCount=x.events.filter(event=>event.name==='result_ready').length;
  const bad=file('broken.png'); x.choose(bad);
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),true);
  assert.equal(x.nodes.get('choose').textContent,'Choose another image');
  assert.equal(x.nodes.get('preview').hidden,false);
  assert.equal(x.nodes.get('tiles').children.length,2);
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(accepted.closes,0);
  bad.decoded.reject(new Error('The source image could not be decoded.')); await settle();
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),true);
  assert.equal(x.nodes.get('choose').textContent,'Choose another image');
  assert.equal(x.nodes.get('file-name').textContent,'accepted.png');
  assert.equal(x.nodes.get('download').disabled,false);
  assert.equal(x.nodes.get('tiles').children.length,2);
  assert.equal(x.nodes.get('ruler-list').children.length,1);
  assert.equal(x.draws.at(-1).image,accepted);
  assert.equal(accepted.closes,0);
  assert.match(x.nodes.get('status').textContent,/may be damaged.*previous image and settings/);
  await x.exportTile();
  assert.match(x.downloads.at(-1),/^accepted_001_r1_c1\.png$/);
  assert.equal(x.events.filter(event=>event.name==='result_ready').length,resultCount);
  const failure=x.gaEvents().findLast(event=>event[1]==='task_failed');
  assert.equal(failure[2].input_kind,'rejected'); assert.equal(failure[2].failure_stage,'input');
  assert.equal(x.gaEvents().findLast(event=>event[1]==='export_requested')[2].input_kind,'user');
});

test('native decoder failures are localized in Chinese and keep the sample ready', async () => {
  const x=setup({lang:'zh-CN'}); await x.acceptInitialSample();
  const bad=file(); x.choose(bad); bad.decoded.reject(new Error('The source image could not be decoded.')); await settle();
  assert.match(x.nodes.get('status').textContent,/无法打开这张图片.*原图片和切分设置已保留/);
  assert.doesNotMatch(x.nodes.get('status').textContent,/source image|could not be decoded/);
  assert.equal(x.nodes.get('sample-label').hidden,false);
  assert.equal(x.nodes.get('download').disabled,false);
  await x.exportTile();
  assert.equal(x.gaEvents().findLast(event=>event[1]==='export_requested')[2].input_kind,'sample');
});

test('a late successful file decode is closed instead of overwriting the newest file', async () => {
  const x=setup(); await x.acceptInitialSample();
  const older=file('older.png'), newest=file('newest.png'); x.choose(older); x.choose(newest);
  const accepted=bitmap(900,600); newest.decoded.resolve(accepted); await settle();
  x.nodes.get('preview-width').click();
  const stale=bitmap(800,500); older.decoded.resolve(stale); await settle();
  assert.equal(x.nodes.get('preview-stage').dataset.view,'width','stale input must not override the newest image view');
  assert.equal(stale.closes,1); assert.equal(accepted.closes,0);
  assert.equal(x.nodes.get('file-name').textContent,'newest.png');
  assert.equal(x.nodes.get('download').disabled,false);
  assert.equal(x.draws.at(-1).image,accepted);
  assert.equal(x.events.filter(event=>event.name==='task_start').length,2);
});

test('a stale failure cannot clear the newest loading state or replace its status', async () => {
  const x=setup(); await x.acceptInitialSample();
  const older=file('older.png'), newest=file('newest.png'); x.choose(older); x.choose(newest);
  older.decoded.reject(new Error('decoder failure')); await settle();
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.events.filter(event=>event.name==='task_failed').length,0);
  assert.match(x.nodes.get('status').textContent,/Reading image/);
  newest.decoded.resolve(bitmap(900,600)); await settle();
  assert.equal(x.nodes.get('download').disabled,false);
});

test('choosing the sample supersedes a pending file and closes its late bitmap', async () => {
  const x=setup(); await x.acceptInitialSample();
  const pending=file(); x.choose(pending); x.sample();
  x.images[1].pending.resolve(); await settle();
  const stale=bitmap(900,600); pending.decoded.resolve(stale); await settle();
  assert.equal(stale.closes,1); assert.equal(x.nodes.get('sample-label').hidden,false);
  assert.equal(x.draws.at(-1).image,x.images[1]);
  assert.equal(x.nodes.get('download').disabled,false);
});

test('choosing a file supersedes a pending sample and releases only that stale image', async () => {
  const x=setup(); await x.acceptInitialSample();
  x.sample(); const newest=file('newest.png'), accepted=bitmap(900,600); await x.acceptFile(newest,accepted);
  x.images[1].pending.resolve(); await settle();
  assert.equal(x.images[1].closes,1); assert.equal(accepted.closes,0);
  assert.equal(x.nodes.get('file-name').textContent,'newest.png');
  assert.equal(x.nodes.get('sample-label').hidden,true);
  assert.equal(x.draws.at(-1).image,accepted);
});

test('a sample decode failure restores an existing image and its download', async () => {
  const x=setup(); await x.acceptInitialSample();
  const good=file('accepted.png'), accepted=bitmap(900,600); await x.acceptFile(good,accepted);
  x.sample(); x.images[1].pending.reject(new Error('sample failure')); await settle();
  assert.equal(x.nodes.get('download').disabled,false);
  assert.equal(x.nodes.get('file-name').textContent,'accepted.png');
  assert.equal(accepted.closes,0); assert.equal(x.draws.at(-1).image,accepted);
  assert.match(x.nodes.get('status').textContent,/Sample unavailable.*previous image and settings/);
});

test('a decoder failure with no accepted source stays empty and cannot export', async () => {
  const x=setup({initialSample:false}), bad=file(); x.choose(bad);
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),false);
  assert.match(x.nodes.get('status').textContent,/Reading image/);
  bad.decoded.reject(new Error('decoder failure')); await settle();
  assert.equal(x.nodes.get('drop-zone').classList.contains('has-image'),false);
  assert.equal(x.nodes.get('choose').textContent,'Choose image');
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.nodes.get('preview').hidden,true);
  assert.equal(x.nodes.get('tiles').children.length,0);
  assert.match(x.nodes.get('image-info').textContent,/No image loaded/);
  assert.doesNotMatch(x.nodes.get('status').textContent,/previous image/);
});

test('existing file and decoded-dimension limits preserve the accepted workspace', async () => {
  const x=setup({lang:'zh-CN'}); await x.acceptInitialSample();
  for (const [input,pattern] of [[file('huge.png','image/png',LIMITS.bytes+1),/20 MB/], [file('animation.gif','image/gif'),/请选择 PNG/]]) {
    x.choose(input); await settle();
    assert.match(x.nodes.get('status').textContent,pattern);
    assert.equal(x.nodes.get('download').disabled,false);
    assert.equal(x.images[0].closes,0);
  }
  const large=file(), oversized=bitmap(10000,5000); x.choose(large); large.decoded.resolve(oversized); await settle();
  assert.equal(oversized.closes,1); assert.equal(x.images[0].closes,0);
  assert.match(x.nodes.get('status').textContent,/4000 万像素/);
  assert.equal(x.nodes.get('download').disabled,false);
});

test('Image.decode fallback localizes native errors and revokes the file object URL', async () => {
  const x=setup({lang:'zh-CN',useBitmap:false}); await x.acceptInitialSample();
  x.choose(file()); x.images[1].pending.reject(new Error('EncodingError')); await settle();
  assert.deepEqual(x.revoked,['blob:test-1']);
  assert.match(x.nodes.get('status').textContent,/无法打开这张图片/);
  assert.doesNotMatch(x.nodes.get('status').textContent,/EncodingError/);
  assert.equal(x.nodes.get('download').disabled,false);
});

test('Japanese and Korean workbenches localize accepted images, rejected replacements, and download events', async () => {
  for (const [lang,choose,ready,damaged,kept,tileLabel,analyticsLabel] of [
    ['ja','画像を変更',/プレビューの準備/,/画像を開けません/,/元の画像と分割設定/,/1 枚目をダウンロード/, 'アクセス解析の設定'],
    ['ko','이미지 변경',/미리보기가 준비/,/이미지를 열 수 없습니다/,/기존 이미지와 분할 설정/,/1번 조각 다운로드/, '분석 설정']
  ]) {
    const x=setup({lang,initialSample:false}), good=file('original.png'), accepted=bitmap(1601,1001);
    await x.acceptFile(good,accepted);
    assert.equal(x.nodes.get('choose').textContent,choose);
    assert.equal(x.nodes.get('analytics-settings').textContent,analyticsLabel);
    assert.match(x.nodes.get('status').textContent,ready);
    assert.match(x.nodes.get('tiles').children[0].attributes['aria-label'],tileLabel);
    assert.equal(x.gaEvents().find(event=>event[1]==='task_start')[2].site_language,lang);
    const bad=file('broken.png'); x.choose(bad); bad.decoded.reject(new Error('EncodingError')); await settle();
    assert.match(x.nodes.get('status').textContent,damaged);
    assert.match(x.nodes.get('status').textContent,kept);
    assert.doesNotMatch(x.nodes.get('status').textContent,/EncodingError|could not|设置|下载/);
    assert.equal(x.nodes.get('download').disabled,false);
    assert.equal(accepted.closes,0);
    await x.exportTile();
    assert.equal(x.downloads.at(-1),'original_001_r1_c1.png');
    assert.equal(x.gaEvents().findLast(event=>event[1]==='export_requested')[2].site_language,lang);
    assert.equal(x.gaEvents().findLast(event=>event[1]==='export_requested')[2].input_kind,'user');
  }
});

test('Japanese and Korean planner validation and interactive ruler feedback are localized', async () => {
  for (const [lang,rangePattern,limitPattern,cutTitle,removePattern,coordinatePattern] of [
    ['ja',/行数を 1–20 の整数/,/最大 400 枚/, '縦の分割線', /縦の分割線 1 を削除/, /重複しない整数/],
    ['ko',/행 수에 1–20 범위의 정수/,/최대 400개/, '세로 분할선', /세로 분할선 1 삭제/, /중복되지 않는 정수/]
  ]) {
    const x=setup({lang,initialSample:false}); await x.acceptFile(file(),bitmap(1601,1001));
    x.nodes.get('rows').value='0'; x.nodes.get('settings').fire('input');
    assert.match(x.nodes.get('status').textContent,rangePattern);
    assert.equal(x.nodes.get('download').disabled,true);
    x.nodes.get('rows').value='2'; x.nodes.get('mode').value='pixels';
    x.nodes.get('tile-width').value='1'; x.nodes.get('tile-height').value='1'; x.nodes.get('settings').fire('input');
    assert.match(x.nodes.get('status').textContent,limitPattern);
    assert.doesNotMatch(x.nodes.get('status').textContent,/Rows|Maximum|设置无效/);
    x.nodes.get('mode').value='ruler'; x.nodes.get('settings').fire('input'); x.nodes.get('add-vertical').click();
    const row=x.nodes.get('ruler-list').children[0], line=x.nodes.get('ruler-overlay').children[0];
    assert.equal(row.children[0].textContent,cutTitle);
    assert.match(row.children[2].attributes['aria-label'],removePattern);
    assert.equal(line.attributes['aria-label'],`${cutTitle} 1`);
    row.children[1].value='1.5'; row.children[1].fire('change');
    assert.match(row.children[1].validationMessage,coordinatePattern);
    assert.equal(row.children[1].value,800);
    assert.equal(x.nodes.get('tiles').children.length,2);
  }
});

test('Japanese and Korean ZIP export restores its localized button and keeps canonical filenames', async () => {
  for (const [lang,buttonLabel,readyPattern,sampleName] of [
    ['ja','ZIP で一括ダウンロード',/ZIP を生成しました/, '風景のサンプル'],
    ['ko','전체 ZIP 다운로드',/ZIP 파일을 생성했습니다/, '풍경 예제']
  ]) {
    const x=setup({lang}); await x.acceptInitialSample();
    assert.equal(x.nodes.get('file-name').textContent,sampleName);
    x.nodes.get('download').click();
    for (let tries=0;tries<100 && !x.downloads.length;tries++) await new Promise(resolve=>setTimeout(resolve,2));
    assert.equal(x.downloads.at(-1),'sample-landscape_6-tiles.zip');
    assert.match(x.nodes.get('status').textContent,readyPattern);
    assert.equal(x.nodes.get('download').textContent,buttonLabel);
    assert.equal(x.nodes.get('download').disabled,false);
    const exported=x.gaEvents().findLast(event=>event[1]==='export_requested')[2];
    assert.equal(exported.site_language,lang); assert.equal(exported.input_kind,'sample');
    assert.equal(exported.output_format,'zip'); assert.equal(exported.split_mode,'grid');
  }
});

test('numbered pieces in the main preview download the selected original pixels with localized button labels', async () => {
  for (const [lang,label] of [
    ['en',/Download tile 2, 534 by 500 pixels/],
    ['zh-CN',/下载第 2 片，534 × 500 像素/],
    ['ja',/2 枚目をダウンロード、534 × 500 ピクセル/],
    ['ko',/2번 조각 다운로드, 534 × 500 픽셀/]
  ]) {
    const x=setup({lang,initialSample:false}), accepted=bitmap(1601,1001);
    await x.acceptFile(file('original.png'),accepted);
    const piece=x.nodes.get('cut-lines').children[1];
    assert.equal(piece.tag,'button','the numbered preview must support native keyboard activation');
    assert.equal(piece.type,'button');
    assert.match(piece.attributes['aria-label'],label);
    const before=x.draws.length;
    piece.click(); await settle();
    assert.equal(x.downloads.at(-1),'original_002_r1_c2.png');
    assert.equal(x.draws.length,before+1);
    assert.equal(x.draws.at(-1).image,accepted);
    assert.deepEqual(x.draws.at(-1).args,[533,0,534,500,0,0,534,500]);
    assert.equal(x.events.filter(event=>event.name==='export_requested').length,1);
  }
});

test('a main preview piece cannot download while a replacement or ZIP export is in progress', async () => {
  const x=setup({initialSample:false}); await x.acceptFile(file('original.png'),bitmap(1601,1001));
  let piece=x.nodes.get('cut-lines').children[0];
  const replacement=file('replacement.png'); x.choose(replacement);
  const before=x.draws.length;
  piece.click(); await settle();
  assert.equal(x.draws.length,before,'no source render is started while replacement decoding is pending');
  assert.equal(x.downloads.length,0);
  replacement.decoded.reject(new Error('bad replacement')); await settle();
  piece=x.nodes.get('cut-lines').children[0];
  x.nodes.get('download').click();
  const exportDraws=x.draws.length;
  piece.click();
  assert.equal(x.draws.length,exportDraws,'a piece click must not compete with an active ZIP job');
  for (let tries=0;tries<100 && !x.downloads.length;tries++) await new Promise(resolve=>setTimeout(resolve,2));
  assert.deepEqual(x.downloads,['original_6-tiles.zip']);
});

test('replaced or invalid preview plans cannot export retained old piece buttons', async () => {
  const x=setup({initialSample:false}); await x.acceptFile(file('original.png'),bitmap(1601,1001));
  const stale=x.nodes.get('cut-lines').children[0];
  x.nodes.get('rows').value='3'; x.nodes.get('settings').fire('input');
  stale.click(); await settle();
  assert.equal(x.downloads.length,0,'removed pieces cannot export coordinates from a previous plan');
  const current=x.nodes.get('cut-lines').children[0];
  x.nodes.get('rows').value='0'; x.nodes.get('settings').fire('input');
  current.click(); await settle();
  assert.equal(x.downloads.length,0,'invalid split settings must prevent piece export');
});

test('direct preview downloads keep the export crop and full resolution in all six split modes and three formats', async () => {
  for (const mode of ['grid','ruler','carousel','horizontal','vertical','pixels']) {
    const x=setup({initialSample:false}), accepted=bitmap(1601,1001);
    await x.acceptFile(file('original.png'),accepted);
    x.nodes.get('mode').value=mode;
    x.nodes.get('ratio').value='square';
    x.nodes.get('settings').fire('input');
    if (mode==='ruler') { x.nodes.get('add-vertical').click(); x.nodes.get('add-horizontal').click(); }
    const expected=planSplit(1601,1001,{mode,rows:2,columns:3,pieces:3,tileWidth:600,tileHeight:600,ratio:'square',xCuts:mode==='ruler'?[800]:[],yCuts:mode==='ruler'?[500]:[]}).tiles.at(-1);
    for (const format of ['png','jpg','webp']) {
      x.nodes.get('format').value=format; x.nodes.get('settings').fire('input');
      const piece=x.nodes.get('cut-lines').children.at(-1);
      piece.click(); await settle();
      assert.equal(x.downloads.at(-1),tileName('original.png',expected,format));
      assert.equal(x.draws.at(-1).image,accepted);
      assert.deepEqual(x.draws.at(-1).args,[expected.x,expected.y,expected.width,expected.height,0,0,expected.width,expected.height],`${mode}/${format} exports the original source crop`);
    }
    assert.equal(x.events.filter(event=>event.name==='export_requested').length,3);
  }
});

test('changing cuts while a preview piece encodes suppresses its stale download', async () => {
  const x=setup({initialSample:false}); await x.acceptFile(file('original.png'),bitmap(1601,1001));
  x.nodes.get('cut-lines').children[0].click();
  x.nodes.get('rows').value='3'; x.nodes.get('settings').fire('input');
  await settle();
  assert.equal(x.downloads.length,0,'the async exporter checks revision before creating a download');
  assert.equal(x.events.filter(event=>event.name==='export_requested').length,0);
  x.nodes.get('cut-lines').children[0].click(); await settle();
  assert.equal(x.downloads.at(-1),'original_001_r1_c1.png');
  assert.deepEqual(x.draws.at(-1).args,[0,0,533,333,0,0,533,333]);
});

for (const [lang,choose,vertical] of [
  ['zh-TW','更換圖片','垂直分割線'],['es','Elegir otra imagen','Corte vertical'],
  ['fr','Choisir une autre image','Découpe verticale'],['de','Anderes Bild auswählen','Senkrechte Schnittlinie'],
  ['pt','Escolher outra imagem','Corte vertical'],['ru','Выбрать другое изображение','Вертикальный разрез'],
  ['th','เปลี่ยนรูปภาพ','เส้นแบ่งแนวตั้ง']
]) test(`${lang} supports image recovery, planner and ruler feedback, individual and ZIP downloads with correct language attribution`,async()=>{
  const x=setup({lang,initialSample:false});await x.acceptFile(file('original.png'),bitmap(1601,1001));
  assert.equal(x.nodes.get('choose').textContent,choose);
  assert.equal(x.nodes.get('analytics-settings').textContent,localizedMessage(lang,'Analytics settings'));
  assert.equal(x.nodes.get('preview-all').attributes['aria-pressed'],'true');
  assert.equal(x.gaEvents().find(event=>event[1]==='task_start')[2].site_language,lang);
  assert.equal(x.nodes.get('tiles').children[0].attributes['aria-label'],localizedMessage(lang,'Download tile {index}, {width} by {height} pixels',{index:1,width:533,height:500}));
  const bad=file('broken.png');x.choose(bad);bad.decoded.reject(new Error('EncodingError'));await settle();
  assert.doesNotMatch(x.nodes.get('status').textContent,/EncodingError|This image could not be opened/);
  assert.equal(x.nodes.get('download').disabled,false);
  x.nodes.get('rows').value='0';x.nodes.get('settings').fire('input');
  assert.equal(x.nodes.get('status').textContent,localizedMessage(lang,'Use a whole number for {field}: {range}.',{field:localizedMessage(lang,'Rows'),range:'1–20'}));
  assert.equal(x.nodes.get('download').disabled,true);
  x.nodes.get('rows').value='2';x.nodes.get('mode').value='ruler';x.nodes.get('settings').fire('input');x.nodes.get('add-vertical').click();
  const row=x.nodes.get('ruler-list').children[0];assert.equal(row.children[0].textContent,vertical);
  row.children[1].value='1.5';row.children[1].fire('change');
  assert.equal(row.children[1].validationMessage,localizedMessage(lang,'Use a different whole-pixel coordinate'));
  await x.exportTile();assert.equal(x.downloads.at(-1),'original_001_r1_c1.png');
  x.nodes.get('download').click();
  for(let tries=0;tries<100 && !x.downloads.some(name=>name.endsWith('.zip'));tries++)await new Promise(resolve=>setTimeout(resolve,2));
  assert.equal(x.downloads.at(-1),'original_2-tiles.zip');
  assert.equal(x.nodes.get('download').textContent,localizedMessage(lang,'Download all as ZIP'));
  assert.equal(x.gaEvents().findLast(event=>event[1]==='export_requested')[2].site_language,lang);
});

// These assert orchestration and invalidation only. The browser suite decodes
// real image masks; the small Canvas adapter above deliberately makes no pixel claim.
test('shape sessions retain each group preset, templates and independent format/quality', async()=>{
  const x=setup({initialSample:false,shapeCapable:true});await x.acceptFile(file('source.png'),bitmap(1601,1001));
  x.change('format','jpg');x.change('quality',76);x.mode('shapes');
  assert.equal(x.nodes.get('format').value,'png');assert.equal(x.nodes.get('quality').value,'92');
  assert.equal(x.nodes.get('tiles').children.length,12);
  x.change('format','jpg');assert.equal(x.nodes.get('shape-format-note').hidden,false);
  assert.match(x.nodes.get('shape-format-note').textContent,/PNG or WebP/);
  x.change('format','png');assert.equal(x.nodes.get('shape-format-note').hidden,true);
  x.change('shape-preset','jigsaw');x.change('shape-group','crop');x.change('shape-preset','heart');
  x.change('format','webp');x.change('quality',83);x.template('3x3');
  assert.equal(x.nodes.get('mode').value,'shapes');assert.equal(x.nodes.get('shape-preset').value,'heart');
  assert.equal(x.nodes.get('tiles').children.length,9);assert.match(x.shapeHelp.textContent,/discarded/);
  x.change('shape-group','complete');assert.equal(x.nodes.get('shape-preset').value,'jigsaw');
  x.change('shape-group','crop');assert.equal(x.nodes.get('shape-preset').value,'heart');
  x.mode('grid');assert.equal(x.nodes.get('format').value,'jpg');assert.equal(x.nodes.get('quality').value,'76');
  x.mode('shapes');assert.equal(x.nodes.get('shape-preset').value,'heart');
  assert.equal(x.nodes.get('format').value,'webp');assert.equal(x.nodes.get('quality').value,'83');
  assert.equal(x.events.filter(e=>e.name==='task_start').length,1);assert.equal(x.events.filter(e=>e.name==='result_ready').length,0);
});

test('shape invalid plans clear old pieces, guides and localized errors, with ordinary capability fallback',async()=>{
  const x=setup({initialSample:false,shapeCapable:true,lang:'zh-CN'});await x.acceptFile(file(),bitmap(1601,1001));x.mode('shapes');
  x.change('rows',20);x.change('columns',20);
  assert.equal(x.nodes.get('download').disabled,true);assert.equal(x.nodes.get('tiles').children.length,0);
  assert.equal(x.nodes.get('cut-lines').children.length,0);assert.equal(x.nodes.get('preview-guides').children.length,0);
  assert.match(x.nodes.get('status').textContent,/800/);assert.doesNotMatch(x.nodes.get('status').textContent,/SHAPE_/);
  const old=setup({initialSample:false});await old.acceptFile(file(),bitmap(100,100));old.mode('shapes');
  assert.equal(old.nodes.get('download').disabled,true);assert.match(old.nodes.get('status').textContent,/not available|does not support|unavailable/);
  old.mode('grid');assert.equal(old.nodes.get('download').disabled,false);
});

test('quality changes and replacement invalidate held single and ZIP encodings',async()=>{
  for(const zip of [false,true])for(const mutation of ['quality','preset','format','rows','mode','cancel','replace']){
    const x=setup({initialSample:false,shapeCapable:true});await x.acceptFile(file('old.png'),bitmap(1601,1001));x.mode('shapes');
    x.holdEncoding();if(zip)x.nodes.get('download').click();else x.nodes.get('tiles').children[0].click();
    if(mutation==='replace')await x.acceptFile(file('new.png'),bitmap(900,600));
    else if(mutation==='cancel')x.nodes.get('cancel').click();
    else if(mutation==='mode')x.mode('grid');
    else x.change(mutation==='preset'?'shape-preset':mutation,mutation==='preset'?'jigsaw':mutation==='format'?'webp':mutation==='quality'?64:3);
    x.finishEncoding();await settle();await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(x.downloads.length,0,`${zip?'ZIP':'single'} stale after ${mutation}`);
    assert.equal(x.events.filter(e=>e.name==='export_requested').length,0);
  }
});

test('shape downloads use preset filenames and fixed preset task attribution',async()=>{
  const x=setup({initialSample:false,shapeCapable:true});await x.acceptFile(file('original.png'),bitmap(1601,1001));x.mode('shapes');
  await x.exportTile();assert.equal(x.downloads.at(-1),'original_triangle_001_r1_c1.png');
  const exported=x.gaEvents().findLast(e=>e[1]==='export_requested')[2];
  assert.equal(exported.split_mode,'shapes');assert.equal(exported.shape_preset,'triangle');
});

// Read the real STORE archive, checking both filename records used by ZIP readers.
async function zipEntryNames(blob) {
  const bytes=new Uint8Array(await blob.arrayBuffer()), view=new DataView(bytes.buffer), decoder=new TextDecoder();
  const local=[], central=[];
  let offset=0;
  while(view.getUint32(offset,true)===0x04034b50){
    const length=view.getUint16(offset+26,true), extra=view.getUint16(offset+28,true);
    local.push(decoder.decode(bytes.subarray(offset+30,offset+30+length)));
    offset+=30+length+extra+view.getUint32(offset+18,true);
  }
  while(view.getUint32(offset,true)===0x02014b50){
    const length=view.getUint16(offset+28,true), extra=view.getUint16(offset+30,true), comment=view.getUint16(offset+32,true);
    central.push(decoder.decode(bytes.subarray(offset+46,offset+46+length)));
    offset+=46+length+extra+comment;
  }
  assert.equal(view.getUint32(offset,true),0x06054b50);
  assert.equal(view.getUint16(offset+10,true),local.length);
  assert.deepEqual(central,local,'central and local ZIP filenames agree');
  return local;
}

for(const preset of SHAPE_PRESETS)test(`shape filenames preserve the full ${preset} marker in single and ZIP downloads`,async()=>{
  for(const [name,base,format] of [
    ['short.jpeg','short','png'],
    [`${'a'.repeat(70)}.png`,'a'.repeat(70),'png'],
    [`${'b'.repeat(120)}.jpeg`,'b'.repeat(70),'webp'],
    [`${'c'.repeat(68)}.png`,'c'.repeat(68),'png'],
    ['Ｆｕｌｌ.name #! .png','Full-name','jpg'],
    ['!!!.png','image','png']
  ]){
    const x=setup({initialSample:false,shapeCapable:true});await x.acceptFile(file(name),bitmap(1601,1001));
    x.mode('shapes');x.change('rows',1);x.change('columns',2);
    x.change('shape-group',['triangle','jigsaw'].includes(preset)?'complete':'crop');x.change('shape-preset',preset);x.change('format',format);
    const plan=planShapeSplit(1601,1001,{preset,rows:1,columns:2});
    const markedBase=`${base.slice(0,69-preset.length)}_${preset}`;
    const expected=plan.tiles.map(tile=>`${markedBase}_${String(tile.index).padStart(3,'0')}_r${tile.row}_c${tile.column}.${format}`);
    await x.exportTile();assert.equal(x.downloads.at(-1),expected[0],`${name}: single filename`);
    x.nodes.get('download').click();
    for(let tries=0;tries<100 && x.downloads.length<2;tries++)await new Promise(resolve=>setTimeout(resolve,2));
    assert.equal(x.downloads.at(-1),`${markedBase}_${plan.tiles.length}-tiles.zip`,`${name}: ZIP filename`);
    assert.deepEqual(await zipEntryNames(x.downloadBlobs.at(-1)),expected,`${name}: ZIP entry filenames`);
  }
});

test('ordinary filenames retain their existing single, ZIP and archive-entry naming in all six modes',async()=>{
  for(const mode of ['grid','ruler','carousel','horizontal','vertical','pixels'])for(const name of ['short.name.png',`${'a'.repeat(120)}.png`]){
    const x=setup({initialSample:false});await x.acceptFile(file(name),bitmap(1601,1001));x.mode(mode);
    const plan=planSplit(1601,1001,{mode,rows:2,columns:3,pieces:3,tileWidth:600,tileHeight:600,ratio:'original'});
    const expected=plan.tiles.map(tile=>tileName(name,tile,'png'));
    await x.exportTile();assert.equal(x.downloads.at(-1),expected[0],`${mode}: single filename`);
    x.nodes.get('download').click();
    for(let tries=0;tries<100 && x.downloads.length<2;tries++)await new Promise(resolve=>setTimeout(resolve,2));
    assert.equal(x.downloads.at(-1),`${safeName(name)}_${plan.tiles.length}-tiles.zip`,`${mode}: ZIP filename`);
    assert.deepEqual(await zipEntryNames(x.downloadBlobs.at(-1)),expected,`${mode}: ZIP entry filenames`);
  }
});

test('crop primary download exports one original-resolution image instead of ZIP',async()=>{
  const x=setup({initialSample:false});await x.acceptFile(file('subject.png'),bitmap(1200,900));
  x.mode('crop');
  assert.equal(x.nodes.get('download').disabled,false,'manual crop mode is usable');
  x.change('crop-width',800);x.change('crop-height',600);x.change('crop-x',100);x.change('crop-y',50);
  const drawStart=x.draws.length;
  x.nodes.get('download').click();await settle();
  assert.equal(x.downloadBlobs.at(-1)?.type,'image/png');
  assert.equal(x.downloads.at(-1),'subject_crop.png');
  assert.deepEqual(x.draws.slice(drawStart).at(-1).args,[100,50,800,600,0,0,800,600]);
  assert.equal(x.gaEvents().findLast(e=>e[1]==='export_requested')[2].split_mode,'crop');
});

test('applying a crop uses local split coordinates and restores original source',async()=>{
  const x=setup({initialSample:false});await x.acceptFile(file('subject.png'),bitmap(1200,900));
  x.change('rows',2);x.change('columns',2);x.mode('crop');
  x.change('crop-width',800);x.change('crop-height',600);x.change('crop-x',100);x.change('crop-y',50);
  x.nodes.get('crop-apply').click();
  assert.equal(x.nodes.get('mode').value,'grid');
  assert.equal(x.nodes.get('applied-crop').hidden,false);
  await x.exportTile();assert.deepEqual(x.draws.at(-1).args,[100,50,400,300,0,0,400,300]);
  x.nodes.get('crop-restore').click();await x.exportTile();
  assert.deepEqual(x.draws.at(-1).args,[0,0,600,450,0,0,600,450]);
  assert.equal(x.nodes.get('applied-crop').hidden,true);
});

test('unapplied crop draft never changes normal splits and cancel discards draft',async()=>{
  const x=setup({initialSample:false});await x.acceptFile(file(),bitmap(1200,900));
  x.mode('crop');x.change('crop-width',800);x.change('crop-height',600);x.mode('grid');
  await x.exportTile();assert.deepEqual(x.draws.at(-1).args.slice(0,4),[0,0,400,450]);
  x.mode('crop');assert.equal(+x.nodes.get('crop-width').value,800);
  x.nodes.get('crop-cancel').click();x.mode('crop');
  assert.equal(+x.nodes.get('crop-width').value,1200);
});

test('failed replacement preserves applied crop and crop changes invalidate pending encoding',async()=>{
  const x=setup({initialSample:false});await x.acceptFile(file('accepted.png'),bitmap(1200,900));
  x.mode('crop');x.change('crop-width',800);x.change('crop-height',600);x.change('crop-x',100);x.nodes.get('crop-apply').click();
  const bad=file('broken.png');x.choose(bad);bad.decoded.reject(new Error('broken'));await settle();
  await x.exportTile();assert.deepEqual(x.draws.at(-1).args.slice(0,4),[100,0,266,300]);
  x.mode('crop');x.holdEncoding();x.nodes.get('download').click();x.change('crop-x',200);
  const before=x.downloads.length;x.finishEncoding();await settle();assert.equal(x.downloads.length,before);
  await x.acceptFile(file('new.png'),bitmap(600,400));
  assert.equal(+x.nodes.get('crop-width').value,600);assert.equal(x.nodes.get('applied-crop').hidden,true);
});

test('applying a tiny crop retains its planning error alongside the cut reset notice',async()=>{
  const x=setup({initialSample:false});await x.acceptFile(file(),bitmap(1200,900));
  x.mode('ruler');x.nodes.get('add-vertical').click();x.mode('grid');x.mode('crop');
  x.change('crop-width',1);x.change('crop-height',1);x.nodes.get('crop-apply').click();
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.nodes.get('status').classList.contains('error'),true);
  assert.match(x.nodes.get('status').textContent,/Rows/);
  assert.match(x.nodes.get('status').textContent,/reset/i);
});

test('changing image area explains removal of undo history after cuts have been cleared',async()=>{
  const x=setup({initialSample:false});await x.acceptFile(file(),bitmap(1200,900));
  x.mode('ruler');x.nodes.get('add-vertical').click();x.nodes.get('clear-cuts').click();
  x.mode('crop');x.change('crop-width',800);x.nodes.get('crop-apply').click();
  assert.match(x.nodes.get('status').textContent,/reset/i);
  x.nodes.get('undo-cuts').click();assert.equal(x.nodes.get('tiles').children.length,1);
});

test('quick cuts and coordinate controls share positions, undo and image boundaries',async()=>{
  const x=setup({initialSample:false});
  const get=id=>x.nodes.get(id);
  x.mode('ruler');
  assert.equal(get('quick-cuts').hidden,true);
  await x.acceptFile(file(),bitmap(1800,1200));
  assert.equal(get('quick-cuts').hidden,false);
  assert.equal(get('quick-undo').disabled,true);
  get('quick-horizontal').click();
  get('quick-vertical').click();
  assert.equal(get('tiles').children.length,4);
  assert.deepEqual(get('ruler-list').children.map(row=>row.children[1].value),[600,900]);
  get('undo-cuts').click();
  assert.equal(get('tiles').children.length,2);
  get('quick-undo').click();
  assert.equal(get('quick-undo').disabled,true);
  assert.equal(get('tiles').children.length,1);
  x.mode('grid');
  assert.equal(get('quick-cuts').hidden,true);
  x.mode('ruler');
  await x.acceptFile(file(),bitmap(2,1));
  assert.equal(get('quick-horizontal').disabled,true);
  get('quick-vertical').click();
  assert.equal(get('quick-vertical').disabled,true);
  assert.equal(get('add-vertical').disabled,true);
  get('quick-undo').click();
  assert.equal(get('quick-vertical').disabled,false);
});
