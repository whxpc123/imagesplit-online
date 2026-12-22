"""Real browser exports, independently checked with Pillow and zipfile.
Uses generated fixtures only. BASE_URL can target a verified preview/production.
"""
import io,json,os,re,zipfile,time
from pathlib import Path
from PIL import Image,ImageChops
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get('QA_OUTPUT_DIR',str(ROOT/'evidence'/'qa'))).expanduser().resolve();FIX=OUT/'fixtures';DOWN=OUT/'downloads'
for d in (OUT,FIX,DOWN):d.mkdir(parents=True,exist_ok=True)
BASE=os.environ.get('BASE_URL','http://127.0.0.1:8805').rstrip('/')
original=Image.frombytes('RGB',(1001,667),bytes(v for y in range(667) for x in range(1001) for v in (x%256,y%256,(x+y)%256)))
original.save(FIX/'odd.png')
Image.new('RGBA',(100,50),(255,0,0,255)).save(FIX/'red.png')
Image.new('RGBA',(50,100),(0,0,255,255)).save(FIX/'blue.png')
alpha=Image.new('RGBA',(100,60),(0,0,0,0));alpha.paste((0,255,0,255),(20,10,80,50));alpha.save(FIX/'alpha.png')
exif=Image.Exif();exif[274]=6;Image.new('RGB',(100,50),'red').save(FIX/'rotated.jpg',exif=exif)
Image.new('RGB',(8192,5000),'white').save(FIX/'over-pixels.png')
REPORT=[]
def check(name,fn):
    started=time.monotonic();fn();REPORT.append({'test':name,'status':'PASS','seconds':round(time.monotonic()-started,2)});print('PASS:',name,flush=True)
def image(path):
    img=Image.open(path);img.load();return img
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(viewport={'width':1440,'height':900},accept_downloads=True)
    ctx.add_init_script("window.taskEvents=[];document.addEventListener('imagesplit:task',e=>taskEvents.push(e.detail));")
    page=ctx.new_page();errors=[];requests=[];downloads=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:requests.append({'url':r.url,'method':r.method}))
    page.on('download',lambda d:downloads.append(d.suggested_filename))
    def goto(path='/'):
        page.goto(BASE+path);page.wait_for_load_state('networkidle')
    def load(name):
        page.locator('#file').set_input_files(str(FIX/name));expect(page.locator('#file-name')).to_have_text(name);expect(page.locator('#download')).to_be_enabled()
    def mode(name):page.locator(f'button[data-mode="{name}"]').click()
    def fill(id,value):page.locator('#'+id).fill(str(value));page.locator('#'+id).press('Tab')
    def download(selector,name):
        with page.expect_download(timeout=45000) as got:page.locator(selector).click()
        d=got.value;path=DOWN/name;d.save_as(str(path));assert d.failure() is None;return path
    def tiles(path):
        with zipfile.ZipFile(path) as z:
            assert z.testzip() is None
            return [(n,image(io.BytesIO(z.read(n)))) for n in z.namelist()]
    def compare_grid(path,rows,cols,source=original):
        items=tiles(path);assert len(items)==rows*cols
        for i,(n,img) in enumerate(items):
            r,c=divmod(i,cols);x=source.width*c//cols;y=source.height*r//rows;right=source.width*(c+1)//cols;bottom=source.height*(r+1)//rows
            assert f'_{i+1:03d}_r{r+1}_c{c+1}.' in n,n
            expected=source.crop((x,y,right,bottom)).convert('RGBA')
            assert img.size==expected.size
            assert img.convert('RGBA').tobytes()==expected.tobytes(),n
    goto()
    def firstscreen():
        expect(page.locator('.tile')).to_have_count(0)
        expect(page.locator('#preview')).to_be_hidden()
        expect(page.locator('#download')).to_be_disabled()
        page.locator('#sample').click()
        expect(page.locator('.tile')).to_have_count(6)
        for s in ['#choose','.mode-bar','#preview-canvas','#download']:
            b=page.locator(s).bounding_box();assert b and b['width']>0 and b['height']>0,(s,b)
        assert len(page.locator('button[data-mode]').all())==7
        assert not any(e['name']=='result_ready' for e in page.evaluate('taskEvents'))
    check('Empty startup, explicit sample exposes upload, seven modes, preview and export',firstscreen)
    def oddgrid():
        load('odd.png');page.locator('#settings [data-preset="3x3"]').click();compare_grid(download('#download','odd-3x3.zip'),3,3)
        assert len([e for e in page.evaluate('taskEvents') if e['name']=='result_ready'])==1
        fill('rows',2);fill('rows',3)
        assert len([e for e in page.evaluate('taskEvents') if e['name']=='result_ready'])==1
    check('1001×667 PNG, 3×3 ZIP, exact pixel equality and event deduplication',oddgrid)
    def example_preset():
        mode('vertical')
        before=page.evaluate('taskEvents.length')
        page.locator('[data-example][data-preset="1x2"]').click()
        expect(page.locator('#mode')).to_have_value('grid')
        expect(page.locator('#rows')).to_have_value('1')
        expect(page.locator('#columns')).to_have_value('2')
        expect(page.locator('.tile')).to_have_count(2)
        expect(page.locator('#cut-preview')).to_be_focused()
        expect(page.locator('#cut-preview')).to_be_in_viewport()
        assert page.evaluate('taskEvents.length')==before,'Applying an example should not create a task or generated result'
        compare_grid(download('#download','example-halves.zip'),1,2)
    check('Example preset applies halves to the current image, returns focus to preview and exports exact pixels',example_preset)
    def grid400():
        fill('rows',20);fill('columns',20);expect(page.locator('.tile')).to_have_count(400)
        compare_grid(download('#download','odd-400.zip'),20,20)
    check('400 tiles: independent ZIP CRC, filenames, dimensions and every pixel',grid400)
    def rulers():
        mode('ruler');page.locator('#add-vertical').click();page.locator('#add-vertical').click();page.locator('#add-horizontal').click()
        inputs=page.locator('#ruler-list input');inputs.nth(0).fill('101');inputs.nth(0).press('Tab');inputs.nth(1).fill('700');inputs.nth(1).press('Tab');inputs.nth(2).fill('211');inputs.nth(2).press('Tab')
        items=tiles(download('#download','custom.zip'));assert len(items)==6
        xs=[0,101,700,1001];ys=[0,211,667]
        for i,(_,img) in enumerate(items):
            r,c=divmod(i,3);expected=original.crop((xs[c],ys[r],xs[c+1],ys[r+1])).convert('RGBA');assert img.convert('RGBA').tobytes()==expected.tobytes()
        line=page.get_by_role('slider').first;line.focus();line.press('ArrowRight');expect(line).to_have_attribute('aria-valuenow','102');line.press('Shift+ArrowRight');expect(line).to_have_attribute('aria-valuenow','112')
        b=line.bounding_box();board=page.locator('#ruler-overlay').bounding_box();page.mouse.move(b['x']+b['width']/2,b['y']+b['height']*.8);page.mouse.down();page.mouse.move(board['x']+board['width']*.3,board['y']+board['height']*.8,steps=8);page.mouse.up();assert abs(int(line.get_attribute('aria-valuenow'))-300)<=1
        line.focus();line.press('Delete');expect(page.get_by_role('slider')).to_have_count(2);page.locator('#undo-cuts').click();expect(page.get_by_role('slider')).to_have_count(3)
        page.locator('#clear-cuts').click();expect(page.get_by_role('slider')).to_have_count(0);page.locator('#add-vertical').click();page.locator('#clear-cuts').click();expect(page.get_by_role('slider')).to_have_count(0);page.locator('#undo-cuts').click();expect(page.get_by_role('slider')).to_have_count(1)
        inp=page.locator('#ruler-list input').first;inp.focus();inp.press('Backspace');expect(page.get_by_role('slider')).to_have_count(1)
    check('Custom ruler exact export, mouse drag, numeric entry, keyboard, single-axis clear and undo',rulers)
    def othermodes():
        load('odd.png')
        for m in ['horizontal','vertical']:
            mode(m);fill('pieces',3);compare_grid(download('#download',m+'.zip'),3 if m=='horizontal' else 1,1 if m=='horizontal' else 3)
        mode('pixels');fill('tile-width',400);fill('tile-height',300);items=tiles(download('#download','pixels.zip'));assert len(items)==9;assert items[-1][1].size==(201,67)
        for i,(_,img) in enumerate(items):
            r,c=divmod(i,3);expected=original.crop((400*c,300*r,min(1001,400*c+400),min(667,300*r+300))).convert('RGBA');assert img.convert('RGBA').tobytes()==expected.tobytes()
        mode('carousel');fill('pieces',3)
        for ratio in ['square','portrait']:
            page.locator('#ratio').select_option(ratio);items=tiles(download('#download',ratio+'.zip'))
            uw,uh=(1,1) if ratio=='square' else (4,5);unit=min(1001//(3*uw),667//uh);w,h=unit*uw,unit*uh;x=(1001-w*3)//2;y=(667-h)//2
            for i,(_,img) in enumerate(items):assert img.size==(w,h) and img.convert('RGBA').tobytes()==original.crop((x+i*w,y,x+(i+1)*w,y+h)).convert('RGBA').tobytes()
    check('Strips, remainder tiles and exact square/4:5 carousel crop exports',othermodes)
    def alphaformats():
        mode('grid');fill('rows',1);fill('columns',1);load('alpha.png')
        for fmt in ['png','jpg','webp']:
            page.locator('#format').select_option(fmt);out=image(download('.tile',f'alpha.{fmt}'));assert out.format=={'png':'PNG','jpg':'JPEG','webp':'WEBP'}[fmt];assert out.size==(100,60)
            if fmt=='jpg':assert min(out.convert('RGB').getpixel((0,0)))>250
            else:assert out.convert('RGBA').getpixel((0,0))[3]==0 and out.convert('RGBA').getpixel((50,30))[3]==255
        page.locator('#format').select_option('png');load('rotated.jpg');out=image(download('.tile','exif.png'));assert out.size==(50,100)
    check('PNG transparency, real JPG/WebP encoding and EXIF rotation',alphaformats)
    def invalid():
        accepted_name=page.locator('#file-name').inner_text()
        accepted_info=page.locator('#image-info').inner_text()
        accepted_tiles=page.locator('.tile').count()
        baseline=image(download('.tile','before-rejected-replacement.png')).convert('RGBA')
        def preserved(name):
            expect(page.locator('#download')).to_be_enabled()
            expect(page.locator('#preview')).to_be_visible()
            expect(page.locator('#file-name')).to_have_text(accepted_name)
            expect(page.locator('#image-info')).to_have_text(accepted_info)
            expect(page.locator('.tile')).to_have_count(accepted_tiles)
            output=image(download('.tile',name)).convert('RGBA')
            assert output.size==baseline.size and output.tobytes()==baseline.tobytes(),'Rejected replacement changed the previous export'
        page.locator('#file').set_input_files({'name':'broken.png','mimeType':'image/png','buffer':b'not an image'});expect(page.locator('#status')).to_have_class(re.compile('error'));preserved('after-corrupt-replacement.png')
        page.locator('#file').set_input_files({'name':'bad.svg','mimeType':'image/svg+xml','buffer':b'<svg/>'});expect(page.locator('#status')).to_contain_text('PNG, JPG')
        preserved('after-unsupported-replacement.png')
        page.locator('#file').set_input_files({'name':'too-big.png','mimeType':'image/png','buffer':b'0'*(20*1024*1024+1)});expect(page.locator('#status')).to_contain_text('over 20 MB')
        preserved('after-oversize-replacement.png')
        page.locator('#file').set_input_files(str(FIX/'over-pixels.png'));expect(page.locator('#status')).to_contain_text('40 megapixels',timeout=20000)
        preserved('after-pixel-cap-replacement.png')
        load('odd.png');fill('rows',0);expect(page.locator('#download')).to_be_disabled();fill('rows',1);expect(page.locator('#download')).to_be_enabled()
    check('Rejected replacements preserve downloadable pixels; input limits and invalid settings recover',invalid)
    def cancel():
        fill('rows',20);fill('columns',20);n=len(downloads);page.locator('#download').click();expect(page.locator('#cancel')).to_be_visible();page.locator('#cancel').click();expect(page.locator('#status')).to_contain_text('cancelled');assert len(downloads)==n
        page.locator('#download').click();page.locator('#file').set_input_files(str(FIX/'red.png'));expect(page.locator('#file-name')).to_have_text('red.png');fill('rows',1);fill('columns',1);out=image(download('.tile','replacement.png'));assert out.size==(100,50) and out.convert('RGB').getpixel((0,0))==(255,0,0)
    check('Cancel export and replace image without stale download',cancel)
    def paste_drop():
        payload=list((FIX/'blue.png').read_bytes())
        page.evaluate("bytes=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(bytes)],'pasted.png',{type:'image/png'}));document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true}));}",payload)
        expect(page.locator('#file-name')).to_have_text('pasted.png')
        page.evaluate("bytes=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(bytes)],'dropped.png',{type:'image/png'}));document.querySelector('#drop-zone').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));}",payload)
        expect(page.locator('#file-name')).to_have_text('dropped.png')
    check('Image paste and file drop event handlers (synthetic browser events)',paste_drop)
    def mobile():
        for width in [320,390,768]:
            page.set_viewport_size({'width':width,'height':844});goto('/zh/');page.locator('#sample').click();expect(page.locator('.tile')).to_have_count(6)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            assert page.locator('.preview-panel').bounding_box()['y']<page.locator('#settings').bounding_box()['y']
        page.set_viewport_size({'width':390,'height':844});goto('/zh/');page.locator('#sample').click();expect(page.locator('.tile')).to_have_count(6);mode('ruler');page.locator('#add-vertical').click();line=page.get_by_role('slider').first;line.scroll_into_view_if_needed();b=line.bounding_box();board=page.locator('#ruler-overlay').bounding_box();cdp=ctx.new_cdp_session(page)
        for typ,x in [('touchStart',b['x']+b['width']/2),('touchMove',board['x']+board['width']*.7)]:cdp.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[{'x':x,'y':b['y']+b['height']*.8}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});assert abs(int(line.get_attribute('aria-valuenow'))-1260)<=2
        page.set_viewport_size({'width':1440,'height':900})
    check('320/390/768 narrow layouts and emulated touch ruler drag (not real phone)',mobile)
    goto('/merger/')
    def merge_grid():
        fill('merge-width',200);fill('merge-height',100);page.locator('[data-merge-preset="1x2"]').click()
        page.locator('#merge-files').set_input_files([str(FIX/'red.png'),str(FIX/'blue.png')]);expect(page.locator('.merge-item')).to_have_count(2)
        out=image(download('#merge-download','merge-contain.png')).convert('RGBA');assert out.size==(200,100);assert out.getpixel((0,0))[3]==0;assert out.getpixel((50,50))==(255,0,0,255);assert out.getpixel((150,50))==(0,0,255,255)
        page.locator('#merge-fill').select_option('cover');out=image(download('#merge-download','merge-cover.png')).convert('RGBA');assert out.getpixel((0,0))==(255,0,0,255);assert out.getpixel((199,99))==(0,0,255,255)
        page.locator('#merge-background').select_option('color');page.locator('#merge-color').fill('#ffffff');fill('merge-gap',5);out=image(download('#merge-download','merge-gap.png')).convert('RGB');assert all(out.getpixel((x,50))==(255,255,255) for x in range(98,103))
        page.get_by_role('button',name='Move image 1 later',exact=True).click();out=image(download('#merge-download','merge-reorder.png')).convert('RGB');assert out.getpixel((10,10))==(0,0,255)
        with page.expect_file_chooser() as chooser:page.get_by_role('button',name='Replace image in cell 1',exact=True).click()
        chooser.value.set_files(str(FIX/'red.png'));expect(page.locator('.merge-item').first).to_contain_text('red.png')
        for fmt in ['jpg','webp']:
            page.locator('#merge-format').select_option(fmt);assert image(download('#merge-download','merged.'+fmt)).format=={'jpg':'JPEG','webp':'WEBP'}[fmt]
        page.locator('#merge-format').select_option('png');items=tiles(download('#merge-zip','merged.zip'));assert len(items)==1 and items[0][0]=='merged.png'
    check('Merger contain/cover, gap pixels, reorder, replace and PNG/JPG/WebP/ZIP',merge_grid)
    def merge_custom():
        page.locator('#merge-reset').click();page.locator('[data-merge-mode="custom"]').click();fill('merge-gap',0);page.locator('#merge-add-x').click();inp=page.locator('#merge-ruler-list input');inp.fill('70');inp.press('Tab')
        page.locator('#merge-files').set_input_files([str(FIX/'red.png'),str(FIX/'blue.png')]);expect(page.locator('.merge-item')).to_have_count(2)
        out=image(download('#merge-download','merge-custom.png')).convert('RGB');assert out.getpixel((69,50))==(255,0,0) and out.getpixel((70,50))==(0,0,255)
        page.locator('#merge-clear').click();expect(page.locator('#merge-download')).to_be_disabled();page.locator('#merge-undo').click();expect(page.locator('#merge-download')).to_be_enabled()
        fill('merge-width',10000);fill('merge-height',5000);expect(page.locator('#merge-download')).to_be_disabled();fill('merge-width',200);fill('merge-height',100);expect(page.locator('#merge-download')).to_be_enabled()
        # Hold the real encoder's completion callback: a 200x100 export can finish
        # before a human/Playwright clicks Cancel. This tests cancellation state,
        # not a timing assumption about the speed of this computer.
        before=len(downloads)
        page.evaluate("""()=>{window.originalToBlob=HTMLCanvasElement.prototype.toBlob;window.releaseEncoding=null;HTMLCanvasElement.prototype.toBlob=function(callback,...args){window.originalToBlob.call(this,blob=>{window.releaseEncoding=()=>callback(blob)},...args)}}""")
        page.locator('#merge-download').click()
        page.evaluate("async()=>{for(let n=0;n<200;n++){if(typeof window.releaseEncoding==='function')return;await new Promise(resolve=>setTimeout(resolve,10));}throw new Error('Encoder did not reach the cancellation gate');}")
        page.locator('#merge-cancel').click()
        page.evaluate('()=>{HTMLCanvasElement.prototype.toBlob=window.originalToBlob;window.releaseEncoding()}')
        expect(page.locator('#merge-download')).to_be_enabled();expect(page.locator('#merge-status')).to_contain_text('cancelled');assert len(downloads)==before
        page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');page.screenshot(path=str(OUT/'merge-mobile.png'));page.set_viewport_size({'width':1440,'height':900})
    check('Custom merger exact cell boundary, overflow protection, undo, limits and cancel',merge_custom)
    def seo():
        for path in ['/','/zh/','/merger/','/privacy/']:
            goto(path);assert page.locator('h1').count()==1
            assert page.locator('link[rel=canonical]').get_attribute('href')=='https://www.imagesplit.online'+path
        if BASE=='https://www.imagesplit.online':assert 'noindex' not in ctx.request.get(BASE+'/').headers.get('x-robots-tag','')
        assert ctx.request.get(BASE+'/not-a-page-qa').status==404
        for old,new in [('/index.html','/'),('/merger.html','/merger/')]:
            r=ctx.request.get(BASE+old,max_redirects=0);assert r.status in (301,308),(old,r.status);assert r.headers['location'].endswith(new)
        assert 'https://www.imagesplit.online/sitemap.xml' in ctx.request.get(BASE+'/robots.txt').text()
        assert 'https://imagesplit.online/' not in ctx.request.get(BASE+'/sitemap.xml').text()
    check('Canonical, page titles/H1, old URLs, robots/sitemap and genuine 404',seo)
    def privacy():
        external=[r for r in requests if r['url'].startswith('http') and not r['url'].startswith(BASE+'/')]
        assert not external,external
        assert not [r for r in requests if r['method'] not in ('GET','HEAD')]
        assert not errors,errors
    check('No third-party image requests/uploads and no uncaught browser errors',privacy)
    browser.close()
(OUT/os.environ.get('REPORT_NAME','browser-results.json')).write_text(json.dumps({'base_url':BASE,'status':'PASS','tests':REPORT,'browser':'isolated headless Chrome','real_phone':'NOT_TESTED','requests':requests,'page_errors':errors},indent=2))
print(f'PASS: {len(REPORT)} browser acceptance groups on {BASE}')
