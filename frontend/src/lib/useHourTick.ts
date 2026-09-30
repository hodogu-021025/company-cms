import { useEffect, useState } from "react";

// 다음 정각마다 한 번씩 다시 그리게 하고, 지금 시각(ms)을 돌려준다.
// 일정의 "진행 중/지남" 표시는 시간 단위라 정각에만 바뀌고, 자정이 지나면 오늘 날짜도 바뀐다
// (한 화면에 오래 머물러도 어제 일정이 남거나 표시가 멈춰 있지 않게)
export function useHourTick(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const next = new Date(now);
    next.setMinutes(60, 0, 0);
    const timer = window.setTimeout(() => setNow(Date.now()), next.getTime() - now + 50);
    return () => window.clearTimeout(timer);
  }, [now]);
  return now;
}
