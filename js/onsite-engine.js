/* =====================================================================
   ONSITE BETA · 공통 엔진 (마스터 PC · 운영관리자 휴대폰 공용)
   - 설정(CONFIG) · 유틸 · 시계 · 시간표 계산 · 엑셀/CSV 읽기 · 시간표 링크 토큰 · 행동 강령
   - 저장·동기화는 js/onsite-store.js (이 파일 다음에 불러와요) · DB 는 그 파일에 있어요
   - 이 파일에는 개인정보·비밀번호·서비스 키를 넣지 않아요 (시간표는 마스터 화면에서 엑셀로 올려요)
   불러오는 순서: <script>window.ONSITE_APP='master'|'operator'</script>
                 → js/onsite-engine.js → js/onsite-store.js → (온라인 모드) vendor/supabase-*.js, js/onsite-sb.js → 화면 스크립트
   ===================================================================== */
const CONFIG={
  /* 기본 공고 (title·org·date·code·place) · 새 공고는 여기에 넣지 말고 마스터 화면의 '공고 전환 > 새 공고 추가'로 만들어요 */
  title:'2026년 한국소방산업기술원 채용 1차면접(실기) 전형',
  org:'한국소방산업기술원',
  date:'2026.11.11', dow:'수',
  code:'KFI26',
  /* 면접 장소 · 운영자 화면 '마이' 탭에 보여요 (비우면 숨김) */
  place:'',
  /* 앞 조가 늦어지면 다음 조와 최소 몇 분 간격을 두고 밀릴지 (점심처럼 긴 빈 시간은 지연을 흡수해요) */
  bufferMin:5,
  useDevice:true, useFee:true,
  statuses:['','접수예정','접수','연락중','불참'],
  /* 시간표 링크가 가리킬 운영자 화면 주소 · 두 파일을 다른 곳에 올리면 넣어 주세요
     예) 'https://wombat20.github.io/onsitebeta/beta-operator.html' · 비워 두면 같은 폴더의 beta-operator.html */
  operatorUrl:'',
  /* 온라인 모드(Supabase) · SB_URL 을 비우면 로컬 모드(이 브라우저에만 저장)로 동작해요
     주소 뒤에 ?local=1 을 붙이면 SB_URL 이 있어도 로컬 모드로 열려요
     SB_KEY 는 브라우저용 공개 키(publishable)예요 · service_role 같은 비밀 키는 절대 넣지 마세요 */
  SB_URL:'https://pptxgvkbgzasygdryxkw.supabase.co',
  SB_KEY:'sb_publishable_hJz2LkwR9sicQPe7J3v89Q_Nxxixoif',
  /* 운영관리자 아이디(예: KFI26-S01)를 로그인용 내부 이메일로 바꿀 때 쓰는 도메인 */
  OP_EMAIL_DOMAIN:'ops.onsitebeta.app'
};

/* ---------- 유틸 ---------- */
const pad=n=>String(n).padStart(2,'0');
const T=s=>{if(!s)return 0;const[a,b]=String(s).split(':').map(Number);return a*60+b;};
const HM=m=>pad(Math.floor(m/60))+':'+pad(((m%60)+60)%60);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h;};
const sum=a=>a.reduce((x,y)=>x+y,0);
const natCmp=(a,b)=>String(a).localeCompare(String(b),'ko',{numeric:true});

/* =====================================================================
   공고(행사) · 마스터 화면에서 그때그때 추가하고 골라 써요
   - 위 CONFIG 의 title·org·date·code·place 는 '기본 공고'예요. 새 공고는 코드에 넣지 않고 마스터 화면에서 만들어요.
   - 공고 목록은 온라인 모드에서는 서버(events 표)가 원본이고 이 기기에는 사본만 둬요 · 로컬 모드는 이 브라우저에만 있어요.
   - 어떤 공고를 열지: 주소의 ?ev=코드 → 이 기기에서 마지막으로 고른 공고 → 기본 공고
     (코드를 안다고 볼 수 있는 건 아니에요 · 온라인 모드의 접근은 서버가 계정별로 막아요)
   - ?ev=TEST… 는 자동 테스트용이에요 (이 기기에 기억하지 않아요)
   ===================================================================== */
const QS=new URLSearchParams(location.search);
const EV_APP=window.ONSITE_APP||'master';
const EV_MODE=(QS.get('local')==='1'||!CONFIG.SB_URL)?'local':'sb';
const EV_BUILTIN={code:CONFIG.code,title:CONFIG.title,org:CONFIG.org,date:CONFIG.date,end:CONFIG.date,place:CONFIG.place};
const EV_CODE_RE=/^[A-Z][A-Z0-9]{1,11}$/;        // 새 공고 코드: 영문 대문자로 시작 · 대문자·숫자 2~12자
const EV_TEST_RE=/^TEST[A-Z0-9-]{0,20}$/;        // 자동 테스트용 코드
const evValid=c=>typeof c==='string'&&(EV_CODE_RE.test(c)||EV_TEST_RE.test(c));
const EV_LIST_KEY='onsitebeta:v2:events:'+EV_MODE;
/* 로컬 모드는 같은 브라우저의 마스터·운영자 탭이 같은 공고를 봐요 · 온라인 모드는 화면별로 기억해요 */
const EV_SEL_KEY='onsitebeta:v2:ev:'+(EV_MODE==='local'?'local':'sb:'+EV_APP);
/* date = 면접 시작일 · end = 면접 종료일 (하루짜리면 date 와 같아요 · 예전 자료처럼 비어 있으면 시작일로 봐요) */
const evClean=e=>{const date=String(e.date||'').trim();let end=String(e.end||'').trim();if(!/^\d{4}\.\d{2}\.\d{2}$/.test(end)||end<date)end=date;return {code:String(e.code||''),title:String(e.title||'').trim(),org:String(e.org||'').trim(),date,end,place:String(e.place||'').trim(),opt:{gender:!!(e.opt&&e.opt.gender),fee:!(e.opt&&e.opt.fee===false),device:!(e.opt&&e.opt.device===false),custom:String((e.opt&&e.opt.custom)||'').trim().slice(0,12)}};};   // opt: 공고별 현장 기록 항목 (gender 성별 · fee 면접비 · custom 직접 추가한 항목 이름)
function evAll(){
  let m={};try{const v=JSON.parse(localStorage.getItem(EV_LIST_KEY)||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))m=v;}catch(e){}
  const out={};Object.keys(m).forEach(k=>{if(evValid(k)&&m[k]&&typeof m[k]==='object')out[k]=evClean(Object.assign({},m[k],{code:k}));});
  if(EV_MODE==='local'&&!out[EV_BUILTIN.code])out[EV_BUILTIN.code]=evClean(EV_BUILTIN);
  return out;
}
function evSaveAll(m){try{localStorage.setItem(EV_LIST_KEY,JSON.stringify(m));}catch(e){}}
/* 면접일이 늦은 공고부터 */
function evList(){return Object.values(evAll()).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:natCmp(a.code,b.code));}
function evGet(code){return evAll()[code]||(code===EV_BUILTIN.code?evClean(EV_BUILTIN):null);}
function evPut(e){const m=evAll();if(e.opt==null&&m[e.code])e=Object.assign({},e,{opt:m[e.code].opt});   // 선택 기능 설정은 따로 바꿀 때만 바뀌어요
  m[e.code]=evClean(e);evSaveAll(m);if(e.code===CONFIG.code)return evApply();return false;}
function evRemove(code){const m=evAll();delete m[code];evSaveAll(m);}
/* 서버에서 받은 목록으로 통째로 바꿔요 (온라인 모드) · 지금 공고 정보가 달라졌으면 true */
function evReplaceAll(list){const m={};(list||[]).forEach(e=>{if(e&&evValid(e.code))m[e.code]=evClean(e);});evSaveAll(m);return evApply();}
/* 공고별 지원자 수 (워크스페이스 표시용 · 이 기기에 마지막으로 본 값) */
const EV_COUNT_KEY='onsitebeta:v2:evcount:'+EV_MODE;
function evCounts(){try{const v=JSON.parse(localStorage.getItem(EV_COUNT_KEY)||'{}');return v&&typeof v==='object'?v:{};}catch(e){return {};}}
function evSetCount(code,n){const m=evCounts();if(m[code]===n)return;m[code]=n;try{localStorage.setItem(EV_COUNT_KEY,JSON.stringify(m));}catch(e){}}
/* 새 공고·수정 입력값 확인 · 문제가 있으면 안내 문구 */
function evCheck(e,isNew){
  if(isNew&&!EV_CODE_RE.test(e.code||''))return '공고 코드는 영문 대문자로 시작하는 대문자·숫자 2~12자로 정해 주세요 (예: KFI27)';
  if(isNew&&/^TEST/.test(e.code))return 'TEST 로 시작하는 코드는 자동 테스트용이라 쓸 수 없어요';
  if(!e.title)return '공고명을 입력해 주세요';
  if(e.title.length>120)return '공고명은 120자까지 쓸 수 있어요';
  if((e.org||'').length>60)return '기관명은 60자까지 쓸 수 있어요';
  const d=(e.date||'').match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
  if(!d||+d[2]<1||+d[2]>12||+d[3]<1||+d[3]>31)return '면접 시작일을 골라 주세요';
  if(e.end&&e.end!==e.date){const x=e.end.match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
    if(!x||+x[2]<1||+x[2]>12||+x[3]<1||+x[3]>31)return '면접 종료일을 골라 주세요';
    if(e.end<e.date)return '면접 종료일이 시작일보다 빨라요';
    if((new Date(+x[1],+x[2]-1,+x[3])-new Date(+d[1],+d[2]-1,+d[3]))/864e5>60)return '면접 기간은 60일까지 정할 수 있어요';}
  if((e.place||'').length>80)return '면접 장소는 80자까지 쓸 수 있어요';
  return '';
}
/* 면접 기간 표시 · 하루면 '2027.03.02', 여러 날이면 '2027.03.02 ~ 03.04' (dow=true 면 요일도) */
function evRange(e,dow){const w=d=>dow&&evDow(d)?`(${evDow(d)})`:'';const a=e.date||'',b=e.end&&e.end>a?e.end:a;if(!a)return '';if(b===a)return a+w(a);
  const short=b.slice(0,4)===a.slice(0,4)?b.slice(5):b;return `${a}${w(a)} ~ ${short}${w(b)}`;}
/* 운영자 아이디(예: KFI27-S01)와 공고 전용 관리자 아이디(KFI27-M01)의 앞부분이 공고 코드예요 */
function evForId(id){const m=String(id||'').trim().toUpperCase().match(/^([A-Z0-9][A-Z0-9-]*)-[SM]\d+$/);return m&&evValid(m[1])?m[1]:'';}
const evDow=date=>{const d=String(date||'').match(/^(\d{4})\.(\d{2})\.(\d{2})$/);return d?'일월화수목금토'[new Date(+d[1],+d[2]-1,+d[3]).getDay()]:'';};
/* 다른 공고로 이동: 이 기기에 기억하고 화면을 새로 열어요 (주소의 ?ev= 는 지워요 · hash 는 '#id=…' 처럼 넘겨요) */
function evGo(code,hash){
  if(!evValid(code))return false;
  try{if(EV_TEST_RE.test(code))localStorage.removeItem(EV_SEL_KEY);else localStorage.setItem(EV_SEL_KEY,code);}catch(e){}
  const q=new URLSearchParams(location.search);q.delete('ev');if(EV_TEST_RE.test(code))q.set('ev',code);
  const qs=q.toString();const url=location.pathname+(qs?'?'+qs:'')+(hash!=null?hash:location.hash);
  if(url===location.pathname+location.search+location.hash)location.reload();else{location.replace(url);if(url.split('#')[0]===location.pathname+location.search)location.reload();}
  return true;
}
/* 지금 공고의 이름·기관·면접일·장소를 CONFIG 에 반영 · 달라졌으면 true (모르는 공고는 서버에서 받을 때까지 기본 공고 정보를 보여요) */
let DATE_LABEL='';
let EV_READY=false;   // 아래 J 가 만들어진 뒤부터 J 에도 반영해요
function evApply(){
  const e=evGet(CONFIG.code)||EV_BUILTIN;const dow=evDow(e.date)||CONFIG.dow;
  const end=e.end&&e.end>e.date?e.end:e.date;
  const o=evClean(e).opt;
  const changed=CONFIG.title!==e.title||CONFIG.org!==e.org||CONFIG.date!==e.date||CONFIG.dateEnd!==end||CONFIG.place!==e.place||!!CONFIG.useGender!==o.gender||CONFIG.useFee!==o.fee||CONFIG.useDevice!==o.device||(CONFIG.customField||'')!==o.custom;
  CONFIG.useGender=o.gender;CONFIG.useFee=o.fee;CONFIG.useDevice=o.device;CONFIG.customField=o.custom;   // 성별 · 면접비 · 직접 추가 항목(이름)
  CONFIG.title=e.title;CONFIG.org=e.org;CONFIG.date=e.date;CONFIG.dateEnd=end;CONFIG.place=e.place;CONFIG.dow=dow;
  DATE_LABEL=evRange(e,true);
  if(EV_READY){J.name=CONFIG.title;J.org=CONFIG.org;}
  return changed;
}
(function(){
  const q=QS.get('ev')||'';let c='';
  if(evValid(q)){c=q;if(!EV_TEST_RE.test(q)){try{localStorage.setItem(EV_SEL_KEY,q);}catch(e){}}}
  else{try{c=localStorage.getItem(EV_SEL_KEY)||'';}catch(e){}}
  if(evValid(c)&&(EV_MODE!=='local'||EV_TEST_RE.test(c)||evAll()[c]))CONFIG.code=c;   // 검증된 공고 코드만 (로컬 모드는 이 브라우저에 있는 공고만)
  evApply();
})();

/* ---------- 시각 (실제 시계 · 테스트용 ?t=13:15 고정 가능) ---------- */
let FIXED=(QS.get('t')&&/^\d{1,2}:\d{2}$/.test(QS.get('t')))?T(QS.get('t')):null;
function nowMin(){if(FIXED!=null)return FIXED;const d=new Date();return d.getHours()*60+d.getMinutes();}
function shiftClock(d){if(FIXED==null)return;FIXED=Math.max(T('07:00'),Math.min(T('20:00'),FIXED+d));}
function todayStr(){const d=new Date();return `${d.getFullYear()}.${pad(d.getMonth()+1)}.${pad(d.getDate())}`;}
const isEventDay=()=>{const t=todayStr();return t>=CONFIG.date&&t<=(CONFIG.dateEnd||CONFIG.date);};   // 면접 기간(시작일~종료일) 안인가요
function stamp(){const d=new Date();return `${pad(d.getMonth()+1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;}

/* =====================================================================
   시간표 (업로드한 엑셀 기준)
   행: {no,name,field,phone,phone2,room,day,grp,ino,arrive,prepMove,prepStart,roomMove,start,end}
   ===================================================================== */
const STEP_LABEL={prepMove:'준비실 이동',prepStart:'준비 시작',roomMove:'면접실 이동'};
function blankApp(){return{status:'',device:'',inR:false,outR:false,fee:false,delay:0,note:'',ck:null};}
const J={name:CONFIG.title,org:CONFIG.org,ready:false,v:0,file:'',labels:{},roster:[],byNo:{},apps:{},arrive:{},sched:{rooms:[]},all:[],days:[''],day:'',ended:false};
EV_READY=true;
let CONDUCT_BASE=[];
let CONDUCT_NOS={};   // 행동 강령 id → 그 면접의 지원자들
let CONDUCT_IN={};    // '지원자 도착 확인' id → 그 면접의 지원자들
let CONDUCT_MV={};    // '지원자 면접실 이동' id → 그 면접의 지원자들
let CONDUCT_OUT={};   // 퇴실 안내 id → 그 면접의 지원자들
const conductExtra=()=>Array.isArray(J.labels&&J.labels._conduct)?J.labels._conduct:[];
/* 올린 시간표에 그 단계(준비실 이동·준비 시작·면접실 이동) 시각이 하나라도 있나요 · 없으면 화면에 그 열을 만들지 않아요 */
const hasStep=k=>(J.all||[]).some(r=>r[k]);
/* 조별 면접이 하나라도 있나요 · 없으면 '조' 열을 만들지 않아요 (개별 면접은 조 칸을 비워요) */
const hasGrp=()=>(J.all||[]).some(r=>r.grp&&r.grp!=='-');
const shortField=f=>{const p=String(f||'').split('_');return p[p.length-1]||f||'';};
const stepLabel=(k,room)=>((J.labels[k]||{})[room])||STEP_LABEL[k];
function rosterRows(r){if(!r||!r.rows)return[];const rows=Array.isArray(r.rows)?r.rows:Object.keys(r.rows).sort((a,b)=>a-b).map(k=>r.rows[k]);return rows.filter(Boolean);}
/* ---------- 일차 (여러 날 면접) ----------
   시간표의 '일차' 열 값이 둘 이상이면 날마다 따로 보여요: J.all = 전체 명단 · J.roster / J.sched = 지금 고른 일차(J.day)만.
   일차가 하나뿐이면(또는 열이 없으면) 예전과 똑같이 동작해요. n번째 일차의 날짜 = 면접 시작일 + (n-1)일 */
let DAY_PICK=null;   // 사용자가 직접 고른 일차 (없으면 오늘에 해당하는 일차 → 첫 일차)
const dayStoreKey=()=>'onsitebeta:day:'+CONFIG.code;
const multiDay=()=>J.days.length>1;
function dayDate(i){const d=String(CONFIG.date||'').match(/^(\d{4})\.(\d{2})\.(\d{2})$/);if(!d)return '';const x=new Date(+d[1],+d[2]-1,+d[3]+i);return `${x.getFullYear()}.${pad(x.getMonth()+1)}.${pad(x.getDate())}`;}
/* 오늘이 몇 번째 일차인가요 (0부터 · 면접 기간 밖이면 -1) */
function todayDayIdx(){const t=todayStr();for(let i=0;i<J.days.length;i++)if(dayDate(i)===t)return i;return -1;}
function dayLabel(d){const i=J.days.indexOf(d);const dt=i>=0?dayDate(i):'';return (d||'일차 없음')+(dt?` ${+dt.slice(5,7)}.${+dt.slice(8)}(${evDow(dt)})`:'');}
/* 화면에서 쓰는 '지금' · 면접일(고른 일차의 날짜)보다 전이면 아직 시작 전(-1), 지났으면 모두 끝난 것으로 봐요
   → 면접 전날에 행동 강령이 '미완료'로 뜨거나 면접이 '진행 중'으로 보이지 않아요 */
function viewNow(){
  if(FIXED!=null)return nowMin();   // 테스트용 고정 시각(?t=)이면 날짜와 상관없이 그 시각
  const t=todayStr();
  if(multiDay()){const d=dayDate(Math.max(0,J.days.indexOf(J.day)));if(!d)return nowMin();return t<d?-1:t>d?24*60+1:nowMin();}
  if(!CONFIG.date)return nowMin();
  return t<CONFIG.date?-1:t>(CONFIG.dateEnd||CONFIG.date)?24*60+1:nowMin();   // 면접일 전에는 아무것도 '지남·미완료'로 보지 않아요
}
/* ---------- 날짜에 따른 보기 규칙 ----------
   마스터: 어느 일차든 보고 고칠 수 있어요 (오늘이 아닌 날이면 화면에 안내만).
   운영자: 오늘은 기록할 수 있고, 지난 날과 내일 이후는 볼 수만 있어요(보기 전용).
           면접이 모두 끝난 뒤에도 명단은 보기 전용으로 남아요.
   면접 시작 전(준비·테스트)과 테스트 시각(?t=)에는 막지 않아요. */
const opRule=()=>EV_APP==='operator'&&EV_MODE==='sb'&&FIXED==null&&!!CONFIG.date;   // 비상용 로컬 모드에는 적용하지 않아요
/* 운영자가 볼 수 있는 일차 (오늘부터) */
function opDays(){return J.days.slice();}   // 지난 날도 볼 수 있어요 (보기 전용)
/* 운영자 화면: 면접 기간이 모두 지났나요 */
function opEnded(){return false;}   // 끝난 뒤에도 명단은 보여요 (보기 전용)
/* 보기 전용인가요 (운영자가 내일 이후 일차를 미리 볼 때) */
function dayLocked(){
  return !!dayLockKind();
}
/* 운영자가 오늘이 아닌 날을 볼 때: 'past' 지난 날 · 'future' 아직 시작 전 (둘 다 보기 전용) */
function dayLockKind(){
  if(!opRule()||!J.ready)return '';
  const t=todayStr();if(t<CONFIG.date)return '';
  const d=multiDay()?dayDate(Math.max(0,J.days.indexOf(J.day))):CONFIG.date;
  return !d||d===t?'':(d>t?'future':'past');
}
function useDay(d){DAY_PICK=d;buildJ();if(typeof applyDB==='function')applyDB();}
/* 고른 일차는 '오늘 하루'만 기억해요 → 다음 날 화면을 열면 그날 일차가 먼저 열려요 (어제 보던 1일차가 그대로 뜨지 않게) */
function setDay(d){try{sessionStorage.setItem(dayStoreKey(),todayStr()+'|'+d);}catch(e){}useDay(d);}
/* 모든 일차를 차례로 계산해요 (내보내기용) · 끝나면 보던 일차로 돌아와요 */
function eachDay(fn){if(!multiDay()){fn(J.day);return;}const keep=DAY_PICK,cur=J.day;J.days.forEach(d=>{useDay(d);fn(d);});useDay(cur);DAY_PICK=keep;}
function buildJ(){
  const R0=(typeof DB!=='undefined'&&DB.roster)||null;const rows=rosterRows(R0);
  J.ready=rows.length>0;J.v=R0?+R0.v||0:0;J.file=R0?R0.file||'':'';J.labels=(R0&&R0.labels)||{};
  J.all=rows.map(x=>Object.assign({},x));J.byNo={};J.arrive={};
  const apps={};J.all.forEach(r=>{J.byNo[r.no]=r;apps[r.no]=J.apps[r.no]||blankApp();J.arrive[r.no]=r.arrive||HM(T(r.start)-40);});J.apps=apps;
  J.days=[...new Set(J.all.map(r=>r.day||''))].sort(natCmp);if(!J.days.length)J.days=[''];
  const multi=J.days.length>1;
  if(!multi)J.day=J.days[0];
  else{
    /* 오늘에 해당하는 일차 (면접 시작 전이면 첫 일차, 모두 끝났으면 마지막 일차) */
    const t=todayDayIdx();const today=J.days[t>=0?t:(CONFIG.date&&todayStr()>CONFIG.date?J.days.length-1:0)];
    let d=DAY_PICK;
    if(d==null){try{const v=String(sessionStorage.getItem(dayStoreKey())||'').split('|');if(v[0]===todayStr())d=v[1];}catch(e){}}
    if(!J.days.includes(d)||!opDays().concat(opRule()?[]:J.days).includes(d))d=today;J.day=d;}
  J.roster=multi?J.all.filter(r=>(r.day||'')===J.day):J.all;
  J.ended=J.ready&&opEnded();if(J.ended){J.roster=[];J.ready=false;}   // 운영자 화면: 지난 명단은 보여 주지 않아요
  /* 일차가 여럿이면 조·행동 강령 id 에 일차를 넣어 날마다 따로 기록해요.
     첫 일차는 넣지 않아요 → 1일차만 올려 쓰다가 2일차를 더해 다시 올려도 1일차의 행동 강령 체크·당기기 기록이 그대로 이어져요 */
  const dk=multi&&J.day!==J.days[0]?J.day+'|':'';
  const rooms={};
  J.roster.forEach(r=>{const rm=rooms[r.room]||(rooms[r.room]={name:r.room,items:{}});
    const solo=!r.grp||r.grp==='-';const key=solo?'p:'+r.no:'g:'+r.grp+'@'+r.start;
    const it=rm.items[key]||(rm.items[key]={kind:'s',id:'s'+hash(dk+r.room+'|'+key).toString(36),grp:solo?'':r.grp,label:solo?(r['ino']||r.no):`${r.grp}조`,
      members:[],ps:T(r.start),pe:T(r.end),steps:{prepMove:r.prepMove,prepStart:r.prepStart,roomMove:r.roomMove},field:r.field});
    it.members.push(r.no);});
  J.sched.rooms=Object.values(rooms).sort((a,b)=>natCmp(a.name,b.name)).map(rm=>({name:rm.name,items:Object.values(rm.items).sort((a,b)=>a.ps-b.ps||natCmp(a.label,b.label))}));
  CONDUCT_BASE=[];CONDUCT_NOS={};CONDUCT_IN={};CONDUCT_OUT={};CONDUCT_MV={};
  if(J.ready&&J.roster.length){
    /* 마스터가 고친 내용(labels._edit: 시각·내용·담당 또는 숨김)을 덮어써요 */
    const edits=(J.labels&&J.labels._edit&&typeof J.labels._edit==='object')?J.labels._edit:{};
    const push=c=>{const e=edits[c.id];if(e&&e.hide)return;CONDUCT_BASE.push(e?Object.assign({},c,{t:e.t||c.t,txt:e.txt||c.txt,who:e.who||c.who,edited:true}):c);};
    /* 시간표 엑셀의 '행동강령' 시트에서 가져온 항목 (위원 집결·교체·문항 교체처럼 이 공고에만 있는 일) */
    conductExtra().forEach(c=>{if(multi&&c.day&&c.day!==J.day)return;push({id:'ct-'+hash((c.day||'')+'|'+c.t+'|'+c.txt).toString(36),t:c.t,txt:c.txt,who:c.who||'상주'});});
    J.sched.rooms.forEach(rm=>rm.items.forEach(it=>{
      ['in','pm','rm','mv','out'].forEach(k=>{CONDUCT_NOS[`c-${it.id}-${k}`]=it.members;});   // 그 면접의 지원자가 모두 결시면 자동 완료
      CONDUCT_OUT[`c-${it.id}-out`]=it.members;   // 퇴실 안내는 모두 퇴실 체크되면 자동 완료
      CONDUCT_IN[`c-${it.id}-in`]=it.members;                                              // 도착 확인은 모두 접수되면 자동 완료
      push({id:`c-${it.id}-in`,t:HM(Math.min(...it.members.map(no=>T(J.arrive[no])))),txt:`${rm.name} · ${it.label} 지원자 도착 확인`,who:'접수'});
      if(it.steps.prepMove)push({id:`c-${it.id}-pm`,t:it.steps.prepMove,txt:`${rm.name} · ${it.label} ${stepLabel('prepMove',rm.name)} 안내`.replace('안내 안내','안내'),who:'인솔'});
      if(it.steps.roomMove)push({id:`c-${it.id}-rm`,t:it.steps.roomMove,txt:`${rm.name} · ${it.label} 면접실 이동 안내`,who:'인솔'});
      /* 시간표에 면접실 이동 시각이 따로 없으면 면접 시작 5분 전에 '지원자 이동'을 알려요 (입실 체크가 끝나면 자동 완료) */
      else{CONDUCT_MV[`c-${it.id}-mv`]=it.members;push({id:`c-${it.id}-mv`,t:HM(it.ps-5),txt:`${rm.name} · ${it.label} 지원자 면접실 이동 (면접 5분 전)`,who:'인솔'});}
      push({id:`c-${it.id}-out`,t:HM(it.pe),txt:`${rm.name} · ${it.label} 퇴실 안내${CONFIG.useDevice?' · 전자기기 반환':''}`,who:'접수'});
    }));
  }
}
/* 실제 진행 계산: 결시이면 조 시간 비례 단축 · DELAY 는 이후 일정으로 전파 · 긴 빈 시간(점심 등)은 지연을 흡수 */
/* 마스터가 그 조(면접)의 시작을 앞당기도록 허용했나요 · 행동 강령 기록과 같은 곳(conduct)에 'pull-<조 id>' 로 저장해요 */
/* 마스터가 시작 시각을 직접 정했으면 그 시각(분) · 아니면 null (pull 기록의 to:'HH:MM') */
function pullTo(id){const d=typeof DB!=='undefined'&&DB&&DB.conduct?DB.conduct['pull-'+id]:null;return d&&d.on&&/^\d{1,2}:\d{2}$/.test(d.to||'')?T(d.to):null;}
/* 운영자의 '당기기 요청' · conduct 의 'preq-<조 id>' 에 {to:'HH:MM',by,at} · 마스터가 정하면 res:'ok'|'no' 가 붙어요 (결정은 마스터만) */
function pullReq(id){const d=typeof DB!=='undefined'&&DB&&DB.conduct?DB.conduct['preq-'+id]:null;return d&&/^\d{1,2}:\d{2}$/.test(d.to||'')?d:null;}
function pullReqs(now){const out=[];J.sched.rooms.forEach(rm=>timeline(rm,true).forEach(x=>{if(x.kind!=='s')return;const r=pullReq(x.it.id);if(r&&!r.res&&!x.pulled&&x.s>now&&T(r.to)<x.it.ps)out.push({x,room:rm,r});}));return out;}
function pullAllowed(id){const d=typeof DB!=='undefined'&&DB&&DB.conduct?DB.conduct['pull-'+id]:null;return !!(d&&d.on);}
/* 당길 수 있는데 아직 마스터가 정하지 않은 면접들 (마스터 화면의 '당길까요?' 알림용)
   '그대로 두기'를 고르면 같은 분 수에 대해서는 다시 묻지 않아요 (당길 수 있는 분이 달라지면 다시 물어요) */
function pullSkipped(id,n){const d=typeof DB!=='undefined'&&DB&&DB.conduct?DB.conduct['pull-'+id]:null;return !!(d&&!d.on&&d.skip===n);}
/* 당겨서 시작하려면 그 면접의 지원자가 이미 와 있어야 해요: 결시를 뺀 전원이 '접수' 상태일 때만 당길 수 있어요 */
function pullReady(x){const m=x.members.filter(no=>A(no).status!=='불참');return m.length>0&&m.every(no=>A(no).status==='접수');}
function pullOffers(now){const out=[];J.sched.rooms.forEach(rm=>timeline(rm,true).forEach(x=>{if(x.kind==='s'&&x.pull>0&&x.s>now&&pullReady(x)&&!pullSkipped(x.it.id,x.pull))out.push({x,room:rm});}));return out;}
function timeline(room,actual){
  const out=[];let prevE=null,prevPE=null;
  room.items.forEach(it=>{
    const n=it.members.length;const planLen=it.pe-it.ps;
    const attend=actual?it.members.filter(no=>A(no).status!=='불참').length:n;
    const len=actual?Math.round(planLen*attend/(n||1)):planLen;
    let s=it.ps,pull=0,pulled=false,early=null;
    if(actual&&prevE!=null){const gap=Math.max(0,it.ps-prevPE);s=Math.max(it.ps,prevE+Math.min(gap,CONFIG.bufferMin));
      /* 앞 면접이 일찍 끝나도(결시으로 조 면접시간이 줄어든 경우 등) 다음 시작은 자동으로 당기지 않아요.
         마스터가 그 조에 '당기기 허용'을 눌렀을 때만, 원래 쉬는 간격을 지킨 채 앞당겨요. pull = 당길 수 있는 분 */
      early=prevE+gap;
      if(early<it.ps){if(pullAllowed(it.id)){s=early;pulled=true;}else pull=it.ps-early;}}
    /* 마스터가 시작 시각을 직접 정한 면접은 그 시각에 시작해요 (원래보다 이르든 늦든) */
    if(actual){const to=pullTo(it.id);if(to!=null){s=to;pulled=true;pull=0;}}
    const delay=actual?sum(it.members.map(no=>+A(no).delay||0)):0;
    const e=s+len+delay;
    if(prevPE!=null&&it.ps-prevPE>=30)out.push({kind:'gap',s:actual&&prevE!=null?prevE:prevPE,e:s});
    out.push({kind:'s',it,members:it.members,s,e,len,planLen,delay,attend,label:it.label,shift:s-it.ps,field:it.field,pull,pulled});
    prevE=Math.max(prevE??0,e);prevPE=it.pe;
  });
  return out;
}
const sessions=(room,actual)=>timeline(room,actual).filter(x=>x.kind==='s');
const stepAt=(x,k)=>x.it.steps[k]?HM(T(x.it.steps[k])+(x.pulled?x.shift:Math.max(0,x.shift))):'';
function roomDelay(room){const L=sessions(room,true);const last=L[L.length-1];return last?last.e-last.it.pe:0;}

/* ---------- 엑셀·CSV 읽기 ---------- */
const COLMAP=[['no',/^수험번호/],['room',/^면접실$|^실$|^면접장/],['day',/^일차/],['grp',/^조구분|^조$/],['ino',/^면접번호/],['arrive',/^집결|^도착/],
  ['prepMove',/^준비실이동/],['prepStart',/^준비시작/],['roomMove',/^면접실이동/],['start',/^면접시작|^시작/],['end',/^면접종료|^종료/],
  ['name',/^이름|^성명/],['gender',/^성별/],['field',/^모집분야|^지원분야|^분야/],['phone',/^연락처|^휴대폰|^전화/],['phone2',/^비상연락처/]];
/* 수험번호·이름은 나중에 채워도 돼요: 수험번호가 비면 면접번호를 대신 쓰고, 다시 올릴 때 면접번호가 같으면 현장 기록을 그대로 이어요 */
const REQ_COLS={room:'면접실',start:'면접시작',end:'면접종료'};
function toHM(v){
  if(v==null||v==='')return '';
  if(v instanceof Date)return HM(v.getHours()*60+v.getMinutes());
  if(typeof v==='number'){const f=v-Math.floor(v);return HM(Math.round(f*1440)%1440);}
  const s=String(v).trim();let m=s.match(/^(오전|오후|AM|PM)?\s*(\d{1,2})[:시]\s*(\d{1,2})/i);
  if(m){let h=+m[2];const mm=+m[3];if(/오후|PM/i.test(m[1]||'')&&h<12)h+=12;if(/오전|AM/i.test(m[1]||'')&&h===12)h=0;if(h<24&&mm<60)return HM(h*60+mm);}
  return null;
}
/* table: 2차원 배열(셀 병합은 미리 채움) → {rows, errors, warns, labels, stats} */
function parseTimetable(table){
  const errors=[],warns=[];const norm=h=>String(h??'').replace(/\s+/g,'');
  let hi=-1;for(let i=0;i<Math.min(table.length,15);i++){const r=(table[i]||[]).map(norm);if(r.some(c=>/^(수험번호|면접번호)/.test(c))&&r.some(c=>/^(면접시작|시작)/.test(c))){hi=i;break;}}
  if(hi<0)return{rows:[],errors:['머리글 행을 찾지 못했어요 · 샘플 양식처럼 첫 줄 근처에 "수험번호", "면접시작" 열이 있어야 해요'],warns,labels:{}};
  const head=table[hi].map(norm);const idx={};const labels={};
  head.forEach((h,i)=>{const base=h.split('(')[0];const hit=COLMAP.find(([k,re])=>re.test(base));if(hit&&idx[hit[0]]==null)idx[hit[0]]=i;
    const raw=String(table[hi][i]??'');const pm=raw.match(/\(([^)]+?):\s*([^)]+)\)/);if(hit&&pm&&STEP_LABEL[hit[0]]){(labels[hit[0]]=labels[hit[0]]||{})[pm[1].trim()]=pm[2].trim();}});
  const miss=Object.keys(REQ_COLS).filter(k=>idx[k]==null);
  if(idx.no==null&&idx['ino']==null)miss.unshift('noOrIno');
  if(miss.length)return{rows:[],errors:[`필수 열이 없어요: ${miss.map(k=>k==='noOrIno'?'수험번호 또는 면접번호':REQ_COLS[k]).join(', ')}`],warns,labels};
  const rows=[];const seen={};let lastRoom='',lastDay='',noAuto=0,noName=0;
  for(let i=hi+1;i<table.length;i++){
    const c=table[i]||[];const g=k=>idx[k]==null?'':c[idx[k]];const s=k=>String(g(k)??'').trim();
    if(!s('no')&&!s('name')&&!s('ino'))continue;
    const ln=i+1;const r={no:s('no'),name:s('name'),room:s('room')||lastRoom,day:s('day')||lastDay,grp:s('grp'),ino:s('ino'),field:s('field'),phone:s('phone'),phone2:s('phone2')};
    lastRoom=r.room;lastDay=r.day;
    if(!r.no&&r['ino']){r.no=r['ino'];noAuto++;}   // 수험번호가 아직 없으면 면접번호로 대신해요
    if(!r.no){errors.push(`${ln}행 · 수험번호·면접번호 없음`);continue;}
    if(!r.name)noName++;
    if(!r.room)errors.push(`${ln}행 · ${r.no} 면접실 없음`);
    if(idx.gender!=null){const gd=s('gender');r.gender=/^(남|M)/i.test(gd)?'남':/^(여|F)/i.test(gd)?'여':'';}   // 성별 열이 있을 때만 (선택)
    let bad=false;['arrive','prepMove','prepStart','roomMove','start','end'].forEach(k=>{const t=toHM(g(k));if(t===null){bad=true;errors.push(`${ln}행 · ${r.no} ${k==='start'?'면접시작':k==='end'?'면접종료':'시각'} 형식 오류 (${String(g(k)).slice(0,12)})`);}r[k]=t||'';});
    if(!bad){if(!r.start||!r.end)errors.push(`${ln}행 · ${r.no} 면접시작·종료 시각 없음`);else if(T(r.end)<=T(r.start))errors.push(`${ln}행 · ${r.no} 종료가 시작보다 빨라요`);}
    if(seen[r.no]){errors.push(`${ln}행 · 수험번호 ${r.no} 중복 (${seen[r.no]}행)`);continue;}
    seen[r.no]=ln;rows.push(r);
  }
  if(!rows.length&&!errors.length)errors.push('지원자 행이 없어요');
  if(noAuto)warns.push(`수험번호가 없는 ${noAuto}명은 면접번호를 대신 썼어요 · 나중에 수험번호를 채워 다시 올리면 현장 기록은 그대로 이어져요`);
  if(noName)warns.push(`이름이 없는 지원자 ${noName}명 · 나중에 이름을 채워 다시 올리면 돼요 (현장 기록은 그대로)`);
  /* 조구분이 빈 칸인데 바로 위 사람과 면접실·일차·면접 시각이 같으면 같은 조예요
     (조구분을 셀 병합한 엑셀을 CSV로 저장하면 아래 칸이 비어요 · 한 면접실에서 같은 시각에 따로 면접할 수는 없어요) */
  let prevR=null,filled=0;
  rows.forEach(r=>{if(!r.grp&&prevR&&prevR.grp&&prevR.grp!=='-'&&prevR.room===r.room&&prevR.day===r.day&&prevR.start===r.start&&prevR.end===r.end){r.grp=prevR.grp;filled++;}prevR=r;});
  if(filled)warns.push(`조구분이 빈 칸인 ${filled}명은 바로 위 사람과 면접실·면접 시각이 같아 같은 조로 넣었어요`);
  /* 같은 면접실에서 서로 다른 면접의 시간이 겹치면 알려줘요 (겹치면 뒤 면접이 자동으로 밀려 '지연'처럼 보여요) */
  const byRoom={};rows.forEach(r=>{if(!r.start||!r.end)return;const solo=!r.grp||r.grp==='-';const key=solo?'p:'+r.no:'g:'+r.grp+'@'+r.start;
    const rk=r.room+'|'+r.day;const m=(byRoom[rk]=byRoom[rk]||{});if(!m[key])m[key]={room:r.room,s:T(r.start),e:T(r.end),who:r.grp&&r.grp!=='-'?r.grp+'조':r.no};});
  const over=[];Object.values(byRoom).forEach(m=>{const L=Object.values(m).sort((a,b)=>a.s-b.s||a.e-b.e);let last=null;
    L.forEach(x=>{if(last&&x.s<last.e)over.push(`${x.room} ${HM(last.s)}–${HM(last.e)}(${last.who})와 ${HM(x.s)}–${HM(x.e)}(${x.who})`);if(!last||x.e>last.e)last=x;});});
  if(over.length)warns.push(`같은 면접실에서 면접 시간이 겹쳐요 ${over.length}건 · 조구분과 시각을 확인해 주세요 (그대로 쓰면 뒤 면접이 자동으로 밀려요) · ${over.slice(0,3).join(' · ')}${over.length>3?` 외 ${over.length-3}건`:''}`);
  const days=[...new Set(rows.map(r=>r.day).filter(Boolean))];if(days.length>1)warns.push(`일차가 ${days.length}개(${days.join(', ')})예요 · 화면 위 일차 탭으로 날마다 나눠 보여요 · 일차 칸이 빈 지원자가 없는지 확인해 주세요`);
  const g={};rows.forEach(r=>{if(r.grp&&r.grp!=='-'){const k=r.room+'|'+r.grp;(g[k]=g[k]||[]).push(r);}});
  Object.values(g).forEach(L=>{const t=new Set(L.map(r=>r.start+'-'+r.end));if(t.size>1)warns.push(`${L[0].room} ${L[0].grp}조 안에 면접 시각이 서로 달라요 · 시각별로 나눠서 보여요`);});
  rows.forEach(r=>{if(!r.arrive)r.arrive=HM(T(r.start)-40);});
  if(rows.some(r=>!r.phone))warns.push(`연락처 없는 지원자 ${rows.filter(r=>!r.phone).length}명`);
  const rooms=[...new Set(rows.map(r=>r.room))].sort(natCmp);
  const allT=rows.flatMap(r=>[T(r.arrive),T(r.end)]);
  return{rows,errors,warns,labels,stats:{n:rows.length,rooms,from:rows.length?HM(Math.min(...allT)):'',to:rows.length?HM(Math.max(...allT)):''}};
}
/* 엑셀의 '행동강령' 시트 → [{t,txt,who,day}] · 머리글: 시각(또는 시간) · 내용 · 담당(선택) · 일차(선택) */
function parseConduct(table){
  const norm=h=>String(h??'').replace(/\s+/g,'');const errors=[];
  let hi=-1;for(let i=0;i<Math.min(table.length,10);i++){const r=(table[i]||[]).map(norm);if(r.some(c=>/^(시각|시간)/.test(c))&&r.some(c=>/^(내용|할일)/.test(c))){hi=i;break;}}
  if(hi<0)return{items:[],errors:['행동강령 시트에서 머리글(시각, 내용)을 찾지 못했어요']};
  const head=table[hi].map(norm);const col=re=>head.findIndex(h=>re.test(h));
  const ci={t:col(/^(시각|시간)/),txt:col(/^(내용|할일)/),who:col(/^담당/),day:col(/^일차/)};const items=[];
  for(let i=hi+1;i<table.length;i++){const c=table[i]||[];const g=k=>ci[k]<0?'':c[ci[k]];const txt=String(g('txt')??'').trim();
    if(!txt&&(g('t')==null||g('t')===''))continue;
    const t=toHM(g('t'));if(!t){errors.push(`행동강령 ${i+1}행 · 시각 형식 오류 (${String(g('t')).slice(0,12)})`);continue;}
    if(!txt){errors.push(`행동강령 ${i+1}행 · 내용 없음`);continue;}
    items.push({t,txt:txt.slice(0,120),who:String(g('who')??'').trim().slice(0,20)||'상주',day:String(g('day')??'').trim()});}
  return{items,errors};
}
/* ---------- 제척 대상 ----------
   면접위원과 이해관계가 있어 제척 처리되는 지원자 명단 (면접번호 기준 · labels._excl = {면접번호:'위원명·위원명'})
   제척 명단 엑셀(머리글에 '면접번호'와 '위원명'이 있는 시트)을 그대로 올리면 읽어요. 결시하면 마스터에게 알려요. */
function parseExcl(table){
  const norm=h=>String(h??'').replace(/\s+/g,'');
  let hi=-1;for(let i=0;i<Math.min(table.length,10);i++){const r=(table[i]||[]).map(norm);if(r.some(c=>/^면접번호/.test(c))&&r.some(c=>/위원명/.test(c))&&!r.some(c=>/^(면접시작|시작)/.test(c))){hi=i;break;}}
  if(hi<0)return null;
  const head=table[hi].map(norm);const ci=head.findIndex(h=>/^면접번호/.test(h)),cj=head.findIndex(h=>/위원명/.test(h));const map={};let last='';
  for(let i=hi+1;i<table.length;i++){const c=table[i]||[];const j=String(c[cj]??'').trim();if(j)last=j;const ino=String(c[ci]??'').trim();if(!ino)continue;
    const cur=map[ino]?map[ino].split('·'):[];if(last&&!cur.includes(last))cur.push(last);map[ino]=cur.join('·');}
  return map;
}
const exclMap=()=>(J.labels&&J.labels._excl&&typeof J.labels._excl==='object')?J.labels._excl:{};
/* 그 지원자가 제척 대상이면 관련 위원 이름(없으면 '제척'), 아니면 '' */
function exclOf(no){const m=exclMap();const r=J.byNo[no];const k=r&&r['ino'];const v=(k!=null&&k in m)?m[k]:(no in m?m[no]:null);return v==null?'':(v||'제척');}
/* 제척 대상인데 결시했고, 마스터가 아직 확인하지 않은 지원자 */
function exclAlerts(){const c=(typeof DB!=='undefined'&&DB&&DB.conduct)||{};return R().filter(r=>exclOf(r.no)&&A(r.no).status==='불참'&&!(c['excl-'+r.no]&&c['excl-'+r.no].ack));}
function parseCSV(text){
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}
    else if(c==='"')q=true;else if(c===','){row.push(cell);cell='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}else cell+=c;}
  if(cell!==''||row.length){row.push(cell);rows.push(row);}
  return rows;
}
/* 엑셀 시트 → 2차원 배열 (병합된 칸은 왼쪽 위 값으로 채움) · X 는 SheetJS(XLSX) */
function sheetTable(X,ws){
  (ws['!merges']||[]).forEach(m=>{const tl=ws[X.utils.encode_cell(m.s)];if(!tl)return;for(let r=m.s.r;r<=m.e.r;r++)for(let c=m.s.c;c<=m.e.c;c++){if(r===m.s.r&&c===m.s.c)continue;ws[X.utils.encode_cell({r,c})]={t:tl.t,v:tl.v,w:tl.w};}});
  return X.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
}


/* ---------- 시간표 링크 토큰 (압축 · # 뒤에 실어 보냄) ---------- */
const TT_KEYS=['no','name','field','phone','phone2','room','day','grp','ino','arrive','prepMove','prepStart','roomMove','start','end'];
const u8b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const b64u8=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/'));const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
async function streamBytes(u,ctor,fmt){const st=new Blob([u]).stream().pipeThrough(new ctor(fmt));return new Uint8Array(await new Response(st).arrayBuffer());}
async function rosterToken(R0){
  const rows=rosterRows(R0);const fields=[...new Set(rows.map(r=>r.field||''))];
  const obj={v:R0.v,f:R0.file||'',l:R0.labels||{},d:fields,r:rows.map(r=>TT_KEYS.map(k=>k==='field'?fields.indexOf(r.field||''):(r[k]||'')))};
  const raw=new TextEncoder().encode(JSON.stringify(obj));
  if(window.CompressionStream){try{return 'z'+u8b64(await streamBytes(raw,CompressionStream,'deflate-raw'));}catch(e){}}
  return 'u'+u8b64(raw);
}
async function rosterFromToken(tok){
  let u=b64u8(tok.slice(1));
  if(tok[0]==='z'){if(!window.DecompressionStream)throw new Error('old-browser');u=await streamBytes(u,DecompressionStream,'deflate-raw');}
  const o=JSON.parse(new TextDecoder().decode(u));
  return{v:o.v,file:o.f,labels:o.l||{},rows:o.r.map(a=>{const r={};TT_KEYS.forEach((k,i)=>r[k]=k==='field'?(o.d[a[i]]||''):a[i]);return r;})};
}

/* ---------- 계정 공용 (비밀번호 규칙 · 임시 비밀번호) ---------- */
function genPw(){const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';let p='';const r=new Uint32Array(8);(window.crypto||{getRandomValues:a=>a.map(()=>Math.random()*1e9)}).getRandomValues(r);r.forEach(v=>p+=c[v%c.length]);return p.slice(0,4)+'-'+p.slice(4);}
function pwRule(pw,old){if(!pw||pw.length<8)return '8자 이상 입력해 주세요';if(!/[A-Za-z]/.test(pw)||!/[0-9]/.test(pw))return '영문과 숫자를 함께 넣어 주세요';if(old&&pw===old)return '처음 받은 비밀번호와 다르게 정해 주세요';return '';}
const b64e=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const b64d=s=>JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g,'+').replace(/_/g,'/')))));
const OP_ROLES=['접수','인솔','상주'];

/* ---------- 공통 조회 ---------- */
const R=()=>J.roster;
const A=no=>J.apps[no]||(J.apps[no]=blankApp());
const P=no=>J.byNo[no]||{no,name:'',field:'',phone:''};
const INO=no=>(J.byNo[no]||{})['ino']||no;

/* ---------- 행동 강령 ---------- */
function conductList(){
  const extra=Object.entries(DB.extra||{}).map(([id,c])=>Object.assign({id,extra:true},c)).filter(c=>!multiDay()||(c.day||J.days[0])===J.day);   // 직접 추가한 항목은 추가한 일차에만
  return CONDUCT_BASE.concat(extra).map(c=>{const d=(DB.conduct||{})[c.id];
      /* 그 면접의 지원자가 모두 결시(결시)면 할 일이 없으니 자동으로 완료 처리해요 */
      const nos=CONDUCT_NOS[c.id];if(!(d&&d.done)&&nos&&nos.length&&nos.every(no=>A(no).status==='불참'))return Object.assign({},c,{done:true,at:'',by:'결시 자동',auto:true});
      /* 도착 확인: 결시를 뺀 전원이 접수되면 자동으로 완료 처리해요 */
      const arr=CONDUCT_IN[c.id];if(!(d&&d.done)&&arr&&arr.length&&arr.every(no=>A(no).status==='접수'||A(no).status==='불참'))return Object.assign({},c,{done:true,at:'',by:'접수 완료',auto:true});
      const mv=CONDUCT_MV[c.id];if(!(d&&d.done)&&mv&&mv.length&&mv.some(no=>A(no).status!=='불참')&&mv.every(no=>A(no).inR||A(no).status==='불참'))return Object.assign({},c,{done:true,at:'',by:'입실 완료',auto:true});
      /* 퇴실 안내: 결시를 뺀 전원이 퇴실 체크되면 자동으로 완료 처리해요 */
      const out=CONDUCT_OUT[c.id];if(!(d&&d.done)&&out&&out.length&&out.some(no=>A(no).status!=='불참')&&out.every(no=>A(no).outR||A(no).status==='불참'))return Object.assign({},c,{done:true,at:'',by:'퇴실 완료',auto:true});
      return Object.assign({},c,{done:!!(d&&d.done),at:d&&d.at,by:d&&d.by});})
    .sort((a,b)=>T(a.t)-T(b.t));
}
function lateConduct(now){return conductList().filter(c=>!c.done&&T(c.t)<now);}
function soonConduct(now){return conductList().filter(c=>!c.done&&T(c.t)>=now&&T(c.t)-now<=10);}

/* 조(면접) id 로 찾기 */
function sessById(id){for(const rm of J.sched.rooms){for(const x of sessions(rm,true)){if(x.it.id===id)return{x,room:rm};}}return null;}
function sessionOf(no){for(const rm of J.sched.rooms){for(const x of sessions(rm,true)){if(x.members.includes(no))return{x,room:rm};}}return null;}
/* 화면에는 '결시'로 보여요 (저장되는 값은 예전 기록과 맞도록 '불참' 그대로) */
const stLabel=s=>s==='불참'?'결시':(s||'—');   // 아직 고르지 않은 상태는 '—'
function statusCls(s){return s==='접수'?'pri':s==='연락중'?'err':s==='불참'?'mute':s==='접수예정'?'warn':'';}
function download(name,text){const b=new Blob(['﻿'+text],{type:'text/csv'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);}
/* CSV 칸 · 엑셀이 =,+,-,@ 로 시작하는 값을 수식으로 실행하지 않도록 앞에 ' 를 붙여요 (전화번호·숫자·'-' 단독은 그대로) */
const csvCell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s)&&!/^-$|^[-+]?\d[\d\s:.\-]*$/.test(s))s="'"+s;return /[",\n\r]/.test(s)||/^'/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
