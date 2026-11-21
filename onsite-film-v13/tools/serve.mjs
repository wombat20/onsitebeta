import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.argv[2]; const port = +process.argv[3] || 8800;
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.mp4':'video/mp4','.jpg':'image/jpeg','.webp':'image/webp'};
http.createServer((req,res)=>{ let p = decodeURIComponent(req.url.split('?')[0]); if(p.endsWith('/')) p+='index.html';
 const f = path.join(root,p); if(!f.startsWith(root)||!fs.existsSync(f)){res.writeHead(404);return res.end('nf');}
 res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);
}).listen(port,()=>console.log('serving',root,port));
