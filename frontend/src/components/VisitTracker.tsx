import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// 직원 업무 화면은 방문으로 세지 않는다 (서버 VisitController 도 같은 경로를 한 번 더 거른다)
const STAFF_PREFIXES = ["/intranet", "/admin", "/board"];

export function isStaffPath(pathname: string): boolean {
  return STAFF_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

// 방문 신호: 공개 화면을 열 때마다 한 번 서버에 알린다 (관리자 통계의 방문자 수). 로그인 여부와 상관없이 보내고,
// 실패해도 화면에는 아무 영향이 없다. 같은 경로를 다시 그리는 것(새로 고친 상태 등)은 한 번으로 친다
export function VisitTracker() {
  const { pathname } = useLocation();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (last.current === pathname || isStaffPath(pathname)) return;
    last.current = pathname;
    try {
      void fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: pathname }),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // fetch 를 쓸 수 없는 환경(테스트 등)은 그냥 넘어간다
    }
  }, [pathname]);

  return null;
}
