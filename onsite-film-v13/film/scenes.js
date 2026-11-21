/* =====================================================================
   ONSITE Brand Film v13 — 장면 연출
   한 명의 지원자(오우진 · A-041)가 면접 당일을 지나는 동안
   네 역할의 화면이 어떻게 이어지는지 보여준다.
   ===================================================================== */
'use strict';
const DURATION = 53.0;
const A = {};

/* ---------------- 장면 타임코드 ---------------- */
const T1 = 0, T2 = 5.0, T3 = 11.0, T4 = 19.5, T5 = 28.0, T6 = 38.5, T7 = 48.0;

/* ---------------- 카피 (장면당 하나의 메시지) ---------------- */
const COPY = {
  s1: { main: ['면접 당일,', '변수는 늘 한꺼번에 찾아옵니다'] },
  s2: { main: ['면접 현장의 모든 흐름을, 하나로'], sub: ['지원자 안내부터 현장 접수·운영, 평가와 결과 발표까지 연결하는 면접 통합 운영 플랫폼'] },
  s3: { eyebrow: '면접 안내 · 출석 QR', main: ['언제, 어디로 오면 되는지', '묻기 전에 먼저 안내합니다'], sub: ['도착 시간·장소 확인과 참석 응답,', '면접 당일에는 출석 QR까지'] },
  s4: { eyebrow: 'QR 체크인 · 접수 관리', main: ['스캔 한 번으로, 접수까지'], sub: ['신분증 확인 후 QR을 스캔하면 접수 상태와 전자기기 보관번호가 바로 기록'] },
  s5: { eyebrow: '현장 운영 관제', main: ['누가 도착했고, 어디서 늦어지는지'], sub: ['운영관리자의 현장 기록이 모여, 접수 현황과 면접실별 지연·이슈를 실시간으로'] },
  s6: { eyebrow: '블라인드 평가', main: ['개인정보는 가리고,', '역량은 선명하게'], sub: ['블라인드 지원서와 AI 질문 초안,', '항목별 기준으로 진행하는 면접 평가'] },
  s7: { main: ['현장의 혼선을, 운영의 질서로'] },
};

/* ---------------- S1 메시지 (앱 데이터의 실제 상황에서 발췌·축약) ---------------- */
const MSGS = [
  ['인', '인솔', '13:04', '2면접실 질의가 길어져 5분 지연됩니다', 1080, 118, 0.30],
  ['접', '접수처', '13:04', 'A-044 지원자, 아직 연락이 닿지 않아요', 1244, 288, 0.54],
  ['안', '안내 데스크', '13:05', '대기실 위치를 묻는 전화가 또 왔어요', 138, 150, 0.78],
  ['인', '인솔', '13:05', '경영 4조 미도착자, 연락 돌리고 있어요', 586, 292, 0.98],
  ['본', '본부', '13:05', '지금 접수 몇 명까지 됐나요?', 1170, 690, 1.18],
  ['상', '상주 · 1면접실', '13:06', '평가위원 노트북 충전이 필요해요', 214, 760, 1.36],
  ['접', '접수처', '13:06', '다음 조 입실 시간, 바뀐 건가요?', 1290, 876, 1.54],
  ['접', '접수처', '13:07', '전산 2조 한 분, 안내 문자를 못 받으셨대요', 640, 914, 1.72],
];

/* ---------------- S2 역할 맵 ---------------- */
const NODES = [
  { n: '01', r: '지원자', d: '모바일', t: ['면접 안내 · 참석 응답', '출석 QR · 결과 확인'] },
  { n: '02', r: '운영관리자', d: '모바일', t: ['QR 체크인 · 접수 관리', '지연 입력 · 현장 이슈'] },
  { n: '03', r: '마스터 관리자', d: 'PC', t: ['명단 · 시간표 · 마스킹', '현장 관제 · 결과 발표'] },
  { n: '04', r: '평가위원', d: 'PC', t: ['면접관 교육 · 블라인드 평가', '평가 확정 전자서명'] },
];
const NX = [336, 752, 1168, 1584], LINE_Y = 704, THUMB_B = 662;

/* ---------------- 빌드 ---------------- */
async function build() {
  M = await (await fetch('assets/manifest.json')).json();

  A.bgDark = el('div', 'bg-dark');
  A.bgLight = el('div', 'bg-light');
  A.marks = el('div', 'marks', A.bgLight);
  [[57, 57], [1849, 57], [57, 1009], [1849, 1009]].forEach(([x, y]) => { const i = el('i', null, A.marks); i.style.left = x + 'px'; i.style.top = y + 'px'; });

  /* S1 */
  A.s1 = el('div', 'abs'); A.s1.style.width = W + 'px'; A.s1.style.height = H + 'px';
  A.msgs = MSGS.map(m => el('div', 'msg', A.s1, `<span class="av">${m[0]}</span><div><div class="mh"><span>${m[1]}</span><span>${m[2]}</span></div><div class="mt">${m[3]}</div></div>`));
  A.c1 = makeCopy(A.s1, { x: L, y: 452, ...COPY.s1, cls: 'dark display' });

  /* 메인 레이어 */
  A.main = el('div', 'layer');
  /* S2 role map */
  A.s2 = el('div', 'layer', A.main);
  A.c2 = makeCopy(A.main, { x: L, y: 176, ...COPY.s2 });
  A.s2svg = svgEl('svg', { class: 'over', viewBox: '0 0 1920 1080' }, A.s2);
  A.s2base = svgEl('line', { x1: L, y1: LINE_Y, x2: R, y2: LINE_Y, stroke: '#C5CFDF', 'stroke-width': 1.5 }, A.s2svg);
  A.s2prog = svgEl('line', { x1: L, y1: LINE_Y, x2: L, y2: LINE_Y, stroke: '#2466E0', 'stroke-width': 2 }, A.s2svg);
  A.s2arrow = svgEl('path', { d: `M${R - 9} ${LINE_Y - 6} L${R} ${LINE_Y} L${R - 9} ${LINE_Y + 6}`, fill: 'none', stroke: '#C5CFDF', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, A.s2svg);
  A.s2dots = NX.map(x => svgEl('circle', { cx: x, cy: LINE_Y, r: 7, fill: '#fff', stroke: '#2466E0', 'stroke-width': 2 }, A.s2svg));
  A.s2pulse = svgEl('circle', { cx: L, cy: LINE_Y, r: 6, fill: '#2466E0' }, A.s2svg);
  A.s2pulseRing = svgEl('circle', { cx: L, cy: LINE_Y, r: 12, fill: 'none', stroke: '#2466E0', 'stroke-width': 1.5 }, A.s2svg);
  A.s2lbs = NODES.map((nd, i) => { const d = el('div', 'node-lb', A.s2, `<div class="n">${nd.n}</div><div class="r">${nd.r}<small>${nd.d}</small></div><div class="t">${nd.t.join('<br>')}</div>`); d.style.left = (NX[i] - 180) + 'px'; d.style.top = (LINE_Y + 26) + 'px'; return d; });
  A.miniO = makePhone(A.s2, ['op_board'], '13:48');
  A.miniM = makeWin(A.s2, ['ma_mon'], 1440, 2360);
  A.miniE = makeWin(A.s2, ['ev_0'], 1440, 1300);

  /* S3–S6 copy */
  A.c3 = makeCopy(A.main, { x: L, y: 396, ...COPY.s3 });
  A.c4 = makeCopy(A.main, { x: 0, y: 108, w: W, ...COPY.s4, cls: 'center' });
  A.c5 = makeCopy(A.main, { x: L, y: 168, ...COPY.s5 });
  A.c6 = makeCopy(A.main, { x: L, y: 168, ...COPY.s6 });

  /* S5 단계 리스트 / S6 기능 리스트 */
  const mkSteps = (items, x, y) => {
    const root = el('div', 'steps', A.main); root.style.left = x + 'px'; root.style.top = y + 'px';
    const its = items.map((s, i) => el('div', 'it', root, `<span class="bar"></span><span class="n">0${i + 1}</span><span>${s}</span>`));
    return { root, its };
  };
  A.st5 = mkSteps(['접수 현황', '면접실 진행 · 지연', '현장 이슈 · 행동 강령'], 1440, 172);
  A.st6 = mkSteps(['개인 식별 정보 자동 가림', 'AI 질문 초안 · 평가위원 재량 활용', '항목별 5단계 평가 · 합계 자동 계산', '제출 후 전자서명으로 확정'], L + 18, 560);

  /* PC windows */
  A.w5 = makeWin(A.main, ['ma_mon'], 1440, 2360);
  const mr = k => rect('ma_mon', k);
  const kp = [mr('kpi0'), mr('kpi3')];
  A.h5kpi = addHL(A.w5, [kp[0][0], kp[0][1], kp[1][0] + kp[1][2] - kp[0][0], kp[0][3]], 8);
  const seg = mr('seg'), dt = mr('delayTxt');
  A.h5delay = addHL(A.w5, [seg[0], seg[1], dt[0] + dt[2] - seg[0], seg[3]], 7);
  A.h5sess = addHL(A.w5, (() => { const r = mr('sess2'); return [r[0] + 2, r[1] + 4, r[2] - 6, 52]; })(), 4, false);
  A.h5row = addHL(A.w5, (() => { const r = mr('row'); return [r[0], r[1], 1120, r[3]]; })(), 3);
  A.h5iss = addHL(A.w5, mr('iss0'), 4);
  A.h5cd = addHL(A.w5, mr('lateCd'), 3, false);

  A.w6 = makeWin(A.main, ['ev_0', 'ev_1', 'ev_2', 'ev_3', 'ev_modal'], 1440, 1300);
  const er = k => rect('ev_0', k);
  const ph = er('photo'), dh = er('dh');
  A.h6doc = addHL(A.w6, [ph[0], ph[1], dh[0] + dh[2] - ph[0], ph[3]], 10);
  A.h6mk = rect('ev_0', 'mks*').map(r => addHL(A.w6, r, 3, false));
  A.h6ai = addHL(A.w6, er('qmeta'), 5, false);
  A.h6q = addHL(A.w6, er('q2'), 2);
  A.h6total = addHL(A.w6, rect('ev_3', 'total'), 6);
  A.h6modal = addHL(A.w6, rect('ev_modal', 'receipt'), 8, false);

  /* Phones */
  A.phO = makePhone(A.main, ['op_board', 'op_ck0', 'op_ck1n', 'op_ck2', 'op_board_after'], '13:48');
  A.phA = makePhone(A.main, ['app_home', 'app_qr_30', 'app_qr_29', 'app_qr_28', 'app_qr_27', 'app_qr_26', 'app_qr_25', 'app_qr_24', 'app_qr_23', 'app_qr_done'], '13:47');
  /* 운영 앱 스캔 라인 — 원본 CSS(.vf .line) 값 그대로 재생 */
  const box = rect('op_ck1n', 'box');
  A.scan = el('div', 'abs', A.phO.fx);
  Object.assign(A.scan.style, { left: (box[0] + 12) + 'px', width: (box[2] - 24) + 'px', height: '2px', background: '#8DB4FF', boxShadow: '0 0 12px #8DB4FF' });
  A.flash = el('div', 'ph-flash', A.phO.fx);
  const vf = rect('op_ck1n', 'vf');
  Object.assign(A.flash.style, { left: vf[0] + 'px', top: vf[1] + 'px', width: vf[2] + 'px', height: vf[3] + 'px', borderRadius: '16px' });
  /* 폰 내부 하이라이트 링 */
  const ring = (ph, r, pad = 4) => { const d = el('div', 'hl', ph.fx); Object.assign(d.style, { left: (r[0] - pad) + 'px', top: (r[1] - pad) + 'px', width: (r[2] + pad * 2) + 'px', height: (r[3] + pad * 2) + 'px', borderRadius: '14px', borderWidth: '2.5px' }); return d; };
  A.rNext = ring(A.phO, rect('op_board', 'next0'), 2);
  A.rHero = ring(A.phO, (() => { const r = rect('op_board_after', 'big'); return [r[0], r[1], 230, r[3]]; })(), 6);
  A.rNextSt = ring(A.phO, rect('op_board_after', 'next0st'), 3);
  A.rHomeBig = ring(A.phA, (() => { const r = rect('app_home', 'big'); return [r[0], r[1], 250, r[3]]; })(), 8);

  /* Overlay (보조 그래픽 선) */
  A.over = svgEl('svg', { class: 'over', viewBox: '0 0 1920 1080' }, stage);
  OVER.svg = A.over;
  A.beam = svgEl('path', { fill: 'none', stroke: '#2466E0', 'stroke-width': 1.6, 'stroke-dasharray': '2 9', 'stroke-linecap': 'round' }, A.over);
  A.beamDot = svgEl('circle', { r: 6, fill: '#2466E0' }, A.over);
  A.beamRing = svgEl('circle', { r: 12, fill: 'none', stroke: '#2466E0', 'stroke-width': 1.5 }, A.over);
  A.qrCorners = [0, 1, 2, 3].map(() => svgEl('path', { fill: 'none', stroke: '#2466E0', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, A.over));

  /* Chips */
  A.chips = el('div', 'layer');
  A.k3a = makeChip(A.chips, '오늘 <b>14:00</b>까지 도착 안내');
  A.k3b = makeChip(A.chips, '<b>30초</b>마다 갱신되는 출석 QR');
  A.k3c = makeChip(A.chips, '도착 14:00 · 본관 3층 대기실');
  A.k4a = makeChip(A.chips, '접수 처리 · 보관번호 <b>41</b>');
  A.k4b = makeChip(A.chips, '지원자 화면에도 <b>접수 완료</b>');
  A.k4c = makeChip(A.chips, '운영보드 접수율 <b>84% → 86%</b>');
  A.k5 = makeChip(A.chips, '전산06 오우진 · <b>접수</b> · 보관번호 41', 'navy');

  /* HUD */
  A.hud = el('div', 'hud');
  const hs = el('div', 'hud-steps', A.hud);
  A.hudS = []; A.hudL = [];
  ['지원자', '운영관리자', '마스터 관리자', '평가위원'].forEach((s, i) => {
    if (i) A.hudL.push(el('b', null, el('div', 'ln', hs)));
    A.hudS.push(el('div', 's', hs, `<i></i><span>${s}</span>`));
  });
  el('div', 'hud-time-l', A.hud, '면접 당일');
  const ht = el('div', 'hud-time', A.hud);
  A.hudT = ['13:47', '13:48', '14:10', '14:12'].map(s => el('span', null, ht, s));

  /* 로고 (S2 락업 → HUD) */
  A.logoSvg = svgEl('svg', { class: 'over', viewBox: '0 0 1920 1080' }, stage);
  A.logo = makeLogo(A.logoSvg, '#0F1E45');

  /* Pointer */
  A.ptr = el('div', 'layer');
  A.tap = makeTap(A.ptr);
  A.cursor = el('div', 'cursor', A.ptr, CURSOR_SVG);
  A.click = el('div', 'ripple', A.ptr);

  /* S7 */
  A.bgDark2 = el('div', 'bg-dark');
  A.s7 = el('div', 'abs'); A.s7.style.width = W + 'px'; A.s7.style.height = H + 'px';
  A.s7svg = svgEl('svg', { class: 'over', viewBox: '0 0 1920 1080' }, A.s7);
  A.loop = svgEl('circle', { cx: 960, cy: 520, r: 250, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round' }, A.s7svg);
  A.loopDot = svgEl('circle', { r: 6, fill: '#8DB4FF' }, A.s7svg);
  A.m7 = [
    makePhone(A.s7, ['app_result'], '18:05'),
    makePhone(A.s7, ['op_board_after'], '13:48'),
    makeWin(A.s7, ['ma_mon'], 1440, 2360),
    makeWin(A.s7, ['ev_3'], 1440, 1300),
  ];
  A.l7 = ['지원자', '운영관리자', '마스터 관리자', '평가위원'].map((s, i) => {
    const d = el('div', 'node-lb dark', A.s7, `<div class="n">0${i + 1}</div><div class="r" style="font-size:24px">${s}</div>`);
    d.style.width = '240px'; return d;
  });
  A.logo7 = makeLogo(A.s7svg, '#FFFFFF');
  A.c7 = makeCopy(A.s7, { x: 0, y: 360, w: W, ...COPY.s7, cls: 'center dark' });
  A.c7.root.querySelector('.mc').style.fontSize = '54px';
  A.desc7 = el('div', 'abs', A.s7, '면접 현장 통합 운영 플랫폼');
  Object.assign(A.desc7.style, { width: W + 'px', textAlign: 'center', top: '676px', fontSize: '21px', fontWeight: 600, color: 'rgba(255,255,255,.6)', letterSpacing: '-.01em' });
  A.desc2 = el('div', 'abs', A.main, '면접 현장 통합 운영 플랫폼');
  Object.assign(A.desc2.style, { width: W + 'px', textAlign: 'center', top: '612px', fontSize: '24px', fontWeight: 600, color: '#55617A', letterSpacing: '-.015em' });

  await document.fonts.ready;
  await Promise.all(IMGS.map(i => i.decode().catch(() => { })));
  A.msgW = A.msgs.map(e => [e.offsetWidth, e.offsetHeight]);
  /* HUD: 단계 표시 오른쪽 끝을 시각 라벨 왼쪽 40px에 맞춤 */
  const lbl = A.hud.querySelector('.hud-time-l');
  const lblLeft = 1920 - 212 - lbl.offsetWidth;
  A.hud.querySelector('.hud-steps').style.right = (1920 - lblLeft + 44) + 'px';
  [A.k3a, A.k3b, A.k3c, A.k4a, A.k4b, A.k4c, A.k5].forEach(c => { c.w = c.c.offsetWidth; });
}

/* =====================================================================
   SEEK
   ===================================================================== */
function seek(t) {
  bg(t); s1(t); s2(t); phones(t); s5(t); s6(t); hud(t); s7(t);
}

/* ---------- 배경: 네이비 → 라이트(원형 리빌) → 네이비 ---------- */
function bg(t) {
  const r = K(t, [[4.95, 0], [5.85, 1500, EZ.io]]);
  A.bgLight.style.clipPath = `circle(${r.toFixed(1)}px at 960px 520px)`;
  show(A.bgLight, t >= 4.95 ? 1 : 0);
  const r2 = K(t, [[47.9, 0], [48.75, 1500, EZ.io]]);
  A.bgDark2.style.clipPath = `circle(${r2.toFixed(1)}px at 1256px 600px)`;
  show(A.bgDark2, t >= 47.9 ? 1 : 0);
}

/* ---------- S1 문제 제기 ---------- */
function s1(t) {
  const on = t < 5.1; disp(A.s1, on); if (!on) return;
  MSGS.forEach((m, i) => {
    const e = A.msgs[i], t0 = m[6];
    const a = P(t, t0, t0 + 0.55);
    const dimP = P(t, 2.15, 2.9, EZ.io);
    const c = P(t, 4.22 + i * 0.03, 4.82 + i * 0.03, EZ.in);       // 한 점으로 수렴
    const w = A.msgW[i][0], h = A.msgW[i][1];
    const x0 = m[4], y0 = m[5] + (1 - a) * 20 - (t - t0) * 2.2;
    const x = mix(x0, 960 - w / 2, c), y = mix(y0, 520 - h / 2, c);
    tf(e, x, y, (0.96 + a * 0.04) * (1 - c * 0.9), a * (1 - dimP * 0.62) * (1 - c));
  });
  animCopy(A.c1, t, 2.15, 4.05);
}

/* ---------- S2 ONSITE 소개 + 역할 맵 ---------- */
function s2(t) {
  /* 로고: 점 → 앱 아이콘 → 락업 → HUD */
  const kI = 132 / 92, cxI = 960, cyI = 520;
  const iconX = cxI - 46 * kI, iconY = cyI - 50 * kI;
  const kL = 1.1, lockW = 479.4 * kL, lockX = 960 - lockW / 2, lockY = 520 - 50 * kL;
  const kH = 0.28, hudX = L, hudY = 40;
  let x, y, k;
  const pL = P(t, 5.95, 6.6, EZ.io), pH = P(t, 6.75, 7.55, EZ.io);
  x = mix(mix(iconX, lockX, pL), hudX, pH); y = mix(mix(iconY, lockY, pL), hudY, pH); k = mix(mix(kI, kL, pL), kH, pH);
  const sq = K(t, [[4.68, 0], [4.98, 0.06, EZ.out], [5.62, 1, EZ.out]]);
  const lo = t < 4.68 ? 0 : t < T7 - 0.6 ? 1 : 1 - P(t, T7 - 0.6, T7 - 0.2, EZ.in);
  setLogo(A.logo, { x, y, k, o: lo, sq, rx: K(t, [[5.0, 256], [5.6, 139, EZ.out]]), circ: P(t, 5.3, 5.9, EZ.io), path: P(t, 5.75, 6.15, EZ.out), word: P(t, 6.0, 6.7, EZ.out) });
  show(A.desc2, IO(t, 6.2, 6.7, 6.75, 7.0));
  A.desc2.style.transform = `translateY(${((1 - P(t, 6.2, 6.8)) * 10).toFixed(1)}px)`;

  const on = t > 6.8 && t < 10.8; disp(A.s2, on);
  animCopy(A.c2, t, 7.05, 10.15);
  if (!on) { return; }
  const out = P(t, 10.1, 10.7, EZ.in);
  /* 흐름선 */
  const lp = P(t, 7.25, 8.35, EZ.io);
  A.s2base.setAttribute('x2', (L + (R - L) * lp).toFixed(1));
  A.s2base.setAttribute('opacity', 1 - out);
  A.s2arrow.setAttribute('opacity', P(t, 8.2, 8.5) * (1 - out));
  const pp = K(t, [[8.55, 0], [10.05, 1, EZ.io]]);
  const px = L + (R - L) * pp;
  A.s2prog.setAttribute('x2', px.toFixed(1)); A.s2prog.setAttribute('opacity', (t > 8.55 ? 1 : 0) * (1 - out));
  const pulseO = IO(t, 8.45, 8.65, 9.95, 10.15);
  A.s2pulse.setAttribute('cx', px); A.s2pulseRing.setAttribute('cx', px);
  A.s2pulse.setAttribute('opacity', pulseO); A.s2pulseRing.setAttribute('opacity', pulseO * 0.35);
  A.s2pulseRing.setAttribute('r', 12 + Math.sin(t * 9) * 2);
  NX.forEach((nx, i) => {
    const d = A.s2dots[i];
    const a = P(t, 7.45 + i * 0.16, 7.85 + i * 0.16);
    const passed = px >= nx - 2 && t > 8.55;
    d.setAttribute('r', (7 * a).toFixed(2));
    d.setAttribute('fill', passed ? '#2466E0' : '#fff');
    d.setAttribute('opacity', 1 - out);
  });
  /* 썸네일 + 라벨 */
  const nodeP = i => P(t, 7.55 + i * 0.13, 8.35 + i * 0.13);
  const bump = i => { const tx = 8.55 + ((NX[i] - L) / (R - L)) * 1.5; return Math.sin(clamp((t - tx + 0.05) / 0.5) * Math.PI) * 0.035; };
  NODES.forEach((nd, i) => {
    const a = P(t, 7.75 + i * 0.13, 8.55 + i * 0.13);
    tf(A.s2lbs[i], 0, (1 - a) * 14 + out * 30, 1, a * (1 - out));
  });
  // 01 지원자 — phA (phones()에서 배치), 02~04
  const sO = 0.33, hO = 872 * sO;
  const p1 = nodeP(1);
  placePhone(A.miniO, NX[1], THUMB_B - hO / 2 + (1 - p1) * 30 + out * 40, sO * (1 + bump(1)), p1 * (1 - out));
  const ww = 380, wh = 237.5;
  [[A.miniM, 2, 450], [A.miniE, 3, 450]].forEach(([wn, i, cy]) => {
    const p = nodeP(i), b = 1 + bump(i);
    const w = ww * b, h = wh * b;
    placeWin(wn, NX[i] - w / 2, THUMB_B - h + (1 - p) * 30 + out * 40, w, h, 720, cy * 1.0, 1, p * (1 - out), 10);
  });
}

/* ---------- S3 + S4 휴대폰 장면 ---------- */
function phones(t) {
  const pA = A.phA, pO = A.phO;
  const rr = (s, k) => rect(s, k);

  /* --- 지원자 폰 위치 --- */
  const sO = 0.33, hO = 872 * sO;
  const n1 = [NX[0], THUMB_B - hO / 2];
  const nodeIn = P(t, 7.55, 8.35);
  const bumpA = Math.sin(clamp((t - 8.55 + 0.05) / 0.5) * Math.PI) * 0.035;
  // S3 기본 배치
  const S3 = [1180, 560, 1.0];
  // S3 줌: 출석 QR 행
  const qrRow = ctr(rr('app_home', 'qrRow'));
  const S3z = [1180, 556, 1.03];
  const qb = ctr(rr('app_qr_30', 'qrbox'));
  const S3q = [1180, 572, 1.085];
  const S4 = [690, 724, 0.9];
  let st = K(t, [
    [8.0, [n1[0], n1[1] + 30, sO]], [8.6, [n1[0], n1[1], sO], EZ.out],
    [10.25, [n1[0], n1[1], sO]], [11.35, S3, EZ.io],
    [13.75, S3], [14.6, S3z, EZ.io],
    [15.05, S3z], [15.95, S3q, EZ.io],
    [18.95, S3q], [20.05, S4, EZ.io],
    [27.1, S4], [27.75, [S4[0], S4[1] - 150, S4[2]], EZ.in],
  ]);
  if (t < 10.25) st = [st[0], st[1], st[2] * (1 + bumpA)];
  const oA = t < 7.55 ? 0 : t < 10.2 ? nodeIn : t < 27.15 ? 1 : 1 - P(t, 27.15, 27.65, EZ.in);
  placePhone(pA, st[0], st[1], st[2], oA);
  pA.timeEl.textContent = t < 19.6 ? '13:47' : '13:48';

  applyTrack(pA.imgs, t, [
    [0, 'app_home'], [14.85, 'app_qr_30', { type: 'push', d: 0.55 }],
    [15.95, 'app_qr_29', { d: 0 }], [16.95, 'app_qr_28', { d: 0 }], [17.95, 'app_qr_27', { d: 0 }], [18.95, 'app_qr_26', { d: 0 }],
    [19.95, 'app_qr_25', { d: 0 }], [20.95, 'app_qr_24', { d: 0 }], [21.95, 'app_qr_23', { d: 0 }],
    [23.12, 'app_qr_done', { d: 0.28 }],
  ], pA.dim);

  /* 지원자 홈 하이라이트 링 */
  setRing(A.rHomeBig, IO(t, 12.3, 12.75, 13.6, 13.95));
  /* 탭: 출석 QR 행 */
  const tapQ = phonePt(pA, 300, qrRow[1]);

  /* --- 운영관리자 폰 --- */
  const O4 = [1230, 724, 0.9];
  const ost = K(t, [[19.55, [2330, 724, 0.9]], [20.6, O4, EZ.out], [27.1, O4], [27.75, [O4[0], O4[1] - 150, O4[2]], EZ.in]]);
  const oO = t < 19.5 ? 0 : t < 27.15 ? 1 : 1 - P(t, 27.15, 27.65, EZ.in);
  placePhone(pO, ost[0], ost[1], ost[2], oO);
  applyTrack(pO.imgs, t, [
    [0, 'op_board'], [20.95, 'op_ck0', { d: 0.2 }], [21.45, 'op_ck1n', { d: 0.16 }],
    [23.0, 'op_ck2', { d: 0.26 }], [25.2, 'op_board_after', { d: 0.22 }],
  ]);
  // 스캔 라인: 1.8s ease-in-out alternate (원본 @keyframes scan)
  const box = rr('op_ck1n', 'box');
  const sc = t - 21.45, cyc = sc % 3.6, half = cyc < 1.8 ? cyc / 1.8 : 2 - cyc / 1.8;
  const ease = x => -(Math.cos(Math.PI * x) - 1) / 2;
  A.scan.style.top = (box[1] + 12 + (156 - 12) * ease(half)).toFixed(2) + 'px';
  show(A.scan, t > 21.5 && t < 23.0 ? 1 : 0);
  show(A.flash, t > 22.98 ? (1 - P(t, 22.98, 23.4, EZ.out)) * 0.85 : 0);
  setRing(A.rNext, IO(t, 20.15, 20.5, 20.75, 20.95));
  setRing(A.rHero, IO(t, 25.45, 25.85, 26.9, 27.25));
  setRing(A.rNextSt, IO(t, 25.7, 26.1, 26.9, 27.25));

  /* 탭 표시 */
  const tabCk = ctr(rr('op_board', 'tabCk')), idb = ctr(rr('op_ck0', 'idbox')), tabB = ctr(rr('op_ck2', 'tabBoard'));
  let tp = null, tt = 0;
  if (t > 14.2 && t < 15.4) { tp = tapQ; tt = 14.72; }
  else if (t > 20.5 && t < 21.3) { tp = phonePt(pO, ...tabCk); tt = 20.92; }
  else if (t > 21.05 && t < 21.95) { tp = phonePt(pO, ...idb); tt = 21.42; }
  else if (t > 24.8 && t < 25.7) { tp = phonePt(pO, ...tabB); tt = 25.17; }
  if (tp) placeTap(A.tap, t, tt, tp[0], tp[1]); else { show(A.tap.t, 0); show(A.tap.r, 0); }

  /* QR ↔ 뷰파인더: 스캔 빔 */
  const qa = phonePt(pA, qb[0], qb[1]);
  const vb = ctr(box), vo = phonePt(pO, vb[0], vb[1]);
  const bo = IO(t, 21.55, 21.85, 22.95, 23.3);
  const midX = (qa[0] + vo[0]) / 2;
  const d = `M${qa[0] + 70} ${qa[1]} C${midX} ${qa[1]} ${midX} ${vo[1]} ${vo[0] - 70} ${vo[1]}`;
  A.beam.setAttribute('d', d); A.beam.setAttribute('opacity', bo * 0.75);
  const bp = ((t - 21.7) / 0.62) % 1;
  if (bo > 0 && t > 21.7 && t < 23.0) {
    const len = A.beam.getTotalLength(), pt = A.beam.getPointAtLength(len * EZ.io(bp));
    A.beamDot.setAttribute('cx', pt.x); A.beamDot.setAttribute('cy', pt.y);
    A.beamRing.setAttribute('cx', pt.x); A.beamRing.setAttribute('cy', pt.y);
    A.beamDot.setAttribute('opacity', bo); A.beamRing.setAttribute('opacity', bo * 0.35);
  } else { A.beamDot.setAttribute('opacity', 0); A.beamRing.setAttribute('opacity', 0); }
  // 지원자 QR 주위 코너 브래킷 (뷰파인더와 같은 언어)
  const qbr = rr('app_qr_30', 'qrbox');
  const co = IO(t, 21.5, 21.8, 23.0, 23.3);
  const [x0, y0] = phonePt(pA, qbr[0] - 6, qbr[1] - 6), [x1, y1] = phonePt(pA, qbr[0] + qbr[2] + 6, qbr[1] + qbr[3] + 6);
  const cl = 22;
  [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, y, sx, sy], i) => {
    A.qrCorners[i].setAttribute('d', `M${x} ${y + sy * cl} L${x} ${y} L${x + sx * cl} ${y}`);
    A.qrCorners[i].setAttribute('opacity', co);
  });

  /* 칩 */
  const big = rr('app_home', 'big');
  const tb = phonePt(pA, big[0] + 250, big[1] + big[3] * 0.72);
  placeChip(A.k3a, IO(t, 12.45, 12.95, 13.55, 13.9), tb[0], tb[1], 1500, tb[1]);
  const tm = rr('app_qr_30', 'qrbox');
  const t3b = phonePt(pA, tm[0] + tm[2] + 4, tm[1] + tm[3] / 2);
  placeChip(A.k3b, IO(t, 16.25, 16.75, 18.6, 18.95), t3b[0], t3b[1], 1500, t3b[1] - 40);
  const rows = rr('app_qr_30', 'rows*');
  const t3c = phonePt(pA, 330, rows[2][1] + rows[2][3] / 2);
  placeChip(A.k3c, IO(t, 16.7, 17.2, 18.6, 18.95), t3c[0], t3c[1], 1500, Math.min(t3c[1], 990));
  const ino = rr('op_ck2', 'ino'), dv = rr('op_ck2', 'device');
  const t4a = phonePt(pO, 330, dv[1] + dv[3] / 2);
  placeChip(A.k4a, IO(t, 23.35, 23.85, 24.75, 25.05), t4a[0], t4a[1], 1470, t4a[1]);
  const dn = rr('app_qr_done', 'done');
  const t4b = phonePt(pA, dn[0] - 70, dn[1] + dn[3] / 2);
  placeChip(A.k4b, IO(t, 23.55, 24.05, 24.75, 25.05), t4b[0], t4b[1], 452, t4b[1], 'l');
  const bg2 = rr('op_board_after', 'big');
  const t4c = phonePt(pO, bg2[0] + 236, bg2[1] + bg2[3] / 2);
  placeChip(A.k4c, IO(t, 25.6, 26.1, 26.95, 27.3), t4c[0], t4c[1], 1470, t4c[1]);

  /* 카피 */
  animCopy(A.c3, t, 11.35, 18.85);
  animCopy(A.c4, t, 19.85, 26.95);
}
function setRing(r, o) { show(r, o); r.style.transform = `scale(${(1 + (1 - o) * 0.04).toFixed(4)})`; }

/* ---------- S5 마스터 관리자: 현장 운영 관제 ---------- */
function s5(t) {
  const w = A.w5;
  const on = t > 27.5 && t < T6 + 0.7;
  if (!on) { show(w.root, 0); animCopy(A.c5, t, 28.3, 37.7); disp(A.st5.root, false); show(A.k5.c, 0); A.k5.line.setAttribute('opacity', 0); A.k5.dot.setAttribute('opacity', 0); return; }
  /* 창 레이아웃: S5 파노라마 → S6 세로 창으로 모프 */
  const R5 = [L, 380, 1664, 780], R6 = [720, 150, 1072, 980];
  const rise = P(t, 27.55, 28.7, EZ.out);
  const mp = P(t, 37.75, 38.85, EZ.io);
  const rr = mix(R5, R6, mp);
  const y = rr[1] + (1 - rise) * 760;
  const ma = k => rect('ma_mon', k);
  const cam = K(t, [
    [29.45, [720, 336, 1]],
    [30.6, [812, 196, 1.28]],
    [31.35, [812, 196, 1.28]],
    [32.25, [640, 354, 1.62]],
    [32.8, [640, 354, 1.62]],
    [34.0, [742, 1636, 1.22]],
    [35.15, [742, 1636, 1.22]],
    [36.2, [842, 2090, 1.18]],
    [36.95, [842, 2090, 1.18]],
    [37.7, [720, 336, 1]],
  ]);
  const zFix = mix(1, (R5[2] / R6[2]), mp); // 모프 동안 같은 스케일 유지
  placeWin(w, rr[0], y, rr[2], rr[3], cam[0], cam[1], cam[2] * zFix, t < 38.05 ? 1 : 0);
  w.cam.style.opacity = (1 - P(t, 37.55, 37.95, EZ.lin)).toFixed(4);
  /* 하이라이트 */
  setHL(A.h5kpi, IO(t, 30.45, 30.85, 31.3, 31.6), IO(t, 30.45, 30.85, 31.3, 31.6), w.s);
  setHL(A.h5delay, IO(t, 32.1, 32.5, 32.85, 33.2), IO(t, 32.1, 32.5, 32.85, 33.2), w.s);
  setHL(A.h5sess, IO(t, 33.85, 34.2, 35.05, 35.3), 0, w.s);
  setHL(A.h5row, IO(t, 34.15, 34.5, 35.05, 35.3), IO(t, 34.15, 34.5, 35.05, 35.3), w.s);
  setHL(A.h5iss, IO(t, 36.1, 36.45, 36.85, 37.15), IO(t, 36.1, 36.45, 36.85, 37.15), w.s);
  setHL(A.h5cd, IO(t, 36.3, 36.65, 36.85, 37.15), 0, w.s);
  /* 오우진 행 칩 */
  const row = ma('row');
  const [rx, ry] = winPt(w, 948, row[1] + row[3] / 2);
  placeChip(A.k5, IO(t, 34.35, 34.85, 35.0, 35.3), rx, ry, rx + 90, ry - 92);
  /* 카피 + 단계 */
  animCopy(A.c5, t, 28.3, 37.7);
  const so = IO(t, 28.9, 29.5, 37.6, 37.95);
  disp(A.st5.root, so > 0); A.st5.root.style.opacity = so;
  const act = t < 30.4 ? -1 : t < 31.9 ? 0 : t < 35.7 ? 1 : t < 37.1 ? 2 : 3;
  A.st5.its.forEach((it, i) => {
    it.classList.toggle('on', i === act || act === 3);
    const b = it.querySelector('.bar');
    show(b, i === act ? 1 : 0);
    const a = P(t, 29.0 + i * 0.1, 29.6 + i * 0.1);
    it.style.transform = `translateX(${((1 - a) * 12).toFixed(1)}px)`; it.style.opacity = a;
  });
}

/* ---------- S6 평가위원: 블라인드 평가 ---------- */
function s6(t) {
  const w = A.w6;
  const on = t > 37.9 && t < T7 + 0.2;
  if (!on) { show(w.root, 0); animCopy(A.c6, t, 38.75, 47.35); disp(A.st6.root, false); show(A.cursor, 0); show(A.click, 0); return; }
  const R5 = [L, 380, 1664, 780], R6 = [720, 150, 1072, 980];
  const mp = P(t, 37.75, 38.85, EZ.io);
  const rr = mix(R5, R6, mp);
  const er = (s, k) => rect(s, k);
  const cam = K(t, [
    [38.85, [720, 600, 1]],
    [39.55, [720, 600, 1]],
    [40.45, [762, 520, 2.25]],
    [41.6, [762, 520, 2.25]],
    [42.45, [770, 950, 1.95]],
    [43.35, [770, 950, 1.95]],
    [44.2, [1222, 862, 1.68]],
    [46.15, [1222, 862, 1.68]],
    [46.95, [720, 446, 1.5]],
  ]);
  /* S7로: 창이 작은 카드로 수축 */
  const ex = P(t, 47.35, 48.15, EZ.io);
  const fr = mix(rr, [1256 - 110, 600 - 70, 220, 140], ex);
  const zCam = mix(cam[2], 1, ex);
  placeWin(w, fr[0], fr[1], fr[2], fr[3], mix(cam[0], 720, ex), mix(cam[1], 600, ex), zCam, t >= 38.05 ? 1 - P(t, 48.05, 48.3, EZ.lin) : 0, mix(18, 12, ex));
  w.cam.style.opacity = P(t, 38.35, 38.8, EZ.lin).toFixed(4);
  applyTrack(w.imgs, t, [[0, 'ev_0'], [42.95, 'ev_1', { d: 0.16 }], [44.5, 'ev_2', { d: 0.14 }], [45.1, 'ev_3', { d: 0.14 }], [46.1, 'ev_modal', { d: 0.24 }]]);
  /* 하이라이트 */
  setHL(A.h6doc, IO(t, 40.4, 40.8, 41.45, 41.75), IO(t, 40.4, 40.8, 41.45, 41.75), w.s);
  A.h6mk.forEach((h, i) => setHL(h, IO(t, 40.75 + i * 0.12, 41.05 + i * 0.12, 41.45, 41.75), 0, w.s));
  setHL(A.h6ai, IO(t, 42.35, 42.7, 43.3, 43.6), 0, w.s);
  setHL(A.h6q, IO(t, 42.75, 43.0, 43.3, 43.6), IO(t, 42.75, 43.0, 43.3, 43.6) * 0.0, w.s);
  setHL(A.h6total, IO(t, 45.2, 45.5, 45.9, 46.15), 0, w.s);
  setHL(A.h6modal, IO(t, 46.85, 47.15, 47.4, 47.7), 0, w.s);
  /* 커서: 실제 클릭 지점 */
  const q2 = er('ev_0', 'q2'), b34 = er('ev_1', 'b34'), b44 = er('ev_2', 'b44'), sb = er('ev_3', 'submit');
  const pts = {
    q: [q2[0] + 12, q2[1] + q2[3] / 2], c3: ctr(b34), c4: ctr(b44), sub: ctr(sb),
  };
  const cp = K(t, [
    [42.2, [pts.q[0] + 120, pts.q[1] + 90]], [42.85, pts.q, EZ.io],
    [43.45, pts.q], [44.4, pts.c3, EZ.io],
    [44.55, pts.c3], [45.0, pts.c4, EZ.io],
    [45.45, pts.c4], [46.0, pts.sub, EZ.io],
    [46.4, pts.sub],
  ]);
  const [cx, cy] = winPt(w, cp[0], cp[1]);
  const co = IO(t, 42.2, 42.5, 46.35, 46.65);
  tf(A.cursor, cx - 6, cy - 3, 1, co);
  const clicks = [42.92, 44.47, 45.07, 46.07];
  let ck = null; for (const c of clicks) if (t >= c && t < c + 0.45) ck = c;
  if (ck != null) { const b = P(t, ck, ck + 0.45, EZ.out); tf(A.click, cx, cy, 0.4 + b * 0.8, (1 - b) * 0.9); } else show(A.click, 0);
  /* 카피 + 기능 리스트 */
  animCopy(A.c6, t, 38.75, 47.35);
  const so = IO(t, 39.2, 39.8, 47.3, 47.65);
  disp(A.st6.root, so > 0); A.st6.root.style.opacity = so;
  const act = t < 40.3 ? -1 : t < 41.7 ? 0 : t < 43.5 ? 1 : t < 46.0 ? 2 : 3;
  A.st6.its.forEach((it, i) => {
    it.classList.toggle('on', i === act);
    show(it.querySelector('.bar'), i === act ? 1 : 0);
    const a = P(t, 39.3 + i * 0.1, 39.9 + i * 0.1);
    it.style.transform = `translateX(${((1 - a) * 12).toFixed(1)}px)`; it.style.opacity = a;
  });
}

/* ---------- HUD: 역할 단계 + 현장 시각 ---------- */
function hud(t) {
  const o = IO(t, 10.75, 11.35, 47.3, 47.7);
  show(A.hud, o);
  if (o <= 0) return;
  const idx = t < T4 + 0.1 ? 0 : t < T5 + 0.2 ? 1 : t < T6 + 0.3 ? 2 : 3;
  const sw = [T4 + 0.1, T5 + 0.2, T6 + 0.3];
  A.hudS.forEach((s, i) => { s.classList.toggle('on', i === idx); s.classList.toggle('done', i < idx); });
  A.hudL.forEach((b, i) => { b.style.transform = `scaleX(${P(t, sw[i] - 0.1, sw[i] + 0.5, EZ.io).toFixed(4)})`; });
  /* 시각 롤 */
  A.hudT.forEach((s, i) => {
    const tin = i === 0 ? -1 : sw[i - 1], tout = i === 3 ? 1e9 : sw[i];
    const a = P(t, tin, tin + 0.5, EZ.out), b = P(t, tout, tout + 0.5, EZ.out);
    const yy = (1 - a) * 26 - b * 26;
    s.style.transform = `translateY(${yy.toFixed(2)}px)`; show(s, t >= tin && t < tout + 0.5 ? 1 : 0);
  });
}

/* ---------- S7 엔딩: 네 역할의 순환 → 심볼 → 락업 ---------- */
function s7(t) {
  const on = t > 47.9; disp(A.s7, on); if (!on) return;
  const C = [960, 520], RL = 236;
  const ang = [-90, 0, 90, 180];
  const nodeOut = P(t, 49.6, 50.05, EZ.in);
  /* 노드 썸네일 */
  ang.forEach((a, i) => {
    const rad = a * Math.PI / 180, nx = C[0] + Math.cos(rad) * RL, ny = C[1] + Math.sin(rad) * RL;
    const p = P(t, 48.35 + i * 0.1, 48.95 + i * 0.1);
    const pull = 1 - nodeOut * 0.25;
    const x = C[0] + (nx - C[0]) * pull, y = C[1] + (ny - C[1]) * pull;
    const o = p * (1 - nodeOut);
    const m = A.m7[i];
    if (i < 2) placePhone(m, x, y, 0.19 * (0.9 + p * 0.1), o);
    else { const ww = 196 * (0.9 + p * 0.1), hh = 122 * (0.9 + p * 0.1); placeWin(m, x - ww / 2, y - hh / 2, ww, hh, 720, i === 2 ? 450 : 560, 1, o, 8); }
    const lb = A.l7[i];
    const off = [[110, -36], [130, -36], [110, -36], [-350, -36]][i];
    lb.style.textAlign = i === 3 ? 'right' : 'left';
    tf(lb, x + off[0], y + off[1], 1, P(t, 48.55 + i * 0.1, 49.1 + i * 0.1) * (1 - nodeOut));
  });
  /* 순환선 → 심볼의 원 */
  const draw = P(t, 48.6, 49.5, EZ.io);
  const kI = 220 / 92, iconCx = 960, iconCy = 470;
  const icX = iconCx - 46 * kI, icY = iconCy - 50 * kI;
  const kL = 0.78, lockW = 479.4 * kL, lkX = 960 - lockW / 2, lkY = 590 - 50 * kL;
  const pLock = P(t, 50.85, 51.65, EZ.io);
  const gx = mix(icX, lkX, pLock), gy = mix(icY, lkY, pLock), gk = mix(kI, kL, pLock);
  const symC = [gx + LOGO_C.cx * gk, gy + LOGO_C.cy * gk], symR = LOGO_C.r * gk, symW = LOGO_C.sw * gk;
  const morph = P(t, 49.65, 50.3, EZ.io);
  const cx = mix(C[0], symC[0], morph), cy = mix(C[1], symC[1], morph), r = mix(RL, symR, morph), sw = mix(2, symW, morph);
  const circ = 2 * Math.PI * r;
  A.loop.setAttribute('cx', cx.toFixed(2)); A.loop.setAttribute('cy', cy.toFixed(2)); A.loop.setAttribute('r', r.toFixed(3));
  A.loop.setAttribute('stroke-width', sw.toFixed(3));
  A.loop.setAttribute('stroke-dasharray', `${(circ * draw).toFixed(2)} ${(circ + 10).toFixed(2)}`);
  A.loop.setAttribute('transform', `rotate(${mix(-90, -45, morph).toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)})`);
  A.loop.setAttribute('stroke', morph > 0 ? '#FFFFFF' : 'rgba(255,255,255,.55)');
  const loopVis = t > 48.6 && t < 50.35;
  A.loop.setAttribute('opacity', loopVis ? 1 : 0);
  const da = (-90 + 360 * draw) * Math.PI / 180;
  A.loopDot.setAttribute('cx', C[0] + Math.cos(da) * RL); A.loopDot.setAttribute('cy', C[1] + Math.sin(da) * RL);
  A.loopDot.setAttribute('opacity', IO(t, 48.6, 48.75, 49.4, 49.6));
  /* 심볼 → 앱 아이콘 → 락업 */
  setLogo(A.logo7, {
    x: gx, y: gy, k: gk, o: t > 50.3 ? 1 : 0,
    sq: K(t, [[50.5, 0.62], [51.0, 1, EZ.out]]), rx: 139, rectO: P(t, 50.5, 50.9, EZ.out),
    circ: 1, path: P(t, 50.3, 50.72, EZ.out), word: P(t, 51.15, 51.95, EZ.out),
  });
  animCopy(A.c7, t, 51.1, null, -6);
  show(A.desc7, P(t, 51.7, 52.3));
  A.desc7.style.transform = `translateY(${((1 - P(t, 51.7, 52.4)) * 10).toFixed(1)}px)`;
}

/* ---------- 진입점 ---------- */
window.DURATION = DURATION;
window.seek = seek;
window.ready = build().then(() => { seek(+(new URLSearchParams(location.search).get('t') || 0)); return true; });
