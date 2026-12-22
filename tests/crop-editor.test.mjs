import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CropEditor} from '../public/crop-editor.mjs';

// A small DOM/event fixture exercises the real editor state machine. No image,
// rendering library or browser-only geometry is replaced by a test algorithm.
class Surface {
  constructor(tagName='div',ownerDocument=null){
    this.tagName=tagName.toUpperCase();this.ownerDocument=ownerDocument;
    this.children=[];this.parentNode=null;this.attributes=new Map();this.listeners=new Map();
    this.style={};this.dataset={};this.hidden=false;this.captures=new Set();
    this.classList={add:()=>{},remove:()=>{},toggle:()=>{}};
  }
  append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(child=>child!==this);this.parentNode=null;}
  setAttribute(key,value){this.attributes.set(key,String(value));if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(value);}
  getAttribute(key){return this.attributes.get(key)??null;}
  removeAttribute(key){this.attributes.delete(key);}
  contains(node){return node===this||this.children.some(child=>child.contains(node));}
  addEventListener(type,callback,options){const list=this.listeners.get(type)??[];list.push({callback,options});this.listeners.set(type,list);}
  removeEventListener(type,callback){this.listeners.set(type,(this.listeners.get(type)??[]).filter(item=>item.callback!==callback));}
  setPointerCapture(id){this.captures.add(id);}
  releasePointerCapture(id){this.captures.delete(id);this.dispatch('lostpointercapture',{pointerId:id});}
  hasPointerCapture(id){return this.captures.has(id);}
  focus(){this.ownerDocument.activeElement=this;}
  dispatch(type,properties={}){
    const event={type,target:this,currentTarget:this,pointerId:1,pointerType:'mouse',button:0,isPrimary:true,clientX:0,clientY:0,
      defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...properties};
    for(let node=this;node;node=node.parentNode){event.currentTarget=node;for(const item of node.listeners.get(type)??[])item.callback(event);if(event.stopped)break;}
    return event;
  }
}

function createEditor(rect={x:100,y:80,width:400,height:320}){
  const frames=new Map();let nextFrame=1;
  const view=new Surface();
  view.requestAnimationFrame=callback=>{const id=nextFrame++;frames.set(id,callback);return id;};
  view.cancelAnimationFrame=id=>frames.delete(id);
  const document={defaultView:view,activeElement:null,createElement(tag){return new Surface(tag,this);}};
  const overlay=new Surface('div',document);overlay.id='crop-overlay';
  let bounds={left:100,top:50,width:500,height:400};overlay.getBoundingClientRect=()=>({...bounds});
  const changes=[],dragChanges=[],events=[];
  const editor=new CropEditor({overlay,size:()=>({width:1000,height:800}),
    change:value=>{changes.push(value);events.push(['change',value]);},
    dragChange:value=>{dragChanges.push(value);events.push(['drag',value]);},
    message:(key,values={})=>`${key}${values.handle?` ${values.handle}`:''}`});
  editor.set(rect);editor.show(true);
  const all=()=>{const nodes=[];const visit=node=>{nodes.push(node);node.children.forEach(visit);};visit(overlay);return nodes;};
  const frame=all().find(node=>node.className==='crop-frame');
  const handle=name=>all().find(node=>node.dataset.cropHandle===name);
  const paint=()=>{const callbacks=[...frames.values()];frames.clear();callbacks.forEach(callback=>callback());};
  return {editor,overlay,view,document,frame,handle,changes,dragChanges,events,frames,paint,all,setBounds:value=>{bounds=value;}};
}

test('crop selection overlays only its boundary and controls, without partition-like lines inside',()=>{
  const h=createEditor();h.paint();
  assert.equal(h.frame.children.filter(node=>node.tagName==='SPAN').length,0);
  assert.equal(h.frame.children.filter(node=>node.tagName==='BUTTON').length,9);
  assert.equal(h.overlay.children.filter(node=>node.className.startsWith('crop-mask ')).length,4);
  h.editor.destroy();
});

test('programmatic sync preserves crop nodes, focus and localized controls without emitting changes',()=>{
  const h=createEditor(),nodes=h.all();h.handle('move').focus();
  h.editor.set({x:200,y:100,width:300,height:300},'1:1');h.paint();
  assert.deepEqual(h.all(),nodes);
  assert.equal(h.document.activeElement,h.handle('move'));
  assert.deepEqual(h.changes,[]);
  assert.equal(h.frame.getAttribute('aria-label'),'selection');
  assert.equal(h.handle('nw').getAttribute('aria-label'),'resize handleNw');
  assert.equal(h.handle('move').getAttribute('aria-label'),'move');
  assert.equal(h.handle('n').hidden,true);
  assert.equal(h.handle('nw').hidden,false);
  assert.equal(h.frame.style.left,'20%');assert.equal(h.frame.style.top,'12.5%');
  h.editor.set({x:200,y:100,width:300,height:300},'free');h.paint();
  assert.equal(h.handle('n').hidden,false);
  h.editor.destroy();
});

test('mouse frame movement uses current image bounds and batches paint while reporting draft immediately',()=>{
  const h=createEditor();h.paint();
  h.frame.dispatch('pointerdown',{clientX:200,clientY:150});
  assert.equal(h.frame.hasPointerCapture(1),true);
  h.frame.dispatch('pointermove',{clientX:225,clientY:175});
  assert.deepEqual(h.changes.at(-1),{x:150,y:130,width:400,height:320});
  h.setBounds({left:80,top:40,width:250,height:200});
  h.frame.dispatch('pointermove',{clientX:180,clientY:140});
  assert.deepEqual(h.changes.at(-1),{x:300,y:280,width:400,height:320});
  assert.equal(h.frames.size,1,'a drag queues at most one paint');
  h.paint();assert.equal(h.frame.style.left,'30%');assert.equal(h.frame.style.top,'35%');
  h.frame.dispatch('pointerup',{clientX:180,clientY:140});
  assert.deepEqual(h.dragChanges,[true,false]);
  assert.equal(h.frame.hasPointerCapture(1),false);
  h.editor.destroy();
});

test('touch frame and edge gestures remain scrollable; only explicit center and corner buttons capture touch',()=>{
  const h=createEditor();
  const frameDown=h.frame.dispatch('pointerdown',{pointerType:'touch',clientX:200,clientY:150});
  assert.equal(frameDown.defaultPrevented,false);assert.deepEqual(h.dragChanges,[]);
  const edgeDown=h.handle('n').dispatch('pointerdown',{pointerType:'touch',clientX:250,clientY:90});
  assert.equal(edgeDown.defaultPrevented,false);assert.deepEqual(h.dragChanges,[]);
  const center=h.handle('move');
  const centerDown=center.dispatch('pointerdown',{pointerType:'touch',clientX:250,clientY:180});
  assert.equal(centerDown.defaultPrevented,true);assert.equal(center.hasPointerCapture(1),true);
  center.dispatch('pointermove',{pointerType:'touch',clientX:260,clientY:190});
  assert.deepEqual(h.changes.at(-1),{x:120,y:100,width:400,height:320});
  center.dispatch('pointerup',{pointerType:'touch',clientX:260,clientY:190});
  h.handle('se').dispatch('pointerdown',{pointerType:'touch',clientX:360,clientY:260});
  h.handle('se').dispatch('pointermove',{pointerType:'touch',clientX:370,clientY:270});
  assert.deepEqual(h.changes.at(-1),{x:120,y:100,width:420,height:340});
  h.editor.destroy();
});

for(const cancellation of ['pointercancel','lostpointercapture','Escape','cancelDrag','hide']){
  test(`${cancellation} restores the gesture start before reporting drag completion`,()=>{
    const h=createEditor(),start={x:100,y:80,width:400,height:320},node=h.handle('move');
    node.dispatch('pointerdown',{clientX:250,clientY:180});
    node.dispatch('pointermove',{clientX:275,clientY:205});
    assert.notDeepEqual(h.changes.at(-1),start);
    if(cancellation==='Escape')h.view.dispatch('keydown',{key:'Escape'});
    else if(cancellation==='cancelDrag')h.editor.cancelDrag();
    else if(cancellation==='hide')h.editor.show(false);
    else node.dispatch(cancellation);
    assert.deepEqual(h.changes.at(-1),start);
    assert.deepEqual(h.events.slice(-2),[['change',start],['drag',false]]);
    assert.equal(node.hasPointerCapture(1),false);
    node.dispatch('pointermove',{clientX:290,clientY:220});
    assert.deepEqual(h.changes.at(-1),start);
    h.editor.destroy();
  });
}

test('pointer up includes the final position and ignores other pointer IDs',()=>{
  const h=createEditor(),node=h.handle('move');
  node.dispatch('pointerdown',{clientX:250,clientY:180});
  node.dispatch('pointermove',{pointerId:2,clientX:300,clientY:220});
  node.dispatch('pointerup',{pointerId:2,clientX:300,clientY:220});
  assert.deepEqual(h.changes,[]);assert.deepEqual(h.dragChanges,[true]);
  node.dispatch('pointerup',{clientX:270,clientY:195});
  assert.deepEqual(h.changes.at(-1),{x:140,y:110,width:400,height:320});
  assert.deepEqual(h.dragChanges,[true,false]);
  node.dispatch('lostpointercapture');
  assert.deepEqual(h.changes.at(-1),{x:140,y:110,width:400,height:320});
  h.editor.destroy();
});

test('arrow keys move by original-image pixels, Shift uses ten and page keys remain native',()=>{
  const h=createEditor(),node=h.handle('nw');
  const arrow=node.dispatch('keydown',{key:'ArrowRight'});assert.equal(arrow.defaultPrevented,true);
  node.dispatch('keydown',{key:'ArrowDown',shiftKey:true});
  assert.deepEqual(h.changes.at(-1),{x:101,y:90,width:400,height:320});
  const before=h.changes.length;
  const page=node.dispatch('keydown',{key:'PageDown'});assert.equal(page.defaultPrevented,false);
  node.dispatch('keydown',{key:'ArrowLeft',ctrlKey:true});
  assert.equal(h.changes.length,before);
  h.editor.destroy();
});

test('fixed-ratio corner resize goes through geometry, while hidden edge handles cannot begin gestures',()=>{
  const h=createEditor({x:100,y:80,width:320,height:320});h.editor.set({x:100,y:80,width:320,height:320},'1:1');
  h.handle('e').dispatch('pointerdown',{clientX:310,clientY:170});assert.deepEqual(h.dragChanges,[]);
  h.handle('se').dispatch('pointerdown',{clientX:310,clientY:250});
  h.handle('se').dispatch('pointermove',{clientX:340,clientY:280});
  const rect=h.changes.at(-1);assert.equal(rect.width,rect.height);assert.equal(rect.x,100);assert.equal(rect.y,80);
  h.editor.destroy();
});

test('set replaces an active gesture without a draft callback or stale capture',()=>{
  const h=createEditor(),node=h.handle('move');
  node.dispatch('pointerdown',{clientX:250,clientY:180});
  node.dispatch('pointermove',{clientX:275,clientY:205});
  const count=h.changes.length;
  h.editor.set({x:20,y:30,width:200,height:180});
  assert.equal(h.changes.length,count);assert.deepEqual(h.dragChanges,[true,false]);
  assert.equal(node.hasPointerCapture(1),false);h.paint();
  assert.equal(h.frame.style.left,'2%');assert.equal(h.frame.style.top,'3.75%');
  h.editor.destroy();
});

test('editor never intercepts wheel or global touch and destroy clears listeners, capture and queued paint',()=>{
  const h=createEditor(),node=h.handle('move');
  for(const surface of [h.overlay,h.view,...h.all()]){
    assert.equal(surface.listeners.has('wheel'),false);
    assert.equal(surface.listeners.has('touchmove'),false);
  }
  node.dispatch('pointerdown',{clientX:250,clientY:180});
  node.dispatch('pointermove',{clientX:275,clientY:205});
  h.editor.destroy();
  assert.equal(h.frames.size,0);assert.equal(node.hasPointerCapture(1),false);
  assert.equal(h.overlay.children.length,0);
  assert.equal([...h.overlay.listeners.values()].flat().length,0);
  assert.equal([...h.view.listeners.values()].flat().length,0);
  const count=h.changes.length;node.dispatch('pointermove',{clientX:300,clientY:230});
  assert.equal(h.changes.length,count);
});

test('crop CSS scopes 44px touch handles and preserves native vertical panning on the frame',async()=>{
  const css=await readFile(new URL('../public/crop.css',import.meta.url),'utf8');
  assert.match(css,/#crop-overlay[^{}]*\{[^}]*touch-action:\s*pan-y/);
  assert.match(css,/#crop-overlay\s+\.crop-frame[^{}]*\{[^}]*touch-action:\s*pan-y/);
  assert.match(css,/#crop-overlay\s+\.crop-handle[^{}]*\{[^}]*width:\s*44px[^}]*height:\s*44px/);
  assert.match(css,/#crop-overlay[^{}]*\.crop-touch-handle[^{}]*\{[^}]*touch-action:\s*none/);
  assert.match(css,/#crop-overlay[^{}]*\.crop-handle:active[^{}]*\{[^}]*transform:\s*translate\(-50%,\s*-50%\)/);
});
