import { useCallback, useEffect, useRef } from "react";

export interface PollRefreshOptions {
  // 숨긴 탭에서도 읽는다. 실시간 신호로 새 메시지를 알게 됐을 때 알림음을 내려고 배지를 읽는 경우에만 쓴다
  evenIfHidden?: boolean;
}

// 일정 간격으로 서버를 다시 읽는 폴링 훅.
//  - setInterval 대신 "응답이 끝난 뒤 ms 후"에 다음 요청을 잡아, 느린 응답이 겹쳐 쌓이지 않는다.
//  - 탭이 숨겨져 있으면 쉬고, 다시 보이거나 창이 포커스를 받으면 바로 한 번 읽는다 (숨은 탭이 DB 를 계속 두드리지 않게).
//  - 늦게 도착한 옛 응답이 새 응답을 덮지 않도록 순번(seq)을 넘겨 주며, 호출 쪽은 seq 가 최신일 때만 반영한다.
//  - fn 은 ref 로 들고 있어 매 렌더마다 새 함수를 넘겨도 폴링이 다시 잡히지 않는다.
//  - 간격(ms)이 바뀌면 곧바로 다시 읽지 않고 다음 예약만 새 간격으로 다시 잡는다 (실시간 연결이 붙고 끊길 때 요청이 한 번씩 더 나가지 않게).
//  - 돌려주는 refresh() 는 기다리지 않고 바로 한 번 읽는다 (실시간 신호를 받았을 때). 읽는 중이면 끝난 뒤 한 번 더 읽는다.
export function usePoll(
  fn: (isLatest: () => boolean) => Promise<unknown>,
  ms: number,
  enabled = true,
): (options?: PollRefreshOptions) => void {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  const msRef = useRef(ms);
  const controlRef = useRef<{ refresh: (evenIfHidden: boolean) => void; reschedule: () => void } | null>(null);
  useEffect(() => {
    msRef.current = ms;
    controlRef.current?.reschedule();
  }, [ms]);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let seq = 0;
    let timer: number | null = null;
    // 요청이 진행 중일 때 깨우기(visibilitychange·focus 는 연달아 온다)가 오면 겹쳐 보내지 않고, 끝난 뒤 한 번 더 읽는다
    let inFlight = false;
    let wakePending = false;
    let wakePendingEvenIfHidden = false;

    const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

    const run = async (evenIfHidden = false) => {
      if (stopped || inFlight) return;
      if (!evenIfHidden && hidden()) {
        schedule();
        return;
      }
      inFlight = true;
      const mySeq = ++seq;
      try {
        await fnRef.current(() => !stopped && mySeq === seq);
      } catch {
        // 호출 쪽이 처리한다. 폴링은 계속 돈다
      } finally {
        inFlight = false;
      }
      if (wakePending) {
        const force = wakePendingEvenIfHidden;
        wakePending = false;
        wakePendingEvenIfHidden = false;
        void run(force);
      } else {
        schedule();
      }
    };
    const schedule = () => {
      if (stopped) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => void run(), msRef.current);
    };
    const wake = (evenIfHidden: boolean) => {
      if (stopped || (!evenIfHidden && hidden())) return;
      if (inFlight) {
        wakePending = true;
        wakePendingEvenIfHidden ||= evenIfHidden;
        return;
      }
      if (timer !== null) window.clearTimeout(timer);
      void run(evenIfHidden);
    };
    const onVisibleOrFocus = () => wake(false);

    controlRef.current = {
      refresh: wake,
      // 기다리는 중인 예약만 새 간격으로 다시 잡는다. 읽는 중이면 끝난 뒤 schedule 이 새 간격을 쓴다
      reschedule: () => {
        if (timer !== null) schedule();
      },
    };
    void run();
    document.addEventListener("visibilitychange", onVisibleOrFocus);
    window.addEventListener("focus", onVisibleOrFocus);
    return () => {
      stopped = true;
      controlRef.current = null;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibleOrFocus);
      window.removeEventListener("focus", onVisibleOrFocus);
    };
  }, [enabled]);

  return useCallback((options?: PollRefreshOptions) => controlRef.current?.refresh(options?.evenIfHidden ?? false), []);
}
