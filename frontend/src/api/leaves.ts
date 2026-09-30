import { apiJson } from "./client";
import { countWorkdays } from "./holidays";
import type { PageResponse } from "./types";

// 근태 2단계: 휴가 신청·잔여·승인 (/api/intranet/leaves, 직원 이상).
// 승인은 같은 부서 팀장(ROLE_MANAGER) 1차 → 관리자 2차. 팀장·관리자 본인의 신청은 관리자 승인만 받는다.
export type LeaveType = "ANNUAL" | "HALF_AM" | "HALF_PM" | "SICK";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELED";
export type LeaveStep = "TEAM_LEAD" | "ADMIN" | "DONE";

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  ANNUAL: "연차",
  HALF_AM: "반차(오전)",
  HALF_PM: "반차(오후)",
  SICK: "병가",
};

export function isHalfDay(type: LeaveType): boolean {
  return type === "HALF_AM" || type === "HALF_PM";
}

export interface LeaveRequest {
  id: number;
  requesterId: number;
  requesterName: string;
  department: string | null;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string | null;
  status: LeaveStatus;
  step: LeaveStep;
  teamLeadName: string | null;
  teamLeadDecidedAt: string | null;
  teamLeadNote: string | null;
  adminName: string | null;
  adminDecidedAt: string | null;
  adminNote: string | null;
  createdAt: string;
  cancelable: boolean;
}

// 일정표 달력에 얹는 휴가. 사유는 담기지 않는다 (같은 부서 사람에게도 보이므로 이름과 종류까지만)
export interface LeaveCalendarEntry {
  id: number;
  userId: number;
  userName: string;
  // 관리자는 다른 부서 휴가까지 보므로 누구인지 구분할 수 있게 함께 온다
  department: string | null;
  type: LeaveType;
  status: LeaveStatus;
  // YYYY-MM-DD
  startDate: string;
  endDate: string;
  mine: boolean;
}

export interface LeaveBalance {
  year: number;
  granted: number;
  used: number;
  // 승인 대기 중인 연차 일수 (잔여에서 미리 뺀다)
  pending: number;
  // 승인 대기 건수 (종류 무관) — 카드에는 이 값을 보여준다
  pendingCount: number;
  // 최종 승인 건수 (종류 무관)
  approvedCount: number;
  remaining: number;
}

export interface LeaveRequestInput {
  type: LeaveType;
  startDate: string;
  endDate: string | null;
  // 필수
  reason: string;
}

// 상태 한 줄: 진행 중이면 누구 차례인지까지
export function leaveStatusLabel(leave: Pick<LeaveRequest, "status" | "step">): string {
  if (leave.status === "PENDING") return leave.step === "TEAM_LEAD" ? "팀장 승인 대기" : "관리자 승인 대기";
  return { APPROVED: "승인", REJECTED: "반려", CANCELED: "취소" }[leave.status];
}

// 신청 일수를 해마다 나눠 센다. 서버의 LeaveRules.daysByYear 와 같은 기준이다:
// 반차는 근무일일 때만 0.5 (주말·공휴일 반차는 받지 않는다), 연말을 걸친 휴가는 해마다 그 해 연차에서 빠지고, 0일인 해는 넣지 않는다.
// 공휴일 표를 아직 못 받았으면 주말만 빠진다
export function leaveDaysByYear(type: LeaveType, startKey: string, endKey: string): Map<number, number> {
  const result = new Map<number, number>();
  const startYear = Number(startKey.slice(0, 4));
  if (isHalfDay(type)) {
    if (countWorkdays(startKey, startKey) > 0) result.set(startYear, 0.5);
    return result;
  }
  const endYear = Number(endKey.slice(0, 4));
  for (let year = startYear; year <= endYear; year++) {
    const days = countWorkdays(year === startYear ? startKey : `${year}-01-01`, year === endYear ? endKey : `${year}-12-31`);
    if (days > 0) result.set(year, days);
  }
  return result;
}

export function formatLeaveDays(days: number): string {
  return `${Number.isInteger(days) ? days : days.toFixed(1)}일`;
}

export function formatLeaveRange(leave: Pick<LeaveRequest, "startDate" | "endDate">): string {
  return leave.startDate === leave.endDate ? leave.startDate : `${leave.startDate} ~ ${leave.endDate}`;
}

export function fetchLeaveBalance(year?: number): Promise<LeaveBalance> {
  return apiJson<LeaveBalance>(`/intranet/leaves/balance${year ? `?year=${year}` : ""}`);
}

export function fetchMyLeaves(page = 0): Promise<PageResponse<LeaveRequest>> {
  return apiJson<PageResponse<LeaveRequest>>(`/intranet/leaves?page=${page}`);
}

export function requestLeave(input: LeaveRequestInput): Promise<LeaveRequest> {
  return apiJson<LeaveRequest>("/intranet/leaves", { method: "POST", body: JSON.stringify(input) }).then(notifyApprovalsChanged);
}

export function cancelLeave(id: number): Promise<LeaveRequest> {
  return apiJson<LeaveRequest>(`/intranet/leaves/${id}`, { method: "DELETE" }).then(notifyApprovalsChanged);
}

// 일정표 달력용. 내 휴가(대기·승인)와 같은 부서 사람의 승인된 휴가를 기간으로 읽는다
export function fetchLeaveCalendar(from: string, to: string): Promise<LeaveCalendarEntry[]> {
  return apiJson<LeaveCalendarEntry[]>(`/intranet/leaves/calendar?from=${from}&to=${to}`);
}

// 내가 결정할 차례인 신청 (팀장: 같은 부서 1차, 관리자: 2차)
export function fetchLeaveApprovals(): Promise<LeaveRequest[]> {
  return apiJson<LeaveRequest[]>("/intranet/leaves/approvals");
}

// 내가 낸 진행 중 신청 (왼쪽 알림 카드의 "내 휴가 신청" 승인 현황)
export function fetchMyPendingLeaves(): Promise<LeaveRequest[]> {
  return apiJson<LeaveRequest[]>("/intranet/leaves/pending");
}

// 승인·반려, 신청·취소하면 왼쪽 "알림" 카드가 바로 다시 읽도록 알린다
export const LEAVE_APPROVALS_CHANGED_EVENT = "leave-approvals-changed";

function notifyApprovalsChanged<T>(value: T): T {
  window.dispatchEvent(new Event(LEAVE_APPROVALS_CHANGED_EVENT));
  return value;
}

export function onLeaveApprovalsChanged(listener: () => void): () => void {
  window.addEventListener(LEAVE_APPROVALS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(LEAVE_APPROVALS_CHANGED_EVENT, listener);
}

export function approveLeave(id: number, note: string | null): Promise<LeaveRequest> {
  return apiJson<LeaveRequest>(`/intranet/leaves/${id}/approve`, { method: "POST", body: JSON.stringify({ note }) }).then(notifyApprovalsChanged);
}

export function rejectLeave(id: number, note: string): Promise<LeaveRequest> {
  return apiJson<LeaveRequest>(`/intranet/leaves/${id}/reject`, { method: "POST", body: JSON.stringify({ note }) }).then(notifyApprovalsChanged);
}
