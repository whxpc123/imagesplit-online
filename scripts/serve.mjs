import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve('dist'),port=Number(process.env.PORT||8805);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.json':'application/json','.xml':'application/xml','.txt':'text/plain'};
const headers=Object.fromEntries((await readFile('dist/_headers','utf8')).split('\n').filter(x=>x.startsWith('  ')).map(x=>{const i=x.indexOf(':');return[x.slice(2,i),x.slice(i+1).trim()];}));
http.createServer(async(req,res)=>{
  try{
    let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const redirects={'/index.html':'/','/merger.html':'/merger/','/merger':'/merger/','/zh':'/zh/','/privacy':'/privacy/'};
    if(redirects[path]){res.writeHead(301,{Location:redirects[path]});res.end();return;}
    let file=resolve(root,`.${path}`),code=200;
    if(!file.startsWith(root+sep)&&file!==root)throw new Error('Invalid path');
    try{if((await stat(file)).isDirectory())file=resolve(file,'index.html');await stat(file);}catch{file=resolve(root,'404.html');code=404;}
    const data=await readFile(file);res.writeHead(code,{...headers,'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(400);res.end('Bad request');}
}).listen(port,'127.0.0.1',()=>console.log(`ImageSplit: http://127.0.0.1:${port}`));
