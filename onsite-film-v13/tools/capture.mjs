// 실제 ONSITE 앱 상태로 진입해 고해상도 UI 소재를 캡처하고, 카메라 타깃용 요소 좌표를 기록한다.
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
import fs from 'fs';
const OUT = process.argv[2]; const DPR = +(process.argv[3]||1); const ONLY = process.argv[4] ? process.argv[4].split(',') : null;
fs.mkdirSync(OUT,{recursive:true});
const BASE='http://localhost:8800/';
// 시연용 컨트롤·화면보호·토스트 등 실제 기능 소개와 무관한 요소만 숨긴다 (앱 기능/데이터는 건드리지 않음)
const HIDE = `.doc-tag,.demo,.demo-chips,.demo-chip,.shield-ov{display:none!important} body.shield .secure{filter:none!important} .toast{display:none!important} .secure.wm::after,.wm::after,.main::after{background-image:none!important} *{caret-color:transparent!important}`;
const MOBILE = `body{padding:0!important;background:#fff!important;display:block!important;min-height:0!important} .frame{width:100%!important;height:100vh!important;border:0!important;border-radius:0!important;box-shadow:none!important} .statusbar{display:none!important}`;
const manifest = fs.existsSync(OUT+'/manifest.json') ? JSON.parse(fs.readFileSync(OUT+'/manifest.json')) : {};
const b = await chromium.launch();
async function openD(page, w, h, css, dpr){
  const ctx = await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr});
  await ctx.route(/jsdelivr|cdnjs|ntfy/, r=>r.abort());
  const p = await ctx.newPage(); p.on('pageerror',e=>console.log('  pageerror',e.message));
  await p.goto(BASE+page+'.html'); await p.addStyleTag({content:HIDE+(css||'')}); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(300);
  return {ctx,p};
}
async function rects(p, sel){ // sel: {name: css selector or [selector, textIncludes]}
  return p.evaluate((sel)=>{const o={};for(const [k,v] of Object.entries(sel)){let el;
    if(k.endsWith('*')){o[k]=[...document.querySelectorAll(v)].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*10)/10);});continue;}
    if(Array.isArray(v)){el=[...document.querySelectorAll(v[0])].find(e=>e.textContent.includes(v[1]));}else el=document.querySelector(v);
    if(el){const r=el.getBoundingClientRect();o[k]=[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10];} else o[k]=null;}
    return o;},sel);
}
async function shot(p, name, sel={}, opts={}){
  if(ONLY && !ONLY.some(x=>name.startsWith(x))) return;
  await p.evaluate(()=>{document.body.classList.remove('shield');window.scrollTo(0,0);});
  await p.waitForTimeout(opts.wait||250);
  const r = await rects(p, sel);
  const vp = p.viewportSize();
  let size = [vp.width, vp.height];
  if(opts.full){ size = await p.evaluate(()=>[document.documentElement.scrollWidth, document.documentElement.scrollHeight]); }
  await p.screenshot({path:`${OUT}/${name}.png`, fullPage:!!opts.full});
  manifest[name] = {w:size[0], h:size[1], dpr:await p.evaluate(()=>devicePixelRatio), rects:r};
  console.log('shot',name,size.join('x'), Object.entries(r).filter(([k,v])=>!v).map(([k])=>'MISSING:'+k).join(' '));
}


const DM = +(process.env.DPR_M||3), DD = +(process.env.DPR_D||2.5);
/* ================= 지원자 ================= */
{
  const {ctx,p} = await openD('applicant',390,794,MOBILE,DM);
  await p.evaluate(()=>{Object.assign(S,{auth:1,stage:'day',page:'home',att:'yes',checked:false,step:1,err:{}});render();});
  const homeSel={hero:'.hero',hi:'.hero .hi',big:'.hero .big',facts:'.hero .facts',fact1:'.hero .fact:nth-child(2)',att:'.att',qrRow:['.li','출석 QR'],infoRow:['.li','면접 안내'],appbar:'.appbar',top:'.top'};
  await shot(p,'app_home',homeSel);
  await p.evaluate(()=>{go('qr');});
  const qrSel={'rows*':'.sec .row',qrwrap:'.qr-wrap',qrbox:'#qrBox',qrnum:'.qr-num',timer:'.qr-timer',hint:'.hint',rows:'.sec',arrive:['.row','도착 시간'],place:['.row','장소'],status:['.row','상태']};
  for(const n of [30,29,28,27,26,25,24,23]){ await p.evaluate((n)=>{qrLeft=n;render();clearInterval(qrTimer);},n); await shot(p,'app_qr_'+n,qrSel); }
  await p.evaluate(()=>{Object.assign(S,{checked:true,checkAt:'13:48',locker:'41'});render();});
  await shot(p,'app_qr_done',{...qrSel,done:'.qr-done',locker:'.locker'});
  await p.evaluate(()=>{go('home');});
  await shot(p,'app_home_done',homeSel);
  await p.evaluate(()=>{Object.assign(S,{stage:'result',page:'result'});render();});
  await shot(p,'app_result',{});
  await ctx.close();
}
/* ================= 운영관리자 ================= */
{
  const {ctx,p} = await openD('operator',390,794,MOBILE,DM);
  await p.fill('#lg-id','KPA25-S01'); await p.fill('#lg-pw','onsite25!'); await p.click('[data-act="login"]'); await p.waitForTimeout(300);
  await p.evaluate(()=>{S.now=T('13:48');render();});
  const bSel={hero:'.hero',big:'.hero .big',pbar:'.hero .pbar',facts:'.hero .facts',rooms:'.bd-rooms',room1:'.bd-room:nth-child(1)',room2:'.bd-room:nth-child(2)',next:'.bd-next',next0:'.bd-nx:nth-child(1)',next0st:'.bd-nx:nth-child(1) .st',tabbar:'#tabbar',tabBoard:'.tab[data-t="board"]',tabCk:'.tab[data-t="checkin"]',cd:'.cd-row'};
  await shot(p,'op_board',bSel);
  await p.click('[data-act="tab"][data-t="checkin"]'); await p.waitForTimeout(150);
  const ckSel={idchk:'.idchk',idbox:'.idchk .cbox',vf:'.vf',box:'.vf .box',cap:'.vf .cap',recent:'.recent',manual:'.btn.soft',tabBoard:'.tab[data-t="board"]'};
  await shot(p,'op_ck0',ckSel);
  await p.click('[data-act="ckId"]'); await p.waitForTimeout(200);
  const st=await p.addStyleTag({content:'.vf .line{display:none!important}'}); await shot(p,'op_ck1n',{...ckSel,'line*':'.vf .line'}); await p.evaluate(s=>{document.querySelectorAll('style').forEach(e=>{if(e.textContent.includes('.vf .line{display:none'))e.remove();});});
  await p.evaluate(()=>{document.getAnimations().forEach(a=>a.play());checkin('A-041','QR');A('A-041').device='41';render();});
  await shot(p,'op_ck2',{res:'.res',ic:'.res .ic',lab:'.res .lab',ino:'.res .ino',nm:'.res .nm',meta:'.res .meta',card:'.card',device:'input[data-f="device"]',btns:'.btns',tabBoard:'.tab[data-t="board"]'});
  await p.click('[data-act="tab"][data-t="board"]'); await p.waitForTimeout(150);
  await shot(p,'op_board_after',bSel);
  await ctx.close();
}
/* ================= 마스터 관리자 ================= */
{
  const {ctx,p} = await openD('master',1440,2360,'',DD);
  await p.fill('#lg-id','admin@onsite.kr'); await p.fill('#lg-pw','onsite25!'); await p.click('button:has-text("로그인")'); await p.waitForTimeout(300);
  await p.evaluate(()=>{S.view='job';S.jobId='j1';S.page='monitor';S.monRoom=1;render();});
  const monSel={phead:'.phead',h1:'.phead h1',now:'.phead .pr',kpis:'.kpis',kpi0:'.kpi:nth-child(1)',kpi1:'.kpi:nth-child(2)',kpi2:'.kpi:nth-child(3)',kpi3:'.kpi:nth-child(4)',kpi4:'.kpi:nth-child(5)',kpi5:'.kpi:nth-child(6)',callout:'.callout',seg:'.seg',segrow:'.row.mb12',delayTxt:'.row.mb12 .faint',tbl:'.tbl-wrap',thead:'.tbl-wrap thead',row:['tr','오우진'],rowSt:['tr','오우진'],nowrow:'tr.now',sess2:['td','전산 2조'],nav:'#nav',navMon:'.nav-item.on',conduct:'.cols.sec section:nth-child(1)',issues:'.cols.sec section:nth-child(2)',iss0:'.cols.sec section:nth-child(2) .iss:nth-of-type(1)',lateCd:'.conduct.late'};
  await shot(p,'ma_mon',monSel);
  await ctx.close();
}
/* ================= 평가위원 ================= */
{
  const {ctx,p} = await openD('evaluator',1440,1300,'',DD);
  await p.fill('#lg-id','KPA25-E01'); await p.fill('#lg-pw','onsite25!'); await p.click('button:has-text("로그인")'); await p.waitForTimeout(300);
  await p.evaluate(()=>{S.training.done=true;S.training.at=now();S.page='eval';S.evTab='input';render();});
  const evSel={'mks*':'.doc .mk, .doc .photo-mk','lv3*':'.crit:nth-of-type(3) .lv button',phead:'.phead',flow:'.flow',plist:'.plist',row12:'.prow.on',doc:'.doc',photo:'.photo-mk',dh:'.dh',mk:'.dh .mk',docSec:['.sec-h','입사지원서'],qsec:'#qlist',qhead:['.sec-h','질문 가이드'],qmeta:['.sec-h .meta','AI 초안'],q2:'#qlist .qitem:nth-child(3)',card:'#scoreCard',critC3:['.crit','의사소통'],critC4:['.crit','조직 적합성'],b34:'[data-act="score"][data-c="c3"][data-v="4"]',b44:'[data-act="score"][data-c="c4"][data-v="4"]',total:'.total',tv:'#tv',comment:'textarea[data-inp="comment"]',warn:'#warnbox',foot:'.foot-act',submit:'[data-act="submit"]',ev3:'.ev3',nav:'#nav',tabs:'.tabs'};
  await shot(p,'ev_0',evSel);
  await p.click('[data-act="ask"][data-k="c2"]'); await shot(p,'ev_1',evSel);
  await p.click('[data-act="score"][data-c="c3"][data-v="4"]'); await shot(p,'ev_2',evSel);
  await p.click('[data-act="score"][data-c="c4"][data-v="4"]'); await shot(p,'ev_3',evSel);
  await p.click('[data-act="submit"]'); await p.waitForTimeout(250);
  await shot(p,'ev_modal',{...evSel,modal:'.modal',receipt:'.modal .receipt'});
  await ctx.close();
}
fs.writeFileSync(OUT+'/manifest.json', JSON.stringify(manifest,null,1));
await b.close();
