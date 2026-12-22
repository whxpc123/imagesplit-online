import test from 'node:test';
import assert from 'node:assert/strict';
import {autoMergeCanvas,rescaleMergeCuts} from '../public/merge-auto-canvas.mjs';
import {planMerge,fitImage,LIMITS} from '../public/core.mjs';

const portrait=()=>({width:600,height:800});
const coverage=(images,options)=>{
  const plan=planMerge(options.width,options.height,options);
  return images.reduce((area,image,index)=>{
    if(!image)return area;
    const fit=fitImage(image.width,image.height,plan.cells[index],'contain');
    return area+fit.width*fit.height;
  },0)/(options.width*options.height);
};

test('portrait grid removes the reported half-cell padding without cropping',()=>{
  const images=Array.from({length:4},portrait);
  const options={width:1800,height:1200,rows:2,columns:2};
  assert.equal(coverage(images,options),.5);
  const result=autoMergeCanvas(images,options);
  assert.deepEqual(result,{width:900,height:1200,xCuts:[],yCuts:[]});
  assert.equal(coverage(images,{...options,...result}),1);
});

test('portrait custom cells scale all cut positions while preserving insertion order',()=>{
  const images=Array.from({length:4},portrait);
  const options={width:1800,height:1200,mode:'custom',xCuts:[900],yCuts:[600]};
  assert.deepEqual(autoMergeCanvas(images,options),{width:900,height:1200,xCuts:[450],yCuts:[600]});
  assert.deepEqual(rescaleMergeCuts([900,300,1200],1800,900),[450,150,600]);
});

test('sparse unequal custom cells remain sparse and source and cut arrays are untouched',()=>{
  const images=[];images[0]=Object.freeze(portrait());images[2]=Object.freeze(portrait());Object.freeze(images);
  const xCuts=Object.freeze([600]),yCuts=Object.freeze([600]);
  const options=Object.freeze({width:1800,height:1200,mode:'custom',xCuts,yCuts});
  const result=autoMergeCanvas(images,options);
  assert.deepEqual(result,{width:1350,height:1200,xCuts:[450],yCuts:[600]});
  assert.equal(1 in images,false);
  assert.deepEqual(xCuts,[600]);assert.deepEqual(yCuts,[600]);
  assert.ok(coverage(images,{...options,...result})>coverage(images,options));
});

test('mixed source aspects improve occupied area but do not promise no blank',()=>{
  const images=[portrait(),portrait(),{width:1000,height:500},portrait()];
  const options={width:1800,height:1200,rows:2,columns:2};
  const result=autoMergeCanvas(images,options);
  assert.ok(result);
  const next=coverage(images,{...options,...result});
  assert.ok(next>coverage(images,options));assert.ok(next<1);
});

test('fixed gap is included in the score and remains valid after adapting',()=>{
  const images=Array.from({length:4},portrait);
  const options={width:1800,height:1200,rows:2,columns:2,gap:20};
  const result=autoMergeCanvas(images,options);
  assert.ok(result);
  const plan=planMerge(result.width,result.height,{...options,...result});
  assert.equal(plan.cells[1].x-(plan.cells[0].x+plan.cells[0].width),20);
  assert.ok(coverage(images,{...options,...result})>coverage(images,options));
});

test('repeated automatic calls use the stable frame and stop at a current optimum',()=>{
  const images=Array.from({length:4},portrait);
  const options={width:1800,height:1200,rows:2,columns:2};
  const result=autoMergeCanvas(images,options);
  assert.equal(autoMergeCanvas(images,{...options,...result}),null);
  assert.equal(autoMergeCanvas([portrait(),portrait()],{width:1800,height:1200,rows:1,columns:2}),null);
  assert.equal(autoMergeCanvas([],{width:1800,height:1200}),null);
  assert.equal(autoMergeCanvas(new Array(6),{width:1800,height:1200}),null);
});

test('integer rescaling retains close guides instead of merging or dropping them',()=>{
  assert.deepEqual(rescaleMergeCuts([2,1,99],100,4),[2,1,3]);
  for(const args of [[[1,1],100,10],[[0],100,10],[[100],100,10],[[1,2],100,2],[[1.5],100,10]]){
    assert.throws(()=>rescaleMergeCuts(...args));
  }
});

test('large frames yield bounded integer outputs with valid cells',()=>{
  const images=Array.from({length:4},portrait);
  const options={width:1800,height:1200,rows:2,columns:2,frameWidth:32767,frameHeight:32767};
  const result=autoMergeCanvas(images,options);
  assert.ok(result);
  assert.ok(Number.isInteger(result.width)&&Number.isInteger(result.height));
  assert.ok(result.width<=LIMITS.edge&&result.height<=LIMITS.edge&&result.width*result.height<=LIMITS.pixels);
  assert.ok(coverage(images,{...options,...result})>coverage(images,options));
});

test('invalid layouts and occupied overflow fail instead of silently dropping images or cuts',()=>{
  const good={width:1800,height:1200,rows:2,columns:2};
  for(const options of [{...good,width:0},{...good,gap:101},{...good,rows:20,columns:20},{...good,mode:'nope'},{...good,mode:'custom',xCuts:[300,300]},{...good,frameWidth:32768}]){
    assert.throws(()=>autoMergeCanvas([portrait()],options));
  }
  assert.throws(()=>autoMergeCanvas([portrait(),portrait()],{...good,rows:1,columns:1}));
  assert.throws(()=>autoMergeCanvas([{width:0,height:100}],good));
  assert.throws(()=>autoMergeCanvas(null,good));
});
