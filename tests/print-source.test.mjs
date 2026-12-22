import test from 'node:test';
import assert from 'node:assert/strict';
import { needsNormalization, preparePrintSource, inspectPrintImage } from '../public/print-source.mjs';

function tiff(orientation=1,little=true) {
  const bytes=new Uint8Array(26),v=new DataView(bytes.buffer);
  bytes.set(little?[73,73]:[77,77]);v.setUint16(2,42,little);v.setUint32(4,8,little);
  v.setUint16(8,1,little);v.setUint16(10,0x112,little);v.setUint16(12,3,little);v.setUint32(14,1,little);v.setUint16(18,orientation,little);
  return bytes;
}
function crc32(bytes){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^(0xedb88320&-(crc&1));}return(crc^0xffffffff)>>>0;}
function chunk(type,data=new Uint8Array()) {
  const out=new Uint8Array(data.length+12),v=new DataView(out.buffer);
  v.setUint32(0,data.length);out.set(new TextEncoder().encode(type),4);out.set(data,8);v.setUint32(out.length-4,crc32(out.subarray(4,out.length-4)));return out;
}
const concat=(...parts)=>new Uint8Array(Buffer.concat(parts));
function png(...metadata) {
  const header=new Uint8Array(13),v=new DataView(header.buffer);v.setUint32(0,3);v.setUint32(4,2);header[8]=8;header[9]=6;
  return concat(new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',header),...metadata,chunk('IDAT',new Uint8Array([1])),chunk('IEND'));
}
function segment(marker,data) {const b=new Uint8Array(data.length+4);b.set([255,marker,(data.length+2)>>8,(data.length+2)&255]);b.set(data,4);return b;}
function jpg(...metadata) {
  return concat(new Uint8Array([255,216]),...metadata,segment(0xc0,new Uint8Array([8,0,2,0,3,1,1,0x11,0])),segment(0xda,new Uint8Array([1,1,0,0,63,0])),new Uint8Array([0,255,217]));
}
const exif=(bytes)=>segment(0xe1,concat(new TextEncoder().encode('Exif\0\0'),bytes));
function webp(type,data,extra=new Uint8Array()) {
  const content=new Uint8Array(8+data.length+(data.length%2)),v=new DataView(content.buffer);
  content.set(new TextEncoder().encode(type));v.setUint32(4,data.length,true);content.set(data,8);
  const out=new Uint8Array(12+content.length+extra.length),ov=new DataView(out.buffer);out.set(new TextEncoder().encode('RIFF'));ov.setUint32(4,out.length-8,true);out.set(new TextEncoder().encode('WEBP'),8);out.set(content,12);out.set(extra,12+content.length);return out;
}
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return{promise,resolve};};
function canvasEnvironment(t,{blob=new Blob(['png'],{type:'image/png'}),hold=false,fail=false}={}) {
  const previous=globalThis.document,draws=[],canvases=[],allocations=[],pending=deferred();
  globalThis.document={createElement(tag){assert.equal(tag,'canvas');const canvas={width:0,height:0,getContext(){allocations.push([canvas.width,canvas.height]);return{drawImage:(...args)=>draws.push(args)};},toBlob(callback,mime){assert.equal(mime,'image/png');if(fail)throw new Error('encoding');if(hold)pending.promise.then(()=>callback(blob));else callback(blob);}};canvases.push(canvas);return canvas;}};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  return{draws,canvases,allocations,finish:pending.resolve};
}

test('raw PNG/JPEG without orientation metadata need no normalization',()=>{
  assert.equal(needsNormalization(png(),'image/png'),false);
  assert.equal(needsNormalization(jpg(),'image/jpeg'),false);
});
test('APNG and valid JPEG marker padding/TEM normalize for pdf-lib compatibility',()=>{
  const animated=png(chunk('acTL',new Uint8Array(8)));
  assert.deepEqual(inspectPrintImage(animated,'image/png'),{width:3,height:2});
  assert.equal(needsNormalization(animated,'image/png'),true);
  const base=jpg(),padded=concat(base.subarray(0,2),new Uint8Array([255]),base.subarray(2));
  const tem=concat(base.subarray(0,2),new Uint8Array([255,1]),base.subarray(2));
  for(const bytes of [padded,tem]){
    assert.deepEqual(inspectPrintImage(bytes,'image/jpeg'),{width:3,height:2});
    assert.equal(needsNormalization(bytes,'image/jpeg'),true);
  }
});
test('both TIFF endian modes preserve orientation1 and normalize all rotated/mirrored values',()=>{
  for(const little of [true,false])for(let orientation=1;orientation<=8;orientation++)for(const [bytes,mime]of[[jpg(exif(tiff(orientation,little))),'image/jpeg'],[png(chunk('eXIf',tiff(orientation,little))),'image/png']])assert.equal(needsNormalization(bytes,mime),orientation!==1);
});
test('ambiguous, duplicate and out-of-bounds EXIF normalizes conservatively without throwing',()=>{
  const badOffset=tiff();new DataView(badOffset.buffer).setUint32(4,0xfffffff0,true);
  const badCount=tiff();new DataView(badCount.buffer).setUint32(14,0xffffffff,true);
  const wrongType=tiff();new DataView(wrongType.buffer).setUint16(12,4,true);
  const noOrientation=tiff();new DataView(noOrientation.buffer).setUint16(10,0x100,true);
  const brokenPng=png(chunk('eXIf',tiff()));brokenPng[60]^=1;
  for(const bytes of [badOffset,badCount,wrongType,noOrientation,tiff(0),tiff(9),tiff().subarray(0,15)]){
    assert.equal(needsNormalization(jpg(exif(bytes)),'image/jpeg'),true);
    assert.equal(needsNormalization(png(chunk('eXIf',bytes)),'image/png'),true);
  }
  assert.equal(needsNormalization(jpg(exif(tiff()),exif(tiff())),'image/jpeg'),true);
  assert.equal(needsNormalization(png(chunk('eXIf',tiff()),chunk('eXIf',tiff())),'image/png'),true);
  assert.equal(needsNormalization(brokenPng,'image/png'),true);
  assert.equal(needsNormalization(jpg(segment(0xe1,new TextEncoder().encode('http://ns.adobe.com/xap/1.0/\0tiff:Orientation="6"'))),'image/jpeg'),true);
});
test('malformed segment/chunk bounds and unsupported formats normalize',()=>{
  const badJpg=jpg();badJpg[4]=255;badJpg[5]=255;
  const badPng=png();badPng[8]=127;
  for(const [bytes,mime]of[[badJpg,'image/jpeg'],[badPng,'image/png'],[new Uint8Array(),'image/png'],[png().subarray(0,20),'image/png'],[png(),'image/webp']])assert.equal(needsNormalization(bytes,mime),true);
});
test('dimension preflight handles PNG, JPEG and the three WebP representations',()=>{
  assert.deepEqual(inspectPrintImage(png(),'image/png'),{width:3,height:2});
  assert.deepEqual(inspectPrintImage(jpg(exif(tiff(6))),'image/jpeg'),{width:3,height:2});
  const extended=new Uint8Array(10);extended[4]=2;extended[7]=1;
  assert.deepEqual(inspectPrintImage(webp('VP8X',extended),'image/webp'),{width:3,height:2});
  assert.deepEqual(inspectPrintImage(webp('VP8 ',new Uint8Array([0,0,0,0x9d,1,0x2a,3,0,2,0])),'image/webp'),{width:3,height:2});
  const lossless=new Uint8Array(5);lossless[0]=0x2f;new DataView(lossless.buffer).setUint32(1,2|(1<<14),true);
  assert.deepEqual(inspectPrintImage(webp('VP8L',lossless),'image/webp'),{width:3,height:2});
});
test('preflight rejects huge compressed dimensions and truncated/invalid headers',()=>{
  const huge=png();new DataView(huge.buffer).setUint32(16,40000);
  const pixels=png();new DataView(pixels.buffer).setUint32(16,10000);new DataView(pixels.buffer).setUint32(20,10000);
  const overflow=webp('VP8X',new Uint8Array(10));new DataView(overflow.buffer).setUint32(16,0xffffffff,true);
  for(const [bytes,mime]of[[huge,'image/png'],[pixels,'image/png'],[png().subarray(0,20),'image/png'],[jpg().subarray(0,9),'image/jpeg'],[overflow,'image/webp'],[new Uint8Array(),'image/webp'],[png(),'image/svg+xml']])assert.throws(()=>inspectPrintImage(bytes,mime),/input/);
});
test('preflight rejects conflicting JPEG frames and WebP canvas/frame dimensions',()=>{
  const duplicate=jpg(segment(0xc0,new Uint8Array([8,0,2,0,4,1,1,0x11,0])));
  assert.throws(()=>inspectPrintImage(duplicate,'image/jpeg'),/input/);
  const canvas=new Uint8Array(10);canvas[4]=2;canvas[7]=1;
  const largeFrame=webp('VP8 ',new Uint8Array([0,0,0,0x9d,1,0x2a,0x10,0x27,0x10,0x27])).subarray(12);
  assert.throws(()=>inspectPrintImage(webp('VP8X',canvas,largeFrame),'image/webp'),/input/);
});
test('animated WebP frame bounds and compressed frame dimensions remain inside its canvas',()=>{
  const canvas=new Uint8Array(10);canvas[0]=2;canvas[4]=2;canvas[7]=1;
  const area=new Uint8Array(16);area[6]=2;area[9]=1;
  const frame=webp('VP8 ',new Uint8Array([0,0,0,0x9d,1,0x2a,3,0,2,0])).subarray(12);
  const animation=()=>webp('VP8X',canvas,webp('ANMF',concat(area,frame)).subarray(12));
  assert.deepEqual(inspectPrintImage(animation(),'image/webp'),{width:3,height:2});
  area[0]=1;assert.throws(()=>inspectPrintImage(animation(),'image/webp'),/input/);
  area[0]=0;area[6]=1;assert.throws(()=>inspectPrintImage(animation(),'image/webp'),/input/);
});
test('metadata scanners handle every truncation and nonzero byte offsets safely',()=>{
  for(const [bytes,mime]of[[png(chunk('eXIf',tiff())),'image/png'],[jpg(exif(tiff())),'image/jpeg']]){
    for(let end=0;end<bytes.length;end++)assert.equal(needsNormalization(bytes.subarray(0,end),mime),true);
    const padded=concat(new Uint8Array(17),bytes,new Uint8Array(5));
    assert.equal(needsNormalization(padded.subarray(17,17+bytes.length),mime),false);
    assert.deepEqual(inspectPrintImage(padded.subarray(17,17+bytes.length),mime),{width:3,height:2});
  }
});
test('safe files pass their original bytes through without creating a canvas or reading names',async()=>{
  for(const [bytes,type]of[[png(),'image/png'],[jpg(),'image/jpeg'],[jpg(exif(tiff(1))),'image/jpeg']]){
    const file={type,arrayBuffer:async()=>bytes.buffer,get name(){throw new Error('filename must not be read');}};
    const result=await preparePrintSource({file,image:{width:3,height:2}});
    assert.equal(result.mimeType,type);assert.deepEqual(result.imageBytes,bytes);
    assert.equal(result.imageBytes.buffer,bytes.buffer);
  }
});
test('rotated JPEG, WebP and sample draw the decoded image once at source dimensions',async(t)=>{
  const env=canvasEnvironment(t),image={width:2,height:3};
  for(const file of [new Blob([jpg(exif(tiff(6)))],{type:'image/jpeg'}),new Blob(['webp'],{type:'image/webp'}),null]){
    const result=await preparePrintSource({file,image});assert.equal(result.mimeType,'image/png');
  }
  assert.equal(env.draws.length,3);
  for(const draw of env.draws)assert.deepEqual(draw,[image,0,0]);
  for(const canvas of env.canvases)assert.ok(canvas.width<=1&&canvas.height<=1);
});
test('HTMLImageElement natural dimensions govern source raster allocation',async(t)=>{
  const env=canvasEnvironment(t),image={width:300,height:200,naturalWidth:900,naturalHeight:600};
  await preparePrintSource({file:null,image});assert.deepEqual(env.draws[0],[image,0,0]);assert.deepEqual(env.allocations,[[900,600]]);assert.equal(env.canvases.length,1);
});
test('abort before read and after async file read returns no stale bytes',async()=>{
  const controller=new AbortController();controller.abort();let reads=0;
  await assert.rejects(preparePrintSource({file:{type:'image/png',arrayBuffer(){reads++;}},image:{width:3,height:2},signal:controller.signal}),{name:'AbortError'});assert.equal(reads,0);
  const next=new AbortController(),pending=deferred();const task=preparePrintSource({file:{type:'image/png',arrayBuffer:()=>pending.promise},image:{width:3,height:2},signal:next.signal});
  next.abort();pending.resolve(png().buffer);await assert.rejects(task,{name:'AbortError'});
});
test('abort during PNG encoding releases its canvas and suppresses stale completion',async(t)=>{
  const env=canvasEnvironment(t,{hold:true}),controller=new AbortController();
  const task=preparePrintSource({file:null,image:{width:3,height:2},signal:controller.signal});
  controller.abort();env.finish();await assert.rejects(task,{name:'AbortError'});assert.ok(env.canvases[0].width<=1&&env.canvases[0].height<=1);
});
test('abort during encoded blob read also suppresses stale completion',async(t)=>{
  const pending=deferred(),blob={type:'image/png',arrayBuffer:()=>pending.promise};
  const env=canvasEnvironment(t,{blob}),controller=new AbortController();
  const task=preparePrintSource({file:null,image:{width:3,height:2},signal:controller.signal});
  await Promise.resolve();controller.abort();pending.resolve(new ArrayBuffer(3));
  await assert.rejects(task,{name:'AbortError'});assert.ok(env.canvases[0].width<=1&&env.canvases[0].height<=1);
});
test('encoding errors and invalid decoded dimensions release or avoid canvases',async(t)=>{
  const env=canvasEnvironment(t,{fail:true});await assert.rejects(preparePrintSource({file:null,image:{width:3,height:2}}),/encoding/);assert.ok(env.canvases[0].width<=1&&env.canvases[0].height<=1);
  await assert.rejects(preparePrintSource({file:null,image:{width:40000,height:1}}),/input/);assert.equal(env.canvases.length,1);
});
