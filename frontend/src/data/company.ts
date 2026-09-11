// 회사(사이트 운영자) 정보. 오시는 길·푸터 등 여러 곳에서 쓰므로 바뀌면 여기만 고친다.
export const COMPANY = {
  name: "STAR",
  // 운영자(개발자). 푸터 연락처 줄 맨 앞에 표시된다.
  owner: "홍동국",
  tagline: "데이터 수집부터 분석·리포트·공유까지, AI가 대신하는 구독형 서비스",
  address: "서울 강남구 테헤란로70길 12",
  detail: "9층 쌍용교육센터",
  phone: "010-7527-3383",
  email: "tonytony1424@gmail.com",
  hours: "평일 09:00 - 18:00 (주말/공휴일 휴무)",
} as const;

export const COMPANY_FULL_ADDRESS = `${COMPANY.address} ${COMPANY.detail}`;
