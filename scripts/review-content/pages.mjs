import {cases} from './cases.mjs';

export const updated = '2026-12-17';
const tools = {
  split:['/', 'image splitter', 'Split images'],
  print:['/split-image-for-printing/', 'A4 print tool', 'Print a poster'],
  merge:['/merger/', 'image merger', 'Combine images']
};
const email = 'xiangpengcheng724@gmail.com';
const input = {
  lake:[['source-lake.jpg','Lake and cabin · 1,800 × 1,200']],
  screen:[['screen0.png','Mobile screenshot · 390 × 640']],
  screens:[['screen0.png','Upper screen · 390 × 640'],['screen1.png','Lower screen · 390 × 640']],
  pair:[['source-mountain.jpg','Mountain · 600 × 600'],['source-valley.jpg','Valley · 600 × 300']]
};
export const assets = [...cases.map(c=>c.id+'.jpg'),'screen0.png','screen1.png','source-lake.jpg','source-mountain.jpg','source-valley.jpg'];
const url = c => '/guides/'+c.slug+'/';
const link = c => '<a href="'+url(c)+'">'+c.title+'</a>';
const byTool = key => cases.filter(c=>c.tool===key);
const css = `<style>
.document.reader{max-width:832px;padding:clamp(24px,5vw,60px) 18px 72px;font-size:16px;line-height:1.65;overflow-wrap:anywhere}
.reader h1{font-size:clamp(28px,5vw,42px);line-height:1.12;letter-spacing:-.035em;margin:14px 0}
.reader h2{font-size:22px;line-height:1.3;margin:32px 0 10px}
.reader a{color:#07636a;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.reader p,.reader li{color:#394b61;margin:12px 0}
.reader ol,.reader ul{padding-left:24px}
.reader li::marker{font-weight:700;color:#07636a}
.reader .byline,.reader figcaption,.reader small{font-size:14px;color:#46596b}
.reader .action{display:inline-block;background:#08777d;color:white;padding:11px 18px;border-radius:8px;text-decoration:none;margin:6px 0}
.reader .action:hover{background:#075e64}
.reader figure{margin:20px 0;padding:clamp(10px,2vw,20px);background:white;border:1px solid var(--line);border-radius:14px}
.reader figure img{display:block;max-width:100%;height:auto;margin:auto}
.reader figcaption{margin-top:14px}
.reader .source{display:flex;gap:12px;flex-wrap:wrap}
.reader .source a{font-size:14px;display:flex;gap:10px;align-items:center;padding:6px 0}
.reader .source img{width:64px;height:58px;object-fit:contain}
.reader .entry{display:grid;grid-template-columns:clamp(66px,16vw,140px) minmax(0,1fr);align-items:center;gap:16px;padding:16px 0;border-bottom:1px solid #c8d3df;text-decoration:none}
.reader .entry img{width:100%;height:88px;object-fit:contain;background:#fff;border-radius:6px}
.reader .entry small{display:block;font-weight:400;margin-top:4px}
.reader .entry:hover strong{text-decoration:underline}
.reader .next{border-top:1px solid #c8d3df;margin-top:32px;padding-top:18px}
</style>`;
const date = '<time datetime="'+updated+'">17 December 2026</time>';
const main = body => '<main id="main" class="document reader">'+body+'</main>';

function guide(c) {
  const [path,tool]=tools[c.tool];
  const next=cases.find(item=>item.id===c.related);
  const sources=input[c.source].map(([file,label])=>
    `<a href="/guide-images/${file}" download><img src="/guide-images/${file}" alt="" loading="lazy">↓ ${label}</a>`).join('');
  return {
    path:url(c),title:c.title+' | ImageSplit',description:c.intro,
    body:main(`<article>
      <a href="/guides/">← All guides</a>
      <h1>${c.title}</h1><p class="byline">By <a href="/about/">ImageSplit</a> · Tested ${date}</p>
      <p>${c.intro}</p>
      <a class="action" href="${path}">Open the ${tool} →</a>
      <figure><img src="/guide-images/${c.id}.jpg" width="${c.size[0]}" height="${c.size[1]}" alt="${c.alt}">
      <figcaption>${c.setting}<br><strong>${c.result}</strong> · ${c.file}</figcaption></figure>
      <h2>Try the same files</h2><div class="source">${sources}</div>
      <ol>${c.steps.map(s=>'<li>'+s+'</li>').join('')}</ol>
      <h2>${c.detail}</h2><p>${c.note}</p>
      <h2>${c.snag}</h2><p>${c.fix}</p>
      <p class="next">Related guide · ${link(next)}</p>
      <p class="byline">Measured in Chrome with the files above. File sizes are rounded and may vary by browser. <a href="/contact/">Report a different result</a>.</p>
    </article>`)
  };
}

const index = main(`<h1>ImageSplit guides</h1>
<p>Start with the result you need. Each guide includes the source files, a screenshot of the preview and the dimensions we checked in the downloaded file.</p>
${Object.entries(tools).map(([key,[,,label]])=>`<section><h2>${label}</h2>${byTool(key).map(c=>`<a class="entry" href="${url(c)}"><img src="/guide-images/${c.id}.jpg" alt="" loading="lazy"><span><strong>${c.title}</strong><small>${c.result}</small></span></a>`).join('')}</section>`).join('')}`);

export const documents=[
  {path:'/guides/',title:'ImageSplit guides – Splitting, merging and A4 printing',description:'Follow eight worked examples with downloadable source images, cut settings, actual output dimensions and A4 page counts.',body:index},
  ...cases.map(guide),
  {path:'/about/',title:'About ImageSplit and how we test our tools',description:'Learn who maintains ImageSplit, how files are processed on your device and how we check image dimensions, tile order and printable PDFs.',body:main(`<h1>About ImageSplit</h1>
    <p>ImageSplit is an independently maintained browser tool. You can reach the site owner through the <a href="/contact/">contact page</a> about unexpected results or corrections.</p>
    <h2>Which tool should I use?</h2>
    <p>Use the <a href="/">image splitter</a> for separate image files such as carousel slides. For a picture that needs physical margins and overlapping paper edges, use the <a href="/split-image-for-printing/">A4 PDF tool</a>. To put screenshots or photos in one file, use the <a href="/merger/">image merger</a>.</p>
    <h2>How the examples were checked</h2>
    <p>For the <a href="/guides/">guides</a> we ran the tools in Chrome, opened the ZIP files, checked the dimensions of the saved images and counted PDF pages. For the PNG example we compared each decoded pixel with the corresponding region in the source. The poster measurements come from the PDF layout. Physical output depends on your printer and scaling settings.</p>
    <p>The examples use screenshots of this site and photographs of a <a href="https://images.unsplash.com/photo-1470770841072-f978cf4d019e">lake</a>, a <a href="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b">mountain</a> and a <a href="https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05">valley</a> from <a href="https://unsplash.com/license">Unsplash</a>.</p>
    <h2>Files and privacy</h2><p>Image processing runs on your device. Save the result before closing the tab. The site cannot recover your working images afterwards. Read about <a href="/privacy/">site traffic measurement, cookies and advertising</a>.</p>
    <p class="byline">Updated ${date}</p>`)},
  {path:'/contact/',title:'Contact ImageSplit – Report a problem or suggest a fix',description:'Send a bug report, guide correction or privacy question to ImageSplit. See which settings to include without sending private images.',body:main(`<h1>Contact ImageSplit</h1>
    <p>For a bug, a correction or a privacy question, email <a href="mailto:${email}">${email}</a>. You can write in English or Chinese.</p>
    <h2>Help reproduce a problem</h2><p>Copy these details into your message. Please leave out personal images, account details and confidential filenames.</p>
    <ul><li>Tool and page language</li><li>Device and browser</li><li>Source format and pixel dimensions</li><li>Settings you used</li><li>Expected result and what you got</li></ul>
    <p>For example, “A4 print, English, Chrome on Android. My 1,800 × 1,200 JPG produced two PDF pages with 10 mm margins. At 100% scale I measured 182 mm across the first image instead of 190 mm.” For printing issues, include the paper size and scale in the print dialog.</p>
    <a class="action" href="mailto:${email}?subject=ImageSplit%20feedback&amp;body=Tool%20and%20language%3A%20%0ADevice%20and%20browser%3A%20%0ASource%20size%3A%20%0ASettings%3A%20%0AExpected%3A%20%0AActual%3A%20">Open email template</a>
    <h2>Before sending</h2><p>Try the sample files in the <a href="/guides/">guides</a>. If they work, mention how your original differs. Your email client sends anything you attach. The tools themselves process images locally. See the <a href="/privacy/">privacy policy</a>.</p>`)}
];

export function renderDocuments(shell) {
  return documents.map(d=>[d.path.slice(1)+'index.html',shell(d)
    .replace('</head>',css+'</head>').replace('Skip to tool','Skip to content')]);
}

export function addLinks(file, html) {
  const tool=Object.keys(tools).find(key=>tools[key][0].slice(1)+'index.html'===file);
  if(tool){
    const links=byTool(tool).map(c=>'<li>'+link(c)+'</li>').join('');
    html=html.replace('</main>',`<section style="padding:24px 0;line-height:2"><h2>Worked examples</h2><ul style="padding-left:20px">${links}</ul></section></main>`);
  }
  const en=html.includes('<html lang="en">');
  const links=en?'<a href="/guides/">Guides</a><a href="/about/">About</a><a href="/contact/">Contact</a>':'<a href="/guides/" lang="en" hreflang="en">Guides (EN)</a>';
  return html.replace('</footer>',links+'</footer>');
}
