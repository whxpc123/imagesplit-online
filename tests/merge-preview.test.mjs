import test from 'node:test';
import assert from 'node:assert/strict';
import {MergePreviewState} from '../public/merge-preview.mjs';

test('selection follows the same image after insertion or swap and disappears after replacement',()=>{
  const [a,b,c]=[{}, {}, {}],state=new MergePreviewState();
  state.select([a,b,c],0);
  assert.equal(state.selectedIndex([b,c,a]),2);
  assert.equal(state.selectedIndex([c,b,a]),2);
  assert.equal(state.selectedIndex([c,b,{}]),-1);
  assert.equal(state.selectedIndex([null,null]),-1);
});
test('drag keeps the selected source identity and only commits once to an actual destination',()=>{
  const [a,b,c]=[{}, {}, {}],entries=[a,b,c],state=new MergePreviewState();
  assert.equal(state.beginDrag(entries,0,7),true);
  assert.equal(state.selectedIndex(entries),0);
  assert.deepEqual(state.takeDrop(entries,2,7,3),{from:0,to:2});
  assert.equal(state.takeDrop(entries,1,7,3),null);
  assert.equal(state.selectedIndex([b,c,a]),2);
});
test('fixed layouts accept a trailing empty cell while invalid cells and same-cell drops do nothing',()=>{
  const a={},entries=[a],state=new MergePreviewState();
  state.beginDrag(entries,0,1);
  assert.deepEqual(state.takeDrop(entries,5,1,6),{from:0,to:5});
  for(const target of [-1,0,6,1.5,NaN]){
    state.beginDrag(entries,0,1);
    assert.equal(state.takeDrop(entries,target,1,6),null);
  }
});
test('external, cancelled and stale drags cannot move a replaced or changed source',()=>{
  const a={},b={},state=new MergePreviewState();
  assert.equal(state.takeDrop([a,b],1,0,2),null);
  state.beginDrag([a,b],0,0);state.cancelDrag();
  assert.equal(state.takeDrop([a,b],1,0,2),null);
  state.beginDrag([a,b],0,0);
  assert.equal(state.takeDrop([a,b],1,1,2),null);
  state.beginDrag([a,b],0,0);
  assert.equal(state.takeDrop([{},b],1,0,2),null);
  assert.equal(state.beginDrag([null,b],0,0),false);
});
