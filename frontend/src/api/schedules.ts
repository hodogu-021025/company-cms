import { apiJson } from "./client";

// 인트라넷 일정 API (/api/intranet/schedules, 직원 이상). 시간은 하루 안에서 startHour(포함)~endHour(배타)의 1시간 단위.
export type ScheduleType = "PERSONAL" | "TEAM" | "COMPANY";

export const SCHEDULE_TYPE_LABEL: Record<ScheduleType, string> = {
  PERSONAL: "개인일정",
  TEAM: "팀일정",
  COMPANY: "회사일정",
};

// 달력에서 종류별로 구분되는 색
export const SCHEDULE_TYPE_COLOR: Record<ScheduleType, string> = {
  PERSONAL: "#8b5cf6",
  TEAM: "#2563eb",
  COMPANY: "#10b981",
};

export interface Schedule {
  id: number;
  // YYYY-MM-DD
  date: string;
  startHour: number;
  endHour: number;
  type: ScheduleType;
  title: string;
  description: string | null;
  ownerId: number;
  ownerName: string;
  editable: boolean;
}

export interface ScheduleInput {
  date: string;
  startHour: number;
  endHour: number;
  type: ScheduleType;
  title: string;
  description: string | null;
}

export function fetchSchedules(from: string, to: string): Promise<Schedule[]> {
  return apiJson<Schedule[]>(`/intranet/schedules?from=${from}&to=${to}`);
}

export function createSchedule(input: ScheduleInput): Promise<Schedule> {
  return apiJson<Schedule>("/intranet/schedules", { method: "POST", body: JSON.stringify(input) });
}

export function updateSchedule(id: number, input: ScheduleInput): Promise<Schedule> {
  return apiJson<Schedule>(`/intranet/schedules/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

export function deleteSchedule(id: number): Promise<void> {
  return apiJson<void>(`/intranet/schedules/${id}`, { method: "DELETE" });
}

// 로컬 날짜를 YYYY-MM-DD 로 (toISOString 은 UTC 라 날짜가 하루 밀릴 수 있어 쓰지 않는다)
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatHourRange(startHour: number, endHour: number): string {
  const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;
  return `${pad(startHour)}~${pad(endHour)}`;
}

// 목록·시간표에 붙일 작성자 표시. 내가 등록한 일정에는 이름을 붙일 이유가 없으므로 남의 일정일 때만 이름을 돌려준다.
export function ownerLabel(schedule: Pick<Schedule, "ownerId" | "ownerName">, myUserId: number | null | undefined): string | null {
  return myUserId != null && schedule.ownerId === myUserId ? null : schedule.ownerName;
}
