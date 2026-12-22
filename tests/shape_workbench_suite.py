"""Real workbench acceptance. Isolated headless Chrome; generated fixtures only.
BASE_URL=http://127.0.0.1:8870 QA_OUTPUT_DIR=/absolute/output uv run --with pillow --with playwright python tests/shape_workbench_suite.py
No production upload, deployment, or user browser profile is used.
"""
import io, json, os, time, traceback, zipfile
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BASE_URL', 'http://127.0.0.1:8870').rstrip('/')
OUT = Path(os.environ.get('QA_OUTPUT_DIR', '/tmp/imagesplit-shapes-workbench')).resolve()
FIX, DOWN, SHOTS = (OUT / x for x in ('fixtures', 'downloads', 'screenshots'))
for folder in (OUT, FIX, DOWN, SHOTS): folder.mkdir(parents=True, exist_ok=True)
W, H = 1001, 667
SOURCE = Image.frombytes('RGB', (W, H), bytes(v for y in range(H) for x in range(W) for v in (x % 256, y % 256, (x + y) % 256))).convert('RGBA')
SOURCE.save(FIX / 'odd.png')
alpha = SOURCE.copy(); alpha.putalpha(128); alpha.save(FIX / 'alpha.png')
for name, color in [('white', 'white'), ('dark', '#111111')]: Image.new('RGB', (W, H), color).save(FIX / (name + '.png'))
text = Image.new('RGB', (W, H), 'white'); draw = ImageDraw.Draw(text)
for y in range(0, H, 14): draw.text((0, y), 'ImageSplit 0123456789 abcdefghijklmnopqrstuvwxyz ' * 5, fill='black')
text.save(FIX / 'text.png')
Image.new('RGB', (12, 12), 'red').save(FIX / 'small.png')
REPORT = {'base_url': BASE, 'browser': 'isolated headless Chrome', 'real_phone': 'NOT_TESTED', 'groups': [], 'downloads': [], 'languages': [], 'page_errors': [], 'status': 'RUNNING'}

def decoded(data):
    image = Image.open(io.BytesIO(data)); image.load(); return image

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    context = browser.new_context(viewport={'width':1440, 'height':1000}, accept_downloads=True)
    page = context.new_page(); requests = []; observed_downloads = []
    page.on('request', lambda r: requests.append({'url':r.url, 'method':r.method}))
    page.on('download', lambda d: observed_downloads.append(d.suggested_filename))
    page.on('pageerror', lambda e: REPORT['page_errors'].append(str(e)))
    def check(name, fn):
        started = time.monotonic()
        try: fn()
        except Exception:
            REPORT['groups'].append({'name':name, 'status':'FAIL', 'error':traceback.format_exc()})
            page.screenshot(path=str(SHOTS / 'failure.png'), full_page=True)
            raise
        REPORT['groups'].append({'name':name, 'status':'PASS', 'seconds':round(time.monotonic()-started, 2)})
        print('PASS:', name, flush=True)
    def goto(path='/'):
        page.goto(BASE + path); page.wait_for_load_state('networkidle')
    def fill(id, value):
        if id == 'quality':
            page.locator('#quality').evaluate('(e,v)=>{e.value=String(v);e.dispatchEvent(new Event("input",{bubbles:true}))}',value)
        else:
            page.locator('#'+id).fill(str(value)); page.locator('#'+id).press('Tab')
    def mode(value): page.locator('button[data-mode="'+value+'"]').click()
    def load(name, valid=True):
        page.locator('#file').set_input_files(str(FIX / name)); expect(page.locator('#file-name')).to_have_text(name)
        if valid: expect(page.locator('#download')).to_be_enabled()
    def preset(value):
        group = 'complete' if value in ('triangle', 'jigsaw') else 'crop'
        page.locator('#shape-group').select_option(group); page.locator('#shape-preset').select_option(value)
    def plan():
        return page.evaluate("""async()=>{const g=await import('/shape-geometry.mjs');return g.planShapeSplit(1001,667,{preset:document.querySelector('#shape-preset').value,rows:Number(document.querySelector('#rows').value),columns:Number(document.querySelector('#columns').value)})}""")
    def download(selector, label, action=None):
        # Chrome rate-limits rapid automatic file downloads. Space real user
        # actions so a fast QA host does not trip that browser-level limit.
        page.wait_for_timeout(250)
        with page.expect_download(timeout=45000) as pending:
            if action: action()
            else: page.locator(selector).click()
        item = pending.value; destination = DOWN / label; item.save_as(str(destination)); assert item.failure() is None
        REPORT['downloads'].append({'file':str(destination), 'suggested_filename':item.suggested_filename})
        return destination.read_bytes(), item.suggested_filename
    def click_source(x, y):
        page.locator('#preview').scroll_into_view_if_needed(); rect = page.locator('.shape-overlay').bounding_box()
        page.mouse.click(rect['x']+x/W*rect['width'], rect['y']+y/H*rect['height'])
    def source_pixels(image, tile, source=SOURCE):
        out = image.convert('RGBA'); assert out.size == (tile['width'], tile['height'])
        full = 0
        # Every full-alpha pixel must be the same original source coordinate;
        # output labels/guides or an incorrect source offset violate this.
        for y in range(out.height):
            for x in range(out.width):
                rgba = out.getpixel((x,y))
                if rgba[3] == 255:
                    assert rgba == source.getpixel((x+tile['x'],y+tile['y'])), (tile['index'],x,y,rgba)
                    full += 1
        assert full > 0, tile['index']
    try:
        goto()
        def startup():
            expect(page.locator('#preview')).to_be_hidden(); expect(page.locator('.tile')).to_have_count(0)
            expect(page.locator('#download')).to_be_disabled(); expect(page.locator('button[data-mode]')).to_have_count(7)
            assert not any('/sample.svg' in r['url'] for r in requests)
            expect(page.locator('#preview-all')).to_have_attribute('aria-pressed','true')
            assert not any('google-analytics' in r['url'] or 'googletagmanager' in r['url'] for r in requests)
            page.screenshot(path=str(SHOTS/'startup-desktop.png'), full_page=True)
        check('Empty startup, whole-image default, seven modes and localhost analytics off', startup)
        load('odd.png'); mode('shapes'); fill('rows',2); fill('columns',3)
        def six_presets():
            for shape in ('triangle','jigsaw','circle','heart','star','hexagon'):
                preset(shape); expect(page.locator('#download')).to_be_enabled(); current = plan()
                expected_count = 12 if shape == 'triangle' else 6
                expect(page.locator('.tile')).to_have_count(expected_count)
                expect(page.locator('.shape-hit')).to_have_count(expected_count)
                singles = []
                for i, tile in enumerate(current['tiles']):
                    data, name = download(f'.tile:nth-child({i+1})', f'{shape}-single-{i+1:03d}.png')
                    assert '_'+shape+'_' in name and name.endswith('.png')
                    im = decoded(data); assert im.format == 'PNG'; source_pixels(im,tile)
                    singles.append((name,im.convert('RGBA')))
                data, _ = download('#download', shape+'.zip')
                with zipfile.ZipFile(io.BytesIO(data)) as archive:
                    names = archive.namelist(); assert len(names) == expected_count == len(set(names)); assert archive.testzip() is None
                    for i, name in enumerate(names):
                        image = decoded(archive.read(name)).convert('RGBA')
                        assert name == singles[i][0] and image.size == singles[i][1].size and image.tobytes() == singles[i][1].tobytes()
                # Exercise a genuine pointer hit in a guaranteed interior label.
                tile=current['tiles'][0]
                data, name = download(None, shape+'-preview-click.png', lambda:click_source(tile['label']['x'],tile['label']['y']))
                assert decoded(data).convert('RGBA').tobytes() == singles[0][1].tobytes()
                if shape=='jigsaw':
                    protrusions=[]
                    for tile, (_, image) in zip(current['tiles'],singles):
                        left=W*(tile['column']-1)//3; right=W*tile['column']//3
                        top=H*(tile['row']-1)//2; bottom=H*tile['row']//2
                        for y in range(image.height):
                            for x in range(image.width):
                                if image.getpixel((x,y))[3] == 255 and not (left <= x+tile['x'] < right and top <= y+tile['y'] < bottom): protrusions.append((tile['index'],x,y)); break
                            if protrusions and protrusions[-1][0]==tile['index']:break
                    assert protrusions, 'No exported jigsaw protrusions outside base cells'
                page.locator('#cut-preview').scroll_into_view_if_needed(); page.screenshot(path=str(SHOTS/(shape+'-desktop.png')),full_page=True)
        check('Six real preset downloads: all 42 singles equal ZIP pixels/names; source coordinates; jigsaw tabs; interior clicks',six_presets)
        def hits_keyboard():
            preset('circle'); fill('rows',1); fill('columns',1)
            before=len(observed_downloads); click_source(1,1); page.wait_for_timeout(150); assert len(observed_downloads)==before
            for key in ('Enter','Space'):
                hit=page.locator('.shape-hit'); hit.focus(); expect(hit).to_be_focused()
                assert hit.get_attribute('aria-label') and '1001' not in hit.get_attribute('aria-label') # actual crop width, not source width
                data,_=download(None,'keyboard-'+key+'.png',lambda:hit.press(key)); assert decoded(data).format=='PNG'
            boxes=page.locator('.tile').evaluate_all('(els)=>els.map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height]})')
            assert all(w>=44 and h>=44 for w,h in boxes)
            preset('triangle'); current=plan(); a=current['tiles'][0]
            # Odd source dimensions require half-pixel coordinates on the diagonal.
            # Align this SVG's display so the shared midpoint is an integer CSS
            # pointer coordinate; MouseEvent client coordinates round to pixels.
            page.locator('.shape-overlay').evaluate('(e)=>e.setAttribute("style","position:fixed;left:0.5px;top:0.5px;width:1001px;height:667px;z-index:99999")')
            data,name=download(None,'triangle-boundary.png',lambda:page.mouse.click(501,334)); assert '_001_' in name,name
            page.locator('.shape-overlay').evaluate('(e)=>e.removeAttribute("style")')
            preset('jigsaw'); fill('columns',2); current=plan()
            page.locator('.shape-overlay').evaluate('(e)=>e.setAttribute("style","position:fixed;left:0;top:0;width:1001px;height:667px;z-index:99999")')
            data,name=download(None,'jigsaw-flat-boundary.png',lambda:page.mouse.click(500,60)); assert '_001_' in name,name
            page.locator('.shape-overlay').evaluate('(e)=>e.removeAttribute("style")')
        check('Transparent blank stays inert, true SVG interior/boundary priority, Enter/Space and 44px result targets',hits_keyboard)
        def encoding():
            preset('circle'); fill('rows',1); fill('columns',1)
            for fmt in ('webp','jpg'):
                page.locator('#format').select_option(fmt)
                data,_=download('.tile','circle.'+fmt); im=decoded(data); assert im.format=={'webp':'WEBP','jpg':'JPEG'}[fmt]
                if fmt=='webp': assert im.convert('RGBA').getpixel((0,0))[3]==0
                else:
                    assert min(im.convert('RGB').getpixel((0,0)))>250
                    expect(page.locator('#shape-format-note')).to_be_visible()
                    assert page.locator('#preview-canvas').evaluate('(c)=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data)')==[255,255,255,255]
                    assert page.locator('.tile canvas').evaluate('(c)=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data)')==[255,255,255,255]
            preset('triangle'); expect(page.locator('#shape-format-note')).to_contain_text('PNG')
            assert page.locator('#preview-canvas').evaluate('(c)=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data)')==list(SOURCE.getpixel((0,0)))
            page.locator('#format').select_option('png'); load('alpha.png'); preset('circle')
            data,_=download('.tile','source-alpha.png'); im=decoded(data).convert('RGBA'); assert im.getpixel((im.width//2,im.height//2))[3]==128
            assert im.getpixel((0,0))[3]==0
            load('odd.png')
        check('Real WebP alpha/JPG white MIME, JPG note and preview/thumbnail behavior, original source alpha', encoding)
        def state():
            mode('grid'); page.locator('#format').select_option('jpg'); fill('quality',63)
            mode('shapes'); expect(page.locator('#format')).to_have_value('png'); fill('rows',2);fill('columns',3)
            preset('star'); page.locator('#format').select_option('webp');fill('quality',74)
            page.locator('#shape-group').select_option('complete'); page.locator('#shape-preset').select_option('jigsaw')
            page.locator('#shape-group').select_option('crop');expect(page.locator('#shape-preset')).to_have_value('star')
            mode('grid'); expect(page.locator('#format')).to_have_value('jpg');expect(page.locator('#quality')).to_have_value('63')
            mode('shapes');expect(page.locator('#shape-preset')).to_have_value('star');expect(page.locator('#format')).to_have_value('webp');expect(page.locator('#quality')).to_have_value('74')
            page.locator('#settings [data-preset="2x2"]').click(); expect(page.locator('#mode')).to_have_value('shapes');expect(page.locator('#shape-preset')).to_have_value('star');expect(page.locator('.tile')).to_have_count(4)
            # The fixture starts with defaults in a new document: first entry is PNG92.
            probe=context.new_page();probe.goto(BASE+'/');probe.wait_for_load_state('networkidle');probe.locator('#format').select_option('jpg');probe.locator('button[data-mode="shapes"]').click()
            expect(probe.locator('#format')).to_have_value('png');expect(probe.locator('#quality')).to_have_value('92');probe.close()
        check('Per-family format/quality, per-group preset memory, first-entry PNG92 and shape quick-template retention',state)
        def limits_recovery():
            page.locator('#format').select_option('png'); preset('triangle'); fill('rows',20);fill('columns',10);expect(page.locator('.tile')).to_have_count(400)
            fill('columns',11);expect(page.locator('#download')).to_be_disabled();expect(page.locator('.tile')).to_have_count(0);expect(page.locator('.shape-hit')).to_have_count(0)
            fill('columns',10);fill('rows',0);expect(page.locator('#download')).to_be_disabled();fill('rows',1);fill('columns',1);expect(page.locator('.tile')).to_have_count(2)
            preset('jigsaw');expect(page.locator('#download')).to_be_disabled();fill('columns',2);expect(page.locator('.tile')).to_have_count(2)
            load('small.png',False);expect(page.locator('#download')).to_be_disabled();expect(page.locator('.tile')).to_have_count(0)
            preset('circle');fill('rows',2);fill('columns',2);expect(page.locator('#download')).to_be_disabled();fill('rows',1);fill('columns',1);expect(page.locator('.tile')).to_have_count(1)
            load('odd.png'); data,_=download('.tile','before-bad.png')
            page.locator('#file').set_input_files({'name':'bad.png','mimeType':'image/png','buffer':b'broken'});expect(page.locator('#status')).to_have_class(__import__('re').compile('error'))
            expect(page.locator('#file-name')).to_have_text('odd.png');expect(page.locator('#download')).to_be_enabled();after,_=download('.tile','after-bad.png');assert decoded(data).tobytes()==decoded(after).tobytes()
        check('400 actual triangle limit, 1x1 semantics, invalid/minimum grids clear old hits, rejected upload pixel recovery', limits_recovery)
        def cancellation():
            preset('circle');fill('rows',2);fill('columns',3);page.locator('#format').select_option('webp')
            def gate():
                page.evaluate('''()=>{window.qaOriginal=HTMLCanvasElement.prototype.toBlob;window.qaRelease=null;HTMLCanvasElement.prototype.toBlob=function(cb,...args){qaOriginal.call(this,b=>{window.qaRelease=()=>cb(b)},...args)}}''')
            def release():page.evaluate('()=>{HTMLCanvasElement.prototype.toBlob=qaOriginal;qaRelease()}')
            def waitgate():page.wait_for_function('()=>typeof qaRelease==="function"')
            for selector,action,name in [('.tile',lambda:fill('quality',67),'single-quality'),('#download',lambda:fill('quality',68),'zip-quality'),('#download',lambda:page.locator('#cancel').click(),'explicit-cancel'),('#download',lambda:preset('star'),'preset-change'),('#download',lambda:mode('grid'),'mode-change')]:
                if page.locator('#mode').input_value()!='shapes':mode('shapes')
                before=len(observed_downloads);gate();page.locator(selector).first.click();waitgate();action();release();page.wait_for_timeout(150);assert len(observed_downloads)==before,name
                expect(page.locator('#download')).to_be_enabled();expect(page.locator('#file-name')).to_have_text('odd.png')
            mode('shapes');before=len(observed_downloads);gate();page.locator('#download').click();waitgate();load('white.png');release();page.wait_for_timeout(150);assert len(observed_downloads)==before
            load('odd.png')
            # Display-only line colors do not invalidate an in-flight encoding.
            gate();before=len(observed_downloads)
            with page.expect_download() as result:
                page.locator('.tile').first.click();waitgate();page.locator('input[name="line-color"][value="teal"]').check();release()
            result.value.save_as(str(DOWN/'color-does-not-cancel.webp'));assert len(observed_downloads)==before+1
        check('Held real encoding: cancel, quality, preset/mode/source changes suppress stale single/ZIP; colors preserve exports', cancellation)
        def fixtures_wheel():
            page.locator('#format').select_option('png');preset('jigsaw');fill('rows',2);fill('columns',3)
            for fixture in ('white','dark','text','alpha'):
                load(fixture+'.png');page.locator('#cut-preview').scroll_into_view_if_needed();page.screenshot(path=str(SHOTS/(fixture+'-jigsaw.png')),full_page=True)
                assert page.locator('.shape-guide-color').count()>0
                assert page.locator('.shape-guide-color').first.evaluate('(e)=>getComputedStyle(e).stroke') not in ('none','rgba(0, 0, 0, 0)')
            load('odd.png');page.locator('#preview-all').click();page.locator('#preview-stage').scroll_into_view_if_needed()
            rect=page.locator('#preview-stage').bounding_box();page.mouse.move(rect['x']+rect['width']/2,rect['y']+rect['height']/2)
            before=page.evaluate('scrollY');page.mouse.wheel(0,260);page.wait_for_timeout(150)
            assert page.evaluate('scrollY') != before or page.locator('#preview-stage').evaluate('(e)=>e.scrollTop')>0
            expect(page.locator('#preview-all')).to_have_attribute('aria-pressed','true')
        check('White/dark/text/transparent fixtures, visible guide strokes, wheel propagates and does not zoom',fixtures_wheel)
        def locales_responsive():
            paths=['/','/zh/','/ja/','/ko/','/zh-tw/','/es/','/fr/','/de/','/pt/','/ru/','/th/']
            for path in paths:
                goto(path);expect(page.locator('.tile')).to_have_count(0);page.locator('#sample').click();expect(page.locator('.tile')).to_have_count(6);mode('shapes');preset('heart')
                expect(page.locator('#shape-controls')).to_be_visible();expect(page.locator('#crop-note')).not_to_be_empty()
                assert page.evaluate('Boolean(document.querySelector("#shape-controls").compareDocumentPosition(document.querySelector(".template-grid")) & Node.DOCUMENT_POSITION_FOLLOWING)')
                controls=page.locator('#shape-controls select').evaluate_all('(els)=>els.every(e=>{const l=document.querySelector(`label[for="${e.id}"]`);return l&&l.textContent.trim()})');assert controls
                for width in (320,390,768,1440):
                    page.set_viewport_size({'width':width,'height':900}); assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,width)
                    assert page.locator('#shape-controls').bounding_box()['width']>0
                    for id in ('shape-group','shape-preset','rows','columns','format'):
                        assert page.locator('#'+id).bounding_box()['width']>=40,(path,width,id)
                    email=page.locator('a[href="mailto:xiangpengcheng724@gmail.com"]');expect(email.locator('span').last).to_have_text('xiangpengcheng724@gmail.com');expect(email.locator('span').first).not_to_be_empty();expect(email).to_be_visible()
                    if width==390:page.screenshot(path=str(SHOTS/((path.strip('/').replace('/','-') or 'en')+'-390.png')),full_page=True)
                REPORT['languages'].append({'path':path,'widths':[320,390,768,1440],'status':'PASS'})
            for path in ('/merger/','/privacy/'):
                goto(path);email=page.locator('a[href="mailto:xiangpengcheng724@gmail.com"]');expect(email.locator('span').last).to_have_text('xiangpengcheng724@gmail.com');expect(email.locator('span').first).not_to_be_empty();expect(email).to_be_visible()
                page.set_viewport_size({'width':320,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.set_viewport_size({'width':390,'height':844});goto('/zh/');page.locator('#sample').click();mode('shapes');preset('jigsaw');page.screenshot(path=str(SHOTS/'zh-mobile-390.png'),full_page=True)
            page.set_viewport_size({'width':1440,'height':1000});page.screenshot(path=str(SHOTS/'zh-desktop-1440.png'),full_page=True)
        check('11 languages at 320/390/768/1440, readable labeled controls and exact shared footer email incl merger/privacy',locales_responsive)
        def privacy():
            assert not REPORT['page_errors'],REPORT['page_errors']
            assert not [r for r in requests if not r['url'].startswith(BASE+'/')],requests
            assert not [r for r in requests if r['method'] not in ('GET','HEAD')]
        check('No uncaught errors, third-party requests, image uploads or local production analytics',privacy)
        REPORT['status']='PASS'
    except Exception:
        REPORT['status']='FAIL';raise
    finally:
        REPORT['requests']=requests
        (OUT/'shape-workbench-results.json').write_text(json.dumps(REPORT,indent=2))
        browser.close()
print('PASS:',len(REPORT['groups']),'workbench acceptance groups',flush=True)
