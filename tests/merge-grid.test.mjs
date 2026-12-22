import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeGridFor} from '../public/merge-grid.mjs';
test('automatic grids fit the required slots without the old six-cell default',()=>{
  assert.deepEqual(mergeGridFor(2),{rows:1,columns:2});
  assert.deepEqual(mergeGridFor(3),{rows:2,columns:2});
  assert.deepEqual(mergeGridFor(7),{rows:3,columns:3});
  assert.deepEqual(mergeGridFor(100),{rows:10,columns:10});
});
test('adding 21 or 100 images to a one-column grid expands columns within row limits',()=>{
  assert.deepEqual(mergeGridFor(21,{edited:true,rows:1,columns:1}),{rows:11,columns:2});
  assert.deepEqual(mergeGridFor(100,{edited:true,rows:20,columns:1}),{rows:20,columns:5});
});
test('manual valid extra slots remain and invalid resource counts fail explicitly',()=>{
  assert.deepEqual(mergeGridFor(5,{edited:true,rows:3,columns:2}),{rows:3,columns:2});
  for(const count of [0,101,1.5])assert.throws(()=>mergeGridFor(count),error=>error.code==='count');
  assert.throws(()=>mergeGridFor(1,{edited:true,rows:20,columns:20}),error=>error.code==='layout');
});
