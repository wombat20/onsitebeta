/* 행동 강령 자동 생성 규칙을 '일부러' 바꿨을 때만 쓰는 도구:
   tests/golden/golden.json 의 행동 강령 관련 값(conduct · late600 · soonNow)만 지금 엔진 계산으로 바꿔요.
   그 밖의 값이 하나라도 다르면 아무것도 바꾸지 않고 실패해요 (시간표 계산이 바뀐 건 golden.mjs 로 다시 만들어야 해요).
   실행: node tests/golden-refresh-conduct.mjs */
import fs from 'node:fs';
import { GOLDEN_JSON, REPO, loadPlaywright } from './lib/env.mjs';
import { startServer } from './lib/serve.mjs';
import { computeGolden, blockExternal, diff } from './lib/golden-compute.mjs';
const KEYS = ['conduct', 'late600', 'soonNow'];
const raw = fs.readFileSync(GOLDEN_JSON, 'utf8'); const golden = JSON.parse(raw);
const { chromium } = loadPlaywright(); const srv = await startServer([{ prefix: '/', dir: REPO }]); const browser = await chromium.launch();
try {
  const ctx = await browser.newContext(); await blockExternal(ctx); const page = await ctx.newPage();
  await page.goto(`${srv.url}/beta-master.html?local=1&t=10:00`); await page.evaluate(() => loadXLSX());
  const g = await computeGolden(page, srv.url);
  const rest = a => { const o = Object.assign({}, a); KEYS.forEach(k => delete o[k]); return o; };
  const d = diff(rest(golden), rest(g));
  if (d.length) { console.log('행동 강령 밖의 값이 달라요 → 바꾸지 않았어요\n  ' + d.join('\n  ')); process.exitCode = 1; }
  else { KEYS.forEach(k => { console.log(k, Array.isArray(golden[k]) ? golden[k].length : '', '→', Array.isArray(g[k]) ? g[k].length : ''); golden[k] = g[k]; });
    fs.writeFileSync(GOLDEN_JSON, JSON.stringify(golden, null, raw.startsWith('{\n "') ? 1 : 2) + (raw.endsWith('\n') ? '\n' : '')); }
} finally { await browser.close(); await srv.close(); }
