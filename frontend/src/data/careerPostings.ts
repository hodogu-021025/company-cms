// 채용공고의 모양과 표기 도우미. 공고 자체는 DB(career_postings, V44)에 있고 api/careerPostings 로 읽는다.
// 팀장·관리자가 인트라넷 "공고 관리"에서 만들고 고친다. 마감일이 지난 공고는 목록에서 "마감"으로 표시된다.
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
  // "서울 강남" 또는 "서울 강남 | 주 2회 재택" 처럼 장소 뒤에 비고를 세로선으로 잇는다
  location: string;
  // 게시일 YYYY-MM-DD. 목록의 접수 기간(게시일 ~ 마감일)에 쓴다
  postedOn: string;
  // YYYY-MM-DD. null 이면 상시 채용
  deadline: string | null;
  responsibilities: string[];
  requirements: string[];
  preferred: string[];
  // 공고 목록의 순서 (서버가 준다)
  sortOrder?: number;
  // 공고 관리 목록에서만: 이 공고 지원자가 받을 활성 적성검사 문항 수 (0 이면 지원할 수 없다)
  questionCount?: number | null;
  // 공고 관리 목록에서만: 지금 채용 기간(게시일)에 지원서가 들어왔는지 (그러면 게시일을 바꿀 수 없다)
  hasApplications?: boolean | null;
}

// 게시일이 오늘보다 뒤면 게시 예정 (공개 화면에는 서버가 내려주지 않는다)
export function isPostingScheduled(posting: CareerPosting, today: Date = new Date()): boolean {
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  return posting.postedOn > `${y}-${m}-${d}`;
}

// 적성검사 제한 시간(분). 보통 30분이지만 마감일 당일에는 그날 자정까지만 풀 수 있다 (서버 AptitudeTestService.begin 과 같은 기준).
// 마감일 밤 23:45 에 내면 15분이다 (예전에는 이때도 "30분"이라고 안내했다)
export const TEST_TIME_LIMIT_MINUTES = 30;

export function testMinutesFor(posting: CareerPosting, now: Date = new Date()): number {
  if (posting.deadline === null) return TEST_TIME_LIMIT_MINUTES;
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  if (posting.deadline !== `${y}-${m}-${d}`) return TEST_TIME_LIMIT_MINUTES;
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1, Math.min(TEST_TIME_LIMIT_MINUTES, Math.floor((midnight.getTime() - now.getTime()) / 60_000)));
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
