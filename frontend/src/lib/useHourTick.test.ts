import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useHourTick } from "./useHourTick";

afterEach(() => vi.useRealTimers());

describe("useHourTick", () => {
  it("다음 정각이 지나면 다시 그려 지금 시각을 새로 준다 (자정이면 날짜도 바뀐다)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 30, 23, 59, 30));
    const { result } = renderHook(() => useHourTick());
    expect(new Date(result.current).getDate()).toBe(30);

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    // 아직 정각 전이면 그대로
    expect(new Date(result.current).getDate()).toBe(30);

    act(() => {
      vi.advanceTimersByTime(11_000);
    });
    expect(new Date(result.current).getDate()).toBe(1);
    expect(new Date(result.current).getHours()).toBe(0);
  });
});
