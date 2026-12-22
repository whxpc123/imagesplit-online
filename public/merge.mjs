import {planMerge,fitImage,makeZip} from './core.mjs';
import {planStitch} from './merge-layout.mjs';
import {mergeGridFor} from './merge-grid.mjs';
import {autoMergeCanvas,rescaleMergeCuts} from './merge-auto-canvas.mjs';
import {MergeInputSession} from './merge-input.mjs';
import {MergePreviewEditor} from './merge-preview.mjs';
import {mergeMessage} from './merge-messages.mjs';
import {initMergeUi} from './merge-ui.mjs';
import {decodeImage,saveBlob,canvasBlob} from './image-io.mjs';
import {RulerEditor} from './rulers.mjs';

const $=id=>document.getElementById(id),lang=document.documentElement.lang;
const t=(key,values)=>mergeMessage(lang,key,values);
const mergeUi=initMergeUi(document);
const session=new MergeInputSession({decode:decodeImage}),thumbnails=new WeakMap();
let layout=null,version=0,taskId=0,taskVersion=-1,completedTask=-1;
let exportJob=null,selectedCell=null,view='whole',sample=false,sampleEpoch=0,gridEdited=false;
const mode=()=>$('merge-mode').value;
const stitching=()=>['vertical','horizontal'].includes(mode());
const current=()=>session.entries.filter(Boolean);
const fixedSize=()=>({width:+$('merge-width').value,height:+$('merge-height').value});
// Keep a stable size envelope: consecutive uploads must not repeatedly shrink the canvas.
let autoFrame=fixedSize();
const ruler=new RulerEditor({overlay:$('merge-rulers'),list:$('merge-ruler-list'),size:fixedSize,lang,change:()=>{invalidate();refresh(true);}});
const previewEditor=new MergePreviewEditor({overlay:$('merge-cells'),getEntries:()=>session.entries,getLayout:()=>layout,getVersion:()=>version,getMode:mode,message:t,onRemove:removeImage,onReplace:index=>{selectedCell=index;$('merge-replace').click();},onMove:reorder});
function status(message,error=false){$('merge-status').textContent=message;$('merge-status').classList.toggle('error',error);}
function emit(name,extra={}){document.dispatchEvent(new CustomEvent('imagesplit:task',{detail:{version:1,name,tool:'merge',taskId,merge_layout:mode(),...extra}}));}
function invalidate(){version++;if(exportJob){if(!exportJob.cancelled)emit('task_cancelled');exportJob.cancelled=true;}$('merge-cancel').hidden=true;}
function beginTask(){if(current().length){taskId++;taskVersion=version;emit('task_start',{count:current().length,sample});}}
function updateButtons(){const disabled=!layout||!current().length||session.pending||Boolean(exportJob);$('merge-download').disabled=disabled;$('merge-zip').disabled=disabled;}
function errorText(error){
  const keys={count:'errorCount',pixels:'errorPixels',gap:'errorGap',size:'errorSize',upscale:'errorUpscale',output:'errorOutput',input:'errorBounds',bounds:'errorBounds',layout:'errorLayout'};
  if(keys[error.code])return t(keys[error.code]);
  const message=error.message||'';
  if(message.includes('20 MB'))return t('errorFileSize');
  if(message.includes('PNG, JPG or WebP'))return t('errorType');
  if(message.includes('could not be opened'))return t('errorOpen');
  if(message.includes('Use an image up to'))return t('errorBounds');
  if(message.includes('40 megapixels')||/Width:|Height:/.test(message))return t('errorOutput');
  if(message.includes('Gap'))return t('errorGap');
  if(message.includes('Export'))return t('errorExport');
  return t('errorLayout');
}
function draw(ctx,scale,preview=false){
  const {width,height,cells}=layout;ctx.save();ctx.scale(scale,scale);ctx.clearRect(0,0,width,height);
  if($('merge-background').value!=='transparent'){ctx.fillStyle=$('merge-color').value;ctx.fillRect(0,0,width,height);}
  const entries=stitching()?current():session.entries;
  cells.forEach((cell,index)=>{
    const image=entries[index]?.image;
    if(image){
      // Automatic stitch cells are the final proportional integer destinations.
      const fit=stitching()?cell:fitImage(image.width,image.height,cell,$('merge-fill').value);
      ctx.save();ctx.beginPath();ctx.rect(cell.x,cell.y,cell.width,cell.height);ctx.clip();ctx.drawImage(image,fit.x,fit.y,fit.width,fit.height);ctx.restore();
    }else if(preview){
      ctx.fillStyle='#edf2f7';ctx.fillRect(cell.x,cell.y,cell.width,cell.height);ctx.fillStyle='#637084';
      ctx.font=`${Math.min(24,Math.max(11,Math.min(cell.width,cell.height)/4))}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`+ ${index+1}`,cell.x+cell.width/2,cell.y+cell.height/2);
    }
  });ctx.restore();
}
function sizePreview(){
  if(!layout)return;
  const available=Math.max(1,$('merge-stage').clientWidth-28);
  const wholeWidth=Math.min(available,layout.width,Math.min(620,window.innerHeight*.66)*layout.width/layout.height);
  $('merge-board').style.width=`${view==='width'?Math.min(available,layout.width):wholeWidth}px`;
  $('merge-stage').dataset.view=view;
  $('merge-view-whole').setAttribute('aria-pressed',String(view==='whole'));$('merge-view-width').setAttribute('aria-pressed',String(view==='width'));
}
function rescaleRulerLines(lines,from,to){
  const next=lines.map(line=>({...line}));
  for(const axis of ['x','y']){
    const items=next.filter(line=>line.axis===axis),key=axis==='x'?'width':'height';
    const positions=rescaleMergeCuts(items.map(line=>line.position),from[key],to[key]);
    items.forEach((line,index)=>{line.position=positions[index];});
  }
  return next;
}
function fitCanvasToImages(){
  if(stitching()||!$('merge-auto-size').checked||!current().length)return;
  const from=fixedSize();
  const next=autoMergeCanvas(session.entries.map(entry=>entry?.image??null),{
    ...from,frameWidth:autoFrame.width,frameHeight:autoFrame.height,mode:mode(),
    rows:+$('merge-rows').value,columns:+$('merge-columns').value,gap:+$('merge-gap').value,...ruler.cuts
  });
  if(!next)return;
  const lines=rescaleRulerLines(ruler.lines,from,next);
  // History uses the same canvas units. Keep the old size if a candidate cannot
  // represent every undo guide; automatic fitting must never discard user work.
  const history=ruler.history.map(snapshot=>rescaleRulerLines(snapshot,from,next));
  $('merge-width').value=next.width;$('merge-height').value=next.height;
  ruler.lines=lines;ruler.history=history;ruler.drag=null;
}
function tryFitCanvas(){
  try{fitCanvasToImages();return true;}catch{return false;}
}
function refresh(reportFailure=false){
  const isStitch=stitching(),custom=mode()==='custom',hasImages=current().length>0;
  mergeUi.update({mode:mode(),count:current().length});
  document.body.classList.toggle('merge-has-images',hasImages);
  document.body.classList.toggle('merge-fixed-layout',!isStitch);
  $('merge-batch-choose').hidden=isStitch;$('merge-batch-hint').hidden=isStitch;
  document.querySelectorAll('[data-merge-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mergeMode===mode())));
  $('merge-common-settings').hidden=!isStitch;$('merge-canvas-settings').hidden=isStitch;
  $('merge-grid-settings').hidden=custom;$('merge-custom-settings').hidden=!custom;
  $('merge-auto-hint').textContent=t($('merge-auto-size').checked?'autoCanvasHint':'autoCanvasManual');
  $('merge-common-label').textContent=t(mode()==='horizontal'?'commonHeight':'commonWidth');
  $('merge-quality-field').hidden=$('merge-format').value==='png';$('merge-color-field').hidden=$('merge-background').value==='transparent';
  $('merge-action-bar').hidden=!hasImages;$('merge-action-bar').dataset.active=String(hasImages);
  $('merge-reset').hidden=!hasImages&&!session.pending;$('merge-results').hidden=!hasImages;
  $('merge-empty').hidden=hasImages||!isStitch;$('merge-rulers').hidden=!custom;$('merge-loaded').hidden=true;
  if(!hasImages&&isStitch){layout=null;previewEditor.clear();$('merge-info').textContent='';$('merge-outcome').textContent='';renderList();status(session.pending?t('reading'):t('empty'));updateButtons();return;}
  try{
    if(isStitch){
      layout=planStitch(current().map(entry=>entry.image),{mode:mode(),gap:+$('merge-gap').value,...($('merge-common').value.trim()?{commonSize:+$('merge-common').value}:{})});
      $('merge-common').placeholder=String(layout.commonSize);
    }else{
      const {width,height}=fixedSize();layout={...planMerge(width,height,{mode:mode(),rows:+$('merge-rows').value,columns:+$('merge-columns').value,gap:+$('merge-gap').value,...ruler.cuts}),width,height};
      if(layout.cells.length>100){const error=new Error('Too many cells');error.code='layout';throw error;}
      const overflow=session.entries.slice(layout.cells.length).filter(Boolean).length;
      if(overflow){const error=new Error(t('overflow',{count:overflow}));error.localized=true;throw error;}
    }
    const {width,height}=layout,canvas=$('merge-canvas'),scale=Math.min(1,1400/width,Math.sqrt(4_000_000/(width*height)));
    canvas.width=Math.max(1,Math.floor(width*scale));canvas.height=Math.max(1,Math.floor(height*scale));draw(canvas.getContext('2d'),scale,true);
    canvas.hidden=false;$('merge-loaded').hidden=false;sizePreview();ruler.render();previewEditor.render(layout);
    $('merge-outcome').textContent=t('output');$('merge-info').textContent=t('summary',{count:current().length,width,height});
    const emptyCells=isStitch?0:layout.cells.reduce((count,cell,index)=>count+(!session.entries[index]?1:0),0);
    status(session.pending?t('reading'):!hasImages?t('empty'):t('ready')+(layout.scaledCount?` ${t('scaled',{count:layout.scaledCount})}`:'')+(emptyCells?` ${t('emptyCells',{count:emptyCells})}`:''));
  }catch(error){
    layout=null;previewEditor.clear();$('merge-outcome').textContent=t('output');$('merge-info').textContent='';
    status(error.localized?error.message:errorText(error),true);if(reportFailure)emit('task_failed',{reason:'input'});
  }
  renderList();updateButtons();
}
function removeImage(index){sampleEpoch++;invalidate();selectedCell=null;session.remove(index,{compact:stitching()});tryFitCanvas();beginTask();refresh();focusRow(Math.min(index,session.entries.length-1));}
function renderList(){
  const fragment=document.createDocumentFragment();
  session.entries.forEach((entry,index)=>{
    if(!entry)return;
    const row=document.createElement('div');row.className='merge-item';row.draggable=true;row.tabIndex=-1;row.dataset.imageIndex=index;
    let canvas=thumbnails.get(entry.image);
    if(!canvas){
      canvas=document.createElement('canvas');const scale=Math.min(1,100/Math.max(entry.image.width,entry.image.height));canvas.width=Math.max(1,Math.round(entry.image.width*scale));canvas.height=Math.max(1,Math.round(entry.image.height*scale));
      canvas.getContext('2d').drawImage(entry.image,0,0,canvas.width,canvas.height);canvas.setAttribute('aria-hidden','true');thumbnails.set(entry.image,canvas);
    }
    const title=document.createElement('span');title.textContent=`${index+1}. ${entry.name}`;title.title=entry.name;
    const controls=document.createElement('div');controls.className='merge-item-actions';
    const earlier=document.createElement('button');earlier.type='button';earlier.textContent='←';earlier.disabled=index===0;earlier.setAttribute('aria-label',t('earlier',{index:index+1}));
    const later=document.createElement('button');later.type='button';later.textContent='→';later.disabled=index===session.entries.length-1;later.setAttribute('aria-label',t('later',{index:index+1}));
    const remove=document.createElement('button');remove.type='button';remove.className='merge-remove';remove.textContent=t('remove',{index:index+1});
    earlier.addEventListener('click',()=>reorder(index,index-1));later.addEventListener('click',()=>reorder(index,index+1));
    remove.addEventListener('click',()=>removeImage(index));
    previewEditor.bindDrag(row,index);
    controls.append(earlier,later,remove);row.append(canvas,title,controls);fragment.append(row);
  });$('merge-list').replaceChildren(fragment);
}
function focusRow(index){
  if(index<0){$(stitching()?'merge-choose':'merge-batch-choose').focus({preventScroll:true});return;}
  if($('merge-results').open)$('merge-list').querySelector(`[data-image-index="${index}"]`)?.focus({preventScroll:true});
  else ($('merge-cells').querySelector('.merge-cell-select')||$('merge-results').querySelector('summary'))?.focus({preventScroll:true});
}
function reorder(from,to,{keepViewport=false}={}){
  const scroll=keepViewport?{x:scrollX,y:scrollY}:null;
  sampleEpoch++;invalidate();selectedCell=null;session.move(from,to,{compact:stitching()});tryFitCanvas();beginTask();refresh();
  if(scroll){
    $('merge-cells').querySelector('.is-selected .merge-cell-select')?.focus({preventScroll:true});window.scrollTo(scroll.x,scroll.y);
    const committed=version;requestAnimationFrame(()=>{if(version===committed)window.scrollTo(scroll.x,scroll.y);});
  }else focusRow(to);
}
async function accept(files,cell=null,{isSample=false}={}){
  if(!files.length)return;if(!isSample)sampleEpoch++;
  invalidate();const promise=session.accept(files,{cell,validate(candidate){
    if(mode()==='custom'){
      const {width,height}=fixedSize(),capacity=planMerge(width,height,{mode:'custom',gap:+$('merge-gap').value,...ruler.cuts}).cells.length;
      const overflow=candidate.slice(capacity).filter(Boolean).length;
      if(overflow){const error=new Error(t('overflow',{count:overflow}));error.localized=true;throw error;}
    }
  }});updateButtons();status(t('reading'));
  try{
    const result=await promise;if(!result.accepted)return;
    sample=isSample;if(stitching())session.compact();if(mode()==='grid'&&cell===null)fitGridCount();tryFitCanvas();view='whole';beginTask();refresh(true);
  }catch(error){refresh();status(error.localized?error.message:errorText(error),true);emit('task_failed',{reason:'input'});}
  finally{updateButtons();}
}
function fitGridCount(){
  if(!current().length)return;
  try{
    const {rows,columns}=mergeGridFor(session.entries.length,{edited:gridEdited,rows:+$('merge-rows').value,columns:+$('merge-columns').value});
    $('merge-columns').value=columns;$('merge-rows').value=rows;
  }catch{
    // Keep invalid manual values visible. Every caller still refreshes, clearing the old plan and disabling export.
  }
}
async function exportMerged(zip=false){
  if(!layout||session.pending||exportJob||!current().length)return;if(taskVersion!==version)beginTask();
  const job={version,cancelled:false};exportJob=job;updateButtons();$('merge-cancel').hidden=false;status(t('exporting'));
  let canvas;const valid=()=>job.version===version&&!job.cancelled;
  try{
    await new Promise(resolve=>setTimeout(resolve,0));if(!valid())return;
    canvas=document.createElement('canvas');canvas.width=layout.width;canvas.height=layout.height;const context=canvas.getContext('2d');if(!context)throw new Error('Export unavailable');draw(context,1);
    const format=$('merge-format').value;
    if(format==='jpg'&&$('merge-background').value==='transparent'){context.globalCompositeOperation='destination-over';context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.globalCompositeOperation='source-over';}
    let blob=await canvasBlob(canvas,format,+$('merge-quality').value/100);if(!valid())return;
    if(zip)blob=makeZip([{name:`merged.${format}`,data:new Uint8Array(await blob.arrayBuffer())}]);if(!valid())return;
    if(completedTask!==taskId){completedTask=taskId;emit('result_ready',{count:1,format});}
    saveBlob(blob,`imagesplit-merged.${zip?'zip':format}`);emit('export_requested',{count:1,format:zip?'zip':format});status(t('downloaded'));
  }catch(error){if(valid()){status(t('errorExport'),true);emit('task_failed',{reason:'export'});}}
  finally{if(canvas)canvas.width=canvas.height=1;if(exportJob===job){exportJob=null;$('merge-cancel').hidden=true;updateButtons();}}
}
function reset(){sampleEpoch++;invalidate();selectedCell=null;session.clear();previewEditor.clear();sample=false;ruler.clear(false);$('merge-common').value='';refresh();}
for(const id of ['merge-choose','merge-batch-choose'])$(id).addEventListener('click',()=>{selectedCell=null;$('merge-files').click();});
$('merge-files').addEventListener('change',event=>{accept([...event.target.files]);event.target.value='';});
$('merge-replace').addEventListener('change',event=>{const cell=selectedCell;selectedCell=null;if(event.target.files[0]&&Number.isInteger(cell))accept([event.target.files[0]],cell);event.target.value='';});
$('merge-download').addEventListener('click',()=>exportMerged(false));$('merge-zip').addEventListener('click',()=>exportMerged(true));
$('merge-cancel').addEventListener('click',()=>{if(exportJob){exportJob.cancelled=true;emit('task_cancelled');}$('merge-cancel').hidden=true;status(t('cancelled'));});
$('merge-reset').addEventListener('click',reset);
$('merge-view-whole').addEventListener('click',()=>{view='whole';sizePreview();});$('merge-view-width').addEventListener('click',()=>{view='width';sizePreview();});window.addEventListener('resize',sizePreview);
$('merge-settings').addEventListener('submit',event=>event.preventDefault());
$('merge-settings').addEventListener('input',event=>{
  invalidate();if(['merge-rows','merge-columns'].includes(event.target.id))gridEdited=true;
  if(['merge-width','merge-height'].includes(event.target.id)){
    $('merge-auto-size').checked=false;
    const {width,height}=fixedSize();if(Number.isInteger(width)&&width>0&&width<=32767&&Number.isInteger(height)&&height>0&&height<=32767&&width*height<=40_000_000){
      autoFrame={width,height};ruler.lines=ruler.lines.filter(line=>line.position<(line.axis==='x'?width:height));ruler.history=[];
    }
  }
  if(event.target.id==='merge-fill'&&$('merge-fill').value==='cover')$('merge-auto-size').checked=false;
  if(event.target.id==='merge-auto-size'&&$('merge-auto-size').checked)$('merge-fill').value='contain';
  const shouldFit=['merge-auto-size','merge-rows','merge-columns','merge-gap'].includes(event.target.id);
  const fitted=!shouldFit||tryFitCanvas();refresh(true);
  if(!fitted&&event.target.id==='merge-auto-size')status(t('autoCanvasUnavailable'),true);
});
document.querySelectorAll('[data-merge-mode]').forEach(button=>button.addEventListener('click',()=>{
  sampleEpoch++;invalidate();selectedCell=null;session.cancelPending();$('merge-mode').value=button.dataset.mergeMode;$('merge-common').value='';
  if(stitching())session.compact();
  if(mode()==='grid'&&current().length)fitGridCount();
  tryFitCanvas();refresh(true);
}));
document.querySelectorAll('[data-merge-preset]').forEach(button=>button.addEventListener('click',()=>{invalidate();gridEdited=true;const [rows,columns]=button.dataset.mergePreset.split('x');$('merge-rows').value=rows;$('merge-columns').value=columns;tryFitCanvas();refresh(true);}));
$('merge-add-x').addEventListener('click',()=>ruler.add('x'));$('merge-add-y').addEventListener('click',()=>ruler.add('y'));$('merge-clear').addEventListener('click',()=>ruler.clear());$('merge-undo').addEventListener('click',()=>ruler.undo());
document.addEventListener('dragover',event=>{event.preventDefault();if(event.dataTransfer.types.includes('Files'))$('merge-drop').classList.add('dragover');});
document.addEventListener('dragleave',event=>{if(!event.relatedTarget)$('merge-drop').classList.remove('dragover');});
document.addEventListener('drop',event=>{event.preventDefault();$('merge-drop').classList.remove('dragover');if(event.dataTransfer.files.length)accept([...event.dataTransfer.files]);});
document.addEventListener('paste',event=>{if(event.target.closest('input,textarea,[contenteditable="true"]'))return;const files=Array.from(event.clipboardData?.items||[]).filter(item=>item.kind==='file'&&item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);if(files.length){event.preventDefault();accept(files);}});
$('merge-sample-photo')?.addEventListener('click',()=>$('merge-sample').click());
$('merge-sample').addEventListener('click',async()=>{
  reset();const ticket=sampleEpoch;status(t('reading'));
  try{
    const sources=['/lake-preview.jpg','/sample-mountain.jpg','/sample-valley.jpg'];
    const files=[];
    for(const [index,url] of sources.entries()){
      const image=new Image();image.src=url;await image.decode();if(ticket!==sampleEpoch)return;
      const height=Math.round(600*image.naturalHeight/image.naturalWidth);
      const canvas=document.createElement('canvas');canvas.width=600;canvas.height=height;const context=canvas.getContext('2d');context.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await canvasBlob(canvas,'png');canvas.width=canvas.height=1;if(ticket!==sampleEpoch)return;files.push(new File([blob],`${index+1}.png`,{type:'image/png'}));
    }await accept(files,null,{isSample:true});
  }catch{if(ticket===sampleEpoch){refresh();status(t('sampleError'),true);}}
});
refresh();
