import { apiJson } from "./client";

// 채용 지원서 API. 접수는 로그인한 회원이(지원자 이름·이메일·연락처는 서버가 계정에서 채운다), 목록·상태·파일은 관리자만
export type ApplicationStatus = "RECEIVED" | "REVIEWING" | "ACCEPTED" | "REJECTED";

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  RECEIVED: "접수",
  REVIEWING: "검토 중",
  ACCEPTED: "합격",
  REJECTED: "불합격",
};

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
}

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

// 지원현황(내 지원서) 한 줄. 이력서 파일은 관리자만 받을 수 있어 이름만 온다
export interface MyApplication {
  id: number;
  postingGroup: string;
  postingId: string;
  postingTitle: string;
  originalFilename: string;
  status: ApplicationStatus;
  createdAt: string;
}

// 상태 색: 접수는 흐리게, 검토 중은 파랑, 합격은 초록, 불합격은 빨강
export const APPLICATION_STATUS_COLOR: Record<ApplicationStatus, string> = {
  RECEIVED: "var(--color-text-muted)",
  REVIEWING: "var(--color-primary)",
  ACCEPTED: "var(--color-success)",
  REJECTED: "var(--color-danger)",
};

export function fetchMyApplications(): Promise<MyApplication[]> {
  return apiJson<MyApplication[]>("/careers/applications/mine");
}
