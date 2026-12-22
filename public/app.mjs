import { LIMITS, planSplit, tileName, makeZip, safeName } from './core.mjs';
import { planShapeSplit, SHAPE_PRESETS } from './shape-geometry.mjs';
import { shapeSupported, paintShapeTile, paintShapePreview, createShapeOverlay } from './shape-renderer.mjs';
import { shapeMessage } from './shape-messages.mjs';
import { RulerEditor } from './rulers.mjs';
import { splitOutcome } from './ux-summary.mjs';
import { initDownloadDock } from './download-dock.mjs';
import { initWorkbenchDisclosures } from './workbench-disclosures.mjs';
import { previewRasterSize, previewGuidePositions } from './preview.mjs';
import {resolveLanguage, createTranslator, expandedLanguage, localizedMessage, isLocalizedMessage} from './localization.mjs';
import {fullCrop,normalizeCrop,fitCropRatio,setCropField,createCropPlan,planCroppedSplit} from './crop-geometry.mjs';
import {CropEditor} from './crop-editor.mjs';
import {cropMessage} from './crop-messages.mjs';

const $ = id => document.getElementById(id);
const language = document.documentElement.lang;
const lang = resolveLanguage(language);
const zh = lang === 'zh-CN';
const t = createTranslator(lang);
const cm=(key,values={})=>cropMessage(lang,key,values);
const previewCanvasLabel=$('preview-canvas').getAttribute?.('aria-label')||'';
initDownloadDock($('download-dock'));
initWorkbenchDisclosures();
const tileDownloadLabel = tile => tile.preset ? shapeMessage(lang,'downloadLabel',{index:tile.index,shape:shapeMessage(lang,tile.preset),width:tile.width,height:tile.height}) : t(`Download tile ${tile.index}, ${tile.width} by ${tile.height} pixels`, `下载第 ${tile.index} 片，${tile.width} × ${tile.height} 像素`, `${tile.index} 枚目をダウンロード、${tile.width} × ${tile.height} ピクセル`, `${tile.index}번 조각 다운로드, ${tile.width} × ${tile.height} 픽셀`);
let source = null, sourceName = 'sample-landscape', plan = null, revision = 0, inputRevision = 0, job = null, loading = false, taskId = 0, completedTask = -1;
let previewView = 'all';
let previewRaster = null;
let draftCrop=null, appliedCrop=null, cropPreset='free', returnMode='grid', cropDragging=false;
const invalidCropFields=new Set();
const sourceSize=()=>({width:source?.width||1800,height:source?.height||1200});
const workSize=()=>appliedCrop||sourceSize();
const cropEditor=new CropEditor({overlay:$('crop-overlay'),size:sourceSize,message:cm,
  change:rect=>updateCropDraft(rect),
  dragChange:active=>{cropDragging=active;syncCropSummary();}
});
const shapesAvailable = shapeSupported();
let shapeGroup = 'complete';
const shapePresets = {complete:'triangle', crop:'circle'};
let encodingFamily = 'ordinary';
const encodingSettings = {ordinary:{format:$('format').value,quality:$('quality').value},shapes:{format:'png',quality:'92'}};

function syncSettings(mode) {
  const family = mode === 'shapes' ? 'shapes' : 'ordinary';
  if (family !== encodingFamily) {
    encodingSettings[encodingFamily] = {format:$('format').value,quality:$('quality').value};
    encodingFamily = family;
    $('format').value = encodingSettings[family].format;
    $('quality').value = encodingSettings[family].quality;
  }
  encodingSettings[family] = {format:$('format').value,quality:$('quality').value};
  $('quality-value').textContent = `${$('quality').value}%`;
  const group = $('shape-group').value;
  if (['complete','crop'].includes(group) && group !== shapeGroup) {
    shapeGroup = group;
    $('shape-preset').value = shapePresets[group];
  }
  const preset = $('shape-preset').value;
  if (SHAPE_PRESETS.includes(preset) && (['triangle','jigsaw'].includes(preset) ? 'complete' : 'crop') === shapeGroup) shapePresets[shapeGroup] = preset;
  else $('shape-preset').value = shapePresets[shapeGroup];
  for (const option of $('shape-preset').options) option.hidden = option.disabled = option.dataset.shapeGroup !== shapeGroup;
  const hint = shapeMessage(lang,shapeGroup === 'complete' ? 'completeHint' : 'cropHint');
  const help = document.querySelector('.preview-tools p[data-modes="shapes"]');
  if (help) help.textContent = shapesAvailable ? hint : shapeMessage(lang,'unsupported');
  $('shape-format-note').hidden = mode !== 'shapes' || $('format').value !== 'jpg';
  $('shape-format-note').textContent = mode === 'shapes' && $('format').value === 'jpg'
    ? shapeMessage(lang,'jpgHint') + (shapeGroup === 'complete' ? ' ' + shapeMessage(lang,'jpgReassemblyHint') : '') : '';
}

function shapePlanningError(error) {
  if (error.code === 'UNSUPPORTED') return shapeMessage(lang,'unsupported');
  if (error.code === 'SHAPE_TILE_LIMIT') return shapeMessage(lang,'tooMany',{count:error.details.count});
  if (error.code === 'SHAPE_CELL_SIZE') return shapeMessage(lang,'tooSmall',{min:error.details.minSize});
  if (error.code === 'SHAPE_JIGSAW_MIN') return shapeMessage(lang,'jigsawMinimum');
  return shapeMessage(lang,'invalidSettings');
}

const rulers = new RulerEditor({overlay:$('ruler-overlay'),list:$('ruler-list'),size:workSize,change:()=>{revision++;update();},lang});
const options = () => ({ mode: $('mode').value, rows: +$('rows').value, columns: +$('columns').value, pieces: +$('pieces').value, tileWidth: +$('tile-width').value, tileHeight: +$('tile-height').value, ratio: $('ratio').value, ...rulers.cuts });
const emit = (name, extra = {}) => document.dispatchEvent(new CustomEvent('imagesplit:task', { detail: { version: 1, name, taskId, tool:'split', mode: $('mode').value, ...($('mode').value==='shapes'?{shape_preset:shapePresets[shapeGroup]}:{}), ...extra } }));
function completed(extra) {if(completedTask!==taskId){completedTask=taskId;emit('result_ready',extra);}}

function status(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}

function downloadLabel(){return $('mode').value==='crop'?cm('download',{format:$('format').value.toUpperCase()}):t('Download all as ZIP', '下载全部 ZIP', 'ZIP で一括ダウンロード', '전체 ZIP 다운로드');}
function resetCropState(){
  draftCrop=fullCrop(source.width,source.height);appliedCrop=null;cropPreset='free';cropDragging=false;
  $('crop-ratio').value='free';clearCropErrors();
}
function clearCropErrors(){
  invalidCropFields.clear();
  for(const field of ['x','y','width','height'])$('crop-'+field).setCustomValidity('');
}
function syncCropSummary(){
  const cropping=$('mode').value==='crop';
  $('download').textContent=downloadLabel();
  $('crop-apply').disabled=!source||loading||cropDragging||invalidCropFields.size>0;
  $('crop-reset').disabled=!source||loading;
  $('crop-ratio').disabled=!source||loading;
  for(const field of ['x','y','width','height'])$('crop-'+field).disabled=!source||loading;
  $('applied-crop').hidden=!appliedCrop;
  if(appliedCrop)$('applied-crop-label').textContent=cm('applied',appliedCrop);
  if(!cropping||!source||loading)return;
  const rect=draftCrop||fullCrop(source.width,source.height);
  $('crop-summary').textContent=cm('editing',rect);
  $('crop-summary').setAttribute('aria-live',cropDragging?'off':'polite');
  $('download-summary').setAttribute('aria-live',cropDragging?'off':'polite');
  $('download-summary').textContent=cm('summary',{...rect,format:$('format').value.toUpperCase()});
  $('output-info').textContent=`${rect.width} × ${rect.height} px · ${$('format').value.toUpperCase()}`;
  $('download').disabled=!plan||cropDragging||invalidCropFields.size>0||!!job;
  for(const field of ['x','y','width','height']){
    const input=$('crop-'+field);
    input.max=field==='x'?source.width-1:field==='y'?source.height-1:source[field];
    if(document.activeElement!==input&&!invalidCropFields.has(field))input.value=rect[field];
  }
}
function updateCropDraft(rect,{syncEditor=false,clearErrors=true}={}){
  if(!source||loading)return;
  revision++;cancel(true);
  draftCrop=normalizeCrop(rect,sourceSize());
  if(clearErrors)clearCropErrors();
  plan=createCropPlan(source.width,source.height,draftCrop);
  if(syncEditor)cropEditor.set(draftCrop,cropPreset);
  syncCropSummary();
  status(cm('editing',draftCrop));
}
function switchMode(next){
  cropEditor.cancelDrag();
  const previous=$('mode').value;
  if(next==='crop'&&previous!=='crop')returnMode=previous;
  $('mode').value=next;revision++;update();
  if(next==='ruler') revealWorkspace();
}

// Keep the preview and line controls together, even when the user picked
// Custom cuts before choosing a file. Never move the page during a drag.
function revealWorkspace(){
  if(!source){ $('choose').scrollIntoView({block:'nearest'}); return; }
  const stage=$('preview-stage').getBoundingClientRect?.();
  if(!stage)return;
  const custom=$('mode').value==='ruler';
  const mobile=window.matchMedia('(max-width:700px)').matches;
  if(!mobile && !custom)return;
  // The file / export dock is fixed at the bottom only on phones.
  let first=mobile ? document.querySelector('.preview-mode-bar') : $('download-dock');
  const bottom=mobile ? $('download-dock').getBoundingClientRect().top : window.innerHeight;
  // Prefer all eight modes. On a very short viewport keep the cut handles visible.
  if(mobile && custom && stage.top-first.getBoundingClientRect().top+150>bottom-64)
    first=$('quick-cuts');
  if(first.getBoundingClientRect().top < (mobile?57:0) || stage.bottom>bottom)
    first.scrollIntoView({block:'start'});
}
function applyCrop(){
  if(!source||loading||cropDragging||invalidCropFields.size)return;
  const rect=normalizeCrop(draftCrop,sourceSize());
  const old=appliedCrop||fullCrop(source.width,source.height);
  const changed=['x','y','width','height'].some(key=>old[key]!==rect[key]);
  const hadCuts=rulers.cuts.xCuts.length||rulers.cuts.yCuts.length||rulers.history.length;
  appliedCrop=rect.x===0&&rect.y===0&&rect.width===source.width&&rect.height===source.height?null:rect;
  if(changed)rulers.clear(false);
  switchMode(returnMode);
  if(changed&&hadCuts)announceCutReset();
}
function announceCutReset(){
  const invalid=!plan;
  status((invalid?$('status').textContent+' ':'')+cm('cutsReset'),invalid);
}
function restoreCrop(){
  if(!source||loading)return;
  cropEditor.cancelDrag();
  const hadCuts=rulers.cuts.xCuts.length||rulers.cuts.yCuts.length||rulers.history.length;
  resetCropState();rulers.clear(false);revision++;update();
  if(hadCuts)announceCutReset();
}
function cropFieldInput(event){
  if(!source||loading||$('mode').value!=='crop')return;
  const input=event.target,field=input.id.slice(5),value=Number(input.value);
  try{
    if(input.value===''||!Number.isInteger(value)||value<(field==='x'||field==='y'?0:1)||value>(field==='x'?source.width-1:field==='y'?source.height-1:source[field]))throw new Error('invalid');
    const rect=setCropField(draftCrop,field,value,sourceSize(),cropPreset);
    invalidCropFields.delete(field);input.setCustomValidity('');
    updateCropDraft(rect,{syncEditor:true,clearErrors:false});
    if(event.type==='change')input.value=rect[field];
  }catch(error){
    revision++;cancel(true);invalidCropFields.add(field);
    input.setCustomValidity(cm(error.code==='CROP_RATIO'?'ratioTooSmall':'invalid'));
    syncCropSummary();
  }
}

// Planner errors remain language-neutral in core; translate only the displayed text.
function planningError(message) {
  if (lang === 'en') return message;
  if (expandedLanguage(lang)) {
    const range = /^(Width|Height|Rows|Columns|Pieces|Tile width|Tile height|Slides|Edge|Cut): (.+)$/.exec(message);
    if (range) return localizedMessage(lang,'Use a whole number for {field}: {range}.',{field:localizedMessage(lang,range[1]),range:range[2]});
    try { return localizedMessage(lang,message); }
    catch { return t('Invalid settings. Use fewer tiles or larger tile dimensions.'); }
  }
  if (zh) return `设置无效：${message}。请减少切片数量或增大块尺寸。`;
  const fields = {
    Width:['画像の幅','이미지 너비'], Height:['画像の高さ','이미지 높이'],
    Rows:['行数','행 수'], Columns:['列数','열 수'], Pieces:['分割数','분할 수'],
    'Tile width':['各画像の幅','조각 너비'], 'Tile height':['各画像の高さ','조각 높이'],
    Slides:['スライド数','슬라이드 수'], Edge:['辺の長さ','변 길이'], Cut:['分割線の位置','분할선 위치']
  };
  const range = /^(Width|Height|Rows|Columns|Pieces|Tile width|Tile height|Slides|Edge|Cut): (.+)$/.exec(message);
  if (range) return lang === 'ja'
    ? `${fields[range[1]][0]}を ${range[2]} の整数で指定してください。`
    : `${fields[range[1]][1]}에 ${range[2]} 범위의 정수를 입력해 주세요.`;
  const errors = {
    'Image exceeds 40 megapixels':['画像は 4,000 万画素以下にしてください。','4,000만 화소 이하의 이미지를 사용해 주세요.'],
    'Unknown aspect ratio':['スライドの縦横比を選び直してください。','슬라이드 비율을 다시 선택해 주세요.'],
    'Image too small for these slides':['このスライド数と縦横比では画像が小さすぎます。スライド数を減らすか、縦横比を変更してください。','이 슬라이드 수와 비율에는 이미지가 너무 작습니다. 슬라이드 수를 줄이거나 비율을 변경해 주세요.'],
    'Unknown split mode':['分割方法を選び直してください。','분할 방식을 다시 선택해 주세요.'],
    'Maximum 400 tiles. Use fewer cuts or larger tiles.':['分割は最大 400 枚です。分割数を減らすか、各画像のサイズを大きくしてください。','최대 400개로 분할할 수 있습니다. 분할 수를 줄이거나 조각 크기를 늘려 주세요.'],
    'Cuts must have different coordinates':['分割線はそれぞれ異なる位置に設定してください。','각 분할선을 서로 다른 위치에 설정해 주세요.']
  };
  return errors[message]?.[lang === 'ja' ? 0 : 1] || t('Invalid settings. Use fewer tiles or larger tile dimensions.','设置无效，请减少片数或增大块尺寸。','設定を確認してください。分割数を減らすか、各画像のサイズを大きくしてください。','설정을 확인해 주세요. 분할 수를 줄이거나 조각 크기를 늘려 주세요.');
}

function exportError(error) {
  const message = error?.message;
  if (lang === 'en' || zh) return message || t('Export failed. Try fewer tiles or a smaller image.','导出失败，请减少片数或选择较小图片。','書き出しに失敗しました。分割数を減らすか、小さい画像を選んでください。','내보내기에 실패했습니다. 분할 수를 줄이거나 더 작은 이미지를 선택해 주세요.');
  if (expandedLanguage(lang) && isLocalizedMessage(lang,message)) return message;
  // Native browser errors are not shown verbatim in the localized workbench.
  if (!expandedLanguage(lang) && message && /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(message)) return message;
  return t('Export failed. Try fewer tiles or a smaller image.','导出失败，请减少片数或选择较小图片。','書き出しに失敗しました。分割数を減らすか、小さい画像を選んでください。','내보내기에 실패했습니다. 분할 수를 줄이거나 더 작은 이미지를 선택해 주세요.');
}

function cancel(silent = false) {
  if (!job) return;
  job.cancelled = true;
  job = null;
  $('cancel').hidden = true;
  $('progress').hidden = true;
  $('download').disabled = !plan || loading || cropDragging || invalidCropFields.size>0;
  $('download').textContent = downloadLabel();
  emit('task_cancelled');
  if (!silent) status(t('Export cancelled. Your image and settings are still here.', '已取消导出，图片和设置已保留。', '書き出しをキャンセルしました。画像と設定は保持されています。', '내보내기를 취소했습니다. 이미지와 설정은 유지됩니다.'));
}

function release(image) { if (image?.close) image.close(); }

async function decode(file) {
  if (file.size > LIMITS.bytes) throw new Error(t('This file is over 20 MB. Choose a smaller image.', '图片超过 20 MB，请选择较小的文件。', 'ファイルが 20 MB を超えています。小さい画像を選んでください。', '파일이 20 MB를 초과합니다. 더 작은 이미지를 선택해 주세요.'));
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error(t('Choose a PNG, JPG, or WebP image. GIF, SVG and HEIC are not supported.', '请选择 PNG、JPG 或 WebP 图片。暂不支持 GIF、SVG 和 HEIC。', 'PNG、JPG、WebP の画像を選んでください。GIF、SVG、HEIC には対応していません。', 'PNG, JPG 또는 WebP 이미지를 선택해 주세요. GIF, SVG, HEIC는 지원하지 않습니다.'));
  let img;
  try {
    if ('createImageBitmap' in window) img = await createImageBitmap(file);
    else {
      img = new Image();
      const url = URL.createObjectURL(file);
      try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
    }
  } catch {
    throw new Error(t('This image could not be opened. It may be damaged. Try another PNG, JPG or WebP file.', '无法打开这张图片，文件可能已损坏。请换一张 PNG、JPG 或 WebP 图片。', '画像を開けませんでした。ファイルが破損している可能性があります。別の PNG、JPG、WebP 画像を選んでください。', '이미지를 열 수 없습니다. 파일이 손상되었을 수 있습니다. 다른 PNG, JPG 또는 WebP 이미지를 선택해 주세요.'));
  }
  const width = img.width, height = img.height;
  if (width * height > LIMITS.pixels || width > LIMITS.edge || height > LIMITS.edge) {
    release(img);
    throw new Error(t('Use an image up to 40 megapixels and 32,767 pixels per side.', '请使用不超过 4000 万像素、单边不超过 32767 像素的图片。', '4,000 万画素以下、各辺 32,767 ピクセル以下の画像を使ってください。', '4,000만 화소 이하이며 각 변이 32,767픽셀 이하인 이미지를 사용해 주세요.'));
  }
  return img;
}

async function load(file) {
  if (!file) return;
  cropEditor.cancelDrag();cropEditor.show(false);
  cancel(true);
  const ticket = ++inputRevision; revision++;
  loading = true;
  $('download').disabled = true;
  $('download-summary').textContent = '';
  // Keep the accepted image and cuts until the replacement is fully decoded.
  if (!source) $('image-info').textContent = t('Reading image…', '正在读取图片…', '画像を読み込み中…', '이미지를 읽는 중…');
  status(t('Reading image on your device…', '正在本机读取图片…', 'お使いの端末で画像を読み込み中…', '기기에서 이미지를 읽는 중…'));
  try {
    const img = await decode(file);
    if (ticket !== inputRevision) { release(img); return; }
    release(source);
    source = img; sourceName = file.name;
    resetCropState();
    previewView = 'all';
    rulers.clear(false); taskId++; emit('task_start');
    $('file-name').textContent = file.name;
    $('sample-label').hidden = true;
    loading = false;
    update();
    $('preview-stage').scrollTop = 0;
    revealWorkspace();
  } catch (error) {
    if (ticket !== inputRevision) return;
    loading = false;
    update();
    if (!source) {
      $('image-info').textContent = t('No image loaded', '尚未加载图片', '画像が選択されていません', '선택한 이미지가 없습니다');
      $('file-name').textContent = t('Choose another image to continue', '请选择其他图片继续', '別の画像を選んで続けてください', '다른 이미지를 선택해 주세요');
    }
    const kept = source ? t(' Your previous image and settings are still here.', ' 原图片和切分设置已保留。', ' 元の画像と分割設定は保持されています。', ' 기존 이미지와 분할 설정은 유지됩니다.') : '';
    status((error.message || t('This image could not be opened. Try another file.', '无法打开这张图片，请换一个文件。', '画像を開けませんでした。別のファイルを選んでください。', '이미지를 열 수 없습니다. 다른 파일을 선택해 주세요.')) + kept, true);
    emit('task_failed', { reason: 'input' });
  }
}

async function sample() {
  cropEditor.cancelDrag();cropEditor.show(false);
  cancel(true);
  const ticket = ++inputRevision; revision++;
  loading = true; $('download').disabled = true;
  $('download-summary').textContent = '';
  if (!source) $('image-info').textContent = t('Reading image…', '正在读取图片…', '画像を読み込み中…', '이미지를 읽는 중…');
  status(t('Loading sample on your device…', '正在本机加载示例…', 'お使いの端末でサンプルを読み込み中…', '기기에서 예제 이미지를 불러오는 중…'));
  try {
    const img = new Image(); img.src = '/sample-lake.jpg'; await img.decode();
    if (ticket !== inputRevision) { release(img); return; }
    release(source); source = img; sourceName = 'sample-landscape'; loading = false;
    resetCropState();
    previewView = 'all';
    rulers.clear(false); taskId++; emit('task_start',{sample:true});
    $('file-name').textContent = t('Sample landscape', '示例风景', '風景のサンプル', '풍경 예제');
    $('sample-label').hidden = false;
    update();
    $('preview-stage').scrollTop = 0;
    revealWorkspace();
  } catch {
    if (ticket !== inputRevision) return;
    loading = false;
    update();
    if (!source) $('image-info').textContent = t('No image loaded', '尚未加载图片', '画像が選択されていません', '선택한 이미지가 없습니다');
    const kept = source ? t(' Your previous image and settings are still here.', ' 原图片和切分设置已保留。', ' 元の画像と分割設定は保持されています。', ' 기존 이미지와 분할 설정은 유지됩니다.') : '';
    status(t('Sample unavailable. Choose your own image to start.', '示例加载失败，请选择自己的图片开始。', 'サンプルを読み込めませんでした。お持ちの画像を選んでください。', '예제 이미지를 불러올 수 없습니다. 직접 이미지를 선택해 주세요.') + kept, true);
  }
}

function drawCanvas(canvas, tile, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(tile.width, tile.height));
  canvas.width = Math.max(1, Math.round(tile.width * scale));
  canvas.height = Math.max(1, Math.round(tile.height * scale));
  const origin=plan.sourceOrigin||{x:0,y:0};
  canvas.getContext('2d').drawImage(source, tile.x+origin.x, tile.y+origin.y, tile.width, tile.height, 0, 0, canvas.width, canvas.height);
}

function syncPreviewHint() {
  const stage = $('preview-stage');
  $('preview-scroll-hint').hidden = !source || stage.scrollHeight <= stage.clientHeight + 1;
}

function applyPreviewView(resetScroll = false) {
  const stage = $('preview-stage');
  stage.dataset.view = previewView;
  $('preview-width').setAttribute('aria-pressed', previewView === 'width');
  $('preview-all').setAttribute('aria-pressed', previewView === 'all');
  if (resetScroll) stage.scrollTop = 0;
  syncPreviewHint();
}

function drawShapePreview() {
  const cropKey = `shapes:${plan.preset}:${plan.rows}:${plan.columns}:${plan.crop.width}:${plan.crop.height}:${plan.sourceOrigin.x}:${plan.sourceOrigin.y}:${$('format').value}`;
  if (previewRaster?.source !== source || previewRaster.cropKey !== cropKey) {
    paintShapePreview($('preview-canvas'),source,plan,$('format').value,previewRasterSize(plan.crop.width,plan.crop.height));
    previewRaster = {source,cropKey};
  }
  $('preview').style.setProperty('--preview-ratio',plan.crop.width/plan.crop.height);
  $('preview').style.maxWidth = `${plan.crop.width}px`;
  applyPreviewView();
}

function drawPreview(tile,origin=plan.sourceOrigin||{x:0,y:0}) {
  const cropKey = `${tile.x+origin.x},${tile.y+origin.y},${tile.width},${tile.height}`;
  // Moving cuts changes overlays, not the image beneath them.
  if (previewRaster?.source !== source || previewRaster.cropKey !== cropKey) {
    const canvas = $('preview-canvas'), size = previewRasterSize(tile.width, tile.height);
    canvas.width = size.width; canvas.height = size.height;
    canvas.getContext('2d').drawImage(source, tile.x+origin.x, tile.y+origin.y, tile.width, tile.height, 0, 0, size.width, size.height);
    previewRaster = {source, cropKey};
  }
  $('preview').style.setProperty('--preview-ratio', tile.width / tile.height);
  $('preview').style.maxWidth = `${tile.width}px`;
  applyPreviewView();
}

function drawGuides() {
  const guides = $('preview-guides');
  guides.dataset.mode = $('mode').value;
  guides.replaceChildren();
  const positions = previewGuidePositions(plan);
  for (const [axis, coordinates] of Object.entries(positions)) {
    for (const position of coordinates) {
      const line = document.createElement('div');
      line.className = `guide-line guide-${axis}`;
      line.style[axis === 'vertical' ? 'left' : 'top'] = `${position}%`;
      guides.append(line);
    }
  }
}

function update() {
  $('drop-zone').classList.toggle('has-image', !!source);
  $('download-dock').dataset.active = String(!!source);
  $('preview-stage').hidden = !source;
  $('choose').textContent = source ? t('Choose another image', '更换图片', '画像を変更', '이미지 변경') : t('Choose image', '选择图片', '画像を選択', '이미지 선택');
  cancel(true);
  const mode = $('mode').value;
  $('drop-zone').dataset.mode=mode;
  $('results').hidden=mode==='crop';
  $('line-colors').hidden=mode==='crop';
  $('cut-lines').hidden=mode==='crop';
  $('preview-canvas').setAttribute('aria-label',mode==='crop'?cm('selection'):previewCanvasLabel);
  $('download-summary').setAttribute('aria-live','polite');
  cropEditor.show(mode==='crop'&&!!source&&!loading);
  syncSettings(mode);
  document.querySelectorAll('[data-mode]').forEach(button=>{button.setAttribute('aria-pressed',button.dataset.mode===mode);if(button.dataset.mode==='shapes'){button.disabled=!shapesAvailable;if(!shapesAvailable)button.title=shapeMessage(lang,'unsupported');}});
  document.querySelectorAll('[data-preset]').forEach(button=>button.setAttribute('aria-pressed',['grid','shapes'].includes(mode)&&button.dataset.preset===`${$('rows').value}x${$('columns').value}`));
  $('pieces').max = mode==='carousel' ? 20 : 200;
  $('ruler-overlay').hidden = mode !== 'ruler';
  $('quick-cuts').hidden = mode !== 'ruler' || !source;
  if(mode==='ruler'){
    $('quick-vertical').disabled = $('add-vertical').disabled = !source || loading || !rulers.canAdd('x');
    $('quick-horizontal').disabled = $('add-horizontal').disabled = !source || loading || !rulers.canAdd('y');
    $('quick-undo').disabled = $('undo-cuts').disabled = !rulers.history.length;
    $('clear-cuts').disabled = !rulers.lines.length;
  }
  document.querySelectorAll('[data-modes]').forEach(el => { el.hidden = !el.dataset.modes.split(' ').includes(mode); });
  $('quality-field').hidden = $('format').value === 'png';
  if (!source || loading) {
    $('download-summary').textContent = '';
    $('download').disabled = true;
    syncCropSummary();
    return;
  }
  try {
    if(mode==='shapes' && !shapesAvailable){const error=new Error('UNSUPPORTED');error.code='UNSUPPORTED';throw error;}
    plan = mode === 'crop' ? createCropPlan(source.width,source.height,draftCrop) : planCroppedSplit(source.width,source.height,{...options(),preset:shapePresets[shapeGroup]},appliedCrop);
    syncCropSummary();
    if(mode==='crop'){
      $('preview').hidden=false;
      drawPreview(fullCrop(source.width,source.height),{x:0,y:0});
      cropEditor.set(draftCrop,cropPreset);
      $('preview-guides').replaceChildren();$('cut-lines').replaceChildren();$('tiles').replaceChildren();
      $('image-info').textContent=`${source.width.toLocaleString()} × ${source.height.toLocaleString()} px`;
      $('tile-count').textContent=cm('mode');$('crop-note').textContent=cm('help');
      status(cm('editing',draftCrop));
      return;
    }
    $('shape-summary').textContent = mode === 'shapes' ? shapeMessage(lang,'pieceSummary',{cells:plan.rows*plan.columns,count:plan.tiles.length}) : '';
    $('image-info').textContent = `${source.width.toLocaleString()} × ${source.height.toLocaleString()} px`;
    $('tile-count').textContent = `${plan.tiles.length} ${t('tiles', '片', '枚', '개')}`;
    const widths = plan.tiles.map(x => x.width), heights = plan.tiles.map(x => x.height);
    const range = values => Math.min(...values) === Math.max(...values) ? Math.min(...values) : `${Math.min(...values)}–${Math.max(...values)}`;
    $('output-info').textContent = `${range(widths)} × ${range(heights)} px · ${$('format').value.toUpperCase()}`;
    $('crop-note').textContent = mode === 'shapes' ? shapeMessage(lang,plan.group==='complete'?'completeHint':'cropHint') : plan.cropped
      ? t(`Center crop: ${plan.crop.width} × ${plan.crop.height} px. The preview shows exactly what will be exported.`, `居中裁切：${plan.crop.width} × ${plan.crop.height} 像素。预览范围与导出一致。`, `中央でトリミング：${plan.crop.width} × ${plan.crop.height} px。プレビューの範囲で書き出します。`, `중앙 자르기: ${plan.crop.width} × ${plan.crop.height} px. 미리보기에 표시된 범위가 그대로 저장됩니다.`)
      : appliedCrop ? cm('applied',appliedCrop) : t('Full image kept. Edge tiles may differ by one pixel, or be smaller in pixel mode.', '保留完整图片。网格边缘最多相差 1 像素；固定像素模式保留较小的边缘块。', '画像全体を保持します。等分では端の画像が 1 ピクセル異なる場合があります。固定サイズでは端の画像が小さくなる場合があります。', '이미지 전체를 유지합니다. 균등 분할 시 가장자리 조각은 1픽셀 차이가 날 수 있으며, 고정 크기 분할에서는 더 작을 수 있습니다.');
    $('preview').hidden = false;
    if(mode==='shapes'){drawShapePreview();$('preview-guides').replaceChildren();}
    else {drawPreview(plan.crop);drawGuides();}
    rulers.render();
    const overlay = $('cut-lines'); overlay.replaceChildren();
    if(mode==='shapes') overlay.append(createShapeOverlay(plan,{labelFor:tileDownloadLabel,onDownload:exportOne}));
    else for (const tile of plan.tiles) {
      const block = document.createElement('button'); block.className = 'cut-cell'; block.type = 'button';
      block.setAttribute('aria-label', tileDownloadLabel(tile));
      block.title = tileDownloadLabel(tile);
      block.style.left = `${(tile.x - plan.crop.x) / plan.crop.width * 100}%`;
      block.style.top = `${(tile.y - plan.crop.y) / plan.crop.height * 100}%`;
      block.style.width = `${tile.width / plan.crop.width * 100}%`;
      block.style.height = `${tile.height / plan.crop.height * 100}%`;
      const number = document.createElement('b'); number.textContent = String(tile.index).padStart(2, '0');
      number.setAttribute('aria-hidden', 'true');
      const downloadIcon = document.createElement('span'); downloadIcon.className = 'cut-download';
      downloadIcon.textContent = '↓'; downloadIcon.setAttribute('aria-hidden', 'true');
      block.append(number, downloadIcon);
      block.addEventListener('click', () => exportOne(tile)); overlay.append(block);
    }
    const fragment = document.createDocumentFragment();
    // Thumbnails are bounded to avoid hundreds of expensive high-resolution canvases.
    for (const tile of plan.tiles) {
      const button = document.createElement('button'); button.className = 'tile';
      button.type = 'button';
      button.setAttribute('aria-label', tileDownloadLabel(tile));
      const canvas = document.createElement('canvas');
      if(mode==='shapes')paintShapeTile(canvas,source,tile,{format:$('format').value,maxSide:100,sourceOrigin:plan.sourceOrigin});
      else drawCanvas(canvas, tile, 100);
      canvas.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span'); label.textContent = `${String(tile.index).padStart(2, '0')} ↧`;
      const size = document.createElement('small'); size.textContent = `${tile.width} × ${tile.height}`;
      button.append(canvas, label, size); button.addEventListener('click', () => exportOne(tile)); fragment.append(button);
    }
    $('tiles').replaceChildren(fragment);
    // Describe the accepted rectangles, including shape output, rather than requested rows.
    $('download-summary').textContent = splitOutcome({count:plan.tiles.length,format:$('format').value},lang);
    $('download').disabled = false;
    status(t('Ready. Adjust the cuts or download your tiles.', '预览就绪，可以调整切线或下载图片。', 'プレビューの準備ができました。分割位置を調整するか、画像をダウンロードしてください。', '미리보기가 준비되었습니다. 분할선을 조정하거나 이미지를 다운로드하세요.'));
  } catch (error) {
    plan = null; $('download-summary').textContent = ''; $('download').disabled = true; $('tiles').replaceChildren(); $('cut-lines').replaceChildren(); $('preview-guides').replaceChildren();
    $('tile-count').textContent = '—'; $('output-info').textContent = '—';
    $('shape-summary').textContent = '';
    status(mode==='crop' ? cm(error.code==='CROP_RATIO'?'ratioTooSmall':'invalid') : mode==='shapes' ? shapePlanningError(error) : planningError(error.message), true);
  }
}

async function renderTile(tile, format, quality, image, origin={x:0,y:0}) {
  const canvas = document.createElement('canvas');
  try {
    canvas.width = tile.width; canvas.height = tile.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(t('Not enough memory. Try a smaller image.', '内存不足，请使用较小的图片。', 'メモリが不足しています。小さい画像を使ってください。', '메모리가 부족합니다. 더 작은 이미지를 사용해 주세요.'));
    if (tile.preset) paintShapeTile(canvas,image,tile,{format,sourceOrigin:origin});
    else {
      if (format === 'jpg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(image, tile.x+origin.x, tile.y+origin.y, tile.width, tile.height, 0, 0, tile.width, tile.height);
    }
    const mime = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, quality));
    if (!blob || blob.type !== mime) throw new Error(t('This format could not be exported. Try PNG or a smaller image.', '当前浏览器无法导出该格式，请选择 PNG 或较小的图片。', 'この形式で書き出せませんでした。PNG に変更するか、小さい画像を使ってください。', '이 형식으로 내보낼 수 없습니다. PNG로 변경하거나 더 작은 이미지를 사용해 주세요.'));
    return blob;
  } finally {
    // Encoding may still be reading the Canvas until toBlob settles.
    canvas.width = canvas.height = 1;
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function exportName(name,currentPlan) {
  if (currentPlan.mode !== 'shapes') return name;
  const suffix = `_${currentPlan.preset}`;
  // Keep the full preset within safeName's budget for both tile and ZIP names.
  return `${safeName(name).slice(0,70-suffix.length)}${suffix}`;
}

async function exportOne(tile) {
  if (loading || job || cropDragging || ($('mode').value==='crop'&&invalidCropFields.size) || !source || !plan?.tiles.includes(tile)) return;
  const ticket = revision, image = source, currentPlan = plan, name = exportName(sourceName,plan), format = $('format').value, quality = +$('quality').value / 100;
  const cropping=currentPlan.mode==='crop',current=cropping?{cancelled:false}:null;
  if(cropping){job=current;$('download').disabled=true;$('cancel').hidden=false;}
  try {
    const blob = await renderTile(tile, format, quality,image,currentPlan.sourceOrigin);
    if (ticket !== revision || image !== source || currentPlan !== plan || loading || current?.cancelled) return;
    completed({count:1,format});
    download(blob, cropping?`${safeName(sourceName).slice(0,65)}_crop.${format}`:tileName(name, tile, format));
    status(cropping?cm('downloaded'):t(`Tile ${tile.index} download requested.`, `已发起第 ${tile.index} 片下载。`, `${tile.index} 枚目のダウンロードを開始しました。`, `${tile.index}번 조각 다운로드를 시작했습니다.`));
    emit('export_requested', { count: 1, format });
  } catch (error) { if(ticket===revision){status(exportError(error), true); emit('task_failed', { reason: 'export' });} }
  finally{if(cropping&&job===current){job=null;$('cancel').hidden=true;syncCropSummary();}}
}

async function exportAll() {
  if (!source || !plan || job || loading) return;
  const current = { cancelled: false }, ticket = revision, image = source, currentPlan = plan; job = current;
  const stale = () => current.cancelled || ticket !== revision || image !== source || currentPlan !== plan || loading;
  const tiles = plan.tiles.slice(), format = $('format').value, name = exportName(sourceName,plan), quality = +$('quality').value / 100;
  $('download').disabled = true; $('cancel').hidden = false; $('progress').hidden = false;
  $('progress').max = tiles.length; $('progress').value = 0;
  const files = [];
  try {
    for (const tile of tiles) {
      if (stale()) return;
      const blob = await renderTile(tile, format, quality,image,currentPlan.sourceOrigin);
      if (stale()) return;
      const data = new Uint8Array(await blob.arrayBuffer());
      if (stale()) return;
      files.push({ name: tileName(name, tile, format), data });
      $('progress').value = tile.index;
      $('download').textContent = `${tile.index} / ${tiles.length}`;
      status(t(`Preparing tile ${tile.index} of ${tiles.length}…`, `正在生成第 ${tile.index} / ${tiles.length} 片…`, `${tiles.length} 枚中 ${tile.index} 枚目を生成中…`, `${tiles.length}개 중 ${tile.index}번째 조각을 생성하는 중…`));
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (stale()) return;
    const blob = makeZip(files);
    completed({count:tiles.length,format:'zip'});
    download(blob, `${safeName(name)}_${tiles.length}-tiles.zip`);
    status(t(`ZIP ready (${(blob.size / 1024 / 1024).toFixed(1)} MB). Your browser will save the download.`, `ZIP 已生成（${(blob.size / 1024 / 1024).toFixed(1)} MB），请查看浏览器下载列表。`, `ZIP を生成しました（${(blob.size / 1024 / 1024).toFixed(1)} MB）。ブラウザのダウンロード一覧をご確認ください。`, `ZIP 파일을 생성했습니다(${(blob.size / 1024 / 1024).toFixed(1)} MB). 브라우저의 다운로드 목록을 확인해 주세요.`));
    emit('export_requested', { count: tiles.length, format: 'zip' });
  } catch (error) {
    if (!stale()) { status(exportError(error), true); emit('task_failed', { reason: 'export' }); }
  } finally {
    files.length = 0;
    if (job === current) {
      job = null; $('cancel').hidden = true; $('progress').hidden = true;
      $('download').disabled = !plan || loading; $('download').textContent = t('Download all as ZIP', '下载全部 ZIP', 'ZIP で一括ダウンロード', '전체 ZIP 다운로드');
    }
  }
}

$('file').addEventListener('change', event => { load(event.target.files[0]); event.target.value = ''; });
$('choose').addEventListener('click', () => $('file').click());
$('sample-photo')?.addEventListener('click',()=>$('sample').click());
$('sample').addEventListener('click', sample);
$('download').addEventListener('click', ()=>$('mode').value==='crop'?exportOne(plan?.tiles[0]):exportAll());
$('cancel').addEventListener('click', () => {revision++;cancel();});
$('preview-width').addEventListener('click', () => { previewView = 'width'; applyPreviewView(true); });
$('preview-all').addEventListener('click', () => { previewView = 'all'; applyPreviewView(true); });
$('line-colors').addEventListener('change', event => {
  const input = event.target;
  if (input.name !== 'line-color' || !['auto', 'black', 'white', 'teal', 'yellow'].includes(input.value)) return;
  // Color is display-only: do not rebuild cuts or interrupt an export in progress.
  $('preview').dataset.lineColor = input.value;
});
if ('ResizeObserver' in window) {
  const previewObserver = new ResizeObserver(syncPreviewHint);
  previewObserver.observe($('preview-stage'));
  previewObserver.observe($('preview'));
} else window.addEventListener('resize', syncPreviewHint);
$('settings').addEventListener('input', event => { if(event.target.id?.startsWith('crop-'))return;revision++; update(); });
for(const id of ['shape-group','shape-preset']) $(id).addEventListener('change',()=>{revision++;update();});
$('settings').addEventListener('submit',event=>event.preventDefault());
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>switchMode(button.dataset.mode)));
$('crop-ratio').addEventListener('change',()=>{
  if(!source||loading)return;
  const previous=cropPreset;
  try{cropEditor.cancelDrag();const rect=fitCropRatio(draftCrop,sourceSize(),$('crop-ratio').value);cropPreset=$('crop-ratio').value;updateCropDraft(rect,{syncEditor:true});}
  catch(error){$('crop-ratio').value=previous;status(cm(error.code==='CROP_RATIO'?'ratioTooSmall':'invalid'),true);}
});
for(const field of ['x','y','width','height']){
  $('crop-'+field).addEventListener('input',cropFieldInput);
  $('crop-'+field).addEventListener('change',cropFieldInput);
}
$('crop-reset').addEventListener('click',()=>{if(!source||loading)return;cropEditor.cancelDrag();cropPreset='free';$('crop-ratio').value='free';updateCropDraft(fullCrop(source.width,source.height),{syncEditor:true});});
$('crop-cancel').addEventListener('click',()=>{cropEditor.cancelDrag();if(source){draftCrop={...(appliedCrop||fullCrop(source.width,source.height))};cropPreset='free';$('crop-ratio').value='free';clearCropErrors();}switchMode(returnMode);});
$('crop-apply').addEventListener('click',applyCrop);
$('crop-restore').addEventListener('click',restoreCrop);
function addCut(axis){
  if(!source || loading || !rulers.canAdd(axis))return;
  rulers.add(axis);
  // A tall image in Fit width may put the new horizontal cut off screen.
  if(axis==='y' && previewView==='width'){
    const stage=$('preview-stage'), line=rulers.lines.at(-1);
    const box=rulers.nodes.get(line.id).line.getBoundingClientRect();
    const view=stage.getBoundingClientRect();
    if(box.top<view.top || box.bottom>view.bottom)
      stage.scrollTop += (box.top+box.bottom-view.top-view.bottom)/2;
  }
}
for(const button of [$('add-vertical'),$('quick-vertical')])button.addEventListener('click',()=>addCut('x'));
for(const button of [$('add-horizontal'),$('quick-horizontal')])button.addEventListener('click',()=>addCut('y'));
$('quick-undo').addEventListener('click',()=>rulers.undo());
$('clear-cuts').addEventListener('click',()=>rulers.clear());
$('undo-cuts').addEventListener('click',()=>rulers.undo());
$('quality').addEventListener('input', () => { $('quality-value').textContent = `${$('quality').value}%`; });
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
  cropEditor.cancelDrag();
  const [rows, columns] = button.dataset.preset.split('x');
  if($('mode').value !== 'shapes') $('mode').value = 'grid'; $('rows').value = rows; $('columns').value = columns; revision++; update();
  if ('example' in button.dataset) {
    $('cut-preview').scrollIntoView({block:'start',behavior:'smooth'});
    $('cut-preview').focus({preventScroll:true});
  }
}));
const drop = $('drop-zone');
['dragenter', 'dragover'].forEach(name => drop.addEventListener(name, event => { event.preventDefault(); drop.classList.add('dragover'); }));
drop.addEventListener('dragleave', event => { if (!drop.contains(event.relatedTarget)) drop.classList.remove('dragover'); });
drop.addEventListener('drop', event => { event.preventDefault(); drop.classList.remove('dragover'); load(event.dataTransfer.files[0]); });
document.addEventListener('dragover', event => event.preventDefault());
document.addEventListener('drop', event => event.preventDefault());
document.addEventListener('paste',event=>{
  if (event.target.closest('input,textarea,[contenteditable="true"]')) return;
  const file=Array.from(event.clipboardData?.items||[]).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile();
  if(file){event.preventDefault();load(file);}
});
update();
