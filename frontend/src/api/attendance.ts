import { apiJson } from "./client";
import type { LeaveType } from "./leaves";
import { announceNotificationsChanged } from "./notifications";
import type { PageResponse } from "./types";

// 근태 1단계: 내 출퇴근 기록 (/api/intranet/attendance, 직원 이상). 시각은 모두 서버(한국 시간) 기준이다.
export type AttendanceStatus = "NORMAL" | "LATE" | "EARLY_LEAVE" | "LATE_EARLY_LEAVE";

export const ATTENDANCE_STATUS_LABEL: Record<AttendanceStatus, string> = {
  NORMAL: "정상",
  LATE: "지각",
  EARLY_LEAVE: "조퇴",
  LATE_EARLY_LEAVE: "지각·조퇴",
};

export interface AttendanceRecord {
  id: number;
  // YYYY-MM-DD
  workDate: string;
  clockIn: string;
  // 퇴근 전이면 null
  clockOut: string | null;
  status: AttendanceStatus;
  // 출근~퇴근 분. 퇴근 전이면 null
  workedMinutes: number | null;
  // 초과 근무 구간 (버튼으로 시작·종료). 시작 전이면 둘 다 null
  overtimeStart: string | null;
  overtimeEnd: string | null;
  // 끝난 초과 근무의 분. 진행 중이면 0 (화면이 시작 시각부터 직접 센다)
  overtimeMinutes: number;
  // 근무일 18:00 뒤에 출근 없이 초과 근무만 한 날. 출근·퇴근 시각(=초과 근무 시작 시각)은 보여 주지 않는다
  overtimeOnly: boolean;
}

export interface TodayAttendance {
  date: string;
  // 서버 시각. "근무 중 n시간" 은 이 값과 출근 시각의 차이로 시작해 화면에서 1분씩 더한다
  now: string;
  workday: boolean;
  record: AttendanceRecord | null;
  workStart: string;
  workEnd: string;
  // 점심시간 "12:00" / "13:00". 이 시간은 근무 시간에서 빠진다
  lunchStart: string;
  lunchEnd: string;
  // 지각 허용 분 (09:00 + 이 값까지는 정상)
  lateAllowanceMinutes: number;
}

export interface AttendanceSummary {
  workedDays: number;
  lateDays: number;
  earlyLeaveDays: number;
  totalWorkedMinutes: number;
  // 초과 근무가 있던 날 수와 그 합계 분
  overtimeDays: number;
  totalOvertimeMinutes: number;
  // 입사일부터 어제까지 기록도 휴가도 없는 근무일 수
  absentDays: number;
}

// 그 달에 걸친 승인된 휴가 구간 (표에 연차·반차·병가로 표시)
export interface ApprovedLeave {
  id: number;
  type: LeaveType;
  startDate: string;
  endDate: string;
}

export interface MonthlyAttendance {
  // YYYY-MM
  month: string;
  records: AttendanceRecord[];
  summary: AttendanceSummary;
  leaves: ApprovedLeave[];
  // 입사일(계정 생성일, YYYY-MM-DD). 그 전 날짜는 결근으로 보지 않는다
  joinedOn: string;
  // 그 달에 처리 중인 내 정정 요청 날짜 (표의 "정정 대기 중"). 팀 근태에서 펼친 다른 사람의 기록에도 실린다
  pendingCorrectionDates?: string[];
}

export function fetchTodayAttendance(): Promise<TodayAttendance> {
  return apiJson<TodayAttendance>("/intranet/attendance/today");
}

export function clockIn(): Promise<AttendanceRecord> {
  return apiJson<AttendanceRecord>("/intranet/attendance/clock-in", { method: "POST" });
}

export function clockOut(): Promise<AttendanceRecord> {
  return apiJson<AttendanceRecord>("/intranet/attendance/clock-out", { method: "POST" });
}

// 초과 근무는 18:00 자동 퇴근 뒤 본인이 눌러 시작하고 끝낸다
export function startOvertime(): Promise<AttendanceRecord> {
  return apiJson<AttendanceRecord>("/intranet/attendance/overtime/start", { method: "POST" });
}

export function endOvertime(): Promise<AttendanceRecord> {
  return apiJson<AttendanceRecord>("/intranet/attendance/overtime/end", { method: "POST" });
}

export function fetchMonthlyAttendance(month: string): Promise<MonthlyAttendance> {
  return apiJson<MonthlyAttendance>(`/intranet/attendance/records?month=${month}`);
}

// "2026-09-14T09:02:11" → "09:02"
export function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// 초과 근무를 나타내는 색 (지각·조퇴 경고와 같은 계열의 주황). 근태 화면과 왼쪽 "오늘 근무" 카드가 같이 쓴다
export const OVERTIME_COLOR = "#d97706";

// 출근부터 nowMs 까지 일한 분. 점심시간은 뺀다 (서버가 저장할 때 쓰는 기준과 같다).
// 밀리초 단위로 점심시간을 먼저 뺀 뒤 한 번만 분으로 내린다 — 따로 반올림해 빼면 점심시간 동안에도
// 값이 42 ↔ 43 처럼 오르내렸다. 이렇게 하면 점심시간에는 멈춰 있고, 줄어들지 않는다
export function workedMinutesSoFar(record: AttendanceRecord, lunchStart: string, lunchEnd: string, nowMs: number): number {
  const from = new Date(record.clockIn).getTime();
  const lunchFrom = new Date(`${record.workDate}T${lunchStart}:00`).getTime();
  const lunchTo = new Date(`${record.workDate}T${lunchEnd}:00`).getTime();
  const overlapStart = Math.max(from, lunchFrom);
  const overlapEnd = Math.min(nowMs, lunchTo);
  const lunchMs = overlapEnd > overlapStart ? overlapEnd - overlapStart : 0;
  return Math.max(0, Math.floor((nowMs - from - lunchMs) / 60_000));
}

// 진행 중인 초과 근무의 분. 서버는 그 근무일 24:00 에 자동으로 끝내고 기록도 24:00 까지만 남기므로,
// 자정이 지나도 화면이 24:00 에서 멈추게 한다 (자정 작업이 반영되기 전에 켜 둔 화면에서 시간이 계속 오르지 않게)
export function overtimeMinutesSoFar(record: AttendanceRecord, nowMs: number): number {
  if (!record.overtimeStart) return 0;
  const [y, m, d] = record.workDate.split("-").map(Number);
  const cutoffMs = new Date(y, m - 1, d + 1).getTime();
  const endMs = Math.min(nowMs, cutoffMs);
  return Math.max(0, (endMs - new Date(record.overtimeStart).getTime()) / 60_000);
}

// 분 → "8시간 12분" (0분이면 "0분")
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest}분`;
  return rest === 0 ? `${h}시간` : `${h}시간 ${rest}분`;
}

// Date → "2026-09" (월별 조회 파라미터)
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

// 팀 근태 (팀장: 자기 부서, 관리자: 전체·부서로 거르기). 사람마다 오늘 상태와 그 달 요약
export type TeamTodayState = "OFF" | "LEAVE" | "BEFORE" | "WORKING" | "OVERTIME" | "DONE";

export const TEAM_TODAY_LABEL: Record<TeamTodayState, string> = {
  OFF: "휴무",
  LEAVE: "휴가",
  BEFORE: "출근 전",
  WORKING: "근무 중",
  OVERTIME: "초과 근무 중",
  DONE: "퇴근",
};

export interface TeamAttendanceMember {
  userId: number;
  name: string;
  department: string | null;
  // leaveType: 오늘 승인된 휴가가 있으면 그 종류 (연차·반차·병가)
  today: { state: TeamTodayState; clockIn: string | null; clockOut: string | null; status: AttendanceStatus | null; leaveType?: LeaveType | null };
  summary: AttendanceSummary;
}

export interface TeamAttendance {
  month: string;
  today: string;
  // 관리자면 true (부서 고르기를 보여준다)
  all: boolean;
  departments: string[];
  members: TeamAttendanceMember[];
}

// 팀 근태 표에서 한 사람을 펼쳤을 때: 그 사람의 그 달 날짜별 기록 (관리자: 누구든, 팀장: 같은 부서)
export function fetchTeamMemberAttendance(userId: number, month: string): Promise<MonthlyAttendance> {
  return apiJson<MonthlyAttendance>(`/intranet/attendance/team/${userId}?month=${month}`);
}

export function fetchTeamAttendance(month: string, department?: string): Promise<TeamAttendance> {
  const query = new URLSearchParams({ month });
  if (department) query.set("department", department);
  return apiJson<TeamAttendance>(`/intranet/attendance/team?${query}`);
}

// 근태 정정 요청: 출퇴근을 못 찍었거나 잘못 찍은 날의 시각을 고쳐 달라고 요청하고, 같은 부서 팀장이나 관리자가 승인·반려한다
export type CorrectionStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELED";

export const CORRECTION_STATUS_LABEL: Record<CorrectionStatus, string> = {
  PENDING: "승인 대기",
  APPROVED: "승인",
  REJECTED: "반려",
  CANCELED: "취소",
};

export interface AttendanceCorrection {
  id: number;
  userId: number;
  // 결정함에서만 채워진다
  requesterName: string | null;
  department: string | null;
  workDate: string;
  // 초과 근무만 한 날의 요청이면 비어 있다 (초과 근무 종료만 고친다)
  clockIn: string | null;
  // 오늘 날짜의 요청이면 비어 있을 수 있다 (출근만 고칠 때)
  clockOut: string | null;
  // 고칠 초과 근무 종료 시각 (고치지 않으면 null)
  overtimeEnd: string | null;
  reason: string;
  status: CorrectionStatus;
  deciderName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  // 결정함에서: 지금 그 날 기록 (없으면 null)
  before: { clockIn: string; clockOut: string | null; overtimeOnly: boolean; overtimeStart: string | null; overtimeEnd: string | null } | null;
}

export interface CorrectionInput {
  workDate: string;
  // "09:00". 초과 근무만 한 날은 출퇴근 없이 overtimeEnd 만 보낸다
  clockIn: string | null;
  clockOut: string | null;
  overtimeEnd: string | null;
  reason: string;
}

// 정정할 수 있는 가장 이른 날 (지난달 1일, "YYYY-MM-DD"). 서버도 같은 기준으로 막는다 (급여 마감)
export function oldestCorrectableDate(todayIso: string): string {
  const [y, m] = todayIso.split("-").map(Number);
  const first = new Date(y, m - 2, 1);
  return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-01`;
}

// 초과 근무 종료 시각 "21:30". 자정 자동 종료(다음 날 00:00)는 "24:00" 으로 보인다
export function formatOvertimeEnd(iso: string, workDate: string): string {
  return iso.slice(0, 10) > workDate ? "24:00" : formatClock(iso);
}

// 요청·취소·결정 뒤에는 알림 카드(결정할 요청 줄)를 바로 다시 읽게 한다
function changed<T>(value: T): T {
  announceNotificationsChanged();
  return value;
}

export function requestCorrection(input: CorrectionInput): Promise<AttendanceCorrection> {
  return apiJson<AttendanceCorrection>("/intranet/attendance/corrections", { method: "POST", body: JSON.stringify(input) }).then(changed);
}

export function fetchMyCorrections(page = 0, size = 10): Promise<PageResponse<AttendanceCorrection>> {
  return apiJson<PageResponse<AttendanceCorrection>>(`/intranet/attendance/corrections/mine?page=${page}&size=${size}`);
}

export async function cancelCorrection(id: number): Promise<void> {
  await apiJson<void>(`/intranet/attendance/corrections/${id}`, { method: "DELETE" });
  changed(undefined);
}

export function fetchCorrectionApprovals(): Promise<AttendanceCorrection[]> {
  return apiJson<AttendanceCorrection[]>("/intranet/attendance/corrections/approvals");
}

export function approveCorrection(id: number): Promise<AttendanceCorrection> {
  return apiJson<AttendanceCorrection>(`/intranet/attendance/corrections/${id}/approve`, { method: "POST", body: JSON.stringify({}) }).then(changed);
}

export function rejectCorrection(id: number, note: string): Promise<AttendanceCorrection> {
  return apiJson<AttendanceCorrection>(`/intranet/attendance/corrections/${id}/reject`, { method: "POST", body: JSON.stringify({ note }) }).then(changed);
}
