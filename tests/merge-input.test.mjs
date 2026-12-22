import test from 'node:test';
import assert from 'node:assert/strict';
import {MergeInputSession} from '../public/merge-input.mjs';

const file=(name,width=10,height=10)=>({name,width,height});
function decoder(closed){return async input=>{
  if(input.bad)throw new Error('decode failed');
  return {width:input.width,height:input.height,close(){closed.push(input.name);}};
};}

test('failed second batch keeps original inputs and closes temporary decodes',async()=>{
  const closed=[],session=new MergeInputSession({decode:decoder(closed)});
  await session.accept([file('first')]);
  await assert.rejects(session.accept([file('temporary'),{name:'broken',bad:true}]),/decode failed/);
  assert.deepEqual(session.entries.map(x=>x.name),['first']);
  assert.deepEqual(closed,['temporary']);assert.equal(session.pending,false);
});

test('replacement closes only the replaced input after a successful commit',async()=>{
  const closed=[],session=new MergeInputSession({decode:decoder(closed)});
  await session.accept([file('a'),file('b')]);
  await session.accept([file('c')],{cell:0});
  assert.deepEqual(session.entries.map(x=>x.name),['c','b']);
  assert.deepEqual(closed,['a']);
});

test('a newer upload wins even when an earlier decoder resolves later',async()=>{
  const closed=[];let resolveOld;
  const session=new MergeInputSession({decode:async input=>{
    if(input.name==='slow')await new Promise(resolve=>{resolveOld=resolve;});
    return decoder(closed)(input);
  }});
  const old=session.accept([file('slow')]);
  await session.accept([file('new')]);resolveOld();
  assert.equal((await old).stale,true);
  assert.deepEqual(session.entries.map(x=>x.name),['new']);assert.deepEqual(closed,['slow']);
});

test('clear during a pending decode prevents images from returning',async()=>{
  const closed=[];let resolve;
  const session=new MergeInputSession({decode:async input=>{await new Promise(done=>{resolve=done;});return decoder(closed)(input);}});
  const adding=session.accept([file('slow')]);session.clear();resolve();
  assert.equal((await adding).stale,true);assert.deepEqual(session.entries,[]);
  assert.equal(session.pending,false);assert.deepEqual(closed,['slow']);
});

test('count, pixel and current-layout validation do not partially accept files',async()=>{
  const closed=[],session=new MergeInputSession({decode:decoder(closed)});
  await session.accept([file('original')]);
  await assert.rejects(session.accept(Array.from({length:100},(_,i)=>file(String(i)))),error=>error.code==='count');
  await assert.rejects(session.accept([file('huge',8000,5000)]),error=>error.code==='pixels');
  await assert.rejects(session.accept([file('custom')],{validate(){const e=new Error('capacity');e.code='layout';throw e;}}),error=>error.code==='layout');
  assert.deepEqual(session.entries.map(x=>x.name),['original']);
  assert.ok(closed.includes('huge')&&closed.includes('custom'));
});

test('holes can be filled while removed bitmaps are released and stitch compacts them',async()=>{
  const closed=[],session=new MergeInputSession({decode:decoder(closed)});
  await session.accept([file('a'),file('b'),file('c')]);
  session.remove(1);assert.equal(session.entries[1],null);
  await session.accept([file('d')]);assert.deepEqual(session.entries.map(x=>x.name),['a','d','c']);
  session.remove(1,{compact:true});assert.deepEqual(session.entries.map(x=>x.name),['a','c']);
  session.move(1,0);assert.deepEqual(session.entries.map(x=>x.name),['c','a']);
  session.clear();assert.deepEqual(closed.sort(),['a','b','c','d']);
});

test('stitch compacts sparse cell assignments before replacing an input',async()=>{
  const closed=[],session=new MergeInputSession({decode:decoder(closed)});
  await session.accept([file('a')]);
  await session.accept([file('b')],{cell:3});
  assert.equal(1 in session.entries,false);
  session.compact();
  assert.deepEqual(session.entries.map(entry=>entry.name),['a','b']);
  await session.accept([file('c')],{cell:1});
  assert.deepEqual(session.entries.map(entry=>entry.name),['a','c']);
  assert.deepEqual(closed,['b']);
});

test('fixed cells swap only source and target while stitch moves by insertion',async()=>{
  const closed=[],session=new MergeInputSession({decode:decoder(closed)});
  await session.accept([file('a'),file('b'),file('c'),file('d')]);
  session.remove(1);
  session.move(3,0);
  assert.deepEqual(session.entries.map(entry=>entry?.name??null),['d',null,'c','a']);
  session.compact();
  session.move(2,0,{compact:true});
  assert.deepEqual(session.entries.map(entry=>entry.name),['a','d','c']);
  assert.deepEqual(closed,['b']);
});

test('a fixed image can move into a trailing empty cell without shifting other slots',async()=>{
  const session=new MergeInputSession({decode:decoder([])});
  await session.accept([file('a'),file('b')]);
  session.move(0,5);
  assert.equal(session.entries.length,6);
  assert.equal(session.entries[0],undefined);
  assert.equal(session.entries[1].name,'b');
  assert.equal(session.entries[5].name,'a');
  session.move(5,100);assert.equal(session.entries[5].name,'a');
  session.move(5,7,{compact:true});assert.equal(session.entries[5].name,'a');
  session.move(2,1);assert.equal(session.entries[1].name,'b');
});
