import concurrent.futures,json,re,subprocess
from pathlib import Path
OUT=Path(__file__).resolve().parents[1]/'evidence'/'qa'
urls=['https://www.imagesplit.online/','https://www.imagesplit.online/index.html','https://www.imagesplit.online/merger.html','https://www.imagesplit.online/merger/','https://www.imagesplit.online/zh/','https://www.imagesplit.online/privacy/','https://www.imagesplit.online/version.json','https://www.imagesplit.online/not-a-real-page-qa','https://imagesplit.online/','https://imagesplit.online/merger/','http://imagesplit.online/','http://www.imagesplit.online/','https://imagesplit-online.pages.dev/','https://www.imagesplit.online/robots.txt','https://www.imagesplit.online/sitemap.xml']
def fetch(url):
    r=subprocess.run(['curl','-sS','-L','--max-redirs','6','--max-time','30','-w','\n__META__%{json}',url],capture_output=True,text=True)
    if '\n__META__' not in r.stdout:return {'url':url,'error':r.stderr,'exit':r.returncode}
    body,raw=r.stdout.rsplit('\n__META__',1);meta=json.loads(raw)
    result={'url':url,'status':meta['http_code'],'final_url':meta['url_effective'],'redirects':meta['num_redirects'],'seconds':meta['time_total'],'ssl_verify':meta['ssl_verify_result'],'exit':r.returncode}
    if '<title>' in body:result['title']=re.search(r'<title>(.*?)</title>',body).group(1)
    if 'version.json' in url:
        try:result['version']=json.loads(body)
        except:result['body']=body[:300]
    if r.returncode:result['error']=r.stderr
    return result
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:results=list(pool.map(fetch,urls))
for r in results:print(json.dumps(r),flush=True)
(OUT/'production-http.json').write_text(json.dumps(results,indent=2))
assert all(r['status']==(404 if 'not-a-real-page' in r['url'] else 200) and r['exit']==0 for r in results), 'One or more routes failed'
assert all(r['final_url'].startswith('https://www.imagesplit.online/') for r in results)
assert next(r for r in results if 'version.json' in r['url'])['version']['version']==json.loads((OUT.parents[1]/'dist'/'version.json').read_text())['version']
print('PASS: 15 production HTTP, TLS, redirect and route cases')
