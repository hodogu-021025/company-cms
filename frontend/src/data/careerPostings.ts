// 채용공고. 직군 페이지(/careers/:group)가 목록을, 공고 페이지(/careers/:group/:id)가 상세를 그린다.
// 아직 관리 화면이 없어 여기서 직접 관리한다. 마감일이 지난 공고는 목록에서 "마감"으로 표시된다.
// STAR 는 데이터 수집부터 분석·리포트·공유까지 AI 가 대신하는 구독형 B2B 서비스다 (data/company.ts, data/plans.ts).
export type EmploymentType = "정규직" | "계약직" | "인턴";

export interface CareerPosting {
  // 주소에 쓰는 이름 (/careers/develop/backend-engineer). 직군 안에서 유일하면 된다
  id: string;
  group: "develop" | "operate" | "business";
  title: string;
  team: string;
  employmentType: EmploymentType;
  // "신입", "경력 3년 이상" 같은 문구
  experience: string;
  location: string;
  // 게시일 YYYY-MM-DD. 목록의 접수 기간(게시일 ~ 마감일)에 쓴다
  postedOn: string;
  // YYYY-MM-DD. null 이면 상시 채용
  deadline: string | null;
  // 목록 카드와 상세 맨 위에 보이는 한 줄 소개
  summary: string;
  responsibilities: string[];
  requirements: string[];
  preferred: string[];
}

export const CAREER_POSTINGS: CareerPosting[] = [
  {
    id: "backend-engineer",
    group: "develop",
    title: "백엔드 개발자 (Spring Boot)",
    team: "플랫폼개발팀",
    employmentType: "정규직",
    experience: "경력 3년 이상",
    location: "서울 강남 (주 2회 재택)",
    postedOn: "2026-09-01",
    deadline: null,
    summary: "고객사 데이터를 받아 분석·리포트로 돌려주는 STAR 의 API 서버를 설계하고 운영합니다.",
    responsibilities: [
      "Spring Boot 기반 데이터 수집·질의 API 와 구독·결제·권한 서비스 설계·개발·운영",
      "MySQL 스키마 설계와 Flyway 마이그레이션, 대량 조회 쿼리 튜닝",
      "SSE 기반 실시간 지표 갱신과 자동 리포트 발송(이메일·슬랙) 파이프라인 개선",
      "테스트 자동화와 CI/CD 파이프라인, 배포 안정성 개선",
    ],
    requirements: [
      "Java/Kotlin 과 Spring 으로 서비스를 운영해 본 경험 3년 이상",
      "관계형 DB 설계와 인덱스·쿼리 튜닝 경험",
      "REST API 설계와 인증·인가(JWT, 권한 모델) 구현 경험",
      "코드 리뷰와 테스트 작성을 당연하게 여기는 분",
    ],
    preferred: [
      "Docker·클라우드(Oracle Cloud, AWS 등) 운영 경험",
      "SaaS 구독·결제 도메인 또는 멀티테넌트 설계 경험",
      "대용량 트래픽, 실시간 알림, 외부 API 연동 경험",
    ],
  },
  {
    id: "frontend-engineer",
    group: "develop",
    title: "프론트엔드 개발자 (React)",
    team: "플랫폼개발팀",
    employmentType: "정규직",
    experience: "경력 2년 이상",
    location: "서울 강남 (주 2회 재택)",
    postedOn: "2026-09-08",
    deadline: "2026-10-31",
    summary: "고객이 데이터에게 질문하고 답을 받는 대시보드와 리포트 화면을 React 와 TypeScript 로 만듭니다.",
    responsibilities: [
      "React 19 + TypeScript + Vite 기반 대시보드·자연어 질의응답·리포트 화면 개발",
      "실시간으로 갱신되는 차트와 이상치 알림 UI, 다크 모드·반응형 공통 컴포넌트 설계",
      "Vitest·Testing Library 로 화면 테스트 작성",
      "디자이너·백엔드와 협업해 기능을 끝까지 배포",
    ],
    requirements: [
      "React 로 서비스를 만들어 본 경험 2년 이상",
      "TypeScript 와 최신 브라우저 API 에 익숙한 분",
      "상태 관리·데이터 패칭·렌더링 성능을 다뤄 본 경험",
    ],
    preferred: [
      "차트·데이터 시각화 라이브러리 사용 경험",
      "실시간 UI(SSE, WebSocket) 구현 경험",
      "디자인 시스템 구축 또는 웹 접근성 개선 경험",
    ],
  },
  {
    id: "data-engineer-intern",
    group: "develop",
    title: "데이터 엔지니어 인턴",
    team: "데이터팀",
    employmentType: "인턴",
    experience: "신입 (6개월, 정규직 전환 검토)",
    location: "서울 강남",
    postedOn: "2026-09-15",
    deadline: "2026-10-15",
    summary: "고객사의 DB·스프레드시트·SaaS 데이터를 STAR 로 안전하게 가져오는 파이프라인을 배우고 만듭니다.",
    responsibilities: [
      "데이터 소스 연결(DB·스프레드시트·SaaS API) 커넥터 개발 보조",
      "수집 파이프라인 모니터링과 데이터 품질 점검, 이상치 감지 규칙 검증",
      "SQL 로 지표를 뽑아 대시보드와 자동 리포트에 반영, 문서화",
    ],
    requirements: [
      "SQL 기본 문법을 알고 Python 으로 간단한 스크립트를 짤 수 있는 분",
      "데이터로 문제를 설명하는 것을 좋아하는 분",
      "6개월 이상 주 5일 근무 가능",
    ],
    preferred: ["통계·데이터 분석 관련 전공 또는 프로젝트 경험", "Git 사용 경험", "REST API 를 다뤄 본 경험"],
  },
  {
    id: "service-operations-manager",
    group: "operate",
    title: "서비스 운영 매니저",
    team: "운영팀",
    employmentType: "정규직",
    experience: "경력 2년 이상",
    location: "서울 강남",
    postedOn: "2026-09-03",
    deadline: null,
    summary: "1,200여 고객사가 매일 쓰는 STAR 가 멈추지 않도록 운영 지표를 관리하고, 문제가 생기면 먼저 해결합니다.",
    responsibilities: [
      "가동률·응답 속도·리포트 발송 성공률 등 운영 지표 관리와 SLA(99.9%) 준수",
      "장애·지연 대응 절차 운영과 고객사 공지, 사후 리포트 작성",
      "신규 고객사 온보딩(데이터 연결·권한 설정)과 플랜 변경·환불 처리",
      "개발팀에 운영 요구사항 전달과 배포 검수",
    ],
    requirements: [
      "SaaS 또는 IT 서비스 운영 경력 2년 이상",
      "여러 부서와 조율하며 일정을 지켜 본 경험",
      "스프레드시트·문서 도구로 현황을 정리하는 데 능숙한 분",
    ],
    preferred: ["구독형 서비스 운영 경험", "간단한 SQL 로 데이터를 확인할 수 있는 분", "장애 대응 절차를 만들어 본 경험"],
  },
  {
    id: "customer-support",
    group: "operate",
    title: "고객지원 담당자",
    team: "고객지원팀",
    employmentType: "정규직",
    experience: "신입·경력",
    location: "서울 강남",
    postedOn: "2026-09-10",
    deadline: "2026-11-15",
    summary: "STAR 를 도입한 고객사의 문의에 가장 먼저 답하고, 반복되는 문의를 줄이는 방법을 찾습니다.",
    responsibilities: [
      "문의 게시판·이메일·전화로 오는 데이터 연결·리포트·요금제 문의 응대",
      "FAQ 와 STAR ChatBot 답변 규칙 관리",
      "문의 유형 통계를 정리해 운영·개발팀에 공유, 제품 개선 제안",
    ],
    requirements: [
      "정확하고 친절한 글쓰기·말하기",
      "문의를 끝까지 책임지고 처리하는 태도",
      "주 5일 (09:00~18:00) 근무 가능",
    ],
    preferred: ["고객지원·CS 경험 1년 이상", "SaaS 제품 사용 또는 지원 경험", "대시보드·리포트 도구에 익숙한 분"],
  },
  {
    id: "b2b-sales-manager",
    group: "business",
    title: "B2B 영업 매니저 (SaaS)",
    team: "사업개발팀",
    employmentType: "정규직",
    experience: "경력 3년 이상",
    location: "서울 강남 (외근 있음)",
    postedOn: "2026-09-05",
    deadline: null,
    summary: "데이터 분석에 시간을 쓰는 기업을 찾아 STAR 를 제안하고, 도입부터 확장(PRO·SUPER 플랜)까지 이끕니다.",
    responsibilities: [
      "기업 고객 발굴과 데모·제안서 작성, 도입 효과(업무 시간 절감) 산정",
      "PRO·SUPER 플랜 견적·계약 협의와 갱신·확장 관리",
      "운영팀과 협업해 온보딩과 도입 후 만족도 관리",
      "분기 매출 목표 수립과 파이프라인 관리",
    ],
    requirements: [
      "B2B SaaS 또는 IT 솔루션 영업 경력 3년 이상",
      "제안서·발표 자료를 스스로 만들 수 있는 분",
      "고객 요구를 정리해 내부에 전달하는 커뮤니케이션 능력",
    ],
    preferred: ["데이터·분석 도구 시장 이해", "CRM 도구 사용 경험", "구독형 서비스의 갱신·확장 영업 경험"],
  },
  {
    id: "partnership-marketing",
    group: "business",
    title: "제휴·마케팅 담당자",
    team: "사업개발팀",
    employmentType: "정규직",
    experience: "경력 2년 이상",
    location: "서울 강남",
    postedOn: "2026-09-12",
    deadline: "2026-10-20",
    summary: "데이터 도구·클라우드 파트너와 제휴를 맺고, 데이터 업무에 지친 팀에게 STAR 가 닿는 캠페인을 만듭니다.",
    responsibilities: [
      "클라우드·데이터 도구·SaaS 마켓플레이스 파트너 제휴 발굴과 협약 관리",
      "온라인 캠페인·웨비나 기획·집행·성과 분석",
      "랜딩 페이지·도입 사례·콘텐츠 제작 협업",
    ],
    requirements: [
      "마케팅 또는 제휴 업무 경력 2년 이상",
      "캠페인 성과를 숫자로 관리해 본 경험",
      "간결한 카피와 문서를 쓸 수 있는 분",
    ],
    preferred: ["B2B SaaS 마케팅 경험", "디자인 도구(Figma 등) 기본 활용", "웨비나·이벤트 운영 경험"],
  },
];

export function careerPostingsByGroup(group: string): CareerPosting[] {
  return CAREER_POSTINGS.filter((posting) => posting.group === group);
}

export function careerPostingById(group: string | undefined, id: string | undefined): CareerPosting | null {
  return CAREER_POSTINGS.find((posting) => posting.group === group && posting.id === id) ?? null;
}

// 마감일이 오늘보다 앞이면 마감. 상시 채용(null)은 마감되지 않는다
export function isPostingClosed(posting: CareerPosting, today: Date = new Date()): boolean {
  if (posting.deadline === null) return false;
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  return posting.deadline < `${y}-${m}-${d}`;
}

// 목록 한 줄에 쓰는 짧은 표기들 (Tech ┃ AI/ML ┃ 경력 ┃ 정규 ┃ 2026.09.03 ~ 2026.09.27 꼴)
export function experienceLevel(posting: CareerPosting): string {
  const text = posting.experience;
  if (text.includes("신입") && text.includes("경력")) return "신입·경력";
  if (text.startsWith("신입")) return "신입";
  return "경력";
}

export function employmentShort(posting: CareerPosting): string {
  return posting.employmentType === "정규직" ? "정규" : posting.employmentType === "계약직" ? "계약" : "인턴";
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${y}.${m}.${d}`;
}

// 접수 기간. 상시 채용은 끝을 "상시"로 적는다
export function formatPeriod(posting: CareerPosting): string {
  return `${formatDate(posting.postedOn)} ~ ${posting.deadline === null ? "상시" : formatDate(posting.deadline)}`;
}

export function formatDeadline(posting: CareerPosting): string {
  if (posting.deadline === null) return "상시 채용";
  const [y, m, d] = posting.deadline.split("-");
  return `${y}.${m}.${d} 마감`;
}
