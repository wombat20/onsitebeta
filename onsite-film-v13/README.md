# ONSITE 브랜드 필름 v13 (v12 전면 리디자인)

**결과물**: [`out/ONSITE_brand_film_v13.mp4`](out/ONSITE_brand_film_v13.mp4) — 1920×1080 · 60fps · 53.0초 · H.264 · 무음

> 한 명의 지원자(오우진 · A-041)가 면접 당일을 지나는 동안,
> 네 역할의 화면이 하나의 흐름으로 어떻게 이어지는지 보여주는 영상입니다.

| 장면 | 시간 | 메인 카피 |
|---|---|---|
| S1 문제 제기 | 0:00 | 면접 당일, 변수는 늘 한꺼번에 찾아옵니다 |
| S2 ONSITE 소개 | 0:05 | 면접 현장의 모든 흐름을, 하나로 |
| S3 지원자 | 0:11 | 언제, 어디로 오면 되는지 / 묻기 전에 먼저 안내합니다 |
| S4 운영관리자 | 0:19.5 | 스캔 한 번으로, 접수까지 |
| S5 마스터 관리자 | 0:28 | 누가 도착했고, 어디서 늦어지는지 |
| S6 평가위원 | 0:38.5 | 개인정보는 가리고, / 역량은 선명하게 |
| S7 엔딩 | 0:48 | 현장의 혼선을, 운영의 질서로 — ONSITE |

## 문서

| 단계 | 문서 |
|---|---|
| 1단계 화면 선정 | [docs/01_화면선정.md](docs/01_화면선정.md) |
| 2단계 카피라이팅 (대안 비교) | [docs/02_카피라이팅.md](docs/02_카피라이팅.md) |
| 3단계 디자인 시스템 · 장면 설계 | [docs/03_디자인시스템_장면설계.md](docs/03_디자인시스템_장면설계.md) |
| 3단계 디자인 프레임 | [frames/](frames/) — 장면별 정지 프레임 15장 + [storyboard.png](frames/storyboard.png) |
| 5단계 최종 검수 | [docs/04_최종검수.md](docs/04_최종검수.md) |

## 폴더 구성

```
onsite-film-v13/
├─ out/      최종 영상
├─ frames/   디자인 프레임 · 스토리보드
├─ docs/     기획 문서
├─ film/     영상 컴포지션 (HTML/CSS/JS, 시간 t의 순수 함수로 모든 프레임을 계산)
│  ├─ film.css     디자인 시스템 토큰
│  ├─ engine.js    이징 · 키프레임 · 디바이스/창/카피/칩/로고 컴포넌트
│  ├─ scenes.js    장면 연출 (카피·타임코드·카메라·상태 전환)
│  ├─ assets/      실제 앱에서 캡처한 UI 소재 + manifest.json(요소 좌표)
│  └─ fonts/       Wanted Sans Variable (OFL)
└─ tools/    캡처 · 정지 프레임 · 렌더 스크립트
```

## 다시 렌더하기

Node 18+, Playwright(Chromium), ffmpeg가 필요합니다.

```bash
node tools/render.mjs out/ONSITE_brand_film_v13.mp4 60 4
```

인자: 출력 파일 · fps · 병렬 워커 수 · (선택) 시작 초 · 끝 초. 특정 시각의 정지 프레임은 다음처럼 뽑습니다.

```bash
node tools/stills.mjs frames/check "13.2,34.6,52.8"
```

브라우저에서 `film/index.html?t=34.6`을 열면 해당 시각의 화면을 볼 수 있습니다(정적 서버 필요).

## 카피 · 타이밍 수정

- 카피는 `film/scenes.js` 맨 위 `COPY` 객체에 모여 있습니다.
- 장면 시작 시각은 `T1`–`T7`, 각 동작의 시각은 장면 함수(`s1`…`s7`, `phones`) 안의 숫자입니다.
- 색·서체·간격은 `film/film.css` 상단 토큰을 고칩니다.

## UI 소재 다시 캡처하기

`onsite-main`의 HTML(applicant/operator/master/evaluator)과 `fonts/wanted-sans/`를 한 폴더에 두고 정적 서버(포트 8800)로 띄운 뒤 실행합니다.

```bash
node tools/serve.mjs /path/to/onsite-main 8800
```

```bash
node tools/capture.mjs film/assets
```

스크립트는 앱 내부 함수와 실제 버튼으로 상태에 진입하고, 시연용 컨트롤·화면 보호 요소만 숨깁니다. 모바일은 상태바를 뺀 390×794 @3x, PC는 @2.5x로 저장하고 요소 좌표를 `manifest.json`에 기록합니다. 원본 UI가 바뀌면 다시 캡처한 뒤 `scenes.js`의 시각만 확인하면 됩니다(좌표는 manifest를 따라감).

## 인수인계 메모

- 이번 작업은 기존 인수인계 문서와 v12 영상을 열람하지 못한 상태에서 HTML 원본과 리디자인 요청서를 기준으로 새로 설계했습니다. v12에서 유지해야 할 요소가 있다면 `docs/04_최종검수.md`의 '알려진 한계'를 참고해 반영하세요.
- 오디오는 비어 있습니다. BGM을 넣는다면 장면 경계 시각에 맞추면 됩니다.
