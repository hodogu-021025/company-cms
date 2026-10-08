// 회사(사이트 운영자) 정보. 오시는 길·푸터·챗봇 등 여러 곳에서 쓰므로 바뀌면 여기만 고친다.
// 저장소에는 데모용 값만 두고, 실제 운영자 정보는 빌드 시점 환경변수 VITE_COMPANY_* 로 넣는다
// (frontend/.env.example, 운영 빌드는 CI 의 Repository variables → Docker build-arg). 공개 저장소를 포크해도
// 개인 연락처가 따라가지 않게 하기 위해서다. 값이 비어 있으면 데모 값이 쓰인다.
const env = import.meta.env;

function pick(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

export const COMPANY = {
  name: "STAR",
  // 운영자(개발자). 푸터 연락처 줄 맨 앞에 표시된다.
  owner: pick(env.VITE_COMPANY_OWNER, "STAR 운영팀"),
  tagline: "데이터 수집부터 분석·리포트·공유까지, AI가 대신하는 구독형 서비스",
  address: pick(env.VITE_COMPANY_ADDRESS, "서울 강남구 테헤란로 123"),
  detail: pick(env.VITE_COMPANY_ADDRESS_DETAIL, "스타타워 9층"),
  phone: pick(env.VITE_COMPANY_PHONE, "02-000-0000"),
  email: pick(env.VITE_COMPANY_EMAIL, "contact@star.example"),
  hours: "평일 09:00 - 18:00 (주말/공휴일 휴무)",
} as const;

export const COMPANY_FULL_ADDRESS = `${COMPANY.address} ${COMPANY.detail}`;
