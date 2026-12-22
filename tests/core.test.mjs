import test from 'node:test';
import assert from 'node:assert/strict';
import {planSplit,planMerge,fitImage,cutCoordinates,crc32,makeZip,tileName} from '../public/core.mjs';
function coverage(plan,width,height){
  const pixels=new Uint8Array(width*height);
  for(const t of plan.tiles){assert.ok(t.width>0&&t.height>0);for(let y=t.y;y<t.y+t.height;y++)for(let x=t.x;x<t.x+t.width;x++)pixels[y*width+x]++;}
  assert.ok(pixels.every(x=>x===1),'each pixel covered exactly once');
}
test('1001×667 odd grid covers every pixel once',()=>coverage(planSplit(1001,667,{rows:3,columns:3}),1001,667));
test('20×20 supports 400 positive tiles',()=>{const p=planSplit(1001,667,{rows:20,columns:20});assert.equal(p.tiles.length,400);coverage(p,1001,667);});
test('custom ruler boundaries cover full image',()=>{const p=planSplit(1001,667,{mode:'ruler',xCuts:[700,101],yCuts:[211]});assert.deepEqual(p.tiles.map(t=>t.width),[101,599,301,101,599,301]);coverage(p,1001,667);});
test('fixed pixels retain smaller edge tiles',()=>{const p=planSplit(1001,667,{mode:'pixels',tileWidth:400,tileHeight:300});assert.deepEqual(p.tiles.at(-1),{index:9,row:3,column:3,x:800,y:600,width:201,height:67});coverage(p,1001,667);});
test('horizontal and vertical strips cover edges',()=>{for(const mode of ['horizontal','vertical'])coverage(planSplit(1001,667,{mode,pieces:7}),1001,667);});
test('carousel crops have exact 1:1 and 4:5 proportions',()=>{for(const [ratio,w,h]of [['square',1,1],['portrait',4,5]]){const p=planSplit(1001,667,{mode:'carousel',pieces:3,ratio});assert.ok(p.cropped);assert.ok(p.tiles.every(t=>t.width*h===t.height*w));assert.equal(p.tiles.reduce((n,t)=>n+t.width,0),p.crop.width);}});
test('one pixel image and invalid input bounds',()=>{assert.equal(planSplit(1,1,{rows:1,columns:1}).tiles.length,1);for(const rows of [0,-1,1.5,21,NaN])assert.throws(()=>planSplit(100,100,{rows,columns:2}));assert.throws(()=>planSplit(10000,5000,{rows:2,columns:2}));assert.throws(()=>planSplit(100,100,{mode:'pixels',tileWidth:1,tileHeight:1}));assert.throws(()=>planSplit(1,1,{mode:'carousel',pieces:2}));});
test('ruler rejects duplicates, edges and fractional cuts',()=>{for(const cuts of [[10,10],[0],[100],[2.2]])assert.throws(()=>cutCoordinates(100,cuts));assert.deepEqual(cutCoordinates(1,[]),[0,1]);});
test('merge odd gaps exact, edges flush',()=>{const p=planMerge(1001,667,{rows:2,columns:3,gap:5});const [a,b,c]=p.cells;assert.equal(a.x,0);assert.equal(b.x-(a.x+a.width),5);assert.equal(c.x+c.width,1001);assert.equal(p.cells[3].y-(a.y+a.height),5);assert.throws(()=>planMerge(2,2,{rows:2,columns:2,gap:100}));});
test('merge contain and cover preserve ratio',()=>{const cell={x:0,y:0,width:100,height:100};assert.deepEqual(fitImage(200,100,cell),{x:0,y:25,width:100,height:50});assert.deepEqual(fitImage(200,100,cell,'cover'),{x:-50,y:0,width:200,height:100});});
test('ZIP CRC standard vector and local header',async()=>{const bytes=new TextEncoder().encode('123456789');assert.equal(crc32(bytes),0xcbf43926);const zip=await makeZip([{name:'a.txt',data:bytes}]).arrayBuffer();assert.equal(new DataView(zip).getUint32(0,true),0x04034b50);});
test('safe numbered filename',()=>assert.equal(tileName('../../abc.png',{index:1,row:1,column:1},'png'),'abc_001_r1_c1.png'));
