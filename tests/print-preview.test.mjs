import test from 'node:test';
import assert from 'node:assert/strict';
import {paperRasterSize} from '../public/print-preview.mjs';

test('100-sheet overview stays inside its shared raster budget',()=>{
  for(const count of [1,2,20,100]) for(const paper of [{widthMm:210,heightMm:297},{widthMm:297,heightMm:210}]) {
    const size=paperRasterSize(paper,count);
    assert.ok(size.width*size.height*count<=6_000_000);
    assert.ok(Math.max(size.width,size.height)<=420);
    assert.ok(Math.abs(size.width/size.height-paper.widthMm/paper.heightMm)<.01);
  }
});
test('detail raster never allocates a physical poster-sized canvas',()=>{
  const size=paperRasterSize({widthMm:210,heightMm:297},100,true);
  assert.ok(Math.max(size.width,size.height)<=1400);
  assert.ok(Math.max(size.width,size.height)>=1300);
  assert.ok(size.width*size.height<=2_000_000);
});
