import {documents,renderDocuments,addLinks,updated} from './review-content/pages.mjs';
import {photoExample} from './photo-example.mjs';
import {mkdir,cp,writeFile,appendFile,readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pageLocales,pageLocale,pageTranslator,expandedLocalePacks} from './page-locales.mjs';
import {privacyBody,privacyUpdated} from './privacy-page.mjs';
import {shapeMessage} from '../public/shape-messages.mjs';
import {cropMessage} from '../public/crop-messages.mjs';
import {printPage,printPath} from './print-page.mjs';
import {printMessage} from '../public/print-messages.mjs';
import {siteHeader} from './site-header.mjs';
import {mergePage,mergePath} from './merge-page.mjs';
import {uxMessage} from '../public/ux-messages.mjs';
import {socialMeta,applicationGraph,schemaMarkup} from './social-meta.mjs';
const base='https://www.imagesplit.online';
const releaseDate=process.env.RELEASE_DATE || new Date().toISOString().slice(0,10);
const splitPreviewAlignment=await readFile(new URL('./review-content/split-preview-alignment.css',import.meta.url),'utf8');
await writeFile('public/runtime-locales.mjs', '// Generated from scripts/locales/*.json by npm run build.\nexport const runtimeLocales = '+JSON.stringify(Object.fromEntries(expandedLocalePacks.map(pack=>[pack.meta.lang,pack.runtime])),null,2)+';\n');
const analyticsKeys=['Analytics settings','Google Analytics uses cookies to measure visits and tool usage. You can turn analytics off here. Images and filenames stay on your device.','Turn off analytics','Turn on analytics','Privacy details'];
const analyticsLocales=Object.fromEntries(expandedLocalePacks.map(pack=>[pack.meta.lang,Object.fromEntries(analyticsKeys.map(key=>[key,pack.runtime[key]]))]));
const analyticsSource=await readFile('public/analytics.js','utf8');
await writeFile('public/analytics.js',analyticsSource.replace(/\/\* expanded-locales:start \*\/[\s\S]*?\/\* expanded-locales:end \*\//, '/* expanded-locales:start */'+JSON.stringify(analyticsLocales)+'/* expanded-locales:end */').replace(/\/\* localized-paths:start \*\/[\s\S]*?\/\* localized-paths:end \*\//, '/* localized-paths:start */'+JSON.stringify([...pageLocales.map(locale=>locale.path),...pageLocales.map(locale=>printPath(locale.path)),...pageLocales.map(locale=>mergePath(locale.path)),'/privacy/'])+'/* localized-paths:end */'));
const hash=createHash('sha256').update(await readFile('scripts/build-tools.mjs'));
hash.update(await readFile('scripts/page-locales.mjs'));
hash.update(await readFile('scripts/privacy-page.mjs'));
hash.update(await readFile('scripts/print-page.mjs'));
hash.update(await readFile('scripts/merge-page.mjs'));
hash.update(await readFile('scripts/site-header.mjs'));
hash.update(await readFile('scripts/social-meta.mjs'));
hash.update(await readFile('scripts/print-example.mjs'));
for(const name of (await readdir('scripts/locales')).sort())hash.update(await readFile(`scripts/locales/${name}`));
// Hash nested assets as well as their paths; self-hosted vendor files live in subdirectories.
async function hashTree(directory){
  for(const entry of (await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    const path=`${directory}/${entry.name}`;hash.update(path);
    if(entry.isDirectory())await hashTree(path);else if(entry.isFile())hash.update(await readFile(path));
  }
}
await hashTree('public');
await hashTree('scripts/review-content');
const version=hash.digest('hex').slice(0,10);
const logo='<img src="/favicon.svg" alt="" width="30" height="30">Image<span>Split</span>';
const icon=name=>`<svg viewBox="0 0 38 36" width="38" height="36" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="4" width="30" height="28" rx="2"/><path d="${({grid:'M14 4v28M24 4v28M4 13h30M4 23h30',crop:'M12 7v18h19M8 12h18v17',ruler:'M16 4v28M4 23h30',carousel:'M14 4v28M24 4v28M8 19l6-5 8 8 5-4 7 6',horizontal:'M4 13h30M4 23h30',vertical:'M14 4v28M24 4v28',pixels:'M18 4v28M4 18h30M4 28h30M28 4v28',shapes:'M7 26 17 9 27 26ZM23 13a6 6 0 1 1 0 12'})[name]}"/></svg>`;
const number=(id,label,value,min=1,max=32767)=>`<div><label for="${id}">${label}</label><input id="${id}" type="number" value="${value}" min="${min}" max="${max}"></div>`;
const pair=(a,b)=>`<div class="field-row">${a}<span aria-hidden="true">×</span>${b}</div>`;
const preset=(prefix,values)=>`<div class="presets">${values.map(v=>`<button type="button" data-${prefix}="${v}">${v.replace('x',' × ')}</button>`).join('')}</div>`;
const gridTemplates=values=>`<div class="presets template-grid">${values.map(v=>{const[rows,cols]=v.split('x').map(Number),gap=2,w=(32-gap*(cols-1))/cols,h=(32-gap*(rows-1))/rows;return `<button type="button" class="template-card" data-preset="${v}"><svg viewBox="0 0 40 40" width="32" height="32" fill="currentColor" aria-hidden="true">${Array.from({length:rows*cols},(_,i)=>`<rect x="${4+(i%cols)*(w+gap)}" y="${4+Math.floor(i/cols)*(h+gap)}" width="${w}" height="${h}" rx="1"/>`).join('')}</svg><span>${v.replace('x',' × ')}</span></button>`;}).join('')}</div>`;
const splitExampleFigure=cuts=>`<svg class="example-figure" viewBox="0 0 160 100" width="160" height="100" aria-hidden="true" focusable="false"><image href="/lake-preview.jpg" width="160" height="100" preserveAspectRatio="xMidYMid slice"/><path d="${cuts}" fill="none" stroke="#fff" stroke-width="2"/></svg>`;
const escapeHtml=value=>String(value).replace(/[&<>\"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[char]));
const htmlTranslator=lang=>{const translate=pageTranslator(lang);return (...args)=>escapeHtml(translate(...args));};
const formats=(id,t)=>`<label for="${id}">${t('File format','图片格式')}</label><select id="${id}"><option value="png">PNG · ${t('lossless','无损')}</option><option value="jpg">JPG · ${t('white background','白色背景')}</option><option value="webp">WebP · ${t('smaller file','更小文件')}</option></select>`;
function shell({lang='en',path='/',title,description,body,script,alternate=false,notFound=false}){
  const zh=lang.startsWith('zh'),merge=path==='/merger/';
  const locale=pageLocale(lang),t=alternate?htmlTranslator(lang):(en,cn)=>zh?cn:en;
  const raw=pageTranslator(lang);
  const header=alternate?siteHeader({locale,locales:pageLocales,current:'split',labels:{split:raw('Split image','分割图片'),print:printMessage(lang,'printNav'),merge:raw('Merge images','合并图片'),language:raw('Select language','选择语言')}}):`<header class="header"><a class="brand" href="/" aria-label="${t('ImageSplit home','ImageSplit 首页')}">${logo}</a><nav aria-label="${t('Tools','工具导航')}"><a href="${zh?'/zh/':'/'}">${t('Split image','分割图片')}</a><a href="${printPath(locale.path)}">${escapeHtml(printMessage(lang,'printNav'))}</a><a href="/merger/" ${merge?'aria-current="page"':''}>${t('Merge images','合并图片')}</a></nav><span class="header-note">Free · No signup</span></header>`;
  const escapedTitle=escapeHtml(title),escapedDescription=escapeHtml(description);
  const indexing=notFound?'<meta name="robots" content="noindex">':`<link rel="canonical" href="${base}${path}">`;
  let sharing='';
  if(!notFound){
    sharing=`<meta property="og:type" content="website"><meta property="og:title" content="${escapedTitle}"><meta property="og:description" content="${escapedDescription}"><meta property="og:url" content="${base}${path}">`;
    if(alternate){
      sharing+=`<meta property="og:locale" content="${locale.ogLocale}">`;
      sharing+=pageLocales.filter(option=>option.lang!==lang).map(option=>`<meta property="og:locale:alternate" content="${option.ogLocale}">`).join('');
      sharing+=socialMeta({title,description,imageAlt:raw('Image & cut preview','原图与切分预览')});
    }else{
      sharing+=`<meta property="og:site_name" content="ImageSplit"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escapedTitle}"><meta name="twitter:description" content="${escapedDescription}">`;
    }
  }
  const schema=alternate?{'@context':'https://schema.org','@graph':[
    {'@type':'WebSite','@id':base+'/#website',name:'ImageSplit',...(path==='/'?{alternateName:'imagesplit.online'}:{}),url:base+'/',inLanguage:pageLocales.map(value=>value.lang)},
    {'@type':'WebPage','@id':base+path+'#webpage',url:base+path,name:title,description,inLanguage:lang,isPartOf:{'@id':base+'/#website'},mainEntity:{'@id':base+path+'#application'}},
    {'@type':'WebApplication','@id':base+path+'#application',name:locale.applicationName,url:base+path,description,inLanguage:lang,applicationCategory:'MultimediaApplication',operatingSystem:'Any',browserRequirements:pageTranslator(lang)('Requires JavaScript and a browser with Canvas support','需要支持 JavaScript 和 Canvas 的浏览器'),isAccessibleForFree:true,offers:{'@type':'Offer',price:'0',priceCurrency:'USD'},featureList:[...locale.features,shapeMessage(lang,'complete'),shapeMessage(lang,'crop'),cropMessage(lang,'feature')]}
  ]}:merge?applicationGraph({path,lang,title,description,applicationName:'Image merger',browserRequirements:raw('Requires JavaScript and a browser with Canvas support','需要支持 JavaScript 和 Canvas 的浏览器'),languages:pageLocales.map(option=>option.lang)}):null;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#087e85"><title>${escapedTitle}</title><meta name="description" content="${escapedDescription}">${indexing}${alternate?pageLocales.map(option=>`<link rel="alternate" hreflang="${option.lang}" href="${base}${option.path}">`).join('')+`<link rel="alternate" hreflang="x-default" href="${base}/">`:''}${sharing}${schema?schemaMarkup(schema):''}<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/workbench.css?v=${version}">${alternate?`<link rel="stylesheet" href="/language-menu.css?v=${version}"><link rel="stylesheet" href="/preview-tiles.css?v=${version}"><link rel="stylesheet" href="/ux-workbench.css?v=${version}"><link rel="stylesheet" href="/crop.css?v=${version}"><script type="module" src="/language-menu.mjs?v=${version}"></script>`:''}${script?`<script type="module" src="/${script}?v=${version}"></script>`:''}</head><body><a class="skip" href="#main">${t('Skip to tool','跳转到工具')}</a>${header}${body}<footer><a class="brand small" href="${alternate?locale.path:'/'}">${logo}</a><span>${t('Split and combine images on your device.','本机切图与拼图，无需上传。')}</span><a href="/privacy/">${t('Privacy & terms','隐私与使用条款')}</a><a class="feedback-link" href="mailto:xiangpengcheng724@gmail.com"><span>${escapeHtml(shapeMessage(lang,'feedback'))}</span><span>xiangpengcheng724@gmail.com</span></a><small>© 2026 ImageSplit</small></footer></body></html>`;
}
function splitPage(lang='en'){
  const locale=pageLocale(lang),t=htmlTranslator(lang),sh=(key,values)=>escapeHtml(shapeMessage(lang,key,values)),cr=(key,values)=>escapeHtml(cropMessage(lang,key,values)),ux=(key,values)=>escapeHtml(uxMessage(lang,key,values));
  const englishHome=locale.path==='/';
  const translate=pageTranslator(lang);
  const title=englishHome
    ? 'Image Splitter Online — Grids & Custom Cuts | ImageSplit'
    : translate('Free Image Splitter Online — Grid & Custom Cuts | ImageSplit','在线图片分割工具 — 等分、九宫格与自定义切线 | ImageSplit');
  const description=englishHome
    ? 'Free online image splitter for equal parts, grids and custom cuts. Preview the tiles and download PNG, JPG, WebP or ZIP. Images stay on your device.'
    : translate('Split an image into equal parts, grids or custom pieces. Preview your cuts and download PNG, JPG, WebP or ZIP. Free, no signup, on-device processing.','免费在线分割图片，支持二等分、九宫格、自定义切线和长图切片。在同一工作区选择原图并预览，下载 PNG、JPG、WebP 或全部 ZIP，无需注册，图片不上传。');
  const heading=t('Image splitter online','在线图片分割工具');
  const intro=englishHome
    ? 'Use this free image splitter to make equal pieces, grids, or custom cuts. Preview the cuts and download one piece or a ZIP. No signup or uploads.'
    : t('Choose an image, set your cuts, then download the pieces. Free, with no signup.','选择图片，调整切分，下载切片。免费使用，无需注册。');
  const cutGuide=englishHome
    ? '<h3>Custom cuts and fixed-size tiles</h3><p>Place horizontal and vertical cuts at exact pixels for sprite sheets or uneven panels. To make fixed-size tiles, choose Fixed size and enter a width and height. With 600 × 600 px tiles, a 1300 × 600 px image gives two full tiles and one 100 × 600 px edge tile. All tiles stay at their original dimensions.</p>'
    : `<h3>${t('Custom image cuts','不等距切图')}</h3><p>${t('Place horizontal and vertical cuts at exact pixels. Useful for sprite sheets, panels or uneven sections.','在指定像素位置设置横竖切线，用于图集、分镜或不等宽的内容。')}</p>`;
  const carouselGuide=englishHome
    ? '<h3>Instagram carousels and long screenshots</h3><p>Make 2–20 slides from a panorama in Carousel mode. Choose square (1:1) or portrait (4:5), check the center crop in the preview, and download all slides as a ZIP. Your image stays on your device. Use Horizontal to cut a long screenshot into strips.</p>'
    : `<h3>${t('Panorama & screenshot slices','全景图与长截图')}</h3><p>${t('Turn a panorama into continuous carousel slides, or divide a long screenshot into readable strips.','将宽图切成连续轮播，或将长截图分成便于阅读的小图。')}</p>`;
  const modes=[['grid',t('Grid','网格等分'),t('Rows × columns','按行列切分')],['crop',cr('cropTool'),cr('modeHint')],['ruler',t('Custom cuts','自定义切线'),t('Drag to any pixel','精确像素定位')],['carousel',t('Carousel','轮播切片'),t('Continuous slides','连续画面')],['horizontal',t('Horizontal','横向切条'),t('Top to bottom','从上到下')],['vertical',t('Vertical','竖向切条'),t('Left to right','从左到右')],['pixels',t('Fixed size','固定像素'),t('Exact tile dimensions','指定每片尺寸')],['shapes',sh('mode'),`${sh('complete')} / ${sh('crop')}`]];
  const previewModes=`<div class="mode-bar preview-mode-bar" role="group" aria-label="${t('Split mode','分割方式')}">${modes.map(([mode,name,desc],i)=>`<button type="button" class="mode-card" data-mode="${mode}" form="settings" aria-pressed="${i===0}">${icon(mode)}<span><strong>${name}</strong><small>${desc}</small></span></button>`).join('')}</div>`;
  const hasRecent=lang==='en'||lang==='zh-CN';
  const recent=hasRecent?`<div id="split-recent" hidden><div class="button-pair"><button id="split-recent-restore" type="button" class="text-button" data-restored="${t('Settings restored. Choose an image to use them.','已恢复设置，可选择图片继续分割。')}">${t('Use last split settings','使用上次分割设置')}</button><button id="split-recent-clear" type="button" class="text-button" data-unavailable="${t('Browser storage is unavailable.','浏览器存储暂不可用。')}">${t('Clear saved settings','清除设置记录')}</button></div><p id="split-recent-status" class="hint" role="status"></p></div>`:'';
  const quickCuts=`<div id="quick-cuts" role="group" aria-label="${t('Custom cuts','自定义切线')}" hidden>
    <button type="button" id="quick-horizontal" aria-controls="ruler-overlay">＋ ${t('Horizontal','横线')}</button>
    <button type="button" id="quick-vertical" aria-controls="ruler-overlay">＋ ${t('Vertical','竖线')}</button>
    <button type="button" id="quick-undo" aria-label="${t('Undo','撤回')}" title="${t('Undo','撤回')}" disabled><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3"/></svg><span>${t('Undo','撤回')}</span></button>
  </div>`;
  const modeHelp={grid:t('Grid: split by rows and columns.','网格等分：按行数和列数切分。'),crop:cr('help'),ruler:t('Add a cut, then drag its amber handle or enter a pixel coordinate.','添加切线，拖动黄色手柄或输入像素坐标。'),carousel:t('Carousel: make continuous slides from left to right.','轮播切片：从左到右分成连续画面。'),horizontal:t('Horizontal: cut into strips from top to bottom.','横向切条：从上到下分成横条。'),vertical:t('Vertical: cut into strips from left to right.','竖向切条：从左到右分成竖条。'),pixels:t('Fixed size: set each tile’s width and height in pixels.','固定像素：设置每片的像素宽度和高度。'),shapes:sh('completeHint')};
  const lineColors=[['auto',t('Black & white','黑白双色')],['black',t('Black','黑色')],['white',t('White','白色')],['teal',t('Teal','青色')],['yellow',t('Yellow','黄色')]];
  const colorPicker=`<fieldset id="line-colors" class="line-colors"><legend class="sr-only">${t('Cut line color','切线颜色')}</legend><span class="line-color-label" aria-hidden="true">${t('Cut line color','切线颜色')}</span>${lineColors.map(([value,label])=>`<label class="line-color-choice" data-line-color="${value}" title="${label}"><input type="radio" name="line-color" value="${value}" aria-label="${label}"${value==='auto'?' checked':''}><i class="line-color-swatch" aria-hidden="true"></i><svg class="line-color-check" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 3 3 7-7"/></svg></label>`).join('')}</fieldset>`;
  const body=`<main id="main"><div class="tool-heading"><div><h1>${heading}</h1><p>${intro}</p></div><a class="related-tool" href="${mergePath(locale.path)}">${t('Need to combine images?','需要拼图？')}<span>${t('Open merger','合并图片')} ↗</span></a></div>


  <nav class="workbench-jumps" aria-label="${ux('workbenchSections')}"><a href="#cut-preview">${ux('preview')}</a><a href="#settings">${ux('settings')}</a><a href="#results" data-modes="grid ruler carousel horizontal vertical pixels shapes">${ux('results')}</a></nav>
  <section class="workspace split-workspace" aria-label="${t('Image splitter workbench','分割工作台')}">
  <section id="cut-preview" class="preview-panel" tabindex="-1"><div class="preview-heading preview-action-bar"><div><h2>${t('Image & cut preview','原图与切分预览')}</h2><span id="sample-label" class="badge" hidden>${t('SAMPLE','示例')}</span></div></div>${previewModes}${recent}<div id="drop-zone" class="source-workspace" role="region" aria-labelledby="source-title"><input id="file" type="file" accept="image/png,image/jpeg,image/webp" hidden><div class="source-picker">${photoExample(lang)}<div class="source-copy"><h2 id="source-title">${t('Drop an image into this area','将图片拖到这里')}</h2><p class="source-or">${t('or','或')}</p></div><div class="source-actions"><div id="download-dock" class="source-primary-actions download-dock" data-active="false"><p id="download-summary" class="dock-summary" aria-live="polite"></p><button id="choose" class="primary source-choose" type="button">${t('Choose image','选择图片')}</button><button id="download" class="primary download-button" type="button" aria-describedby="download-summary" disabled>↓ ${t('Download all as ZIP','下载全部 ZIP')}</button><div class="export-progress"><progress id="progress" aria-label="${t('Download all as ZIP','下载全部 ZIP')}" hidden></progress><button id="cancel" class="text-button" type="button" hidden>${t('Cancel export','取消导出')}</button></div><p id="status" class="status" role="status" aria-live="polite"></p></div><button id="sample" class="text-button" type="button">${t('Try sample','使用示例')}</button></div><p class="source-paste">${t('Or paste an image with ⌘ / Ctrl + V','也可按 ⌘ / Ctrl + V 粘贴图片')}</p><small class="source-formats">PNG, JPG, WebP · ${t('20 MB / 40 MP max · On-device, no uploads','最大 20 MB / 4000 万像素 · 本机处理，不上传')}</small></div><div class="preview-tools">${modes.map(([mode],i)=>`<p data-modes="${mode}" ${i?'hidden':''}>${modeHelp[mode]}</p>`).join('')}<a class="settings-shortcut" href="#settings" data-modes="ruler" hidden>${t('Add or adjust cuts','添加或调整切线')} ↓</a><a class="settings-shortcut" href="#settings" data-modes="grid crop carousel horizontal vertical pixels shapes">${t('Adjust settings','调整设置')} ↓</a></div><div class="preview-viewbar" role="group" aria-label="${t('Preview size','预览大小')}"><span id="crop-mode-label" data-modes="crop" hidden>${cr('selection')}</span><button id="preview-width" type="button" aria-pressed="false">${t('Fit width','适合宽度')}</button><button id="preview-all" type="button" aria-pressed="true">${t('Whole image','查看全图')}</button>${colorPicker}<span id="preview-scroll-hint" hidden>${t('Scroll to see the rest of the image','滚动查看图片其余部分')}</span></div>${quickCuts}<div id="preview-stage" hidden class="canvas-stage" data-view="all" tabindex="0" role="region" aria-label="${t('Scrollable image and cut preview','可滚动的图片与切线预览')}"><div class="board-label" aria-hidden="true"><span data-modes="grid ruler carousel horizontal vertical pixels shapes">${t('IMAGE / CUT LINES','原图 / 切线')}</span><span id="preview-crop-label" data-modes="crop" hidden>${cr('selection')}</span></div><div id="preview" class="preview" data-line-color="auto" hidden><canvas id="preview-canvas" role="img" aria-label="${t('Image with numbered cut lines','带编号切线的图片预览')}"></canvas><div id="preview-guides" class="preview-guides" aria-hidden="true"></div><div id="cut-lines" role="group" aria-label="${t('Click a numbered piece to download it.','点击带编号的切片即可单独下载。')}"></div><div id="ruler-overlay" class="ruler-overlay" hidden></div><div id="crop-overlay" class="crop-overlay" role="group" aria-label="${cr('selection')}" hidden></div></div></div><p class="hint preview-download-hint" data-modes="grid ruler carousel horizontal vertical pixels shapes">${t('Click a numbered piece to download it.','点击带编号的切片即可单独下载。')}</p><div class="preview-meta"><span id="file-name">${t('Sample landscape','示例风景')}</span><span id="image-info" class="mono">—</span><span id="tile-count" class="count">—</span></div><p id="crop-note" class="hint" data-modes="grid ruler carousel horizontal vertical pixels shapes"></p></div></section>
  <form id="settings" class="settings-panel" tabindex="-1"><div class="panel-heading"><h2>${t('Cut settings','切分设置')}</h2><span class="utility">${t('PIXEL PRECISE','像素级定位')}</span></div><input id="mode" type="hidden" value="grid">
  <div id="applied-crop" class="applied-crop" hidden><span id="applied-crop-label" aria-live="polite"></span><button id="crop-restore" type="button">${cr('restore')}</button></div>
  <div id="crop-controls" data-modes="crop" hidden>
    <label for="crop-ratio">${cr('ratio')}</label><select id="crop-ratio"><option value="free" selected>${cr('free')}</option><option value="original">${cr('original')}</option>${['1:1','4:3','3:4','16:9','9:16'].map(ratio=>`<option value="${ratio}">${ratio}</option>`).join('')}</select>
    <p id="crop-summary" class="hint" aria-live="polite">${cr('selection')}</p>
    <details class="crop-precise"><summary>${cr('precise')}</summary><div class="crop-fields">${['x','y','width','height'].map(field=>`<div><label for="crop-${field}">${cr(field)}</label><input id="crop-${field}" type="number" step="1" value="${['x','y'].includes(field)?0:1}" min="${['x','y'].includes(field)?0:1}" max="32767"></div>`).join('')}</div></details>
    <div class="button-pair quiet"><button id="crop-reset" type="button">${cr('reset')}</button><button id="crop-cancel" type="button">${cr('cancel')}</button></div><button id="crop-apply" type="button">${cr('apply')}</button>
  </div>
  <div id="shape-controls" data-modes="shapes" hidden>
    <label for="shape-group">${sh('groupLabel')}</label><select id="shape-group"><option value="complete" selected>${sh('complete')}</option><option value="crop">${sh('crop')}</option></select>
    <label for="shape-preset">${sh('presetLabel')}</label><select id="shape-preset">${['triangle','jigsaw','circle','heart','star','hexagon'].map(name=>`<option value="${name}" data-shape-group="${['triangle','jigsaw'].includes(name)?'complete':'crop'}"${name==='triangle'?' selected':''}${['triangle','jigsaw'].includes(name)?'':' hidden disabled'}>${sh(name)}</option>`).join('')}</select>
    <p id="shape-summary" class="hint" aria-live="polite">${sh('pieceSummary',{cells:6,count:12})}</p>
  </div>
  <div data-modes="grid shapes"><label>${t('Quick templates','快速模板')}</label><p class="hint">${t('Pick a grid, or set your own rows and columns below.','点击图形选择布局，也可在下方自定义行列。')}</p>${gridTemplates(['2x2','3x3','1x2'])}<details class="template-more" data-workbench-disclosure><summary>${t('Quick templates','快速模板')} +8</summary>${gridTemplates(['2x1','1x3','3x1','4x1','2x3','3x2','3x4','4x3'])}</details>${pair(number('rows',t('Rows','行数'),2,1,20),number('columns',t('Columns','列数'),3,1,20))}<p class="hint" data-modes="grid">${t('Equal sections, up to 20 × 20. Every edge pixel is kept.','最多 20 × 20 等分，不丢失边缘像素。')}</p></div>
  <div data-modes="ruler" hidden><p class="hint">${t('Add a cut, then drag its amber handle or enter a pixel coordinate.','添加切线，拖动黄色手柄或输入像素坐标。')}</p><div class="button-pair"><button type="button" id="add-horizontal">＋ ${t('Horizontal','横线')}</button><button type="button" id="add-vertical">＋ ${t('Vertical','竖线')}</button></div><div id="ruler-list" class="ruler-list"></div><div class="button-pair quiet"><button id="undo-cuts" type="button">↶ ${t('Undo','撤回')}</button><button id="clear-cuts" type="button">${t('Clear cuts','清空切线')}</button></div><p class="hint">${t('Arrow keys: 1 px · Shift: 10 px. Delete removes the focused cut. Up to 19 cuts per axis.','方向键微调 1 像素，Shift 加速至 10 像素。Delete 删除当前切线。每轴最多 19 条。')}</p></div>
  <div data-modes="vertical horizontal carousel" hidden>${number('pieces',t('Number of pieces','切片数量'),3,2,200)}</div>
  <div data-modes="pixels" hidden>${pair(number('tile-width',t('Width (px)','宽度（像素）'),600),number('tile-height',t('Height (px)','高度（像素）'),600))}<p class="hint">${t('Smaller edge pieces are kept. Maximum 400 pieces.','边缘不足一块也会保留，最多 400 片。')}</p></div>
  <div data-modes="carousel" hidden><label for="ratio">${t('Slide shape','轮播图比例')}</label><select id="ratio"><option value="original">${t('Keep the whole image','保留整张图片')}</option><option value="square">${t('Square 1:1 · center crop','正方形 1:1 · 居中裁切')}</option><option value="portrait">${t('Portrait 4:5 · center crop','竖图 4:5 · 居中裁切')}</option></select><p class="hint">${t('2–20 slides. Crop is shown in the preview; no stretching.','2–20 张。预览显示裁切范围，不拉伸。')}</p></div>
  <details class="output-settings output-disclosure" data-workbench-disclosure><summary>${t('Output','导出设置')}</summary>${formats('format',t)}<div id="quality-field" hidden><label for="quality">${t('Quality','质量')} <output id="quality-value">92%</output></label><input id="quality" type="range" min="30" max="100" value="92"></div><p class="hint">${t('PNG keeps transparency. JPG uses white behind transparent pixels.','PNG 保留透明背景，JPG 将透明部分变为白色。')}</p><p id="shape-format-note" class="hint" hidden>${sh('jpgHint')}</p></details></form><section id="results" class="results-panel" tabindex="-1"><div class="output-row"><h2>${t('Your pieces','切片结果')}</h2><span id="output-info" class="mono">—</span></div><p class="hint">${t('Click a piece to download it. Labels and cut lines are not included.','点击切片可单独下载，导出图片不含编号与切线。')}</p><div id="empty-results" class="empty-results"><strong>${t('Your pieces will appear here','切片将在这里显示')}</strong><p>${t('Choose an image, then use the numbered preview to check your layout before downloading.','选择图片后，预览会标出每一片的位置，可单张下载或下载全部 ZIP。')}</p></div><div id="tiles" class="tiles"></div></section></section>
  <p class="print-context">${englishHome?'Making a poster with a home printer?':ux('printContext')} <a href="${printPath(locale.path)}">${englishHome?'Print one image across multiple A4 pages':ux('printContextLink')} ↗</a></p>
  <noscript><p class="status error">${t('Enable JavaScript to use this on-device image tool.','请启用 JavaScript，以便在本机处理图片。')}</p></noscript>
  <section class="split-steps" aria-labelledby="split-steps-title"><h2 id="split-steps-title">${t('How to split an image online','如何在线分割图片')}</h2><ol><li><strong>${t('Choose your image','选择原图')}</strong><p>${t('Select, drop or paste a PNG, JPG or WebP image. The image appears in this workbench and stays on your device.','选择、拖入或粘贴 PNG、JPG、WebP 图片。原图会在同一工作区显示，内容不会上传。')}</p></li><li><strong>${t('Set the pieces','设置切分方式')}</strong><p>${t('Split into equal parts, a 3 × 3 grid, custom pixel cuts or strips. Check the numbered preview; carousel 1:1 and 4:5 modes use a center crop.','按行列等分、九宫格、自定义像素切线或长图切条，检查编号预览；轮播的 1:1 和 4:5 模式会居中裁切。')}</p></li><li><strong>${t('Download your pieces','下载切片')}</strong><p>${t('Download one piece or all pieces as a ZIP. Choose PNG, JPG or WebP; guide lines and labels are left out of your downloads.','单独下载切片，或一次下载全部 ZIP。可选 PNG、JPG、WebP，导出图片不含切线和编号。')}</p></li></ol></section>
  <section class="how"><h2>${t('Equal parts, grids and custom cut lines','图片等分、网格与自定义切线')}</h2><div class="use-grid"><article>${icon('grid')}<h3>${t('Image grids','图片网格')}</h3><p>${t('Split into 2, 3, 4 or 9 pieces, or set your own rows and columns. Odd-sized images keep every edge pixel.','分成 2、3、4 或 9 片，也能自定义行列。图片无法整除时仍保留边缘像素。')}</p></article><article>${icon('ruler')}${cutGuide}</article><article>${icon('carousel')}${carouselGuide}</article></div><div class="preset-examples" aria-label="${t('Grid examples','网格切分示例')}"><article>${splitExampleFigure('M80 0v100')}<h3>${t('Split an image in half','图片二等分')}</h3><p>${t('One row, two columns. A 1601 × 1001 image becomes 800 × 1001 and 801 × 1001 pieces.','1 行 2 列。1601 × 1001 的图片会分成 800 × 1001 和 801 × 1001 两片。')}</p><button type="button" data-preset="1x2" data-example>${t('Use 1 × 2 halves','应用 1 × 2 二等分')} ↑</button></article><article>${splitExampleFigure('M80 0v100M0 50h160')}<h3>${t('Four equal parts','四等分图片')}</h3><p>${t('Two rows, two columns. A 1600 × 1000 image becomes four 800 × 500 pieces.','2 行 2 列。1600 × 1000 的图片会分成 4 张 800 × 500 切片。')}</p><button type="button" data-preset="2x2" data-example>${t('Use 2 × 2 grid','应用 2 × 2 网格')} ↑</button></article><article>${splitExampleFigure('M53.3 0v100M106.7 0v100M0 33.3h160M0 66.7h160')}<h3>${t('Nine-piece image grid','九宫格切图')}</h3><p>${t('Three rows, three columns. A 1500 × 1500 image becomes nine 500 × 500 pieces.','3 行 3 列。1500 × 1500 的图片会分成 9 张 500 × 500 切片。')}</p><button type="button" data-preset="3x3" data-example>${t('Use 3 × 3 grid','应用 3 × 3 网格')} ↑</button></article></div><p class="hint example-note">${t('These layouts apply to your current image. Choose an image or try the sample first. The whole image is kept; if a grid cannot divide its dimensions evenly, pieces may differ by one pixel.','这些布局会应用于当前图片，请先选择图片或使用示例。网格切分保留完整图片；尺寸无法整除时，切片最多相差 1 像素。')}</p></section>
  <section class="faq faq-compact"><details class="help-disclosure"><summary class="help-toggle"><h2>${t('Image quality, limits and privacy','图片分割的画质、限制与隐私')}</h2><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="help-content">${[
    [t('How do I split an image?','如何分割图片？'),t('Choose, drop or paste an image. Select a mode, adjust the cuts and check the numbered preview. Download individual pieces or one ZIP. Files are ordered left to right, top to bottom.','选择、拖入或粘贴图片，选择模式并调整切线。点击切片单独下载，或下载全部 ZIP。文件按从左到右、从上到下排序。')],
    [t('Will image quality change?','画质会改变吗？'),t('Tiles keep their original pixel dimensions, with no upscaling. PNG export is lossless; JPG and WebP use your quality setting. Browser exports may change color profiles and remove metadata. Keep your originals.','切片保留原始像素尺寸，不放大。PNG 无损导出，JPG 与 WebP 使用所选质量。浏览器可能改变色彩配置、移除元数据，请保留原文件。')],
    [t('Are images uploaded?','图片会上传吗？'),t('No. Processing happens in your browser; images and filenames are not sent to a server. Closing or reloading the page clears working images, not your downloads.','不会。图片在浏览器内处理，内容和文件名不发送到服务器。关闭或刷新页面会清除工作区，不会删除已下载的图片。')],
    [t('What are the limits?','使用限制是什么？'),t('PNG, JPG and WebP; 20 MB per file, 40 megapixels and 32,767 pixels per side. Up to 400 tiles. Device memory may impose a lower practical limit. GIF animation, SVG, HEIC and BMP input are not supported.','支持 PNG、JPG、WebP。每张最大 20 MB、4000 万像素、单边 32767 像素，最多切成 400 片。实际可用上限受设备内存影响。暂不支持 GIF 动画、SVG、HEIC 和 BMP。')],
    [sh('mode'),`${sh('completeHint')} ${sh('cropHint')}`],
    [cr('faqQuestion'),cr('faqAnswer')]
  ].map(([q,a])=>`<article><h3>${q}</h3><p>${a}</p></article>`).join('')}</div></details></section></main>`;
  return shell({lang,path:locale.path,title,description,body,script:'app.mjs',alternate:true})
    .replace('</head>',`${hasRecent?`<script type="module" src="/split-recent.mjs?v=${version}"></script>`:''}<style id="split-preview-alignment">\n${splitPreviewAlignment}</style></head>`);
}
const pages=[...pageLocales.map(locale=>[locale.path==='/'?'index.html':`${locale.path.slice(1)}index.html`,splitPage(locale.lang)]),...pageLocales.map(locale=>[`${printPath(locale.path).slice(1)}index.html`,printPage({locale,locales:pageLocales,version})]), ...pageLocales.map(locale=>[mergePath(locale.path).slice(1)+'index.html',mergePage({locale,locales:pageLocales,version})]),['privacy/index.html',shell({path:'/privacy/',title:'Privacy Policy & Cookie Settings | ImageSplit',description:'How ImageSplit handles your files when you split images, combine photos or make an A4 PDF. Learn what usage data is collected and how to turn analytics off.',body:privacyBody})],['404.html',shell({path:'/404.html',notFound:true,title:'Page not found | ImageSplit',description:'This page could not be found.',body:'<main id="main" class="document"><p class="utility">404</p><h1>This page is missing.</h1><p>Choose a tool to continue.</p><ul><li><a href="/">Split an image</a></li><li><a href="/merger/">Merge images</a></li><li><a href="/split-image-for-printing/">Print an image on A4 sheets</a></li></ul></main>'})]];
pages.push(...renderDocuments(shell));
await cp('scripts/review-content/images','dist/guide-images',{recursive:true});
for (const photo of ['lake','mountain','valley']) {
  await cp('public/sample-'+photo+'.jpg','dist/guide-images/source-'+photo+'.jpg');
}
await mkdir('dist',{recursive:true});await cp('public','dist',{recursive:true});
for(const[path,html]of pages){
  await mkdir(`dist/${path.split('/').slice(0,-1).join('/')}`,{recursive:true});
  const adsenseVerification = path === 'index.html'
    ? '<meta name="google-adsense-account" content="ca-pub-3138333369192694">'
    : '';
  // The same consent bootstrap is present on every page; it sends nothing off-production.
  const output=addLinks(path,html).replace('<head>',`<head>${adsenseVerification}<script defer src="/analytics.js?v=${version}"></script>`);
  await writeFile(`dist/${path}`,output);
}
await writeFile('dist/robots.txt',`User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`);
// These are dates of substantive page edits, independent of the build or deployment date.
const sitemapPages = [
  ...pageLocales.map(locale => [locale.path, locale.path === '/' ? '2026-12-09' : '2026-11-26']),
  ...pageLocales.map(locale => [printPath(locale.path), '2026-11-26']),
  ...pageLocales.map(locale => [mergePath(locale.path), '2026-11-26']),
  ['/privacy/', privacyUpdated],
  ...documents.map(doc=>[doc.path,updated])
];
const sitemapEntries = sitemapPages.map(([path, modified]) =>
  `<url><loc>${base}${path}</loc><lastmod>${modified}</lastmod></url>`);
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapEntries.join('')}</urlset>`);
// Pages supports path redirects here, not source-host matching. Host canonicalization
// is configured in the account's ImageSplit-only Bulk Redirect list (see deployment report).
await writeFile('dist/_redirects',`/merger.html /merger/ 301\n/index.html / 301\n`);
await writeFile('dist/_headers',`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; script-src 'self' https://www.googletagmanager.com https://www.pvuv.ai; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://www.google-analytics.com; connect-src https://www.google-analytics.com https://region1.google-analytics.com https://in.pvuv.ai; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\n  Cache-Control: public, max-age=0, must-revalidate\n`);
// Prevent automatic HTML analytics injection on the site's own pages. Do not
// change the zone's managed robots policy or other account-wide settings.
await appendFile('dist/_headers',[...pageLocales.map(locale=>locale.path==='/'?'/':`${locale.path}*`),...pageLocales.map(locale=>`${printPath(locale.path)}*`),'/merger/*','/privacy/*','/guides/*','/contact/*','/about/*','/404.html'].map(path=>`${path}\n  Cache-Control: public, no-transform, max-age=0, must-revalidate\n`).join(''));
await writeFile('dist/version.json',JSON.stringify({version,released:releaseDate,eventVersion:1,measurementVersion:2}));
console.log(`Built ${pages.length} tool-first pages. Version ${version}`);
