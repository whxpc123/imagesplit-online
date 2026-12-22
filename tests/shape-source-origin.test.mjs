import test from 'node:test';
import assert from 'node:assert/strict';
import {paintShapeTile,paintShapePreview} from '../public/shape-renderer.mjs';

test('shape tile samples original bitmap with crop origin while retaining local mask coordinates',()=>{
  const before=globalThis.Path2D;globalThis.Path2D=class{constructor(path){this.path=path;}addPath(){}};
  try{
    const calls=[],source={width:1200,height:900};
    const context={save(){},restore(){},setTransform(...args){calls.push(['transform',...args]);},clip(path){calls.push(['clip',path.path]);},drawImage(...args){calls.push(['draw',...args]);}};
    const canvas={getContext:()=>context};
    paintShapeTile(canvas,source,{x:0,y:0,width:400,height:300,path:'M0 0L400 0L400 300Z'}, {sourceOrigin:{x:100,y:50}});
    assert.deepEqual(calls.find(c=>c[0]==='draw'),['draw',source,-100,-50]);
    assert.equal(calls.find(c=>c[0]==='clip')[1],'M0 0L400 0L400 300Z');
    assert.equal(canvas.width,400);assert.equal(canvas.height,300);
  }finally{globalThis.Path2D=before;}
});

test('shape overview samples the same crop origin as its downloadable tiles',()=>{
  const before=globalThis.Path2D;globalThis.Path2D=class{addPath(){}};
  try{
    const calls=[],source={width:1200,height:900};
    const canvas={getContext:()=>({save(){},restore(){},setTransform(){},clip(){},drawImage(...args){calls.push(args);}})};
    paintShapePreview(canvas,source,{crop:{x:0,y:0,width:800,height:600},group:'complete',sourceOrigin:{x:100,y:50}},'png',{width:800,height:600});
    assert.deepEqual(calls,[[source,-100,-50]]);
  }finally{globalThis.Path2D=before;}
});
