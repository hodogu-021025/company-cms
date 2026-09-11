import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePoll } from "./usePoll";

function Poller({ fn, ms, enabled = true }: { fn: (isLatest: () => boolean) => Promise<unknown>; ms: number; enabled?: boolean }) {
  usePoll(fn, ms, enabled);
  return null;
}

describe("usePoll", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("응답이 끝난 뒤에야 다음 요청을 잡고, 꺼지면 멈춘다", async () => {
    const fn = vi.fn().mockResolvedValue(undefined);
    const view = render(<Poller fn={fn} ms={1000} />);
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(999);
    });
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fn).toHaveBeenCalledTimes(2);
    view.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("느린 응답 중에는 다음 요청을 겹쳐 보내지 않는다", async () => {
    let resolve!: () => void;
    const fn = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    render(<Poller fn={fn} ms={100} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(fn).toHaveBeenCalledTimes(1); // 첫 응답이 아직 안 끝났다
    await act(async () => {
      resolve();
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("탭이 숨겨져 있으면 쉬고, 다시 보이면 바로 읽는다", async () => {
    const fn = vi.fn().mockResolvedValue(undefined);
    const visibility = vi.spyOn(document, "visibilityState", "get");
    visibility.mockReturnValue("hidden");
    render(<Poller fn={fn} ms={100} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fn).not.toHaveBeenCalled();

    visibility.mockReturnValue("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fn).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });

  it("enabled 가 false 면 아무것도 하지 않는다", async () => {
    const fn = vi.fn().mockResolvedValue(undefined);
    render(<Poller fn={fn} ms={100} enabled={false} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fn).not.toHaveBeenCalled();
  });
});
