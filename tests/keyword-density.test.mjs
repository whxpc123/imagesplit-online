import test from 'node:test';
import assert from 'node:assert/strict';
import {densityStats,mainText} from '../scripts/audit-print-keywords.mjs';
test('phrase frequency and word coverage use separate stated denominators',()=>{
  const stats=densityStats('print poster print poster print','print poster','en');
  assert.equal(stats.words,5);assert.equal(stats.occurrences,2);
  assert.equal(stats.frequencyPercent,40);assert.equal(stats.tokenCoveragePercent,80);
  assert.equal(densityStats('print printer printing','print','en').occurrences,1);
});
test('Unicode keyword measurement handles non-space languages and reports literal coverage separately',()=>{
  for(const [language,phrase] of [['zh-CN','分页打印'],['ja','分割印刷'],['ko','분할 인쇄'],['th','พิมพ์ภาพ']]){
    const stats=densityStats(`${phrase} ${phrase}`,phrase,language);
    assert.equal(stats.occurrences,2);assert.equal(stats.literalOccurrences,2);
    assert.equal(stats.tokenCoveragePercent,100);assert.ok(stats.characterCoveragePercent<100);
  }
  assert.equal(densityStats('Ａ４ A4','a4','en').occurrences,2);
});
test('main audit excludes navigation, scripts and metadata while retaining useful expandable help',()=>{
  assert.equal(mainText('<head>poster</head><nav>poster</nav><main><h1>A4 &amp; PDF</h1><script>poster</script><details><p>print poster</p></details></main><footer>poster</footer>'),'A4 & PDF\nprint poster');
  assert.throws(()=>mainText('<nav>print</nav>'),/Missing main/);
});
test('workbench jump links inside main do not contribute to the keyword denominator',()=>{
  const html='<main><h1>Print poster</h1><nav class="workbench-jumps"><a href="#preview">Preview</a><a href="#settings">Settings</a></nav><p>Download PDF</p></main>';
  const body=mainText(html);
  assert.equal(body,'Print poster\nDownload PDF');
  assert.equal(densityStats(body,'print poster','en').words,4);
});
test('a phrase cannot bridge sentence punctuation or unrelated HTML blocks',()=>{
  for(const text of ['print. poster','print; poster','print\nposter',mainText('<main><h1>print</h1><p>poster</p></main>')]){
    assert.equal(densityStats(text,'print poster','en').occurrences,0);
  }
  assert.equal(densityStats(mainText('<main><p>print <strong>poster</strong></p></main>'),'print poster','en').occurrences,1);
  assert.equal(densityStats('A4-Seiten drucken','A4-Seiten drucken','de').occurrences,1);
  assert.equal(densityStats('A4. Seiten drucken','A4-Seiten drucken','de').occurrences,0);
});
