// 지정한 시각의 정지 프레임(디자인 프레임)을 렌더한다.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
import fs from 'fs'; import path from 'path';
import http from 'http'; import { fileURLToPath } from 'url';
// film/ 폴더를 내장 정적 서버로 띄운다 (외부 서버 불필요)
const FILM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../film');
const TYPES = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.png':'image/png','.json':'application/json'};
const server = http.createServer((req,res)=>{ let p = decodeURIComponent(req.url.split('?')[0]); if(p.endsWith('/')) p+='index.html';
  const f = path.join(FILM,p); if(!f.startsWith(FILM)||!fs.existsSync(f)){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>server.listen(0,r)); const URL0 = `http://localhost:${server.address().port}/index.html`;
const [,, out, times, scale] = process.argv; fs.mkdirSync(out,{recursive:true});
const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:+(scale||1)});
p.on('pageerror',e=>console.log('ERR',e.message)); p.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text())});
await p.goto(URL0); await p.evaluate(()=>window.ready);
for (const t of times.split(',').map(Number)) { await p.evaluate(t=>seek(t), t); await p.waitForTimeout(30); await p.screenshot({path:`${out}/f_${String(t.toFixed(2)).padStart(6,'0')}.png`}); }
await b.close(); server.close();
