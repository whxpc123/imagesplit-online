import {PRINT_LIMITS,planPrint} from './print-layout.mjs';
import {createPrintPdf} from './print-pdf.mjs';
import {paintPrintSheet} from './print-preview.mjs';
import {printMessage} from './print-messages.mjs';
import {preparePrintSource,inspectPrintImage} from './print-source.mjs';
import {saveBlob} from './image-io.mjs';
import {uxMessage} from './ux-messages.mjs';
import {printOutcome,printDetailSummary} from './ux-summary.mjs';
import {initDownloadDock} from './download-dock.mjs';

const $=id=>document.getElementById(`print-${id}`);
const t=(key,values)=>printMessage(document.documentElement.lang,key,values);
const u=(key,values)=>uxMessage(document.documentElement.lang,key,values);
const number=value=>new Intl.NumberFormat(document.documentElement.lang,{maximumFractionDigits:1}).format(value);
let source=null, sourceFile=null, sourceName='', plan=null, sourceGeneration=0, layoutGeneration=0;
let loading=false, exporting=null, taskId=0, selectedPage=0, view='overview';
let preparedSource=null, settingsPending=false;
const emit=(name,extra={})=>document.dispatchEvent(new CustomEvent('imagesplit:task',{detail:{version:1,name,taskId,tool:'print',mode:'a4',...extra}}));
const status=(key,values,error=false)=>{ $('status').textContent=t(key,values);$('status').classList.toggle('error',error); };
const release=image=>image?.close?.();
const paperSize=()=>$('paper-size')?.value||'a4';
const settings=()=>({paperSize:paperSize(),orientation:$('orientation').value,sizeMode:$('size-mode').value,axis:$('axis').value,pageCount:$('page-count').valueAsNumber,lengthCm:$('length-cm').valueAsNumber,marginMm:$('margin').valueAsNumber,overlapMm:$('overlap').valueAsNumber});
function syncActions(){
  $('download').hidden=!source;$('replace').hidden=!source;
  $('download').disabled=!plan||loading||Boolean(exporting);
  $('cancel').hidden=!exporting;
  const outcome=printOutcome(loading?null:plan,document.documentElement.lang);
  const download=paperSize()==='letter'
    ? (outcome.download ? `${outcome.download} · US Letter` : 'Download US Letter PDF')
    : (outcome.download||t('download'));
  $('download').textContent=`↓ ${download}`;
  $('outcome').textContent=outcome.summary;$('grid').textContent=outcome.grid;
  $('action-bar').dataset.active=String(Boolean(source));
}
function cancel(silent=false){
  if(!exporting)return;
  exporting.abort();exporting=null;emit('task_cancelled');syncActions();
  if(!silent)status('cancelled');
}
function renderDetail(){
  const tile=plan.tiles[selectedPage],canvas=document.createElement('canvas');
  paintPrintSheet(canvas,source,plan,tile,{detail:true,cropMarks:$('crop-marks').checked,pageLabels:$('page-labels').checked});
  canvas.setAttribute('aria-label',t('pagePosition',{page:selectedPage+1,total:plan.totalPages}));
  $('detail').replaceChildren(canvas);
}
function syncView(){
  $('overview').hidden=view!=='overview';$('detail').hidden=view!=='page';
  $('pagination').hidden=view!=='page'||!plan;
  $('overview-hint').hidden=view!=='overview'||!plan;
  $('view-overview').setAttribute('aria-pressed',String(view==='overview'));
  $('view-page').setAttribute('aria-pressed',String(view==='page'));
  $('prev').disabled=!plan||selectedPage===0;$('next').disabled=!plan||selectedPage===plan.totalPages-1;
  $('page-position').textContent=plan?t('pagePosition',{page:selectedPage+1,total:plan.totalPages}):'';
  for(const button of $('overview').children)button.setAttribute('aria-pressed',String(Number(button.dataset.index)===selectedPage));
  if(plan&&view==='page')renderDetail();
}
function render(){
  const overview=$('overview');overview.replaceChildren();$('detail').replaceChildren();
  if(!plan){syncView();return;}
  const options={cropMarks:$('crop-marks').checked,pageLabels:$('page-labels').checked};
  overview.style.setProperty('--print-columns',plan.grid.columns);
  for(const tile of plan.tiles){
    const button=document.createElement('button'),canvas=document.createElement('canvas'),label=document.createElement('span');
    button.type='button';button.className='print-sheet';button.dataset.index=tile.index;
    button.setAttribute('aria-label',`${t('pageDetail')}: ${t('pagePosition',{page:tile.index+1,total:plan.totalPages})} (${tile.label})`);
    paintPrintSheet(canvas,source,plan,tile,options);canvas.setAttribute('aria-hidden','true');
    label.textContent=`${String(tile.index+1).padStart(2,'0')} · ${tile.label}`;
    button.append(canvas,label);button.onclick=()=>{selectedPage=tile.index;view='page';syncView();};overview.append(button);
  }
  syncView();
}
function update(){
  layoutGeneration++;cancel(true);
  const values=settings();$('pages-field').hidden=values.sizeMode!=='pages';$('length-field').hidden=values.sizeMode!=='length';
  const width=values.axis==='width';
  $('axis-width').textContent=u('posterWidth');$('axis-height').textContent=u('posterHeight');
  $('page-count-label').textContent=u(width?'sheetsWide':'sheetsTall');
  $('length-cm-label').textContent=u(width?'centimetersWide':'centimetersTall');
  $('auto-size').textContent=u(width?'autoHeight':'autoWidth');
  $('details-summary').textContent=printDetailSummary(values,document.documentElement.lang);
  // A second pending replacement must not forget controls changed during the first.
  if(loading){settingsPending=true;syncActions();return;}
  if(!source){syncActions();return;}
  settingsPending=false;
  try{
    plan=planPrint({imageWidth:source.width,imageHeight:source.height,...values});
    selectedPage=Math.min(selectedPage,plan.totalPages-1);
    const paperLabel=values.paperSize==='letter'?'US Letter · ':'';
    $('summary').textContent=paperLabel+t('summary',{count:plan.totalPages,columns:plan.grid.columns,rows:plan.grid.rows,width:number(plan.poster.widthMm),height:number(plan.poster.heightMm)})+' · '+t('paperSummary',{width:number(plan.coverage.widthMm),height:number(plan.coverage.heightMm)});
    $('quality').textContent=t('quality',{dpi:Math.round(plan.dpi)})+(plan.dpi<150?' · '+t('lowResolution'):'');
    $('marks-note').textContent=[values.marginMm<3&&$('crop-marks').checked?t('marksHidden'):'',values.marginMm<6&&$('page-labels').checked?t('labelsHidden'):''].filter(Boolean).join(' ');
    status('ready');render();emit('result_ready',{count:plan.totalPages});
  }catch(error){
    plan=null;$('summary').textContent='';$('quality').textContent='';$('marks-note').textContent='';
    status(error.code==='page_limit'?'pageLimit':'invalidSetting',undefined,true);render();
  }
  syncActions();
}
async function decode(file){
  if(file.size>PRINT_LIMITS.bytes||!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('input');
  inspectPrintImage(new Uint8Array(await file.arrayBuffer()),file.type);
  let image;
  if('createImageBitmap' in window)image=await createImageBitmap(file);
  else{const url=URL.createObjectURL(file);try{image=new Image();image.src=url;await image.decode();}finally{URL.revokeObjectURL(url);}}
  if(!image.width||!image.height||image.width*image.height>PRINT_LIMITS.pixels||image.width>PRINT_LIMITS.edge||image.height>PRINT_LIMITS.edge){release(image);throw new Error('input');}
  return image;
}
async function load(file,sample=false){
  if(!file&&!sample)return;
  const ticket=++sourceGeneration;layoutGeneration++;cancel(true);loading=true;syncActions();status('reading');
  let image;
  try{
    if(sample){image=new Image();image.src='/sample-lake.jpg';await image.decode();}else image=await decode(file);
    if(ticket!==sourceGeneration){release(image);return;}
    release(source);source=image;sourceFile=sample?null:file;preparedSource=null;sourceName=sample?t('sampleName'):file.name;taskId++;
    selectedPage=0;view='overview';$('empty').hidden=true;$('loaded').hidden=false;
    $('image-info').textContent=t('fileInfo',{name:sourceName,width:source.width,height:source.height});
    emit('task_start',{sample});loading=false;update();
  }catch(error){
    if(ticket!==sourceGeneration){release(image);return;}
    // Settings can change while a replacement decodes. Rebuild the retained
    // source from those current controls before reporting the replacement error.
    loading=false;if(settingsPending)update();status(error.message==='input'?'invalidImage':'loadFailed',undefined,true);emit('task_failed',{reason:'input'});syncActions();
  }
}
async function exportPdf(){
  if(!plan||!source||loading||exporting)return;
  const controller=new AbortController(),signal=controller.signal,sourceTicket=sourceGeneration,layoutTicket=layoutGeneration,exportPlan=plan;
  const exportPaper=paperSize();
  exporting=controller;syncActions();status('loadingPdf');emit('export_requested',{format:'pdf',count:plan.totalPages});
  const check=()=>{if(signal.aborted||sourceTicket!==sourceGeneration||layoutTicket!==layoutGeneration)throw new DOMException('Cancelled','AbortError');};
  try{
    // Preserve compact PNG/JPEG bytes when safe; normalize WebP/sample/EXIF
    // orientation only when required so ordinary photos avoid a large canvas.
    const prepared=preparedSource??await preparePrintSource({file:sourceFile,image:source,signal});check();
    preparedSource=prepared;
    const {imageBytes,mimeType}=prepared;
    const bytes=await createPrintPdf({imageBytes,mimeType,plan:exportPlan,cropMarks:$('crop-marks').checked,pageLabels:$('page-labels').checked,signal,onProgress:(done,total)=>{check();status('exporting',{done,total});}});
    check();saveBlob(new Blob([bytes],{type:'application/pdf'}),`imagesplit-${exportPaper}-poster.pdf`);status('exported',{count:exportPlan.totalPages});
  }catch(error){
    if(error.name!=='AbortError'&&exporting===controller){status('exportFailed',undefined,true);emit('task_failed',{reason:'export'});}
  }finally{
    if(exporting===controller){exporting=null;syncActions();}
  }
}
$('choose').onclick=$('replace').onclick=()=>$('file').click();
$('file').onchange=()=>{const file=$('file').files[0];$('file').value='';load(file);};
$('sample-photo')?.addEventListener('click',()=>$('sample').click());
$('sample').onclick=()=>load(null,true);$('download').onclick=exportPdf;$('cancel').onclick=()=>cancel();
$('controls').onsubmit=event=>event.preventDefault();$('controls').addEventListener('input',update);
$('view-overview').onclick=()=>{view='overview';syncView();};$('view-page').onclick=()=>{view='page';syncView();};
$('prev').onclick=()=>{if(plan&&selectedPage>0){selectedPage--;view='page';syncView();}};
$('next').onclick=()=>{if(plan&&selectedPage<plan.totalPages-1){selectedPage++;view='page';syncView();}};
$('drop').addEventListener('dragover',event=>{event.preventDefault();$('drop').classList.add('dragover');});
$('drop').addEventListener('dragleave',event=>{if(!$('drop').contains(event.relatedTarget))$('drop').classList.remove('dragover');});
$('drop').addEventListener('drop',event=>{event.preventDefault();$('drop').classList.remove('dragover');load(event.dataTransfer.files[0]);});
document.addEventListener('paste',event=>{const file=Array.from(event.clipboardData?.items||[]).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile();if(file){event.preventDefault();load(file);}});
initDownloadDock($('action-bar'));
update();
