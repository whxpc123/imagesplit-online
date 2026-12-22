import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function setup(open=true) {
  const listeners=new Map();
  const document={
    activeElement:null,
    querySelector:()=>picker,
    addEventListener:(type,handler)=>listeners.set(type,handler)
  };
  const summary={focus(){document.activeElement=this;}}, option={};
  const picker={open, contains:node=>node===picker||node===summary||node===option, querySelector:()=>summary};
  const code=readFileSync('public/language-menu.mjs','utf8');
  vm.runInNewContext(code,{document});
  function fire(type,properties={}) {
    const event={target:option,prevented:false,preventDefault(){this.prevented=true;},...properties};
    listeners.get(type)?.(event);
    return event;
  }
  return {picker,summary,option,document,fire};
}

test('Escape closes an open language list and returns keyboard focus to its trigger',()=>{
  const x=setup();x.document.activeElement=x.option;
  const event=x.fire('keydown',{key:'Escape'});
  assert.equal(x.picker.open,false);
  assert.equal(x.document.activeElement,x.summary);
  assert.equal(event.prevented,true);
});

test('outside clicks close the list without cancelling the clicked control',()=>{
  const x=setup(),otherControl={};
  const event=x.fire('pointerdown',{target:otherControl});
  assert.equal(x.picker.open,false);
  assert.equal(event.prevented,false);
  assert.equal(x.document.activeElement,null);
});

test('interactions within the language list keep its real links usable',()=>{
  const x=setup();
  assert.equal(x.fire('pointerdown').prevented,false);
  x.fire('focusin');
  x.fire('keydown',{key:'Enter'});
  assert.equal(x.picker.open,true);
});

test('keyboard focus leaving the language list closes it without taking focus back',()=>{
  const x=setup(),otherControl={};x.document.activeElement=otherControl;
  x.fire('focusin',{target:otherControl});
  assert.equal(x.picker.open,false);
  assert.equal(x.document.activeElement,otherControl);
});

test('a closed list does not intercept Escape used elsewhere on the page',()=>{
  const x=setup(false),otherControl={};x.document.activeElement=otherControl;
  const event=x.fire('keydown',{key:'Escape',target:otherControl});
  assert.equal(x.picker.open,false);
  assert.equal(x.document.activeElement,otherControl);
  assert.equal(event.prevented,false);
});
