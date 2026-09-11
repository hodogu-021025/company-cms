import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./client", () => ({ apiJson: vi.fn() }));
import { apiJson } from "./client";
import { createSchedule, deleteSchedule, onSchedulesChanged, updateSchedule, type ScheduleInput } from "./schedules";

const input: ScheduleInput = { date: "2026-09-11", startHour: 9, endHour: 10, type: "TEAM", title: "회의", description: null };

describe("일정 변경 알림", () => {
  beforeEach(() => vi.mocked(apiJson).mockReset());

  it("추가·수정·삭제가 성공하면 구독자에게 알리고, 구독을 풀면 더 오지 않는다", async () => {
    const listener = vi.fn();
    const unsubscribe = onSchedulesChanged(listener);
    vi.mocked(apiJson).mockResolvedValue(undefined);

    await createSchedule(input);
    await updateSchedule(1, input);
    await deleteSchedule(1);
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    await deleteSchedule(2);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("요청이 실패하면 알리지 않는다", async () => {
    const listener = vi.fn();
    const unsubscribe = onSchedulesChanged(listener);
    vi.mocked(apiJson).mockRejectedValueOnce(new Error("네트워크"));
    await expect(createSchedule(input)).rejects.toThrow("네트워크");
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });
});
