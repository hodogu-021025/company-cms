import { apiJson } from "./client";
import type { PageResponse } from "./types";

// 채용 지원서 API. 접수는 로그인한 회원이(지원자 이름·이메일·연락처는 서버가 계정에서 채운다), 목록·상태·파일은 관리자만.
// 흐름: 이력서 제출과 동시에 적성검사 시작(TEST_IN_PROGRESS, 30분) → 통과하면 접수(RECEIVED), 아니면 TEST_FAILED → 이후는 관리자가 합격/불합격으로 바꾼다
export type ApplicationStatus = "TEST_IN_PROGRESS" | "TEST_FAILED" | "RECEIVED" | "ACCEPTED" | "REJECTED";

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  TEST_IN_PROGRESS: "검사 중",
  TEST_FAILED: "검사 불합격",
  RECEIVED: "접수",
  ACCEPTED: "합격",
  REJECTED: "불합격",
};

// 적성검사 단계 (결과로만 정해져 관리자가 바꾸지 않는다)
export function isTestStage(status: ApplicationStatus): boolean {
  return status === "TEST_IN_PROGRESS" || status === "TEST_FAILED";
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
  // 보관 기간이 지나 이력서를 지웠으면 null (resumePurgedAt 에 지운 시각)
  downloadUrl: string | null;
  resumePurgedAt: string | null;
  status: ApplicationStatus;
  // 결과 안내 메일을 보낸 시각 (안 보냈으면 null)
  notifiedAt: string | null;
  // 결과 안내 메일의 발송 상태: 보내는 중 / 보냄 / 실패(다시 보낼 수 있다). 보내지 않았으면 null. 결과를 바꾸면 지워진다
  resultMailStatus?: ResultMailStatus | null;
  // 지원자가 탈퇴해 이름·연락처·이력서를 지웠다 (메일을 보낼 수 없다)
  withdrawn?: boolean;
  createdAt: string;
  // 적성검사 결과 (응시·제출하지 않았으면 null)
  test: TestResult | null;
}

export type ResultMailStatus = "PENDING" | "SENT" | "FAILED";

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

// 채용 관리 목록: 한 페이지씩 (page 는 0부터, 기본 10건)
export function fetchApplications(status: ApplicationStatus | null, page = 0, size = 10): Promise<PageResponse<CareerApplication>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (status) params.set("status", status);
  return apiJson<PageResponse<CareerApplication>>(`/intranet/careers/applications?${params}`);
}

// 알림 카드용: 검토를 기다리는 지원서 건수와 가장 최근 한 건 (목록 전체를 받지 않는다)
export interface CareerPendingSummary {
  count: number;
  latestApplicantName: string | null;
  latestPostingTitle: string | null;
}

export function fetchPendingSummary(): Promise<CareerPendingSummary> {
  return apiJson<CareerPendingSummary>("/intranet/careers/applications/pending");
}

// sendMail: 합격/불합격을 지원자에게 메일로 알린다 (같은 상태로 다시 부르며 켜면 "나중에 보내기")
export function updateApplicationStatus(id: number, status: ApplicationStatus, sendMail = false): Promise<CareerApplication> {
  return apiJson<CareerApplication>(`/intranet/careers/applications/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, sendMail }) });
}

// 지원서와 이력서 파일을 함께 지운다 (결과 메일까지 보낸 지원서를 정리할 때)
export function deleteApplication(id: number): Promise<void> {
  return apiJson<void>(`/intranet/careers/applications/${id}`, { method: "DELETE" });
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
  return apiJson<TestReview>(`/intranet/careers/applications/${id}/test`);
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

// 상태 색: 접수는 흐리게, 검사 중은 파랑, 합격은 초록, 불합격·검사 불합격은 빨강
export const APPLICATION_STATUS_COLOR: Record<ApplicationStatus, string> = {
  TEST_IN_PROGRESS: "var(--color-primary)",
  TEST_FAILED: "var(--color-danger)",
  RECEIVED: "var(--color-text-muted)",
  ACCEPTED: "var(--color-success)",
  REJECTED: "var(--color-danger)",
};

export function fetchMyApplications(): Promise<MyApplication[]> {
  return apiJson<MyApplication[]>("/careers/applications/mine");
}

// 적성검사 화면 상태 (서버 AptitudeTestView). 검사는 이력서 제출과 함께 이미 시작돼 있다. 정답은 오지 않는다
export type TestState = "IN_PROGRESS" | "PASSED" | "FAILED";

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

// answers: 문항 id → 고른 보기 번호(0부터)
export function submitTest(applicationId: number, answers: Record<number, number>): Promise<AptitudeTest> {
  return apiJson<AptitudeTest>(`/careers/applications/${applicationId}/test/submit`, { method: "POST", body: JSON.stringify({ answers }) });
}

// 검사 화면을 떠날 때(탭 닫기·새로고침·다른 화면으로 이동) 지금까지 고른 답으로 제출한다.
// keepalive: 페이지가 닫히는 중에도 요청이 끝까지 나간다. 결과는 기다리지 않는다
export function submitTestOnLeave(applicationId: number, answers: Record<number, number>): void {
  void apiJson(`/careers/applications/${applicationId}/test/submit`, { method: "POST", body: JSON.stringify({ answers }), keepalive: true }).catch(() => undefined);
}

// ── 채용 관리 범위와 문제 관리(적성검사 문항) ─────────────────────────────────
// 팀장은 자기 부서가 맡은 직군만(all=false), 관리자는 모든 직군과 공통 문항(all=true)
export interface CareerScope {
  all: boolean;
  groups: string[];
}

export function fetchCareerScope(): Promise<CareerScope> {
  return apiJson<CareerScope>("/intranet/careers/scope");
}

export interface AptitudeQuestion {
  id: number;
  // null 이면 모든 직군 공통
  postingGroup: string | null;
  // 세부 공고. null 이면 그 직군 공통(직군의 모든 공고에 출제)
  postingId: string | null;
  postingTitle: string | null;
  required: boolean;
  question: string;
  choices: string[];
  answerIndex: number;
  points: number;
  active: boolean;
  sortOrder: number;
  updatedAt: string;
  // 한 번이라도 출제된 문항: 문항·보기·정답·구분·가산점을 고치거나 지울 수 없다 (출제 여부·순서·직군은 바꿀 수 있다)
  served: boolean;
}

export interface AptitudeQuestionInput {
  postingGroup: string | null;
  postingId: string | null;
  required: boolean;
  question: string;
  choices: string[];
  answerIndex: number;
  // 가산점 (필수 문항은 0). null 이면 서버가 1점으로 둔다
  points: number | null;
  active: boolean;
  sortOrder: number;
}

// group: null 이면 범위 안의 전부, "common" 은 공통 문항만(관리자), 그 밖에는 직군 slug.
// posting: 직군을 골랐을 때의 세부. null 이면 그 직군 전부, "common" 은 직군 공통만, 아니면 그 공고 것만
// 한 페이지씩 (page 는 0부터, 기본 10개)
export function fetchQuestions(group: string | null, posting: string | null = null, page = 0, size = 10): Promise<PageResponse<AptitudeQuestion>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (group) params.set("group", group);
  if (group && group !== "common" && posting) params.set("posting", posting);
  return apiJson<PageResponse<AptitudeQuestion>>(`/intranet/careers/questions?${params}`);
}

export function createQuestion(input: AptitudeQuestionInput): Promise<AptitudeQuestion> {
  return apiJson<AptitudeQuestion>("/intranet/careers/questions", { method: "POST", body: JSON.stringify(input) });
}

export function updateQuestion(id: number, input: AptitudeQuestionInput): Promise<AptitudeQuestion> {
  return apiJson<AptitudeQuestion>(`/intranet/careers/questions/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

export function deleteQuestion(id: number): Promise<void> {
  return apiJson<void>(`/intranet/careers/questions/${id}`, { method: "DELETE" });
}
