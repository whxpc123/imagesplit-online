import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cases} from '../scripts/review-content/cases.mjs';
import {documents, assets} from '../scripts/review-content/pages.mjs';

const read = path=>readFileSync('dist'+path,'utf8');
const html = path=>read(path+'index.html');
const origin = 'https://www.imagesplit.online';

test('each worked example is discoverable and tied to its actual tool and inputs',()=>{
  const paths=new Set(documents.map(d=>d.path));
  assert.equal(paths.size,11);
  const sitemap=read('/sitemap.xml');
  for(const {path} of documents){
    assert.ok(sitemap.includes('<loc>'+origin+path+'</loc>'));
    const doc=html(path);
    assert.equal(doc.match(/<h1>/g)?.length,1);
    assert.ok(doc.includes('<link rel="canonical" href="'+origin+path+'">'));
    assert.doesNotMatch(doc,/noindex|undefined|\[object Object\]/);
    for(const [,url] of doc.matchAll(/href="(\/guides\/[^"]*)"/g))assert.ok(paths.has(url),url);
  }
  for (const c of cases) {
    const path='/guides/'+c.slug+'/';
    const tool={merge:'/merger/',print:'/split-image-for-printing/',split:'/'}[c.tool];
    for(const start of [tool,'/guides/'])assert.ok(html(start).includes('href="'+path+'"'));
    const doc=html(path);
    assert.ok(doc.includes('class="action" href="'+tool+'"'));
    assert.ok(doc.includes(c.result));
    assert.match(doc,/download><img/);
    for(const [,name] of doc.matchAll(/(?:src|href)="\/guide-images\/([^"]+)"/g)){
      assert.ok(assets.includes(name));
      assert.ok(readFileSync('dist/guide-images/'+name).length>1000);
    }
  }
});

test('ads.txt matches the verification account and disclosure does not enable ads',()=>{
  const pub=/google-adsense-account" content="ca-(pub-\d{16})"/.exec(html('/'))[1];
  assert.equal(read('/ads.txt').trim(),'google.com, '+pub+', DIRECT, f08c47fec0942fa0');
  assert.match(html('/privacy/'),/myadcenter.google.com/);
  assert.match(html('/privacy/'),/href="\/contact\/"/);
  assert.doesNotMatch(html('/'),/adsbygoogle\.js/);
});
