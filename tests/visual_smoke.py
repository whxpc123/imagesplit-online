from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json
root=Path(__file__).resolve().parents[1]
out=root/'evidence'/'qa';out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:8805/');expect(page.locator('.tile')).to_have_count(6)
    page.screenshot(path=str(out/'split-desktop.png'))
    boxes={s:page.locator(s).bounding_box() for s in ['#choose','.mode-bar','#download','#preview-canvas']}
    assert all(b['y']+b['height']<900 for b in boxes.values()),boxes
    page.locator('[data-mode="ruler"]').click();page.locator('#add-vertical').click();page.locator('#add-horizontal').click()
    expect(page.get_by_role('slider')).to_have_count(2)
    page.screenshot(path=str(out/'split-rulers.png'))
    page.set_viewport_size({'width':390,'height':844});page.goto('http://127.0.0.1:8805/zh/')
    expect(page.locator('.tile')).to_have_count(6)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(out/'split-mobile-zh.png'))
    page.set_viewport_size({'width':1440,'height':900});page.goto('http://127.0.0.1:8805/merger/')
    expect(page.locator('.merge-cell')).to_have_count(6)
    page.screenshot(path=str(out/'merge-desktop.png'))
    page.locator('#merge-sample').click();expect(page.locator('.merge-item')).to_have_count(3)
    page.screenshot(path=str(out/'merge-sample.png'))
    assert not errors,errors
    (out/'visual-smoke.json').write_text(json.dumps({'status':'PASS','browser':'Chrome headless','desktop':boxes,'mobile':'390x844 emulation, not real phone','page_errors':errors},indent=2))
    browser.close()
print('PASS: desktop first-screen controls, narrow layout, ruler and merger rendering')
