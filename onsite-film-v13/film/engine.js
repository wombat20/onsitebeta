/* =====================================================================
   ONSITE Brand Film — 타임라인 엔진 + 컴포넌트
   모든 요소는 seek(t)에서 시간 t의 순수 함수로 계산된다 (프레임 단위 결정적 렌더링).
   ===================================================================== */
'use strict';
const W = 1920, H = 1080, L = 128, R = 1792;
const stage = document.getElementById('stage');

/* ---------- Motion system: 3개의 이징만 사용 ---------- */
function bez(x1, y1, x2, y2) {
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 10; i++) {
      const cx = 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3 - x;
      const d = 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
      if (Math.abs(cx) < 1e-7) break;
      t = Math.min(1, Math.max(0, t - cx / (d || 1e-6)));
    }
    return 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
  };
}
const EZ = {
  out: bez(0.16, 1, 0.3, 1),     // 등장: 빠르게 도착해 부드럽게 정지
  io: bez(0.65, 0, 0.35, 1),     // 카메라·이동: 대칭 가감속
  in: bez(0.5, 0, 0.9, 0.4),     // 퇴장: 서서히 출발
  lin: x => x,
};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const P = (t, t0, t1, e = EZ.out) => e(clamp((t - t0) / (t1 - t0)));
const mix = (a, b, p) => Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * p) : a + (b - a) * p;
/* K(t, [[t0,v0],[t1,v1,ease],...]) — 구간 끝 키의 이징으로 보간 */
function K(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) { const [t0, v0] = keys[i - 1]; return mix(v0, v1, (e || EZ.io)(clamp((t - t0) / (t1 - t0 || 1e-6)))); }
  }
  return keys[keys.length - 1][1];
}
/* 등장~퇴장 불투명도 */
const IO = (t, a, b, c, d, ei = EZ.out, eo = EZ.in) => t < a || t > d ? 0 : t < b ? ei(clamp((t - a) / (b - a))) : t <= c ? 1 : 1 - eo(clamp((t - c) / (d - c)));

/* ---------- DOM helpers ---------- */
function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  (parent || stage).appendChild(e);
  return e;
}
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function show(e, o) {
  const v = o > 0.002;
  e.style.opacity = v ? o.toFixed(4) : 0;
  e.style.display = v ? '' : 'none';
}
/* 컨테이너 표시 여부 */
const disp = (e, on) => { e.style.display = on ? '' : 'none'; };
function tf(e, x = 0, y = 0, s = 1, o = null, r = 0) {
  e.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(5)})${r ? ` rotate(${r}deg)` : ''}`;
  if (o != null) show(e, o);
}

/* ---------- Assets ---------- */
let M = {};               // manifest: 캡처된 UI의 요소 좌표
const IMGS = [];
function img(parent, name, cls = 'ph-img') {
  const i = el('img', cls, parent);
  i.src = 'assets/' + name + '.png';
  i.decoding = 'sync';
  IMGS.push(i);
  return i;
}
const rect = (shot, key) => M[shot].rects[key];
const ctr = r => [r[0] + r[2] / 2, r[1] + r[3] / 2];

/* ---------- State track: 같은 화면의 실제 상태 전환 ----------
   track: [[t, name, {d:전환시간, type:'fade'|'push'|'cut'}], ...] */
function applyTrack(imgs, t, track, dimEl) {
  let i = 0;
  for (let k = 0; k < track.length; k++) if (t >= track[k][0]) i = k;
  const cur = track[i], prev = i > 0 ? track[i - 1] : null;
  const opt = cur[2] || {}, d = opt.d ?? 0.22;
  const p = prev && d > 0 ? P(t, cur[0], cur[0] + d, opt.type === 'push' ? EZ.io : EZ.out) : 1;
  for (const [n, im] of Object.entries(imgs)) {
    let o = 0, x = 0, z = 0;
    if (n === cur[1]) { o = opt.type === 'push' ? 1 : p; x = opt.type === 'push' ? 390 * (1 - p) : 0; z = 2; }
    else if (prev && n === prev[1] && p < 1) { o = 1; x = opt.type === 'push' ? -117 * p : 0; z = 1; }
    im.style.zIndex = z;
    im.style.transform = x ? `translateX(${x.toFixed(2)}px)` : '';
    show(im, o);
  }
  if (dimEl) show(dimEl, prev && opt.type === 'push' && p < 1 ? 0.18 * p : 0);
}

/* ---------- Phone mockup ---------- */
const SYS = `<svg width="19" height="12" viewBox="0 0 19 12"><rect x="0" y="8" width="3.2" height="4" rx="1" fill="#0F1E45"/><rect x="5" y="5.5" width="3.2" height="6.5" rx="1" fill="#0F1E45"/><rect x="10" y="3" width="3.2" height="9" rx="1" fill="#0F1E45"/><rect x="15" y="0" width="3.2" height="12" rx="1" fill="#0F1E45"/></svg>
<svg width="17" height="12" viewBox="0 0 17 12"><path d="M8.5 2.3c2.4 0 4.6.9 6.2 2.5l1.3-1.3C14 1.4 11.4.3 8.5.3S3 1.4 1 3.5l1.3 1.3C3.9 3.2 6.1 2.3 8.5 2.3z" fill="#0F1E45"/><path d="M8.5 5.8c1.4 0 2.7.5 3.7 1.4l1.3-1.3C12.2 4.7 10.4 3.9 8.5 3.9S4.8 4.7 3.5 5.9l1.3 1.3c1-.9 2.3-1.4 3.7-1.4z" fill="#0F1E45"/><circle cx="8.5" cy="10" r="1.8" fill="#0F1E45"/></svg>
<svg width="28" height="13" viewBox="0 0 28 13"><rect x=".7" y=".7" width="23.6" height="11.6" rx="3.6" fill="none" stroke="#0F1E45" stroke-opacity=".4" stroke-width="1.2"/><rect x="2.5" y="2.5" width="17" height="8" rx="2.2" fill="#0F1E45"/><rect x="25.6" y="4.3" width="1.8" height="4.4" rx=".9" fill="#0F1E45" fill-opacity=".45"/></svg>`;
function makePhone(parent, states, time = '13:47') {
  const root = el('div', 'phone', parent);
  el('div', 'ph-body', root);
  [[-3, 150, 4, 34], [-3, 210, 4, 62], [-3, 286, 4, 62], [417, 240, 4, 96]].forEach(([x, y, w, h]) => {
    const b = el('div', 'ph-btn', root); Object.assign(b.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  });
  const scr = el('div', 'ph-screen', root);
  const app = el('div', 'ph-app', scr);
  const imgs = {};
  for (const s of states) imgs[s] = img(app, s);
  const dim = el('div', 'ph-dim', app); dim.style.zIndex = 1.5;
  const sb = el('div', 'ph-sb', scr, `<span class="ph-time">${time}</span><span class="ph-sys">${SYS}</span>`);
  el('div', 'ph-island', scr);
  el('div', 'ph-home', scr);
  const fx = el('div', 'ph-fx', app); fx.style.zIndex = 5;
  return { root, app, imgs, dim, fx, timeEl: sb.querySelector('.ph-time'), cx: 0, cy: 0, s: 1 };
}
function placePhone(ph, cx, cy, s, o = 1) {
  ph.cx = cx; ph.cy = cy; ph.s = s;
  ph.root.style.transform = `translate(${(cx - 209).toFixed(2)}px,${(cy - 436).toFixed(2)}px) scale(${s.toFixed(5)})`;
  show(ph.root, o);
}
/* 앱 좌표(390×794) → 화면 좌표 */
const phonePt = (ph, ax, ay) => [ph.cx + (14 + ax - 209) * ph.s, ph.cy + (64 + ay - 436) * ph.s];
/* 앱 좌표 (ax,ay)가 화면 (fx,fy)에 오도록 하는 폰 중심 */
const phoneCenterFor = (s, ax, ay, fx, fy) => [fx - (14 + ax - 209) * s, fy - (64 + ay - 436) * s];

/* ---------- PC window ---------- */
function makeWin(parent, states, cssW, cssH) {
  const root = el('div', 'win', parent);
  const cam = el('div', 'win-cam', root);
  cam.style.width = cssW + 'px'; cam.style.height = cssH + 'px';
  const imgs = {};
  for (const s of states) { const i = img(cam, s, 'win-img'); i.style.width = cssW + 'px'; i.style.height = cssH + 'px'; imgs[s] = i; }
  const hlLayer = el('div', 'abs', cam); hlLayer.style.zIndex = 5;
  return { root, cam, imgs, hlLayer, cssW, cssH, x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, s: 1, hls: [] };
}
function placeWin(wn, x, y, w, h, cx, cy, z, o = 1, radius = 18) {
  const s = (w / wn.cssW) * z;
  Object.assign(wn, { x, y, w, h, cx, cy, s });
  wn.root.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
  wn.root.style.width = w.toFixed(2) + 'px'; wn.root.style.height = h.toFixed(2) + 'px';
  wn.root.style.borderRadius = radius + 'px';
  wn.cam.style.transform = `translate(${(w / 2 - cx * s).toFixed(2)}px,${(h / 2 - cy * s).toFixed(2)}px) scale(${s.toFixed(5)})`;
  show(wn.root, o);
  for (const h of wn.hls) { h.style.borderWidth = (2 / s).toFixed(3) + 'px'; h.style.borderRadius = (10 / s).toFixed(3) + 'px'; }
}
const winPt = (wn, ax, ay) => [wn.x + wn.w / 2 + (ax - wn.cx) * wn.s, wn.y + wn.h / 2 + (ay - wn.cy) * wn.s];
function addHL(wn, r, pad = 6, fill = true) {
  const h = el('div', 'hl' + (fill ? ' fill' : ''), wn.hlLayer);
  Object.assign(h.style, { left: (r[0] - pad) + 'px', top: (r[1] - pad) + 'px', width: (r[2] + pad * 2) + 'px', height: (r[3] + pad * 2) + 'px' });
  wn.hls.push(h);
  return h;
}
/* 하이라이트: o=불투명도, dim=바깥 영역 디밍 정도 */
function setHL(h, o, dim = 0, s = 1) {
  show(h, o);
  h.style.boxShadow = dim > 0 ? `0 0 0 3000px rgba(245,247,251,${(dim * 0.62).toFixed(3)})` : 'none';
  h.style.transform = `scale(${(1 + (1 - o) * 0.03).toFixed(4)})`;
}

/* ---------- Copy block ---------- */
function makeCopy(parent, { x, y, w, eyebrow, main, sub, cls = '' }) {
  const root = el('div', 'copy ' + cls, parent);
  root.style.left = x + 'px'; root.style.top = y + 'px'; if (w) root.style.width = w + 'px';
  const eb = eyebrow ? el('div', 'eb', root, `<i></i>${eyebrow}`) : null;
  const mc = el('div', 'mc', root);
  const lines = main.map(s => el('span', null, el('span', 'ln', mc), s));
  const sc = sub ? el('div', 'sc', root) : null;
  const subs = sub ? sub.map(s => el('span', 'ln', sc, s)) : [];
  return { root, eb, lines, subs };
}
/* 카피 등장/퇴장 — 메인은 줄 단위 마스크 리빌, 서브는 페이드업 */
function animCopy(C, t, tin, tout, dy = 0) {
  const outP = tout != null ? P(t, tout, tout + 0.45, EZ.in) : 0;
  const vis = t >= tin - 0.01 && outP < 1;
  C.root.style.display = vis ? '' : 'none';
  if (!vis) return;
  C.root.style.transform = `translateY(${(dy - outP * 14).toFixed(2)}px)`;
  C.root.style.opacity = (1 - outP).toFixed(4);
  if (C.eb) { const p = P(t, tin, tin + 0.7); C.eb.style.opacity = p; C.eb.style.transform = `translateX(${((1 - p) * -14).toFixed(2)}px)`; }
  C.lines.forEach((ln, i) => {
    const p = P(t, tin + 0.08 + i * 0.1, tin + 0.98 + i * 0.1);
    ln.style.transform = `translateY(${((1 - p) * 105).toFixed(2)}%)`;
  });
  C.subs.forEach((ln, i) => {
    const p = P(t, tin + 0.38 + i * 0.08, tin + 1.18 + i * 0.08);
    ln.style.opacity = p.toFixed(4); ln.style.transform = `translateY(${((1 - p) * 12).toFixed(2)}px)`;
  });
}

/* ---------- Annotation chip + leader line ---------- */
const OVER = { svg: null };
function makeChip(parent, html, cls = '') {
  const c = el('div', 'chip ' + cls, parent, `<span class="d"></span><span>${html}</span>`);
  const line = svgEl('line', { stroke: '#2466E0', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, OVER.svg);
  const dot = svgEl('circle', { r: 5, fill: '#fff', stroke: '#2466E0', 'stroke-width': 2.2 }, OVER.svg);
  return { c, line, dot, w: 0 };
}
/* side: 'r' → 칩이 대상의 오른쪽, 'l' → 왼쪽. (tx,ty)=대상 좌표, (cx,cy)=칩 앵커 */
function placeChip(ch, o, tx, ty, cx, cy, side = 'r') {
  if (!ch.w) ch.w = ch.c.offsetWidth || 260;
  const p = o;
  const x = side === 'r' ? cx : cx - ch.w;
  tf(ch.c, x + (side === 'r' ? 1 : -1) * (1 - p) * 12, cy - 23, 1, p);
  const ex = side === 'r' ? cx : cx;
  const lp = clamp(p * 1.4);
  const lx = tx + (ex - tx) * lp, ly = ty + (cy - ty) * lp;
  ch.line.setAttribute('x1', tx); ch.line.setAttribute('y1', ty);
  ch.line.setAttribute('x2', lx.toFixed(2)); ch.line.setAttribute('y2', ly.toFixed(2));
  ch.line.setAttribute('opacity', p > 0.01 ? Math.min(1, p * 1.5) * 0.9 : 0);
  ch.dot.setAttribute('cx', tx); ch.dot.setAttribute('cy', ty);
  ch.dot.setAttribute('r', (5 * clamp(p * 2)).toFixed(2));
  ch.dot.setAttribute('opacity', p > 0.01 ? 1 : 0);
}

/* ---------- Pointer & tap ---------- */
const CURSOR_SVG = `<svg viewBox="0 0 34 34" width="34" height="34"><path d="M6 3.5 L6 27 L12.2 21.4 L16.4 30.6 L20.4 28.8 L16.3 19.8 L24.6 19.6 Z" fill="#fff" stroke="#0F1E45" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
function makeTap(parent) { return { t: el('div', 'tap', parent), r: el('div', 'ripple', parent) }; }
/* 탭 표시: tt=탭 시각 */
function placeTap(tp, t, tt, x, y) {
  const a = P(t, tt - 0.32, tt - 0.05), b = P(t, tt, tt + 0.5, EZ.out);
  const o = t < tt - 0.32 || t > tt + 0.42 ? 0 : t < tt ? a : 1 - P(t, tt + 0.1, tt + 0.42, EZ.in);
  const s = t < tt ? 1.15 - a * 0.15 : 1 - Math.sin(Math.min(1, (t - tt) / 0.16) * Math.PI) * 0.12;
  tf(tp.t, x, y, s, o);
  tf(tp.r, x, y, 0.8 + b * 0.9, t >= tt && t < tt + 0.5 ? (1 - b) * 0.9 : 0);
}

/* ---------- ONSITE 로고 (원본 SVG 지오메트리 그대로) ---------- */
const WORDMARK = [
  [0.00, 'M424 -12C640 -12 797 151 797 350V352C797 551 642 712 426 712C210 712 53 549 53 350V348C53 149 208 -12 424 -12ZM426 130C302 130 214 230 214 350V352C214 472 300 570 424 570C548 570 636 470 636 350V348C636 228 550 130 426 130Z'],
  [79.00, 'M84 70C84 27 117 -6 160 -6C203 -6 236 27 236 70V445L544 41C565 14 587 -4 624 -4H629C672 -4 706 30 706 73V630C706 673 673 706 630 706C587 706 554 673 554 630V269L257 659C236 686 214 704 177 704H161C118 704 84 670 84 627Z'],
  [152.00, 'M333 -10C484 -10 590 68 590 207V209C590 331 510 381 368 419C247 451 217 464 217 511V513C217 548 247 574 307 574C355 574 403 558 454 527C467 520 480 516 493 516C533 516 565 547 565 587C565 618 548 637 531 648C467 688 394 710 309 710C165 710 64 626 64 499V497C64 359 154 318 296 283C413 254 437 233 437 194V192C437 151 400 126 336 126C268 126 210 150 157 189C146 196 133 203 113 203C73 203 41 172 41 132C41 108 53 86 70 74C149 18 241 -10 333 -10Z'],
  [210.00, 'M91 71C91 28 125 -6 168 -6C211 -6 245 28 245 71V629C245 672 211 706 168 706C125 706 91 672 91 629Z'],
  [237.60, 'M247 71C247 28 281 -6 324 -6C367 -6 401 28 401 71V558H549C588 558 620 590 620 629C620 668 588 700 549 700H99C60 700 28 668 28 629C28 590 60 558 99 558H247Z'],
  [296.40, 'M554 0C593 0 623 29 623 68C623 107 593 137 554 137H237V284H504C543 284 573 313 573 352C573 391 543 421 504 421H237V563H549C588 563 618 592 618 631C618 670 588 700 549 700H161C118 700 84 666 84 623V77C84 34 118 0 161 0Z'],
];
let LOGO_N = 0;
/* 프레임 공간 SVG 안에 로고 그룹 생성. 단위 = 원본 viewBox(479.4×100) */
function makeLogo(svg, wordColor) {
  const id = 'lg' + (LOGO_N++);
  const g = svgEl('g', {}, svg);
  const defs = svgEl('defs', {}, svg);
  const cp = svgEl('clipPath', { id: id + 'c' }, defs);
  const cpr = svgEl('rect', { x: -20, y: -90, width: 0, height: 110 }, cp);
  const sqWrap = svgEl('g', { transform: 'translate(0 4) scale(0.17969)' }, g);
  const sqS = svgEl('g', {}, sqWrap);
  const rectE = svgEl('rect', { width: 512, height: 512, rx: 139, fill: '#2466E0' }, sqS);
  const sym = svgEl('g', { transform: 'translate(256 256) scale(1.75) translate(-88.3 -80)' }, sqWrap);
  const circ = svgEl('circle', { cx: 60, cy: 80, r: 40, fill: 'none', stroke: '#fff', 'stroke-width': 34 }, sym);
  const path = svgEl('path', { d: 'M88.3 51.7 L143.9 107.3 Q156.6 120 156.6 102 L156.6 40', fill: 'none', stroke: '#fff', 'stroke-width': 34, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, sym);
  const wm = svgEl('g', { fill: wordColor, transform: 'translate(116 85.30)', 'clip-path': `url(#${id}c)` }, g);
  WORDMARK.forEach(([dx, d]) => svgEl('path', { transform: `translate(${dx} 0) scale(0.1 -0.1)`, d }, wm));
  const cl = 2 * Math.PI * 40, pl = path.getTotalLength();
  circ.setAttribute('stroke-dasharray', cl); path.setAttribute('stroke-dasharray', pl + 2);
  return { g, rectE, sqS, circ, path, wm, cpr, cl, pl };
}
/* x,y = 로고 viewBox 원점의 화면 좌표, k = px/unit */
function setLogo(lg, { x, y, k, o = 1, sq = 1, rx = 139, circ = 1, path = 1, word = 1, rectO = 1, circRot = 0 }) {
  lg.g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(5)})`);
  lg.g.setAttribute('opacity', o.toFixed(4));
  lg.g.style.display = o > 0.002 ? '' : 'none';
  lg.sqS.setAttribute('transform', `translate(256 256) scale(${sq.toFixed(5)}) translate(-256 -256)`);
  lg.rectE.setAttribute('rx', rx.toFixed(2));
  lg.rectE.setAttribute('opacity', rectO.toFixed(4));
  lg.circ.setAttribute('stroke-dashoffset', (lg.cl * (1 - circ)).toFixed(2));
  lg.circ.setAttribute('transform', `rotate(${(-45 + circRot).toFixed(2)} 60 80)`);
  lg.circ.setAttribute('opacity', circ > 0.001 ? 1 : 0);
  lg.path.setAttribute('stroke-dashoffset', ((lg.pl + 2) * (1 - path)).toFixed(2));
  lg.path.setAttribute('opacity', path > 0.001 ? 1 : 0);
  lg.cpr.setAttribute('width', (400 * word).toFixed(2));
}
/* 로고 심볼의 원(circle) 중심/반지름을 화면 좌표로 */
const LOGO_C = { cx: 0.17969 * (256 + 1.75 * (60 - 88.3)), cy: 4 + 0.17969 * 256, r: 0.17969 * 1.75 * 40, sw: 0.17969 * 1.75 * 34, sqc: [46, 50], sq: 92 };
