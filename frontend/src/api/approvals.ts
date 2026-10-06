import { apiJson } from "./client";
import type { PageResponse } from "./types";

// 전자결재 (1차: 기안서·지출결의서). 결재선은 서버가 자동으로 만든다 (기안자 부서 팀장 → 관리자)
export type ApprovalForm = "GENERAL" | "EXPENSE";
export type ApprovalStatus = "DRAFT" | "IN_PROGRESS" | "APPROVED" | "REJECTED" | "WITHDRAWN";
export type ApprovalBox = "PENDING" | "DRAFTED" | "CC" | "DONE";
export type ApprovalStepRole = "TEAM_LEAD" | "ADMIN";
export type ApprovalAction = "SUBMIT" | "APPROVE" | "REJECT" | "WITHDRAW";

export const FORM_LABEL: Record<ApprovalForm, string> = { GENERAL: "기안서", EXPENSE: "지출결의서" };
export const STATUS_LABEL: Record<ApprovalStatus, string> = {
  DRAFT: "임시저장",
  IN_PROGRESS: "진행 중",
  APPROVED: "승인",
  REJECTED: "반려",
  WITHDRAWN: "회수",
};
export const STATUS_COLOR: Record<ApprovalStatus, string> = {
  DRAFT: "var(--color-text-muted)",
  IN_PROGRESS: "var(--color-primary)",
  APPROVED: "var(--color-success)",
  REJECTED: "var(--color-danger)",
  WITHDRAWN: "var(--color-warning)",
};
export const ACTION_LABEL: Record<ApprovalAction, string> = { SUBMIT: "상신", APPROVE: "승인", REJECT: "반려", WITHDRAW: "회수" };
export const BOX_LABEL: Record<ApprovalBox, string> = { PENDING: "결재 대기", DRAFTED: "기안함", CC: "참조함", DONE: "완료함" };
export const APPROVAL_BOXES: ApprovalBox[] = ["PENDING", "DRAFTED", "CC", "DONE"];
// 서버 ApprovalAttachmentService.MAX_ATTACHMENTS 와 같은 값
export const MAX_APPROVAL_ATTACHMENTS = 10;

export interface ApprovalSummary {
  id: number;
  docNo: string | null;
  form: ApprovalForm;
  title: string;
  drafterName: string;
  drafterDepartment: string | null;
  status: ApprovalStatus;
  // 진행 중이면 지금 결재할 사람 ("팀장 · 개발팀" / "관리자")
  waitingFor: string | null;
  amount: number | null;
  submittedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface ApprovalStep {
  order: number;
  role: ApprovalStepRole;
  department: string | null;
  decision: "APPROVED" | "REJECTED" | null;
  deciderName: string | null;
  decidedAt: string | null;
  comment: string | null;
  current: boolean;
}

export interface ApprovalDetail {
  id: number;
  docNo: string | null;
  form: ApprovalForm;
  title: string;
  content: string;
  amount: number | null;
  expenseDate: string | null;
  payee: string | null;
  drafterId: number;
  drafterName: string;
  drafterDepartment: string | null;
  status: ApprovalStatus;
  currentStep: number | null;
  submittedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  steps: ApprovalStep[];
  ccs: { userId: number; name: string }[];
  history: { action: ApprovalAction; actorName: string; comment: string | null; createdAt: string }[];
  attachments: { id: number; filename: string; size: number }[];
  permissions: { edit: boolean; delete: boolean; submit: boolean; withdraw: boolean; decide: boolean; copy: boolean };
}

export interface ApprovalInput {
  form: ApprovalForm;
  title: string;
  content: string;
  amount: number | null;
  expenseDate: string | null;
  payee: string | null;
  ccUserIds: number[];
}

const BASE = "/intranet/approvals";

export function fetchApprovalBox(box: ApprovalBox, page: number): Promise<PageResponse<ApprovalSummary>> {
  return apiJson<PageResponse<ApprovalSummary>>(`${BASE}?box=${box}&page=${page}`);
}

export async function fetchPendingApprovalCount(): Promise<number> {
  return (await apiJson<{ count: number }>(`${BASE}/pending-count`)).count;
}

export function fetchApproval(id: number): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(`${BASE}/${id}`);
}

export function createApproval(input: ApprovalInput): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(BASE, { method: "POST", body: JSON.stringify(input) });
}

export function updateApproval(id: number, input: ApprovalInput): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(`${BASE}/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

export function deleteApproval(id: number): Promise<void> {
  return apiJson<void>(`${BASE}/${id}`, { method: "DELETE" });
}

export function submitApproval(id: number): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(`${BASE}/${id}/submit`, { method: "POST" });
}

export function withdrawApproval(id: number): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(`${BASE}/${id}/withdraw`, { method: "POST" });
}

export function approveApproval(id: number, comment: string | null): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(`${BASE}/${id}/approve`, { method: "POST", body: JSON.stringify({ comment }) });
}

export function rejectApproval(id: number, comment: string): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(`${BASE}/${id}/reject`, { method: "POST", body: JSON.stringify({ comment }) });
}

export function copyApproval(id: number): Promise<ApprovalDetail> {
  return apiJson<ApprovalDetail>(`${BASE}/${id}/copy`, { method: "POST" });
}

export function uploadApprovalAttachment(id: number, file: File): Promise<{ id: number }> {
  const form = new FormData();
  form.append("file", file);
  return apiJson<{ id: number }>(`${BASE}/${id}/attachments`, { method: "POST", body: form });
}

export function deleteApprovalAttachment(attachmentId: number): Promise<void> {
  return apiJson<void>(`${BASE}/attachments/${attachmentId}`, { method: "DELETE" });
}

export function approvalAttachmentPath(attachmentId: number): string {
  return `/api${BASE}/attachments/${attachmentId}/download`;
}

// 결재선 칸 이름: "팀장" (부서) / "관리자"
export function stepLabel(step: Pick<ApprovalStep, "role">): string {
  return step.role === "TEAM_LEAD" ? "팀장" : "관리자";
}

export function formatAmount(amount: number | null): string {
  return amount === null ? "" : `${amount.toLocaleString("ko-KR")}원`;
}
