/// <reference types="vite/client" />

// 빌드 시점에 번들에 들어가는 공개 설정값. 어느 것도 필수가 아니다 (frontend/.env.example 참고)
interface ImportMetaEnv {
  readonly VITE_KAKAO_MAP_KEY?: string;
  readonly VITE_COMPANY_OWNER?: string;
  readonly VITE_COMPANY_ADDRESS?: string;
  readonly VITE_COMPANY_ADDRESS_DETAIL?: string;
  readonly VITE_COMPANY_PHONE?: string;
  readonly VITE_COMPANY_EMAIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
