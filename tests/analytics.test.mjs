import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync('public/analytics.js','utf8');
test('crop mode attribution accepts the mode without leaking crop coordinates',()=>{
  const x=setup();x.emit({name:'task_start',mode:'crop',x:100,y:50,width:800,height:600});
  x.emit({name:'export_requested',mode:'crop',format:'png',count:1,filename:'private.png',coordinates:[100,50]});
  assert.equal(x.events().at(-1)[2].split_mode,'crop');
  assert.ok(!/private|coordinates|"width"|"height"/.test(JSON.stringify(x.events())));
});
function setup(url='https://www.imagesplit.online/',stored=null,referrer='https://example.org/private?email=secret@example.org'){
  const nodes=new Map(), listeners={},winListeners={},scripts=[],storage=new Map();
  if(stored)storage.set('imagesplit.analytics.v1',JSON.stringify({value:stored,at:Date.now()}));
  const node=()=>({hidden:false,attributes:{},append(...children){for(const n of children){if(n.id)nodes.set(n.id,n);}},after(n){nodes.set(n.id,n);},setAttribute(name,value){this.attributes[name]=value;},scrollIntoView(){},focus(){}});
  const header=node(),footer=node();let cookies='';
  const document={documentElement:{lang:'en'},readyState:'complete',title:'Image splitter',referrer,head:{append:n=>scripts.push(n)},
    querySelector:s=>s==='footer'?footer:header,getElementById:id=>nodes.get(id),createElement:node,addEventListener:(n,fn)=>listeners[n]=fn,
    get cookie(){return cookies;},set cookie(v){cookies=v;}};
  const window={addEventListener:(n,fn)=>winListeners[n]=fn};
  vm.runInNewContext(code,{document,window,location:new URL(url),URL,URLSearchParams,Date,Map,Set,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  const events=()=>Array.from(window.dataLayer||[],x=>Array.from(x)).filter(x=>x[0]==='event');
  return {nodes,scripts,window,events,document,storage,
    consent(value){storage.set('imagesplit.analytics.v1',JSON.stringify({value,at:Date.now()}));winListeners.storage?.({key:'imagesplit.analytics.v1'});},
    emit(d){listeners['imagesplit:task']?.({detail:{version:1,tool:'split',taskId:1,mode:'grid',...d}});}};
}
test('automatic analytics stays quiet; a saved refusal blocks scripts and events',()=>{
  const automatic=setup();assert.equal(automatic.nodes.get('analytics-choice').hidden,true);
  assert.equal(automatic.scripts.length,1);assert.deepEqual(automatic.events().map(x=>x[1]),['page_view']);
  assert.equal(automatic.events()[0][2].measurement_version,2);
  const x=setup(undefined,'denied');assert.equal(x.nodes.get('analytics-choice').hidden,true);
  x.emit({name:'task_start'});assert.equal(x.scripts.length,0);assert.equal(x.events().length,0);
  x.nodes.get('analytics-settings').onclick();assert.equal(x.nodes.get('analytics-choice').hidden,false);
  assert.equal(x.scripts.length,0);assert.equal(x.events().length,0);
  x.consent('denied');x.emit({name:'result_ready'});assert.equal(x.events().length,0);
  assert.equal(x.nodes.get('analytics-choice').hidden,true);
  x.consent('unknown');assert.equal(x.scripts.length,1);
  assert.deepEqual(x.events().map(x=>x[1]),['page_view']);
  x.emit({name:'result_ready'});assert.equal(x.events().length,1);
  assert.equal(x.nodes.get('analytics-choice').hidden,true);
});
test('production host only; localhost, previews, HTTP and 404 do not initialize',()=>{
  for(const u of ['http://127.0.0.1:8805/','https://preview.imagesplit-online.pages.dev/','http://www.imagesplit.online/','https://www.imagesplit.online/missing']){
    const x=setup(u,'granted');assert.equal(x.scripts.length,0);assert.equal(x.nodes.size,0);
  }
});
test('grant loads one correct script, canonical URL and origin-only referrer',()=>{
  const x=setup('https://www.imagesplit.online/?secret=private#private','denied');x.consent('granted');x.consent('granted');
  assert.equal(x.scripts.length,1);assert.match(x.scripts[0].src,/G-0SJD1EQ9MQ$/);assert.equal(x.events().length,1);
  const config=Array.from(x.window.dataLayer,x=>Array.from(x)).find(x=>x[0]==='config')[2];
  assert.equal(config.page_location,'https://www.imagesplit.online/');assert.equal(config.page_referrer,'https://example.org/');assert.equal(config.allow_google_signals,false);
});
test('no replay or orphan results for task started while analytics was off',()=>{
  const x=setup(undefined,'denied');x.emit({name:'task_start'});x.consent('granted');x.emit({name:'result_ready'});assert.deepEqual(x.events().map(x=>x[1]),['page_view']);
});
test('task whitelist, deduplication, sample attribution and bounded numbers',()=>{
  const x=setup();x.consent('granted');
  x.emit({name:'task_start',sample:true,filename:'secret.png',coordinates:[500]});x.emit({name:'task_start'});
  x.emit({name:'result_ready',format:'png',count:6});x.emit({name:'result_ready'});
  x.emit({name:'export_requested',format:'evil private value',count:900});
  assert.deepEqual(x.events().map(x=>x[1]),['page_view','task_start','result_ready','export_requested']);
  const data=JSON.stringify(x.events());assert.ok(!/secret|coordinates|taskId|900|evil/.test(data));
  assert.equal(x.events()[2][2].input_kind,'sample');assert.equal(x.events()[2][2].piece_count,6);
});
test('withdrawal stops future events and granting again never replays them',()=>{
  const x=setup();x.consent('granted');x.emit({name:'task_start'});x.consent('denied');
  assert.equal(x.window['ga-disable-G-0SJD1EQ9MQ'],true);const before=x.events().length;
  x.emit({name:'export_requested'});assert.equal(x.events().length,before);
  x.consent('granted');x.emit({name:'result_ready'});assert.equal(x.events().length,before+1);assert.equal(x.scripts.length,1);
});
test('stored refusal stays silent and valid stored consent enables on next page',()=>{
  const denied=setup(undefined,'denied'),granted=setup(undefined,'granted');
  assert.equal(denied.scripts.length,0);assert.equal(granted.scripts.length,1);
  assert.equal(denied.nodes.get('analytics-choice').hidden,true);assert.equal(granted.nodes.get('analytics-choice').hidden,true);
});

test('GeFeiSites PVUV uses cookieless tracking and honours analytics choices on each new page',()=>{
  const url = 'https://www.imagesplit.online/zh/merger/';
  const visit = setup(url, null, 'https://example.org/');
  assert.equal(visit.scripts.length, 2);
  assert.deepEqual(visit.events().map(event=>event[1]), ['page_view']);
  const pvuv = visit.scripts.find(script=>script.src==='https://www.pvuv.ai/f.js');
  assert.equal(pvuv.attributes['data-site'], 'Ecpg7DVL');
  assert.equal(pvuv.attributes['data-api'], 'https://in.pvuv.ai');
  assert.equal(pvuv.attributes['data-cookieless'], 'always');
  assert.equal(pvuv.attributes['data-sensors'], 'off');
  assert.equal(pvuv.attributes['data-downloads'], 'off');
  assert.equal(pvuv.attributes['data-spa'], 'false');
  visit.consent('denied');
  visit.consent('granted');
  assert.equal(visit.scripts.length, 2);
  assert.equal(setup(url, 'denied', '').scripts.length, 0);
  assert.equal(setup(`${url}?query=private`, null, '').scripts.length, 1);
  assert.equal(setup(`${url}#private`, null, '').scripts.length, 1);
  assert.equal(setup(url, null, 'https://example.org/#private').scripts.length, 1);
  assert.equal(setup('https://preview.imagesplit-online.pages.dev/', 'granted', '').scripts.length, 0);
});

test('shape attribution allows only fixed presets in shape mode',()=>{
  const x=setup();x.emit({name:'task_start',mode:'shapes',shape_preset:'triangle'});
  for(const preset of ['triangle','jigsaw','circle','heart','star','hexagon']){
    x.emit({name:'export_requested',mode:'shapes',shape_preset:preset,count:12,format:'png'});
    assert.equal(x.events().at(-1)[2].shape_preset,preset);assert.equal(x.events().at(-1)[2].split_mode,'shapes');
  }
  for(const d of [{mode:'grid',shape_preset:'heart'},{mode:'shapes',shape_preset:'private/path.svg'}]){
    x.emit({name:'export_requested',...d,path:'M0 0L2 2',filename:'secret.png'});
    assert.equal(x.events().at(-1)[2].shape_preset,undefined);
  }
  assert.ok(!JSON.stringify(x.events()).includes('private/path'));
});

test('merger task attribution uses only its layout whitelist and never sends filenames',()=>{
  const x=setup('https://www.imagesplit.online/merger/');
  x.emit({name:'task_start',tool:'merge',merge_layout:'vertical',filename:'private-image.png'});
  for(const layout of ['vertical','horizontal','grid','custom']){
    x.emit({name:'export_requested',tool:'merge',merge_layout:layout,format:'png',count:1});
    assert.equal(x.events().at(-1)[2].merge_layout,layout);
    assert.equal(x.events().at(-1)[2].split_mode,undefined);
  }
  x.emit({name:'export_requested',tool:'merge',merge_layout:'private/path'});
  assert.equal(x.events().at(-1)[2].merge_layout,undefined);
  x.emit({name:'export_requested',tool:'split',merge_layout:'vertical'});
  assert.equal(x.events().at(-1)[2].merge_layout,undefined);
  assert.ok(!JSON.stringify(x.events()).includes('private-image'));
});

test('localized merger routes share production-only analytics and respect a saved refusal',()=>{
  for(const prefix of ['', '/zh','/ja','/ko','/zh-tw','/es','/fr','/de','/pt','/ru','/th']){
    const url=`https://www.imagesplit.online${prefix}/merger/`;
    assert.equal(setup(url).scripts.length,1);
    const denied=setup(url,'denied');denied.emit({name:'task_start',tool:'merge',merge_layout:'vertical'});
    assert.equal(denied.scripts.length,0);assert.equal(denied.events().length,0);
  }
});

test('print routes and A4 PDF events accept only bounded page counts',()=>{
  for(const prefix of ['', '/zh','/ja','/ko','/zh-tw','/es','/fr','/de','/pt','/ru','/th']){
    const x=setup(`https://www.imagesplit.online${prefix}/split-image-for-printing/`);
    assert.equal(x.scripts.length,1);
    x.emit({name:'task_start',tool:'print',mode:'a4',sample:true});
    x.emit({name:'export_requested',tool:'print',mode:'a4',format:'pdf',count:100,filename:'private.png',width:200});
    const event=x.events().at(-1)[2];
    assert.equal(event.tool,'print');assert.equal(event.split_mode,'a4');assert.equal(event.output_format,'pdf');assert.equal(event.piece_count,100);
    for(const count of [0,101,400,1.5]){x.emit({name:'export_requested',tool:'print',mode:'a4',format:'pdf',count});assert.equal(x.events().at(-1)[2].piece_count,undefined);}
    assert.ok(!JSON.stringify(x.events()).includes('private.png'));
  }
  const off=setup('https://www.imagesplit.online/zh/split-image-for-printing/','denied');
  off.emit({name:'task_start',tool:'print',mode:'a4'});assert.equal(off.scripts.length,0);assert.equal(off.events().length,0);
  const local=setup('http://localhost:8805/split-image-for-printing/');assert.equal(local.scripts.length,0);
});
