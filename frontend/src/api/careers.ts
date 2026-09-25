import { apiJson } from "./client";

// 채용 지원서 API. 접수는 로그인한 회원이(지원자 이름·이메일·연락처는 서버가 계정에서 채운다), 목록·상태·파일은 관리자만.
// 흐름: 이력서 제출(TEST_PENDING) → 적성검사 → 통과하면 접수(RECEIVED), 아니면 TEST_FAILED → 이후는 관리자가 바꾼다
export type ApplicationStatus = "TEST_PENDING" | "TEST_FAILED" | "RECEIVED" | "REVIEWING" | "ACCEPTED" | "REJECTED";

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  TEST_PENDING: "검사 대기",
  TEST_FAILED: "검사 불합격",
  RECEIVED: "접수",
  REVIEWING: "검토 중",
  ACCEPTED: "합격",
  REJECTED: "불합격",
};

// 적성검사 단계 (결과로만 정해져 관리자가 바꾸지 않는다)
export function isTestStage(status: ApplicationStatus): boolean {
  return status === "TEST_PENDING" || status === "TEST_FAILED";
}

export interface ApplicationFields {
  postingGroup: string;
  postingId: string;
  postingTitle: string;
  message: string;
}

export interface CareerApplication {
  id: number;
  postingGroup: string;
  postingId: string;
  postingTitle: string;
  // 공고 마감일 = 적성검사 응시 기한 (null = 상시)
  postingDeadline: string | null;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  message: string | null;
  originalFilename: string;
  fileSize: number;
  contentType: string | null;
  downloadUrl: string;
  status: ApplicationStatus;
  // 결과 안내 메일을 보낸 시각 (안 보냈으면 null)
  notifiedAt: string | null;
  createdAt: string;
  // 적성검사 결과 (응시·제출하지 않았으면 null)
  test: TestResult | null;
}

export interface TestResult {
  requiredCorrect: number;
  requiredTotal: number;
  bonusScore: number;
  bonusTotal: number;
  submittedAt: string | null;
  // 시작부터 제출까지 걸린 시간
  seconds: number | null;
  failReason: TestFailReason | null;
}

// 불합격 사유: 필수 문항 오답 / 제한 시간 초과 / 기한 내 미응시
export type TestFailReason = "WRONG_REQUIRED" | "TIME_OVER" | "NOT_TAKEN";

export const TEST_FAIL_REASON_LABEL: Record<TestFailReason, string> = {
  WRONG_REQUIRED: "필수 문항 오답",
  TIME_OVER: "제한 시간 초과",
  NOT_TAKEN: "기한 내 미응시",
};

// 이력서로 받는 파일 형식. 서버 CareerApplicationService.RESUME_EXTENSIONS 와 같다
export const RESUME_ACCEPT = ".pdf,.doc,.docx,.hwp,.hwpx,.pptx,.zip";
export const RESUME_MAX_BYTES = 20 * 1024 * 1024;

// multipart: "request" 에 JSON, "file" 에 이력서
export function submitApplication(fields: ApplicationFields, file: File): Promise<{ applicationId: number }> {
  const formData = new FormData();
  formData.append("request", new Blob([JSON.stringify(fields)], { type: "application/json" }));
  formData.append("file", file);
  return apiJson<{ applicationId: number }>("/careers/applications", { method: "POST", body: formData });
}

export function fetchApplications(status: ApplicationStatus | null): Promise<CareerApplication[]> {
  return apiJson<CareerApplication[]>(`/admin/careers/applications${status ? `?status=${status}` : ""}`);
}

// sendMail: 합격/불합격을 지원자에게 메일로 알린다 (같은 상태로 다시 부르며 켜면 "나중에 보내기")
export function updateApplicationStatus(id: number, status: ApplicationStatus, sendMail = false): Promise<CareerApplication> {
  return apiJson<CareerApplication>(`/admin/careers/applications/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, sendMail }) });
}

// 관리자가 보는 문항별 답안. answerIndex 가 null 이면 답하지 않은 문항
export interface TestReviewItem {
  id: number;
  question: string;
  choices: string[];
  required: boolean;
  points: number;
  answerIndex: number | null;
  correctIndex: number;
  correct: boolean;
}

export interface TestReview {
  startedAt: string;
  submittedAt: string;
  seconds: number;
  passed: boolean;
  failReason: TestFailReason | null;
  requiredCorrect: number;
  requiredTotal: number;
  bonusScore: number;
  bonusTotal: number;
  items: TestReviewItem[];
}

export async function fetchTestReview(id: number): Promise<TestReview> {
  return apiJson<TestReview>(`/admin/careers/applications/${id}/test`);
}

// 지원현황(내 지원서) 한 줄. 이력서 파일은 관리자만 받을 수 있어 이름만 온다
export interface MyApplication {
  id: number;
  postingGroup: string;
  postingId: string;
  postingTitle: string;
  // 공고 마감일 = 적성검사 응시 기한 (null = 상시)
  postingDeadline: string | null;
  originalFilename: string;
  status: ApplicationStatus;
  createdAt: string;
}

// 상태 색: 접수·검사 대기는 흐리게, 검토 중은 파랑, 합격은 초록, 불합격·검사 불합격은 빨강
export const APPLICATION_STATUS_COLOR: Record<ApplicationStatus, string> = {
  TEST_PENDING: "var(--color-text-muted)",
  TEST_FAILED: "var(--color-danger)",
  RECEIVED: "var(--color-text-muted)",
  REVIEWING: "var(--color-primary)",
  ACCEPTED: "var(--color-success)",
  REJECTED: "var(--color-danger)",
};

export function fetchMyApplications(): Promise<MyApplication[]> {
  return apiJson<MyApplication[]>("/careers/applications/mine");
}

// 적성검사 화면 상태 (서버 AptitudeTestView). 정답은 오지 않는다
export type TestState = "NOT_STARTED" | "IN_PROGRESS" | "PASSED" | "FAILED";

export interface TestQuestion {
  id: number;
  question: string;
  choices: string[];
  // 필수: 틀리면 불합격 / 선택: 맞히면 가산점
  required: boolean;
  points: number;
}

export interface AptitudeTest {
  state: TestState;
  postingTitle: string;
  // 응시 기한 (공고 마감일, null = 상시)
  deadline: string | null;
  timeLimitMinutes: number;
  requiredCount: number;
  optionalCount: number;
  // 진행 중일 때만
  questions: TestQuestion[] | null;
  expiresAt: string | null;
  // 서버 시각: 남은 시간은 이것과 expiresAt 의 차이로 센다 (PC 시계가 틀려도 맞게)
  now: string;
  failReason: TestFailReason | null;
}

export function fetchTest(applicationId: number): Promise<AptitudeTest> {
  return apiJson<AptitudeTest>(`/careers/applications/${applicationId}/test`);
}

export function startTest(applicationId: number): Promise<AptitudeTest> {
  return apiJson<AptitudeTest>(`/careers/applications/${applicationId}/test/start`, { method: "POST" });
}

// answers: 문항 id → 고른 보기 번호(0부터)
export function submitTest(applicationId: number, answers: Record<number, number>): Promise<AptitudeTest> {
  return apiJson<AptitudeTest>(`/careers/applications/${applicationId}/test/submit`, { method: "POST", body: JSON.stringify({ answers }) });
}
