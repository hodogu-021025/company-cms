import { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { isEmployee } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { isIntranetPath } from "../../data/navMenus";
import { loadWithReload } from "../../lib/lazyRetry";

// 인트라넷 화면에 붙는 왼쪽 카드 묶음(오늘 근무·알림·오늘 할 일)과 오른쪽 사내 채팅 버튼.
// 직원이 인트라넷 화면에 있을 때만 그리고, 그때 처음으로 코드를 내려받는다 — 사내 채팅 패널과 근태·일정·알림 API 코드가
// 공개 홈의 번들에 섞여 방문자에게까지 내려가지 않게 한다. 두 컴포넌트는 자기 조건(직원·인트라넷 경로)을 한 번 더 본다.
const TodayScheduleCard = lazy(() => loadWithReload(() => import("./TodayScheduleCard")).then((m) => ({ default: m.TodayScheduleCard })));
const IntranetChatButton = lazy(() => loadWithReload(() => import("./IntranetChatButton")).then((m) => ({ default: m.IntranetChatButton })));

export function IntranetOverlays() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (loading || !isEmployee(user) || !isIntranetPath(pathname)) return null;
  return (
    <Suspense fallback={null}>
      <TodayScheduleCard />
      <IntranetChatButton />
    </Suspense>
  );
}
