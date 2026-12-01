/* =====================================================================
   ONSITE BETA · 데이터 저장 (마스터 PC · 운영관리자 휴대폰 공용)
   의존: js/onsite-engine.js (먼저 불러와요)

   모드
   - 로컬(local): CONFIG.SB_URL 이 비었거나 주소에 ?local=1 · 이 브라우저(localStorage)에만 저장
                  같은 브라우저의 다른 탭(마스터 ↔ 운영자 화면)과는 storage 이벤트로 실시간 연동
   - 온라인(sb):  CONFIG.SB_URL 이 있으면 · js/onsite-sb.js 가 STORE.remote 를 채워 서버와 주고받아요
                  localStorage 는 앱별(마스터/운영자) 임시 보관(캐시)으로만 써요 · 탭끼리 공유하지 않아요

   onsite-sb.js 와의 약속(seam)
   - STORE = {app, mode, remote, pending}
   - STORE.remote(온라인 모드에서만): put(path,val) · patchApp(no,patch) · log(k,entry) · reset() → Promise
   - 서버에서 받은 변경: remoteSet(path,val) 로 반영한 뒤 saveLocal() + fireDB()
   - 전체 스냅숏 교체: replaceDB(next)
   - 연결 상태: SYNC.state = 'live' | 'poll' | 'connecting' | 'error' | 'local' · 대기 건수 STORE.pending
   ===================================================================== */
const STORE={app:EV_APP,mode:EV_MODE,remote:null,pending:0};
/* 로컬 모드: 마스터·운영자 탭이 같은 키를 공유 · 온라인 모드: 앱별 캐시 (같은 github.io 의 다른 저장소와 겹치지 않도록 v2 이름공간) */
/* 키의 날짜 자리는 이름공간일 뿐이에요 (기본 공고 날짜로 고정 · 공고의 면접일을 고쳐도 저장된 화면·대기열이 그대로 이어지게) */
const storeKeyFor=(code,mode,app)=>mode==='local'
  ?'onsitebeta:v2:local:'+code+':'+EV_BUILTIN.date
  :'onsitebeta:v2:sb:'+code+':'+EV_BUILTIN.date+':'+app;
let STORE_KEY=storeKeyFor(CONFIG.code,STORE.mode,STORE.app);

function emptyDB(){return{apps:{},conduct:{},extra:{},log:{},accounts:{ops:{}},roster:null,resetAt:Date.now()};}
function normDB(v){const d=emptyDB();if(v&&typeof v==='object')Object.keys(d).forEach(k=>{if(v[k]!=null)d[k]=v[k];});if(!d.accounts||typeof d.accounts!=='object')d.accounts={};if(!d.accounts.ops)d.accounts.ops={};return d;}
function loadLocal(){try{return normDB(JSON.parse(localStorage.getItem(STORE_KEY)));}catch(e){return emptyDB();}}
function saveLocal(){try{localStorage.setItem(STORE_KEY,JSON.stringify(DB));}catch(e){}}
let DB=loadLocal();
const SYNC={on:STORE.mode==='sb',state:STORE.mode==='sb'?'connecting':'local',listeners:[]};

let builtV=-1;
function applyDB(){
  /* 시간표가 바뀌었거나, 공고의 면접 기간이 바뀌었거나, 날짜가 넘어갔으면(자정) 일차·명단을 다시 계산해요 */
  const v=(DB.roster?(+DB.roster.v||1):0)+'|'+CONFIG.date+'|'+(CONFIG.dateEnd||'')+'|'+todayStr();if(v!==builtV){builtV=v;buildJ();}
  (J.all||J.roster).forEach(r=>{const a=J.apps[r.no];const d=(DB.apps||{})[r.no]||{};
    a.status=CONFIG.statuses.includes(d.status)?d.status:'';a.device=d.device==null?'':String(d.device);a.inR=!!d.inR;a.outR=!!d.outR;a.fee=!!d.fee;a.delay=+d.delay||0;a.note=d.note||'';a.ck=d.ck||null;
    const g=d.gender==='남'||d.gender==='여'?d.gender:(d.gender===''?'':(r.gender||''));if(g||CONFIG.useGender)a.gender=g;else delete a.gender;
    if(d.cx||CONFIG.customField)a.cx=d.cx||'';else delete a.cx;});   // cx: 직접 추가한 항목의 값   // 성별(확인란을 쓸 때만): 현장에서 고른 값 → 없으면 엑셀의 성별 열
}
function setIn(o,path,val){
  const ks=String(path).split('/').filter(Boolean);let c=o;
  for(let i=0;i<ks.length-1;i++){if(c[ks[i]]==null||typeof c[ks[i]]!=='object')c[ks[i]]={};c=c[ks[i]];}
  const k=ks[ks.length-1];if(val==null)delete c[k];else c[k]=val;
}
function onDB(fn){SYNC.listeners.push(fn);}
function fireDB(){applyDB();SYNC.listeners.forEach(f=>{try{f();}catch(e){console.error(e);}});}

/* ---------- 쓰기 (화면에 먼저 반영 → 온라인 모드면 서버로) ----------
   STORE.blocked: 같은 계정이 다른 탭에서 기록 중 → 이 탭은 바꾸지 않아요 (저장되지 않는 변경이 화면에만 남지 않게) */
/* 보기 전용(지난 일차·끝난 공고)일 때는 현장 기록을 바꾸지 않아요 · STORE.force 는 시간표를 다시 올릴 때 기록을 옮기는 용도 */
let roNoticeAt=0;
function roBlocked(){
  if(STORE.force||typeof dayLocked!=='function'||!dayLocked())return false;
  if(Date.now()-roNoticeAt>2500){roNoticeAt=Date.now();try{if(typeof STORE.onNotice==='function')STORE.onNotice('내일 이후 명단은 미리 보기만 할 수 있어요 · 기록은 그날 할 수 있어요');}catch(e){}}
  return true;
}
function dbSet(path,val){if(STORE.blocked)return false;if(/^(apps|conduct|extra)(\/|$)/.test(String(path))&&roBlocked())return false;setIn(DB,path,val);saveLocal();applyDB();if(STORE.remote)STORE.remote.put(path,val);return true;}
/* 지원자 기록 병합 · patch 의 null 은 그 항목 삭제 · 서버에는 null 을 포함한 patch 그대로 보내요 */
function setApp(no,patch,who,txt){
  if(STORE.blocked||roBlocked())return false;
  const cur=Object.assign({},(DB.apps||{})[no]||{},patch);Object.keys(cur).forEach(k=>{if(cur[k]==null)delete cur[k];});
  setIn(DB,'apps/'+no,cur);saveLocal();applyDB();
  if(STORE.remote)STORE.remote.patchApp(no,patch);
  if(txt)addLog(who,txt);
  return true;
}
/* 조별 면접은 입실·퇴실·DELAY 를 조 단위로 하나만 기록해요 (결시자는 빼고 조 전체에 같이 적용)
   x = timeline 의 한 면접 · DELAY 는 조 대표(첫 번째) 한 사람에게만 저장해 합계가 곧 조 지연이 되게 해요 */
const grpMembers=x=>x.members.filter(no=>A(no).status!=='불참');
const grpFlag=(x,k)=>{const m=grpMembers(x);return m.length>0&&m.every(no=>!!A(no)[k]);};
const grpDelay=x=>sum(x.members.map(no=>+A(no).delay||0));
function setGrpFlag(x,k,v,who){
  if(STORE.blocked||roBlocked())return false;
  grpMembers(x).forEach(no=>{if(!!A(no)[k]!==v)setApp(no,{[k]:v});});
  addLog(who,`${x.label} ${k==='inR'?'입실':'퇴실'} ${v?'체크':'해제'} (조 전체)`);return true;
}
function setGrpDelay(x,v,who){
  if(STORE.blocked||roBlocked())return false;
  x.members.forEach((no,i)=>{const want=i===0?v:0;if((+A(no).delay||0)!==want)setApp(no,{delay:want});});
  addLog(who,`${x.label} DELAY ${v}분 (조 전체)`);return true;
}
function addLog(who,txt){
  if(STORE.blocked)return false;
  const k=Date.now().toString(36)+Math.random().toString(36).slice(2,6);const e={at:stamp(),who,txt};
  setIn(DB,'log/'+k,e);saveLocal();applyDB();
  if(STORE.remote)STORE.remote.log(k,e);
  return true;
}
/* 현장 기록만 초기화 · 시간표와 계정은 유지 · 온라인 모드는 서버 함수가 처리 */
function dbReset(){
  if(STORE.remote)return STORE.remote.reset();
  const keepA=DB.accounts,keepR=DB.roster;DB=emptyDB();DB.accounts=keepA||{ops:{}};DB.roster=keepR||null;saveLocal();applyDB();
  return Promise.resolve();
}
/* 서버에서 받은 변경 반영용 (onsite-sb.js 가 호출 → 이어서 saveLocal()+fireDB()) */
function remoteSet(path,val){setIn(DB,path,val);}
/* 전체 스냅숏 교체 */
function replaceDB(next){DB=normDB(next);saveLocal();fireDB();}

/* 비상 로컬 모드: 이 PC에 남아 있는 마지막 온라인 화면(시간표·현장 기록)을 로컬로 가져와요 */
function onlineCacheKey(){return storeKeyFor(CONFIG.code,'sb',STORE.app);}
function onlineCacheInfo(){if(STORE.mode!=='local')return null;try{const d=JSON.parse(localStorage.getItem(onlineCacheKey())||'null');if(!d||!d.roster||!rosterRows(d.roster).length)return null;return {n:rosterRows(d.roster).length,file:d.roster.file||'',at:d.roster.at||''};}catch(e){return null;}}
function importOnlineCache(){
  try{const d=JSON.parse(localStorage.getItem(onlineCacheKey())||'null');if(!d||!d.roster)return false;
    const next=normDB({apps:d.apps||{},conduct:d.conduct||{},extra:d.extra||{},log:d.log||{},roster:d.roster,accounts:{ops:{}}});
    next.roster=Object.assign({},next.roster,{v:Date.now()});
    DB=next;saveLocal();fireDB();return true;}catch(e){return false;}
}
function logList(){return Object.entries(DB.log||{}).map(([k,v])=>Object.assign({k},v)).sort((a,b)=>a.k<b.k?1:-1);}
function syncLabel(){
  if(STORE.blocked)return['다른 탭에서 사용 중 · 이 탭은 저장 안 됨','err'];
  switch(SYNC.state){
    case 'live':return['실시간 연결됨','ok'];
    case 'poll':return['연결됨 · 주기 동기화','ok'];
    case 'connecting':return['연결 중',''];
    case 'error':return['연결 끊김 · 이 기기에 임시 저장'+(STORE.pending?` (${STORE.pending}건 대기)`:''),'err'];
    default:return['로컬 모드 · 이 브라우저에만 저장','mute'];
  }
}

/* ---------- 공고(행사) 추가·수정·삭제·전환 ----------
   로컬 모드: 이 브라우저에만 · 온라인 모드: 서버 함수(admin-ops) → js/onsite-sb.js 의 STORE.admin
   결과: {ok:true} | {ok:false,message} */
const EVENTS={
  list:evList,
  current:()=>evGet(CONFIG.code)||Object.assign(evClean(EV_BUILTIN),{code:CONFIG.code}),
  /* 지울 수 없는 공고: 기본 공고(로컬) · 마스터 계정이 속한 공고(온라인) */
  home:()=>STORE.mode==='local'?EV_BUILTIN.code:((STORE.auth&&STORE.auth.me&&STORE.auth.me.eventCode)||EV_BUILTIN.code),
  go:evGo,
  async create(e){
    e=evClean(e);const err=evCheck(e,true);if(err)return {ok:false,message:err};
    if(STORE.mode==='sb')return STORE.admin?STORE.admin.createEvent(e):{ok:false,message:'온라인 모드 파일을 불러오지 못했어요 · 새로고침해 주세요'};
    if(evAll()[e.code])return {ok:false,message:'이미 있는 공고 코드예요 · 다른 코드로 정해 주세요'};
    evPut(e);return {ok:true,code:e.code};
  },
  async update(e){
    e=evClean(Object.assign({},e,{code:CONFIG.code}));const err=evCheck(e,false);if(err)return {ok:false,message:err};
    if(STORE.mode==='sb')return STORE.admin?STORE.admin.updateEvent(e):{ok:false,message:'온라인 모드 파일을 불러오지 못했어요 · 새로고침해 주세요'};
    evPut(e);fireDB();return {ok:true};
  },
  /* 공고별 선택 기능 켜고 끄기 (예: gender = 성별 확인란) */
  async setOpt(k,v){
    const e=EVENTS.current();const opt=Object.assign({},e.opt||{},{[k]:k==='custom'?String(v||'').trim().slice(0,12):!!v});
    if(STORE.mode==='sb'){if(!STORE.admin)return {ok:false,message:'온라인 모드 파일을 불러오지 못했어요 · 새로고침해 주세요'};const r=await STORE.admin.setEventOpt(opt);if(!r.ok)return r;}
    evPut(Object.assign({},e,{opt}));fireDB();return {ok:true};
  },
  async remove(){
    const code=CONFIG.code;
    if(code===EVENTS.home())return {ok:false,message:'이 공고는 지울 수 없어요'};
    if(STORE.mode==='sb')return STORE.admin?STORE.admin.deleteEvent():{ok:false,message:'온라인 모드 파일을 불러오지 못했어요 · 새로고침해 주세요'};
    evRemove(code);try{localStorage.removeItem(STORE_KEY);}catch(e){}
    return {ok:true};
  },
};

/* ---------- 계정 (이전 방식 호환용 · 온라인 모드의 계정은 서버에서 관리) ---------- */
async function hashPw(id,pw){const b=new TextEncoder().encode(String(id).trim().toLowerCase()+'|'+pw+'|onsite-beta');
  if(window.crypto&&crypto.subtle){const h=await crypto.subtle.digest('SHA-256',b);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');}
  let h=hash(String.fromCharCode(...b));for(let i=0;i<500;i++)h=hash(h+'|'+pw);return 'f'+h.toString(16);}
const opAcc=id=>((DB.accounts||{}).ops||{})[id]||null;
const opList=()=>Object.entries((DB.accounts||{}).ops||{}).map(([id,a])=>Object.assign({id},a)).sort((a,b)=>a.id<b.id?-1:1);

/* 같은 브라우저 다른 탭 (로컬 모드에서만 · 온라인 모드의 캐시는 앱별이라 공유하지 않아요) */
if(STORE.mode==='local')window.addEventListener('storage',e=>{if(e.key===STORE_KEY){DB=loadLocal();fireDB();}});

applyDB();
