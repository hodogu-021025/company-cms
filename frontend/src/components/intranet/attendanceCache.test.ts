import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ fetchTodayAttendance: vi.fn() }));
vi.mock("../../api/attendance", () => ({ fetchTodayAttendance: api.fetchTodayAttendance }));

import { loadTodayAttendance, resetTodayAttendanceCache } from "./attendanceCache";

describe("loadTodayAttendance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetTodayAttendanceCache();
  });

  it("진행 중인 요청이 있으면 새로 보내지 않고 그 결과를 나눠 준다", async () => {
    let resolve!: (value: unknown) => void;
    api.fetchTodayAttendance.mockReturnValue(new Promise((r) => (resolve = r)));
    const first = loadTodayAttendance();
    const second = loadTodayAttendance();
    expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(1);
    resolve({ date: "2026-09-17" });
    expect(await first).toEqual({ date: "2026-09-17" });
    expect(await second).toEqual({ date: "2026-09-17" });
  });

  it("끝난 뒤에는 다시 서버를 읽는다 (실패해도 마찬가지)", async () => {
    api.fetchTodayAttendance.mockRejectedValueOnce(new Error("network"));
    await expect(loadTodayAttendance()).rejects.toThrow("network");
    api.fetchTodayAttendance.mockResolvedValue({ date: "2026-09-17" });
    await loadTodayAttendance();
    await loadTodayAttendance();
    expect(api.fetchTodayAttendance).toHaveBeenCalledTimes(3);
  });
});
