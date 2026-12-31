# 슬맘생 홈페이지

- 화면: `public/index.html` (관리자 화면은 `/#admin`)
- 서버: `src/worker.js` (카카오 로그인), `src/api.js` (포인트, 뽑기, 교환권)
- 실행 환경: Cloudflare Workers + D1. 배포 명령은 `npx wrangler deploy`, 표는 첫 접속 때 자동으로 만들어진다.
- 시험: `npm test`

## Cloudflare 비밀값 (코드에 적지 않는다)
`KAKAO_REST_KEY`, `KAKAO_SECRET`, `ADMIN_IDS`, 기프티쇼 비즈 승인 후 `GIFTISHOW_CODE` `GIFTISHOW_TOKEN` `GIFTISHOW_USER` (`GIFTISHOW_CALLBACK` 은 선택. 비우면 규격서의 공용 번호 15886474)

## 도메인을 연결할 때
1. Cloudflare 에서 도메인을 이 Worker 에 연결한다.
2. 카카오 앱의 리다이렉트 URI 에 `https://새도메인/auth/kakao` 를 추가한다.
3. 정식으로 열 때 `public/index.html` 의 `noindex` 줄을 지운다.
