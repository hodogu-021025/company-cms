# frontend

STAR 의 React 19 + TypeScript + Vite 프런트엔드입니다. 전체 소개·실행 방법은 [저장소 루트 README](../README.md) 를 봐 주세요.

```bash
npm ci
npm run dev        # http://localhost:5173 — /api 는 localhost:8080 으로 프록시
npm test           # vitest
npm run lint       # oxlint
npm run build      # tsc -b && vite build → dist/
```

- 빌드 시점 환경변수는 `.env.example` 참고 (`.env.local` 로 복사해 사용).
- 폴더: `src/pages`(화면) · `src/components`(공용 컴포넌트) · `src/api`(API 클라이언트·타입) · `src/data`(정적 데이터·요금표) · `src/auth`(인증 컨텍스트·라우트 가드).
