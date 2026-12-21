import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=new Map([['/','demo/index.html'],['/app.js','demo/app.js'],['/demo/','demo/index.html'],['/demo/index.html','demo/index.html'],['/demo/app.js','demo/app.js'],['/src/index.js','src/index.js']]);
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(req.method!=='GET'||!manifest.has(pathname)){res.writeHead(404);res.end('Not found');return;}
  const file=manifest.get(pathname);
  try{
    const content=await fs.readFile(path.join(root,file));
    res.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(content);
  }catch{res.writeHead(500);res.end('Could not read file');}
});
server.listen(Number(process.env.PORT??4173),'127.0.0.1',()=>console.log('Demo: http://127.0.0.1:'+server.address().port+'/demo/'));
