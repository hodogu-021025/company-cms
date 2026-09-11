import { useEffect, useRef } from "react";

// 일정 간격으로 서버를 다시 읽는 폴링 훅.
//  - setInterval 대신 "응답이 끝난 뒤 ms 후"에 다음 요청을 잡아, 느린 응답이 겹쳐 쌓이지 않는다.
//  - 탭이 숨겨져 있으면 쉬고, 다시 보이거나 창이 포커스를 받으면 바로 한 번 읽는다 (숨은 탭이 DB 를 계속 두드리지 않게).
//  - 늦게 도착한 옛 응답이 새 응답을 덮지 않도록 순번(seq)을 넘겨 주며, 호출 쪽은 seq 가 최신일 때만 반영한다.
//  - fn 은 ref 로 들고 있어 매 렌더마다 새 함수를 넘겨도 폴링이 다시 잡히지 않는다.
export function usePoll(fn: (isLatest: () => boolean) => Promise<unknown>, ms: number, enabled = true) {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let seq = 0;
    let timer: number | null = null;
    // 요청이 진행 중일 때 깨우기(visibilitychange·focus 는 연달아 온다)가 오면 겹쳐 보내지 않고, 끝난 뒤 한 번 더 읽는다
    let inFlight = false;
    let wakePending = false;

    const run = async () => {
      if (stopped || inFlight) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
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
        wakePending = false;
        void run();
      } else {
        schedule();
      }
    };
    const schedule = () => {
      if (stopped) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => void run(), ms);
    };
    const wake = () => {
      if (stopped || document.visibilityState === "hidden") return;
      if (inFlight) {
        wakePending = true;
        return;
      }
      if (timer !== null) window.clearTimeout(timer);
      void run();
    };

    void run();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [ms, enabled]);
}
