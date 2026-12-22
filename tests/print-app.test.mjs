import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {PRINT_LIMITS, planPrint} from '../public/print-layout.mjs';
import {paintPrintSheet} from '../public/print-preview.mjs';
import {printLanguages, printMessage} from '../public/print-messages.mjs';
import {uxMessage, printOutcome, printDetailSummary} from '../public/ux-summary.mjs';

// Execute the actual controller and image-IO functions, as in input-recovery.
// Browser decoding/encoding and the PDF boundary are controllable; geometry,
// preview orchestration, translations and download behavior run real code.
const app = readFileSync('public/print-app.mjs', 'utf8').replace(/^import .*;\n/gm, '');
const imageIO = readFileSync('public/image-io.mjs', 'utf8')
  .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
const sourcePreparation = readFileSync('public/print-source.mjs', 'utf8')
  .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};
const settle = () => new Promise(resolve => setImmediate(resolve));
const bitmap = (width=1500, height=1000) => ({width, height, closes:0, close() { this.closes++; }});
function file(name='private-photo.png', type='image/png', size=100) {
  // Metadata headers drive the real preflight reader. The fake browser decoder
  // supplies pixels; incomplete image bodies intentionally select normalization.
  let bytes=new Uint8Array(33);
  const view=new DataView(bytes.buffer);
  bytes.set([137,80,78,71,13,10,26,10]);view.setUint32(8,13);
  bytes.set([73,72,68,82],12);view.setUint32(16,1500);view.setUint32(20,1000);
  if(type==='image/webp'){
    bytes=new Uint8Array(30);const webp=new DataView(bytes.buffer);
    bytes.set(Array.from('RIFF',c=>c.charCodeAt(0)));webp.setUint32(4,22,true);
    bytes.set(Array.from('WEBPVP8X',c=>c.charCodeAt(0)),8);webp.setUint32(16,10,true);
    bytes.set([219,5,0,231,3,0],24); // 1500 × 1000, encoded minus one.
  }
  return {name,type,size,decoded:deferred(),async arrayBuffer(){return bytes.buffer.slice(0);}};
}

function setup({lang='en', holdEncoding=false, holdPdf=false}={}) {
  const nodes=new Map(), listeners=new Map(), draws=[], downloads=[], urls=new Map();
  const images=[], canvases=[], encodings=[], pdfs=[], events=[];
  const listen=(map,type,fn)=>map.set(type,[...(map.get(type)||[]),fn]);
  class Node {
    constructor(tag='div') {
      this.tag=tag;this.children=[];this.listeners=new Map();this.dataset={};this.attributes={};
      this.value='';this.hidden=false;this.disabled=false;this.textContent='';this.checked=false;
      this.style={setProperty(name,value){this[name]=String(value);}};
      const classes=new Set();
      this.classList={add:v=>classes.add(v),remove:v=>classes.delete(v),contains:v=>classes.has(v),
        toggle:(v,on)=>on?classes.add(v):classes.delete(v)};
      if(tag==='canvas')canvases.push(this);
    }
    get valueAsNumber(){return this.value===''?NaN:Number(this.value);}
    set valueAsNumber(value){this.value=String(value);}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=[];this.append(...children);}
    setAttribute(name,value){this.attributes[name]=String(value);}
    addEventListener(type,fn){listen(this.listeners,type,fn);}
    fire(type,extra={}) {
      const event={target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};
      this[`on${type}`]?.(event);
      for(const fn of this.listeners.get(type)||[])fn(event);
      return event;
    }
    click(){
      if(this.disabled)return;
      if(this.tag==='a'){downloads.push({name:this.download,blob:urls.get(this.href)});return;}
      this.fire('click');
    }
    contains(node){return node===this||this.children.some(child=>child.contains?.(node));}
    remove(){}
    getContext(){return {
      drawImage:(image,...args)=>draws.push({canvas:this,image,args}),fillRect(){},setLineDash(){},
      strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){}
    };}
    toBlob(callback,mime){
      const finish=()=>callback(new Blob(['normalized-image'],{type:mime}));
      if(holdEncoding)encodings.push(finish);else finish();
    }
  }
  for(const match of app.matchAll(/\$\('([^']+)'\)/g))if(!nodes.has(match[1]))nodes.set(match[1],new Node());
  for(const [id,value] of Object.entries({orientation:'portrait','size-mode':'pages',axis:'width',
    'page-count':2,'length-cm':40,margin:10,overlap:5}))nodes.get(id).value=String(value);
  for(const id of ['loaded','replace','cancel','download','detail','length-field'])nodes.get(id).hidden=true;
  nodes.get('crop-marks').checked=true;nodes.get('page-labels').checked=true;
  const document={
    documentElement:{lang},body:new Node(),getElementById:id=>nodes.get(id.replace(/^print-/,'')),
    createElement:tag=>new Node(tag),addEventListener:(type,fn)=>listen(listeners,type,fn),
    dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);}
  };
  class Image {
    constructor(){Object.assign(this,bitmap(1800,1200));this.pending=deferred();images.push(this);}
    decode(){return this.pending.promise;}
  }
  document.addEventListener('imagesplit:task',event=>events.push(event.detail));
  let objectId=0;
  const context={document,window:{createImageBitmap:true},Image,Blob,Uint8Array,AbortController,DOMException,
    PRINT_LIMITS,planPrint,paintPrintSheet,printMessage,uxMessage,printOutcome,printDetailSummary,
    // Dock geometry is verified in Chrome; this harness has no layout engine.
    initDownloadDock:()=>{},createImageBitmap:input=>input.decoded.promise,
    createPrintPdf:async options=>{
      const job={options,pending:deferred()};pdfs.push(job);
      if(!holdPdf)job.pending.resolve(new Uint8Array([1,2,3]));
      return job.pending.promise;
    },
    CustomEvent:class {constructor(type,{detail}){this.type=type;this.detail=detail;}},
    URL:{createObjectURL:blob=>{const url=`blob:print-${++objectId}`;urls.set(url,blob);return url;},revokeObjectURL:url=>urls.delete(url)},
    setTimeout:()=>0
  };
  vm.runInNewContext(`${imageIO}\n${sourcePreparation}\n${app}`,context);
  return {
    nodes,images,draws,downloads,canvases,encodings,pdfs,events,
    change(id,value){nodes.get(id).value=String(value);nodes.get('controls').fire('input',{target:nodes.get(id)});},
    choose(input){nodes.get('file').files=[input];nodes.get('file').fire('change');},
    async accept(input=file(),image=bitmap()){this.choose(input);input.decoded.resolve(image);await settle();return image;},
    async sample(){nodes.get('sample').click();images.at(-1).pending.resolve();await settle();return images.at(-1);},
    export(){return nodes.get('download').onclick();},
    finishEncoding(){encodings.splice(0).forEach(finish=>finish());},
    paste(input){const event={type:'paste',clipboardData:{items:[{kind:'file',type:input.type,getAsFile:()=>input}]},defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};document.dispatchEvent(event);return event;}
  };
}

test('prepared source is reused across settings and rejected replacement, and cleared for a new image',async()=>{
  const x=setup({holdEncoding:true});await x.accept();
  const first=x.export();await settle();assert.equal(x.encodings.length,1);x.finishEncoding();await first;
  const bytes=x.pdfs[0].options.imageBytes;
  x.change('page-count',3);await x.export();assert.equal(x.encodings.length,0);
  assert.equal(x.pdfs[1].options.imageBytes,bytes);assert.equal(x.pdfs[1].options.plan.grid.columns,3);
  x.choose(file('too-big.png','image/png',PRINT_LIMITS.bytes+1));await settle();
  await x.export();assert.equal(x.pdfs[2].options.imageBytes,bytes);
  await x.accept(file('new.png'),bitmap(900,800));const next=x.export();await settle();
  assert.equal(x.encodings.length,1);x.finishEncoding();await next;
  assert.notEqual(x.pdfs[3].options.imageBytes,bytes);
});

test('print startup stays empty in every locale until explicit image selection',()=>{
  for(const lang of printLanguages){
    const x=setup({lang});
    assert.equal(x.images.length,0);assert.equal(x.draws.length,0);assert.equal(x.events.length,0);
    assert.equal(x.nodes.get('empty').hidden,false);assert.equal(x.nodes.get('loaded').hidden,true);
    assert.equal(x.nodes.get('download').hidden,true);assert.equal(x.nodes.get('download').disabled,true);
    assert.equal(x.nodes.get('replace').hidden,true);assert.equal(x.nodes.get('cancel').hidden,true);
    assert.equal(x.nodes.get('download').textContent,`↓ ${printMessage(lang,'download')}`);
  }
});

test('changing Letter on a loaded image replans and exports with the matching filename', async () => {
  const x=setup();
  await x.accept();
  x.change('paper-size','letter');
  assert.match(x.nodes.get('summary').textContent,/^US Letter/);
  await x.export();
  assert.deepEqual(x.pdfs[0].options.plan.paper,{widthMm:215.9,heightMm:279.4});
  assert.equal(x.downloads[0].name,'imagesplit-letter-poster.pdf');
  x.change('paper-size','a4');
  await x.export();
  assert.deepEqual(x.pdfs[1].options.plan.paper,{widthMm:210,heightMm:297});
  assert.equal(x.downloads[1].name,'imagesplit-a4-poster.pdf');
});

test('poster sizing labels and the automatic dimension follow the selected axis in every locale',async()=>{
  for(const lang of printLanguages){
    const x=setup({lang});
    for(const withImage of [false,true]){
      if(withImage)await x.accept();
      for(const sizeMode of ['pages','length']){
        x.change('size-mode',sizeMode);
        for(const axis of ['height','width']){
          x.change('axis',axis);
          const widthSelected=axis==='width';
          assert.equal(x.nodes.get('pages-field').hidden,sizeMode!=='pages');
          assert.equal(x.nodes.get('length-field').hidden,sizeMode!=='length');
          assert.equal(x.nodes.get('page-count-label').textContent,uxMessage(lang,widthSelected?'sheetsWide':'sheetsTall'));
          assert.equal(x.nodes.get('length-cm-label').textContent,uxMessage(lang,widthSelected?'centimetersWide':'centimetersTall'));
          assert.equal(x.nodes.get('auto-size').textContent,uxMessage(lang,widthSelected?'autoHeight':'autoWidth'));
        }
      }
    }
  }
});

test('an explicit sample decode opens a real planned overview and enables PDF export',async()=>{
  const x=setup({lang:'zh-CN'});
  x.nodes.get('sample').click();
  assert.equal(x.images.length,1);assert.equal(x.images[0].src,'/sample-lake.jpg');
  assert.equal(x.nodes.get('status').textContent,printMessage('zh-CN','reading'));
  assert.equal(x.events.length,0);assert.equal(x.nodes.get('download').disabled,true);
  x.images[0].pending.resolve();await settle();
  assert.equal(x.nodes.get('empty').hidden,true);assert.equal(x.nodes.get('loaded').hidden,false);
  assert.equal(x.nodes.get('overview').children.length,2);assert.equal(x.nodes.get('overview').hidden,false);
  assert.equal(x.nodes.get('download').hidden,false);assert.equal(x.nodes.get('download').disabled,false);
  assert.equal(x.nodes.get('status').textContent,printMessage('zh-CN','ready'));
  assert.equal(x.draws[0].image,x.images[0]);
  assert.equal(x.events[0].name,'task_start');assert.equal(x.events[0].sample,true);
  assert.equal(x.events[1].name,'result_ready');assert.equal(x.events[1].count,2);
});

test('download outcome follows total planned pages and clears for an invalid layout',async()=>{
  const x=setup();await x.accept(file(),bitmap(1000,3000));
  const expected=planPrint({imageWidth:1000,imageHeight:3000,orientation:'portrait',sizeMode:'pages',axis:'width',pageCount:2,lengthCm:40,marginMm:10,overlapMm:5});
  assert.ok(expected.totalPages>2,'single-axis choice is not the total sheet count');
  assert.equal(x.nodes.get('download').textContent,`↓ ${printOutcome(expected,'en').download}`);
  assert.equal(x.nodes.get('outcome').textContent,printOutcome(expected,'en').summary);
  x.change('page-count',0);
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.nodes.get('outcome').textContent,'');
});

test('pending replacement does not publish old results and failed decode restores current controls',async()=>{
  const x=setup();await x.accept();
  const readyBefore=x.events.filter(event=>event.name==='result_ready').length;
  const replacement=file('replacement.png');x.choose(replacement);
  x.change('page-count',3);x.change('axis','height');
  assert.equal(x.nodes.get('status').textContent,printMessage('en','reading'));
  assert.equal(x.nodes.get('outcome').textContent,'');assert.equal(x.nodes.get('grid').textContent,'');
  assert.equal(x.nodes.get('download').disabled,true);
  assert.equal(x.events.filter(event=>event.name==='result_ready').length,readyBefore);
  replacement.decoded.reject(new Error('decode failure'));await settle();
  const expected=planPrint({imageWidth:1500,imageHeight:1000,orientation:'portrait',sizeMode:'pages',axis:'height',pageCount:3,lengthCm:40,marginMm:10,overlapMm:5});
  assert.equal(x.nodes.get('outcome').textContent,printOutcome(expected,'en').summary);
  assert.equal(x.nodes.get('status').textContent,printMessage('en','loadFailed'));
  assert.equal(x.nodes.get('download').disabled,false);
  await x.export();assert.equal(x.pdfs.at(-1).options.plan.totalPages,expected.totalPages);
  assert.equal(x.pdfs.at(-1).options.plan.grid.rows,3);assert.equal(x.downloads.length,1);
});

test('settings changed during overlapping replacements survive latest decode failure',async()=>{
  const x=setup();await x.sample();
  const older=file('older.png');x.choose(older);x.change('page-count',3);
  const newer=file('newer.png');x.choose(newer);newer.decoded.reject(new Error('decode failure'));await settle();
  const expected=planPrint({imageWidth:1800,imageHeight:1200,orientation:'portrait',sizeMode:'pages',axis:'width',pageCount:3,lengthCm:40,marginMm:10,overlapMm:5});
  assert.equal(x.nodes.get('page-count').value,'3');
  assert.equal(x.nodes.get('outcome').textContent,printOutcome(expected,'en').summary);
  assert.equal(x.nodes.get('download').disabled,false);
  await x.export();assert.equal(x.pdfs.at(-1).options.plan.grid.columns,3);
  assert.equal(x.pdfs.at(-1).options.plan.totalPages,expected.totalPages);
  const stale=bitmap(800,600);older.decoded.resolve(stale);await settle();
  assert.equal(stale.closes,1);assert.equal(x.nodes.get('outcome').textContent,printOutcome(expected,'en').summary);
});

test('file selection, drop and paste accept the source through real controller listeners',async()=>{
  for(const entry of ['file','drop','paste']){
    const x=setup(),input=file(`${entry}.webp`,'image/webp'),source=bitmap(1200,900);
    if(entry==='file')x.choose(input);
    if(entry==='drop'){
      const event=x.nodes.get('drop').fire('drop',{dataTransfer:{files:[input]}});
      assert.equal(event.defaultPrevented,true);
    }
    if(entry==='paste')assert.equal(x.paste(input).defaultPrevented,true);
    input.decoded.resolve(source);await settle();
    assert.equal(x.nodes.get('download').disabled,false);
    assert.equal(x.draws.at(-1).image,source);assert.match(x.nodes.get('image-info').textContent,new RegExp(`${entry}\\.webp`));
    assert.equal(x.events.find(e=>e.name==='task_start').sample,false);
  }
});

test('rejected replacement retains the accepted preview, bitmap and PDF exportability',async()=>{
  for(const failure of ['mime','bytes','decode','dimensions']){
    const x=setup(),source=await x.accept(),before=x.nodes.get('overview').children[0];
    const info=x.nodes.get('image-info').textContent;
    const replacement=file('bad-secret-file.png',failure==='mime'?'application/pdf':'image/png',failure==='bytes'?PRINT_LIMITS.bytes+1:100);
    x.choose(replacement);assert.equal(x.nodes.get('download').disabled,true);
    if(failure==='decode')replacement.decoded.reject(new Error('provider-private-trace'));
    if(failure==='dimensions')replacement.decoded.resolve(bitmap(32768,1));
    await settle();
    assert.equal(source.closes,0);assert.equal(x.nodes.get('overview').children[0],before);
    assert.equal(x.nodes.get('image-info').textContent,info);assert.equal(x.nodes.get('download').disabled,false);
    assert.equal(x.nodes.get('status').classList.contains('error'),true);
    assert.equal(x.events.filter(e=>e.name==='task_start').length,1);
    await x.export();
    assert.equal(x.downloads.length,1);assert.equal(x.downloads[0].name,'imagesplit-a4-poster.pdf');
    assert.equal(x.downloads[0].blob.type,'application/pdf');
    assert.equal(x.pdfs[0].options.plan.imageWidth,1500);
    assert.equal(x.pdfs[0].options.mimeType,'image/png');
    const raster=x.draws.findLast(draw=>draw.args.length===2);
    assert.equal(raster.image,source);
    assert.equal(raster.canvas.width,1);assert.equal(raster.canvas.height,1);
  }
});

test('invalid settings clear rendered plan and prevent export, then valid controls recover',async()=>{
  const x=setup({lang:'ja'});await x.accept();
  for(const [id,value,key] of [['margin',41,'invalidSetting'],['page-count',0,'invalidSetting'],['page-count',20,'pageLimit']]){
    x.change(id,value);
    assert.equal(x.nodes.get('status').textContent,printMessage('ja',key));
    assert.equal(x.nodes.get('download').disabled,true);assert.equal(x.nodes.get('overview').children.length,0);
    assert.equal(x.nodes.get('summary').textContent,'');assert.equal(x.nodes.get('quality').textContent,'');
    await x.export();assert.equal(x.pdfs.length,0);
    x.change(id,id==='margin'?10:2);assert.equal(x.nodes.get('download').disabled,false);
  }
});

test('physical-size and orientation controls feed the actual plan and margin-safe notes',async()=>{
  const x=setup({lang:'zh-TW'});await x.accept();
  x.change('size-mode','length');x.change('length-cm',40);x.change('axis','height');x.change('orientation','landscape');
  x.change('margin',2);
  assert.equal(x.nodes.get('pages-field').hidden,true);assert.equal(x.nodes.get('length-field').hidden,false);
  assert.equal(x.nodes.get('marks-note').textContent,`${printMessage('zh-TW','marksHidden')} ${printMessage('zh-TW','labelsHidden')}`);
  await x.export();
  const plan=x.pdfs[0].options.plan;
  assert.equal(plan.poster.heightMm,400);assert.equal(plan.poster.widthMm,600);
  assert.equal(plan.paper.widthMm,297);assert.equal(plan.marginMm,2);
});

test('detail navigation uses current sheets and accepted replacement resets the overview',async()=>{
  const x=setup();await x.sample();
  x.nodes.get('overview').children[1].click();
  assert.equal(x.nodes.get('detail').hidden,false);assert.equal(x.nodes.get('overview').hidden,true);
  assert.equal(x.nodes.get('page-position').textContent,printMessage('en','pagePosition',{page:2,total:2}));
  assert.equal(x.nodes.get('next').disabled,true);
  x.nodes.get('prev').click();assert.equal(x.nodes.get('prev').disabled,true);
  const sample=x.images[0];await x.accept(file('new.png'),bitmap(900,1600));
  assert.equal(sample.closes,1);assert.equal(x.nodes.get('overview').hidden,false);assert.equal(x.nodes.get('detail').hidden,true);
  assert.equal(x.nodes.get('overview').children[0].attributes['aria-pressed'],'true');
});

for(const stage of ['encoding','pdf'])for(const action of ['settings','replacement','cancel']){
  test(`a ${action} action suppresses a stale print export held at ${stage}`,async()=>{
    const x=setup({holdEncoding:stage==='encoding',holdPdf:true});await x.accept();
    const pending=x.export();await settle();
    assert.equal(x.nodes.get('cancel').hidden,false);assert.equal(x.nodes.get('download').disabled,true);
    assert.equal(x.pdfs.length,stage==='pdf'?1:0);
    if(action==='settings')x.change('page-count',3);
    if(action==='replacement'){const input=file('replacement.png');x.choose(input);input.decoded.resolve(bitmap(1000,800));await settle();}
    if(action==='cancel')x.nodes.get('cancel').click();
    if(stage==='encoding')x.finishEncoding();else x.pdfs[0].pending.resolve(new Uint8Array([4,5]));
    await pending;await settle();
    assert.equal(x.downloads.length,0);assert.equal(x.nodes.get('cancel').hidden,true);
    assert.equal(x.nodes.get('download').disabled,false);assert.equal(x.events.filter(e=>e.name==='task_cancelled').length,1);
    if(stage==='encoding')assert.equal(x.pdfs.length,0);else assert.equal(x.pdfs[0].options.signal.aborted,true);
    if(action==='cancel')assert.equal(x.nodes.get('status').textContent,printMessage('en','cancelled'));
  });
}

test('a stale PDF completion cannot reset the busy state or download of a newer export',async()=>{
  const x=setup({holdPdf:true});await x.accept();
  const oldExport=x.export();await settle();x.change('page-count',3);
  const newExport=x.export();await settle();assert.equal(x.pdfs.length,2);
  x.pdfs[0].pending.resolve(new Uint8Array([1]));await oldExport;
  assert.equal(x.downloads.length,0);assert.equal(x.nodes.get('download').disabled,true);assert.equal(x.nodes.get('cancel').hidden,false);
  x.pdfs[1].pending.resolve(new Uint8Array([2]));await newExport;
  assert.equal(x.downloads.length,1);assert.equal(x.nodes.get('download').disabled,false);assert.equal(x.nodes.get('cancel').hidden,true);
});

test('a superseded PDF rejection cannot replace the current ready status with an error',async()=>{
  const x=setup({holdPdf:true});await x.accept();const pending=x.export();await settle();
  x.change('page-count',3);
  x.pdfs[0].pending.reject(new Error('obsolete-provider-error'));await pending;
  assert.equal(x.nodes.get('status').textContent,printMessage('en','ready'));
  assert.equal(x.nodes.get('status').classList.contains('error'),false);
  assert.equal(x.events.filter(event=>event.name==='task_failed').length,0);
  assert.equal(x.downloads.length,0);assert.equal(x.nodes.get('download').disabled,false);
});

test('a stale decode is released and cannot overwrite the later accepted source',async()=>{
  const x=setup(),old=file('old.png'),fresh=file('fresh.png'),stale=bitmap(600,400),accepted=bitmap(900,600);
  x.choose(old);await x.accept(fresh,accepted);old.decoded.resolve(stale);await settle();
  assert.equal(stale.closes,1);assert.equal(accepted.closes,0);
  assert.match(x.nodes.get('image-info').textContent,/fresh\.png/);
  assert.equal(x.events.filter(e=>e.name==='task_start').length,1);await x.export();
  assert.equal(x.pdfs[0].options.plan.imageWidth,900);
});

test('localized progress, cancellation, errors and fixed event envelopes disclose no source details',async()=>{
  for(const lang of printLanguages){
    const x=setup({lang,holdPdf:true});await x.accept(file('secret-customer-name.png'));
    const pending=x.export();await settle();
    x.pdfs[0].options.onProgress(1,2);
    assert.equal(x.nodes.get('status').textContent,printMessage(lang,'exporting',{done:1,total:2}));
    x.nodes.get('cancel').click();assert.equal(x.nodes.get('status').textContent,printMessage(lang,'cancelled'));
    x.pdfs[0].pending.resolve(new Uint8Array([1]));await pending;
    const failed=x.export();await settle();x.pdfs[1].pending.reject(new Error('private-provider-trace'));await failed;
    assert.equal(x.nodes.get('status').textContent,printMessage(lang,'exportFailed'));
    assert.equal(x.nodes.get('download').disabled,false);
    const broken=file('private-broken.png');x.choose(broken);broken.decoded.reject(new Error('private-decoder-trace'));await settle();
    assert.equal(x.nodes.get('status').textContent,printMessage(lang,'loadFailed'));
    assert.equal(x.nodes.get('download').disabled,false);
    const expectedKeys={task_start:['sample'],result_ready:['count'],export_requested:['format','count'],task_cancelled:[],task_failed:['reason']};
    for(const event of x.events){
      assert.equal(event.version,1);assert.equal(event.tool,'print');assert.equal(event.mode,'a4');assert.equal(event.taskId,1);
      assert.deepEqual(Object.keys(event).sort(),['version','name','taskId','tool','mode',...expectedKeys[event.name]].sort());
      if(event.format)assert.equal(event.format,'pdf');
      if(event.count)assert.ok(event.count>=1&&event.count<=100);
    }
    assert.doesNotMatch(JSON.stringify(x.events),/secret-customer|private-provider|1500|1000/);
  }
});

// Canvas and PDF stand-ins verify orchestration and resource/state handling.
// Real PDF bytes, rendering and browser pixel output are covered separately.
