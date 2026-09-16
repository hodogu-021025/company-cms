import { afterEach, describe, expect, it } from "vitest";
import { clearHolidays, countWorkdays, holidayName, primeHolidays, yearsAround } from "./holidays";

const CHUSEOK_2026 = [
  { date: "2026-09-24", name: "추석 연휴" },
  { date: "2026-09-25", name: "추석" },
  { date: "2026-09-26", name: "추석 연휴" },
];

afterEach(() => clearHolidays());

describe("공휴일", () => {
  it("받아 둔 날짜만 이름이 나온다", () => {
    expect(holidayName("2026-09-25")).toBeNull();

    primeHolidays(CHUSEOK_2026);

    expect(holidayName("2026-09-25")).toBe("추석");
    expect(holidayName("2026-09-23")).toBeNull();
  });

  it("근무일 수는 주말과 공휴일을 뺀다", () => {
    primeHolidays(CHUSEOK_2026);

    // 9/23(수)~9/28(월): 24~25일 추석, 26~27일 주말이라 23일과 28일만 센다
    expect(countWorkdays("2026-09-23", "2026-09-28")).toBe(2);
    expect(countWorkdays("2026-09-25", "2026-09-25")).toBe(0);
    // 하루짜리, 거꾸로 된 기간
    expect(countWorkdays("2026-09-23", "2026-09-23")).toBe(1);
    expect(countWorkdays("2026-09-28", "2026-09-23")).toBe(0);
  });

  it("공휴일을 아직 못 받았으면 주말만 뺀다", () => {
    expect(countWorkdays("2026-09-23", "2026-09-28")).toBe(4);
  });

  it("달력이 걸치는 해를 알려준다", () => {
    expect(yearsAround(new Date(2026, 8, 1))).toEqual([2026]);
    expect(yearsAround(new Date(2026, 0, 1))).toEqual([2025, 2026]);
    expect(yearsAround(new Date(2026, 11, 1))).toEqual([2026, 2027]);
  });
});
