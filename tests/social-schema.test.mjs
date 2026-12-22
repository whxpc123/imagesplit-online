import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pageLocales,pageTranslator} from '../scripts/page-locales.mjs';
import {printPage,printPath} from '../scripts/print-page.mjs';
import {printMessage} from '../public/print-messages.mjs';
import {mergeMessage} from '../public/merge-messages.mjs';
import {mergePath} from '../scripts/merge-page.mjs';
import {socialMeta,applicationGraph,schemaMarkup} from '../scripts/social-meta.mjs';

const base='https://www.imagesplit.online';
const decode=value=>value.replace(/&(amp|lt|gt|quot|#39);/g,(_,name)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[name]));
const attributes=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([,key,value])=>[key,decode(value)]));
const meta=(html,key)=>[...html.matchAll(/<meta\b[^>]*>/g)].map(([tag])=>attributes(tag)).filter(value=>value.property===key||value.name===key).map(value=>value.content);
const singleMeta=(html,key)=>{
  const values=meta(html,key);
  assert.equal(values.length,1,`Exactly one ${key} tag is required`);
  return values[0];
};
const graph=html=>{
  const blocks=[...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)];
  assert.equal(blocks.length,1,'Exactly one JSON-LD block is required');
  return JSON.parse(blocks[0][1]);
};

function verifySocial(html,{image,alt}){
  const imageUrl=`${base}/social/${image}-preview.jpg`;
  assert.equal(singleMeta(html,'og:image'),imageUrl);
  assert.equal(singleMeta(html,'og:image:type'),'image/jpeg');
  assert.equal(singleMeta(html,'og:image:width'),'1200');
  assert.equal(singleMeta(html,'og:image:height'),'630');
  assert.equal(singleMeta(html,'og:image:alt'),alt);
  assert.equal(singleMeta(html,'og:site_name'),'ImageSplit');
  assert.equal(singleMeta(html,'twitter:card'),'summary_large_image');
  assert.equal(singleMeta(html,'twitter:image'),imageUrl);
  assert.equal(singleMeta(html,'twitter:image:alt'),alt);
  assert.equal(singleMeta(html,'twitter:title'),decode(/<title>([^]*?)<\/title>/.exec(html)[1]));
  assert.equal(singleMeta(html,'twitter:description'),singleMeta(html,'description'));
  assert.equal(singleMeta(html,'og:title'),singleMeta(html,'twitter:title'));
  assert.equal(singleMeta(html,'og:description'),singleMeta(html,'twitter:description'));
  const url=new URL(imageUrl);
  assert.equal(url.protocol,'https:');
  assert.equal(url.hostname,'www.imagesplit.online');
}

function verifyApplication(html,{path,lang,name,description,applicationName}){
  const data=graph(html),nodes=data['@graph'];
  assert.equal(data['@context'],'https://schema.org');
  assert.ok(Array.isArray(nodes));
  const ids=nodes.map(node=>node['@id']);
  assert.equal(new Set(ids).size,ids.length,'Entity IDs must be unique within a page');
  const page=nodes.find(node=>node['@type']==='WebPage');
  const app=nodes.find(node=>node['@type']==='WebApplication');
  const site=nodes.find(node=>node['@type']==='WebSite');
  assert.equal(site['@id'],`${base}/#website`);
  assert.equal(site.url,`${base}/`);
  assert.equal(site.name,'ImageSplit');
  assert.deepEqual(site.inLanguage,pageLocales.map(locale=>locale.lang));
  assert.equal(page['@id'],`${base}${path}#webpage`);
  assert.equal(app['@id'],`${base}${path}#application`);
  assert.deepEqual(page.isPartOf,{'@id':site['@id']});
  assert.deepEqual(page.mainEntity,{'@id':app['@id']});
  assert.deepEqual(app.mainEntityOfPage,{'@id':page['@id']});
  assert.equal(page.name,name);
  assert.equal(app.name,applicationName);
  for(const node of [page,app]){
    assert.equal(node.url,`${base}${path}`);
    assert.equal(node.inLanguage,lang);
    assert.equal(node.description,description);
  }
  assert.equal(app.applicationCategory,'MultimediaApplication');
  assert.equal(app.browserRequirements,pageTranslator(lang)('Requires JavaScript and a browser with Canvas support','需要支持 JavaScript 和 Canvas 的浏览器'));
  assert.equal(app.isAccessibleForFree,true);
  assert.deepEqual(app.offers,{'@type':'Offer',price:'0',priceCurrency:'USD'});
  assert.ok(!Object.hasOwn(app,'operatingSystem'));
  assert.ok(!Object.hasOwn(app,'featureList'),'Do not copy splitter features into another tool');
  assert.ok(!/aggregateRating|ratingValue|reviewCount|"review"|FAQPage|HowTo|datePublished|dateModified|countriesSupported/.test(JSON.stringify(data)));
}

test('all generated pages contain one complete sharing card using native existing copy',()=>{
  for(const locale of pageLocales){
    const split=readFileSync(`dist${locale.path}index.html`,'utf8');
    verifySocial(split,{image:'split',alt:pageTranslator(locale.lang)('Image & cut preview','原图与切分预览')});
    const print=readFileSync(`dist${printPath(locale.path)}index.html`,'utf8');
    verifySocial(print,{image:'print',alt:printMessage(locale.lang,'preview')});
    const merge=readFileSync(`dist${mergePath(locale.path)}index.html`,'utf8');
    verifySocial(merge,{image:'merge',alt:mergeMessage(locale.lang,'h1')+' — '+mergeMessage(locale.lang,'horizontal')});
  }
});

test('privacy metadata describes the policy and the three tools it covers',()=>{
  const html=readFileSync('dist/privacy/index.html','utf8');
  assert.match(html,/<link rel="canonical" href="https:\/\/www\.imagesplit\.online\/privacy\/">/);
  assert.equal(singleMeta(html,'og:url'),base+'/privacy/');
  assert.equal(singleMeta(html,'og:title'),decode(/<title>([^]*?)<\/title>/.exec(html)[1]));
  assert.equal(singleMeta(html,'og:description'),singleMeta(html,'description'));
  assert.equal(singleMeta(html,'twitter:card'),'summary');
  assert.equal(singleMeta(html,'twitter:title'),singleMeta(html,'og:title'));
  assert.equal(singleMeta(html,'twitter:description'),singleMeta(html,'description'));
  assert.doesNotMatch(html,/<meta (?:name|property)="(?:twitter|og):image/);
  assert.match(html,/builds a PDF on your device/);
  assert.match(html,/crop marks and row and column labels/);
  assert.match(html,/selected printer handle the print job/);
  assert.match(html,/<main[^]*?href="\/split-image-for-printing\/"[^]*?<\/main>/);
  const updated=/<time datetime="([\d-]+)">/.exec(html)[1];
  const sitemap=readFileSync('dist/sitemap.xml','utf8');
  assert.ok(sitemap.includes(`<loc>${base}/privacy/</loc><lastmod>${updated}</lastmod>`));
});

test('the 404 excludes itself from indexing and offers each tool as a recovery link',()=>{
  const html=readFileSync('dist/404.html','utf8');
  assert.equal(singleMeta(html,'robots'),'noindex');
  assert.doesNotMatch(html,/<link rel="canonical"|<meta (?:property="og:|name="twitter:)/);
  const content=/<main\b[^]*?<\/main>/.exec(html)[0];
  for(const path of ['/','/merger/','/split-image-for-printing/']){
    assert.ok(content.includes(`href="${path}"`),`Missing recovery link ${path}`);
  }
  assert.doesNotMatch(readFileSync('dist/sitemap.xml','utf8'),/<loc>[^<]*\/404(?:[/.]|<)/);
});

test('every print graph identifies its own visible localized A4 tool and page',()=>{
  for(const locale of pageLocales){
    const html=printPage({locale,locales:pageLocales,version:'test123'});
    verifyApplication(html,{
      path:printPath(locale.path),lang:locale.lang,name:printMessage(locale.lang,'title'),
      description:printMessage(locale.lang,'description'),applicationName:printMessage(locale.lang,'h1')
    });
    assert.ok(html.includes(`<h1>${printMessage(locale.lang,'h1')}</h1>`));
    assert.equal(singleMeta(html,'og:locale'),locale.ogLocale);
    const alternateLocales=meta(html,'og:locale:alternate');
    assert.equal(alternateLocales.length,10);
    assert.deepEqual(alternateLocales, pageLocales.filter(option=>option.lang!==locale.lang).map(option=>option.ogLocale));
  }
});

test('sharing cards reference the actual JPEG preview format for each tool',()=>{
  for(const image of ['split','merge','print']){
    const html=socialMeta({title:'ImageSplit',description:'Preview',image,imageAlt:'Preview'});
    assert.equal(singleMeta(html,'og:image'),`${base}/social/${image}-preview.jpg`);
    assert.equal(singleMeta(html,'twitter:image'),`${base}/social/${image}-preview.jpg`);
    assert.equal(singleMeta(html,'og:image:type'),'image/jpeg');
  }
});

test('merger graph describes its visible merger rather than copying splitter capabilities',()=>{
  for(const locale of pageLocales){
    const path=mergePath(locale.path),html=readFileSync(`dist${path}index.html`,'utf8');
    verifyApplication(html,{
      path,lang:locale.lang,name:mergeMessage(locale.lang,'title'),
      description:singleMeta(html,'description'),applicationName:mergeMessage(locale.lang,'h1')
    });
    assert.equal(decode(/<h1>([^]*?)<\/h1>/.exec(html)[1]),mergeMessage(locale.lang,'h1'));
  }
});

test('existing localized splitter schema keeps its identity and actual feature list',()=>{
  for(const locale of pageLocales){
    const html=readFileSync(`dist${locale.path}index.html`,'utf8');
    const nodes=graph(html)['@graph'];
    const app=nodes.find(node=>node['@type']==='WebApplication');
    assert.equal(app['@id'],`${base}${locale.path}#application`);
    assert.equal(app.name,locale.applicationName);
    assert.equal(app.inLanguage,locale.lang);
    assert.deepEqual(app.featureList.slice(0,5),locale.features);
    assert.ok(!/aggregateRating|ratingValue|reviewCount/.test(JSON.stringify(app)));
    if(locale.path==='/'){
      const site=nodes.find(node=>node['@type']==='WebSite');
      const page=nodes.find(node=>node['@type']==='WebPage');
      assert.equal(site.name,'ImageSplit');
      assert.equal(site.alternateName,'imagesplit.online');
      assert.equal(site.url,`${base}/`);
      assert.equal(singleMeta(html,'og:title'),page.name);
      assert.equal(singleMeta(html,'description'),page.description);
      assert.match(page.description,/^Free online image splitter for equal parts/);
      assert.match(html,/<h1>Image splitter online<\/h1><p>Use this free image splitter/);
      assert.match(html,/<h3>Instagram carousels and long screenshots<\/h3><p>Make 2–20 slides from a panorama/);
      assert.match(html,/a 1300 × 600 px image gives two full tiles and one 100 × 600 px edge tile/);
      assert.match(html,/<a href="\/split-image-for-printing\/">Print one image across multiple A4 pages/);
    }
  }
});

test('social attributes escape raw localized punctuation and injection-like copy exactly once',()=>{
  const title='Images & cuts: "A < B" and \'C\' — &amp;',
    description='Preview </script><script>alert("x")</script> & download',
    imageAlt='画像 "미리보기" <prévia> & 切分';
  const html=socialMeta({title,description,imageAlt});
  assert.equal(singleMeta(html,'twitter:title'),title);
  assert.equal(singleMeta(html,'twitter:description'),description);
  assert.equal(singleMeta(html,'og:image:alt'),imageAlt);
  assert.equal(singleMeta(html,'twitter:image:alt'),imageAlt);
  assert.ok(html.includes('&amp;amp;'),'An intentional entity-looking string remains literal text');
  assert.ok(html.includes('&quot;')&&html.includes('&#39;')&&html.includes('&lt;'));
  assert.ok(!html.includes('<script>'));
  assert.equal([...html.matchAll(/<meta\b/g)].length,11);
});

test('JSON-LD keeps raw names and descriptions while preventing a script closing sequence',()=>{
  const title='A & B <C> "title"',description='Literal &amp; </script><script>example</script>',
    applicationName='App \'name\' & <preview>',browserRequirements='JavaScript & Canvas';
  const data=applicationGraph({path:'/merger/',lang:'en',title,description,applicationName,browserRequirements,languages:pageLocales.map(locale=>locale.lang)});
  const html=schemaMarkup(data),parsed=graph(html),page=parsed['@graph'][1],app=parsed['@graph'][2];
  assert.equal(page.name,title);
  assert.equal(page.description,description);
  assert.equal(app.name,applicationName);
  assert.equal(app.description,description);
  assert.equal(app.browserRequirements,browserRequirements);
  assert.ok(html.includes('\\u003c/script>'));
  assert.equal([...html.matchAll(/<\/script>/g)].length,1);
  assert.ok(!html.includes('&amp;amp;'));
});
