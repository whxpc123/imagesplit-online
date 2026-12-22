"""Isolated, real Chrome acceptance for shape pixels and SVG hit regions.

Run: uv run --with pillow --with playwright python tests/shape_browser_suite.py
Serves only public/ on an ephemeral loopback port, never opens an existing tab,
and never loads production HTML or analytics. All image inputs are generated.
"""
import base64
import functools
import io
import json
import os
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get('QA_OUTPUT_DIR', tempfile.mkdtemp(prefix='imagesplit-shapes-')))
OUT.mkdir(parents=True, exist_ok=True)
SOURCE = Image.new('RGBA', (241, 161))
SOURCE.putdata([(x % 256, y % 256, (x + y) % 256,
                 128 if 10 <= x < 30 and 60 <= y < 90 else 255)
                for y in range(161) for x in range(241)])
buffer = io.BytesIO()
SOURCE.save(buffer, format='PNG')
SOURCE_URL = 'data:image/png;base64,' + base64.b64encode(buffer.getvalue()).decode()


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


handler = functools.partial(QuietHandler, directory=str(ROOT / 'public'))
server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
BASE = f'http://127.0.0.1:{server.server_port}'
REPORT = []


def check(name, fn):
    if os.environ.get('SHAPE_TEST_FILTER', '').lower() not in name.lower():
        return
    fn()
    REPORT.append({'test': name, 'status': 'PASS'})
    print('PASS:', name, flush=True)


def decode(data_url):
    encoded = data_url.split(',', 1)[1]
    result = Image.open(io.BytesIO(base64.b64decode(encoded)))
    result.load()
    return result


try:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        context = browser.new_context(viewport={'width': 1000, 'height': 800})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/__shape_fixture__', lambda route: route.fulfill(
            content_type='text/html', body='<!doctype html><meta charset="utf-8">'
            '<style>body{margin:0}#host{position:relative;width:482px;height:322px}'
            'svg{position:absolute;inset:0;width:100%;height:100%}</style>'
            '<div id="host"></div>'))
        page.goto(BASE + '/__shape_fixture__')
        # Turn an absent module into an explicit assertion, so RED is the missing
        # feature rather than a test runner, browser, or import syntax error.
        module_status = page.evaluate("async () => (await fetch('/shape-renderer.mjs')).status")
        assert module_status == 200, f'shape renderer module is absent (HTTP {module_status})'
        page.evaluate("""async url => {
          window.renderer = await import('/shape-renderer.mjs');
          window.geometry = await import('/shape-geometry.mjs');
          window.source = new Image(); source.src = url; await source.decode();
          window.planFor = (preset, rows=1, columns=1) =>
            geometry.planShapeSplit(source.width, source.height, {preset,rows,columns});
          window.tileData = (tile,format='png',maxSide=Infinity) => {
            const canvas=document.createElement('canvas');
            renderer.paintShapeTile(canvas,source,tile,{format,maxSide});
            return {width:canvas.width,height:canvas.height,
              url:canvas.toDataURL(format==='jpg'?'image/jpeg':`image/${format}`,1)};
          };
        }""", SOURCE_URL)

        def capability():
            assert page.evaluate('renderer.shapeSupported()') is True
            assert page.evaluate("""() => {
              const Original=window.Path2D; window.Path2D=undefined;
              try { return renderer.shapeSupported(); } finally { window.Path2D=Original; }
            }""") is False
            assert page.evaluate("""() => {
              const original=Path2D.prototype.addPath; Path2D.prototype.addPath=undefined;
              try { return renderer.shapeSupported(); } finally { Path2D.prototype.addPath=original; }
            }""") is False
        check('Capability detection is browser-safe and detects absent Path2D', capability)

        def masks():
            for preset in ['triangle', 'circle', 'heart', 'star', 'hexagon']:
                item = page.evaluate("preset => {const tile=planFor(preset).tiles[0];return {tile,...tileData(tile)}}", preset)
                tile, img = item['tile'], decode(item['url']).convert('RGBA')
                assert img.size == (tile['width'], tile['height'])
                points = page.evaluate("""tile => {
                  const ctx=document.createElement('canvas').getContext('2d'),p=new Path2D(tile.path);
                  const inside=[],outside=[];
                  for(let y=3;y<tile.height-3;y+=7)for(let x=3;x<tile.width-3;x+=7){
                    const sx=tile.x+x+.5,sy=tile.y+y+.5;
                    const answers=[[-2,-2],[-2,2],[2,-2],[2,2],[0,0]].map(([dx,dy])=>ctx.isPointInPath(p,sx+dx,sy+dy));
                    if(answers.every(Boolean))inside.push([x,y]);
                    if(answers.every(v=>!v))outside.push([x,y]);
                  }
                  return {inside,outside};
                }""", tile)
                assert len(points['inside']) > 5 and len(points['outside']) > 5, preset
                for x, y in points['inside']:
                    actual, expected = img.getpixel((x,y)), SOURCE.getpixel((tile['x']+x,tile['y']+y))
                    # Browser unpremultiplication can round semi-transparent channels.
                    assert actual[3] == expected[3] and max(abs(a-b) for a,b in zip(actual[:3],expected[:3])) <= 1, (preset,x,y,actual,expected)
                for x, y in points['outside']:
                    assert img.getpixel((x,y))[3] == 0, (preset,x,y)
                img.save(OUT / f'{preset}.png')
            # Use non-origin cells: a local-coordinate clip would silently draw the wrong area.
            item = page.evaluate("() => {const tile=planFor('circle',2,3).tiles.at(-1);return {tile,...tileData(tile)}}")
            img, tile = decode(item['url']).convert('RGBA'), item['tile']
            x,y=img.width//2,img.height//2
            assert img.getpixel((x,y)) == SOURCE.getpixel((tile['x']+x,tile['y']+y))
        check('All masks remove exterior pixels and preserve source coordinates and interior alpha', masks)

        def encodings():
            images = page.evaluate("""() => {
              const tile=planFor('circle').tiles[0];
              return ['png','webp','jpg'].map(format=>({format,...tileData(tile,format)}));
            }""")
            for item in images:
                img = decode(item['url'])
                assert img.format == {'png':'PNG','webp':'WEBP','jpg':'JPEG'}[item['format']]
                if item['format'] == 'jpg':
                    assert min(img.convert('RGB').getpixel((0,0))) >= 250
                    assert img.convert('RGB').getpixel((img.width//2,img.height//2))[0] < 200, 'JPG must contain the source, not an all-white canvas'
                else:
                    assert img.convert('RGBA').getpixel((0,0))[3] == 0
            # Encoding happens asynchronously: the renderer must leave its pixels alive.
            result = page.evaluate("""async () => {
              const tile=planFor('circle').tiles[0],canvas=document.createElement('canvas');
              renderer.paintShapeTile(canvas,source,tile);
              const blob=await new Promise(resolve=>canvas.toBlob(resolve));
              return {width:canvas.width,height:canvas.height,bytes:blob.size,type:blob.type};
            }""")
            assert result['width'] > 1 and result['bytes'] > 100 and result['type'] == 'image/png'
            sizes = page.evaluate("() => {const t=planFor('circle').tiles[0];return [tileData(t,'png',32),tileData(t,'png',999)]}")
            assert max(sizes[0]['width'],sizes[0]['height']) <= 32
            assert sizes[1]['width'] == images[0]['width'], 'maxSide must never enlarge'
        check('Independent PNG/WebP/JPEG decoding, white JPG background, bounded size and async encode', encodings)

        def preview():
            for preset in ['triangle','jigsaw','circle','heart','star','hexagon']:
                for fmt in ['png','jpg']:
                    result = page.evaluate("""({preset,fmt}) => {
                      const plan=planFor(preset,1,preset==='jigsaw'?2:1),canvas=document.createElement('canvas');
                      renderer.paintShapePreview(canvas,source,plan,fmt,{width:241,height:161});
                      return {url:canvas.toDataURL(),group:plan.group};
                    }""", {'preset':preset,'fmt':fmt})
                    img = decode(result['url']).convert('RGBA')
                    assert img.size == SOURCE.size
                    if result['group'] == 'complete':
                        assert img.getpixel((0,0)) == SOURCE.getpixel((0,0))
                        assert img.getpixel((20,70))[3] == 128, 'Complete JPG main view remains the original layout reference'
                    else:
                        assert img.getpixel((0,0)) == ((255,255,255,255) if fmt=='jpg' else (0,0,0,0))
            result = page.evaluate("""() => {
              const c=document.createElement('canvas');renderer.paintShapePreview(c,source,planFor('circle'),'png',{width:120,height:80});
              return [c.width,c.height];
            }""")
            assert result == [120,80]
        check('Main preview uses original complete layout, masked crops, format background and raster budget', preview)

        def jigsaw():
            items = page.evaluate("() => planFor('jigsaw',2,3).tiles.map(tile=>({tile,...tileData(tile)}))")
            protrusions=0
            for item in items:
                tile,img=item['tile'],decode(item['url']).convert('RGBA')
                left=SOURCE.width*(tile['column']-1)//3
                right=SOURCE.width*tile['column']//3
                top=SOURCE.height*(tile['row']-1)//2
                bottom=SOURCE.height*tile['row']//2
                for y in range(img.height):
                    for x in range(img.width):
                        sx,sy=tile['x']+x,tile['y']+y
                        if (sx<left-1 or sx>right or sy<top-1 or sy>bottom) and img.getpixel((x,y))[3]==255:
                            assert img.getpixel((x,y)) == SOURCE.getpixel((sx,sy))
                            protrusions+=1
            assert protrusions > 50, 'Jigsaw tabs must survive beyond base rectangles'
            # Reassemble each fully opaque interior at its source position. All
            # unmatched pixels must be in the documented <=2px boundary band.
            result = page.evaluate("""() => {
              const plan=planFor('jigsaw',2,3),ctx=document.createElement('canvas').getContext('2d');
              const paths=plan.tiles.map(t=>new Path2D(t.path)),interiors=[];
              for(let y=3;y<158;y++)for(let x=3;x<238;x++){
                const samples=[[-2,-2],[-2,2],[2,-2],[2,2],[0,0]];
                const owner=paths.findIndex(p=>samples.every(([dx,dy])=>ctx.isPointInPath(p,x+.5+dx,y+.5+dy)));
                if(owner>=0)interiors.push([x,y,owner]);
              }
              return interiors;
            }""")
            decoded=[decode(i['url']).convert('RGBA') for i in items]
            assert len(result)>20000
            for x,y,i in result:
                tile=items[i]['tile'];actual=decoded[i].getpixel((x-tile['x'],y-tile['y']));expected=SOURCE.getpixel((x,y))
                assert actual[3]==expected[3] and max(abs(a-b) for a,b in zip(actual[:3],expected[:3]))<=1,(x,y,i,actual,expected)
        check('Jigsaw tabs survive integer bounds and source-position reassembly preserves interiors', jigsaw)

        def overlay():
            def mount(preset, columns=1):
                return page.evaluate("""({preset,columns}) => {
                  window.downloads=[]; const plan=planFor(preset,1,columns);
                  const svg=renderer.createShapeOverlay(plan,{
                    labelFor:t=>`Piece ${t.index} ${t.preset} ${t.width} × ${t.height}`,
                    onDownload:t=>downloads.push(t.index)});
                  document.querySelector('#host').replaceChildren(svg);
                  return {tiles:plan.tiles,guides:plan.guides};
                }""", {'preset':preset,'columns':columns})
            for preset in ['circle','heart','star','hexagon']:
                plan=mount(preset)
                page.mouse.click(2,2)
                assert page.evaluate('downloads') == [], preset
                label=plan['tiles'][0]['label']
                page.mouse.click(label['x']*2,label['y']*2)
                assert page.evaluate('downloads') == [1], preset
                path=page.locator('.shape-hit').first
                assert path.get_attribute('aria-label').startswith('Piece 1 '+preset)
                assert path.get_attribute('d')==plan['tiles'][0]['path']
                path.focus();path.press('Enter');path.press('Space')
                assert page.evaluate('downloads') == [1,1,1]
                page.evaluate("""() => document.querySelector('.shape-hit').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true,cancelable:true}))""")
                assert page.evaluate('downloads') == [1,1,1]
            plan=mount('triangle')
            page.mouse.click(241,161)  # Exact shared diagonal in a 2x view.
            assert page.evaluate('downloads') == [1], 'Smaller index owns shared boundary'
            assert page.locator('.shape-hit').evaluate_all('(els)=>els.map(e=>Number(e.dataset.index))') == [2,1]
            for preset,columns in [('triangle',2),('jigsaw',2)]:
                plan=mount(preset,columns)
                assert page.locator('.shape-guide-contrast').count()==len({g['id'] for g in plan['guides']})
                assert page.locator('.shape-guide-color').count()==len({g['id'] for g in plan['guides']})
                assert page.locator('.shape-label').count()==len(plan['tiles'])
                assert page.locator('.shape-label').evaluate_all("els=>els.every(e=>getComputedStyle(e).pointerEvents==='none')")
                assert page.locator('.shape-guide-color').evaluate_all("els=>els.every(e=>e.getAttribute('vector-effect')==='non-scaling-stroke'&&getComputedStyle(e).pointerEvents==='none')")
                if preset == 'jigsaw':
                    point=page.evaluate("""() => {
                      const plan=planFor('jigsaw',1,2),ctx=document.createElement('canvas').getContext('2d');
                      const [a,b]=plan.tiles.map(t=>new Path2D(t.path));
                      for(let y=4;y<157;y++)for(let x=4;x<117;x++){
                        if([[-2,-2],[-2,2],[2,-2],[2,2]].every(([dx,dy])=>ctx.isPointInPath(b,x+dx,y+dy)&&!ctx.isPointInPath(a,x+dx,y+dy)))return {x,y};
                      }
                    }""")
                    assert point, 'Fixture must exercise tab extending into the earlier tile base cell'
                    page.mouse.click(point['x']*2,point['y']*2)
                    assert page.evaluate('downloads') == [2], 'Actual jigsaw tab belongs to tile 2 despite tile 1 base rectangle'
            # A duplicate guide from a caller is harmless; geometry already dedups.
            assert page.evaluate("""() => { const plan=planFor('triangle');plan.guides.push(plan.guides[0]);
              return renderer.createShapeOverlay(plan,{labelFor:t=>String(t.index),onDownload:()=>{}}).querySelectorAll('.shape-guide-color').length;
            }""")==len(page.evaluate("planFor('triangle').guides"))
        check('Actual SVG fill hit areas, blank rejection, boundary priority, keyboard and deduped guides', overlay)

        def overlay_lifecycle():
            results = page.evaluate("""async () => {
              const NativeResizeObserver=window.ResizeObserver;
              const NativeMutationObserver=window.MutationObserver;
              const resizeRecords=[],mutationRecords=[];
              window.ResizeObserver=class extends NativeResizeObserver {
                constructor(callback) {
                  const record={calls:0,disconnected:false};
                  super((entries,observer)=>{record.calls++;callback(entries,observer);});
                  this.record=record;resizeRecords.push(record);
                }
                disconnect(){this.record.disconnected=true;super.disconnect();}
              };
              window.MutationObserver=class extends NativeMutationObserver {
                constructor(callback) {
                  super(callback);this.record={disconnected:false};mutationRecords.push(this.record);
                }
                disconnect(){this.record.disconnected=true;super.disconnect();}
              };
              const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
              const results=[];
              try {
                for(const mode of ['never-mounted','visible-remove','initially-hidden-remove','hidden-remove','ancestor-remove']) {
                  const firstResize=resizeRecords.length,firstMutation=mutationRecords.length;
                  const host=document.createElement('div');
                  host.style.cssText='position:relative;width:482px;height:322px';document.body.append(host);
                  const svg=renderer.createShapeOverlay(planFor('triangle'),{
                    labelFor:t=>String(t.index),onDownload:()=>{}});
                  if(mode==='initially-hidden-remove')host.style.display='none';
                  if(mode!=='never-mounted')host.append(svg);
                  await frames();
                  const mountedActive=mode==='never-mounted'||!resizeRecords[firstResize].disconnected;
                  if(mode==='hidden-remove') {host.style.display='none';await frames();}
                  const callsBeforeRemoval=resizeRecords[firstResize].calls;
                  if(mode==='ancestor-remove')host.remove();else svg.remove();
                  await frames();host.remove();
                  results.push({mode,mountedActive,callsBeforeRemoval,
                    resize:resizeRecords.slice(firstResize),mutation:mutationRecords.slice(firstMutation)});
                }
              } finally {
                window.ResizeObserver=NativeResizeObserver;window.MutationObserver=NativeMutationObserver;
              }
              return results;
            }""")
            for result in results:
                assert result['mountedActive'], ('mounted overlay disconnected before removal', result)
                assert result['resize'] and all(r['disconnected'] for r in result['resize']), ('detached overlay retained ResizeObserver', result)
                assert all(r['disconnected'] for r in result['mutation']), ('cleanup retained MutationObserver', result)
            (OUT/'shape-overlay-lifecycle.json').write_text(json.dumps(results,indent=2))
        check('SVG observer lifecycle cleans never-mounted, visible, hidden and ancestor removals', overlay_lifecycle)

        def label_scale():
            page.evaluate("""() => {
              const plan=geometry.planShapeSplit(4000,2400,{preset:'triangle',rows:2,columns:3});
              document.querySelector('#host').replaceChildren(renderer.createShapeOverlay(plan,{labelFor:t=>String(t.index),onDownload:()=>{}}));
            }""")
            page.wait_for_function("""() => {
              const svg=document.querySelector('.shape-overlay'),label=svg.querySelector('.shape-label');
              return parseFloat(getComputedStyle(label).fontSize)*svg.getBoundingClientRect().width/4000>=10;
            }""", timeout=5000)
            page.locator('#host').evaluate("e=>e.style.width='241px'")
            page.wait_for_function("""() => {
              const svg=document.querySelector('.shape-overlay'),label=svg.querySelector('.shape-label');
              const size=parseFloat(getComputedStyle(label).fontSize)*svg.getBoundingClientRect().width/4000;
              return size>=10&&size<=14;
            }""", timeout=5000)
        check('SVG labels remain readable when large-source previews resize', label_scale)
        assert not errors, errors
        context.close()
        browser.close()
    (OUT/'shape-renderer-report.json').write_text(json.dumps(REPORT,indent=2))
    print(f'{len(REPORT)} checks passed; artifacts: {OUT}',flush=True)
finally:
    server.shutdown()
    server.server_close()
