/* 공고(행사) 추가·전환·수정·삭제 E2E (Playwright · headless chromium)
   1) 로컬 모드: 마스터 화면에서 새 공고 추가 → 그 공고로 이동 → 공고별 데이터 분리 → 수정 → 전환 → 삭제
   2) 온라인 모드(가짜 서버): 실제 Supabase 로는 아무것도 보내지 않아요. 브라우저의 서버 요청을 모두 가로채
      메모리 안의 가짜 응답으로 답해요 → 로그인 → 새 공고 추가(admin-ops create_event) → 다시 로그인하지 않고
      새 공고로 이동 → 그 공고 코드로 동기화하는지, 운영자 초대 링크가 아이디의 공고로 옮겨 가는지 확인해요.
   실행: node tests/e2e-events.mjs   (스크린숏: ONSITE_SHOTS) */
import fs from 'node:fs';
import path from 'node:path';
import { REPO, SHOTS_DIR, loadPlaywright } from './lib/env.mjs';
import { startServer } from './lib/serve.mjs';
import { blockExternal } from './lib/golden-compute.mjs';

const { chromium } = loadPlaywright();
fs.mkdirSync(SHOTS_DIR, { recursive: true });
const srv = await startServer([{ prefix: '/', dir: REPO }], 0);
const BASE = srv.url;
const browser = await chromium.launch();

const errors = [];
const IGNORE = /Failed to load resource|net::ERR_|fonts\/|pretendard|WantedSans|WebSocket/i;
function watch(page, tag) {
  page.on('pageerror', e => errors.push(`[${tag}] pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
  return page;
}
let failed = 0, passed = 0;
async function step(name, fn) {
  try { const note = await fn(); passed++; console.log(`  ok   ${name}${note ? ' · ' + note : ''}`); }
  catch (e) { failed++; console.log(`  FAIL ${name}\n       ${String(e.stack || e).split('\n').slice(0, 4).join('\n       ')}`); throw e; }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS_DIR, name) });
const navText = page => page.locator('#nav .nav-body').innerText();
const waitCode = (page, code) => page.waitForFunction(c => typeof CONFIG !== 'undefined' && CONFIG.code === c && !!document.querySelector('#nav .nav-item'), code, { timeout: 8000 });

async function fillEvent(page, e) {
  await page.fill('#ev-t', e.title);
  if (e.org != null) await page.fill('#ev-o', e.org);
  if (e.date) await page.fill('#ev-d', e.date);
  if (e.end) await page.fill('#ev-e', e.end);
    if (e.place != null) await page.fill('#ev-p', e.place);
}

try {
  /* ================= 1) 로컬 모드 ================= */
  console.log('[1] 로컬 모드');
  const ctx = await browser.newContext({ deviceScaleFactor: 1 });
  await blockExternal(ctx);
  const m = watch(await ctx.newPage(), 'local-master');
  await m.setViewportSize({ width: 1440, height: 900 });
  await m.goto(`${BASE}/beta-master.html?local=1&t=10:00`);
  await waitCode(m, 'KFI26');

  await step('기본 공고로 열림 · 왼쪽 위에 공고 목록 버튼', async () => {
    const t = await navText(m);
    assert(t.includes('한국소방산업기술원') && t.includes('2026.11.11') && t.includes('워크스페이스'), t);
    await m.evaluate(() => { dbSet('extra/x1', { t: '09:00', txt: '기본 공고 메모', who: '접수' }); });
  });

  await step('입력 확인: 코드 형식·공고명·면접일', async () => {
    const r = await m.evaluate(() => [
      evCheck({ code: 'kfi27', title: 'a', date: '2027.03.02' }, true),
      evCheck({ code: 'TESTX', title: 'a', date: '2027.03.02' }, true),
      evCheck({ code: 'E270302', title: '', date: '2027.03.02' }, true),
      evCheck({ code: 'E270302', title: 'a', date: '' }, true),
      evCheck({ code: 'E270302', title: 'a', date: '2027.03.02' }, true),
      evForId('e270302-s03'), evForId('name@org.kr'), evDow('2027.03.02'), evAutoCode('2027.03.02'),
    ]);
    assert(r[0] && r[1] && r[2] && r[3] && r[4] === '' && r[5] === 'E270302' && r[6] === '' && r[7] === '화' && r[8] === 'E270302', JSON.stringify(r));
  });

  await step('새 공고 추가 → 그 공고로 이동 · 비어 있는 상태로 시작', async () => {
    await m.click('#nav .nav-back');
    await m.waitForSelector('[data-act="openJob"][data-code="KFI26"]');
    assert((await m.locator('#view h1').innerText()).includes('안녕하세요'), '워크스페이스 화면');
    await shot(m, 'events-list.png');
    await m.click('[data-act="evNew"]');
    await m.waitForSelector('#ev-t');
    await m.click('[data-act="evSave"]');                       // 빈 채로 저장 → 안내
    await m.waitForSelector('#ev-err', { state: 'visible' });
    await fillEvent(m, { title: '2027년 테스트기관 채용 면접', org: '테스트기관', date: '2027-03-02', end: '2027-03-04', place: '본관 3층' });
    await shot(m, 'events-new.png');
    await m.click('[data-act="evSave"]');
    await waitCode(m, 'E270302');
    const t = await navText(m);
    assert(t.includes('2027년 테스트기관 채용 면접') && t.includes('테스트기관') && t.includes('2027.03.02 ~ 03.04'), t);
    const rg = await m.evaluate(() => [CONFIG.dateEnd, DATE_LABEL, evCheck({ code: 'AB', title: 'a', date: '2027.03.02', end: '2027.03.01' }, true), evRange({ date: '2027.12.30', end: '2028.01.02' }), evClean({ code: 'AB', date: '2027.03.02' }).end]);
    assert(rg[0] === '2027.03.04' && rg[1] === '2027.03.02(화) ~ 03.04(목)' && /빨라요/.test(rg[2]) && rg[3] === '2027.12.30 ~ 2028.01.02' && rg[4] === '2027.03.02', JSON.stringify(rg));
    const st = await m.evaluate(() => ({ ready: J.ready, extra: Object.keys(DB.extra || {}).length, key: STORE_KEY, url: location.search, place: CONFIG.place, page: S.page, view: S.view }));
    assert(st.page === 'sched' && st.view === 'job' && !st.ready && st.extra === 0 && st.key.includes(':E270302:') && !/ev=/.test(st.url) && st.place === '본관 3층', JSON.stringify(st));
    return st.key;
  });

  await step('같은 코드로는 다시 만들 수 없음', async () => {
    const r = await m.evaluate(() => EVENTS.create({ code: 'E270302', title: 'x', org: '', date: '2027.03.02', place: '' }));
    assert(r.ok === false && /이미 있는/.test(r.message), JSON.stringify(r));
  });

  await step('공고 정보 수정 → 화면에 바로 반영 · 새로고침해도 유지', async () => {
    await m.click('[data-act="page"][data-p="admin"]');
    await m.click('[data-act="evEdit"]');
    await m.waitForSelector('#ev-t');
    await fillEvent(m, { title: '2027년 테스트기관 채용 2차면접', date: '2027-03-09' });
    await m.click('[data-act="evSave"]');
    await m.waitForFunction(() => CONFIG.title === '2027년 테스트기관 채용 2차면접' && !document.querySelector('.modal'));
    await m.evaluate(() => { dbSet('extra/x2', { t: '09:30', txt: '새 공고 메모', who: '인솔' }); });
    await shot(m, 'events-admin.png');
    await m.reload(); await waitCode(m, 'E270302');
    const t = await navText(m);
    assert(t.includes('2차면접') && t.includes('2027.03.09'), t);
  });

  await step('조별 면접: 불참이면 조 면접시간만 자동으로 줄고, 다음 조 시작은 마스터가 허용해야 당겨져요', async () => {
    const mk = (no, grp, start, end) => ({ no, name: '테스트' + no, field: '행정', phone: '', room: '1면접실', day: '', grp, ino: no, arrive: '09:20', prepMove: '', prepStart: '', roomMove: '', start, end });
    await m.evaluate(rows => { dbSet('roster', { v: Date.now(), file: 't', labels: {}, rows }); }, [mk('P1', 'B1', '10:00', '10:25'), mk('P2', 'B1', '10:00', '10:25'), mk('P3', 'B1', '10:00', '10:25'), mk('P4', 'B2', '10:30', '10:55'), mk('P5', 'B3', '11:00', '11:25')]);
    const view = () => m.evaluate(() => sessions(J.sched.rooms[0], true).map(x => ({ l: x.label, s: HM(x.s), e: HM(x.e), len: x.len, pull: x.pull, pulled: x.pulled })));
    await m.evaluate(() => { setApp('P1', { status: '불참' }, 'test', ''); });
    let v = await view();
    assert(v[0].len === 17 && v[0].e === '10:17' && v[1].s === '10:30' && v[1].pull === 8 && !v[1].pulled && v[2].s === '11:00' && v[2].pull === 0, '허용 전: ' + JSON.stringify(v));
    await m.click('[data-act="page"][data-p="monitor"]');
    // 다음 조 지원자가 아직 접수(도착) 전이면 묻지 않고, 버튼도 눌리지 않아요
    assert(await m.locator('.modal').count() === 0 && await m.evaluate(() => pullOffers(viewNow()).length) === 0 && await m.locator('#mon-body button[disabled]', { hasText: '접수 후' }).count() === 1, '접수 전에는 당기기 불가');
    await m.evaluate(() => { setApp('P4', { status: '접수' }, 't', ''); setApp('P5', { status: '접수' }, 't', ''); });
    await m.click('[data-act="page"][data-p="monitor"]');
    // 마스터에게 '당길까요?' 창이 떠요 (결시로 앞 조가 일찍 끝났고 다음 조가 도착해 있음)
    await m.waitForSelector('.modal [data-act="pullOn"]');
    assert((await m.locator('.modal').innerText()).includes('면접 시작을 당길까요?') && (await m.locator('.modal').innerText()).includes('B2조'), '당길까요 창');
    await shot(m, 'events-pull-ask.png');
    await m.click('.modal [data-act="pullOn"]');
    v = await view();
    assert(v[1].s === '10:22' && v[1].e === '10:47' && v[1].pulled && v[2].s === '11:00' && v[2].pull === 8, '허용 후(B2만 당겨지고 B3 는 다시 물어봄): ' + JSON.stringify(v));
    await m.waitForSelector('.modal [data-act="pullSkip"]');                 // 이어서 B3 도 물어봐요
    assert((await m.locator('.modal').innerText()).includes('B3조'), 'B3 창');
    await m.click('.modal [data-act="pullSkip"]');                           // 그대로 두기 → 다시 묻지 않음
    v = await view();
    assert(v[2].s === '11:00' && !v[2].pulled && await m.locator('.modal').count() === 0 && await m.evaluate(() => pullOffers(viewNow()).length) === 0, '그대로 두기: ' + JSON.stringify(v));
    await shot(m, 'events-pull.png');
    // 결시만 모아 보기
    await m.click('[data-act="monF"][data-f="miss"]');
    assert(await m.locator('#mon-body select[data-app$=":status"]').count() === 1 && (await m.locator('#mon-body').innerText()).includes('테스트P1'), '결시만');
    await m.click('[data-act="monF"][data-f=""]');
    assert(await m.locator('#mon-body select[data-app$=":status"]').count() === 5, '전체');
    await m.click('[data-act="pullOff"]');                                    // B2 당김 취소 → 안내 띠에 다시 나와요
    v = await view();
    assert(v[1].s === '10:30' && !v[1].pulled && v[1].pull === 8, '취소 후: ' + JSON.stringify(v));
    assert(await m.locator('.callout [data-act="pullAll"]').count() === 1 && (await m.locator('#nav .nav-item[data-p="monitor"]').innerText()).includes('당김 1'), '안내 띠·메뉴 표시');
    await m.click('.callout [data-act="pullAll"]');                           // 이후 면접도 모두 → B2·B3 함께
    v = await view();
    assert(v[1].s === '10:22' && v[1].pulled && v[2].s === '10:52' && v[2].pulled && await m.evaluate(() => pullOffers(viewNow()).length) === 0, '이후 면접도 모두: ' + JSON.stringify(v));
    /* 시작 시각 직접 지정: 표의 '시각 지정' → 원래보다 늦은 시각은 거절, 이른 시각은 그 시각에 시작 */
    await m.click('#mon-body [data-act="pullSet"] >> nth=1');   // 0번은 이미 시작한 B1 (시간이 지난 면접도 고칠 수 있어요)
    await m.waitForSelector('.modal #pl-t');
    const sid = await m.getAttribute('.modal [data-act="pullSetSave"]', 'data-id');
    const idx = await m.evaluate(id => sessions(J.sched.rooms[0], true).findIndex(x => x.it.id === id), sid);
    await m.fill('.modal #pl-t', '10:40'); await m.click('.modal [data-act="pullSetSave"]');   // 원래(10:30)보다 늦게도 정할 수 있어요
    v = await view();
    assert(v[idx].s === '10:40' && await m.locator('#mon-body [data-act="pullOff"]', { hasText: '시각 지정 취소' }).count() === 1, '늦은 시각 지정: ' + JSON.stringify(v));
    await m.click('#mon-body [data-act="pullSet"] >> nth=1'); await m.waitForSelector('.modal #pl-t');
    await m.fill('.modal #pl-t', '10:25'); await m.click('.modal [data-act="pullSetSave"]');
    v = await view();
    assert(idx >= 0 && v[idx].s === '10:25' && v[idx].pulled && await m.locator('.modal').count() === 0, '시각 지정: ' + idx + ' ' + JSON.stringify(v));
  });

  await step('여러 날 면접: 일차 탭으로 날마다 따로 보이고, 기록·당기기·내보내기도 일차별', async () => {
    const mk = (no, day, grp, start, end) => ({ no, name: '테스트' + no, field: '행정', phone: '', room: 'A', day, grp, ino: no, arrive: '', prepMove: '', prepStart: '', roomMove: '', start, end });
    const keep = await m.evaluate(() => DB.roster);
    await m.evaluate(rows => { dbSet('roster', { v: Date.now(), file: 't2', labels: {}, rows }); }, [mk('D1', '1일차', 'G', '10:00', '10:20'), mk('D2', '1일차', 'G', '10:00', '10:20'), mk('D3', '1일차', '-', '10:25', '10:40'), mk('E1', '2일차', 'G', '10:00', '10:20'), mk('E2', '2일차', '-', '10:25', '10:40'), mk('E3', '2일차', '-', '10:45', '11:00')]);
    await m.click('[data-act="page"][data-p="monitor"]');
    assert(await m.locator('[data-act="day"]').count() === 2, '일차 탭 2개');
    let st = await m.evaluate(() => ({ days: J.days, day: J.day, n: R().length, all: J.all.length, labels: J.days.map(dayLabel), ids: J.sched.rooms[0].items.map(i => i.id) }));
    assert(st.days.join() === '1일차,2일차' && st.day === '1일차' && st.n === 3 && st.all === 6 && st.labels[0] === '1일차 3.9(화)' && st.labels[1] === '2일차 3.10(수)', JSON.stringify(st));
    await m.evaluate(() => { setApp('D1', { status: '불참' }, 't', ''); setApp('D3', { status: '접수' }, 't', ''); });
    await m.click('[data-act="page"][data-p="monitor"]');
    await m.click('.modal [data-act="pullOn"]');                            // 1일차 D3 만 당김
    await m.click('[data-act="day"][data-d="2일차"]');
    const d2 = await m.evaluate(() => ({ day: J.day, n: R().length, ids: J.sched.rooms[0].items.map(i => i.id), s: sessions(J.sched.rooms[0], true).map(x => [x.label, HM(x.s), x.pulled, x.len]), conduct: conductList().map(c => c.id) }));
    assert(d2.day === '2일차' && d2.n === 3 && d2.s[0][1] === '10:00' && d2.s[0][3] === 20 && !d2.s.some(x => x[2]) && !d2.ids.some(id => st.ids.includes(id)), '2일차는 1일차의 불참·당김과 무관: ' + JSON.stringify(d2));
    assert(await m.locator('#mon-body tr').count() >= 3 && !(await m.locator('#mon-body').innerText()).includes('테스트D1'), '2일차 표에 1일차 지원자가 없어야 해요');
    await m.reload(); await waitCode(m, 'E270302');
    assert(await m.evaluate(() => J.day) === '2일차', '새로고침 뒤에도 고른 일차 유지');
    const csv = await m.evaluate(() => { const L = []; eachDay(d => J.sched.rooms.forEach(rm => sessions(rm, true).forEach(x => x.members.forEach(no => L.push(d + ':' + no + ':' + HM(x.s)))))); return { L, day: J.day }; });
    assert(csv.L.join() === '1일차:D1:10:00,1일차:D2:10:00,1일차:D3:10:15,2일차:E1:10:00,2일차:E2:10:25,2일차:E3:10:45' && csv.day === '2일차', JSON.stringify(csv));
    const o = watch(await ctx.newPage(), 'local-operator-days');
    await o.setViewportSize({ width: 390, height: 844 });
    await o.goto(`${BASE}/beta-operator.html?local=1&t=10:00`);
    await o.waitForSelector('[data-act="day"]');
    assert(await o.locator('[data-act="day"]').count() === 2 && await o.evaluate(() => J.day === '1일차' && R().length === 3), '운영자 화면 일차 탭');
    await o.click('[data-act="day"][data-d="2일차"]');
    assert(await o.evaluate(() => J.day === '2일차' && R().map(r => r.no).join() === 'E1,E2,E3'), '운영자 2일차');
    await shot(o, 'events-operator-days.png'); await o.close();
    await m.click('[data-act="page"][data-p="monitor"]'); await shot(m, 'events-days.png');
    await m.evaluate(r => { sessionStorage.removeItem('onsitebeta:day:E270302'); dbSet('roster', r); dbSet('apps/D1', null); dbSet('apps/D3', null); }, keep);
  });

  await step('수험번호·이름 없이 올리고, 나중에 채워 다시 올리면 현장 기록이 그대로 이어져요', async () => {
    const keep = await m.evaluate(() => DB.roster);
    const head1 = ['면접실', '조구분', '면접번호', '면접시작', '면접종료'];
    const p1 = await m.evaluate(t => { const r = parseTimetable(t); return { n: r.rows.length, errors: r.errors, warns: r.warns, rows: r.rows.map(x => [x.no, x.ino, x.name]) }; }, [head1, ['A', '-', 'A01-01', '10:00', '10:25'], ['A', '-', 'A01-02', '10:26', '10:51']]);
    assert(p1.n === 2 && !p1.errors.length && p1.rows[0].join('|') === 'A01-01|A01-01|' && p1.warns.some(w => /면접번호를 대신/.test(w)) && p1.warns.some(w => /이름이 없는/.test(w)), JSON.stringify(p1));
    const up = (table, file) => m.evaluate(([t, f]) => { const r = parseTimetable(t); if (r.errors.length) throw new Error(r.errors.join()); PENDING = { res: r, file: f }; applyTT(); }, [table, file]);
    await up([head1, ['A', '-', 'A01-01', '10:00', '10:25'], ['A', '-', 'A01-02', '10:26', '10:51']], 'v1');
    await m.evaluate(() => { setApp('A01-01', { status: '접수', device: '7', note: '메모' }, 't', ''); });
    const head2 = ['수험번호', '이름', '면접실', '조구분', '면접번호', '면접시작', '면접종료'];
    await up([head2, ['2026-0001', '홍길동', 'A', '-', 'A01-01', '10:00', '10:25'], ['', '', 'A', '-', 'A01-02', '10:26', '10:51']], 'v2');
    const st = await m.evaluate(() => ({ nos: R().map(r => r.no), a: A('2026-0001'), old: DB.apps['A01-01'] || null, name: P('2026-0001').name, ino: INO('2026-0001'), b: A('A01-02').status }));
    assert(st.nos.join() === '2026-0001,A01-02' && st.a.status === '접수' && st.a.device === '7' && st.a.note === '메모' && st.old === null && st.name === '홍길동' && st.ino === 'A01-01' && st.b === '', JSON.stringify(st));
    await m.evaluate(r => { dbSet('apps/2026-0001', null); dbSet('roster', r); }, keep);
  });

  await step('행동 강령: 접수 시작 자동 항목 없음 · 면접일 전에는 미완료로 안 뜸 · 전원 결시면 자동 완료 · 엑셀 행동강령 시트', async () => {
    // 지금 명단: B1조(P1 불참·P2·P3) · B2조(P4) · B3조(P5) · 면접일 2027.03.09 (오늘보다 뒤)
    let st = await m.evaluate(() => { const k = FIXED; FIXED = null; const v = viewNow(); const late = lateConduct(v).length; FIXED = k;
      return { v, late, open: conductList().some(c => /접수 시작/.test(c.txt)), n: conductList().length }; });
    assert(st.v === -1 && st.late === 0 && !st.open && st.n === 10, '면접일 전(조 3개의 도착 확인·면접실 이동·퇴실 안내 + 직접 추가 1건): ' + JSON.stringify(st));
    st = await m.evaluate(() => { setApp('P4', { status: '불참' }, 't', ''); const L = conductList(); const b2 = L.find(c => /B2조/.test(c.txt)), b1 = L.find(c => /B1조/.test(c.txt)); return { b2: [b2.done, b2.by], b1: b1.done, late: lateConduct(24 * 60).map(c => c.txt) }; });
    assert(st.b2[0] === true && st.b2[1] === '결시 자동' && st.b1 === false && !st.late.some(t => /B2조/.test(t)), '전원 결시 조는 자동 완료(일부 결시 조는 그대로): ' + JSON.stringify(st));
    await m.evaluate(() => { setApp('P4', { status: '' }, 't', ''); });
    const cd = await m.evaluate(t => parseConduct(t), [['시각', '내용', '담당'], ['09:00', '면접위원 집결 · 도착 확인', ''], ['10:50', '면접위원 교체', '예슬'], ['', '', ''], ['25:99', '잘못된 시각', '']]);
    assert(cd.items.length === 2 && cd.items[0].who === '상주' && cd.items[1].who === '예슬' && cd.errors.length === 1, JSON.stringify(cd));
    await m.evaluate(items => { const r = Object.assign({}, DB.roster, { v: Date.now(), labels: { _conduct: items } }); dbSet('roster', r); }, cd.items);
    st = await m.evaluate(() => conductList().map(c => c.t + ' ' + c.txt + ' ' + c.who));
    assert(st.length === 12 && st[0] === '09:00 면접위원 집결 · 도착 확인 상주' && st.some(x => x === '10:50 면접위원 교체 예슬'), '시트 항목이 행동 강령에: ' + JSON.stringify(st));
    await m.evaluate(() => { const id = conductList()[0].id; dbSet('conduct/' + id, { done: true, at: '09:01', by: 't' }); });
    assert(await m.evaluate(() => conductList()[0].done === true), '시트 항목 체크');
    // 지원자 도착 확인: 조마다 집결 시각에 하나 · 전원 접수(결시 제외)되면 자동 완료
    st = await m.evaluate(() => { const L = conductList().filter(c => /지원자 도착 확인/.test(c.txt)); setApp('P2', { status: '접수' }, 't', ''); const mid = conductList().find(c => /B1조 지원자 도착/.test(c.txt)).done; setApp('P3', { status: '접수' }, 't', ''); const b1 = conductList().find(c => /B1조 지원자 도착/.test(c.txt)); return { n: L.length, t: L[0].t, who: L[0].who, mid, done: b1.done, by: b1.by }; });
    assert(st.n === 3 && st.t === '09:20' && st.who === '접수' && st.mid === false && st.done === true && st.by === '접수 완료', '도착 확인: ' + JSON.stringify(st));
    await m.evaluate(() => { setApp('P2', { status: '' }, 't', ''); setApp('P3', { status: '' }, 't', ''); });
    // 결시로 바꾸면 그 지원자의 성별·입실·퇴실 등 입력 칸이 모두 잠겨요 (접수 상태만 바꿀 수 있어요)
    await m.click('[data-act="page"][data-p="monitor"]');
    st = await m.evaluate(() => { const no = R().find(r => sessionOf(r.no).x.members.length === 1)?.no || R()[0].no; setApp(no, { status: '불참' }, 't', ''); render(); const q = k => document.querySelector(`[data-app="${no}:${k}"],[data-appchk="${no}:${k}"]`); const o = { solo: sessionOf(no).x.members.length === 1, note: q('note').disabled, st: q('status').disabled, dly: q('delay') ? q('delay').disabled : null, inR: q('inR') ? q('inR').disabled : null }; setApp(no, { status: '' }, 't', ''); render(); o.back = q('note').disabled === false && (!q('inR') || q('inR').disabled === false); return o; });
    assert(st.note === false && st.st === false && st.back && (!st.solo || (st.dly === true && st.inR === true)), '결시 잠금: ' + JSON.stringify(st));
    // 지원자 면접실 이동: 시간표에 이동 시각이 없으면 면접 5분 전에 하나 · 입실 체크가 끝나면 자동 완료
    st = await m.evaluate(() => { const f = () => conductList().find(c => /B1조 지원자 면접실 이동/.test(c.txt)); const a = f(); const nos = sessions(J.sched.rooms[0], true)[0].members; const ps = sessions(J.sched.rooms[0], true)[0].it.ps; nos.forEach(no => setApp(no, { inR: true }, 't', '')); const b = f(); nos.forEach(no => setApp(no, { inR: false }, 't', '')); return { t: a.t, want: HM(ps - 5), who: a.who, before: a.done, after: b.done, by: b.by, n: conductList().filter(c => /지원자 면접실 이동/.test(c.txt)).length }; });
    assert(st.n === 3 && st.t === st.want && st.who === '인솔' && st.before === false && st.after === true && st.by === '입실 완료', '면접실 이동: ' + JSON.stringify(st));
    // 마스터에서 행동 강령 고치기 · 빼기 (자동으로 만들어진 항목도)
    await m.click('[data-act="page"][data-p="monitor"]');
    const before = await m.evaluate(() => conductList().length);
    await m.locator('.conduct', { hasText: 'B3조 퇴실 안내' }).locator('[data-act="editConduct"]').click();
    await m.fill('#ce-x', 'B3조 퇴실 · 명찰 회수'); await m.fill('#ce-t', '11:30'); await m.fill('#ce-w', '본부');
    await m.click('[data-act="saveConduct"]');
    await m.waitForFunction(() => conductList().some(c => c.txt === 'B3조 퇴실 · 명찰 회수' && c.t === '11:30' && c.who === '본부'));
    await m.locator('.conduct', { hasText: 'B3조 지원자 도착 확인' }).locator('[data-act="editConduct"]').click();
    await m.click('.modal [data-act="delConduct"]');
    await m.waitForFunction(n => conductList().length === n - 1 && !conductList().some(c => /B3조 지원자 도착/.test(c.txt)), before);
    await m.reload(); await waitCode(m, 'E270302');
    assert(await m.evaluate(n => conductList().length === n - 1 && conductList().some(c => c.txt === 'B3조 퇴실 · 명찰 회수'), before), '고친 내용이 새로고침 뒤에도 유지');
    // 완료한 항목은 맨 뒤로, 안 한 일이 위로 (체크하면 줄이 바로 자리를 옮기니 한 번만 눌러요)
    await m.click('[data-act="page"][data-p="monitor"]');
    const d0 = await m.locator('.conduct.done').count();
    assert(await m.locator('.conduct').evaluateAll(L => { const d = L.map(e => e.classList.contains('done')); return d.indexOf(true) < 0 || d.indexOf(true) > d.lastIndexOf(false); }), '이미 완료한 항목은 아래에 모여 있어요');
    const firstTxt = (await m.locator('.conduct .tx').first().innerText()).split(' · ')[0];
    await m.locator('.conduct').first().locator('[data-act="conductToggle"]').click();
    await m.waitForFunction(n => document.querySelectorAll('.conduct.done').length === n + 1, d0);
    const order = await m.locator('.conduct').evaluateAll(L => L.map(e => e.classList.contains('done')));
    const doneTxt = await m.locator('.conduct.done .tx').allInnerTexts();
    assert(order[0] === false && order.indexOf(true) > order.lastIndexOf(false) && doneTxt.some(t => t.startsWith(firstTxt)), '완료 항목이 뒤로: ' + order.join() + ' / ' + doneTxt.join(' | '));
    await m.locator('.conduct.done', { hasText: firstTxt }).locator('[data-act="conductToggle"]').click();
    await m.waitForFunction(n => document.querySelectorAll('.conduct.done').length === n, d0);
    await m.evaluate(() => { const r = Object.assign({}, DB.roster, { v: Date.now(), labels: {} }); dbSet('roster', r); });
  });

  await step('현황 탭: 분야별·면접실별 · 요약·상세 · 정렬 · 결시자 명단', async () => {
    const keep = await m.evaluate(() => DB.roster);
    const mk = (no, field, start, end) => ({ no, name: '분야' + no, field, phone: '', room: 'A', day: '', grp: '-', ino: no, arrive: '', prepMove: '', prepStart: '', roomMove: '', start, end });
    await m.evaluate(rows => { dbSet('roster', { v: Date.now(), file: 'f', labels: {}, rows }); ['F1', 'F2'].forEach(n => setApp(n, { status: '접수' }, 't', '')); setApp('F3', { status: '불참', note: '연락 안 됨' }, 't', ''); setApp('F5', { status: '불참' }, 't', ''); },
      [mk('F1', '행정 5급', '10:00', '10:10'), mk('F2', '행정 5급', '10:11', '10:20'), mk('F3', '행정 5급', '10:21', '10:30'), mk('F4', '전산 6급', '10:31', '10:40'), mk('F5', '전산 6급', '10:41', '10:50')]);
    await m.click('#nav [data-p="field"]');
    const rows = () => m.locator('#st-rows .strow').evaluateAll(L => L.map(e => [e.dataset.name, e.dataset.t, e.dataset.in, e.dataset.miss, e.dataset.wait].join('|')));
    let r = await rows();
    assert(r.join(' / ') === '행정 5급|3|2|1|0 / 전산 6급|2|0|1|1', '분야별 요약: ' + r.join(' / '));
    assert((await m.locator('#view svg[role="img"]').getAttribute('aria-label')) === '접수율 40%' && (await m.locator('#view .kpis .kpi').first().innerText()).replace(/\s+/g, '') === '접수/전체2/5명', '전체 요약(도넛·숫자 줄)');
    await m.click('[data-act="stSet"][data-k="stBy"][data-v="room"]');
    r = await rows(); assert(r.join() === 'A|5|2|2|1', '면접실별 요약: ' + r.join());
    await m.click('[data-act="stSet"][data-k="stLv"][data-v="det"]');
    r = await rows(); assert(r.length === 5 && r[0] === 'A · F1|1|1|0|0' && r[2] === 'A · F3|1|0|1|0', '면접실별 상세(면접마다): ' + r.join(' / '));
    assert(await m.locator('#view .tbl-wrap tbody tr').count() === 6, '상세에는 표로 보기(합계 포함)');
    await m.click('[data-act="stSet"][data-k="stBy"][data-v="field"]');
    await m.click('[data-act="stSet"][data-k="stSort"][data-v=""]'); await m.click('[data-act="stSet"][data-k="stLv"][data-v="sum"]');
    assert(await m.evaluate(() => fieldGroup('복지행정직 2급-장애아동지원(팀원)-광주') === '복지행정직 2급-장애아동지원(팀원)' && fieldGroup('일반직 6급-정책지원-서울') === '일반직 6급-정책지원' && fieldGroup('행정 5급') === '행정 5급' && fieldGroup('전산-서울') === '전산-서울'), '분야 묶음 이름');
    // 현황 엑셀 · 그래프 이미지 내려받기
    const [dx] = await Promise.all([m.waitForEvent('download'), m.click('[data-act="stXlsx"]')]);
    /* 이 테스트 환경의 브라우저는 한글 파일 이름을 'download' 로 보고해요 → 이름은 둘 다 받고 내용으로 확인해요 */
    assert(/^(ONSITE_BETA_현황_\d{8}_\d{4}\.xlsx|download)$/.test(dx.suggestedFilename()), dx.suggestedFilename());
    const xp = path.join(SHOTS_DIR, 'events-status.xlsx'); await dx.saveAs(xp);
    const { loadXLSX } = await import('./lib/env.mjs'); const XL = loadXLSX(); const wbx = XL.readFile(xp);
    const sh = n => XL.utils.sheet_to_json(wbx.Sheets[n], { header: 1 });
    assert(wbx.SheetNames.join() === '요약,분야별,분야별(상세),지원자,결시자' && sh('지원자').length === 6 && sh('결시자').length === 3 && sh('결시자')[1].includes('F3') && sh('지원자')[1].includes('접수'), '엑셀 시트: ' + wbx.SheetNames.join() + ' ' + sh('지원자').length + ' ' + sh('결시자').length);
    const hd = sh('지원자')[0].join();
    assert(hd === '면접실,면접번호,수험번호,성명,모집분야,집결,면접 시작,면접 종료,접수 상태,접수 시각,비고' && !/조|처리자/.test(hd), '지원자 열: ' + hd);
    assert(JSON.stringify(sh('분야별')) === JSON.stringify([['모집분야', '전체', '접수', '결시', '접수율'], ['행정 5급', 3, 2, 1, '67%'], ['전산 6급', 2, 0, 1, '0%'], ['합계', 5, 2, 2, '40%']]), '분야별 표: ' + JSON.stringify(sh('분야별')));
    assert(JSON.stringify(sh('요약').slice(3)) === JSON.stringify([['구분', '전체', '접수', '결시', '접수율'], ['전체', 5, 2, 2, '40%'], ['면접실 A', 5, 2, 2, '40%']]) && !/아직|내려받은|처리자/.test(JSON.stringify(wbx.SheetNames.map(sh))), '요약 표');
    /* 표 서식(머리글 음영·테두리)이 들어갔는지: 파일 안의 서식 번호로 확인 */
    const zx = XL.CFB.read(fs.readFileSync(xp), { type: 'buffer' }); const sx = Buffer.from(XL.CFB.find(zx, '/xl/worksheets/sheet4.xml').content).toString();
    assert(/<c r="A1" s="1"/.test(sx) && /<c r="A2" s="4"/.test(sx) && Buffer.from(XL.CFB.find(zx, '/xl/styles.xml').content).toString().includes('FFEBF2FF'), '서식');
    const [dp] = await Promise.all([m.waitForEvent('download'), m.click('[data-act="stPng"]')]);
    const pp = path.join(SHOTS_DIR, 'events-status.png'); await dp.saveAs(pp);
    assert(/(\.png|^download)$/.test(dp.suggestedFilename()) && fs.statSync(pp).size > 20000 && fs.readFileSync(pp).subarray(1, 4).toString() === 'PNG', '그래프 이미지(PNG)');
    const miss = await m.locator('#st-miss tbody tr').allInnerTexts();
    assert(miss.length === 2 && miss[0].includes('F3') && miss[0].includes('연락 안 됨') && miss[1].includes('F5'), '결시자 명단: ' + JSON.stringify(miss));
    await shot(m, 'events-field.png');
    await m.click('#nav [data-p="sched"]');
    assert(await m.locator('#view .rooms').count() === 0 && (await m.locator('#view').innerText()).includes('현황'), '시간표 올리기 탭에는 면접별 상세 표가 없어요');
    await m.evaluate(r => { ['F1', 'F2', 'F3', 'F5'].forEach(n => dbSet('apps/' + n, null)); dbSet('roster', r); }, keep);
    await m.click('[data-act="page"][data-p="monitor"]');
  });

  await step('제척 대상: 명단을 읽어 표시하고, 결시하면 마스터에게 알려요 (확인하면 사라짐)', async () => {
    // 지금 명단: B1조(P1 결시·P2·P3) · B2조(P4) · B3조(P5) · 면접번호 = P1…P5
    const map = await m.evaluate(t => parseExcl(t), [['제척 명단'], [], ['면접실', '구분', '위원 소속기관명', '위원명', '면접일자', '면접번호'], ['A', '내부', '기관', '가위원', 'd', 'P2'], ['', '', '', '', 'd', 'P4'], ['', '내부', '기관2', '나위원', 'd', 'P2'], ['', '', '', '', 'd', 'Z9']]);
    assert(map.P2 === '가위원·나위원' && map.P4 === '가위원' && map.Z9 === '나위원' && Object.keys(map).length === 3, JSON.stringify(map));
    assert(await m.evaluate(() => parseExcl([['수험번호', '면접번호', '면접시작', '위원명']])) === null, '시간표 시트는 제척 명단이 아니에요');
    await m.evaluate(mp => { S.exclPending = mp; }, map);
    await m.evaluate(() => { document.querySelector('#modal-root').innerHTML = '<button data-act="exclApply"></button>'; document.querySelector('[data-act="exclApply"]').click(); });
    await m.click('[data-act="page"][data-p="monitor"]');
    let st = await m.evaluate(() => ({ p2: exclOf('P2'), p4: exclOf('P4'), p1: exclOf('P1'), tags: document.querySelectorAll('#mon-body .tag[title^="제척"]').length, alerts: exclAlerts().length }));
    assert(st.p2 === '가위원·나위원' && st.p4 === '가위원' && st.p1 === '' && st.tags === 2 && st.alerts === 0, '표시: ' + JSON.stringify(st));   // P1 은 결시지만 제척 대상이 아님
    await m.selectOption('select[data-app="P4:status"]', '불참');
    await m.waitForSelector('.modal [data-act="exclAck"]');
    assert((await m.locator('.modal').innerText()).includes('제척 대상 지원자가 결시했어요') && (await m.locator('.modal').innerText()).includes('가위원'), '알림 창');
    await m.click('.modal [data-act="closeModal"]');
    assert(await m.locator('.callout.err [data-act="exclAck"]').count() === 1 && (await m.locator('#nav .nav-item[data-p="monitor"]').innerText()).includes('제척 1'), '안내 띠·메뉴 표시가 남아요');
    await m.click('.callout.err [data-act="exclAck"]');
    assert(await m.evaluate(() => exclAlerts().length) === 0 && await m.locator('.callout.err [data-act="exclAck"]').count() === 0, '확인하면 사라져요');
    await m.evaluate(() => { dbSet('apps/P4', null); dbSet('conduct/excl-P4', null); const r = Object.assign({}, DB.roster, { v: Date.now(), labels: {} }); dbSet('roster', r); });
    await m.click('[data-act="page"][data-p="monitor"]');
  });

  await step('항목 설정: 성별·면접비 켜고 끄기 · 직접 추가 항목(거주지) · 현장 운영에서 바로 열기', async () => {
    await m.click('[data-act="page"][data-p="monitor"]');
    const heads = () => m.locator('table.board thead th').allInnerTexts();
    let h = await heads();
    assert(!h.includes('성별') && h.includes('면접비') && !h.includes('거주지'), '기본: ' + h.join());
    assert(h.includes('조'), '조별 면접이 있으면 조 열이 있어요');
    assert(!h.includes('면접실 이동') && h.includes('집결') && h.includes('시작'), '시간표에 면접실 이동 시각이 없으면 그 열도 없어요: ' + h.join());
    await m.click('[data-act="optOpen"]');
    await m.check('#op-g'); await m.uncheck('#op-f'); await m.fill('#op-c', '거주지');
    await m.click('[data-act="optSave"]');
    await m.waitForFunction(() => CONFIG.useGender === true && CONFIG.useFee === false && CONFIG.customField === '거주지' && !document.querySelector('.modal'));
    h = await heads();
    assert(h.includes('성별') && !h.includes('면접비') && h.includes('거주지'), '설정 후: ' + h.join());
    await m.selectOption('[data-app="P2:gender"]', '여');
    await m.fill('[data-app="P4:cx"]', '서울 마포'); await m.locator('[data-app="P4:cx"]').blur();
    assert(await m.evaluate(() => A('P2').gender === '여' && DB.apps.P4.cx === '서울 마포'), '값 저장');
    await m.reload(); await waitCode(m, 'E270302');
    assert(await m.evaluate(() => CONFIG.useGender && !CONFIG.useFee && CONFIG.customField === '거주지' && A('P2').gender === '여' && A('P4').cx === '서울 마포'), '새로고침 뒤 유지');
    await m.click('[data-act="page"][data-p="admin"]'); await m.click('[data-act="optOpen"]');
    await m.uncheck('#op-g'); await m.check('#op-f'); await m.fill('#op-c', '');
    await m.click('[data-act="optSave"]');
    await m.waitForFunction(() => !CONFIG.useGender && CONFIG.useFee && !CONFIG.customField);
    await m.click('[data-act="page"][data-p="monitor"]');
    h = await heads();
    assert(!h.includes('성별') && h.includes('면접비') && !h.includes('거주지'), '되돌린 뒤: ' + h.join());
  });

  await step('조별 면접은 입실·퇴실·DELAY 가 조에 하나 · 개별 면접은 사람마다', async () => {
    // 지금 명단: B1조(P1 불참·P2·P3) · B2조(P4) · B3조(P5) → P4·P5 는 한 명짜리라 사람마다
    assert(await m.locator('[data-grpchk$=":inR"]').count() >= 2 && await m.locator('[data-grpdelay]').count() === 1 && await m.locator('[data-appchk$=":inR"]').count() === 2, '칸 개수');
    await m.click('[data-grpchk$=":inR"]:not([disabled]) >> nth=0');   // 조원 줄마다 체크박스가 있고, 하나를 누르면 조 전체에 적용
    let st = await m.evaluate(() => ['P1', 'P2', 'P3'].map(n => !!A(n).inR));
    assert(st.join() === 'false,true,true', '조 전체 입실(불참 제외): ' + st.join());
    await m.fill('[data-grpdelay]', '6'); await m.locator('[data-grpdelay]').blur();
    st = await m.evaluate(() => ({ d: ['P1', 'P2', 'P3'].map(n => +A(n).delay || 0), s: sessions(J.sched.rooms[0], true).map(x => [x.label, x.delay, HM(x.e)]) }));
    assert(st.d.join() === '6,0,0' && st.s[0][1] === 6 && st.s[0][2] === '10:23', '조 DELAY 6분(대표 1명에만 저장): ' + JSON.stringify(st));
    const o = watch(await ctx.newPage(), 'local-operator-grp');
    await o.setViewportSize({ width: 390, height: 844 });
    await o.goto(`${BASE}/beta-operator.html?local=1&t=10:00`);
    await o.waitForFunction(() => typeof J !== 'undefined' && J.ready);
    await o.evaluate(() => { S.sheet = { type: 'app', no: 'P3' }; });
    const og = await o.evaluate(() => { const so = sessionOf('P3'); setGrpFlag(so.x, 'outR', true, 't'); setGrpDelay(so.x, 9, 't'); return { out: ['P1', 'P2', 'P3'].map(n => !!A(n).outR), d: grpDelay(sessionOf('P3').x) }; });
    assert(og.out.join() === 'false,true,true' && og.d === 9, JSON.stringify(og));
    await o.close();
    await m.waitForFunction(() => grpDelay(sessionOf('P2').x) === 9 && A('P2').outR === true);   // 운영자 변경이 마스터에도
    await m.evaluate(() => { ['P1', 'P2', 'P3', 'P4', 'P5'].forEach(n => dbSet('apps/' + n, null)); dbSet('roster', null); });
  });

  await step('같은 브라우저의 운영자 화면도 같은 공고를 열어요 (로컬 모드)', async () => {
    const o = watch(await ctx.newPage(), 'local-operator');
    await o.setViewportSize({ width: 390, height: 844 });
    await o.goto(`${BASE}/beta-operator.html?local=1&t=10:00`);
    await o.waitForFunction(() => typeof CONFIG !== 'undefined' && CONFIG.code === 'E270302');
    const st = await o.evaluate(() => ({ title: J.name, place: CONFIG.place, extra: Object.keys(DB.extra || {}) }));
    assert(st.title.includes('2차면접') && st.place === '본관 3층' && st.extra.join() === 'x2', JSON.stringify(st));
    await o.close();
  });

  await step('공고 전환 → 기본 공고의 데이터는 그대로', async () => {
    await m.click('#nav .nav-back');
    await m.waitForSelector('[data-act="openJob"]');
    assert(await m.locator('[data-act="openJob"]').count() === 2, '공고 2개');
    await m.click('[data-act="openJob"][data-code="KFI26"]');
    await waitCode(m, 'KFI26');
    const st = await m.evaluate(() => ({ extra: Object.keys(DB.extra || {}), title: J.name }));
    assert(st.extra.join() === 'x1' && st.title.includes('한국소방산업기술원'), JSON.stringify(st));
    await m.click('[data-act="page"][data-p="admin"]');
    assert(await m.locator('[data-act="evDel"]').count() === 0, '기본 공고에는 삭제 버튼이 없어야 해요');
  });

  await step('추가한 공고 삭제 → 기본 공고로 돌아옴 · 그 공고 데이터만 지워짐', async () => {
    await m.evaluate(() => EVENTS.go('E270302')); await waitCode(m, 'E270302');
    await m.click('[data-act="page"][data-p="admin"]');
    await m.click('[data-act="evDel"]');
    await m.click('[data-act="evDelDo"]');                       // 확인 문구 없이 → 안 지워짐
    assert(await m.evaluate(() => !!evAll().E270302), '확인 문구 없이 지워졌어요');
    await m.fill('#ed-c', '공고 삭제');
    await m.click('[data-act="evDelDo"]');
    await waitCode(m, 'KFI26');
    const st = await m.evaluate(() => ({ codes: Object.keys(evAll()), gone: localStorage.getItem('onsitebeta:v2:local:E270302:2026.11.11'), keep: Object.keys(DB.extra || {}) }));
    assert(st.codes.join() === 'KFI26' && st.gone === null && st.keep.join() === 'x1', JSON.stringify(st));
  });

  await step('공고 코드는 면접일로 자동 지정 · 달력에 표시 · 목록에서 눌러 들어가기', async () => {
    assert(await m.evaluate(() => S.view) === 'ws', '삭제 뒤에는 공고 목록');
    await m.click('[data-act="evNew"]'); await m.waitForSelector('#ev-t');
    await fillEvent(m, { title: '코드 자동 공고', org: '', date: '2027-04-05', end: '2027-04-07' });
    await m.click('[data-act="evSave"]');
    await waitCode(m, 'E270405');
    await m.click('#nav .nav-back');
    for (let i = 0; i < 24 && !(await m.locator('.cal-h b').innerText()).includes('2027. 04'); i++) await m.click('[data-act="calMove"][data-d="1"]');
    assert(await m.locator('.cal button.has').count() === 3 && await m.locator('.cal button.has', { hasText: /^7$/ }).count() === 1, '달력에 면접 기간(5~7일) 표시');
    await m.click('[data-act="page"][data-p="monitor"]').catch(() => {});
    await m.evaluate(() => { setView('job'); render(); });
    await m.click('#nav .nav-back');
    await m.click('[data-act="openJob"][data-code="E270405"]');          // 지금 열린 공고 → 새로 열지 않고 바로 들어가요
    await m.waitForSelector('#nav .nav-item[data-p="monitor"].on');
  });
  await ctx.close();

  /* ================= 2) 온라인 모드 · 가짜 서버 ================= */
  console.log('[2] 온라인 모드 (가짜 서버 · 실제 서버로는 보내지 않아요)');
  const engine = fs.readFileSync(path.join(REPO, 'js/onsite-engine.js'), 'utf8');
  const SB = (engine.match(/SB_URL:'([^']+)'/) || [])[1];
  assert(SB, 'CONFIG.SB_URL 을 찾지 못했어요');
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const UID = '11111111-1111-4111-8111-111111111111';
  const token = () => [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: UID, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }), 'sig'].join('.');
  const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'master@example.com', app_metadata: {}, user_metadata: {} };
  const session = () => ({ access_token: token(), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r1', user });
  const meRow = { user_id: UID, event_code: 'KFI26', login_id: 'master@example.com', kind: 'master', name: '김마스터', role: null, phone: null, must_change: false, disabled: false, last_login: null, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z' };
  const server = { events: { KFI26: { code: 'KFI26', title: '2026년 한국소방산업기술원 채용 1차면접(실기) 전형', org: '한국소방산업기술원', event_date: '2026.11.11', place: null, reset_at: '2026-11-01T00:00:00Z' } }, held: ['KFI26'], calls: [], pulls: [] };
  const ctx2 = await browser.newContext({ deviceScaleFactor: 1 });
  await blockExternal(ctx2);
  await ctx2.route(SB + '/**', async route => {
    const req = route.request(); const u = new URL(req.url()); const p = u.pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    const json = (body, status = 200) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, cors), body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
    if (p === '/auth/v1/token') return json(session());
    if (p === '/auth/v1/logout') return json({});
    if (p === '/auth/v1/user') return json(user);
    if (p === '/rest/v1/members') return req.method() === 'GET' ? json(req.headers().accept?.includes('vnd.pgrst.object') ? meRow : [meRow]) : json([]);
    if (p === '/rest/v1/events') {
      const code = (u.searchParams.get('code') || '').replace('eq.', '');
      if (req.method() === 'PATCH') { const e = server.held.includes(code) ? server.events[code] : null; if (!e) return json([]); if (body.opts) e.opts = body.opts; server.calls.push({ action: 'patch_opts', code, opts: body.opts }); return json([{ code }]); }
      const rows = server.held.map(c => server.events[c]);
      if (code) { const e = server.held.includes(code) ? server.events[code] : null; return json(e ? { reset_at: e.reset_at } : null); }
      return json(rows);
    }
    if (p === '/rest/v1/rpc/sync_pull') {
      server.pulls.push(body.p_ev);
      const e = server.held.includes(body.p_ev) ? server.events[body.p_ev] : null;
      return json({ now: new Date().toISOString(), event: e && { reset_at: e.reset_at, title: e.title, org: e.org, event_date: e.event_date, event_end: e.event_end, place: e.place, opts: e.opts || {} }, roster: null, apps: [], conduct: [], extra: [], members: e ? [meRow] : [], secrets: [], log: [] });
    }
    if (p === '/rest/v1/roster') {
      if (req.method() === 'GET' && req.headers().accept?.includes('vnd.pgrst.object')) return json(server.roster && server.roster.event_code === (u.searchParams.get('event_code') || '').replace('eq.', '') ? server.roster : null);
      if (req.method() === 'GET') return json(server.roster ? [{ event_code: server.roster.event_code, rows: server.roster.rows }] : []);
      server.roster = Object.assign({ updated_at: new Date().toISOString() }, body); return json([], 201);
    }
    if (p === '/rest/v1/log') return json([], req.method() === 'GET' ? 200 : 201);
    if (p === '/functions/v1/admin-ops') {
      server.calls.push(body);
      if (body.action === 'create_master') return json({ ok: true, id: body.event_code + '-M01', temp: 'tmp1-pass', user_id: '22222222-2222-4222-8222-222222222222' });
      if (body.action === 'create_event') {
        if (server.events[body.code]) return json({ ok: false, error: 'code_exists', message: '이미 있는 공고 코드예요. 다른 코드로 정해 주세요' });
        server.events[body.code] = { code: body.code, title: body.title, org: body.org, event_date: body.date, event_end: body.end && body.end !== body.date ? body.end : null, place: body.place || null, reset_at: new Date().toISOString() };
        server.held.push(body.code); return json({ ok: true, code: body.code });
      }
      if (body.action === 'update_event') { const e = server.events[body.event_code]; Object.assign(e, { title: body.title, org: body.org, event_date: body.date, event_end: body.end && body.end !== body.date ? body.end : null, place: body.place || null }); return json({ ok: true }); }
      if (body.action === 'delete_event') { delete server.events[body.event_code]; server.held = server.held.filter(c => c !== body.event_code); return json({ ok: true }); }
      return json({ ok: false, error: 'bad_action', message: '알 수 없는 요청이에요' });
    }
    return json([]);
  });
  const M = watch(await ctx2.newPage(), 'sb-master');
  await M.setViewportSize({ width: 1440, height: 900 });

  await step('로그인 화면에 특정 공고 이름이 없음 → 로그인 → 내 공고 목록', async () => {
    await M.goto(`${BASE}/beta-master.html?t=10:00`);
    await M.waitForSelector('#lg-id');
    assert(!(await M.locator('.login').innerText()).includes('소방'), '로그인 화면에 공고 이름이 보여요');
    await M.fill('#lg-id', 'master@example.com'); await M.fill('#lg-pw', 'pw-not-checked-1');
    await M.click('[data-act="login"]');
    await waitCode(M, 'KFI26');
    await M.waitForSelector('[data-act="openJob"][data-code="KFI26"]');   // 로그인하면 내 공고 목록부터
    assert(!(await M.locator('.login').count()) && (await M.locator('#view h1').innerText()).includes('김마스터'), '워크스페이스');
    assert(server.pulls.includes('KFI26'), 'KFI26 동기화 요청이 없어요');
    await shot(M, 'events-online-workspace.png');
  });

  await step('새 공고 추가 → 다시 로그인하지 않고 새 공고로 이동 · 그 공고 코드로 동기화', async () => {
    await M.click('[data-act="evNew"]'); await M.waitForSelector('#ev-t');
    await fillEvent(M, { title: '2027년 가짜서버 채용 면접', org: '가짜기관', date: '2027-05-06', end: '2027-05-07', place: '2층 대회의실' });
    await M.click('[data-act="evSave"]');
    await waitCode(M, 'E270506');
    const c = server.calls.find(x => x.action === 'create_event');
    assert(c && c.code === 'E270506' && c.date === '2027.05.06' && c.end === '2027.05.07' && c.title === '2027년 가짜서버 채용 면접' && c.place === '2층 대회의실', JSON.stringify(c));
    await M.waitForFunction(() => SYNC.state === 'poll' || SYNC.state === 'live', null, { timeout: 8000 });
    assert(server.pulls.includes('E270506'), 'E270506 동기화 요청이 없어요');
    const st = await M.evaluate(() => ({ nav: document.querySelector('#nav .nav-body').innerText, me: STORE.auth.me && STORE.auth.me.name, key: STORE_KEY, next: document.querySelector('.modal') ? 'modal' : '' }));
    assert(st.nav.includes('2027년 가짜서버 채용 면접') && st.nav.includes('2027.05.06 ~ 05.07') && st.me === '김마스터' && st.key.includes(':E270506:'), JSON.stringify(st));
    await shot(M, 'events-online-new.png');
  });

  await step('운영자 초대·초기화 요청에 지금 공고 코드가 실려요', async () => {
    const r = await M.evaluate(() => STORE.admin.createOp({ name: '이현장', role: '접수', phone: '' }));
    const c = server.calls.filter(x => x.action === 'create_op').pop();
    assert(c && c.event_code === 'E270506' && r.ok === false, JSON.stringify([c, r]));
    assert(await M.evaluate(() => `${CONFIG.code}-S01` === 'E270506-S01'), '운영자 아이디 앞부분');
  });

  await step('온라인: 항목 설정(성별 켜기)이 서버에 저장되고 현장 운영 표에 성별 칸이 생겨요 · 동기화 뒤에도 유지', async () => {
    const mk = (no, grp, start, end) => ({ no, name: '온라인' + no, field: '행정', phone: '', room: 'A', day: '', grp, ino: no, arrive: '', prepMove: '', prepStart: '', roomMove: '', start, end });
    await M.evaluate(rows => { dbSet('roster', { v: Date.now(), file: 't', labels: {}, rows }); }, [mk('N1', 'G', '10:00', '10:20'), mk('N2', 'G', '10:00', '10:20'), mk('N3', '-', '10:25', '10:40')]);
    await M.click('[data-act="page"][data-p="monitor"]');
    assert(!(await M.locator('table.board thead th').allInnerTexts()).includes('성별'), '기본은 꺼짐');
    await M.click('[data-act="optOpen"]'); await M.check('#op-g'); await M.click('[data-act="optSave"]');
    await M.waitForFunction(() => CONFIG.useGender === true && !document.querySelector('.modal'), null, { timeout: 8000 });
    const c = server.calls.filter(x => x.action === 'patch_opts').pop();
    assert(c && c.code === 'E270506' && c.opts.gender === true, JSON.stringify(c));
    assert((await M.locator('table.board thead th').allInnerTexts()).includes('성별') && await M.locator('[data-app$=":gender"]').count() === 3, '성별 칸 3개');
    await M.evaluate(() => STORE.pull(true)); await M.evaluate(() => STORE.loadEvents());
    assert(await M.evaluate(() => CONFIG.useGender === true), '동기화 뒤에도 유지');
    await M.reload(); await waitCode(M, 'E270506');
    await M.waitForFunction(() => J.ready && CONFIG.useGender === true, null, { timeout: 8000 });
    await M.click('[data-act="page"][data-p="monitor"]');
    assert(await M.locator('[data-app$=":gender"]').count() === 3, '새로고침 뒤에도 성별 칸');
  });

  await step('공고 전용 관리자 초대: 지금 공고 코드로 요청하고 안내문에 그 공고 주소·아이디가 들어가요', async () => {
    assert(await M.evaluate(() => evForId('E270506-M01') === 'E270506' && evForId('e270506-m02') === 'E270506' && evForId('E270506-S01') === 'E270506' && evForId('E270506-X01') === ''), '아이디 → 공고 코드');
    await M.click('[data-act="page"][data-p="people"]');
    await M.click('[data-act="mAdd"]'); await M.fill('#nm-n', '김운영'); await M.click('[data-act="mCreate"]');
    await M.waitForSelector('.modal .msg');
    const c = server.calls.filter(x => x.action === 'create_master').pop();
    assert(c && c.event_code === 'E270506' && c.name === '김운영', JSON.stringify(c));
    const msg = await M.locator('.modal .msg').innerText();
    assert(msg.includes('?ev=E270506') && msg.includes('E270506-M01') && msg.includes('tmp1-pass') && !msg.includes('KFI26'), msg);
    await M.click('.modal [data-act="closeModal"]');
    assert(await M.locator('#view').innerText().then(t => t.includes('이 공고 전용 관리자')), '안내 문구');
    await M.click('[data-act="page"][data-p="monitor"]');
  });

  await step('다른 마스터가 고친 공고 정보가 다음 동기화 때 반영돼요', async () => {
    server.events.E270506.title = '2027년 가짜서버 채용 면접 (변경)';
    await M.evaluate(() => STORE.pull(true));
    await M.waitForFunction(() => document.querySelector('#nav .nav-body').innerText.includes('(변경)'), null, { timeout: 8000 });
  });

  await step('공고 삭제 → 계정이 속한 공고(KFI26)로 돌아옴', async () => {
    await M.click('[data-act="page"][data-p="admin"]');
    await M.click('[data-act="evDel"]'); await M.fill('#ed-c', '공고 삭제'); await M.click('[data-act="evDelDo"]');
    await waitCode(M, 'KFI26');
    const c = server.calls.find(x => x.action === 'delete_event');
    assert(c && c.event_code === 'E270506' && !server.events.E270506, JSON.stringify(c));
    assert(await M.evaluate(() => !evAll().E270506 && !document.querySelector('[data-act="evDel"]')), '목록에 남아 있어요');
  });

  await step('맡지 않은 공고 주소(?ev=)로 열면 내 공고로 돌아와요', async () => {
    await M.goto(`${BASE}/beta-master.html?ev=OTHER9&t=10:00`);
    await waitCode(M, 'KFI26');
    assert(!/ev=/.test(new URL(M.url()).search), M.url());
  });

  await step('운영자 화면: 다른 공고의 초대 링크(#id=NEW28-S01)를 열면 그 공고로 옮겨 가요', async () => {
    const O = watch(await ctx2.newPage(), 'sb-operator');
    await O.setViewportSize({ width: 390, height: 844 });
    await O.goto(`${BASE}/beta-operator.html?t=10:00#id=NEW28-S01`);
    await O.waitForFunction(() => typeof CONFIG !== 'undefined' && CONFIG.code === 'NEW28' && !!document.querySelector('#lg-id'), null, { timeout: 8000 });
    assert(await O.inputValue('#lg-id') === 'NEW28-S01' && /#id=NEW28-S01/.test(O.url()), O.url());
    await O.close();
  });
  await ctx2.close();

  /* ================= 3) 운영자 화면 · 날짜에 따른 보기 규칙 (가짜 서버) ================= */
  console.log('[3] 운영자 화면: 오늘은 기록 · 지난 날과 내일은 보기만');
  {
    const OUID = '33333333-3333-4333-8333-333333333333';
    const ymd = off => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
    const opRow = { user_id: OUID, event_code: 'OPDAY', login_id: 'OPDAY-S01', kind: 'operator', name: '이현장', role: '접수', phone: null, must_change: false, disabled: false, last_login: null, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z' };
    const mk = (no, day) => ({ no, name: '날짜' + no, field: '행정', phone: '', room: 'A', day, grp: '-', ino: no, arrive: '', prepMove: '', prepStart: '', roomMove: '', start: '10:00', end: '10:20' });
    const ros = { event_code: 'OPDAY', v: 5, file: 'd', at: '', by: '', labels: {}, rows: [mk('X1', '1일차'), mk('X2', '2일차'), mk('X3', '3일차')], updated_at: '2026-11-01T00:00:00Z' };
    const ev = { start: ymd(0) };
    const ctx3 = await browser.newContext({ deviceScaleFactor: 1 }); await blockExternal(ctx3);
    const otok = () => [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: OUID, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }), 'sig'].join('.');
    const ouser = { id: OUID, aud: 'authenticated', role: 'authenticated', email: 'opday-s01@ops.onsitebeta.app', app_metadata: {}, user_metadata: {} };
    await ctx3.route(SB + '/**', async route => {
      const req = route.request(); const u = new URL(req.url()); const p = u.pathname;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
      const json = (body, status = 200) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, cors), body: JSON.stringify(body) });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors, body: '' });
      if (p === '/auth/v1/token') return json({ access_token: otok(), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r2', user: ouser });
      if (p === '/rest/v1/members') return req.method() === 'GET' ? json(req.headers().accept?.includes('vnd.pgrst.object') ? opRow : [opRow]) : json([]);
      if (p === '/rest/v1/events') return json(u.searchParams.get('code') ? { reset_at: '2026-11-01T00:00:00Z' } : [{ code: 'OPDAY', title: '날짜 규칙 공고', org: '기관', event_date: ev.start, event_end: null, place: null, opts: {} }]);
      if (p === '/rest/v1/rpc/sync_pull') return json({ now: new Date().toISOString(), event: { reset_at: '2026-11-01T00:00:00Z', title: '날짜 규칙 공고', org: '기관', event_date: ev.start, event_end: null, place: null, opts: {} }, roster: { v: 5, updated_at: ros.updated_at }, apps: [], conduct: [], extra: [], members: [opRow], secrets: [], log: [] });
      if (p === '/rest/v1/roster') return json(ros);
      if (p === '/rest/v1/rpc/app_patch' || p === '/rest/v1/rpc/assign_device') return json(null);
      return json([]);
    });
    const O = watch(await ctx3.newPage(), 'sb-operator-days'); await O.setViewportSize({ width: 390, height: 844 });
    const openAt = async start => { ev.start = start; await O.goto(`${BASE}/beta-operator.html?ev=OPDAY`); await O.waitForFunction(() => typeof STORE !== 'undefined' && (document.querySelector('#lg-id') || document.querySelector('#tabbar .tab')), null, { timeout: 10000 });
      if (await O.locator('#lg-id').count()) { await O.fill('#lg-id', 'OPDAY-S01'); await O.fill('#lg-pw', 'pw-not-checked-1'); await O.click('[data-act="login"]'); }
      await O.waitForFunction(st => typeof CONFIG !== 'undefined' && CONFIG.date === st && STORE.loaded && J.all.length === 3, start, { timeout: 15000 }); };

    await step('오늘이 1일차: 오늘·내일·모레 탭 · 오늘만 기록, 내일은 미리 보기만', async () => {
      await openAt(ymd(0));
      const st = await O.evaluate(() => ({ day: J.day, tabs: [...document.querySelectorAll('[data-act="day"]')].map(b => b.innerText.trim()), nos: R().map(r => r.no).join(), locked: dayLocked(), ok: setApp('X1', { status: '접수' }, 't', '') }));
      assert(st.day === '1일차' && st.tabs.length === 3 && /오늘/.test(st.tabs[0]) && /미리 보기/.test(st.tabs[1]) && st.nos === 'X1' && !st.locked && st.ok === true, JSON.stringify(st));
      await O.click('[data-act="day"][data-d="2일차"]');
      const nx = await O.evaluate(() => ({ day: J.day, nos: R().map(r => r.no).join(), locked: dayLocked(), ok: setApp('X2', { status: '접수' }, 't', ''), st: A('X2').status, text: document.querySelector('#main').innerText.includes('미리 보기') }));
      assert(nx.day === '2일차' && nx.nos === 'X2' && nx.locked && nx.ok === false && nx.st === '' && nx.text, '내일은 보기 전용: ' + JSON.stringify(nx));
    });
    await step('오늘이 2일차: 지난 1일차도 볼 수 있지만 보기 전용', async () => {
      await openAt(ymd(-1));
      const st = await O.evaluate(() => { const o = { day: J.day, tabs: [...document.querySelectorAll('[data-act="day"]')].map(b => b.innerText.trim()), nos: R().map(r => r.no).join(), locked: dayLocked() }; setDay('1일차'); o.back = J.day; o.kind = dayLockKind(); o.n = R().length; o.wrote = setApp(R()[0].no, { status: '접수' }, 't', ''); o.st = A(R()[0].no).status; setDay('2일차'); return o; });
      assert(st.day === '2일차' && st.tabs.length === 3 && /^1일차.*지난 날/.test(st.tabs[0]) && st.nos === 'X2' && !st.locked && st.back === '1일차' && st.kind === 'past' && st.n > 0 && st.wrote === false && st.st !== '접수', JSON.stringify(st));
    });
    await step('면접이 모두 끝난 뒤: 운영자 화면에 명단이 보기 전용으로 남아요', async () => {
      await openAt(ymd(-5));
      const st = await O.evaluate(() => ({ ended: !!J.ended, n: R().length, kind: dayLockKind(), wrote: setApp(R()[0].no, { status: '접수' }, 't', ''), text: document.querySelector('#main').innerText }));
      assert(!st.ended && st.n > 0 && st.kind === 'past' && st.wrote === false && st.text.includes('지난 날') && !st.text.includes('면접이 끝났어요'), JSON.stringify(st).slice(0, 300));
    });
    await ctx3.close();
  }

  await step('콘솔·페이지 오류 없음', async () => { assert(!errors.length, errors.join('\n')); });
} catch (e) { /* step 이 이미 출력 */ }
finally {
  if (errors.length) console.log('  page/console errors:\n    ' + errors.join('\n    '));
  console.log(`\nEVENTS E2E: ${passed} 통과 · ${failed} 실패 · 스크린숏 ${SHOTS_DIR}`);
  await browser.close(); await srv.close();
  process.exit(failed ? 1 : 0);
}
