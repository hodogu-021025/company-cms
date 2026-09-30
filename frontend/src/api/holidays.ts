import { useEffect, useState } from "react";
import { apiJson } from "./client";

// 공휴일은 서버의 표(Holidays)에서 받는다. 근무일과 휴가 일수 계산이 같은 표를 보므로,
// 화면에 빨갛게 표시되는 날과 휴가에서 빠지는 날이 어긋나지 않는다.
export interface Holiday {
  // YYYY-MM-DD
  date: string;
  name: string;
}

// 한 번 받은 해는 탭이 살아 있는 동안 다시 묻지 않는다 (표는 거의 바뀌지 않는다)
const byDate: Record<string, string> = {};
const loading = new Map<number, Promise<void>>();
// 해마다 몇 번째로 비웠는지. 받는 도중에 비워지면(공휴일 관리에서 고침) 늦게 온 옛 응답을 쓰지 않는다
const generation = new Map<number, number>();

// 그 날짜의 공휴일 이름. 아직 받지 못했으면 null 이라 달력은 평소대로 그려진다
export function holidayName(dateKey: string): string | null {
  return byDate[dateKey] ?? null;
}

export function loadHolidays(year: number): Promise<void> {
  const already = loading.get(year);
  if (already) return already;
  const gen = generation.get(year) ?? 0;
  const request = apiJson<Holiday[]>(`/intranet/holidays?from=${year}-01-01&to=${year}-12-31`)
    .then((list) => {
      if ((generation.get(year) ?? 0) !== gen) return;
      for (const holiday of list) byDate[holiday.date] = holiday.name;
    })
    .catch((error) => {
      // 다음 화면에서 다시 시도할 수 있게 실패한 해는 비워 둔다 (그사이 새로 받기 시작했으면 그 요청은 남긴다)
      if (loading.get(year) === request) loading.delete(year);
      throw error;
    });
  loading.set(year, request);
  return request;
}

// 화면이 필요한 해들을 받아 둔다. 다 받으면 한 번 다시 그려 공휴일이 나타난다.
// 실패해도 조용히 넘어간다 (공휴일 표시는 부가 기능이고, 계산은 서버가 한다)
export function useHolidays(years: number[]): void {
  const key = [...new Set(years)].sort().join(",");
  const [, setLoaded] = useState(0);
  useEffect(() => {
    // 필요한 해가 없으면(카드를 그리지 않는 화면) 아무것도 읽지 않는다
    if (key === "") return;
    let alive = true;
    const wanted = key.split(",").filter(Boolean).map(Number);
    Promise.all(wanted.map(loadHolidays))
      .then(() => {
        if (alive) setLoaded((n) => n + 1);
      })
      .catch(() => {
        // 표시만 빠진다
      });
    return () => {
      alive = false;
    };
  }, [key]);
}

// 그 해의 공휴일을 다시 받게 한다 (공휴일 관리에서 고친 뒤)
export function forgetHolidays(year: number): void {
  generation.set(year, (generation.get(year) ?? 0) + 1);
  loading.delete(year);
  for (const key of Object.keys(byDate)) if (key.startsWith(`${year}-`)) delete byDate[key];
}

// ── 공휴일 관리 (관리자) ─────────────────────────────────────────────
export interface AdminHoliday {
  date: string;
  name: string;
  // MANUAL: 직접 입력 / API: 공공데이터포털에서 가져옴
  source: "MANUAL" | "API";
}

export interface AdminHolidayYear {
  year: number;
  // 공공데이터포털 인증키가 있어 가져오기를 쓸 수 있는지
  apiConfigured: boolean;
  holidays: AdminHoliday[];
}

export function fetchAdminHolidays(year: number): Promise<AdminHolidayYear> {
  return apiJson<AdminHolidayYear>(`/admin/holidays?year=${year}`);
}

// 한 날을 넣거나(이미 있으면 이름을 바꾼다)
export async function saveHoliday(date: string, name: string): Promise<AdminHoliday> {
  const saved = await apiJson<AdminHoliday>(`/admin/holidays/${date}`, { method: "PUT", body: JSON.stringify({ name }) });
  forgetHolidays(Number(date.slice(0, 4)));
  return saved;
}

export async function deleteHoliday(date: string): Promise<void> {
  await apiJson<void>(`/admin/holidays/${date}`, { method: "DELETE" });
  forgetHolidays(Number(date.slice(0, 4)));
}

// 공공데이터포털에서 그 해를 가져온다. 새로 넣거나 고친 수
export async function importHolidays(year: number): Promise<{ changed: number }> {
  const result = await apiJson<{ changed: number }>(`/admin/holidays/import?year=${year}`, { method: "POST" });
  forgetHolidays(year);
  return result;
}

// 달력 한 화면은 앞뒤 달까지 걸치므로, 그 달을 그리는 데 필요한 해들
export function yearsAround(month: Date): number[] {
  const year = month.getFullYear();
  if (month.getMonth() === 0) return [year - 1, year];
  if (month.getMonth() === 11) return [year, year + 1];
  return [year];
}

// start~end(양끝 포함)의 근무일 수. 서버의 LeaveRules.countWorkdays 와 같은 기준(주말·공휴일 제외)이라
// 신청 전에 며칠이 차감되는지 미리 보여줄 수 있다. 공휴일 표를 아직 못 받았으면 주말만 빠진다
export function countWorkdays(startKey: string, endKey: string): number {
  const start = new Date(`${startKey}T00:00:00`);
  const end = new Date(`${endKey}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
  let count = 0;
  for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    if (!weekend && !holidayName(key)) count++;
  }
  return count;
}

// 테스트에서 서버 없이 표를 채우고 비운다
export function primeHolidays(entries: Holiday[]): void {
  for (const entry of entries) byDate[entry.date] = entry.name;
}

export function clearHolidays(): void {
  for (const key of Object.keys(byDate)) delete byDate[key];
  for (const year of loading.keys()) generation.set(year, (generation.get(year) ?? 0) + 1);
  loading.clear();
}
