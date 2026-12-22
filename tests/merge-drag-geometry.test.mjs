import test from 'node:test';
import assert from 'node:assert/strict';
import {pointerDropTarget,edgeScroll} from '../public/merge-drag-geometry.mjs';

const rect=(index,left,top,right,bottom)=>({index,left,top,right,bottom});

test('scaled viewport rectangles hit image zero and sparse grid positions directly',()=>{
  const cells=[rect(0,42.5,155.25,167.5,249),rect(5,179.5,261,304.5,354.75)];
  assert.equal(pointerDropTarget(cells,{x:42.5,y:155.25}),0);
  assert.equal(pointerDropTarget(cells,{x:105,y:210}),0);
  assert.equal(pointerDropTarget(cells,{x:242,y:300}),5);
  assert.equal(pointerDropTarget(cells,{x:304.5,y:354.75}),5);
});

test('gaps choose the closest cell but a real contained hit always wins',()=>{
  const cells=[rect(7,0,0,100,80),rect(2,112,0,212,80)];
  assert.equal(pointerDropTarget(cells,{x:104,y:40}),7);
  assert.equal(pointerDropTarget(cells,{x:109,y:40}),2);
  assert.equal(pointerDropTarget(cells,{x:112,y:40}),2);
  // The small contained target must win over a preceding rectangle within margin.
  assert.equal(pointerDropTarget([rect(1,0,0,100,100),rect(9,105,40,110,60)],{x:107,y:50}),9);
});

test('corner tolerance uses true distance and far outside points cancel a drop',()=>{
  const cells=[rect(3,100,100,200,200)];
  assert.equal(pointerDropTarget(cells,{x:88,y:88}),3);
  assert.equal(pointerDropTarget(cells,{x:86,y:86}),null);
  assert.equal(pointerDropTarget(cells,{x:80,y:150}),null);
  assert.equal(pointerDropTarget(cells,{x:100,y:82}),3);
  assert.equal(pointerDropTarget(cells,{x:100,y:81.9}),null);
  assert.equal(pointerDropTarget(cells,{x:98,y:150},{margin:0}),null);
});

test('invalid points and collapsed or malformed cells never become drag targets',()=>{
  const cells=[rect(0,0,0,0,100),rect(1,0,0,100,0),rect(2,100,0,50,100),rect(3,NaN,0,100,100),rect(-1,0,0,100,100),rect(1.5,0,0,100,100)];
  assert.equal(pointerDropTarget(cells,{x:20,y:20}),null);
  for(const point of [null,{}, {x:NaN,y:1},{x:1,y:Infinity},{x:'1',y:1}])assert.equal(pointerDropTarget([rect(0,0,0,100,100)],point),null);
  assert.equal(pointerDropTarget([],{x:0,y:0}),null);
});

test('edge scrolling is bounded, symmetric and idle through the viewport center',()=>{
  assert.equal(edgeScroll(0,800),-18);
  assert.equal(edgeScroll(32,800),-9);
  assert.equal(edgeScroll(64,800),0);
  assert.equal(edgeScroll(400,800),0);
  assert.equal(edgeScroll(736,800),0);
  assert.equal(edgeScroll(768,800),9);
  assert.equal(edgeScroll(800,800),18);
  assert.equal(edgeScroll(-100,800),-18);
  assert.equal(edgeScroll(900,800),18);
  let previous=-18;
  for(let y=-20;y<=820;y++){
    const step=edgeScroll(y,800);
    assert.ok(step>=previous&&step>=-18&&step<=18);
    previous=step;
  }
});

test('short viewports have no overlapping edge bands and invalid scroll inputs stay idle',()=>{
  assert.equal(edgeScroll(50,100),0);
  assert.ok(edgeScroll(49,100)<0);
  assert.ok(edgeScroll(51,100)>0);
  assert.equal(edgeScroll(0,100,{edge:200,maxStep:12}),-12);
  assert.equal(edgeScroll(100,100,{edge:200,maxStep:12}),12);
  for(const [y,height] of [[NaN,800],[Infinity,800],[0,0],[0,-1],[0,NaN]])assert.equal(edgeScroll(y,height),0);
  assert.equal(edgeScroll(0,800,{edge:0}),0);
  assert.equal(edgeScroll(0,800,{maxStep:-1}),0);
  assert.equal(edgeScroll(0,800,{maxStep:0}),0);
});
