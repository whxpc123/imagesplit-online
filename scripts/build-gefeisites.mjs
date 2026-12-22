import {assets,documents} from './review-content/pages.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageLocales } from './page-locales.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const canonicalHost = 'www.imagesplit.online';
const site = 's_2p193j503y3a6w';
const previewHeader = 'X-Robots-Tag: noindex, nofollow';
const baseStyle = '{{> partials/workbench-css.html}}';
const bodyEnd = '{{@body_end}}';

const args = process.argv.slice(2);
const outArg = args[0] === '--out' ? args[1] : args[0];
if (args.length > (args[0] === '--out' ? 2 : 1) || (args.length && (!outArg || outArg.startsWith('-')))) {
  throw new Error('Usage: node scripts/build-gefeisites.mjs [--out OUTPUT_DIRECTORY]');
}
const out = outArg ? resolve(outArg) : await mkdtemp(join(tmpdir(), 'imagesplit-gefeisites-'));

async function write(path, value) {
  const file = join(out, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, value);
}

const read = path => readFile(join(dist, path), 'utf8');
const sha = content => createHash('sha256').update(content);
const json = data => JSON.stringify(data, null, 2) + '\n';
const decodeHtml = value => value.replace(/&(?:amp|lt|gt|quot|apos|#39|#x[\da-f]+|#\d+);/gi, entity => {
  const name = entity.slice(1, -1).toLowerCase();
  if (name.startsWith('#x')) return String.fromCodePoint(parseInt(name.slice(2), 16));
  if (name.startsWith('#')) return String.fromCodePoint(parseInt(name.slice(1), 10));
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[name];
});
const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1];

const photoFiles = ['sample-lake.jpg', 'lake-preview.jpg', 'sample-mountain.jpg', 'sample-valley.jpg'];
const guideFiles = assets.map(name=>'guide-images/'+name);
const assetRoutes = [];
for (const file of [
  ...guideFiles,
  ...photoFiles, 'favicon.svg', 'sample.svg', 'version.json', 'vendor/pdf-lib.LICENSE.md',
  'social/split-preview.jpg', 'social/merge-preview.jpg', 'social/print-preview.jpg',
]) {
  const data = await readFile(join(dist, file));
  const name = file.endsWith('.LICENSE.md') ? 'pdf-lib-license.txt' : basename(file);
  const dot = name.lastIndexOf('.');
  const target = `/_a/${name.slice(0, dot)}.${sha(data).digest('hex').slice(0, 10)}${name.slice(dot)}`;
  await write(`assets/${name}`, data);
  assetRoutes.push({ from: `/${file}`, to: target, name, file: `assets/${name}` });
}
const guideRoutes = assetRoutes.filter(a=>guideFiles.includes(a.from.slice(1)));
const rewriteGuides = html => guideRoutes.reduce((body,a)=>body.replaceAll(a.from,a.to),html);
const faviconUrl = assetRoutes.find(asset => asset.from === '/favicon.svg').to;

// Use same-origin, fingerprinted files in CSS, embedded diagrams and the example buttons.
// Keeping the photos out of the JS bundle avoids loading full-size samples until requested.
const photoRoutes = assetRoutes.filter(asset => photoFiles.includes(asset.name));
const rewritePhotos = source => photoRoutes.reduce((value, {from, to}) => value.replaceAll(from, to), source);

const styleNames = ['workbench', 'language-menu', 'preview-tiles', 'ux-workbench', 'crop', 'merge', 'print'];
const styles = new Map(await Promise.all(styleNames.map(async name => [`/${name}.css`, await read(`${name}.css`)])));

function wrapStyle(name) {
  const css = styles.get(name);
  if (!css || css.includes('{{') || /<\/style/i.test(css)) throw new Error(`Cannot inline CSS ${name}`);
  return `<style>\n${css}\n</style>`;
}

function extractPage(html) {
  const parts = html.match(/^<!doctype html><html lang="([\w-]+)"><head>([\s\S]*?)<\/head><body(?: class="([\w -]+)")?>([\s\S]*?)<\/body><\/html>\s*$/i);
  if (!parts) throw new Error('Unexpected ImageSplit HTML shell');
  const [, lang, originalHead, bodyClass = '', originalBody] = parts;
  const title = decodeHtml(originalHead.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '');
  const description = decodeHtml(attribute(originalHead.match(/<meta name="description"[^>]*>/i)?.[0] ?? '', 'content') ?? '');
  const workbench = (originalHead + originalBody).includes('/print-app.mjs?') ? 'print'
    : (originalHead + originalBody).includes('/merge.mjs?') ? 'merge'
      : (originalHead + originalBody).includes('/app.mjs?') ? 'split' : '';
  const stripScripts = fragment => fragment.replace(/<script\b[^>]*\bsrc="\/(?:analytics\.js|language-menu\.mjs|split-recent\.mjs|app\.mjs|merge\.mjs|print-app\.mjs)(?:\?[^"<>]*)?"[^>]*><\/script>/gi, '');
  const icon = fragment => fragment.replace(/(\b(?:src|href)=")\/favicon\.svg(?=")/g, `$1${faviconUrl}`);
  const head = icon(stripScripts(originalHead)).replace(/<meta charset="utf-8">/i, '').replace(/<link rel="stylesheet" href="([^"?]+)(?:\?[^"<>]*)?">/gi,
    (_tag, path) => path === '/workbench.css' ? '' : wrapStyle(path));
  const body = rewriteGuides(rewritePhotos(icon(stripScripts(originalBody))));
  if (!title || !description || /<script\b[^>]*\bsrc=/i.test(head + body) || /rel="stylesheet"/i.test(head)) {
    throw new Error(`Page has unresolved external scripts, styles or missing SEO metadata: ${title}`);
  }
  return { lang, title, description, bodyClass, workbench, head, body };
}

function wrapPage({ lang, head, bodyClass, workbench, body }, headPrefix = '', script = bodyEnd) {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">${headPrefix}${head}</head><body class="${bodyClass}" data-imagesplit-workbench="${workbench}">${body}${script}</body></html>\n`;
}

const inlineStyle = rewritePhotos(wrapStyle('/workbench.css'));
const analytics = await read('analytics.js');
if (analytics.includes('{{') || /<\/script/i.test(analytics) || !analytics.includes('G-0SJD1EQ9MQ') || !analytics.includes('Ecpg7DVL')) {
  throw new Error('Cannot use the built ImageSplit analytics bootstrap as an inline theme partial');
}
const analyticsPartial = `<script>${analytics}</script>`;
// All imported pages already include this shared partial. Keep their stored markup intact.
const sharedHead = `${inlineStyle}{{> partials/analytics.html}}`;
const previewMeta = '<meta name="robots" content="noindex, nofollow">';
await write('theme/partials/workbench-css.html', sharedHead);
await write('theme/partials/analytics.html', analyticsPartial);
await write('theme/layout.html', `{{#if content.lang}}${wrapPage({ lang: '{{ content.lang }}', head: '{{{ content.head }}}', bodyClass: '{{ content.bodyClass }}', workbench: '{{ content.workbench }}', body: '{{{ content.body }}}' }, baseStyle)}{{else}}{{@content}}{{/if}}\n`);
await write('theme/page.html', '<!-- The shared layout renders this page’s original ImageSplit markup. -->\n');
const notFound = extractPage(await read('404.html'));
await write('theme/404.html', wrapPage(notFound, baseStyle));
// The complete 404 document owns its shell and uses the same runtime and CSS as the tool pages.
await write('remote/templates/not-found.txt', wrapPage(notFound, baseStyle));
await write('remote/templates/workbench-css.txt', sharedHead);
await write('remote/templates/analytics.txt', analyticsPartial);

const sitemap = await read('sitemap.xml');
const sitemapRows = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([\d-]+)<\/lastmod><\/url>/g)];
const pages = [];
const remotePages = [];
for (const [, loc, modified] of sitemapRows) {
  const url = new URL(loc);
  if (url.hostname !== canonicalHost || url.protocol !== 'https:' || !url.pathname.endsWith('/')) {
    throw new Error(`Unexpected canonical URL ${loc}`);
  }
  const path = url.pathname;
  const body = await read(join(path.slice(1), 'index.html'));
  const page = extractPage(body);
  if (path === '/privacy/') {
    page.body = page.body.replace('for the GeFeiSites dashboard', 'for ImageSplit’s traffic reports');
  }
  if (!page.head.includes(`<link rel="canonical" href="${loc}">`) || page.head.includes(previewMeta)) {
    throw new Error(`Unexpected SEO on ${path}`);
  }
  const kind = path === '/' ? 'home' : path === '/privacy/' ? 'legal' : 'page';
  const base = { site, path, kind, title: page.title, description: page.description, status: 'ready' };
  pages.push({ ...base, template: 'page.html', content: { ...page, modified } });
  const stem = path === '/' ? 'home' : path.slice(1, -1).replaceAll('/', '--');
  const templateBody = wrapPage(page, baseStyle);
  if (Buffer.byteLength(templateBody) > 200_000 || templateBody.replace(baseStyle, '').replace(bodyEnd, '').includes('{{')) {
    throw new Error(`Template is too large or has an unexpected engine token: ${path}`);
  }
  const file = `remote/templates/${stem}.txt`;
  await write(file, templateBody);
  remotePages.push({ theme: `pages/${stem}.html`, file, page: { ...base, template: `pages/${stem}.html`, content: { lang: page.lang, modified } } });
}
const expected = 34 + documents.length;
if (pages.length !== expected || new Set(pages.map(page => page.path)).size !== expected || new Set(pages.map(page => page.content.lang)).size !== 11) {
  throw new Error('The migration bundle must contain all tool and editorial URLs in 11 languages');
}

const staging = await mkdtemp(join(tmpdir(), 'imagesplit-gefeisites-esbuild-'));
try {
  const inputs = join(staging, 'inputs');
  await cp(dist, inputs, { recursive: true });
  for (const app of ['app.mjs', 'merge.mjs', 'print-app.mjs']) {
    const original = await read(app);
    const rewritten = rewritePhotos(original);
    if (rewritten === original) throw new Error(`Sample image reference changed in ${app}`);
    await writeFile(join(inputs, app), rewritten);
  }
  const pdfLib = JSON.stringify(join(root, 'node_modules/pdf-lib/es/index.js'));
  const pdfModule = await read('print-pdf.mjs');
  const loaderStart = pdfModule.indexOf('let libraryPromise;');
  const loaderEnd = pdfModule.indexOf('function checkAborted(');
  if (loaderStart < 0 || loaderEnd <= loaderStart) throw new Error('The print PDF loader changed');
  await writeFile(join(inputs, 'print-pdf.mjs'), pdfModule.slice(0, loaderStart)
    + `function loadPdfLibrary() { return import(${pdfLib}); }\n\n`
    + pdfModule.slice(loaderEnd));
  await writeFile(join(inputs, 'gefeisites-entry.mjs'), `
import './language-menu.mjs';
const workbench = document.body.dataset.imagesplitWorkbench;
if (workbench === 'split') {
  import('./app.mjs');
  import('./split-recent.mjs');
}
if (workbench === 'merge') import('./merge.mjs');
if (workbench === 'print') import('./print-app.mjs');
`);
  const output = join(staging, 'script.js');
  const buildArgs = [join(inputs, 'gefeisites-entry.mjs'), '--bundle', '--format=iife', '--target=es2020', '--minify', '--legal-comments=inline', `--outfile=${output}`];
  const esbuild = process.env.ESBUILD_BIN;
  execFileSync(esbuild || 'npx', esbuild ? buildArgs : ['--yes', 'esbuild@0.28.1', ...buildArgs], {
    cwd: root, stdio: ['ignore', 'ignore', 'inherit'],
  });
  const script = await readFile(output, 'utf8');
  if (Buffer.byteLength(script) > 1_800_000 || script.includes('import.meta') || /pvuv\.ai|googletagmanager\.com|google-analytics\.com|G-0SJD1EQ9MQ|Ecpg7DVL/.test(script)) {
    throw new Error('Theme script exceeds its GeFeiSites limit or would be disabled in preview as analytics');
  }
  const license = await read('vendor/pdf-lib.LICENSE.md');
  if (license.includes('*/')) throw new Error('PDF-lib license cannot be safely included in the asset');
  await write('theme/script.js', `/*\n${license}\n*/\n${script}`);
  await write('remote/templates/script.txt', `/*\n${license}\n*/\n${script}`);
} finally {
  await rm(staging, { recursive: true, force: true });
}

const sourceHeaders = await read('_headers');
const headers = {};
for (const name of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy', 'Content-Security-Policy']) {
  const found = sourceHeaders.match(new RegExp(`^  ${name}: (.+)$`, 'm'))?.[1];
  if (!found) throw new Error(`Missing production response header ${name}`);
  headers[name] = found;
}
const nativeFlags = 'window.GF_NOERR=1;window.GF_NOSRC=1;window.GF_NOPVID=1';
const nativeFlagHash = `'sha256-${sha(nativeFlags).digest('base64')}'`;
const analyticsHash = `'sha256-${sha(analytics).digest('base64')}'`;
headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace(/script-src ([^;]+)/, `script-src $1 ${nativeFlagHash} ${analyticsHash}`);
const languages = pageLocales.map(({ lang: code, name: label, path }) => ({
  code, label, ...(path === '/' ? {} : { path: path.slice(0, -1) }),
}));
const update = { site, settings: { ads_txt: await read('ads.txt'), www: true, trailing_slash: true, languages, stealth: false, pvuv_inject: false, js_errors: false, src_track: false, response_headers: [{ path: '*', headers }] } };
const redirects = [...assetRoutes.map(({ from, to }) => ({ from, to })), { from: '/index.html', to: '/' }, { from: '/merger.html', to: '/merger/' }];
const batchSize = 6;
const batches = [];
for (let start = 0; start < remotePages.length; start += batchSize) {
  const file = `remote/pages-${batches.length + 1}.txt`;
  await write(file, json(remotePages.slice(start, start + batchSize)));
  batches.push(file);
}
await write('pages.json', json(pages));
await write('settings.json', json(update));
await write('asset-routes.json', json({ site, assets: assetRoutes, redirects }));
await write('remote-manifest.json', json({ site, update, assetRoutes, redirects, batches, sharedTheme: [
  { path: 'partials/analytics.html', file: 'remote/templates/analytics.txt' },
  { path: 'partials/workbench-css.html', file: 'remote/templates/workbench-css.txt' },
  { path: 'script.js', file: 'remote/templates/script.txt' },
  { path: '404.html', file: 'remote/templates/not-found.txt' },
], canonicalUrls: pages.map(page => `https://${canonicalHost}${page.path}`) }));
await write('_headers', `/*\n  ${previewHeader}\n`);
console.log(`Exported ${pages.length} pages, ${assetRoutes.length} assets and a native GeFeiSites runtime to ${out}`);
