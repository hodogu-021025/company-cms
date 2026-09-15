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

type Refresh = ReturnType<typeof usePoll>;

// refresh 를 바깥에서 부를 수 있게 넘겨 준다
function RefreshablePoller({ fn, ms, enabled = true, onRefresh }: { fn: () => Promise<unknown>; ms: number; enabled?: boolean; onRefresh: (refresh: Refresh) => void }) {
  const refresh = usePoll(fn, ms, enabled);
  onRefresh(refresh);
  return null;
}

describe("usePoll 바로 읽기(refresh)와 간격 바꾸기", () => {
  let visibility: ReturnType<typeof vi.spyOn> | null = null;
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    visibility?.mockRestore();
    visibility = null;
    vi.useRealTimers();
  });

  const tick = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  it("refresh 는 기다리지 않고 바로 읽고, 다음 예약은 그때부터 다시 센다", async () => {
    const fn = vi.fn().mockResolvedValue(undefined);
    let refresh!: Refresh;
    render(<RefreshablePoller fn={fn} ms={1000} onRefresh={(r) => (refresh = r)} />);
    await tick(500);
    expect(fn).toHaveBeenCalledTimes(1);

    await act(async () => {
      refresh();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fn).toHaveBeenCalledTimes(2);
    await tick(999);
    expect(fn).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("숨긴 탭에서는 refresh 를 건너뛰고, evenIfHidden 이면 읽는다", async () => {
    const fn = vi.fn().mockResolvedValue(undefined);
    let refresh!: Refresh;
    render(<RefreshablePoller fn={fn} ms={1e9} onRefresh={(r) => (refresh = r)} />);
    await tick(0);
    expect(fn).toHaveBeenCalledTimes(1);

    visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await act(async () => {
      refresh();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => {
      refresh({ evenIfHidden: true });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("읽는 중에 refresh 가 오면 겹쳐 보내지 않고 끝난 뒤 한 번 더 읽는다", async () => {
    let resolve!: () => void;
    const fn = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    let refresh!: Refresh;
    render(<RefreshablePoller fn={fn} ms={1e9} onRefresh={(r) => (refresh = r)} />);
    await tick(0);
    await act(async () => {
      refresh();
      refresh();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("꺼져 있으면 refresh 는 아무것도 하지 않는다", async () => {
    const fn = vi.fn().mockResolvedValue(undefined);
    let refresh!: Refresh;
    render(<RefreshablePoller fn={fn} ms={100} enabled={false} onRefresh={(r) => (refresh = r)} />);
    await act(async () => {
      refresh({ evenIfHidden: true });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fn).not.toHaveBeenCalled();
  });

  it("간격이 바뀌면 바로 다시 읽지 않고 다음 예약만 새 간격으로 잡는다", async () => {
    const fn = vi.fn().mockResolvedValue(undefined);
    const view = render(<RefreshablePoller fn={fn} ms={1000} onRefresh={() => {}} />);
    await tick(0);
    expect(fn).toHaveBeenCalledTimes(1);

    view.rerender(<RefreshablePoller fn={fn} ms={5000} onRefresh={() => {}} />);
    await tick(1000);
    expect(fn).toHaveBeenCalledTimes(1);
    await tick(4000);
    expect(fn).toHaveBeenCalledTimes(2);

    // 다시 짧게 바꾸면 긴 예약을 기다리지 않고 짧은 간격으로 다시 잡는다
    view.rerender(<RefreshablePoller fn={fn} ms={1000} onRefresh={() => {}} />);
    await tick(0);
    expect(fn).toHaveBeenCalledTimes(2);
    await tick(1000);
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
