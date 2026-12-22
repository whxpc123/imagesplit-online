// Editorial measurement only: these percentages are not Google ranking rules.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {pageLocales} from './page-locales.mjs';

const normalize=text=>text.normalize('NFKC').toLocaleLowerCase();
export function wordTokens(text,language){
  return Array.from(new Intl.Segmenter(language,{granularity:'word'}).segment(normalize(text)))
    .filter(part=>part.isWordLike).map(part=>part.segment);
}
export function densityStats(text,phrase,language){
  const normalized=normalize(text),literal=normalize(phrase);
  const spans=value=>Array.from(new Intl.Segmenter(language,{granularity:'word'}).segment(value)).filter(part=>part.isWordLike);
  const tokens=spans(normalized),needle=spans(literal);
  if(!needle.length)throw new Error('A keyword must contain words.');
  const gap=(value,parts,index)=>value.slice(parts[index].index+parts[index].segment.length,parts[index+1].index).replace(/[^\S\n]+/gu,' ');
  let occurrences=0;
  for(let i=0;i<=tokens.length-needle.length;){
    if(needle.every((word,j)=>tokens[i+j].segment===word.segment&&(j===needle.length-1||gap(normalized,tokens,i+j)===gap(literal,needle,j)))){occurrences++;i+=needle.length;}else i++;
  }
  // Also expose literal character coverage as a distinct metric. Spaces count;
  // this cannot be compared to word frequency or silently substituted for it.
  let literalOccurrences=0,position=0;
  while((position=normalized.indexOf(literal,position))!==-1){literalOccurrences++;position+=literal.length;}
  const characters=Array.from(normalized).length,phraseCharacters=Array.from(literal).length;
  const percentage=(value,total)=>total?Number((value/total*100).toFixed(2)):0;
  return {keyword:phrase,words:tokens.length,keywordWords:needle.length,occurrences,
    frequencyPercent:percentage(occurrences,tokens.length),
    tokenCoveragePercent:percentage(occurrences*needle.length,tokens.length),
    characters,literalOccurrences,characterCoveragePercent:percentage(literalOccurrences*phraseCharacters,characters)};
}
export function mainText(html){
  const main=/<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1];
  if(!main)throw new Error('Missing main content.');
  return main.replace(/<(script|style|noscript|nav)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<\/?(?:h[1-6]|p|div|section|form|label|select|option|button|details|summary|article|ol|ul|li|fieldset|legend|figure|figcaption|table|tr|td|th)\b[^>]*>/gi,'\n')
    .replace(/<[^>]*>/g,'').replace(/&(amp|lt|gt|quot|#39);/g,(_,name)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"})[name])
    .replace(/[^\S\n]+/gu,' ').replace(/ *\n */g,'\n').replace(/\n+/g,'\n').trim();
}
async function run(){
  const root='docs/seo/a4-local-keywords-20261111';
  const mappings=JSON.parse(await readFile(`${root}/keyword-map.json`,'utf8'));
  const rows=[];
  for(const locale of pageLocales){
    const mapping=mappings.find(row=>row.locale===locale.lang),path=`${locale.path}split-image-for-printing/`;
    if(!mapping)throw new Error(`Missing keyword mapping: ${locale.lang}`);
    const text=mainText(await readFile(`dist${path}index.html`,'utf8'));
    rows.push({locale:locale.lang,path,primary:densityStats(text,mapping.onsitePhrase,locale.lang),
      coreTerms:mapping.coreTerms.map(term=>densityStats(text,term,locale.lang))});
  }
  await mkdir(root,{recursive:true});
  await writeFile(`${root}/density.json`,JSON.stringify({
    editorialReferencePercent:[3,5],referenceSource:'User preference; not a Google optimum or pass/fail threshold',
    scope:'Static main content: tool labels/options, instructions and expandable FAQ; excludes head/nav/footer/scripts and user results. Inline whitespace collapsed; block boundaries retained as newlines. Punctuation/phrase gaps must match.',
    tokenizer:`Intl.Segmenter word/isWordLike; NFKC lowercase; Node ${process.version}; ICU ${process.versions.icu}. No stemming, so inflections can differ.`,
    definitions:{frequencyPercent:'non-overlapping exact token sequence occurrences / all word-like tokens * 100',tokenCoveragePercent:'matched keyword word-like tokens / all word-like tokens * 100',characterCoveragePercent:'literal normalized phrase characters matched / all normalized characters including spaces * 100'},
    rows},null,2)+'\n');
  const table=['| 页面 | 正文分词数 | 核心词（精确分词频次） | 完整词组频次% | 词组覆盖词数% |', '|---|---:|---|---:|---:|'];
  for(const row of rows)table.push(`| ${row.locale} | ${row.primary.words} | ${row.coreTerms.map(t=>`${t.keyword}: ${t.frequencyPercent}%`).join('；')} | ${row.primary.frequencyPercent}% | ${row.primary.tokenCoveragePercent}% |`);
  await writeFile(`${root}/density.md`,'# A4 打印页关键词密度实测\n\n3%–5% 是本项目编辑参考，不是 Google 的排名规则。表中完整词组与单词口径分开；字符覆盖率另见 density.json。统计静态 main 的工具标签、选项、说明和可展开 FAQ，排除 head、导航、页脚、脚本和用户图片结果。使用 Intl.Segmenter，保留句子标点与 HTML 块边界，不做词干/韩语词尾归一化；各语言分词不可机械横比。这是静态正文口径，不等同 AITDK 整页或上传图片后的实时状态。\n\n'+table.join('\n')+'\n\n不为补足百分比添加重复段落或隐藏文字。词组长度、词形与单词频次分别评估，实际排名与流量尚未验证。\n');
  console.log(`Audited ${rows.length} print locales; report: ${root}/density.md`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run();
