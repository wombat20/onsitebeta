// 프레임 단위 결정적 렌더링: seek(t) → 캡처 → ffmpeg. 워커 N개로 구간 분할 후 이어붙인다.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
import { spawn } from 'child_process'; import fs from 'fs'; import path from 'path';
import http from 'http'; import { fileURLToPath } from 'url';
// film/ 폴더를 내장 정적 서버로 띄운다 (외부 서버 불필요)
const FILM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../film');
const TYPES = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.png':'image/png','.json':'application/json'};
const server = http.createServer((req,res)=>{ let p = decodeURIComponent(req.url.split('?')[0]); if(p.endsWith('/')) p+='index.html';
  const f = path.join(FILM,p); if(!f.startsWith(FILM)||!fs.existsSync(f)){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>server.listen(0,r)); const URL0 = `http://localhost:${server.address().port}/index.html`;
const [,, outFile, fpsArg, workersArg, fromArg, toArg] = process.argv;
const FPS = +(fpsArg||30), NW = +(workersArg||4);
const tmp = path.resolve(path.dirname(outFile), '_seg'); fs.mkdirSync(tmp,{recursive:true});
const b = await chromium.launch({args:['--disable-gpu-vsync','--force-color-profile=srgb']});
const probe = await b.newPage(); await probe.goto(URL0); await probe.evaluate(()=>window.ready);
const DUR = await probe.evaluate(()=>window.DURATION); await probe.close();
const from = +(fromArg||0), to = +(toArg||DUR);
const total = Math.round((to-from)*FPS); const per = Math.ceil(total/NW);
const t0 = Date.now();
async function worker(w){
  const s = w*per, e = Math.min(total, s+per); if (s>=e) return null;
  const seg = path.join(tmp, `seg_${w}.mp4`);
  const ff = spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(FPS),'-c:v','png','-i','-','-c:v','libx264','-preset','medium','-crf','14','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',seg],{stdio:['pipe','inherit','inherit']});
  const p = await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  p.on('pageerror',er=>console.log('ERR',er.message));
  await p.goto(URL0); await p.evaluate(()=>window.ready);
  const cdp = await p.context().newCDPSession(p);
  for (let f=s; f<e; f++){
    const t = from + f/FPS;
    await p.evaluate(t=>seek(t), t);
    const {data} = await cdp.send('Page.captureScreenshot',{format:'png',optimizeForSpeed:true});
    if(!ff.stdin.write(Buffer.from(data,'base64'))) await new Promise(r=>ff.stdin.once('drain',r));
    if (w===0 && (f-s)%60===0) console.log(`w0 ${f-s}/${e-s}  ${((Date.now()-t0)/1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await new Promise(r=>ff.on('close',r)); await p.close();
  return seg;
}
const segs = (await Promise.all([...Array(NW).keys()].map(worker))).filter(Boolean);
await b.close(); server.close();
fs.writeFileSync(path.join(tmp,'list.txt'), segs.map(s=>`file '${s}'`).join('\n'));
await new Promise(r=>spawn('ffmpeg',['-y','-loglevel','error','-f','concat','-safe','0','-i',path.join(tmp,'list.txt'),'-c','copy','-movflags','+faststart',outFile],{stdio:'inherit'}).on('close',r));
console.log('done', outFile, total, 'frames', ((Date.now()-t0)/1000).toFixed(1)+'s');
