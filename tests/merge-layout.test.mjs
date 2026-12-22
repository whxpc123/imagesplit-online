import test from 'node:test';
import assert from 'node:assert/strict';
import {planStitch} from '../public/merge-layout.mjs';

const image = (width, height) => ({width, height});
const fails = (images, options, code) => assert.throws(() => planStitch(images, options), error => error.code === code);

test('vertical native-width screenshots have only between-image gaps', () => {
  const inputs = [image(800,600),image(800,1200)];
  assert.deepEqual(planStitch(inputs), {width:800,height:1800,commonSize:800,scaledCount:0,cells:[
    {index:1,x:0,y:0,width:800,height:600}, {index:2,x:0,y:600,width:800,height:1200}
  ]});
  const spaced = planStitch(inputs,{gap:10});
  assert.equal(spaced.height,1810);
  assert.equal(spaced.cells[1].y,610);
});

test('horizontal images normalize height without upscaling', () => {
  const plan = planStitch([image(1440,900),image(1920,1080)],{mode:'horizontal'});
  assert.deepEqual(plan,{width:3040,height:900,commonSize:900,scaledCount:1,cells:[
    {index:1,x:0,y:0,width:1440,height:900},{index:2,x:1440,y:0,width:1600,height:900}
  ]});
});

test('mixed images round proportionally, preserve order and leave inputs untouched', () => {
  const inputs = Object.freeze([Object.freeze(image(7,5)),Object.freeze(image(3,2)),Object.freeze(image(6,1))]);
  const plan = planStitch(inputs,{gap:1});
  assert.deepEqual(plan.cells,[{index:1,x:0,y:0,width:3,height:2},{index:2,x:0,y:3,width:3,height:2},{index:3,x:0,y:6,width:3,height:1}]);
  assert.equal(plan.scaledCount,2);
  assert.equal(plan.height,7);
  assert.deepEqual(inputs,[image(7,5),image(3,2),image(6,1)]);
});

test('explicit common size shrinks all images and single-image gaps add no border', () => {
  const plan = planStitch([image(800,600),image(800,1200)],{commonSize:400});
  assert.equal(plan.width,400);
  assert.equal(plan.height,900);
  assert.equal(plan.scaledCount,2);
  assert.deepEqual(planStitch([image(2,1)],{commonSize:1,gap:100}).cells,[{index:1,x:0,y:0,width:1,height:1}]);
});

test('rejects invalid arrays, holes, dimensions and modes with stable codes', () => {
  for (const inputs of [null,{},[null],new Array(1),[image(0,2)],[image(2,1.5)],[image(Infinity,2)],[image(32768,1)]]) fails(inputs,{},'input');
  fails([image(1,1)],{mode:'grid'},'input');
  fails([],{},'count');
  fails(Array.from({length:101},()=>image(1,1)),{},'count');
});

test('gap and common size require bounded integers and explicit sizes never upscale', () => {
  for (const gap of [-1,101,0.5,NaN,'1',null]) fails([image(10,10)],{gap},'gap');
  for (const commonSize of [0,-1,0.5,NaN,Infinity,'2',null,32768]) fails([image(10,10)],{commonSize},'size');
  fails([image(10,5),image(8,6)],{commonSize:9},'upscale');
  fails([image(10,5),image(8,6)],{mode:'horizontal',commonSize:6},'upscale');
});

test('accepts exact count, input pixel and output edge boundaries', () => {
  assert.equal(planStitch(Array.from({length:100},()=>image(1,1))).height,100);
  assert.equal(planStitch([image(8000,5000)]).width,8000);
  assert.equal(planStitch([image(1,32767)]).height,32767);
  fails([image(8000,5001)],{},'pixels');
  fails([image(5000,4000),image(5000,4001)],{},'pixels');
  fails([image(1,20000),image(1,12768)],{},'output');
  fails([image(20000,1),image(12768,1)],{mode:'horizontal'},'output');
});

test('gaps can exceed output pixels or edge limits and smaller size recovers', () => {
  const inputs = [image(8000,2500),image(8000,2500)];
  fails(inputs,{gap:1},'output');
  assert.equal(planStitch(inputs,{gap:1,commonSize:4000}).height,2501);
  fails([image(1,32767),image(1,1)],{gap:100},'output');
});
