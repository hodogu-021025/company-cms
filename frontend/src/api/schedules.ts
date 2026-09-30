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

// 흰 글자를 얹는 작은 칩의 바탕: 종류 색에 검정을 섞어 진하게 한다 (회사일정 초록은 흰 글자 대비가 2.5:1 로 낮았다 → 약 4.6:1).
// 종류 색 자체는 그대로 둔다 — 다크 모드에서 색 글자로 쓰는 곳(오늘 할 일 카드)이 어두워지면 안 보인다
export function chipBackground(color: string): string {
  return `color-mix(in srgb, ${color} 72%, #000)`;
}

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

// 일정이 바뀌면(추가·수정·삭제) 창 전체에 알린다. 일정 페이지와 별개로 떠 있는 "오늘 할 일" 카드처럼
// 같은 데이터를 보여주는 다른 화면이 이 이벤트를 받아 다시 읽는다.
export const SCHEDULES_CHANGED_EVENT = "schedules-changed";

function notifyChanged<T>(result: T): T {
  window.dispatchEvent(new Event(SCHEDULES_CHANGED_EVENT));
  return result;
}

// 일정 변경 알림을 구독한다. 돌려주는 함수를 부르면 구독이 풀린다.
export function onSchedulesChanged(listener: () => void): () => void {
  window.addEventListener(SCHEDULES_CHANGED_EVENT, listener);
  return () => window.removeEventListener(SCHEDULES_CHANGED_EVENT, listener);
}

export function createSchedule(input: ScheduleInput): Promise<Schedule> {
  return apiJson<Schedule>("/intranet/schedules", { method: "POST", body: JSON.stringify(input) }).then(notifyChanged);
}

export function updateSchedule(id: number, input: ScheduleInput): Promise<Schedule> {
  return apiJson<Schedule>(`/intranet/schedules/${id}`, { method: "PUT", body: JSON.stringify(input) }).then(notifyChanged);
}

export function deleteSchedule(id: number): Promise<void> {
  return apiJson<void>(`/intranet/schedules/${id}`, { method: "DELETE" }).then(notifyChanged);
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
