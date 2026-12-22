import test from 'node:test';
import assert from 'node:assert/strict';
import {MergePointerDrag} from '../public/merge-pointer.mjs';

test('a fresh empty-cell click or touch tap is not swallowed after a mouse drag',()=>{
  const previous=globalThis.window,listeners=new Map();
  globalThis.window={addEventListener(type,callback){listeners.set(type,callback);}};
  try{
    const pointer=new MergePointerDrag({});
    pointer.blockClick=true;
    listeners.get('pointerdown')?.({isPrimary:true,pointerType:'mouse',target:{}});
    assert.equal(pointer.consumeClick({detail:1}),false,'new empty-cell click must work first try');
    pointer.blockClick=true;
    listeners.get('pointerdown')?.({isPrimary:true,pointerType:'touch',target:{}});
    assert.equal(pointer.consumeClick({detail:1}),false,'touch after mouse drag must remain usable');
    pointer.blockClick=true;
    assert.equal(pointer.consumeClick({detail:0}),false,'keyboard activation is independent of drag');
    assert.equal(pointer.consumeClick({detail:1}),true,'only the drag-generated click is suppressed');
    assert.equal(pointer.consumeClick({detail:1}),false);
  }finally{globalThis.window=previous;}
});
