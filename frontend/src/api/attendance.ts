import { apiJson } from "./client";
import type { LeaveType } from "./leaves";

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

// 출근부터 nowMs 까지 일한 분. 점심시간은 뺀다 (서버가 저장할 때 쓰는 기준과 같다)
export function workedMinutesSoFar(record: AttendanceRecord, lunchStart: string, lunchEnd: string, nowMs: number): number {
  const from = new Date(record.clockIn).getTime();
  const lunchFrom = new Date(`${record.workDate}T${lunchStart}:00`).getTime();
  const lunchTo = new Date(`${record.workDate}T${lunchEnd}:00`).getTime();
  const overlapStart = Math.max(from, lunchFrom);
  const overlapEnd = Math.min(nowMs, lunchTo);
  const lunch = overlapEnd > overlapStart ? Math.round((overlapEnd - overlapStart) / 60_000) : 0;
  return Math.max(0, Math.round((nowMs - from) / 60_000) - lunch);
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
