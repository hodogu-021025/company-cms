// 채용공고. 직군 페이지(/careers/:group)가 목록을, 공고 페이지(/careers/:group/:id)가 상세를 그린다.
// 아직 관리 화면이 없어 여기서 직접 관리한다. 마감일이 지난 공고는 목록에서 "마감"으로 표시된다.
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
    deadline: null,
    summary: "수강 신청·결제·인트라넷을 받치는 API 서버를 설계하고 운영합니다.",
    responsibilities: [
      "Spring Boot 기반 교육 플랫폼 API 설계·개발·운영",
      "MySQL 스키마 설계와 Flyway 마이그레이션 관리",
      "SSE·비동기 처리 등 실시간 기능의 성능 개선",
      "테스트 자동화와 CI/CD 파이프라인 개선",
    ],
    requirements: [
      "Java/Kotlin 과 Spring 으로 서비스를 운영해 본 경험 3년 이상",
      "관계형 DB 설계와 쿼리 튜닝 경험",
      "REST API 설계와 인증·인가(JWT, 세션) 구현 경험",
      "코드 리뷰와 테스트 작성을 당연하게 여기는 분",
    ],
    preferred: [
      "Docker·클라우드(Oracle Cloud, AWS 등) 운영 경험",
      "교육·구독 서비스 도메인 경험",
      "대용량 트래픽 또는 실시간 알림 시스템 경험",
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
    deadline: "2026-10-31",
    summary: "수강생과 직원이 매일 쓰는 웹 화면을 React 와 TypeScript 로 만듭니다.",
    responsibilities: [
      "React 19 + TypeScript + Vite 기반 서비스·인트라넷 화면 개발",
      "다크 모드·반응형·접근성을 갖춘 공통 컴포넌트 설계",
      "Vitest·Testing Library 로 화면 테스트 작성",
      "디자이너·백엔드와 협업해 기능을 끝까지 배포",
    ],
    requirements: [
      "React 로 서비스를 만들어 본 경험 2년 이상",
      "TypeScript 와 최신 브라우저 API 에 익숙한 분",
      "상태 관리·데이터 패칭·렌더링 성능을 다뤄 본 경험",
    ],
    preferred: [
      "디자인 시스템 구축 경험",
      "실시간 UI(SSE, WebSocket) 구현 경험",
      "웹 접근성 개선 경험",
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
    deadline: "2026-10-15",
    summary: "수강 데이터를 모으고 정리해 팀이 볼 수 있는 지표로 만드는 일을 배웁니다.",
    responsibilities: [
      "수강·문의·방문 로그를 모으는 파이프라인 보조",
      "SQL 로 지표를 뽑고 대시보드에 반영",
      "데이터 품질 점검과 문서화",
    ],
    requirements: [
      "SQL 기본 문법을 알고 Python 으로 간단한 스크립트를 짤 수 있는 분",
      "데이터로 문제를 설명하는 것을 좋아하는 분",
      "6개월 이상 주 5일 근무 가능",
    ],
    preferred: ["통계·데이터 분석 관련 전공 또는 프로젝트 경험", "Git 사용 경험"],
  },
  {
    id: "service-operations-manager",
    group: "operate",
    title: "서비스 운영 매니저",
    team: "운영팀",
    employmentType: "정규직",
    experience: "경력 2년 이상",
    location: "서울 강남",
    deadline: null,
    summary: "강의 개설부터 수강 종료까지 운영 흐름을 잡고, 문제가 생기면 먼저 해결합니다.",
    responsibilities: [
      "강의 일정·강사·교실 배정 등 운영 계획 수립",
      "수강 신청·환불·변경 처리와 규정 관리",
      "운영 지표(출석, 만족도, 재수강률) 관리와 개선안 도출",
      "개발팀에 운영 요구사항 전달과 검수",
    ],
    requirements: [
      "교육·서비스 운영 경력 2년 이상",
      "여러 부서와 조율하며 일정을 지켜 본 경험",
      "스프레드시트·문서 도구로 현황을 정리하는 데 능숙한 분",
    ],
    preferred: ["학원·에듀테크 운영 경험", "간단한 SQL 로 데이터를 확인할 수 있는 분"],
  },
  {
    id: "customer-support",
    group: "operate",
    title: "고객지원 담당자",
    team: "고객지원팀",
    employmentType: "정규직",
    experience: "신입·경력",
    location: "서울 강남",
    deadline: "2026-11-15",
    summary: "수강생 문의에 가장 먼저 답하고, 반복되는 문의를 줄이는 방법을 찾습니다.",
    responsibilities: [
      "문의 게시판·이메일·전화 문의 응대",
      "FAQ 와 챗봇 답변 규칙 관리",
      "문의 유형 통계를 정리해 운영·개발팀에 공유",
    ],
    requirements: [
      "정확하고 친절한 글쓰기·말하기",
      "문의를 끝까지 책임지고 처리하는 태도",
      "주 5일 (09:00~18:00) 근무 가능",
    ],
    preferred: ["고객지원·CS 경험 1년 이상", "교육 서비스 이용 또는 근무 경험"],
  },
  {
    id: "b2b-sales-manager",
    group: "business",
    title: "B2B 영업 매니저 (기업 교육)",
    team: "사업개발팀",
    employmentType: "정규직",
    experience: "경력 3년 이상",
    location: "서울 강남 (외근 있음)",
    deadline: null,
    summary: "기업 고객에게 맞춤 교육 과정을 제안하고 계약부터 운영 인계까지 이끕니다.",
    responsibilities: [
      "기업 교육 수요 발굴과 제안서 작성",
      "견적·계약 협의와 사후 관리",
      "운영팀과 협업해 과정 개설과 만족도 관리",
      "분기 매출 목표 수립과 파이프라인 관리",
    ],
    requirements: [
      "B2B 영업 또는 교육 사업 경력 3년 이상",
      "제안서·발표 자료를 스스로 만들 수 있는 분",
      "고객 요구를 정리해 내부에 전달하는 커뮤니케이션 능력",
    ],
    preferred: ["HRD·기업 교육 시장 이해", "CRM 도구 사용 경험"],
  },
  {
    id: "partnership-marketing",
    group: "business",
    title: "제휴·마케팅 담당자",
    team: "사업개발팀",
    employmentType: "정규직",
    experience: "경력 2년 이상",
    location: "서울 강남",
    deadline: "2026-10-20",
    summary: "학교·기관·커뮤니티와 제휴를 맺고, 과정이 필요한 사람에게 닿는 캠페인을 만듭니다.",
    responsibilities: [
      "학교·기관·커뮤니티 제휴 발굴과 협약 관리",
      "온라인 캠페인 기획·집행·성과 분석",
      "랜딩 페이지·콘텐츠 제작 협업",
    ],
    requirements: [
      "마케팅 또는 제휴 업무 경력 2년 이상",
      "캠페인 성과를 숫자로 관리해 본 경험",
      "간결한 카피와 문서를 쓸 수 있는 분",
    ],
    preferred: ["교육 서비스 마케팅 경험", "디자인 도구(Figma 등) 기본 활용"],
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

export function formatDeadline(posting: CareerPosting): string {
  if (posting.deadline === null) return "상시 채용";
  const [y, m, d] = posting.deadline.split("-");
  return `${y}.${m}.${d} 마감`;
}
