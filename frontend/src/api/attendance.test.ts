import { describe, expect, it } from "vitest";
import { workedMinutesSoFar, type AttendanceRecord } from "./attendance";

describe("workedMinutesSoFar", () => {
  // 11:17:22 출근 (초가 붙은 실제 기록 모양)
  const record = { workDate: "2026-09-30", clockIn: "2026-09-30T11:17:22.860516" } as AttendanceRecord;
  const at = (hms: string) => workedMinutesSoFar(record, "12:00", "13:00", new Date(`2026-09-30T${hms}`).getTime());

  it("점심시간(12:00~13:00)에는 근무 시간이 늘지도 줄지도 않고 멈춰 있다", () => {
    const duringLunch = ["12:00:00", "12:00:30", "12:20:40", "12:34:19", "12:59:59"].map(at);
    expect(new Set(duringLunch)).toEqual(new Set([42]));
    // 점심 직전과 같은 값에서 멈추고, 13:00 이 지나야 다시 오른다
    expect(at("11:59:59")).toBe(42);
    expect(at("13:00:10")).toBe(42);
    expect(at("13:00:30")).toBe(43);
    expect(at("13:05:00")).toBe(47);
  });

  it("매 분 값이 줄어드는 일 없이 오른다", () => {
    let prev = -1;
    for (let m = 0; m < 180; m++) {
      const now = new Date(2026, 8, 30, 11, 18 + m, 7).getTime();
      const v = workedMinutesSoFar(record, "12:00", "13:00", now);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});
